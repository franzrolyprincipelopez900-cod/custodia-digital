import Form from "next/form";
import Link from "next/link";
import { Badge, Intro, Options, Panel } from "./ui";
import { controlEvidence, regulationResults } from "@/lib/regulations";
import { evaluationControlHref, isLabControl } from "@/lib/technical-checklist";
import {
  dateTime,
  periodOf,
  personName,
  titleOf,
  type Check,
  type Evaluation,
  type EvaluationDetail,
  type Report,
} from "@/lib/view-data";
import styles from "./regulations.module.css";

function EvidenceRecord({ item, reportId }: { item: Check; reportId: string }) {
  const { review, file, cited } = controlEvidence(item);
  return (
    <div className={styles.record}>
      <div>
        <Link href={evaluationControlHref(reportId, item.control.code)}>
          {item.control.code} · {item.control.title}
        </Link>{" "}
        <Badge value={item.verdict} />
      </div>
      {file ? (
        <small>
          {cited ? "Evidencia citada" : "Último adjunto"} ·{" "}
          <a href={"/api/evidencia/" + file.id}>{file.filename}</a> ·{" "}
          {file.author}
        </small>
      ) : (
        <small>Sin adjuntos. Se espera {item.control.evidence_expected}</small>
      )}
      {review && (
        <small>
          Revisó {personName(review.reviewer)} · {dateTime(review.submitted_at)}
          <br />
          {review.rationale}
        </small>
      )}
      {item.control.code === "C09" && (
        <small className="no-print">
          <Link href={"/panel/riesgos?evaluacion=" + reportId}>
            Abrir análisis de riesgos del caso
          </Link>
        </small>
      )}
      {isLabControl(item.control.code) && (
        <small className="no-print">
          <Link
            href={
              "/panel/laboratorio?evaluacion=" +
              reportId +
              "&control=" +
              item.control.code
            }
          >
            Abrir prueba del laboratorio
          </Link>
        </small>
      )}
    </div>
  );
}

export function RegulationResults({
  report,
  detail,
}: {
  report?: Report;
  detail?: EvaluationDetail;
}) {
  const detailsByCode = new Map(
    detail?.checks.map((item) => [item.control.code, item]),
  );
  return (
    <div className={styles.grid}>
      <p className="muted norm-note">
        {report
          ? "El semáforo resume los controles del caso por artículo. Una brecha tiene prioridad y una revisión pendiente mantiene el resultado en ámbar."
          : "Abre una norma para consultar sus artículos. Los resultados aparecen al seleccionar una evaluación disponible para tu rol."}
      </p>
      {regulationResults(report).map((norm) => {
        const reviewed = norm.checks.filter(
          ({ check }) => check && check.verdict !== "pending",
        ).length;
        return (
          <details className={"panel regulation " + styles.card} key={norm.id}>
            <summary>
              <span className="regulation-heading">
                <strong>{norm.name}</strong>
                <small>{norm.reference}</small>
              </span>
              {report && (
                <span className={styles.summaryResult}>
                  <small>
                    {reviewed}/{norm.checks.length} revisados
                  </small>
                  <Badge value={norm.status} />
                </span>
              )}
            </summary>
            <div className={styles.detail}>
              <p>{norm.description}</p>
              <table
                className={styles.matrix}
                aria-label={"Artículos y controles de " + norm.name}
              >
                <thead>
                  <tr>
                    <th scope="col">Artículo y alcance</th>
                    <th scope="col">Aplicación en el caso</th>
                    <th scope="col">Controles del checklist</th>
                  </tr>
                </thead>
                <tbody>
                  {norm.articles.map((article) => (
                    <tr key={article.citation}>
                      <td data-label="Artículo y alcance">
                        <a
                          href={article.source}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {article.citation} <span aria-hidden="true">↗</span>
                        </a>
                        <p>{article.requirement}</p>
                      </td>
                      <td data-label="Aplicación en el caso">
                        {article.application}
                      </td>
                      <td data-label="Controles del checklist">
                        {report && <Badge value={article.status} />}
                        {detail && report ? (
                          <details className={styles.checks}>
                            <summary>
                              Ver evidencia · {article.controls.join(", ")}
                            </summary>
                            {article.checks.map(({ code }) => {
                              const item = detailsByCode.get(code);
                              return item ? (
                                <EvidenceRecord
                                  key={code}
                                  item={item}
                                  reportId={report.id}
                                />
                              ) : (
                                <small key={code}>
                                  {code} · Ausente en esta versión del checklist
                                </small>
                              );
                            })}
                          </details>
                        ) : (
                          <div className={styles.publicChecks}>
                            {article.checks.map(({ code, check }) => (
                              <div key={code}>
                                {code}
                                {check ? " · " + check.title : ""}{" "}
                                {report && (
                                  <Badge value={check?.verdict ?? "pending"} />
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className={styles.sources}>
                <a href={norm.url} target="_blank" rel="noreferrer">
                  Norma oficial ↗
                </a>
                {norm.implementingRule && (
                  <a
                    href={norm.implementingRule}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Reglamento ↗
                  </a>
                )}
              </div>
            </div>
          </details>
        );
      })}
    </div>
  );
}

export function Regulations({
  evaluations,
  detail,
}: {
  evaluations: Evaluation[];
  detail?: EvaluationDetail;
}) {
  const evaluation = detail?.evaluation;
  return (
    <div className="stack">
      <Intro
        title="Marco normativo"
        description="Consulta qué artículo respalda cada control y qué evidencia revisó Jefatura de Seguridad."
      />
      {evaluations.length > 0 && (
        <Panel className="no-print">
          <Form
            action="/panel/marco-normativo"
            className={styles.selector}
            key={evaluation?.id}
          >
            <label>
              Evaluación
              <select name="evaluacion" defaultValue={evaluation?.id}>
                <Options
                  items={evaluations.map((item) => ({
                    id: item.id,
                    name: item.title + " · " + periodOf(item.period),
                  }))}
                />
              </select>
            </label>
            <button type="submit" className="button primary">
              Ver resultados
            </button>
          </Form>
          {evaluation && (
            <div className={styles.caseLine}>
              <span>
                {evaluation.process} · {evaluation.area}
              </span>
              <span>
                {titleOf("analyst")} · {personName(evaluation.analyst)}
              </span>
              <span>
                {titleOf("auditor")} · {personName(evaluation.auditor)}
              </span>
              <Link href={"/panel/evaluaciones/" + evaluation.id}>
                Abrir checklist
              </Link>
            </div>
          )}
        </Panel>
      )}
      <RegulationResults report={detail?.report} detail={detail} />
    </div>
  );
}
