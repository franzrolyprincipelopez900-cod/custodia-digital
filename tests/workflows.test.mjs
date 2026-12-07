import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { X509Certificate, constants, verify } from "node:crypto";
import { migrateDatabase, openDatabase, userRpc } from "../lib/database.mjs";
import { demoAccounts, demoIds, demoPdf, seedDemo } from "../scripts/demo.mjs";
import { accessExample, evaluateMethods } from "../lib/risk-methods.ts";
import { practicePdf } from "../lib/lab-pdf.ts";

let database;
const [franz, auditor, admin, reader, outsider] = demoAccounts.map((x) => x.id);
const call = (sub, operation, args = {}, aal = "aal2") =>
  userRpc(database, { sub, aal, role: "authenticated" }, operation, args);
const capture = (filename, message) => ({
  filename,
  mime: "application/pdf",
  content: demoPdf(message).toString("base64"),
});
const setup = async () => {
  database = await openDatabase({ memory: true });
  await migrateDatabase(database, { embedded: true });
  await seedDemo(
    database,
    Object.fromEntries(
      demoAccounts.map((x) => [x.email, "Prueba exclusivamente local #567"]),
    ),
  );
};
before(setup);
after(async () => {
  if (database) await database.close();
});

test("el analista guarda tres valoraciones del mismo riesgo con alcance, versión y bitácora", async () => {
  const risk = (await call(franz, "workspace")).risks[0];
  const input = { ...accessExample, id: risk.id, version: risk.version };
  assert.equal(risk.method_inputs, null);
  await assert.rejects(() => call(auditor, "risk.methods", input), {
    code: "42501",
  });
  await assert.rejects(() => call(outsider, "risk.methods", input), {
    code: "42501",
  });
  for (const overrides of [
    { frequency: 0 },
    { degradation: 101 },
    { oct_privacy: 0 },
    { pcm_likelihood: 3.5 },
    { efficacy: null },
    { oct_concern: {} },
    { dimension: "unknown" },
  ]) {
    await assert.rejects(
      () => call(franz, "risk.methods", { ...input, ...overrides }),
      { code: "22023" },
    );
  }
  const saved = await call(franz, "risk.methods", input);
  assert.equal(saved.version, risk.version + 1);
  const current = (await call(auditor, "workspace")).risks.find(
    (entry) => entry.id === risk.id,
  );
  assert.deepEqual(current.method_inputs, accessExample);
  assert.ok(current.methods_saved_at);
  assert.equal(current.residual_score, risk.residual_score);
  await assert.rejects(() => call(franz, "risk.methods", input), {
    code: "40001",
  });
  assert.ok(
    (await call(franz, "audit.read")).some(
      (row) =>
        row.action === "risk.methods_saved" &&
        row.metadata.analysis.frequency === 2,
    ),
  );

  // A saved analysis is evidence for C09, which still needs an independent verdict.
  const { id } = await call(franz, "evaluation.create", {
    process_id: demoIds.process,
    auditor_id: auditor,
    period: "2030-06",
    title: "Comparación de métodos del mismo expediente",
  });
  const entry = await call(franz, "evaluation.read", { id });
  const c09 = entry.checks.find((c) => c.control.code === "C09");
  const scored = evaluateMethods(current.method_inputs);
  const note =
    "MAGERIT " +
    scored.residual +
    " u/año. OCTAVE " +
    scored.octaveScore +
    "/45. PCM " +
    scored.exposure +
    "/25.";
  const pdf = await practicePdf("Análisis de riesgos del expediente", [
    current.title,
    note,
  ]);
  const evidence = await call(franz, "evidence.add", {
    check_id: c09.id,
    filename: "analisis-c09.pdf",
    mime: "application/pdf",
    content: Buffer.from(pdf).toString("base64"),
    note,
  });
  const currentCheck = (
    await call(auditor, "evaluation.read", { id })
  ).checks.find((c) => c.control.code === "C09");
  assert.equal(currentCheck.verdict, "pending");
  assert.equal(currentCheck.evidence[0].note, note);
  assert.equal(currentCheck.evidence[0].sha256, evidence.sha256);
  await call(franz, "evaluation.submit", {
    id,
    version: entry.evaluation.version,
  });
  await call(auditor, "check.review", {
    id: c09.id,
    version: currentCheck.version,
    verdict: "pass",
    evidence_id: evidence.id,
    rationale:
      "Se reprodujeron las tres valoraciones con los supuestos del escenario.",
  });
  assert.equal(
    (await call(franz, "evaluation.read", { id })).checks.find(
      (c) => c.control.code === "C09",
    ).verdict,
    "pass",
  );
});

