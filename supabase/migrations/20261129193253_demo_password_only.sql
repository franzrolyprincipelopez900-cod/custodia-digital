begin;

create table cd.demo_password_only (
  profile_id uuid primary key references cd.profiles(id),
  enabled boolean not null default false
);
alter table cd.demo_password_only enable row level security;
revoke all on cd.demo_password_only from public, anon, authenticated;

create function cd.requires_mfa(member cd.profiles) returns boolean
language sql stable set search_path=pg_catalog,cd as $$
  select member.role in ('admin','auditor') and cd.aal()<>'aal2'
    and not exists (
      select 1 from cd.demo_password_only as demo
      where demo.profile_id=member.id and demo.enabled
    )
$$;
revoke all on function cd.requires_mfa(cd.profiles) from public, anon, authenticated;

create or replace function cd.actor(required cd.profile_role default null) returns cd.profiles
language plpgsql set search_path=pg_catalog,cd as $$
declare member cd.profiles;
begin
  select * into member from cd.profiles where id=cd.user_id() and active for share;
  if member.id is null then
    raise exception using errcode='42501', message='La cuenta carece de acceso a Custodia Digital.';
  end if;
  if required is not null and member.role<>required then
    raise exception using errcode='42501', message='Tu rol no permite esta operación.';
  end if;
  if cd.requires_mfa(member) then
    raise exception using errcode='42501', message='Completa el segundo factor para continuar.';
  end if;
  return member;
end $$;

create or replace function cd.viewer() returns jsonb language sql stable set search_path=pg_catalog,cd as $$
  select jsonb_build_object('id',p.id,'display_name',p.display_name,'role',p.role,'active',p.active,
    'aal',cd.aal(),'needs_mfa',cd.requires_mfa(p))
  from cd.profiles p where p.id=cd.user_id() and p.active
$$;

commit;
