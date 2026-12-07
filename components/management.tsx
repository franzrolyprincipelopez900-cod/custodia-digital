import Link from "next/link";
import { ActionForm } from "./forms";
import { Accordion, Badge, Empty, Intro, Options, Panel } from "./ui";
import {
  dateTime,
  personName,
  titleOf,
  type AuditEvent,
  type Workspace,
} from "@/lib/view-data";
import type { Profile } from "@/lib/server";

const roleOptions = ["analyst", "auditor", "reader", "admin"];
function RoleOptions() {
  return (
    <>
      {roleOptions.map((role) => (
        <option key={role} value={role}>
          {titleOf(role)}
        </option>
      ))}
    </>
  );
}

export function Admin({
  data,
  profile,
  inviteEnabled,
}: {
  data: Workspace;
  profile: Profile;
  inviteEnabled: boolean;
}) {
  const members = data.members ?? [];
  const areas = data.areas ?? [];
  const identities = data.identities ?? [];
  return (
    <div className="stack">
      <Intro
        title="Administración del sistema"
        description="Gestiona cuentas, altas y bajas y el alcance por área."
      />
      <div className="grid">
        {inviteEnabled ? (
          <Accordion title="Invitar cuenta">
            <ActionForm operation="admin.invite" button="Crear invitación">
              <label>
                Nombre
                <input name="name" required minLength={2} maxLength={120} />
              </label>
              <label>
                Correo
                <input name="email" type="email" required maxLength={254} />
              </label>
              <label>
                Rol
                <select name="role">
                  <RoleOptions />
                </select>
              </label>
            </ActionForm>
          </Accordion>
        ) : (
          <Accordion title="Dar de alta una cuenta">
            <p>
              Crea la identidad en{" "}
              <strong>Supabase → Authentication → Users</strong>. Después
              regresa aquí y asigna su perfil.
            </p>
          </Accordion>
        )}
        <Accordion title="Crear área">
          <ActionForm operation="admin.area" button="Guardar área">
            <label>
              Nombre del área
              <input name="name" required minLength={3} maxLength={100} />
            </label>
          </ActionForm>
        </Accordion>
      </div>
      {!!identities.length && (
        <Accordion title="Asignar un perfil a una identidad existente">
          <ActionForm operation="admin.member" button="Asignar perfil">
            <input name="active" type="hidden" value="true" />
            <label>
              Cuenta
              <select name="id" required>
                {identities.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.email}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nombre
              <input name="name" required minLength={2} maxLength={120} />
            </label>
            <label>
              Rol
              <select name="role">
                <RoleOptions />
              </select>
            </label>
          </ActionForm>
        </Accordion>
      )}
      <Panel title="Cuentas">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cuenta</th>
                <th>Rol</th>
                <th>Áreas</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {members.map((member) => (
                <tr key={member.id}>
                  <td>
                    <strong>{personName(member.display_name)}</strong>
                    {member.email && (
                      <div className="dense-note">{member.email}</div>
                    )}
                  </td>
                  <td>{titleOf(member.role)}</td>
                  <td>
                    {areas
                      .filter((area) => member.area_ids.includes(area.id))
                      .map((area) => area.name)
                      .join(", ") || "—"}
                  </td>
                  <td>
                    <Badge value={member.active ? "active" : "inactive"} />
                  </td>
                  <td>
                    {member.id === profile.id ? (
                      <span className="muted">Tu cuenta</span>
                    ) : (
                      <ActionForm
                        operation="admin.member"
                        compact
                        tone={member.active ? "danger" : "secondary"}
                        button={member.active ? "Desactivar" : "Reactivar"}
                      >
                        <input type="hidden" name="id" value={member.id} />
                        <input
                          type="hidden"
                          name="name"
                          value={member.display_name}
                        />
                        <input type="hidden" name="role" value={member.role} />
                        <input
                          type="hidden"
                          name="active"
                          value={String(!member.active)}
                        />
                      </ActionForm>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      {!!areas.length && (
        <Accordion title="Cambiar el ámbito de una cuenta">
          <ActionForm operation="admin.membership" button="Guardar ámbito">
            <label>
              Cuenta
              <select name="id" required>
                {members
                  .filter((m) => ["analyst", "auditor"].includes(m.role))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {personName(m.display_name)}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Área
              <select name="area_id" required>
                <Options items={areas} />
              </select>
            </label>
            <label>
              Acción
              <select name="assign">
                <option value="true">Asignar área</option>
                <option value="false">Retirar área</option>
              </select>
            </label>
          </ActionForm>
        </Accordion>
      )}
    </div>
  );
}

export function Catalog({
  data,
  profile,
}: {
  data: Workspace;
  profile: Profile;
}) {
  return (
    <div className="stack">
      <Intro
        title="Políticas y catálogo"
        description="Consulta las políticas aprobadas y los criterios que se usan en las evaluaciones."
      />
      {profile.role === "admin" && (
        <div className="grid">
          <Accordion title="Publicar versión de política">
            <ActionForm operation="admin.policy" button="Publicar política">
              <label>
                Código
                <input
                  name="code"
                  placeholder="POL-ACCESO"
                  pattern="POL-[A-Z0-9]{2,16}"
                  required
                />
              </label>
              <label>
                Título
                <input name="title" required minLength={3} maxLength={160} />
              </label>
              <label className="wide">
                Contenido
                <textarea
                  name="body"
                  required
                  minLength={20}
                  maxLength={12000}
                />
              </label>
            </ActionForm>
          </Accordion>
          <Accordion title="Publicar versión de control">
            <ActionForm operation="admin.control" button="Publicar control">
              <label>
                Código
                <input
                  name="code"
                  placeholder="C03"
                  pattern="C[0-9]{2,3}"
                  required
                />
              </label>
              <label>
                Título
                <input name="title" minLength={3} maxLength={140} required />
              </label>
              <label className="wide">
                Criterio
                <textarea
                  name="criteria"
                  required
                  minLength={8}
                  maxLength={1500}
                />
              </label>
              <label className="wide">
                Evidencia esperada
                <textarea
                  name="evidence_expected"
                  required
                  minLength={5}
                  maxLength={1500}
                />
              </label>
              <label>
                Referencia
                <input
                  name="reference"
                  required
                  minLength={3}
                  maxLength={180}
                />
              </label>
              <label>
                Fuente HTTPS
                <input type="url" name="source_url" />
              </label>
            </ActionForm>
          </Accordion>
        </div>
      )}
      <Panel title="Políticas aprobadas">
        {data.policies?.length ? (
          <div className="stack-narrow">
            {data.policies.map((item) => (
              <details key={item.id}>
                <summary>
                  <strong>
                    {item.code} · {item.title}
                  </strong>{" "}
                  · v{item.version}
                </summary>
                <p className="dense-note">{dateTime(item.approved_at)}</p>
                <p className="preline">{item.body}</p>
              </details>
            ))}
          </div>
        ) : (
          <Empty>Aún no hay políticas publicadas.</Empty>
        )}
      </Panel>
      <Panel title="Controles vigentes">
        <div className="catalog-list">
          {data.controls?.map((item) => (
            <details key={item.id}>
              <summary>
                <code>{item.code}</code> <strong>{item.title}</strong>
                <small>v{item.version}</small>
              </summary>
              <div className="catalog-detail">
                <p>{item.criteria}</p>
                <p>
                  <strong>Evidencia esperada</strong> {item.evidence_expected}
                </p>
                {item.source_url ? (
                  <a href={item.source_url} rel="noreferrer">
                    {item.reference}
                  </a>
                ) : (
                  <p>{item.reference}</p>
                )}
              </div>
            </details>
          ))}
        </div>
      </Panel>
    </div>
  );
}

const auditLabels: Record<string, string> = {
  "demo.prepared": "Datos de demostración preparados",
  "evaluation.created": "Evaluación creada",
  "evaluation.submitted": "Evaluación enviada",
  "evaluation.closed": "Evaluación cerrada",
  "check.reviewed": "Control revisado",
  "evidence.added": "Evidencia adjuntada",
  "evidence.verified": "Huella verificada",
  "evidence.downloaded": "Descarga de evidencia",
  "finding.opened": "Hallazgo abierto",
  "finding.submitted": "Corrección presentada",
  "finding.closed": "Hallazgo cerrado",
  "finding.returned": "Corrección devuelta",
  "report.shared": "Informe compartido",
  "report.unshared": "Acceso a informe retirado",
  "process.created": "Proceso registrado",
  "asset.created": "Activo registrado",
  "risk.created": "Riesgo registrado",
  "risk.residual_reviewed": "Riesgo residual revisado",
  "incident.create": "Incidente registrado",
  "incident.assess": "Incidente clasificado",
  "incident.respond": "Respuesta registrada",
  "incident.resolve": "Incidente resuelto",
  "privacy.create": "Solicitud registrada",
  "privacy.verify": "Identidad verificada",
  "privacy.answer": "Solicitud respondida",
  "area.created": "Área creada",
  "member.saved": "Perfil actualizado",
  "member.scope_changed": "Ámbito actualizado",
  "control.published": "Control publicado",
  "policy.published": "Política publicada",
};

export function Audit({
  rows,
  evaluation,
}: {
  rows: AuditEvent[];
  evaluation?: string;
}) {
  const next = new URLSearchParams();
  if (rows.length === 100) next.set("antes", String(rows.at(-1)?.id));
  if (evaluation) next.set("evaluacion", evaluation);
  return (
    <div className="stack">
      <Intro
        title="Bitácora"
        description="Cronología de operaciones y decisiones dentro del ámbito de tu cuenta."
      />
      {evaluation && (
        <Link href={"/panel/evaluaciones/" + evaluation}>
          Volver a la evaluación
        </Link>
      )}
      <Panel>
        {rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha en Lima</th>
                  <th>Actor</th>
                  <th>Acción</th>
                  <th>Resultado</th>
                  <th>Identificador</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((entry) => (
                  <tr key={entry.id}>
                    <td>{dateTime(entry.created_at)}</td>
                    <td>
                      {entry.actor ? personName(entry.actor) : "Sistema"}
                      <div className="dense-note">{entry.area}</div>
                    </td>
                    <td>{auditLabels[entry.action] ?? entry.action}</td>
                    <td>
                      <Badge value={entry.result} />
                    </td>
                    <td>
                      <code className="hash">{entry.correlation_id}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No hay eventos en esta página.</Empty>
        )}
      </Panel>
      {rows.length === 100 && (
        <Link href={"?" + next.toString()}>Ver eventos anteriores</Link>
      )}
    </div>
  );
}
