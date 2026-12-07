import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { sha256 } from "../lib/database.mjs";

const derive = promisify(scrypt);
export async function passwordHash(password) {
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64);
  return salt.toString("hex") + ":" + key.toString("hex");
}

export const demoAccounts = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    email: "franz@custodia.test",
    name: "Franz Roly Principe Lopez",
    role: "analyst",
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    email: "auditoria@custodia.test",
    name: "Lucía Rivas",
    role: "auditor",
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    email: "admin@custodia.test",
    name: "Mariana Salas",
    role: "admin",
  },
  {
    id: "10000000-0000-4000-8000-000000000004",
    email: "docente@custodia.test",
    name: "Docente",
    role: "reader",
  },
  {
    id: "10000000-0000-4000-8000-000000000005",
    email: "tecnologia@custodia.test",
    name: "Diego Soto · Tecnología",
    role: "analyst",
  },
];
export const demoIds = {
  mesa: "20000000-0000-4000-8000-000000000001",
  tecnologia: "20000000-0000-4000-8000-000000000002",
  process: "30000000-0000-4000-8000-000000000001",
  access: "30000000-0000-4000-8000-000000000002",
  open: "40000000-0000-4000-8000-000000000001",
  closed: "40000000-0000-4000-8000-000000000002",
};

export function demoPdf(line) {
  const safe = line.replace(/[^\x20-\x7e]/g, "").replace(/[()\\]/g, "\\$&");
  const stream =
    "BT /F1 15 Tf 64 760 Td (Custodia Digital - ejercicio ficticio) Tj 0 -28 Td (" +
    safe +
    ") Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " +
      Buffer.byteLength(stream) +
      " >>\nstream\n" +
      stream +
      "endstream",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += index + 1 + " 0 obj\n" + object + "\nendobj\n";
  }
  const xref = Buffer.byteLength(pdf);
  pdf +=
    "xref\n0 6\n0000000000 65535 f \n" +
    offsets
      .map((offset) => String(offset).padStart(10, "0") + " 00000 n \n")
      .join("");
  return Buffer.from(
    pdf +
      "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
      xref +
      "\n%%EOF\n",
  );
}

async function attach(tx, checkId, authorId, filename, message) {
  const bytes = demoPdf(message);
  const [item] = await tx.query(
    "insert into cd.evidence(check_id,author_id,filename,mime,size,sha256,note) values($1,$2,$3,'application/pdf',$4,$5,$6) returning id",
    [
      checkId,
      authorId,
      filename,
      bytes.length,
      sha256(bytes),
      "Material ficticio de sustentación.",
    ],
  );
  await tx.query(
    "insert into cd.evidence_files(evidence_id,bytes) values($1,decode($2,'base64'))",
    [item.id, bytes.toString("base64")],
  );
  return item.id;
}

