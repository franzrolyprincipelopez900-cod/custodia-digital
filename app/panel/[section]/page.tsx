import { notFound } from "next/navigation";
import { requireSession } from "@/lib/guard";
import { AppError, call, remoteMode } from "@/lib/server";
import {
  Start,
  Evaluations,
  selectedEvaluation,
  type EvaluationFilters,
} from "@/components/evaluations";
import { Processes, Risks, Incidents, Privacy } from "@/components/operations";
import { Admin, Audit, Catalog } from "@/components/management";
import { Laboratory } from "@/components/laboratory";
import { DocumentTool } from "@/components/document-tool";
import { Regulations } from "@/components/regulations";
import { navigationFor } from "@/lib/navigation";
import { isLabControl } from "@/lib/technical-checklist";
import type {
  AuditEvent,
  DueFinding,
  EvaluationDetail,
  Workspace,
} from "@/lib/view-data";
import { z } from "zod";

export default async function Section({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<
    EvaluationFilters & {
      antes?: string;
      evaluacion?: string;
      control?: string;
      riesgo?: string;
    }
  >;
}) {
  const { user, profile } = await requireSession();
  const { section } = await params;
  const query = await searchParams;
  if (
    !navigationFor(profile.role).some((group) =>
      group.links.some(({ path }) => path === section),
    )
  )
    notFound();
  if (section === "laboratorio") {
    if (!query.evaluacion && !query.control) return <Laboratory />;
    if (
      !z.uuid().safeParse(query.evaluacion).success ||
      !isLabControl(query.control)
    )
      notFound();
    let detail: EvaluationDetail;
    try {
      detail = await call<EvaluationDetail>(user, "evaluation.read", {
        id: query.evaluacion,
      });
    } catch (error) {
      if (error instanceof AppError && error.status === 403) notFound();
      throw error;
    }
    const check = detail.checks.find(
      (item) => item.control.code === query.control,
    );
    if (!check) notFound();
    const record = detail.evaluation;
    const canAttach =
      profile.role === "analyst" &&
      profile.id === record.created_by &&
      record.status !== "closed" &&
      ["pending", "fail"].includes(check.verdict);
    const integrity = detail.checks.find((item) => item.control.code === "C05");
    const pdfs =
      integrity?.evidence.filter((file) => file.mime === "application/pdf") ??
      [];
    const selected =
      pdfs.find((file) =>
        integrity?.reviews.some((review) => review.evidence_id === file.id),
      ) ?? pdfs[0];
    const casePdf = selected && {
      id: selected.id,
      filename: selected.filename,
      sha256: selected.sha256,
    };
    return (
      <Laboratory
        key={record.id + check.id}
        context={{
          evaluationId: record.id,
          title: record.title,
          control: query.control,
          checkId: check.id,
          canAttach,
          casePdf,
        }}
      />
    );
  }
  if (section === "documentos") return <DocumentTool />;
  if (section === "bitacora") {
    if (query.evaluacion && !z.uuid().safeParse(query.evaluacion).success)
      notFound();
    const args = {
      evaluation_id: query.evaluacion,
      before: query.antes?.match(/^\d{1,15}$/)?.[0],
    };
    let events: AuditEvent[];
    try {
      events = await call<AuditEvent[]>(user, "audit.read", args);
    } catch (error) {
      if (error instanceof AppError && error.status === 403) notFound();
      throw error;
    }
    return <Audit rows={events} evaluation={query.evaluacion} />;
  }
  const data = await call<Workspace>(user, "workspace");
  if (section === "inicio") {
    const operational = ["analyst", "auditor"].includes(profile.role)
      ? (data.evaluations ?? [])
      : [];
    const active = selectedEvaluation(operational, query.evaluacion);
    const open = operational.filter((item) => (item.open_findings ?? 0) > 0);
    const ids = new Set(open.slice(0, 10).map((item) => item.id));
    if (active) ids.add(active.id);
    const latest = await Promise.allSettled(
      [...ids].map((id) =>
        call<EvaluationDetail>(user, "evaluation.read", { id }),
      ),
    );
    const due: DueFinding[] = [];
    let activeDetail: EvaluationDetail | undefined;
    for (const result of latest) {
      if (result.status !== "fulfilled") continue;
      const { evaluation, checks } = result.value;
      if (evaluation.id === active?.id) activeDetail = result.value;
      for (const check of checks) {
        if (check.finding && check.finding.status !== "closed") {
          due.push({
            evaluationId: evaluation.id,
            evaluationTitle: evaluation.title,
            code: check.control.code,
            control: check.control.title,
            due: check.finding.due_on,
            status: check.finding.status,
          });
        }
      }
    }
    due.sort((a, b) => a.due.localeCompare(b.due));
    return (
      <Start
        profile={profile}
        data={data}
        due={due}
        active={active}
        checks={activeDetail?.checks}
        partialDeadlines={
          open.length > 10 ||
          latest.some((result) => result.status === "rejected")
        }
      />
    );
  }
  if (section === "marco-normativo") {
    const evaluations = data.evaluations ?? [];
    const selected = query.evaluacion
      ? evaluations.find((item) => item.id === query.evaluacion)
      : evaluations[0];
    if (query.evaluacion && !selected) notFound();
    const detail = selected
      ? await call<EvaluationDetail>(user, "evaluation.read", {
          id: selected.id,
        })
      : undefined;
    return <Regulations evaluations={evaluations} detail={detail} />;
  }
  switch (section) {
    case "evaluaciones":
      return <Evaluations profile={profile} data={data} filters={query} />;
    case "procesos":
      return <Processes profile={profile} data={data} />;
    case "riesgos": {
      const processId =
        typeof query.proceso === "string" ? query.proceso : undefined;
      const selectedRisk = query.riesgo
        ? data.risks?.find((r) => r.id === query.riesgo)
        : undefined;
      const riskProcess =
        selectedRisk &&
        data.assets?.find((a) => a.id === selectedRisk.asset_id)?.process_id;
      if (
        (query.proceso &&
          (!processId || !data.processes?.some((p) => p.id === processId))) ||
        (query.riesgo &&
          (!riskProcess || (processId && riskProcess !== processId)))
      )
        notFound();
      if (!query.evaluacion)
        return (
          <Risks
            profile={profile}
            data={data}
            processId={processId}
            initialRisk={query.riesgo}
          />
        );
      if (!z.uuid().safeParse(query.evaluacion).success) notFound();
      let detail: EvaluationDetail;
      try {
        detail = await call<EvaluationDetail>(user, "evaluation.read", {
          id: query.evaluacion,
        });
      } catch (error) {
        if (error instanceof AppError && error.status === 403) notFound();
        throw error;
      }
      const record = detail.evaluation;
      const check = detail.checks.find((c) => c.control.code === "C09");
      if (
        !check ||
        !record.process_id ||
        (processId && processId !== record.process_id) ||
        (riskProcess && riskProcess !== record.process_id)
      )
        notFound();
      const canAttach =
        profile.role === "analyst" &&
        profile.id === record.created_by &&
        record.status !== "closed" &&
        ["pending", "fail"].includes(check.verdict);
      return (
        <Risks
          profile={profile}
          data={data}
          processId={record.process_id}
          initialRisk={query.riesgo}
          context={{
            control: "C09",
            checkId: check.id,
            evaluationId: record.id,
            title: record.title,
            canAttach,
          }}
        />
      );
    }
    case "incidentes":
      return <Incidents profile={profile} data={data} />;
    case "privacidad":
      return <Privacy profile={profile} data={data} />;
    case "controles":
      return <Catalog profile={profile} data={data} />;
    case "administracion":
      return (
        <Admin
          data={data}
          profile={profile}
          inviteEnabled={!remoteMode() || !!process.env.SUPABASE_SECRET_KEY}
        />
      );
    default:
      notFound();
  }
}
