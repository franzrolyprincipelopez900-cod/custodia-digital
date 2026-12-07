import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openDatabase, userRpc } from "../lib/database.mjs";
import { randomBytes, randomUUID } from "node:crypto";
import * as OTPAuth from "otpauth";
import { demoAccounts, demoIds, demoPdf, passwordHash } from "./demo.mjs";

process.loadEnvFile(".env.local");
if (process.env.CD_MODE !== "local" || !process.env.CD_DATABASE_URL)
  throw new Error("La prueba HTTP requiere PostgreSQL local.");
const origin = new URL(process.env.APP_URL).origin;
if (!["127.0.0.1", "localhost"].includes(new URL(origin).hostname))
  throw new Error("La prueba solo acepta loopback.");
const { credentials } = JSON.parse(
  await readFile(".data/demo-native.json", "utf8"),
);
const [analyst, , , reader, outsider] = demoAccounts;
async function signIn(account, password = credentials[account.email]) {
  const r = await fetch(origin + "/api/sesion", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({
      operation: "login",
      email: account.email,
      password,
    }),
  });
  assert.equal(r.status, 200, "Inicio de sesión de " + account.role);
  const cookie = r.headers
    .getSetCookie()
    .find((header) => header.startsWith("custodia_local="));
  assert.ok(cookie?.includes("HttpOnly"));
  assert.ok(cookie?.includes("SameSite=lax"));
  return cookie.split(";")[0];
}
const db = await openDatabase({
  connectionString: process.env.CD_DATABASE_URL,
});
let evidence;
try {
  const detail = await userRpc(
    db,
    { sub: analyst.id, aal: "aal1" },
    "evaluation.read",
    { id: demoIds.open },
  );
  evidence = detail.checks.find((c) => c.control.code === "C03").evidence[0];
} finally {
  await db.close();
}

const denied = await fetch(origin + "/api/evidencia/" + evidence.id);
assert.equal(denied.status, 401);
const unauthorizedOrigin = await fetch(origin + "/api/sesion", {
  method: "POST",
  headers: { Origin: "http://example.test" },
});
assert.equal(unauthorizedOrigin.status, 403);

const cookie = await signIn(analyst);
const detail = await fetch(origin + "/panel/evaluaciones/" + demoIds.open, {
  headers: { Cookie: cookie },
  redirect: "manual",
});
assert.equal(detail.status, 200);
assert.match(await detail.text(), /Franz Roly Principe Lopez/);
const file = await fetch(origin + "/api/evidencia/" + evidence.id, {
  headers: { Cookie: cookie },
});
assert.equal(file.status, 200);
assert.match(file.headers.get("content-disposition"), /^attachment;/);
assert.equal(
  Buffer.from(await file.arrayBuffer())
    .subarray(0, 5)
    .toString(),
  "%PDF-",
);
const form = new FormData();
form.set("operation", "evidence.verify");
form.set("id", evidence.id);
form.set(
  "file",
  new File([demoPdf("Documento benigno diferente")], "candidato.pdf", {
    type: "application/pdf",
  }),
);
const result = await fetch(origin + "/api/accion", {
  method: "POST",
  headers: { Cookie: cookie, Origin: origin },
  body: form,
});
assert.equal(result.status, 200);
assert.equal((await result.json()).data.matches, false);
const lab = await fetch(origin + "/api/laboratorio", {
  headers: { Cookie: cookie },
});
assert.equal(lab.status, 200);
assert.equal((await lab.json()).alteredVerifies, false);

const outside = await signIn(outsider);
assert.equal(
  (
    await fetch(origin + "/api/evidencia/" + evidence.id, {
      headers: { Cookie: outside },
    })
  ).status,
  403,
);
const lector = await signIn(reader);
assert.equal(
  (
    await fetch(origin + "/api/evidencia/" + evidence.id, {
      headers: { Cookie: lector },
    })
  ).status,
  403,
);
const report = await fetch(origin + "/api/informe/" + demoIds.closed, {
  headers: { Cookie: lector },
});
assert.equal(report.status, 200);
assert.equal((await report.json()).status, "closed");
assert.equal(
  (
    await fetch(origin + "/api/informe/" + demoIds.open, {
      headers: { Cookie: lector },
    })
  ).status,
  403,
);
await Promise.all(
  [cookie, outside, lector].map((token) =>
    fetch(origin + "/api/sesion", {
      method: "POST",
      headers: {
        Cookie: token,
        Origin: origin,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ operation: "logout" }),
    }),
  ),
);
console.log(
  "HTTP verificado: login, cookies, origen, evaluación de Franz, descarga privada, comparación, laboratorio y lector.",
);

const testDb = await openDatabase({
  connectionString: process.env.CD_DATABASE_URL,
});
const temporary = {
  id: randomUUID(),
  email: randomUUID() + "@custodia.test",
  role: "admin",
};
const ephemeralPassword = randomBytes(24).toString("base64url");
async function postSession(cookie, operation, fields = {}) {
  return fetch(origin + "/api/sesion", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: origin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ operation, ...fields }),
  });
}
try {
  await testDb.transaction(async (tx) => {
    await tx.query(
      "insert into auth.users(id,email,password_hash) values($1,$2,$3)",
      [temporary.id, temporary.email, await passwordHash(ephemeralPassword)],
    );
    await tx.query(
      "insert into cd.profiles(id,display_name,role) values($1,'Administración QA temporal','admin')",
      [temporary.id],
    );
  });
  const first = await signIn(temporary, ephemeralPassword);
  const preMfa = await fetch(origin + "/panel/administracion", {
    headers: { Cookie: first },
    redirect: "manual",
  });
  assert.match(
    preMfa.headers.get("location") || (await preMfa.text()),
    /\/mfa/,
  );
  const enrollment = await postSession(first, "mfa.enroll");
  assert.equal(enrollment.status, 200);
  const { data: challenge } = await enrollment.json();
  assert.equal(challenge.configured, false);
  const invalid = await postSession(first, "mfa.verify", { code: "ABC123" });
  assert.equal(invalid.status, 422);
  const totp = new OTPAuth.TOTP({
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(challenge.secret),
  });
  const verified = await postSession(first, "mfa.verify", {
    code: totp.generate(),
  });
  assert.equal(verified.status, 200);
  const upgraded = verified.headers
    .getSetCookie()
    .find((header) => header.startsWith("custodia_local="))
    .split(";")[0];
  assert.notEqual(first, upgraded);
  const dashboard = await fetch(origin + "/panel/administracion", {
    headers: { Cookie: upgraded },
    redirect: "manual",
  });
  assert.equal(dashboard.status, 200);
  assert.match(await dashboard.text(), /Administración QA temporal/);
  await postSession(upgraded, "logout");
  console.log(
    "TOTP verificado por HTTP: acceso previo bloqueado, configuración, rotación de sesión y acceso privilegiado.",
  );
} finally {
  await testDb.transaction(async (tx) => {
    await tx.query("delete from local_auth.sessions where user_id=$1", [
      temporary.id,
    ]);
    await tx.query(
      "delete from cd.profiles where id=$1 and display_name='Administración QA temporal'",
      [temporary.id],
    );
    await tx.query("delete from auth.users where id=$1 and email=$2", [
      temporary.id,
      temporary.email,
    ]);
  });
  await testDb.close();
}