export async function seedDemo(
  db,
  credentials,
  { accounts = demoAccounts, existingIdentities = false } = {},
) {
  return db.transaction(async (tx) => {
    await tx.query("select pg_advisory_xact_lock(224560953)");
    const [existing] = await tx.query(
      "select id from cd.evaluations where id=$1",
      [demoIds.open],
    );
    if (existing) return false;
    for (const account of accounts) {
      if (!existingIdentities) {
        await tx.query(
          "insert into auth.users(id,email,password_hash) values($1,$2,$3)",
          [
            account.id,
            account.email,
            await passwordHash(credentials[account.email]),
          ],
        );
      }
      await tx.query(
        "insert into cd.profiles(id,display_name,role) values($1,$2,$3)",
        [account.id, account.name, account.role],
      );
    }
    const [franz, auditor, admin, reader, other] = accounts.map((x) => x.id);
    const {
      mesa,
      tecnologia,
      process: mesaProcess,
      access,
      open,
      closed,
    } = demoIds;
    await tx.query(
      "insert into cd.areas values($1,'Mesa de partes'),($2,'Tecnología')",
      [mesa, tecnologia],
    );
    await tx.query(
      "insert into cd.memberships values($1,$4),($2,$4),($2,$5),($3,$5)",
      [franz, auditor, other, mesa, tecnologia],
    );
    await tx.query(
      "insert into cd.processes(id,area_id,name,description,owner_id) values($1,$2,'Mesa de partes digital','Recepción y revisión de expedientes en una municipalidad ficticia.',$3),($4,$5,'Altas y bajas de acceso','Asignación, revisión y revocación de accesos del personal simulado.',$6)",
      [mesaProcess, mesa, franz, access, tecnologia, other],
    );
    await tx.query(
      "insert into cd.evaluations(id,process_id,period,title,created_by,auditor_id,status,submitted_at) values($1,$2,date_trunc('month',cd.today())::date,'Revisión de mesa de partes',$3,$4,'review',now()),($5,$6,(date_trunc('month',cd.today())-interval '1 month')::date,'Auditoría de acceso de ejemplo',$7,$4,'review',now()-interval '5 days')",
      [open, mesaProcess, franz, auditor, closed, access, other],
    );
    await tx.query(
      "insert into cd.checks(evaluation_id,control_id) select e.id,c.id from cd.evaluations e cross join cd.controls c where e.id in($1,$2) and c.active",
      [open, closed],
    );

    const checks = await tx.query(
      "select k.id,k.evaluation_id,c.code from cd.checks k join cd.controls c on c.id=k.control_id where k.evaluation_id in($1,$2)",
      [open, closed],
    );
    for (const check of checks) {
      const isOpen = check.evaluation_id === open;
      if (isOpen && !["C03", "C05"].includes(check.code)) continue;
      const verdict = isOpen
        ? check.code === "C03"
          ? "fail"
          : "pass"
        : ["C02", "C03", "C06", "C15"].includes(check.code)
          ? "pass"
          : "na";
      const rationale =
        verdict === "fail"
          ? "Una cuenta reasignada conservó lectura en un expediente ficticio. Se requiere corregir la membresía."
          : verdict === "na"
            ? "Control fuera del alcance de la muestra histórica, limitada al procedimiento de acceso de personal."
            : "El control pasó en el ejercicio sintético. Se adjunta el acta preparada para el caso académico.";
      const evidenceId =
        verdict === "na"
          ? null
          : await attach(
              tx,
              check.id,
              isOpen ? franz : other,
              check.code + "-acta-demo.pdf",
              verdict === "fail"
                ? "La cuenta reasignada conserva lectura: hallazgo simulado."
                : "Resultado conforme para el control " + check.code + ".",
            );
      await tx.query(
        "insert into cd.reviews(check_id,reviewer_id,previous,verdict,rationale,evidence_id) values($1,$2,'pending',$3,$4,$5)",
        [check.id, auditor, verdict, rationale, evidenceId],
      );
      await tx.query(
        "update cd.checks set verdict=$2,version=2,latest_review_at=now() where id=$1",
        [check.id, verdict],
      );
      if (verdict === "fail") {
        await tx.query(
          "insert into cd.findings(check_id,owner_id,opened_by,description,due_on) values($1,$2,$3,$4,cd.today()+7)",
          [check.id, franz, auditor, rationale],
        );
      }
    }
    await tx.query(
      "update cd.evaluations set status='closed',version=2,closed_at=now(),report=cd.report(id)||jsonb_build_object('status','closed','closed_at',now()) where id=$1",
      [closed],
    );
    await tx.query(
      "insert into cd.report_shares(evaluation_id,reader_id,created_by) values($1,$2,$3)",
      [closed, reader, auditor],
    );
    const [asset] = await tx.query(
      "insert into cd.assets(process_id,owner_id,name,description,container,container_type,confidentiality,integrity,availability) values($1,$2,'Expedientes sintéticos','Conjunto ficticio para probar permisos y recuperación.','Repositorio de documentos académicos','technical',3,3,3) returning id",
      [mesaProcess, franz],
    );
    await tx.query(
      "insert into cd.risks(asset_id,control_id,owner_id,title,threat,vulnerability,consequence,probability,impact,rationale,treatment,plan,due_on) values($1,(select id from cd.controls where code='C03' and active),$2,'Acceso residual tras reasignación','Lectura de expedientes por cuenta ajena al área.','Baja omitida en la membresía del usuario ficticio.','Exposición de expedientes de la muestra.',3,3,'El caso simulado conserva el permiso de lectura y afecta datos personales.','reduce','Retirar la membresía y repetir lectura y descarga desde el otro perfil.',cd.today()+7)",
      [asset.id, franz],
    );
    await tx.query(
      "insert into cd.incidents(process_id,owner_id,title,description,known_at,status,severity,personal_data,sensitive_data,large_volume,many_affected,rights_impact,digital,triage) values($1,$2,'Exposición simulada de expedientes','Un acceso residual se detectó durante el ejercicio con expedientes ficticios.',now()-interval '4 hours','assessed','critical',true,true,false,false,false,true,'Ejercicio académico. Se documentarán contención y decisión de aviso.')",
      [mesaProcess, franz],
    );
    await tx.query(
      "insert into cd.policies(code,version,title,body,approved_by) values('POL-ACCESO',1,'Acceso mínimo y baja de cuentas','Cada cuenta recibe el menor permiso necesario según su función. Los cambios de área se revisan y la baja se verifica repitiendo las operaciones de acceso. Las cuentas privilegiadas utilizan un segundo factor.',$1)",
      [admin],
    );
    await tx.query(
      "insert into cd.audit_events(actor_id,area_id,evaluation_id,action,resource_type,resource_id,metadata) values($1,$2,$3,'demo.prepared','evaluation',$3,'{\"synthetic\":true}')",
      [franz, mesa, open],
    );
    return true;
  });
}