test("la base aísla las áreas, los objetos privados, los roles y el segundo factor", async () => {
  assert.equal(
    (await call(franz, "viewer")).display_name,
    "Franz Roly Principe Lopez",
  );
  assert.equal((await call(franz, "workspace")).controls.length, 17);
  assert.equal((await call(outsider, "workspace")).processes.length, 1);
  await assert.rejects(
    () => call(outsider, "evaluation.read", { id: demoIds.open }),
    { code: "42501" },
  );
  await assert.rejects(() => call(admin, "workspace", {}, "aal1"), {
    code: "42501",
  });
  await assert.rejects(
    () => call(auditor, "evaluation.read", { id: demoIds.open }, "aal1"),
    { code: "42501" },
  );
  await assert.rejects(
    () => call(admin, "evaluation.read", { id: demoIds.open }),
    { code: "42501" },
  );
  await assert.rejects(
    () => call(reader, "report.read", { id: demoIds.open }),
    { code: "42501" },
  );
  assert.equal(
    (await call(reader, "report.read", { id: demoIds.closed })).checks.length,
    17,
  );
  const original = (
    await call(franz, "evaluation.read", { id: demoIds.open })
  ).checks.find((k) => k.control.code === "C03").evidence[0];
  await assert.rejects(
    () => call(reader, "evidence.download", { id: original.id }),
    { code: "42501" },
  );
  await assert.rejects(
    () => call(outsider, "evidence.download", { id: original.id }),
    { code: "42501" },
  );
  await assert.rejects(
    () =>
      database.transaction(async (tx) => {
        await tx.query("set local role authenticated");
        await tx.query("select bytes from cd.evidence_files");
      }),
    { code: "42501" },
  );
  await assert.rejects(
    () =>
      database.transaction(async (tx) => {
        await tx.query("set local role anon");
        await tx.query("select public.custodia('viewer','{}')");
      }),
    { code: "42501" },
  );
});

test("la excepción temporal de contraseña es privada, acotada y reversible", async () => {
  const needsMfa = async (profile) =>
    (await call(profile, "viewer", {}, "aal1")).needs_mfa;
  assert.equal(await needsMfa(auditor), true);
  await assert.rejects(
    () =>
      database.transaction(async (tx) => {
        await tx.query("set local role authenticated");
        await tx.query("update cd.demo_password_only set enabled=true");
      }),
    { code: "42501" },
  );
  await database.query(
    "insert into cd.demo_password_only(profile_id,enabled) values($1,true)",
    [auditor],
  );
  try {
    assert.equal(await needsMfa(auditor), false);
    assert.equal(await needsMfa(admin), true);
    assert.equal(
      (await call(auditor, "evaluation.read", { id: demoIds.open }, "aal1"))
        .evaluation.id,
      demoIds.open,
    );
    await assert.rejects(
      () => call(auditor, "admin.area", { name: "Área improcedente" }, "aal1"),
      { code: "42501" },
    );
  } finally {
    await database.query(
      "update cd.demo_password_only set enabled=false where profile_id=$1",
      [auditor],
    );
  }
  assert.equal(await needsMfa(auditor), true);
  await assert.rejects(
    () => call(auditor, "evaluation.read", { id: demoIds.open }, "aal1"),
    { code: "42501" },
  );
  assert.equal(
    (await call(auditor, "evaluation.read", { id: demoIds.open }, "aal2"))
      .evaluation.id,
    demoIds.open,
  );
});

