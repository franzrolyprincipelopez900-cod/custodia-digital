import { z } from "zod";

const uuid = z.uuid();
const optionalId = z.preprocess(
  (value) => (value === "" || value === null ? undefined : value),
  uuid.optional(),
);
const field = (min: number, max: number) => z.string().trim().min(min).max(max);
const day = z.iso.date();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const version = z.coerce.number().int().positive();
const score = z.coerce.number().int().min(1).max(3);
const riskNumber = (min: number, max: number, step = 1) =>
  z
    .union([z.number(), z.string().trim().min(1)])
    .transform(Number)
    .pipe(z.number().min(min).max(max).multipleOf(step));
const boolean = z
  .enum(["true", "false"])
  .transform((value) => value === "true")
  .or(z.boolean());
const optionalBool = boolean.optional().default(false);
const optionalText = (max: number) =>
  z.string().trim().max(max).optional().default("");
const optionalDay = z.preprocess(
  (value) => (value === "" ? undefined : value),
  day.optional(),
);
const optionalUrl = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z
    .url({ protocol: /^https$/ })
    .max(1000)
    .optional(),
);
const moment = z.iso.datetime({ offset: true });
const optionalMoment = z.preprocess(
  (value) => (value === "" ? undefined : value),
  moment.optional(),
);
export const identity = z.object({ id: uuid, version });
export const role = z.enum(["admin", "analyst", "auditor", "reader"]);
export const email = z
  .email()
  .max(254)
  .transform((value) => value.toLowerCase());
export const maximumFile = 3 * 1024 * 1024;
const envelope = { id: uuid, version };

export const mutations = {
  "process.create": z.object({
    area_id: uuid,
    name: field(3, 120),
    description: field(5, 3000),
  }),
  "asset.create": z.object({
    process_id: uuid,
    name: field(3, 120),
    description: field(5, 2000),
    container: field(3, 160),
    container_type: z.enum(["technical", "physical", "human"]),
    confidentiality: score,
    integrity: score,
    availability: score,
  }),
  "evaluation.create": z.object({
    process_id: uuid,
    auditor_id: uuid,
    period: month,
    title: field(3, 120),
  }),
  "evaluation.submit": identity,
  "evaluation.close": identity,
  "evidence.add": z.object({ check_id: uuid, note: optionalText(1200) }),
  "evidence.verify": z.object({ id: uuid }),
  "check.review": z.object({
    ...envelope,
    verdict: z.enum(["pass", "fail", "na"]),
    rationale: field(8, 2000),
    evidence_id: optionalId,
    due_on: optionalDay,
  }),
  "finding.submit": z.object({
    ...envelope,
    evidence_id: uuid,
    rationale: field(8, 2000),
  }),
  "finding.review": z.object({
    ...envelope,
    accept: boolean,
    rationale: field(8, 2000),
  }),
  "report.share": z.object({ id: uuid, reader_id: uuid, share: boolean }),
  "risk.create": z.object({
    asset_id: uuid,
    control_id: optionalId,
    title: field(3, 160),
    threat: field(5, 1500),
    vulnerability: field(5, 1500),
    consequence: field(5, 1500),
    probability: score,
    impact: score,
    rationale: field(8, 1500),
    treatment: z.enum(["reduce", "accept", "avoid", "transfer"]),
    plan: field(8, 1500),
    due_on: day,
  }),
  "risk.verify": z.object({
    ...envelope,
    probability: score,
    impact: score,
    verification: field(8, 1500),
  }),
  "risk.methods": z.object({
    ...envelope,
    dependency: field(3, 180),
    dimension: z.enum([
      "confidentiality",
      "integrity",
      "availability",
      "authenticity",
      "traceability",
    ]),
    asset_value: riskNumber(1, 10),
    degradation: riskNumber(0, 100),
    frequency: riskNumber(0.01, 365, 0.01),
    safeguard: field(8, 600),
    efficacy: riskNumber(0, 100),
    oct_concern: field(8, 600),
    oct_privacy: score,
    oct_service: score,
    oct_legal: score,
    oct_cost: score,
    oct_image: score,
    pcm_likelihood: riskNumber(1, 5),
    pcm_impact: riskNumber(1, 5),
    pcm_action: field(8, 600),
  }),
  "incident.create": z.object({
    process_id: uuid,
    title: field(3, 160),
    description: field(8, 3000),
    occurred_at: optionalMoment,
    known_at: moment,
  }),
  "incident.assess": z.object({
    ...envelope,
    severity: z.enum(["low", "medium", "high", "critical"]),
    triage: field(8, 2000),
    personal_data: optionalBool,
    sensitive_data: optionalBool,
    large_volume: optionalBool,
    many_affected: optionalBool,
    rights_impact: optionalBool,
    digital: optionalBool,
  }),
  "incident.respond": z.object({
    ...envelope,
    measures: field(8, 2000),
    notification_decision: field(8, 2000),
  }),
  "incident.resolve": z.object({ ...envelope, recovery: field(8, 2000) }),
  "privacy.create": z.object({
    process_id: uuid,
    alias: field(3, 80),
    kind: z.enum(["access", "rectification", "cancellation", "objection"]),
    description: field(8, 2000),
    received_on: day,
  }),
  "privacy.verify": z.object({ ...envelope, identity_note: field(8, 2000) }),
  "privacy.answer": z.object({ ...envelope, response: field(8, 2000) }),
  "admin.area": z.object({ name: field(3, 100) }),
  "admin.member": z.object({
    id: uuid,
    name: field(2, 120),
    role,
    active: boolean,
  }),
  "admin.membership": z.object({ id: uuid, area_id: uuid, assign: boolean }),
  "admin.control": z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^C[0-9]{2,3}$/),
    title: field(3, 140),
    criteria: field(8, 1500),
    evidence_expected: field(5, 1500),
    reference: field(3, 180),
    source_url: optionalUrl,
  }),
  "admin.policy": z.object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^POL-[A-Z0-9]{2,16}$/),
    title: field(3, 160),
    body: field(20, 12000),
  }),
  "admin.invite": z.object({ email, name: field(2, 120), role }),
} as const;

export type Mutation = keyof typeof mutations;
export const credentials = z.object({
  email,
  password: z.string().min(1).max(256),
});
export const password = z.string().min(12).max(128);
export const code = z.string().regex(/^[0-9]{6}$/);
export const factorId = z.uuid();
