begin;

create function cd.user_id() returns uuid language sql stable set search_path=pg_catalog as $$
  select (nullif(current_setting('request.jwt.claims',true),'')::jsonb ->> 'sub')::uuid
$$;

create function cd.aal() returns text language sql stable set search_path=pg_catalog as $$
  select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb ->> 'aal','aal1')
$$;

create function cd.actor(required cd.profile_role default null) returns cd.profiles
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
  if member.role in ('admin','auditor') and cd.aal()<>'aal2' then
    raise exception using errcode='42501', message='Completa el segundo factor para continuar.';
  end if;
  return member;
end $$;

create function cd.in_area(person uuid, area uuid) returns boolean
language sql stable set search_path=pg_catalog,cd as $$
  select exists(select 1 from cd.memberships m where m.profile_id=person and m.area_id=area)
$$;

create function cd.process_access(pid uuid, for_write boolean default false) returns cd.processes
language plpgsql set search_path=pg_catalog,cd as $$
declare member cd.profiles := cd.actor();
declare item cd.processes;
begin
  select * into item from cd.processes where id=pid;
  if item.id is null or not cd.in_area(member.id,item.area_id)
    or member.role not in ('analyst','auditor') or (for_write and member.role<>'analyst') then
    raise exception using errcode='42501', message='El proceso no está disponible para tu cuenta.';
  end if;
  return item;
end $$;

create function cd.eval_access(eid uuid, require_role cd.profile_role default null, lock_row boolean default false)
returns cd.evaluations language plpgsql set search_path=pg_catalog,cd as $$
declare member cd.profiles := cd.actor(require_role);
declare item cd.evaluations;
declare area uuid;
begin
  select e.* into item from cd.evaluations e
    join cd.processes p on e.process_id=p.id where e.id=eid;
  select p.area_id into area from cd.processes p where p.id=item.process_id;
  if item.id is null or not cd.in_area(member.id,area)
    or (member.role = 'auditor' and item.auditor_id<>member.id)
    or (member.role = 'analyst' and require_role='analyst' and item.created_by<>member.id)
    or member.role not in ('analyst','auditor') then
    raise exception using errcode='42501', message='La evaluación no está disponible para tu cuenta.';
  end if;
  if lock_row then
    select * into item from cd.evaluations where id=eid for update;
  end if;
  return item;
end $$;

create function cd.audit(verb text, kind text, entity uuid, area uuid default null, evaluation uuid default null,
  details jsonb default '{}'::jsonb, outcome text default 'ok') returns void
language sql set search_path=pg_catalog,cd as $$
  insert into cd.audit_events(actor_id,area_id,evaluation_id,action,resource_type,resource_id,result,metadata)
  values(cd.user_id(),area,evaluation,verb,kind,entity,outcome,details)
$$;

create function cd.check_version(actual integer, expected integer) returns void
language plpgsql set search_path=pg_catalog as $$
begin
  if expected is null or expected<>actual then
    raise exception using errcode='40001', message='El registro cambió. Recarga la página y vuelve a intentar.';
  end if;
end $$;

create function cd.id(args jsonb, field text default 'id') returns uuid
language sql immutable set search_path=pg_catalog as $$ select nullif(args->>field,'')::uuid $$;

create function cd.required(args jsonb, field text, min_length int, max_length int) returns text
language plpgsql immutable set search_path=pg_catalog as $$
declare value text := btrim(args->>field);
begin
  if value is null or length(value) not between min_length and max_length then
    raise exception using errcode='22023', message='Campo inválido: ' || field || '.';
  end if;
  return value;
end $$;

create function cd.today() returns date language sql stable set search_path=pg_catalog as $$
  select (current_timestamp at time zone 'America/Lima')::date
$$;

create function cd.file_mime(bytes bytea) returns text
language sql immutable strict set search_path=pg_catalog as $$
  select case
    when substring(bytes,1,5)=decode('255044462d','hex') and position(decode('2525454f46','hex') in substring(bytes,greatest(octet_length(bytes)-1023,1)))>0 then 'application/pdf'
    when octet_length(bytes)>=45 and substring(bytes,1,16)=decode('89504e470d0a1a0a0000000d49484452','hex')
      and substring(bytes,octet_length(bytes)-11)=decode('0000000049454e44ae426082','hex') then 'image/png'
    when octet_length(bytes)>=16 and substring(bytes,1,3)=decode('ffd8ff','hex')
      and substring(bytes,octet_length(bytes)-1)=decode('ffd9','hex') then 'image/jpeg'
  end
$$;

create function cd.report(eid uuid) returns jsonb
language sql stable set search_path=pg_catalog,cd as $$
  select jsonb_build_object(
    'id',e.id,'title',e.title,'period',e.period,'process',p.name,'area',a.name,
    'auditor',au.display_name,'closed_at',e.closed_at,'status',e.status,
    'counts',(select jsonb_build_object(
      'pass',count(*) filter(where k.verdict='pass'),'fail',count(*) filter(where k.verdict='fail'),
      'pending',count(*) filter(where k.verdict='pending'),'na',count(*) filter(where k.verdict='na')) from cd.checks k where k.evaluation_id=e.id),
    'checks',(select coalesce(jsonb_agg(jsonb_build_object(
      'code',c.code,'title',c.title,'reference',c.reference,'control_version',c.version,'verdict',k.verdict,
      'reviewed_at',k.latest_review_at,'had_finding',f.id is not null,'finding_state',f.status
    ) order by c.code),'[]'::jsonb) from cd.checks k join cd.controls c on c.id=k.control_id
      left join cd.findings f on f.check_id=k.id where k.evaluation_id=e.id)
  ) from cd.evaluations e join cd.processes p on p.id=e.process_id join cd.areas a on a.id=p.area_id
    join cd.profiles au on au.id=e.auditor_id where e.id=eid
$$;

create function cd.viewer() returns jsonb language sql stable set search_path=pg_catalog,cd as $$
  select jsonb_build_object('id',p.id,'display_name',p.display_name,'role',p.role,'active',p.active,'aal',cd.aal())
  from cd.profiles p where p.id=cd.user_id() and p.active
$$;

commit;



