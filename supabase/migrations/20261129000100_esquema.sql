-- Dedicated objects for Custodia Digital.
begin;
create schema cd;
revoke all on schema cd from public;
create type cd.profile_role as enum ('admin','analyst','auditor','reader');
create type cd.evaluation_state as enum ('draft','review','closed');
create type cd.verdict as enum ('pending','pass','fail','na');
create type cd.finding_state as enum ('open','submitted','closed');

create table cd.areas (
  id uuid primary key default gen_random_uuid(), name text not null unique check(length(name) between 3 and 100)
);
create table cd.profiles (
  id uuid primary key, display_name text not null check(length(display_name) between 2 and 120),
  role cd.profile_role not null, active boolean not null default true, created_at timestamptz not null default now()
);
create table cd.memberships (
  profile_id uuid references cd.profiles(id), area_id uuid references cd.areas(id), primary key(profile_id,area_id)
);
create table cd.processes (
  id uuid primary key default gen_random_uuid(), area_id uuid not null references cd.areas(id),
  name text not null check(length(name) between 3 and 120), description text not null check(length(description) between 5 and 3000),
  owner_id uuid not null, created_at timestamptz not null default now(), unique(area_id,name),
  foreign key(owner_id,area_id) references cd.memberships(profile_id,area_id)
);
create table cd.controls (
  id uuid primary key default gen_random_uuid(), code text not null check(code ~ '^C[0-9]{2,3}$'),
  version int not null check(version>0), title text not null check(length(title) between 3 and 140),
  criteria text not null check(length(criteria) between 8 and 1500),
  evidence_expected text not null check(length(evidence_expected) between 5 and 1500),
  reference text not null check(length(reference) between 3 and 180),
  source_url text check(source_url is null or source_url ~ '^https://'), active boolean not null default true,
  unique(code,version)
);
create unique index controls_one_active_version on cd.controls(code) where active;
create table cd.evaluations (
  id uuid primary key default gen_random_uuid(), process_id uuid not null references cd.processes(id),
  period date not null check(extract(day from period)=1), title text not null check(length(title) between 3 and 120),
  created_by uuid not null references cd.profiles(id), auditor_id uuid not null references cd.profiles(id),
  status cd.evaluation_state not null default 'draft', version int not null default 1,
  created_at timestamptz not null default now(), submitted_at timestamptz, closed_at timestamptz, report jsonb,
  unique(process_id,period), check(auditor_id<>created_by),
  check((status='closed')=(closed_at is not null and report is not null))
);
create table cd.checks (
  id uuid primary key default gen_random_uuid(), evaluation_id uuid not null references cd.evaluations(id),
  control_id uuid not null references cd.controls(id), verdict cd.verdict not null default 'pending',
  version int not null default 1, latest_review_at timestamptz, unique(evaluation_id,control_id)
);
create table cd.evidence (
  id uuid primary key default gen_random_uuid(), check_id uuid not null references cd.checks(id),
  author_id uuid not null references cd.profiles(id), filename text not null check(length(filename) between 1 and 180),
  mime text not null check(mime in ('application/pdf','image/png','image/jpeg')),
  size int not null check(size between 1 and 3145728), sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
  note text not null default '' check(length(note)<=1200), created_at timestamptz not null default clock_timestamp(),
  unique(check_id,sha256)
);
create table cd.evidence_files (
  evidence_id uuid primary key references cd.evidence(id),
  bytes bytea not null check(octet_length(bytes) between 1 and 3145728)
);
create table cd.reviews (
  id uuid primary key default gen_random_uuid(), check_id uuid not null references cd.checks(id),
  reviewer_id uuid not null references cd.profiles(id), previous cd.verdict not null,
  verdict cd.verdict not null check(verdict<>'pending'), rationale text not null check(length(rationale) between 8 and 2000),
  evidence_id uuid references cd.evidence(id), submitted_at timestamptz not null default clock_timestamp(),
  check(previous<>verdict)
);
create table cd.findings (
  id uuid primary key default gen_random_uuid(), check_id uuid not null unique references cd.checks(id),
  owner_id uuid not null references cd.profiles(id), opened_by uuid not null references cd.profiles(id),
  description text not null check(length(description) between 8 and 2000), due_on date not null,
  status cd.finding_state not null default 'open', version int not null default 1,
  correction_evidence_id uuid references cd.evidence(id),
  correction_note text check(length(correction_note) between 8 and 2000),
  resolution_note text check(length(resolution_note) between 8 and 2000),
  opened_at timestamptz not null default clock_timestamp(), corrected_at timestamptz, closed_at timestamptz,
  check(status='open' or (correction_evidence_id is not null and corrected_at is not null)),
  check((status='closed')=(closed_at is not null))
);
create table cd.report_shares (
  evaluation_id uuid references cd.evaluations(id), reader_id uuid references cd.profiles(id),
  created_by uuid not null references cd.profiles(id), created_at timestamptz not null default now(),
  primary key(evaluation_id,reader_id)
);
create table cd.assets (
  id uuid primary key default gen_random_uuid(), process_id uuid not null references cd.processes(id),
  name text not null check(length(name) between 3 and 120), owner_id uuid not null references cd.profiles(id),
  description text not null check(length(description) between 5 and 2000),
  container text not null check(length(container) between 3 and 160),
  container_type text not null check(container_type in ('technical','physical','human')),
  confidentiality smallint not null check(confidentiality between 1 and 3),
  integrity smallint not null check(integrity between 1 and 3), availability smallint not null check(availability between 1 and 3),
  created_at timestamptz not null default now(), unique(process_id,name)
);
create table cd.risks (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references cd.assets(id),
  control_id uuid references cd.controls(id), owner_id uuid not null references cd.profiles(id),
  title text not null check(length(title) between 3 and 160),
  threat text not null check(length(threat) between 5 and 1500),
  vulnerability text not null check(length(vulnerability) between 5 and 1500),
  consequence text not null check(length(consequence) between 5 and 1500),
  probability smallint not null check(probability between 1 and 3), impact smallint not null check(impact between 1 and 3),
  rationale text not null check(length(rationale) between 8 and 1500),
  treatment text not null check(treatment in ('reduce','accept','avoid','transfer')),
  plan text not null check(length(plan) between 8 and 1500), due_on date not null,
  residual_probability smallint check(residual_probability between 1 and 3),
  residual_impact smallint check(residual_impact between 1 and 3), verification text check(length(verification) between 8 and 1500),
  verified_by uuid references cd.profiles(id), verified_at timestamptz, version int not null default 1,
  created_at timestamptz not null default now(),
  check(num_nonnulls(verified_at,residual_probability,residual_impact,verification,verified_by) in (0,5))
);
create table cd.incidents (
  id uuid primary key default gen_random_uuid(), process_id uuid not null references cd.processes(id),
  owner_id uuid not null references cd.profiles(id), title text not null check(length(title) between 3 and 160),
  description text not null check(length(description) between 8 and 3000), occurred_at timestamptz, known_at timestamptz not null,
  status text not null default 'reported' check(status in ('reported','assessed','responding','resolved')),
  severity text check(severity in ('low','medium','high','critical')),
  personal_data boolean, sensitive_data boolean, large_volume boolean, many_affected boolean, rights_impact boolean, digital boolean,
  triage text check(length(triage) between 8 and 2000), measures text check(length(measures) between 8 and 2000),
  notification_decision text check(length(notification_decision) between 8 and 2000),
  recovery text check(length(recovery) between 8 and 2000), version int not null default 1,
  created_at timestamptz not null default now(), resolved_at timestamptz,
  check(occurred_at is null or occurred_at <= known_at), check((status='resolved')=(resolved_at is not null))
);
create table cd.policies (
  id uuid primary key default gen_random_uuid(), code text not null check(code ~ '^POL-[A-Z0-9]{2,16}$'),
  version int not null check(version>0), title text not null check(length(title) between 3 and 160),
  body text not null check(length(body) between 20 and 12000), approved_by uuid not null references cd.profiles(id),
  approved_at timestamptz not null default now(), unique(code,version)
);
create table cd.privacy_requests (
  id uuid primary key default gen_random_uuid(), process_id uuid not null references cd.processes(id),
  owner_id uuid not null references cd.profiles(id), alias text not null check(length(alias) between 3 and 80),
  kind text not null check(kind in ('access','rectification','cancellation','objection')),
  description text not null check(length(description) between 8 and 2000), received_on date not null,
  status text not null default 'received' check(status in ('received','verified','answered')),
  identity_note text check(length(identity_note) between 8 and 2000), response text check(length(response) between 8 and 2000),
  version int not null default 1, answered_at timestamptz, check((status='answered')=(answered_at is not null))
);
create table cd.audit_events (
  id bigint generated always as identity primary key, actor_id uuid references cd.profiles(id),
  area_id uuid references cd.areas(id), evaluation_id uuid references cd.evaluations(id),
  action text not null, resource_type text not null, resource_id uuid, result text not null default 'ok',
  metadata jsonb not null default '{}'::jsonb, correlation_id uuid not null default gen_random_uuid(),
  created_at timestamptz not null default clock_timestamp()
);
create index evaluation_auditor_idx on cd.evaluations(auditor_id);
create index processes_area_idx on cd.processes(area_id);
create index evidence_check_idx on cd.evidence(check_id,created_at);
create index reviews_check_idx on cd.reviews(check_id,submitted_at);
create index audit_scope_idx on cd.audit_events(area_id,evaluation_id,id desc);
create index risks_asset_idx on cd.risks(asset_id);
create index incidents_process_idx on cd.incidents(process_id);

-- SQL clients using browser roles cannot read or write the private schema.
do $$
declare name text;
begin
  for name in select tablename from pg_catalog.pg_tables where schemaname='cd' loop
    execute format('alter table cd.%I enable row level security', name);
  end loop;
end $$;
revoke all on all tables in schema cd from public, anon, authenticated;
revoke all on all sequences in schema cd from public, anon, authenticated;
alter default privileges in schema cd revoke execute on functions from public;
commit;
