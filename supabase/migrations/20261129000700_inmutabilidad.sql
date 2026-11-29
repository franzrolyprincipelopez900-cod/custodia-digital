begin;
create function cd.immutable_row() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
  raise exception using errcode='55000',message='El historial y los archivos de evidencia son de solo anexado.';
end $$;

create trigger evidence_immutable before update or delete on cd.evidence
  for each row execute function cd.immutable_row();
create trigger evidence_bytes_immutable before update or delete on cd.evidence_files
  for each row execute function cd.immutable_row();
create trigger reviews_immutable before update or delete on cd.reviews
  for each row execute function cd.immutable_row();
create trigger audit_immutable before update or delete on cd.audit_events
  for each row execute function cd.immutable_row();

-- Serialize evidence attachment with review/case closure, then read the current verdict.
create function cd.guard_evidence_insert() returns trigger
language plpgsql set search_path=pg_catalog,cd as $$
declare status cd.evaluation_state;
declare current_verdict cd.verdict;
begin
  select e.status into status from cd.evaluations e
    join cd.checks k on k.evaluation_id=e.id where k.id=new.check_id for update of e;
  select k.verdict into current_verdict from cd.checks k where k.id=new.check_id;
  if status='closed' or current_verdict not in ('pending','fail') then
    raise exception 'El control ya tiene un veredicto final o la evaluación está cerrada.';
  end if;
  return new;
end $$;

create trigger evidence_check_open before insert on cd.evidence
  for each row execute function cd.guard_evidence_insert();
commit;
