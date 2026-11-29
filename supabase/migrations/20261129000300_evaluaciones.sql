begin;
create function cd.evaluation_create(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor('analyst');
declare item cd.processes := cd.process_access(cd.id(args,'process_id'),true);
declare reviewer uuid := cd.id(args,'auditor_id');
declare month_start date := (cd.required(args,'period',7,7)||'-01')::date;
declare created uuid;
begin
  perform 1 from cd.profiles where id=reviewer and active and role='auditor' for share;
  if not found or not cd.in_area(reviewer,item.area_id) then
    raise exception using errcode='22023', message='El auditor debe estar activo y pertenecer al área.';
  end if;
  insert into cd.evaluations(process_id,period,title,created_by,auditor_id)
    values(item.id,month_start,cd.required(args,'title',3,120),person.id,reviewer) returning id into created;
  insert into cd.checks(evaluation_id,control_id)
    select created,id from cd.controls where active order by code;
  if not found then raise exception 'Carga el catálogo de controles antes de crear una evaluación.'; end if;
  perform cd.audit('evaluation.created','evaluation',created,item.area_id,created);
  return jsonb_build_object('id',created);
end $$;

create function cd.evaluation_detail(eid uuid) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.evaluations := cd.eval_access(eid);
declare output jsonb;
begin
  select jsonb_build_object(
    'evaluation', to_jsonb(item)-'report' || jsonb_build_object('process',p.name,'area',a.name,'auditor',au.display_name,'analyst',an.display_name),
    'report', coalesce(item.report,cd.report(eid)),
    'checks',(select coalesce(jsonb_agg(
       to_jsonb(k) || jsonb_build_object('control',to_jsonb(c),'finding',to_jsonb(f),
         'evidence',(select coalesce(jsonb_agg(to_jsonb(v) || jsonb_build_object('author',u.display_name) order by v.created_at),'[]')
            from cd.evidence v join cd.profiles u on u.id=v.author_id where v.check_id=k.id),
         'reviews',(select coalesce(jsonb_agg(to_jsonb(r) || jsonb_build_object('reviewer',u.display_name) order by r.submitted_at,r.id),'[]')
            from cd.reviews r join cd.profiles u on u.id=r.reviewer_id where r.check_id=k.id)
       ) order by c.code),'[]') from cd.checks k join cd.controls c on c.id=k.control_id
         left join cd.findings f on f.check_id=k.id where k.evaluation_id=eid),
    'readers',case when item.status='closed' and item.auditor_id=cd.user_id() then
       (select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name,'shared',s.reader_id is not null) order by u.display_name),'[]')
        from cd.profiles u left join cd.report_shares s on s.reader_id=u.id and s.evaluation_id=eid where u.role='reader' and u.active)
       else '[]'::jsonb end
  ) into output from cd.processes p join cd.areas a on p.area_id=a.id
    join cd.profiles au on au.id=item.auditor_id join cd.profiles an on an.id=item.created_by where p.id=item.process_id;
  return output;
end $$;

