import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/forms";
import {
  Badge,
  CountsLine,
  Empty,
  Intro,
  KeyValues,
  Panel,
  UpdateFields,
} from "@/components/ui";
import { call, AppError } from "@/lib/server";
import { requireSession } from "@/lib/guard";
import {
  dateOnly,
  dateTime,
  limaToday,
  periodOf,
  personName,
  titleOf,
  type Check,
  type Evaluation,
  type EvaluationDetail,
  type Evidence,
} from "@/lib/view-data";
import { isLabControl, technicalChecks } from "@/lib/technical-checklist";
import { readPracticeNote } from "@/lib/practice-note";
import { CaseWorkflow, riskCaseHref } from "@/components/case-workflow";

function Attachment({ file }: { file: Evidence }) {
  const results = file.note && readPracticeNote(file.note);
  return (
    <div className="panel stack-narrow">
      <strong>{file.filename}</strong>
      <div className="dense-note">
        {file.author} · {dateTime(file.created_at)} ·{" "}
        {Math.ceil(file.size / 1024)} KB
      </div>
      {results ? (
        <div>
          <strong>Resultados registrados por el analista</strong>
          <ul className="observations">
            {results.map((result, i) => (
              <li key={i}>
                <span>{result.label}</span>
                <span className={"badge " + (result.passed ? "ok" : "fail")}>
                  {result.passed ? "Verificado" : "Falló"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        file.note && <p className="preline">{file.note}</p>
      )}
      <details>
        <summary>Huella SHA-256</summary>
        <code className="hash">{file.sha256}</code>
      </details>
      <div className="row-actions">
        <a href={"/api/evidencia/" + file.id} className="button secondary">
          Descargar
        </a>
        <ActionForm
          operation="evidence.verify"
          button="Verificar integridad"
          tone="secondary"
          compact
        >
          <input type="hidden" name="id" value={file.id} />
        </ActionForm>
      </div>
      <details>
        <summary>Comparar otro archivo con la huella</summary>
        <ActionForm
          operation="evidence.verify"
          button="Comparar huella"
          tone="secondary"
          compact
        >
          <input type="hidden" name="id" value={file.id} />
          <label>
            Archivo de comparación, hasta 3 MB
            <input name="file" type="file" required />
          </label>
        </ActionForm>
      </details>
    </div>
  );
}

function CheckItem({
  item,
  record,
  analyst,
  auditor,
  selected,
}: {
  item: Check;
  record: Evaluation;
  analyst: boolean;
  auditor: boolean;
  selected: boolean;
}) {
  const control = item.control;
  const finding = item.finding;
  const corrections = finding
    ? item.evidence.filter(
        (x) => new Date(x.created_at) >= new Date(finding.opened_at),
      )
    : [];
  const lab = isLabControl(control.code) ? control.code : undefined;
  const technical = lab
    ? technicalChecks[lab]
    : control.code === "C05"
      ? technicalChecks.C05
      : undefined;
  return (
    <details
      className="panel check"
      id={"control-" + control.code}
      open={
        selected ||
        finding?.status === "open" ||
        finding?.status === "submitted" ||
        undefined
      }
    >
      <summary>
        <span className="check-summary">
          <code>{control.code}</code>
          <strong>{control.title}</strong>
          <Badge value={item.verdict} />
        </span>
      </summary>
      <div className="accordion-content">
        {control.code === "C09" && (
          <section className="check-section stack-narrow">
            <h3>Análisis del riesgo del expediente</h3>
            <p>
              Identifica el activo y su dependencia con MAGERIT, explica el
              escenario y sus consecuencias con OCTAVE y valora el tratamiento
              con la guía del Estado. Adjunta el análisis guardado para su
              revisión.
            </p>
            <div>
              <Link className="button primary" href={riskCaseHref(record)}>
                Abrir los tres métodos del caso
              </Link>
            </div>
          </section>
        )}
        {control.code === "C02" && (
          <p>
            Comprueba el ingreso con dos perfiles. Administración del sistema y
            Jefatura de Seguridad necesitan una contraseña y un código temporal
            del autenticador. El analista documental ingresa con su contraseña
            para preparar la evidencia.
          </p>
        )}
        {technical && (
          <section className="check-section stack-narrow">
            <h3>Qué se comprueba</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Verificación</th>
                    <th>Resultado esperado</th>
                  </tr>
                </thead>
                <tbody>
                  {technical.tests.map(([test, expected]) => (
                    <tr key={test}>
                      <td>{test}</td>
                      <td>{expected}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {lab ? (
              <div>
                <Link
                  className="button secondary"
                  href={
                    "/panel/laboratorio?evaluacion=" +
                    record.id +
                    "&control=" +
                    lab
                  }
                >
                  Abrir prueba de {lab}
                </Link>
              </div>
            ) : (
              <p className="dense-note">
                Verifica la integridad de cada adjunto. El resultado queda en la
                bitácora.
              </p>
            )}
          </section>
        )}
        <section className="check-section stack-narrow">
          <h3>Evidencias ({item.evidence.length})</h3>
          {item.evidence.length ? (
            <div className="grid">
              {item.evidence.map((file) => (
                <Attachment key={file.id} file={file} />
              ))}
            </div>
          ) : (
            <Empty>Todavía no hay archivos en este control.</Empty>
          )}
          {analyst &&
            record.status !== "closed" &&
            ["pending", "fail"].includes(item.verdict) && (
              <details>
                <summary>Adjuntar evidencia</summary>
                <ActionForm operation="evidence.add" button="Guardar evidencia">
                  <input type="hidden" name="check_id" value={item.id} />
                  <label>
                    PDF, PNG o JPEG hasta 3 MB
                    <input
                      type="file"
                      name="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      required
                    />
                  </label>
                  <label>
                    Nota del archivo
                    <input name="note" maxLength={1200} />
                  </label>
                </ActionForm>
              </details>
            )}
        </section>
        <details className="check-section">
          <summary>Criterio, evidencia esperada y referencia</summary>
          <KeyValues
            items={[
              ["Criterio", control.criteria],
              ["Evidencia esperada", control.evidence_expected],
              [
                "Referencia",
                control.source_url ? (
                  <a href={control.source_url} rel="noreferrer">
                    {control.reference}
                  </a>
                ) : (
                  control.reference
                ),
              ],
              ["Versión del control", control.version],
            ]}
          />
        </details>
        {auditor &&
          record.status === "review" &&
          item.verdict === "pending" && (
            <div className="check-section">
              <h3>Registrar veredicto</h3>
              <ActionForm operation="check.review" button="Guardar veredicto">
                <UpdateFields id={item.id} version={item.version} />
                <label>
                  Veredicto
                  <select name="verdict" defaultValue="pass">
                    <option value="pass">Cumple</option>
                    <option value="fail">No cumple</option>
                    <option value="na">No aplica</option>
                  </select>
                </label>
                <label>
                  Evidencia vinculada
                  <select name="evidence_id">
                    <option value="">Selecciona cuando corresponda</option>
                    {item.evidence.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.filename}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Fecha límite para «No cumple»
                  <input type="date" name="due_on" min={limaToday()} />
                </label>
                <label className="wide">
                  Justificación
                  <textarea
                    name="rationale"
                    required
                    minLength={8}
                    maxLength={2000}
                  />
                </label>
              </ActionForm>
            </div>
          )}
        {finding && (
          <section className="check-section flow stack-narrow">
            <div className="row-actions">
              <h3>Hallazgo</h3>
              <Badge value={finding.status} />
            </div>
            <p>{finding.description}</p>
            <p className="dense-note">
              Fecha límite {dateOnly(finding.due_on)}
            </p>
            {finding.correction_note && (
              <p>
                <strong>Corrección propuesta.</strong> {finding.correction_note}
              </p>
            )}
            {finding.correction_evidence_id && (
              <p>
                <strong>Evidencia de corrección.</strong>{" "}
                {
                  item.evidence.find(
                    (v) => v.id === finding.correction_evidence_id,
                  )?.filename
                }
              </p>
            )}
            {finding.resolution_note && (
              <p>
                <strong>Decisión de Jefatura de Seguridad.</strong>{" "}
                {finding.resolution_note}
              </p>
            )}
            {analyst &&
              record.status === "review" &&
              finding.status === "open" &&
              (corrections.length ? (
                <ActionForm
                  operation="finding.submit"
                  button="Enviar corrección"
                >
                  <UpdateFields id={finding.id} version={finding.version} />
                  <label>
                    Evidencia nueva
                    <select name="evidence_id" required>
                      {corrections.map((x) => (
                        <option key={x.id} value={x.id}>
                          {x.filename}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="wide">
                    Qué corregiste y cómo lo probaste
                    <textarea
                      name="rationale"
                      required
                      minLength={8}
                      maxLength={2000}
                    />
                  </label>
                </ActionForm>
              ) : (
                <p className="muted">
                  Adjunta la evidencia de la corrección en este control para
                  enviarla a Jefatura de Seguridad.
                </p>
              ))}
            {auditor &&
              record.status === "review" &&
              finding.status === "submitted" && (
                <ActionForm
                  operation="finding.review"
                  button="Resolver corrección"
                >
                  <UpdateFields id={finding.id} version={finding.version} />
                  <label>
                    Decisión
                    <select name="accept">
                      <option value="true">Aceptar y cerrar el hallazgo</option>
                      <option value="false">Devolver al responsable</option>
                    </select>
                  </label>
                  <label className="wide">
                    Resultado de la prueba
                    <textarea
                      name="rationale"
                      required
                      minLength={8}
                      maxLength={2000}
                    />
                  </label>
                </ActionForm>
              )}
          </section>
        )}
        {!!item.reviews.length && (
          <details className="check-section">
            <summary>Historial ({item.reviews.length})</summary>
            <ol className="review-list">
              {item.reviews.map((review) => (
                <li key={review.id}>
                  <Badge value={review.previous} />{" "}
                  <span aria-hidden="true">→</span>{" "}
                  <Badge value={review.verdict} />
                  <div className="dense-note">
                    {personName(review.reviewer)} ·{" "}
                    {dateTime(review.submitted_at)}
                  </div>
                  <div>{review.rationale}</div>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </details>
  );
}

export default async function EvaluationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ veredicto?: string; control?: string }>;
}) {
  const { user, profile } = await requireSession();
  const parsed = z.uuid().safeParse((await params).id);
  if (!parsed.success) notFound();
  let data: EvaluationDetail;
  try {
    data = await call<EvaluationDetail>(user, "evaluation.read", {
      id: parsed.data,
    });
  } catch (error) {
    if (error instanceof AppError && error.status === 403) notFound();
    throw error;
  }
  const record = data.evaluation;
  const analyst =
    profile.role === "analyst" && profile.id === record.created_by;
  const auditor =
    profile.role === "auditor" && profile.id === record.auditor_id;
  const { veredicto: filter, control } = await searchParams;
  const shown = filter
    ? data.checks.filter((item) => item.verdict === filter)
    : data.checks;
  const canClose =
    !data.report.counts.pending &&
    !data.checks.some((k) => k.finding && k.finding.status !== "closed");
  return (
    <div className="stack">
      <Link href="/panel/evaluaciones">Evaluaciones</Link>
      <Intro
        title={record.title}
        description={record.process + " · " + periodOf(record.period)}
        action={<Badge value={record.status} />}
      />
      <Panel>
        <div className="stack">
          <KeyValues
            items={[
              ["Área", record.area],
              [titleOf("analyst"), personName(record.analyst)],
              [titleOf("auditor"), personName(record.auditor)],
            ]}
          />
          <CountsLine counts={data.report.counts} />
          <div className="row-actions">
            <Link
              className="button secondary"
              href={"/panel/informes/" + record.id}
            >
              Ver informe
            </Link>
            <Link
              className="button secondary"
              href={"/panel/marco-normativo?evaluacion=" + record.id}
            >
              Marco normativo
            </Link>
            <Link
              className="button secondary"
              href={"/panel/bitacora?evaluacion=" + record.id}
            >
              Bitácora de la evaluación
            </Link>
            {analyst && record.status === "draft" && (
              <ActionForm
                operation="evaluation.submit"
                button="Enviar a revisión"
                compact
              >
                <UpdateFields id={record.id} version={record.version} />
              </ActionForm>
            )}
            {auditor && record.status === "review" && canClose && (
              <ActionForm
                operation="evaluation.close"
                button="Cerrar evaluación"
                compact
              >
                <UpdateFields id={record.id} version={record.version} />
              </ActionForm>
            )}
          </div>
          {auditor && record.status === "review" && !canClose && (
            <p className="muted">
              Resuelve los controles pendientes y verifica todos los hallazgos
              antes del cierre.
            </p>
          )}
        </div>
      </Panel>
      <CaseWorkflow record={record} checks={data.checks} />
      {!!data.readers.length && (
        <details className="panel accordion">
          <summary>Compartir con docentes evaluadores</summary>
          <div className="stack-narrow accordion-content">
            {data.readers.map((reader) => (
              <div className="row-actions" key={reader.id}>
                <strong>{personName(reader.name)}</strong>
                <ActionForm
                  operation="report.share"
                  button={reader.shared ? "Retirar acceso" : "Compartir"}
                  tone="secondary"
                  compact
                >
                  <input type="hidden" name="id" value={record.id} />
                  <input type="hidden" name="reader_id" value={reader.id} />
                  <input
                    type="hidden"
                    name="share"
                    value={String(!reader.shared)}
                  />
                </ActionForm>
              </div>
            ))}
          </div>
        </details>
      )}
      <h2 id="checklist">Checklist de la evaluación</h2>
      <nav aria-label="Filtrar controles" className="segmented no-print">
        {[
          ["", "Todos"],
          ["pending", "Pendientes"],
          ["pass", "Cumple"],
          ["fail", "No cumple"],
          ["na", "No aplica"],
        ].map(([key, name]) => (
          <Link
            aria-current={(filter ?? "") === key ? "page" : undefined}
            key={name}
            href={
              key ? "?veredicto=" + key : "/panel/evaluaciones/" + record.id
            }
          >
            {name}
          </Link>
        ))}
      </nav>
      {shown.length ? (
        shown.map((item) => (
          <CheckItem
            key={item.id}
            item={item}
            record={record}
            analyst={analyst}
            auditor={auditor}
            selected={control === item.control.code}
          />
        ))
      ) : (
        <Panel>
          <Empty>No hay controles con este estado.</Empty>
        </Panel>
      )}
    </div>
  );
}
