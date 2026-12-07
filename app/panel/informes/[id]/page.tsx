import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Badge, CountsLine, Intro, KeyValues, Panel } from "@/components/ui";
import { requireSession } from "@/lib/guard";
import { AppError, call } from "@/lib/server";
import {
  dateTime,
  periodOf,
  personName,
  titleOf,
  type EvaluationDetail,
  type Report,
} from "@/lib/view-data";
import { RegulationResults } from "@/components/regulations";
import { PrintReport } from "@/components/print-report";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user, profile } = await requireSession();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  let report: Report;
  let detail: EvaluationDetail | undefined;
  try {
    if (profile.role === "reader") {
      report = await call<Report>(user, "report.read", { id: id.data });
    } else {
      detail = await call<EvaluationDetail>(user, "evaluation.read", {
        id: id.data,
      });
      report = detail.report;
    }
  } catch (error) {
    if (error instanceof AppError && error.status === 403) notFound();
    throw error;
  }
  return (
    <div className="stack">
      <Link
        className="no-print"
        href={
          profile.role === "reader"
            ? "/panel"
            : "/panel/evaluaciones/" + report.id
        }
      >
        {profile.role === "reader"
          ? "Informes compartidos"
          : "Volver a la evaluación"}
      </Link>
      <Intro
        title={report.title}
        description="Informe de controles de seguridad · Caso académico"
        action={
          <div className="row-actions no-print">
            <PrintReport />
            <a className="button secondary" href={"/api/informe/" + report.id}>
              Descargar JSON
            </a>
          </div>
        }
      />
      <Panel>
        <div className="stack">
          <KeyValues
            items={[
              ["Proceso", report.process],
              ["Área", report.area],
              ["Período", periodOf(report.period)],
              [titleOf("auditor"), personName(report.auditor)],
              ["Estado", <Badge value={report.status} />],
              ["Cierre", dateTime(report.closed_at)],
            ]}
          />
          <CountsLine counts={report.counts} />
        </div>
      </Panel>
      <Panel title="Resultados por control">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Control</th>
                <th>Referencia</th>
                <th>Resultado</th>
                <th>Última revisión</th>
                <th>Hallazgo previo</th>
              </tr>
            </thead>
            <tbody>
              {report.checks.map((item) => (
                <tr key={item.code}>
                  <td>
                    <strong>
                      {item.code} · {item.title}
                    </strong>
                    <div className="dense-note">
                      Versión {item.control_version}
                    </div>
                  </td>
                  <td>{item.reference}</td>
                  <td>
                    <Badge value={item.verdict} />
                  </td>
                  <td>{dateTime(item.reviewed_at)}</td>
                  <td>{item.had_finding ? "Sí" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <section className="stack">
        <h2>Marco normativo</h2>
        <RegulationResults report={report} detail={detail} />
      </section>
    </div>
  );
}
