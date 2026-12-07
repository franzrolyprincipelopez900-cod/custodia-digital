export type Counts = {
  pass: number;
  fail: number;
  pending: number;
  na: number;
};
export type Area = { id: string; name: string };
export type Process = {
  id: string;
  name: string;
  area: string;
  area_id: string;
  description: string;
  owner: string;
  owner_id: string;
};
export type Control = {
  id: string;
  code: string;
  version: number;
  title: string;
  criteria: string;
  evidence_expected: string;
  reference: string;
  source_url: string | null;
};
export type Policy = {
  id: string;
  code: string;
  version: number;
  title: string;
  body: string;
  approved_at: string;
};
export type Evaluation = {
  id: string;
  title: string;
  process: string;
  process_id?: string;
  period: string;
  status: string;
  version: number;
  created_by: string;
  auditor_id: string;
  auditor: string;
  analyst: string;
  area: string;
  counts: Counts;
  open_findings?: number;
};
export type Evidence = {
  id: string;
  filename: string;
  author: string;
  size: number;
  note: string;
  sha256: string;
  created_at: string;
  matches?: boolean;
  computed_sha256?: string;
  content?: string;
  mime: string;
};
export type Finding = {
  id: string;
  description: string;
  status: string;
  version: number;
  due_on: string;
  owner_id: string;
  correction_evidence_id: string | null;
  correction_note: string | null;
  resolution_note: string | null;
  opened_at: string;
};
export type Review = {
  id: string;
  verdict: string;
  previous: string;
  reviewer: string;
  rationale: string;
  submitted_at: string;
  evidence_id?: string | null;
};
export type Check = {
  id: string;
  control: Control;
  verdict: string;
  version: number;
  evidence: Evidence[];
  finding: Finding | null;
  reviews: Review[];
};
export type Report = {
  id: string;
  title: string;
  process: string;
  area: string;
  auditor: string;
  period: string;
  status: string;
  closed_at: string | null;
  counts: Counts;
  checks: {
    code: string;
    title: string;
    reference: string;
    control_version: number;
    verdict: string;
    reviewed_at?: string;
    had_finding: boolean;
  }[];
};
export type EvaluationDetail = {
  evaluation: Evaluation;
  report: Report;
  checks: Check[];
  readers: { id: string; name: string; shared: boolean }[];
};
export type Asset = {
  id: string;
  process_id: string;
  name: string;
  process: string;
  description: string;
  owner: string;
  owner_id: string;
  container: string;
  container_type: string;
  confidentiality: number;
  integrity: number;
  availability: number;
};
export type Risk = {
  id: string;
  title: string;
  asset: string;
  asset_id: string;
  owner_id: string;
  method_inputs: import("./risk-methods").MethodInputs | null;
  methods_saved_at: string | null;
  control: string | null;
  threat: string;
  vulnerability: string;
  consequence: string;
  rationale: string;
  treatment: string;
  plan: string;
  due_on: string;
  score: number;
  probability: number;
  impact: number;
  residual_probability: number | null;
  residual_impact: number | null;
  residual_score: number | null;
  verification: string | null;
  version: number;
};
export type DueFinding = {
  evaluationId: string;
  evaluationTitle: string;
  code: string;
  control: string;
  due: string;
  status: string;
};
export type Incident = {
  id: string;
  title: string;
  process: string;
  owner_id: string;
  description: string;
  occurred_at: string | null;
  known_at: string;
  status: string;
  severity: string | null;
  triage: string | null;
  measures: string | null;
  notification_decision: string | null;
  recovery: string | null;
  version: number;
  deadlines: {
    anpd?: string;
    titular?: string;
    cnsd?: string;
    evaluate_cnsd_privacy: boolean;
  };
};
export type RequestRecord = {
  id: string;
  process: string;
  alias: string;
  kind: string;
  description: string;
  received_on: string;
  status: string;
  identity_note: string | null;
  response: string | null;
  version: number;
  owner_id: string;
};
export type Membership = {
  id: string;
  display_name: string;
  email: string | null;
  role: string;
  active: boolean;
  area_ids: string[];
};
export type Workspace = {
  evaluations?: Evaluation[];
  areas?: Area[];
  processes?: Process[];
  assets?: Asset[];
  risks?: Risk[];
  incidents?: Incident[];
  privacy?: RequestRecord[];
  controls?: Control[];
  policies?: Policy[];
  members?: Membership[];
  auditors?: { id: string; name: string; area_ids: string[] }[];
  identities?: { id: string; email: string }[];
};
export type AuditEvent = {
  id: number;
  actor: string | null;
  area: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  result: string;
  correlation_id: string;
  created_at: string;
  metadata: Record<string, unknown>;
};

export const labels: Record<string, string> = {
  admin: "Administración del sistema",
  analyst: "Analista documental",
  auditor: "Jefatura de Seguridad",
  reader: "Docente evaluador",
  draft: "Borrador",
  review: "En revisión",
  closed: "Cerrado",
  pending: "Pendiente",
  pass: "Cumple",
  fail: "No cumple",
  na: "No aplica",
  open: "Abierto",
  submitted: "Por verificar",
  reported: "Registrado",
  assessed: "Clasificado",
  responding: "En respuesta",
  resolved: "Resuelto",
  low: "Baja",
  medium: "Media",
  high: "Alta",
  critical: "Crítica",
  received: "Recibida",
  verified: "Verificada",
  answered: "Respondida",
  access: "Acceso",
  rectification: "Rectificación",
  cancellation: "Cancelación",
  objection: "Oposición",
  reduce: "Reducir",
  accept: "Aceptar",
  avoid: "Evitar",
  transfer: "Transferir",
  technical: "Técnico",
  physical: "Físico",
  human: "Humano",
  ok: "Correcto",
  mismatch: "No coincide",
  overdue: "Vencido",
  due_soon: "Próximo",
  on_time: "En plazo",
  active: "Activa",
  inactive: "Desactivada",
};
export const titleOf = (name: string) => labels[name] ?? name;

export function personName(name: string) {
  return name.replace(/ · (?:Auditoría|Administración|Lectura)$/, "");
}
export const riskLevel = (score: number) =>
  score >= 6 ? "high" : score >= 3 ? "medium" : "low";
export function dueStatus(day: string, today = limaToday()) {
  const days = (Date.parse(day) - Date.parse(today)) / 86_400_000;
  return days < 0 ? "overdue" : days <= 7 ? "due_soon" : "on_time";
}
export const dateTime = (raw?: string | null) =>
  raw
    ? new Intl.DateTimeFormat("es-PE", {
        timeZone: "America/Lima",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(raw))
    : "—";
export const dateOnly = (raw: string) =>
  new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    dateStyle: "medium",
  }).format(new Date(raw.slice(0, 10) + "T12:00:00Z"));
export const periodOf = (raw: string) =>
  new Intl.DateTimeFormat("es-PE", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(new Date(raw.slice(0, 7) + "-01T12:00:00Z"));
export const limaToday = () =>
  new Intl.DateTimeFormat("fr-CA", {
    timeZone: "America/Lima",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
