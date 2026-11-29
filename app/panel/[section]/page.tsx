import { notFound } from "next/navigation";
import { requireSession } from "@/lib/guard";
import { AppError, call, remoteMode } from "@/lib/server";
import { Start, Evaluations, type EvaluationFilters } from "@/components/evaluations";
import { Processes, Risks, Incidents, Privacy } from "@/components/operations";
import { Admin, Audit, Catalog } from "@/components/management";
import { Laboratory } from "@/components/laboratory";
import { DocumentTool } from "@/components/document-tool";
import { Regulations } from "@/components/regulations";
import { navigationFor } from "@/lib/navigation";
import { isLabControl } from "@/lib/technical-checklist";
import type { AuditEvent, DueFinding, EvaluationDetail, Report, Workspace } from "@/lib/view-data";
import { z } from "zod";

export default async function Section({params,searchParams}: {params:Promise<{section:string}>;searchParams:Promise<EvaluationFilters & {antes?:string;evaluacion?:string;control?:string}>}) {
  const {user,profile} = await requireSession();
  const {section} = await params;
  const query = await searchParams;
  if (!navigationFor(profile.role).some((group)=>group.links.some(({path})=>path===section))) notFound();
  if (section==="laboratorio") {
    if (!query.evaluacion && !query.control) return <Laboratory/>;
    if (!z.uuid().safeParse(query.evaluacion).success || !isLabControl(query.control)) notFound();
    let detail:EvaluationDetail;
    try { detail = await call<EvaluationDetail>(user,"evaluation.read",{id:query.evaluacion}); }
    catch (error) { if (error instanceof AppError && error.status===403) notFound(); throw error; }
    const check = detail.checks.find((item)=>item.control.code===query.control);
    if (!check) notFound();
    const record = detail.evaluation;
    const canAttach = profile.role==="analyst" && profile.id===record.created_by &&
      record.status!=="closed" && ["pending","fail"].includes(check.verdict);
    return <Laboratory key={record.id+check.id}
      context={{evaluationId:record.id,title:record.title,control:query.control,checkId:check.id,canAttach}}/>;
  }
  if (section==="documentos") return <DocumentTool/>;
  if (section==="bitacora") {
    if (query.evaluacion && !z.uuid().safeParse(query.evaluacion).success) notFound();
    const args = { evaluation_id:query.evaluacion,before:query.antes?.match(/^\d{1,15}$/)?.[0] };
    let events:AuditEvent[];
    try { events = await call<AuditEvent[]>(user,"audit.read",args); }
    catch (error) { if (error instanceof AppError && error.status===403) notFound(); throw error; }
    return <Audit rows={events} evaluation={query.evaluacion}/>;
  }
  const data = await call<Workspace>(user,"workspace");
  if (section==="inicio") {
    const open = ["analyst","auditor"].includes(profile.role)
      ? (data.evaluations ?? []).filter((item)=>(item.open_findings ?? 0)>0) : [];
    const latest = await Promise.allSettled(open.slice(0,10).map((item)=>call<EvaluationDetail>(user,"evaluation.read",{id:item.id})));
    const due:DueFinding[] = [];
    for (const result of latest) {
      if (result.status!=="fulfilled") continue;
      const {evaluation,checks} = result.value;
      for (const check of checks) {
        if (check.finding && check.finding.status!=="closed") {
          due.push({evaluationId:evaluation.id,evaluationTitle:evaluation.title,code:check.control.code,
            control:check.control.title,due:check.finding.due_on,status:check.finding.status});
        }
      }
    }
    due.sort((a,b)=>a.due.localeCompare(b.due));
    return <Start profile={profile} data={data} due={due}
      partialDeadlines={open.length>10 || latest.some((result)=>result.status==="rejected")}/>;
  }
  if (section==="marco-normativo") {
    const evaluations = data.evaluations ?? [];
    const selected = evaluations.find((item)=>item.id===query.evaluacion) ?? evaluations[0];
    const report = selected ? await call<Report>(user,"report.read",{id:selected.id}) : undefined;
    return <Regulations evaluations={evaluations} report={report}/>;
  }
  switch (section) {
    case "evaluaciones": return <Evaluations profile={profile} data={data} filters={query}/>;
    case "procesos": return <Processes profile={profile} data={data}/>;
    case "riesgos": return <Risks profile={profile} data={data}/>;
    case "incidentes": return <Incidents profile={profile} data={data}/>;
    case "privacidad": return <Privacy profile={profile} data={data}/>;
    case "controles": return <Catalog profile={profile} data={data}/>;
    case "administracion": return <Admin data={data} profile={profile} inviteEnabled={!remoteMode() || !!process.env.SUPABASE_SECRET_KEY}/>;
    default: notFound();
  }
}

