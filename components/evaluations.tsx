import Form from "next/form";
import Link from "next/link";
import { EvaluationForm } from "./evaluation-form";
import { CaseWorkflow } from "./case-workflow";
import { Accordion, Badge, Empty, Intro, Options, Panel } from "./ui";
import {
  dateOnly,
  dateTime,
  dueStatus,
  limaToday,
  periodOf,
  riskLevel,
  type Check,
  type DueFinding,
  type Evaluation,
  type Workspace,
} from "@/lib/view-data";
import type { Profile } from "@/lib/server";

export function EvaluationTable({
  rows,
  reading = false,
}: {
  rows: Evaluation[];
  reading?: boolean;
}) {
  if (!rows.length)
    return (
      <Empty>
        {reading
          ? "Todavía no tienes informes compartidos."
          : "Aún no hay evaluaciones para mostrar."}
      </Empty>
    );
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Evaluación</th>
            <th>Proceso</th>
            <th>Período</th>
            <th>Estado</th>
            {!reading && <th>Hallazgos abiertos</th>}
            <th>Acceso</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((item) => (
            <tr key={item.id}>
              <td>
                <strong>{item.title}</strong>
              </td>
              <td>{item.process}</td>
              <td>{periodOf(item.period)}</td>
              <td>
                <Badge value={item.status} />
              </td>
              {!reading && <td>{item.open_findings ?? 0}</td>}
              <td>
                <Link
                  href={
                    "/panel/" +
                    (reading ? "informes" : "evaluaciones") +
                    "/" +
                    item.id
                  }
                >
                  {reading ? "Ver informe" : "Abrir evaluación"}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export type EvaluationFilters = Partial<
  Record<"estado" | "proceso" | "area" | "periodo", string | string[]>
>;

const evaluationStates = [
  { id: "draft", name: "Borrador" },
  { id: "review", name: "En revisión" },
  { id: "closed", name: "Cerrada" },
];

export function Evaluations({
  data,
  profile,
  filters,
}: {
  data: Workspace;
  profile: Profile;
  filters: EvaluationFilters;
}) {
  const processes = data.processes ?? [];
  const areas = data.areas ?? [];
  const auditors = data.auditors ?? [];
  const area = areas.find((item) => item.id === filters.area)?.id ?? "";
  const process =
    processes.find((item) => item.id === filters.proceso)?.id ?? "";
  const period =
    typeof filters.periodo === "string" &&
    /^\d{4}-(0[1-9]|1[0-2])$/.test(filters.periodo)
      ? filters.periodo
      : "";
  const status =
    evaluationStates.find((item) => item.id === filters.estado)?.id ?? "";
  const processesById = new Map(processes.map((item) => [item.id, item]));
  const items = (data.evaluations ?? []).filter(
    (item) =>
      (!status || item.status === status) &&
      (!process || item.process_id === process) &&
      (!area ||
        (item.process_id &&
          processesById.get(item.process_id)?.area_id === area)) &&
      (!period || item.period.startsWith(period + "-")),
  );
  return (
    <div className="stack">
      <Intro
        title="Evaluaciones"
        description="Registra un período, revisa controles y documenta los resultados."
      />
      {profile.role === "analyst" && !!processes.length && (
        <Accordion title="Nueva evaluación">
          <EvaluationForm
            processes={processes}
            auditors={auditors}
            period={limaToday().slice(0, 7)}
          />
        </Accordion>
      )}
      <Panel title="Filtros" className="no-print">
        <Form
          action="/panel/evaluaciones"
          className="form-grid"
          key={[area, process, period, status].join("/")}
        >
          <label>
            Proceso
            <select name="proceso" defaultValue={process}>
              <option value="">Todos</option>
              {processes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.area}
                </option>
              ))}
            </select>
          </label>
          <label>
            Área
            <select name="area" defaultValue={area}>
              <option value="">Todas</option>
              <Options items={areas} />
            </select>
          </label>
          <label>
            Estado
            <select name="estado" defaultValue={status}>
              <option value="">Todos</option>
              <Options items={evaluationStates} />
            </select>
          </label>
          <label>
            Período
            <input type="month" name="periodo" defaultValue={period} />
          </label>
          <div className="form-action row-actions">
            <button type="submit" className="button primary">
              Aplicar filtros
            </button>
            {(area || process || period || status) && (
              <Link className="button secondary" href="/panel/evaluaciones">
                Limpiar filtros
              </Link>
            )}
          </div>
        </Form>
      </Panel>
      <Panel>
        <EvaluationTable rows={items} />
      </Panel>
    </div>
  );
}
export function selectedEvaluation(
  evaluations: Evaluation[],
  requested?: string,
) {
  const courseCaseId = "f3ca2d3d-2d28-4e68-af8b-89ecc480cb9a";
  return (
    evaluations.find((item) => item.id === requested) ??
    evaluations.find(
      (item) => item.id === courseCaseId && item.status === "review",
    ) ??
    evaluations.find((item) => item.status === "review") ??
    evaluations[0]
  );
}

