import Link from "next/link";
import { ActionForm } from "./forms";
import { LabReport } from "./lab-report";
import { KeyValues, UpdateFields } from "./ui";
import {
  accessExample,
  dimensions,
  evaluateMethods,
  isAccessExample,
  octaveAreas,
  pcmTolerance,
  type MethodInputs,
} from "@/lib/risk-methods";
import { evaluationControlHref } from "@/lib/technical-checklist";
import {
  dateOnly,
  dateTime,
  titleOf,
  type Asset,
  type Risk,
} from "@/lib/view-data";

export type RiskCheckContext = {
  evaluationId: string;
  title: string;
  control: "C09";
  checkId: string;
  canAttach: boolean;
};
const number = (value: number) =>
  new Intl.NumberFormat("es-PE", { maximumFractionDigits: 4 }).format(value);
const likelihood = ["Muy baja", "Baja", "Moderada", "Alta", "Muy alta"];
const severity = [
  "Insignificante",
  "Menor",
  "Moderado",
  "Mayor",
  "Catastrófico",
];
const five = [1, 2, 3, 4, 5];
const methodSources = {
  magerit:
    "https://administracionelectronica.gob.es/documentacion/metodologias-guias/pae-magerit",
  octave:
    "https://www.sei.cmu.edu/library/introducing-octave-allegro-improving-the-information-security-risk-assessment-process/",
  pcm: "https://www.gob.pe/institucion/pcm/informes-publicaciones/6554792-gestion-de-riesgos-de-seguridad-de-la-informacion",
};