test("la evaluación conserva evidencias, detecta cambios, resuelve la brecha y comparte solo el informe", async () => {
  const { id } = await call(franz, "evaluation.create", {
    process_id: demoIds.process,
    auditor_id: auditor,
    period: "2030-01",
    title: "Evaluación de prueba automatizada",
  });
  const read = () => call(franz, "evaluation.read", { id });
  const draft = await read();
  const control = draft.checks.find((k) => k.control.code === "C03");
  await assert.rejects(
    () => call(franz, "evaluation.submit", { id, version: 1 }),
    /al menos una evidencia/,
  );
  await assert.rejects(
    () =>
      call(franz, "evidence.add", {
        check_id: control.id,
        filename: "archivo.pdf",
        mime: "application/pdf",
        content: "SG9sYQ==",
      }),
    { code: "22023" },
  );
  const original = await call(franz, "evidence.add", {
    check_id: control.id,
    ...capture("original.pdf", "Primera prueba. El permiso todavia aparece."),
  });
  assert.equal(original.sha256.length, 64);
  const different = await call(franz, "evidence.verify", {
    id: original.id,
    content: capture("copia.pdf", "Documento distinto").content,
  });
  assert.equal(different.matches, false);
  assert.equal(different.stored_valid, true);
  const downloaded = await call(franz, "evidence.download", {
    id: original.id,
  });
  assert.equal(
    Buffer.from(downloaded.content, "base64").subarray(0, 5).toString(),
    "%PDF-",
  );
  await call(franz, "evaluation.submit", { id, version: 1 });
  await assert.rejects(
    () =>
      call(franz, "check.review", {
        id: control.id,
        version: 1,
        verdict: "pass",
        evidence_id: original.id,
        rationale: "Autorrevisión improcedente.",
      }),
    { code: "42501" },
  );
  await assert.rejects(
    () =>
      call(auditor, "check.review", {
        id: control.id,
        version: 1,
        verdict: "pass",
        rationale: "Aprobación sin evidencia.",
      }),
    /evidencia íntegra/,
  );
  await assert.rejects(
    () => call(auditor, "evaluation.close", { id, version: 2 }),
    /pendientes/,
  );
  const review = await call(auditor, "check.review", {
    id: control.id,
    version: 1,
    verdict: "fail",
    evidence_id: original.id,
    due_on: "2031-01-01",
    rationale: "El permiso residual sigue activo.",
  });
  assert.ok(review.finding_id);
  await assert.rejects(
    () =>
      call(auditor, "check.review", {
        id: control.id,
        version: 1,
        verdict: "na",
        rationale: "La versión ya no es vigente.",
      }),
    { code: "40001" },
  );
  await assert.rejects(
    () =>
      call(franz, "finding.submit", {
        id: review.finding_id,
        version: 1,
        evidence_id: original.id,
        rationale: "Intento con el archivo original.",
      }),
    /evidencia nueva/,
  );
  const update = await call(franz, "evidence.add", {
    check_id: control.id,
    ...capture(
      "corregido.pdf",
      "La cuenta de la muestra ya tiene acceso denegado.",
    ),
  });
  await call(franz, "finding.submit", {
    id: review.finding_id,
    version: 1,
    evidence_id: update.id,
    rationale: "Se revocó el permiso y se repitió la prueba.",
  });
  await call(auditor, "finding.review", {
    id: review.finding_id,
    version: 2,
    accept: false,
    rationale: "Confirma también el resultado de la descarga.",
  });
  await call(franz, "finding.submit", {
    id: review.finding_id,
    version: 3,
    evidence_id: update.id,
    rationale: "También se repitió la descarga, que quedó denegada.",
  });
  await call(auditor, "finding.review", {
    id: review.finding_id,
    version: 4,
    accept: true,
    rationale: "Ambos accesos quedaron denegados.",
  });
  for (const item of draft.checks.filter((k) => k.id !== control.id)) {
    await call(auditor, "check.review", {
      id: item.id,
      version: 1,
      verdict: "na",
      rationale:
        "Caso de prueba acotado exclusivamente a control de baja de cuenta.",
    });
  }
  await call(auditor, "evaluation.close", { id, version: 2 });
  const finished = await read();
  assert.equal(finished.evaluation.status, "closed");
  assert.deepEqual(
    finished.checks
      .find((k) => k.id === control.id)
      .reviews.map((r) => r.verdict),
    ["fail", "pass"],
  );
  assert.deepEqual(finished.report.counts, {
    pass: 1,
    fail: 0,
    pending: 0,
    na: 16,
  });
  await assert.rejects(
    () =>
      call(franz, "evidence.add", {
        check_id: control.id,
        ...capture("nuevo.pdf", "Prueba de bloqueo luego del cierre."),
      }),
    /cerrada/,
  );
  await call(auditor, "report.share", { id, reader_id: reader, share: true });
  assert.equal((await call(reader, "report.read", { id })).status, "closed");
  await assert.rejects(() => call(reader, "evaluation.read", { id }), {
    code: "42501",
  });
  assert.ok(
    (await call(auditor, "audit.read", { evaluation_id: id })).some(
      (row) => row.result === "mismatch",
    ),
  );
  await call(auditor, "report.share", { id, reader_id: reader, share: false });
  await assert.rejects(() => call(reader, "report.read", { id }), {
    code: "42501",
  });
});

