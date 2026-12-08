-- Operator-only, pre-use rollback. Never discard audit or imported evidence.
-- This re-exposes the known pre-integration limitations. Suspend issuance and
-- logical restore until a corrected release is installed.
begin;
set local lock_timeout='5s';
lock table public.certificates,public.workspace_records,public.matn_catalog,
 private.application_backups,private.matn_template_link_changes,private.matn_source_recovery_history,
 private.matn_approval_reviews,private.recovery_execution in share row exclusive mode;
do $$ begin
 if session_user<>'postgres' or current_setting('role') not in ('none','postgres') then raise exception 'Database operator required';end if;
 if exists(select 1 from private.recovery_execution)
  or exists(select 1 from private.matn_source_recovery_history)
  or exists(select 1 from private.matn_template_link_changes)
  or exists(select 1 from private.matn_approval_reviews)
  or exists(select 1 from private.application_backups where snapshot ? '_recovery')
  or exists(select 1 from public.workspace_records where payload ? 'receivedMatnOrigin')
 then raise exception 'Rollback would remove active recovery evidence; use a reviewed forward fix';end if;
end $$;
do $$
declare d text; name text; anchor text; guard text;
begin
 d:=pg_get_functiondef('private.allocate_certificate_display_number()'::regprocedure);
 anchor:='if private.recovery_active() then';
 if strpos(d,anchor)=0 then raise exception 'Unexpected allocator';end if;
 execute replace(d,anchor,'if current_user=''postgres'' then');
 d:=pg_get_functiondef('private.raise_recovery_sequence_floor(regclass,bigint)'::regprocedure);
 anchor:=', pg_get_serial_sequence(''private.matn_template_link_changes'',''id'')::regclass)';
 if strpos(d,anchor)=0 then raise exception 'Unexpected sequence helper';end if;
 execute replace(d,anchor,')');
 foreach name in array array['private.verify_matn_snapshot_source()','private.check_matn_holding_links()',
 'private.check_matn_catalog_templates()','private.record_matn_template_links()','private.audit_shared_matn_template()','private.index_finalized_ijazah()'] loop
  d:=pg_get_functiondef(name::regprocedure);
  guard:=case when name in ('private.record_matn_template_links()','private.audit_shared_matn_template()') then 'return null;' else 'return new;' end;
  anchor:=' if private.recovery_active() then '||guard||E' end if;\n';
  if strpos(d,anchor)=0 then raise exception 'Unexpected trigger: %',name;end if;
  execute replace(d,anchor,'');
 end loop;
end $$;
do $$
declare d text; name text; anchor text:='private.matn_receipt_hash(state)';
begin
 foreach name in array array['public.review_matn_approval(uuid,jsonb)','private.verify_matn_snapshot_source()'] loop
  d:=pg_get_functiondef(name::regprocedure);
  if strpos(d,anchor)=0 then raise exception 'Unexpected approval hash: %',name;end if;
  execute replace(d,anchor,'encode(sha256(convert_to(state::text,''UTF8'')),''hex'')');
 end loop;
end $$;
drop function private.matn_receipt_hash(jsonb);
drop function public.recover_unavailable_matn_source(uuid,uuid,text,text);
drop function private.invalidate_recovered_matn_reviews();
drop function public.restore_application_backup(jsonb,boolean);
drop function private.restore_application_backup(jsonb,boolean);
alter function private.restore_application_backup_v1(jsonb,boolean) rename to restore_application_backup;
grant execute on function private.restore_application_backup(jsonb,boolean) to authenticated;
create function public.restore_application_backup(data jsonb,overwrite boolean default false) returns jsonb language sql set search_path='' as $$select private.restore_application_backup(data,overwrite);$$;
revoke all on function public.restore_application_backup(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.restore_application_backup(jsonb,boolean) to authenticated;
drop function public.full_application_backup();
drop function private.full_application_backup();
alter function private.full_application_backup_v1() rename to full_application_backup;
grant execute on function private.full_application_backup() to authenticated;
create function public.full_application_backup() returns jsonb language sql stable set search_path='' as $$select private.full_application_backup();$$;
revoke all on function public.full_application_backup() from public,anon,authenticated,service_role;
grant execute on function public.full_application_backup() to authenticated;
drop function private.assert_integrated_manifest(jsonb);
drop function private.recovery_sequence_next(regclass);
drop function private.recovery_active();
drop table private.matn_source_recovery_history;
drop table private.recovery_execution;
alter table private.matn_approval_reviews disable row level security;
commit;