function MethodsForm({ risk, values }: { risk: Risk; values?: MethodInputs }) {
  return (
    <details className="accordion">
      <summary>
        {risk.method_inputs
          ? "Editar valoraciones"
          : "Registrar las valoraciones del escenario"}
      </summary>
      <div className="accordion-content">
        <ActionForm
          operation="risk.methods"
          button="Guardar análisis de los tres métodos"
        >
          <UpdateFields id={risk.id} version={risk.version} />
          <h3 className="wide">MAGERIT · Activo y salvaguarda</h3>
          <label>
            Activo o servicio del que depende
            <input
              name="dependency"
              defaultValue={values?.dependency}
              required
              minLength={3}
              maxLength={180}
            />
          </label>
          <label>
            Dimensión afectada
            <select
              name="dimension"
              defaultValue={values?.dimension ?? ""}
              required
            >
              <option value="">Selecciona</option>
              {Object.entries(dimensions).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Valor del activo (1–10)
            <input
              type="number"
              name="asset_value"
              min={1}
              max={10}
              defaultValue={values?.asset_value}
              required
            />
          </label>
          <label>
            Degradación por incidente (%)
            <input
              type="number"
              name="degradation"
              min={0}
              max={100}
              defaultValue={values?.degradation}
              required
            />
          </label>
          <label>
            Incidentes esperados por año
            <input
              type="number"
              name="frequency"
              min={0.01}
              max={365}
              step={0.01}
              defaultValue={values?.frequency}
              required
            />
          </label>
          <label>
            Eficacia estimada de la salvaguarda (%)
            <input
              type="number"
              name="efficacy"
              min={0}
              max={100}
              defaultValue={values?.efficacy}
              required
            />
          </label>
          <label className="wide">
            Salvaguarda y fundamento de la estimación
            <textarea
              name="safeguard"
              required
              minLength={8}
              maxLength={600}
              defaultValue={values?.safeguard}
            />
          </label>
          <h3 className="wide">OCTAVE Allegro · Impacto organizacional</h3>
          <label className="wide">
            Área de preocupación (quién, cómo y con qué efecto)
            <textarea
              name="oct_concern"
              minLength={8}
              maxLength={600}
              required
              defaultValue={values?.oct_concern}
            />
          </label>
          {octaveAreas.map((area) => (
            <label key={area.field}>
              {area.label} · peso {area.weight}
              <select
                name={area.field}
                defaultValue={values?.[area.field] ?? ""}
                required
              >
                <option value="">Selecciona el impacto</option>
                {["Bajo", "Medio", "Alto"].map((label, i) => (
                  <option key={label} value={i + 1}>
                    {i + 1} · {label}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <h3 className="wide">Guía del Estado · Tolerancia y decisión</h3>
          <label>
            Probabilidad
            <select
              name="pcm_likelihood"
              defaultValue={values?.pcm_likelihood ?? ""}
              required
            >
              <option value="">Selecciona</option>
              {likelihood.map((v, i) => (
                <option key={v} value={i + 1}>
                  {i + 1} · {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            Consecuencia
            <select
              name="pcm_impact"
              defaultValue={values?.pcm_impact ?? ""}
              required
            >
              <option value="">Selecciona</option>
              {severity.map((v, i) => (
                <option key={v} value={i + 1}>
                  {i + 1} · {v}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            Decisión y seguimiento acordados
            <textarea
              name="pcm_action"
              minLength={8}
              maxLength={600}
              required
              defaultValue={values?.pcm_action}
            />
          </label>
        </ActionForm>
      </div>
    </details>
  );
}

function GovernmentMatrix({ values }: { values: MethodInputs }) {
  return (
    <div className="table-wrap">
      <table>
        <caption>Exposición por probabilidad y consecuencia</caption>
        <thead>
          <tr>
            <th scope="col">Probabilidad</th>
            {severity.map((s, i) => (
              <th scope="col" key={s}>
                {i + 1} · {s}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...five].reverse().map((p) => (
            <tr key={p}>
              <th scope="row">
                {p} · {likelihood[p - 1]}
              </th>
              {five.map((i) => (
                <td
                  key={i}
                  className={"matrix-cell " + pcmTolerance(p * i).tone}
                >
                  <strong>{p * i}</strong>
                  <span>
                    {p === values.pcm_likelihood && i === values.pcm_impact
                      ? "● Caso · "
                      : ""}
                    {pcmTolerance(p * i).name}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MethodsResult({
  risk,
  asset,
  owner,
  values,
  context,
}: {
  risk: Risk;
  asset: Asset | undefined;
  owner: string;
  values: MethodInputs;
  context?: RiskCheckContext;
}) {
  const result = evaluateMethods(values);
  const units = (n: number) => number(n) + " u/año";
  const stored = Boolean(risk.methods_saved_at && risk.method_inputs);
  const summary = [
    "MAGERIT · de " +
      units(result.inherent) +
      " inherentes a " +
      units(result.residual) +
      " residuales estimadas.",
    "OCTAVE Allegro · " +
      result.octaveScore +
      "/45 puntos de impacto organizacional.",
    "Guía del Estado (PCM) · " +
      values.pcm_likelihood +
      " × " +
      values.pcm_impact +
      " = " +
      result.exposure +
      "/25 · " +
      result.tolerance.name +
      ".",
  ].join("\n");
  const lines = [
    "Escenario: " +
      risk.title +
      " | Activo: " +
      risk.asset +
      " | Proceso: " +
      (asset?.process ?? "Sin nombre"),
    "Riesgo: " +
      risk.id +
      " | Responsable: " +
      owner +
      " | Registrado: " +
      dateTime(risk.methods_saved_at) +
      " (Lima)",
    "Amenaza: " + risk.threat,
    "Vulnerabilidad: " + risk.vulnerability,
    "Consecuencia: " + risk.consequence,
    "MAGERIT | Dependencia: " +
      values.dependency +
      " | Dimensión: " +
      dimensions[values.dimension],
    "Valor: " +
      values.asset_value +
      "/10 | Degradación: " +
      values.degradation +
      "% | Frecuencia anual: " +
      values.frequency +
      " | Eficacia estimada: " +
      values.efficacy +
      "%",
    "Impacto por evento: " +
      number(result.impact) +
      " | Inherente: " +
      units(result.inherent) +
      " | Residual estimado: " +
      units(result.residual),
    "Salvaguarda: " + values.safeguard,
    "OCTAVE Allegro | Contenedor: " + (asset?.container ?? "Sin registro"),
    "Área de preocupación: " + values.oct_concern,
    ...result.areas.map(
      (a) => a.label + ": " + a.weight + " x " + a.rating + " = " + a.points,
    ),
    "Impacto relativo: " +
      result.octaveScore +
      "/45 | Priorizar: " +
      result.mainAreas.join(", "),
    "Guía PCM | Probabilidad: " +
      values.pcm_likelihood +
      " x consecuencia: " +
      values.pcm_impact +
      " = " +
      result.exposure +
      "/25 | " +
      result.tolerance.name,
    "Decisión: " + values.pcm_action,
    "Plan del riesgo: " +
      risk.plan +
      " | Fecha objetivo: " +
      dateOnly(risk.due_on),
  ];
  return (
    <div className="stack">
      <p className={stored ? "notice success" : "notice"}>
        {stored
          ? "Análisis registrado por el analista · " +
            dateTime(risk.methods_saved_at)
          : "Ejemplo de clase · valores ilustrativos pendientes de registro por el analista."}
      </p>
      <div className="table-wrap">
        <table>
          <caption>Resultados para el mismo escenario</caption>
          <thead>
            <tr>
              <th>Método</th>
              <th>Resultado</th>
              <th>Interpretación</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">MAGERIT v3</th>
              <td>
                <strong>{units(result.residual)}</strong> residuales estimadas
              </td>
              <td>
                Con la salvaguarda, la pérdida estimada pasa de{" "}
                {units(result.inherent)} a {units(result.residual)}.
              </td>
            </tr>
            <tr>
              <th scope="row">OCTAVE Allegro</th>
              <td>
                <strong>{result.octaveScore}/45</strong> puntos de impacto
              </td>
              <td>
                La mayor contribución proviene de{" "}
                {result.mainAreas.join(" y ").toLocaleLowerCase("es-PE")}.
              </td>
            </tr>
            <tr>
              <th scope="row">Guía del Estado (PCM)</th>
              <td>
                <span className={"badge " + result.tolerance.tone}>
                  {result.tolerance.name}
                </span>{" "}
                {result.exposure}/25
              </td>
              <td>{result.tolerance.action}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details>
        <summary>MAGERIT · Ver cálculo y salvaguarda</summary>
        <div className="accordion-content stack-narrow">
          <KeyValues
            items={[
              ["Dependencia", values.dependency],
              ["Dimensión", dimensions[values.dimension]],
              [
                "Impacto por evento",
                values.asset_value +
                  " × " +
                  values.degradation +
                  "% = " +
                  number(result.impact) +
                  " unidades",
              ],
              [
                "Riesgo inherente",
                number(result.impact) +
                  " × " +
                  number(values.frequency) +
                  " eventos/año = " +
                  units(result.inherent),
              ],
              [
                "Residual estimado",
                units(result.inherent) +
                  " × (1 − " +
                  values.efficacy +
                  "%) = " +
                  units(result.residual),
              ],
              ["Salvaguarda", values.safeguard],
            ]}
          />
          <p>
            Se asigna al activo un valor relativo de 1 a 10 para la dimensión
            que se analiza. La eficacia expresa una hipótesis que Jefatura de
            Seguridad puede contrastar.
          </p>
        </div>
      </details>
      <details>
        <summary>OCTAVE · Ver ponderación por área</summary>
        <div className="accordion-content stack-narrow">
          <KeyValues
            items={[
              ["Activo de información", risk.asset],
              ["Contenedor", asset?.container],
              ["Área de preocupación", values.oct_concern],
            ]}
          />
          <p>
            La prioridad de cada área se fijó para la custodia documental.
            Multiplica su peso por el impacto estimado (1 bajo, 2 medio, 3
            alto). El total puede variar de 15 a 45.
          </p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Área</th>
                  <th>Peso</th>
                  <th>Impacto</th>
                  <th>Puntos</th>
                </tr>
              </thead>
              <tbody>
                {result.areas.map((a) => (
                  <tr key={a.field}>
                    <th scope="row">{a.label}</th>
                    <td>{a.weight}</td>
                    <td>{a.rating}</td>
                    <td>{a.points}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={3}>
                    Total ponderado
                  </th>
                  <td>{result.octaveScore}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </details>
      <details>
        <summary>Guía del Estado · Ver matriz 5 × 5 y decisión</summary>
        <div className="accordion-content stack-narrow">
          <p>
            Probabilidad {values.pcm_likelihood} × consecuencia{" "}
            {values.pcm_impact} = {result.exposure}. La tabla 8 de la guía
            clasifica la tolerancia a esta exposición.
          </p>
          <GovernmentMatrix values={values} />
          <KeyValues
            items={[
              ["Decisión del escenario", values.pcm_action],
              ["Tratamiento", titleOf(risk.treatment) + " · " + risk.plan],
              ["Responsable", owner],
              ["Fecha objetivo", dateOnly(risk.due_on)],
            ]}
          />
        </div>
      </details>
      {stored && (
        <LabReport
          key={risk.id + ":" + risk.methods_saved_at}
          context={context}
          control="C09"
          title="Análisis de riesgos del expediente"
          lines={lines}
          summary={summary}
        />
      )}
    </div>
  );
}

export function RiskMethods({
  risks,
  assets,
  owners,
  profileId,
  canEdit,
  initialRisk,
  processId,
  context,
}: {
  risks: Risk[];
  assets: Asset[];
  owners: Map<string, string>;
  profileId: string;
  canEdit: boolean;
  initialRisk?: string;
  processId?: string;
  context?: RiskCheckContext;
}) {
  const risk =
    risks.find((r) => r.id === initialRisk) ??
    risks.find((r) => isAccessExample(r.title)) ??
    risks[0];
  const values =
    risk?.method_inputs ??
    (risk && isAccessExample(risk.title) ? accessExample : undefined);
  return (
    <section className="panel stack" id="metodos">
      <div>
        <h2>Análisis con tres métodos</h2>
        <p className="muted">
          Selecciona un riesgo para ver cómo cambia la decisión cuando se
          estudian el activo, la organización y la tolerancia institucional.
        </p>
      </div>
      {context && (
        <p className="notice">
          Evaluación vinculada ·{" "}
          <Link href={evaluationControlHref(context.evaluationId, "C09")}>
            {context.title} · Volver a C09
          </Link>
        </p>
      )}
      {risks.length > 1 && (
        <form
          method="get"
          action="/panel/riesgos#metodos"
          className="compact-form"
        >
          {context && (
            <input
              type="hidden"
              name="evaluacion"
              value={context.evaluationId}
            />
          )}
          {processId && (
            <input type="hidden" name="proceso" value={processId} />
          )}
          <label>
            Escenario
            <select name="riesgo" defaultValue={risk.id} key={risk.id}>
              {risks.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <button className="button secondary">Ver escenario</button>
        </form>
      )}
      {risk ? (
        <>
          <header>
            <h3>{risk.title}</h3>
            <span className="muted">
              {risk.asset} ·{" "}
              {assets.find((a) => a.id === risk.asset_id)?.process}
            </span>
          </header>
          <details>
            <summary>Ver amenaza, vulnerabilidad y consecuencia</summary>
            <div className="accordion-content">
              <KeyValues
                items={[
                  ["Amenaza", risk.threat],
                  ["Vulnerabilidad", risk.vulnerability],
                  ["Consecuencia", risk.consequence],
                ]}
              />
            </div>
          </details>
          {values ? (
            <MethodsResult
              risk={risk}
              asset={assets.find((a) => a.id === risk.asset_id)}
              owner={owners.get(risk.owner_id) ?? risk.owner_id}
              values={values}
              context={context}
            />
          ) : (
            <p className="notice">
              Pendiente de valoración por el analista responsable.
            </p>
          )}
          {canEdit && risk.owner_id === profileId && (
            <MethodsForm
              key={risk.id + ":" + risk.version}
              risk={risk}
              values={values}
            />
          )}
        </>
      ) : (
        <p className="empty">
          Registra un riesgo para un activo del proceso y podrás comparar sus
          tres valoraciones.
        </p>
      )}
      <details>
        <summary>Comparar fortalezas, limitaciones y fuentes</summary>
        <div className="accordion-content table-wrap">
          <table>
            <thead>
              <tr>
                <th>Método</th>
                <th>Fortaleza</th>
                <th>Limitación de esta aplicación</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <a href={methodSources.magerit}>MAGERIT v3</a>
                </td>
                <td>
                  Relaciona dependencia, amenaza y eficacia de la salvaguarda.
                </td>
                <td>
                  Frecuencia y eficacia son estimaciones. Se analiza una
                  dimensión por escenario.
                </td>
              </tr>
              <tr>
                <td>
                  <a href={methodSources.octave}>OCTAVE Allegro</a>
                </td>
                <td>
                  Explicita qué consecuencias importan más a la organización.
                </td>
                <td>
                  Los pesos reflejan las prioridades de este proyecto. Los
                  puntajes cambian con el criterio del equipo.
                </td>
              </tr>
              <tr>
                <td>
                  <a href={methodSources.pcm}>
                    Guía de Seguridad de la Información · PCM
                  </a>
                </td>
                <td>
                  Convierte la exposición en una decisión y un seguimiento.
                </td>
                <td>
                  Distintas combinaciones comparten puntuación. Conviene revisar
                  la consecuencia concreta antes de decidir.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