create function cd.evaluation_change(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare for_submit boolean := operation='evaluation.submit';
declare item cd.evaluations := cd.eval_access(cd.id(args),case when for_submit then 'analyst'::cd.profile_role else 'auditor'::cd.profile_role end,true);
declare area uuid := (select area_id from cd.processes where id=item.process_id);
declare snapshot jsonb;
begin
  perform cd.check_version(item.version,(args->>'version')::int);
  if for_submit then
    if item.status<>'draft' then raise exception 'Solo un borrador puede enviarse a revisión.'; end if;
    if not exists (select 1 from cd.evidence v join cd.checks k on k.id=v.check_id where k.evaluation_id=item.id) then
      raise exception 'Adjunta al menos una evidencia antes de enviar a revisión.';
    end if;
    update cd.evaluations set status='review',submitted_at=clock_timestamp(),version=version+1 where id=item.id;
    perform cd.audit('evaluation.submitted','evaluation',item.id,area,item.id);
  else
    if item.status<>'review' then raise exception 'Solo una evaluación en revisión puede cerrarse.'; end if;
    if exists(select 1 from cd.checks where evaluation_id=item.id and verdict='pending') then
      raise exception 'Resuelve todos los controles pendientes para cerrar.';
    end if;
    if exists(select 1 from cd.findings f join cd.checks k on k.id=f.check_id where k.evaluation_id=item.id and f.status<>'closed') then
      raise exception 'Verifica las correcciones de todos los hallazgos abiertos para cerrar.';
    end if;
    snapshot := cd.report(item.id) || jsonb_build_object('closed_at',clock_timestamp(),'status','closed');
    update cd.evaluations set status='closed',closed_at=(snapshot->>'closed_at')::timestamptz,report=snapshot,version=version+1 where id=item.id;
    perform cd.audit('evaluation.closed','evaluation',item.id,area,item.id);
  end if;
  return jsonb_build_object('id',item.id);
end $$;

create function cd.evidence_add(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare check_item cd.checks;
declare item cd.evaluations;
declare area uuid;
declare label text := cd.required(args,'filename',1,180);
declare encoded text := cd.required(args,'content',4,4194304);
declare bytes bytea := decode(encoded,'base64');
declare file_type text := cd.file_mime(bytes);
declare evidence_id uuid;
declare hash text := encode(sha256(bytes),'hex');
begin
  select * into check_item from cd.checks where id=cd.id(args,'check_id');
  item := cd.eval_access(check_item.evaluation_id,'analyst',true);
  area := (select area_id from cd.processes where id=item.process_id);
  if item.status='closed' then raise exception 'La evaluación cerrada ya no admite adjuntos.'; end if;
  if check_item.verdict not in ('pending','fail') then raise exception 'El control ya tiene un veredicto final.'; end if;
  if file_type is null or file_type is distinct from args->>'mime' or octet_length(bytes) not between 1 and 3145728
    or label ~ '[[:cntrl:]/\\]' then
    raise exception using errcode='22023', message='Adjunta un PDF, PNG o JPEG válido de hasta 3 MB.';
  end if;
  if (file_type='application/pdf' and label !~* '\.pdf$') or (file_type='image/png' and label !~* '\.png$')
    or (file_type='image/jpeg' and label !~* '\.jpe?g$') then
    raise exception using errcode='22023', message='La extensión del archivo no corresponde a su contenido.';
  end if;
  insert into cd.evidence(check_id,author_id,filename,mime,size,sha256,note)
    values(check_item.id,cd.user_id(),label,file_type,octet_length(bytes),hash,coalesce(btrim(args->>'note'),'')) returning id into evidence_id;
  insert into cd.evidence_files(evidence_id,bytes) values(evidence_id,bytes);
  perform cd.audit('evidence.added','evidence',evidence_id,area,item.id,jsonb_build_object('sha256',hash));
  return jsonb_build_object('id',evidence_id,'sha256',hash);
end $$;

create function cd.evidence_read(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare evidence cd.evidence;
declare item cd.evaluations;
declare bytes bytea;
declare actual text;
declare stored_valid boolean;
declare provided text;
declare matches boolean;
declare area uuid;
begin
  select * into evidence from cd.evidence where id=cd.id(args);
  item := cd.eval_access((select evaluation_id from cd.checks where id=evidence.check_id));
  area := (select area_id from cd.processes where id=item.process_id);
  select f.bytes into bytes from cd.evidence_files f where f.evidence_id=evidence.id;
  actual := encode(sha256(bytes),'hex');
  stored_valid := coalesce(actual=evidence.sha256,false);
  if args ? 'content' then
    provided := encode(sha256(decode(cd.required(args,'content',4,4194304),'base64')),'hex');
  end if;
  matches := stored_valid and coalesce(provided=evidence.sha256,true);
  perform cd.audit(case when operation='evidence.download' then 'evidence.downloaded' else 'evidence.verified' end,
    'evidence',evidence.id,area,item.id,
    jsonb_build_object('candidate',provided is not null,'stored_valid',stored_valid),case when matches then 'ok' else 'mismatch' end);
  return to_jsonb(evidence) || jsonb_build_object('matches',matches,'stored_valid',stored_valid,'computed_sha256',coalesce(provided,actual),
    'content',case when matches and operation='evidence.download' then encode(bytes,'base64') end);
end $$;

create function cd.evidence_matches(vid uuid,kid uuid) returns boolean
language sql stable set search_path=pg_catalog,cd as $$
  select exists (select 1 from cd.evidence v join cd.evidence_files f on v.id=f.evidence_id
    where v.id=vid and v.check_id=kid and v.author_id<>cd.user_id() and v.sha256=encode(sha256(f.bytes),'hex'))
$$;

create function cd.check_review(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare check_item cd.checks;
declare item cd.evaluations;
declare area uuid;
declare result cd.verdict := (args->>'verdict')::cd.verdict;
declare vid uuid := cd.id(args,'evidence_id');
declare reason text := cd.required(args,'rationale',8,2000);
declare due date := nullif(args->>'due_on','')::date;
declare issue uuid;
begin
  select * into check_item from cd.checks where id=cd.id(args);
  item := cd.eval_access(check_item.evaluation_id,'auditor',true);
  select * into check_item from cd.checks where id=check_item.id for update;
  area := (select area_id from cd.processes where id=item.process_id);
  perform cd.check_version(check_item.version,(args->>'version')::int);
  if item.status<>'review' or check_item.verdict<>'pending' or result is null or result='pending' then
    raise exception 'El control debe estar pendiente dentro de una evaluación en revisión.';
  end if;
  if (result='pass' and vid is null) or (vid is not null and not cd.evidence_matches(vid,check_item.id)) then
    raise exception 'Selecciona una evidencia íntegra de este control y de otro usuario.';
  end if;
  if result='fail' and (due is null or due<cd.today()) then
    raise exception 'Indica una fecha de corrección de hoy en adelante.';
  end if;
  if result='fail' then
    insert into cd.findings(check_id,owner_id,opened_by,description,due_on)
      values(check_item.id,item.created_by,cd.user_id(),reason,due) returning id into issue;
    perform cd.audit('finding.opened','finding',issue,area,item.id);
  end if;
  insert into cd.reviews(check_id,reviewer_id,previous,verdict,rationale,evidence_id)
    values(check_item.id,cd.user_id(),check_item.verdict,result,reason,vid);
  update cd.checks set verdict=result,latest_review_at=clock_timestamp(),version=version+1 where id=check_item.id;
  perform cd.audit('check.reviewed','check',check_item.id,area,item.id,jsonb_build_object('verdict',result));
  return jsonb_build_object('id',check_item.id,'finding_id',issue);
end $$;

create function cd.finding_change(operation text,args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare issue cd.findings;
declare check_item cd.checks;
declare item cd.evaluations;
declare area uuid;
declare vid uuid := cd.id(args,'evidence_id');
declare reason text := cd.required(args,'rationale',8,2000);
declare accepted boolean := (args->>'accept')::boolean;
declare sending boolean := operation='finding.submit';
begin
  select * into issue from cd.findings where id=cd.id(args);
  select * into check_item from cd.checks where id=issue.check_id;
  item := cd.eval_access(check_item.evaluation_id,case when sending then 'analyst'::cd.profile_role else 'auditor'::cd.profile_role end,true);
  select * into issue from cd.findings where id=issue.id for update;
  area := (select area_id from cd.processes where id=item.process_id);
  perform cd.check_version(issue.version,(args->>'version')::int);
  if item.status<>'review' then raise exception 'La evaluación debe estar en revisión.'; end if;
  if sending then
    if issue.status<>'open' or issue.owner_id<>cd.user_id() then raise exception 'El hallazgo abierto corresponde a su responsable.'; end if;
    if not exists(select 1 from cd.evidence where id=vid and check_id=issue.check_id and author_id=cd.user_id() and created_at>=issue.opened_at) then
      raise exception 'Adjunta evidencia nueva a este control para justificar la corrección.';
    end if;
    update cd.findings set status='submitted',correction_evidence_id=vid,correction_note=reason,
      corrected_at=clock_timestamp(),version=version+1 where id=issue.id;
    perform cd.audit('finding.submitted','finding',issue.id,area,item.id,jsonb_build_object('evidence_id',vid));
  else
    if issue.status<>'submitted' or accepted is null then raise exception 'Solo puedes verificar una corrección presentada.'; end if;
    if accepted and not cd.evidence_matches(issue.correction_evidence_id,issue.check_id) then
      raise exception 'La evidencia de corrección no pudo verificarse.';
    end if;
    if accepted then
      update cd.findings set status='closed',closed_at=clock_timestamp(),resolution_note=reason,version=version+1 where id=issue.id;
      insert into cd.reviews(check_id,reviewer_id,previous,verdict,rationale,evidence_id)
        values(issue.check_id,cd.user_id(),'fail','pass',reason,issue.correction_evidence_id);
      update cd.checks set verdict='pass',latest_review_at=clock_timestamp(),version=version+1 where id=issue.check_id;
    else
      update cd.findings set status='open',resolution_note=reason,version=version+1 where id=issue.id;
    end if;
    perform cd.audit(case when accepted then 'finding.closed' else 'finding.returned' end,'finding',issue.id,area,item.id,
      jsonb_build_object('evidence_id',issue.correction_evidence_id,'note',reason));
  end if;
  return jsonb_build_object('id',issue.id);
end $$;

create function cd.report_read(eid uuid) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare person cd.profiles := cd.actor();
declare data jsonb;
begin
  if person.role='reader' then
    select e.report into data from cd.evaluations e join cd.report_shares s on s.evaluation_id=e.id
      where e.id=eid and e.status='closed' and s.reader_id=person.id;
    if data is null then raise exception using errcode='42501', message='Este informe no está compartido contigo.'; end if;
    return data;
  end if;
  perform cd.eval_access(eid);
  select coalesce(e.report,cd.report(eid)) into data from cd.evaluations e where e.id=eid;
  return data;
end $$;

create function cd.report_share(args jsonb) returns jsonb
language plpgsql set search_path=pg_catalog,cd as $$
declare item cd.evaluations := cd.eval_access(cd.id(args),'auditor',true);
declare reader uuid := cd.id(args,'reader_id');
declare sharing boolean := (args->>'share')::boolean;
begin
  if item.status<>'closed' or sharing is null then raise exception 'Solo se comparte una evaluación cerrada.'; end if;
  if sharing then
    perform 1 from cd.profiles where id=reader and active and role='reader' for share;
    if not found then raise exception 'Selecciona un lector activo.'; end if;
    insert into cd.report_shares(evaluation_id,reader_id,created_by) values(item.id,reader,cd.user_id()) on conflict do nothing;
  else
    delete from cd.report_shares where evaluation_id=item.id and reader_id=reader;
  end if;
  if found then
    perform cd.audit(case when sharing then 'report.shared' else 'report.unshared' end,
      'report',item.id,(select area_id from cd.processes where id=item.process_id),item.id,jsonb_build_object('reader_id',reader));
  end if;
  return jsonb_build_object('id',item.id);
end $$;
commit;
