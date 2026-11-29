create schema if not exists auth;
create schema if not exists local_auth;
revoke all on schema local_auth from public;
create table if not exists auth.users (
  id uuid primary key, email text unique not null, password_hash text,
  mfa_secret text, pending_mfa text, last_totp_step bigint,
  activation_hash text unique, activation_expires timestamptz, created_at timestamptz not null default now()
);
create table if not exists local_auth.sessions (
  token_hash text primary key, user_id uuid not null references auth.users(id),
  aal text not null check(aal in ('aal1','aal2')), expires_at timestamptz not null
);
create index if not exists local_session_user on local_auth.sessions(user_id);
create table if not exists local_auth.attempts (
  subject text not null, window_start bigint not null, attempts int not null, primary key(subject,window_start)
);