export function Start({
  profile,
  data,
  due,
  partialDeadlines,
  active,
  checks,
}: {
  profile: Profile;
  data: Workspace;
  due: DueFinding[];
  partialDeadlines: boolean;
  active?: Evaluation;
  checks?: Check[];
}) {
  const evaluations = data.evaluations ?? [];
  if (profile.role === "reader")
    return (
      <>
        <Intro
          title="Informes compartidos"
          description="Informes cerrados que Jefatura de Seguridad ha compartido con tu cuenta."
        />
        <Panel>
          <EvaluationTable reading rows={evaluations} />
        </Panel>
      </>
    );
  if (profile.role === "admin")
    return (
      <div className="stack">
        <Intro
          title="Administración del sistema"
          description="Cuentas, áreas, accesos y catálogo de controles."
        />
        <div className="tiles">
          <Link className="tile" href="/panel/administracion">
            <strong>
              {(data.members ?? []).filter((m) => m.active).length}
            </strong>
            Cuentas activas
          </Link>
          <Link className="tile" href="/panel/administracion">
            <strong>{data.areas?.length ?? 0}</strong>Áreas
          </Link>
          <Link className="tile" href="/panel/controles">
            <strong>{data.controls?.length ?? 0}</strong>Controles vigentes
          </Link>
          <Link className="tile" href="/panel/controles">
            <strong>{data.policies?.length ?? 0}</strong>Versiones de políticas
          </Link>
        </div>
        <Panel title="Marco normativo">
          <p>Consulta las cuatro referencias y sus controles asociados.</p>
          <Link href="/panel/marco-normativo">Abrir referencias →</Link>
        </Panel>
      </div>
    );
  const pass = active?.counts?.pass ?? 0;
  const fail = active?.counts?.fail ?? 0;
  const pending = active?.counts?.pending ?? 0;
  const applicable = pass + fail + pending;
  const coverage = applicable
    ? Math.round(((pass + fail) / applicable) * 100)
    : null;
  const process = data.processes?.find(
    (item) => item.id === active?.process_id,
  );
  const assets = new Set(
    data.assets
      ?.filter((item) => item.process_id === process?.id)
      .map((item) => item.id),
  );
  const scenario = data.risks?.find((item) => assets.has(item.asset_id));
  return (
    <div className="stack">
      <Intro
        title="Mesa de trabajo"
        description={
          profile.role === "analyst"
            ? "Elige un expediente, ejecuta las pruebas y entrega la evidencia a Jefatura de Seguridad."
            : "Reproduce las pruebas del expediente, examina las evidencias y registra tu veredicto."
        }
      />
      {active && (
        <section className="dashboard-feature">
          <div className="stack-narrow">
            <div className="row-actions">
              <Badge value={active.status} />
              <span>{periodOf(active.period)}</span>
            </div>
            <h2>{active.title}</h2>
            <p>{process?.description || active.process}</p>
            <div className="row-actions">
              <Link
                href={"/panel/evaluaciones/" + active.id}
                className="button feature-primary"
              >
                Abrir checklist
              </Link>
              <Link
                href={"/panel/informes/" + active.id}
                className="button feature-plain"
              >
                Ver informe
              </Link>
            </div>
          </div>
          <div className="feature-progress">
            {coverage === null ? (
              <strong>Sin controles aplicables</strong>
            ) : (
              <>
                <strong>{coverage}%</strong>
                <span>Cobertura de revisión</span>
                <progress
                  value={coverage}
                  max={100}
                  aria-label="Cobertura de revisión"
                />
              </>
            )}
            <span>
              Cumple {pass} · No cumple {fail} · Pendiente {pending}
            </span>
          </div>
        </section>
      )}
      {scenario && (
        <details className="panel accordion">
          <summary>{scenario.title}</summary>
          <dl className="key-values accordion-content">
            <div>
              <dt>Activo</dt>
              <dd>{scenario.asset}</dd>
            </div>
            <div>
              <dt>Qué ocurrió</dt>
              <dd>
                {scenario.vulnerability} {scenario.consequence}
              </dd>
            </div>
            <div>
              <dt>Acción del responsable</dt>
              <dd>{scenario.plan}</dd>
            </div>
          </dl>
        </details>
      )}
      {active && checks && <CaseWorkflow record={active} checks={checks} />}
      {active && evaluations.length > 1 && (
        <details className="panel accordion">
          <summary>Cambiar de evaluación</summary>
          <Form action="/panel/inicio" className="form-grid accordion-content">
            <label>
              Evaluación
              <select name="evaluacion" defaultValue={active.id}>
                {evaluations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-action">
              <button className="button secondary">
                Mostrar en la mesa de trabajo
              </button>
            </div>
          </Form>
        </details>
      )}
      <div className="tiles">
        <Link className="tile" href="/panel/evaluaciones">
          <strong>{evaluations.length}</strong>Evaluaciones
        </Link>
        <Link className="tile" href="/panel/evaluaciones?estado=review">
          <strong>
            {evaluations.filter((i) => i.status === "review").length}
          </strong>
          En revisión
        </Link>
        <Link className="tile" href="/panel/evaluaciones?estado=review">
          <strong>
            {evaluations.reduce((sum, i) => sum + (i.open_findings ?? 0), 0)}
          </strong>
          Hallazgos abiertos
        </Link>
        <Link className="tile" href="/panel/riesgos">
          <strong>
            {
              (data.risks ?? []).filter(
                (i) => riskLevel(i.residual_score ?? i.score) === "high",
              ).length
            }
          </strong>
          Riesgos altos
        </Link>
        <Link className="tile" href="/panel/incidentes">
          <strong>
            {
              (data.incidents ?? []).filter((i) => i.status !== "resolved")
                .length
            }
          </strong>
          Incidentes abiertos
        </Link>
      </div>
      <div className="dashboard-columns">
        <Panel title="Evaluaciones recientes">
          {evaluations.length ? (
            <ul className="deadline-list">
              {evaluations.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <div>
                    <Link href={"/panel/evaluaciones/" + item.id}>
                      {item.title}
                    </Link>
                    <small>
                      {item.process} · {periodOf(item.period)}
                    </small>
                  </div>
                  <Badge value={item.status} />
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aún no hay evaluaciones para mostrar.</Empty>
          )}
        </Panel>
        <Panel title="Vencimientos">
          {!due.length && (
            <Empty>
              {partialDeadlines
                ? "No se pudieron cargar todos los plazos."
                : "Sin hallazgos abiertos."}
            </Empty>
          )}
          <ul className="deadline-list">
            {due.slice(0, 5).map((item) => (
              <li key={item.evaluationId + item.code}>
                <div>
                  <Link
                    href={
                      "/panel/evaluaciones/" +
                      item.evaluationId +
                      "?control=" +
                      item.code +
                      "#control-" +
                      item.code
                    }
                  >
                    {item.code} · {item.control}
                  </Link>
                  <small>
                    {item.evaluationTitle} · {dateOnly(item.due)}
                  </small>
                </div>
                <Badge value={dueStatus(item.due)} />
              </li>
            ))}
            {data.incidents
              ?.filter(
                (item) => item.deadlines.anpd && item.status !== "resolved",
              )
              .slice(0, 3)
              .map((item) => (
                <li key={item.id}>
                  <div>
                    <Link href="/panel/incidentes">{item.title}</Link>
                    <small>Plazo ANPD · {dateTime(item.deadlines.anpd)}</small>
                  </div>
                </li>
              ))}
          </ul>
          {partialDeadlines && due.length > 0 && (
            <p className="muted">
              Mostrando los plazos disponibles de las evaluaciones recientes.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );
}
