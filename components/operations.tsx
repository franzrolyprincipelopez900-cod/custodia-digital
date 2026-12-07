import { ActionForm } from "./forms";
import {
  Accordion,
  Badge,
  Empty,
  Intro,
  KeyValues,
  Options,
  Panel,
  UpdateFields,
} from "./ui";
import {
  dateOnly,
  dateTime,
  dueStatus,
  limaToday,
  riskLevel,
  titleOf,
  type Risk,
  type Workspace,
} from "@/lib/view-data";
import type { Profile } from "@/lib/server";
import { RiskMethods, type RiskCheckContext } from "./risk-methods";

const scale = [1, 2, 3];
function ScoreField({
  name,
  label,
  value = 2,
}: {
  name: string;
  label: string;
  value?: number;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {scale.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Processes({
  data,
  profile,
}: {
  data: Workspace;
  profile: Profile;
}) {
  const processes = data.processes ?? [];
  const assets = data.assets ?? [];
  return (
    <div className="stack">
      <Intro
        title="Procesos y activos"
        description="Define el alcance de tu área e identifica la información que se debe proteger."
      />
      {profile.role === "analyst" && !!data.areas?.length && (
        <div className="grid">
          <Accordion title="Registrar proceso">
            <ActionForm operation="process.create" button="Guardar proceso">
              <label>
                Nombre
                <input name="name" required minLength={3} maxLength={120} />
              </label>
              <label>
                Área
                <select name="area_id" required>
                  <Options items={data.areas} />
                </select>
              </label>
              <label className="wide">
                Descripción
                <textarea
                  name="description"
                  required
                  minLength={5}
                  maxLength={3000}
                />
              </label>
            </ActionForm>
          </Accordion>
          {!!processes.length && (
            <Accordion title="Registrar activo">
              <ActionForm operation="asset.create" button="Guardar activo">
                <label>
                  Nombre
                  <input name="name" required minLength={3} maxLength={120} />
                </label>
                <label>
                  Proceso
                  <select name="process_id" required>
                    <Options items={processes} />
                  </select>
                </label>
                <label className="wide">
                  Descripción
                  <textarea
                    name="description"
                    required
                    minLength={5}
                    maxLength={2000}
                  />
                </label>
                <label>
                  Contenedor
                  <input
                    name="container"
                    required
                    minLength={3}
                    maxLength={160}
                  />
                </label>
                <label>
                  Tipo
                  <select name="container_type">
                    <option value="technical">Técnico</option>
                    <option value="physical">Físico</option>
                    <option value="human">Humano</option>
                  </select>
                </label>
                <ScoreField name="confidentiality" label="Confidencialidad" />
                <ScoreField name="integrity" label="Integridad" />
                <ScoreField name="availability" label="Disponibilidad" />
              </ActionForm>
            </Accordion>
          )}
        </div>
      )}
      {!processes.length && (
        <Panel>
          <Empty>Aún no hay procesos en tu ámbito.</Empty>
        </Panel>
      )}
      {processes.map((item) => (
        <Panel title={item.name} key={item.id}>
          <div className="stack">
            <KeyValues
              items={[
                ["Área", item.area],
                ["Responsable", item.owner],
                ["Descripción", item.description],
              ]}
            />
            <h3>Activos asociados</h3>
            {assets.some((x) => x.process_id === item.id) ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Activo</th>
                      <th>Contenedor</th>
                      <th>Confidencialidad</th>
                      <th>Integridad</th>
                      <th>Disponibilidad</th>
                    </tr>
                  </thead>
                  <tbody>
                    {assets
                      .filter((x) => x.process_id === item.id)
                      .map((asset) => (
                        <tr key={asset.id}>
                          <td>
                            <strong>{asset.name}</strong>
                            <div className="dense-note">
                              {asset.description}
                            </div>
                          </td>
                          <td>
                            {asset.container}
                            <div className="dense-note">
                              {titleOf(asset.container_type)}
                            </div>
                          </td>
                          <td>{asset.confidentiality}</td>
                          <td>{asset.integrity}</td>
                          <td>{asset.availability}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Todavía no hay activos para este proceso.</Empty>
            )}
          </div>
        </Panel>
      ))}
    </div>
  );
}

function RiskMatrix({ risks }: { risks: Risk[] }) {
  const matrix = new Map<number, number>();
  for (const risk of risks) {
    const impact = risk.residual_impact ?? risk.impact;
    const probability = risk.residual_probability ?? risk.probability;
    const cell = impact * 10 + probability;
    matrix.set(cell, (matrix.get(cell) ?? 0) + 1);
  }
  return (
    <Panel title="Matriz operativa vigente · 3 × 3" className="risk-matrix">
      <p className="muted">
        Probabilidad × impacto. Se usa el valor residual cuando ya fue
        verificado.
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">Impacto ↓ / Probabilidad →</th>
              {scale.map((n) => (
                <th scope="col" key={n}>
                  {n}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[3, 2, 1].map((impact) => (
              <tr key={impact}>
                <th scope="row">{impact}</th>
                {scale.map((probability) => {
                  const level = riskLevel(impact * probability);
                  const count = matrix.get(impact * 10 + probability) ?? 0;
                  return (
                    <td key={probability} className={"matrix-cell " + level}>
                      <strong>{count}</strong>
                      <span>
                        {titleOf(level)} · {impact * probability}/9
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

export function Risks({
  data,
  profile,
  processId,
  initialRisk,
  context,
}: {
  data: Workspace;
  profile: Profile;
  processId?: string;
  initialRisk?: string;
  context?: RiskCheckContext;
}) {
  const assets = (data.assets ?? []).filter(
    (a) => !processId || a.process_id === processId,
  );
  const assetIds = new Set(assets.map((a) => a.id));
  const risks = (data.risks ?? []).filter((r) => assetIds.has(r.asset_id));
  const owners = new Map(
    [...(data.processes ?? []), ...assets].map((item) => [
      item.owner_id,
      item.owner,
    ]),
  );
  owners.set(profile.id, profile.display_name);
  return (
    <div className="stack">
      <Intro
        title="Riesgos"
        description="Evalúa escenarios, prioriza su tratamiento y verifica el riesgo residual."
      />
      <RiskMethods
        risks={risks}
        assets={assets}
        owners={owners}
        profileId={profile.id}
        canEdit={profile.role === "analyst"}
        processId={processId}
        initialRisk={initialRisk}
        context={context}
      />
      {profile.role === "analyst" && !!assets.length && (
        <Accordion title="Registrar riesgo">
          <ActionForm operation="risk.create" button="Guardar riesgo">
            <label className="wide">
              Escenario
              <input name="title" required minLength={3} maxLength={160} />
            </label>
            <label>
              Activo
              <select name="asset_id" required>
                <Options items={assets} />
              </select>
            </label>
            <label>
              Control asociado
              <select name="control_id">
                <option value="">Sin vínculo</option>
                {data.controls?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} · {c.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Amenaza
              <textarea name="threat" required minLength={5} maxLength={1500} />
            </label>
            <label>
              Vulnerabilidad
              <textarea
                name="vulnerability"
                required
                minLength={5}
                maxLength={1500}
              />
            </label>
            <label className="wide">
              Consecuencia
              <textarea
                name="consequence"
                required
                minLength={5}
                maxLength={1500}
              />
            </label>
            <ScoreField name="probability" label="Probabilidad" />
            <ScoreField name="impact" label="Impacto" />
            <label className="wide">
              Justificación de la valoración
              <textarea
                name="rationale"
                required
                minLength={8}
                maxLength={1500}
              />
            </label>
            <label>
              Tratamiento
              <select name="treatment">
                {["reduce", "accept", "avoid", "transfer"].map((kind) => (
                  <option key={kind} value={kind}>
                    {titleOf(kind)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Fecha objetivo
              <input type="date" name="due_on" min={limaToday()} required />
            </label>
            <label className="wide">
              Plan de tratamiento
              <textarea name="plan" required minLength={8} maxLength={1500} />
            </label>
          </ActionForm>
        </Accordion>
      )}
      {risks.length > 0 && <RiskMatrix risks={risks} />}
      {risks.map((risk) => (
        <Panel key={risk.id}>
          <div className="record">
            <div className="record-head">
              <div>
                <h2>{risk.title}</h2>
                <small>{risk.asset}</small>
              </div>
              <div className="pill-row">
                <Badge value={riskLevel(risk.residual_score ?? risk.score)} />
                <strong>{risk.residual_score ?? risk.score}/9</strong>
              </div>
            </div>
            <div className="row-actions">
              <span className="muted">
                Fecha objetivo {dateOnly(risk.due_on)}
              </span>
              {risk.residual_score === null && (
                <Badge value={dueStatus(risk.due_on)} />
              )}
            </div>
            <details>
              <summary>Escenario, tratamiento y verificación</summary>
              <div className="accordion-content stack-narrow">
                <KeyValues
                  items={[
                    ["Amenaza", risk.threat],
                    ["Vulnerabilidad", risk.vulnerability],
                    ["Consecuencia", risk.consequence],
                    ["Justificación", risk.rationale],
                    [
                      "Tratamiento",
                      titleOf(risk.treatment) + " · " + risk.plan,
                    ],
                    ["Control", risk.control ?? "—"],
                    [
                      "Valor inicial",
                      risk.probability +
                        " × " +
                        risk.impact +
                        " = " +
                        risk.score,
                    ],
                    ["Valor residual", risk.residual_score ?? "Pendiente"],
                  ]}
                />
                {risk.verification && (
                  <p className="flow">{risk.verification}</p>
                )}
              </div>
            </details>
            {profile.role === "auditor" && (
              <details>
                <summary>Registrar verificación residual</summary>
                <ActionForm
                  operation="risk.verify"
                  button="Guardar valoración residual"
                >
                  <UpdateFields id={risk.id} version={risk.version} />
                  <ScoreField
                    name="probability"
                    label="Probabilidad residual"
                  />
                  <ScoreField name="impact" label="Impacto residual" />
                  <label className="wide">
                    Prueba realizada y resultado
                    <textarea
                      name="verification"
                      required
                      minLength={8}
                      maxLength={1500}
                    />
                  </label>
                </ActionForm>
              </details>
            )}
          </div>
        </Panel>
      ))}
    </div>
  );
}

export function Incidents({
  data,
  profile,
}: {
  data: Workspace;
  profile: Profile;
}) {
  const incidents = data.incidents ?? [];
  const processes = data.processes ?? [];
  return (
    <div className="stack">
      <Intro
        title="Incidentes"
        description="Documenta la clasificación, la respuesta y la recuperación. Los avisos se registran como simulación."
      />
      {profile.role === "analyst" && !!processes.length && (
        <Accordion title="Registrar incidente">
          <ActionForm operation="incident.create" button="Registrar incidente">
            <label>
              Título
              <input name="title" required minLength={3} maxLength={160} />
            </label>
            <label>
              Proceso
              <select name="process_id" required>
                <Options items={processes} />
              </select>
            </label>
            <label>
              Hora del hecho en Lima
              <input data-lima type="datetime-local" name="occurred_at" />
            </label>
            <label>
              Hora de conocimiento en Lima
              <input data-lima type="datetime-local" name="known_at" required />
            </label>
            <label className="wide">
              Descripción del caso ficticio
              <textarea
                name="description"
                required
                minLength={8}
                maxLength={3000}
              />
            </label>
          </ActionForm>
        </Accordion>
      )}
      {!incidents.length && (
        <Panel>
          <Empty>No hay incidentes registrados.</Empty>
        </Panel>
      )}
      {incidents.map((item) => {
        const owner =
          profile.role === "analyst" && item.owner_id === profile.id;
        return (
          <Panel key={item.id}>
            <div className="record">
              <div className="record-head">
                <h2>{item.title}</h2>
                <div className="pill-row">
                  <Badge value={item.status} />
                  {item.severity && <Badge value={item.severity} />}
                </div>
              </div>
              <p>{item.description}</p>
              <KeyValues
                items={[
                  ["Proceso", item.process],
                  ["Hora del hecho", dateTime(item.occurred_at)],
                  ["Conocimiento", dateTime(item.known_at)],
                  ["Clasificación", item.triage ?? "Pendiente"],
                  ["Medidas", item.measures ?? "—"],
                  ["Decisión de aviso", item.notification_decision ?? "—"],
                  ["Recuperación", item.recovery ?? "—"],
                ]}
              />
              {(item.deadlines.anpd ||
                item.deadlines.cnsd ||
                item.deadlines.titular ||
                item.deadlines.evaluate_cnsd_privacy) && (
                <div className="notice warning">
                  <strong>Plazos de referencia desde el conocimiento</strong>
                  {item.deadlines.anpd && (
                    <div>ANPD · {dateTime(item.deadlines.anpd)}</div>
                  )}
                  {item.deadlines.titular && (
                    <div>Titular · {dateTime(item.deadlines.titular)}</div>
                  )}
                  {item.deadlines.cnsd && (
                    <div>
                      CNSD por severidad crítica ·{" "}
                      {dateTime(item.deadlines.cnsd)}
                    </div>
                  )}
                  {item.deadlines.evaluate_cnsd_privacy && (
                    <div>
                      Evaluar el aviso al CNSD por tratamiento en entorno
                      digital.
                    </div>
                  )}
                </div>
              )}
              {owner && item.status === "reported" && (
                <details>
                  <summary>Clasificar incidente</summary>
                  <ActionForm
                    operation="incident.assess"
                    button="Guardar clasificación"
                  >
                    <UpdateFields id={item.id} version={item.version} />
                    <label>
                      Severidad
                      <select name="severity">
                        {["low", "medium", "high", "critical"].map((v) => (
                          <option key={v} value={v}>
                            {titleOf(v)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <fieldset>
                      <legend>Factores del caso</legend>
                      {[
                        ["personal_data", "Afecta datos personales"],
                        ["sensitive_data", "Incluye datos sensibles"],
                        ["large_volume", "Expone un volumen considerable"],
                        ["many_affected", "Puede afectar a muchas personas"],
                        ["rights_impact", "Afecta otros derechos del titular"],
                        ["digital", "Ocurre en entorno digital"],
                      ].map(([key, name]) => (
                        <label className="checkbox" key={key}>
                          <input type="checkbox" name={key} value="true" />
                          {name}
                        </label>
                      ))}
                    </fieldset>
                    <label className="wide">
                      Fundamento de la clasificación
                      <textarea
                        name="triage"
                        required
                        minLength={8}
                        maxLength={2000}
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
              {owner && item.status === "assessed" && (
                <details>
                  <summary>Registrar respuesta y borrador de aviso</summary>
                  <ActionForm
                    operation="incident.respond"
                    button="Guardar respuesta"
                  >
                    <UpdateFields id={item.id} version={item.version} />
                    <label className="wide">
                      Medidas de contención
                      <textarea
                        name="measures"
                        required
                        minLength={8}
                        maxLength={2000}
                      />
                    </label>
                    <label className="wide">
                      Decisión y borrador simulado
                      <textarea
                        name="notification_decision"
                        required
                        minLength={8}
                        maxLength={2000}
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
              {owner && item.status === "responding" && (
                <details>
                  <summary>Cerrar incidente</summary>
                  <ActionForm
                    operation="incident.resolve"
                    button="Cerrar incidente"
                  >
                    <UpdateFields id={item.id} version={item.version} />
                    <label className="wide">
                      Recuperación verificada y aprendizaje
                      <textarea
                        name="recovery"
                        required
                        minLength={8}
                        maxLength={2000}
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
            </div>
          </Panel>
        );
      })}
    </div>
  );
}

export function Privacy({
  data,
  profile,
}: {
  data: Workspace;
  profile: Profile;
}) {
  const processes = data.processes ?? [];
  const requests = data.privacy ?? [];
  return (
    <div className="stack">
      <Intro
        title="Privacidad"
        description="Ejercicio de solicitudes de acceso, rectificación, cancelación y oposición. Usa solo alias y casos simulados."
      />
      {profile.role === "analyst" && !!processes.length && (
        <Accordion title="Registrar solicitud">
          <ActionForm operation="privacy.create" button="Registrar solicitud">
            <label>
              Proceso
              <select name="process_id">
                <Options items={processes} />
              </select>
            </label>
            <label>
              Alias del caso
              <input name="alias" required minLength={3} maxLength={80} />
            </label>
            <label>
              Derecho
              <select name="kind">
                {["access", "rectification", "cancellation", "objection"].map(
                  (kind) => (
                    <option key={kind} value={kind}>
                      {titleOf(kind)}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              Fecha de recepción
              <input
                type="date"
                name="received_on"
                defaultValue={limaToday()}
                max={limaToday()}
                required
              />
            </label>
            <label className="wide">
              Detalle sin datos reales
              <textarea
                name="description"
                required
                minLength={8}
                maxLength={2000}
              />
            </label>
          </ActionForm>
        </Accordion>
      )}
      {!requests.length && (
        <Panel>
          <Empty>No hay solicitudes registradas.</Empty>
        </Panel>
      )}
      {requests.map((item) => (
        <Panel key={item.id}>
          <div className="record">
            <div className="record-head">
              <h2>
                {item.alias} · {titleOf(item.kind)}
              </h2>
              <Badge value={item.status} />
            </div>
            <p className="muted">
              {item.process} · {dateOnly(item.received_on)}
            </p>
            <details>
              <summary>Detalle y seguimiento</summary>
              <div className="accordion-content">
                <KeyValues
                  items={[
                    ["Solicitud", item.description],
                    ["Verificación", item.identity_note ?? "—"],
                    ["Respuesta", item.response ?? "—"],
                  ]}
                />
              </div>
            </details>
            {profile.role === "analyst" &&
              item.owner_id === profile.id &&
              item.status !== "answered" && (
                <details>
                  <summary>
                    {item.status === "received"
                      ? "Registrar verificación"
                      : "Registrar respuesta"}
                  </summary>
                  <ActionForm
                    operation={
                      item.status === "received"
                        ? "privacy.verify"
                        : "privacy.answer"
                    }
                    button="Guardar seguimiento"
                  >
                    <UpdateFields id={item.id} version={item.version} />
                    <label className="wide">
                      {item.status === "received"
                        ? "Cómo se verificó la identidad simulada"
                        : "Respuesta al solicitante"}
                      <textarea
                        name={
                          item.status === "received"
                            ? "identity_note"
                            : "response"
                        }
                        required
                        minLength={8}
                        maxLength={2000}
                      />
                    </label>
                  </ActionForm>
                </details>
              )}
          </div>
        </Panel>
      ))}
    </div>
  );
}
