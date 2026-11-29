begin;
create function cd.process_create(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor('analyst');
declare area uuid := cd.id(args,'area_id');
declare created uuid;
begin
  if not cd.in_area(person.id,area) then raise exception using errcode='42501',message='El área no está asignada a tu cuenta.'; end if;
  insert into cd.processes(area_id,name,description,owner_id)
    values(area,cd.required(args,'name',3,120),cd.required(args,'description',5,3000),person.id) returning id into created;
  perform cd.audit('process.created','process',created,area);
  return jsonb_build_object('id',created);
end $$;

create function cd.asset_create(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.processes := cd.process_access(cd.id(args,'process_id'),true);
declare created uuid;
begin
  insert into cd.assets(process_id,owner_id,name,description,container,container_type,confidentiality,integrity,availability)
    values(item.id,cd.user_id(),cd.required(args,'name',3,120),cd.required(args,'description',5,2000),
      cd.required(args,'container',3,160),args->>'container_type',(args->>'confidentiality')::smallint,
      (args->>'integrity')::smallint,(args->>'availability')::smallint) returning id into created;
  perform cd.audit('asset.created','asset',created,item.area_id);
  return jsonb_build_object('id',created);
end $$;

create function cd.risk_action(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.processes;
declare asset cd.assets;
declare risk cd.risks;
declare target uuid := cd.id(args,'control_id');
declare due date;
begin
  if operation='risk.create' then
    select * into asset from cd.assets where id=cd.id(args,'asset_id');
    item := cd.process_access(asset.process_id,true);
    due := (args->>'due_on')::date;
    if due is null or due<cd.today() then raise exception 'El tratamiento necesita una fecha de hoy en adelante.'; end if;
    if target is not null and not exists(select 1 from cd.controls where id=target and active) then
      raise exception 'Selecciona un control vigente.';
    end if;
    insert into cd.risks(asset_id,owner_id,title,threat,vulnerability,consequence,probability,impact,rationale,treatment,plan,due_on,control_id)
      values(asset.id,cd.user_id(),cd.required(args,'title',3,160),cd.required(args,'threat',5,1500),
        cd.required(args,'vulnerability',5,1500),cd.required(args,'consequence',5,1500),(args->>'probability')::smallint,
        (args->>'impact')::smallint,cd.required(args,'rationale',8,1500),args->>'treatment',cd.required(args,'plan',8,1500),due,target)
      returning * into risk;
    perform cd.audit('risk.created','risk',risk.id,item.area_id);
  else
    perform cd.actor('auditor');
    select * into risk from cd.risks where id=cd.id(args) for update;
    item := cd.process_access((select process_id from cd.assets where id=risk.asset_id));
    perform cd.check_version(risk.version,(args->>'version')::int);
    update cd.risks set residual_probability=(args->>'probability')::smallint,residual_impact=(args->>'impact')::smallint,
      verification=cd.required(args,'verification',8,1500),verified_by=cd.user_id(),verified_at=clock_timestamp(),version=version+1 where id=risk.id;
    perform cd.audit('risk.residual_reviewed','risk',risk.id,item.area_id,
      details=>jsonb_build_object('previous_residual_probability',risk.residual_probability,'previous_residual_impact',risk.residual_impact,
        'previous_verification',risk.verification));
  end if;
  return jsonb_build_object('id',risk.id);
end $$;

create function cd.incident_deadlines(i cd.incidents) returns jsonb
language sql stable set search_path=pg_catalog as $$
  select jsonb_build_object(
    'anpd',case when i.personal_data and (i.sensitive_data or i.large_volume or i.many_affected or i.rights_impact) then i.known_at+interval '48 hours' end,
    'titular',case when i.personal_data and i.rights_impact then i.known_at+interval '48 hours' end,
    'cnsd',case when i.digital and i.severity='critical' then i.known_at+interval '48 hours' end,
    'evaluate_cnsd_privacy',coalesce(i.digital and i.personal_data,false)
  )
$$;

create function cd.incident_action(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.processes;
declare incident cd.incidents;
declare expected_state text;
declare known_at timestamptz;
begin
  if operation='incident.create' then
    item := cd.process_access(cd.id(args,'process_id'),true);
    known_at := (args->>'known_at')::timestamptz;
    if known_at is null or known_at>now()+interval '2 minutes' then
      raise exception 'La fecha en que se conoció el incidente debe ser actual o anterior.';
    end if;
    insert into cd.incidents(process_id,owner_id,title,description,occurred_at,known_at)
      values(item.id,cd.user_id(),cd.required(args,'title',3,160),cd.required(args,'description',8,3000),
        nullif(args->>'occurred_at','')::timestamptz,known_at) returning * into incident;
  else
    select * into incident from cd.incidents where id=cd.id(args) for update;
    item := cd.process_access(incident.process_id,true);
    if incident.owner_id<>cd.user_id() then
      raise exception using errcode='42501',message='El seguimiento corresponde al responsable del incidente.';
    end if;
    perform cd.check_version(incident.version,(args->>'version')::int);
    expected_state := case operation when 'incident.assess' then 'reported' when 'incident.respond' then 'assessed' else 'responding' end;
    if incident.status<>expected_state then raise exception 'El incidente está en otra etapa.'; end if;
    if operation='incident.assess' then
      if not (args->>'severity' in ('low','medium','high','critical')) or args->>'severity' is null then
        raise exception 'Indica la severidad del incidente.';
      end if;
      if not coalesce((args->>'personal_data')::boolean,false) and
        (coalesce((args->>'sensitive_data')::boolean,false) or coalesce((args->>'large_volume')::boolean,false)
          or coalesce((args->>'many_affected')::boolean,false) or coalesce((args->>'rights_impact')::boolean,false)) then
        raise exception 'Marca la afectación a datos personales antes de sus criterios específicos.';
      end if;
      update cd.incidents set status='assessed',severity=args->>'severity',triage=cd.required(args,'triage',8,2000),
        personal_data=coalesce((args->>'personal_data')::boolean,false),sensitive_data=coalesce((args->>'sensitive_data')::boolean,false),
        large_volume=coalesce((args->>'large_volume')::boolean,false),many_affected=coalesce((args->>'many_affected')::boolean,false),
        rights_impact=coalesce((args->>'rights_impact')::boolean,false),digital=coalesce((args->>'digital')::boolean,false),
        version=version+1 where id=incident.id returning * into incident;
    elsif operation='incident.respond' then
      update cd.incidents set status='responding',measures=cd.required(args,'measures',8,2000),
        notification_decision=cd.required(args,'notification_decision',8,2000),version=version+1 where id=incident.id returning * into incident;
    else
      update cd.incidents set status='resolved',recovery=cd.required(args,'recovery',8,2000),
        resolved_at=clock_timestamp(),version=version+1 where id=incident.id returning * into incident;
    end if;
  end if;
  perform cd.audit(operation,'incident',incident.id,item.area_id,details=>jsonb_build_object('status',incident.status));
  return to_jsonb(incident) || jsonb_build_object('deadlines',cd.incident_deadlines(incident));
end $$;

create function cd.privacy_action(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.processes;
declare request cd.privacy_requests;
declare received date;
begin
  if operation='privacy.create' then
    item := cd.process_access(cd.id(args,'process_id'),true);
    received := (args->>'received_on')::date;
    if received is null or received>cd.today() then raise exception 'La recepción debe tener una fecha actual o anterior.'; end if;
    insert into cd.privacy_requests(process_id,owner_id,alias,kind,description,received_on)
      values(item.id,cd.user_id(),cd.required(args,'alias',3,80),args->>'kind',
        cd.required(args,'description',8,2000),received) returning * into request;
  else
    select * into request from cd.privacy_requests where id=cd.id(args) for update;
    item := cd.process_access(request.process_id,true);
    if request.owner_id<>cd.user_id() then raise exception using errcode='42501',message='La solicitud corresponde a su responsable.'; end if;
    perform cd.check_version(request.version,(args->>'version')::int);
    if operation='privacy.verify' and request.status='received' then
      update cd.privacy_requests set status='verified',identity_note=cd.required(args,'identity_note',8,2000),
        version=version+1 where id=request.id returning * into request;
    elsif operation='privacy.answer' and request.status='verified' then
      update cd.privacy_requests set status='answered',response=cd.required(args,'response',8,2000),
        answered_at=clock_timestamp(),version=version+1 where id=request.id returning * into request;
    else
      raise exception 'La solicitud está en otra etapa.';
    end if;
  end if;
  perform cd.audit(operation,'privacy_request',request.id,item.area_id);
  return jsonb_build_object('id',request.id);
end $$;

create function cd.admin_action(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor('admin');
declare target uuid;
declare label text;
declare new_version int;
declare new_role cd.profile_role;
declare active_now boolean;
declare area uuid;
declare existing cd.profiles;
begin
  case operation
    when 'admin.area' then
      insert into cd.areas(name) values(cd.required(args,'name',3,100)) returning id into target;
      perform cd.audit('area.created','area',target,target);
    when 'admin.member' then
      target := cd.id(args);
      new_role := (args->>'role')::cd.profile_role;
      active_now := (args->>'active')::boolean;
      if target=person.id then raise exception 'Otra cuenta administradora debe cambiar tus permisos.'; end if;
      if not exists(select 1 from auth.users where id=target) then raise exception 'Selecciona una cuenta del proveedor de identidad.'; end if;
      select * into existing from cd.profiles where id=target for update;
      if existing.id is not null and existing.role<>new_role then
        raise exception 'Conserva el rol histórico de la cuenta. Desactívala y usa una cuenta nueva para otro rol.';
      end if;
      insert into cd.profiles(id,display_name,role,active)
        values(target,cd.required(args,'name',2,120),new_role,active_now)
        on conflict(id) do update set display_name=excluded.display_name,active=excluded.active;
      perform cd.audit('member.saved','profile',target,details=>jsonb_build_object('role',new_role,'active',active_now));
    when 'admin.membership' then
      target := cd.id(args);
      area := cd.id(args,'area_id');
      perform 1 from cd.profiles where id=target and role in ('analyst','auditor') for update;
      if not found then raise exception 'El perfil de área debe ser analista o auditor.'; end if;
      if (args->>'assign')::boolean is true then
        insert into cd.memberships(profile_id,area_id) values(target,area) on conflict do nothing;
      elsif (args->>'assign')::boolean is false then
        if exists(select 1 from cd.processes where area_id=area and owner_id=target) then
          raise exception 'Este usuario es dueño de un proceso del área. Puedes desactivar su acceso conservando la asignación histórica.';
        end if;
        delete from cd.memberships where profile_id=target and area_id=area;
      else
        raise exception 'Indica si la asignación se agrega o se retira.';
      end if;
      perform cd.audit('member.scope_changed','profile',target,area,details=>jsonb_build_object('assigned',(args->>'assign')::boolean));
    when 'admin.control' then
      label := upper(cd.required(args,'code',3,4));
      perform pg_advisory_xact_lock(hashtext('control:'||label));
      select coalesce(max(version),0)+1 into new_version from cd.controls where code=label;
      update cd.controls set active=false where code=label and active;
      insert into cd.controls(code,version,title,criteria,evidence_expected,reference,source_url)
        values(label,new_version,cd.required(args,'title',3,140),cd.required(args,'criteria',8,1500),
          cd.required(args,'evidence_expected',5,1500),cd.required(args,'reference',3,180),nullif(args->>'source_url',''))
        returning id into target;
      perform cd.audit('control.published','control',target,details=>jsonb_build_object('code',label,'version',new_version));
    else
      label := upper(cd.required(args,'code',6,20));
      perform pg_advisory_xact_lock(hashtext('policy:'||label));
      select coalesce(max(version),0)+1 into new_version from cd.policies where code=label;
      insert into cd.policies(code,version,title,body,approved_by)
        values(label,new_version,cd.required(args,'title',3,160),cd.required(args,'body',20,12000),person.id) returning id into target;
      perform cd.audit('policy.published','policy',target,details=>jsonb_build_object('code',label,'version',new_version));
  end case;
  return jsonb_build_object('id',target);
end $$;
commit;