test("riesgo residual, incidentes y derechos respetan etapas y plazos", async () => {
  const home = await call(franz, "workspace");
  const risk = home.risks[0];
  await assert.rejects(
    () =>
      call(franz, "risk.verify", {
        id: risk.id,
        version: risk.version,
        probability: 1,
        impact: 1,
        verification: "Intento fuera del rol.",
      }),
    { code: "42501" },
  );
  await call(auditor, "risk.verify", {
    id: risk.id,
    version: risk.version,
    probability: 1,
    impact: 2,
    verification: "Lectura y descarga denegadas a la cuenta de prueba.",
  });
  const start = new Date(Date.now() - 3 * 60 * 60000).toISOString();
  const incident = await call(franz, "incident.create", {
    process_id: demoIds.process,
    title: "Incidente ficticio de prueba",
    description: "Caso simulado sin datos de personas reales.",
    known_at: start,
  });
  await assert.rejects(
    () =>
      call(franz, "incident.resolve", {
        id: incident.id,
        version: 1,
        recovery: "Marcación prematura de incidente.",
      }),
    /otra etapa/,
  );
  const triage = await call(franz, "incident.assess", {
    id: incident.id,
    version: 1,
    severity: "critical",
    personal_data: true,
    sensitive_data: true,
    digital: true,
    rights_impact: true,
    triage: "Prueba técnica con expedientes sintéticos.",
  });
  assert.equal(
    Date.parse(triage.deadlines.anpd) - Date.parse(start),
    48 * 60 * 60 * 1000,
  );
  assert.equal(
    Date.parse(triage.deadlines.titular),
    Date.parse(triage.deadlines.anpd),
  );
  assert.equal(
    Date.parse(triage.deadlines.cnsd),
    Date.parse(triage.deadlines.anpd),
  );
  await call(franz, "incident.respond", {
    id: incident.id,
    version: 2,
    measures: "Se revocó el acceso del usuario ficticio.",
    notification_decision:
      "Borrador de aviso de simulación, pendiente de análisis.",
  });
  assert.equal(
    (
      await call(franz, "incident.resolve", {
        id: incident.id,
        version: 3,
        recovery: "Se probó la restauración y finalizó el ejercicio.",
      })
    ).status,
    "resolved",
  );
  const { id } = await call(franz, "privacy.create", {
    process_id: demoIds.process,
    alias: "Caso de práctica ARCO",
    kind: "access",
    description: "Solicitud ficticia de acceso a un registro.",
    received_on: "2026-01-01",
  });
  await assert.rejects(
    () =>
      call(franz, "privacy.answer", {
        id,
        version: 1,
        response: "Respuesta sin validación previa.",
      }),
    /otra etapa/,
  );
  await call(franz, "privacy.verify", {
    id,
    version: 1,
    identity_note: "La identidad del alias se confirmó durante el ejercicio.",
  });
  await call(franz, "privacy.answer", {
    id,
    version: 2,
    response: "Se respondió al alias en la simulación.",
  });
  assert.equal(
    (await call(franz, "workspace")).privacy.find((row) => row.id === id)
      .status,
    "answered",
  );
});

test("el catálogo conserva versiones y la baja bloquea incluso un token previo", async () => {
  await call(admin, "admin.control", {
    code: "C03",
    title: "Permisos y bajas ajustados",
    criteria: "Validar permisos con una muestra de dos áreas.",
    evidence_expected: "Dos cuentas y expediente ficticio.",
    reference: "Política académica",
  });
  const old = (
    await call(franz, "evaluation.read", { id: demoIds.open })
  ).checks.find((k) => k.control.code === "C03");
  assert.equal(old.control.version, 1);
  assert.equal(
    (await call(franz, "workspace")).controls.find((k) => k.code === "C03")
      .version,
    2,
  );
  await call(admin, "admin.member", {
    id: outsider,
    name: "Cuenta de tecnología",
    role: "analyst",
    active: false,
  });
  assert.equal(await call(outsider, "viewer"), null);
  await assert.rejects(() => call(outsider, "workspace"), { code: "42501" });
});

test("las muestras X.509 y la firma responden como se espera", async () => {
  const f = JSON.parse(
    await readFile(new URL("../lib/lab-fixture.json", import.meta.url), "utf8"),
  );
  const ca = new X509Certificate(Buffer.from(f.root, "base64"));
  const valid = new X509Certificate(Buffer.from(f.valid, "base64"));
  const expired = new X509Certificate(Buffer.from(f.expired, "base64"));
  assert.equal(ca.ca, true);
  assert.ok(valid.checkHost(f.hostname, { subject: "never" }));
  assert.equal(
    valid.checkHost("otro.custodia.test", { subject: "never" }),
    undefined,
  );
  assert.equal(valid.verify(ca.publicKey), true);
  assert.ok(expired.validToDate.getTime() < Date.now());
  const key = {
    key: valid.publicKey,
    padding: constants.RSA_PKCS1_PSS_PADDING,
    saltLength: 32,
  };
  const signature = Buffer.from(f.signature, "base64");
  assert.equal(verify("sha256", Buffer.from(f.document), key, signature), true);
  assert.equal(
    verify("sha256", Buffer.from(f.document + " alterado"), key, signature),
    false,
  );
});
