begin;

update cd.demo_password_only
set enabled = false
where enabled;

commit;
