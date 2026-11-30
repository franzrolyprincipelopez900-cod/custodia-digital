begin;

alter table cd.risks
  add column method_inputs jsonb,
  add column methods_saved_at timestamptz,
  add constraint risk_methods_complete check ((method_inputs is null) = (methods_saved_at is null));

create function cd.risk_methods(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare
  member cd.profiles := cd.actor('analyst');
  risk cd.risks;
  process cd.processes;
  inputs jsonb := '{}'::jsonb;
  spec record;
  value numeric;
  value_text text;
begin
  select * into risk from cd.risks where id=cd.id(args) for update;
  process := cd.process_access((select process_id from cd.assets where id=risk.asset_id),true);
  if risk.owner_id <> member.id then
    raise exception using errcode='42501',message='El análisis corresponde al analista responsable del riesgo.';
  end if;
  perform cd.check_version(risk.version,(args->>'version')::int);

  for spec in select * from (values
    ('asset_value',1,10),('degradation',0,100),('frequency',0.01,365),('efficacy',0,100),
    ('oct_privacy',1,3),('oct_service',1,3),('oct_legal',1,3),('oct_cost',1,3),('oct_image',1,3),
    ('pcm_likelihood',1,5),('pcm_impact',1,5)
  ) as bounds(field,lower_bound,upper_bound) loop
    if jsonb_typeof(args->spec.field) is distinct from 'number' then
      raise exception using errcode='22023',message='Falta una valoración numérica para ' || spec.field || '.';
    end if;
    value := (args->>spec.field)::numeric;
    if value not between spec.lower_bound and spec.upper_bound or
       (spec.field <> 'frequency' and value <> trunc(value)) or value <> round(value,2) then
      raise exception using errcode='22023',message='Valor fuera de escala para ' || spec.field || '.';
    end if;
    inputs := inputs || jsonb_build_object(spec.field,value);
  end loop;

  for spec in select * from (values
    ('dependency',3,180),('safeguard',8,600),('oct_concern',8,600),('pcm_action',8,600),('dimension',3,30)
  ) as lengths(field,minimum,maximum) loop
    if jsonb_typeof(args->spec.field) is distinct from 'string' then
      raise exception using errcode='22023',message='Se requiere texto para ' || spec.field || '.';
    end if;
    value_text := cd.required(args,spec.field,spec.minimum,spec.maximum);
    inputs := inputs || jsonb_build_object(spec.field,value_text);
  end loop;
  if inputs->>'dimension' not in ('confidentiality','integrity','availability','authenticity','traceability') then
    raise exception using errcode='22023',message='Dimensión MAGERIT desconocida.';
  end if;
  update cd.risks set method_inputs=inputs,methods_saved_at=clock_timestamp(),version=version+1 where id=risk.id;
  perform cd.audit('risk.methods_saved','risk',risk.id,process.area_id,
    details=>jsonb_build_object('previous',risk.method_inputs,'analysis',inputs,'version',risk.version+1));
  return jsonb_build_object('id',risk.id,'version',risk.version+1);
end $$;
revoke all on function cd.risk_methods(jsonb) from public,anon,authenticated;

create or replace function public.custodia(operation text,args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,cd as $$
begin
  if cd.user_id() is null then raise exception using errcode='42501',message='Inicia sesión para continuar.'; end if;
  if jsonb_typeof(args) is distinct from 'object' then raise exception using errcode='22023',message='Solicitud inválida.'; end if;
  case operation
    when 'viewer' then return cd.viewer();
    when 'workspace' then return cd.workspace();
    when 'audit.read' then return cd.audit_read(args);
    when 'process.create' then return cd.process_create(args);
    when 'asset.create' then return cd.asset_create(args);
    when 'evaluation.create' then return cd.evaluation_create(args);
    when 'evaluation.read' then return cd.evaluation_detail(cd.id(args));
    when 'evaluation.submit', 'evaluation.close' then return cd.evaluation_change(operation,args);
    when 'evidence.add' then return cd.evidence_add(args);
    when 'evidence.download', 'evidence.verify' then return cd.evidence_read(operation,args);
    when 'check.review' then return cd.check_review(args);
    when 'finding.submit', 'finding.review' then return cd.finding_change(operation,args);
    when 'report.read' then return cd.report_read(cd.id(args));
    when 'report.share' then return cd.report_share(args);
    when 'risk.methods' then return cd.risk_methods(args);
    when 'risk.create', 'risk.verify' then return cd.risk_action(operation,args);
    when 'incident.create', 'incident.assess', 'incident.respond', 'incident.resolve' then return cd.incident_action(operation,args);
    when 'privacy.create', 'privacy.verify', 'privacy.answer' then return cd.privacy_action(operation,args);
    when 'admin.area','admin.member','admin.membership','admin.control','admin.policy' then return cd.admin_action(operation,args);
    else raise exception using errcode='22023',message='Operación desconocida.';
  end case;
end $$;
revoke all on function public.custodia(text,jsonb) from public, anon;
grant execute on function public.custodia(text,jsonb) to authenticated;
commit;
