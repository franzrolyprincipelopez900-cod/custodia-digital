begin;
create function cd.workspace() returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor();
declare data jsonb;
begin
  case person.role
    when 'reader' then
      select jsonb_build_object('evaluations',coalesce(jsonb_agg(
        jsonb_build_object('id',e.id,'title',e.title,'period',e.period,'status',e.status,'process',p.name,'closed_at',e.closed_at) order by e.period desc),'[]'))
      into data from cd.report_shares s join cd.evaluations e on s.evaluation_id=e.id join cd.processes p on p.id=e.process_id
      where s.reader_id=person.id and e.status='closed';
    when 'admin' then
      data:=jsonb_build_object(
        'areas',(select coalesce(jsonb_agg(to_jsonb(a) order by a.name),'[]') from cd.areas a),
        'members',(select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('email',u.email,
          'area_ids',(select coalesce(jsonb_agg(s.area_id),'[]') from cd.memberships s where s.profile_id=m.id)) order by m.display_name),'[]')
          from cd.profiles m left join auth.users u on u.id=m.id),
        'identities',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email) order by u.email),'[]')
          from auth.users u left join cd.profiles p on p.id=u.id where p.id is null and u.email is not null),
        'controls',(select coalesce(jsonb_agg(to_jsonb(c) order by c.code),'[]') from cd.controls c where c.active),
        'policies',(select coalesce(jsonb_agg(to_jsonb(p) order by p.code,p.version desc),'[]') from cd.policies p));
    else
      data:=jsonb_build_object(
        'areas',(select coalesce(jsonb_agg(to_jsonb(a) order by a.name),'[]') from cd.areas a where cd.in_area(person.id,a.id)),
        'processes',(select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('area',a.name,'owner',u.display_name) order by p.name),'[]')
          from cd.processes p join cd.areas a on a.id=p.area_id join cd.profiles u on u.id=p.owner_id where cd.in_area(person.id,p.area_id)),
        'auditors',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name,'area_ids',
          (select coalesce(jsonb_agg(m.area_id),'[]') from cd.memberships m where m.profile_id=u.id and cd.in_area(person.id,m.area_id))) order by u.display_name),'[]')
          from cd.profiles u where u.role='auditor' and u.active and exists(
            select 1 from cd.memberships m where m.profile_id=u.id and cd.in_area(person.id,m.area_id))),
        'evaluations',(select coalesce(jsonb_agg((to_jsonb(e)-'report') || jsonb_build_object('process',p.name,'auditor',u.display_name,
          'counts',cd.report(e.id)->'counts','open_findings',(select count(*) from cd.findings f join cd.checks c on c.id=f.check_id
             where c.evaluation_id=e.id and f.status<>'closed')) order by e.period desc,e.created_at desc),'[]')
          from cd.evaluations e join cd.processes p on p.id=e.process_id join cd.profiles u on u.id=e.auditor_id
          where cd.in_area(person.id,p.area_id) and (person.role='analyst' or e.auditor_id=person.id)),
        'assets',(select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('process',p.name,'owner',u.display_name) order by a.name),'[]')
          from cd.assets a join cd.processes p on p.id=a.process_id join cd.profiles u on u.id=a.owner_id where cd.in_area(person.id,p.area_id)),
        'risks',(select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('asset',a.name,'control',c.code,
          'score',r.probability*r.impact,'residual_score',r.residual_probability*r.residual_impact) order by r.probability*r.impact desc,r.created_at desc),'[]')
          from cd.risks r join cd.assets a on a.id=r.asset_id join cd.processes p on p.id=a.process_id
          left join cd.controls c on c.id=r.control_id where cd.in_area(person.id,p.area_id)),
        'incidents',(select coalesce(jsonb_agg(to_jsonb(i) || jsonb_build_object('process',p.name,'deadlines',cd.incident_deadlines(i))
          order by i.known_at desc),'[]') from cd.incidents i join cd.processes p on p.id=i.process_id where cd.in_area(person.id,p.area_id)),
        'privacy',(select coalesce(jsonb_agg(to_jsonb(q) || jsonb_build_object('process',p.name) order by q.received_on desc),'[]')
          from cd.privacy_requests q join cd.processes p on p.id=q.process_id where cd.in_area(person.id,p.area_id)),
        'controls',(select coalesce(jsonb_agg(to_jsonb(c) order by c.code),'[]') from cd.controls c where c.active),
        'policies',(select coalesce(jsonb_agg(to_jsonb(p) order by p.code,p.version desc),'[]') from cd.policies p));
  end case;
  return data;
end $$;

create function cd.audit_read(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor();
declare before_id bigint := nullif(args->>'before','')::bigint;
declare eid uuid := cd.id(args,'evaluation_id');
declare events jsonb;
begin
  if person.role='reader' then raise exception using errcode='42501',message='La bitácora está reservada al equipo interno.'; end if;
  if eid is not null and person.role<>'admin' then perform cd.eval_access(eid); end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]') into events from (
    select l.*,u.display_name as actor,a.name as area from cd.audit_events l
    left join cd.profiles u on u.id=l.actor_id left join cd.areas a on a.id=l.area_id
    left join cd.evaluations e on e.id=l.evaluation_id
    where (before_id is null or l.id<before_id) and (eid is null or l.evaluation_id=eid)
    and (person.role='admin' or (cd.in_area(person.id,l.area_id) and
      (person.role='analyst' or l.evaluation_id is null or e.auditor_id=person.id)))
    order by l.id desc limit 100
  ) x;
  return events;
end $$;

-- PostgREST verifies the token and supplies request.jwt.claims before invoking this RPC.
-- None of the implementation functions or tables in cd are exposed as endpoints.
create function public.custodia(operation text,args jsonb default '{}'::jsonb) returns jsonb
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
