begin;
-- Recovery privilege is transaction-scoped and private, not a caller-set GUC.
-- Only the validated restore wrapper can enter it. Ordinary privileged issuance
-- must use the same allocator and approval checks as ordinary authenticated writes.
alter table private.matn_approval_reviews enable row level security;
create table private.recovery_execution (
 backend integer not null, transaction_id bigint not null, primary key(backend,transaction_id)
);
alter table private.recovery_execution enable row level security;
revoke all on private.recovery_execution from public,anon,authenticated,service_role;
create function private.recovery_active() returns boolean
language sql volatile security definer set search_path='' as $$
 select exists(select 1 from private.recovery_execution where backend=pg_backend_pid() and transaction_id=txid_current());
$$;
revoke all on function private.recovery_active() from public,anon,authenticated,service_role;
grant execute on function private.recovery_active() to authenticated,service_role;

-- Preserve an independently reviewable evidence envelope for exceptional source
-- replacement; no FK cascade may erase an audit entry if a draft is deleted.
create table private.matn_source_recovery_history (
 id uuid primary key default gen_random_uuid(),
 certificate_id uuid not null, issuer_id uuid not null, actor uuid not null,
 reviewed_at timestamptz not null default now(), reason text not null check(length(btrim(reason)) between 12 and 2000),
 prior_binding jsonb not null, prior_document jsonb not null, replacement_document jsonb not null,
 review_hash text not null check(review_hash ~ '^[0-9a-f]{64}$')
);
alter table private.matn_source_recovery_history enable row level security;
revoke all on private.matn_source_recovery_history from public,anon,authenticated,service_role;

-- Use the exact existing PR #190 allocator and sequence helper, with checked
-- anchors. The former current_user test misclassifies SECURITY DEFINER issuance.
do $$
declare d text; anchor text;
begin
 d:=pg_get_functiondef('private.allocate_certificate_display_number()'::regprocedure);
 anchor:='if current_user=''postgres'' then';
 if strpos(d,anchor)=0 then raise exception 'Unexpected display allocator';end if;
 execute replace(d,anchor,'if private.recovery_active() then');
 d:=pg_get_functiondef('private.raise_recovery_sequence_floor(regclass,bigint)'::regprocedure);
 anchor:='''public.certificate_display_number_seq''::regclass)';
 if strpos(d,anchor)=0 then raise exception 'Unexpected recovery sequence helper';end if;
 execute replace(d,anchor,'''public.certificate_display_number_seq''::regclass, pg_get_serial_sequence(''private.matn_template_link_changes'',''id'')::regclass)');
end $$;

-- Preserve frozen data and audit evidence only during the authorized restore
-- transaction. Do not disable triggers, change session_replication_role, or
-- skip ordinary immutable-row, provenance, identity or scholarly route guards.
do $$
declare d text; name text; anchor text; guard text;
begin
 foreach name in array array[
  'private.verify_matn_snapshot_source()',
  'private.check_matn_holding_links()',
  'private.check_matn_catalog_templates()',
  'private.record_matn_template_links()',
  'private.audit_shared_matn_template()',
  'private.index_finalized_ijazah()'
 ] loop
  d:=pg_get_functiondef(name::regprocedure);
  anchor:=E'\nbegin\n';
  if strpos(d,anchor)=0 then raise exception 'Unexpected recovery trigger body: %',name;end if;
  guard:=case when name in ('private.record_matn_template_links()','private.audit_shared_matn_template()') then 'return null;' else 'return new;' end;
  execute replace(d,anchor,anchor||' if private.recovery_active() then '||guard||E' end if;\n');
 end loop;
end $$;


-- A receipt is valid only in the originating running database. A restart,
-- database clone or recovered database requires a new review even before the
-- operator purges the transient rows. The epoch is not client-controlled.
create function private.matn_receipt_hash(state jsonb) returns text
language sql stable security invoker set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_array(state,current_database(),
  (select oid from pg_catalog.pg_database where datname=current_database()),
  pg_postmaster_start_time())::text,'UTF8')),'hex');
$$;
revoke all on function private.matn_receipt_hash(jsonb) from public,anon,authenticated,service_role;
do $$
declare d text; name text; anchor text:='encode(sha256(convert_to(state::text,''UTF8'')),''hex'')';
begin
 foreach name in array array['public.review_matn_approval(uuid,jsonb)','private.verify_matn_snapshot_source()'] loop
  d:=pg_get_functiondef(name::regprocedure);
  if strpos(d,anchor)=0 then raise exception 'Unexpected approval hash: %',name;end if;
  execute replace(d,anchor,'private.matn_receipt_hash(state)');
 end loop;
end $$;
revoke all on private.matn_approval_reviews,private.matn_template_link_changes from service_role;
revoke all on function private.matn_approval_state(uuid),private.verify_matn_snapshot_source() from service_role;

-- Preserve the 27-array format for historical archives. New exports carry a
-- versioned envelope and two durable journals, with sequence next-value floors.
alter function private.full_application_backup() rename to full_application_backup_v1;
revoke all on function private.full_application_backup_v1() from public,anon,authenticated,service_role;
create function private.recovery_sequence_next(target regclass) returns bigint
language plpgsql stable security invoker set search_path='' as $$
declare v bigint; called boolean;
begin
 execute format('select last_value,is_called from %s',target) into v,called;
 return v+case when called then 1 else 0 end;
end $$;
revoke all on function private.recovery_sequence_next(regclass) from public,anon,authenticated,service_role;

create function private.full_application_backup() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 return private.full_application_backup_v1()||jsonb_build_object(
  '_recovery',jsonb_build_object('version',2,'next',jsonb_build_object(
   'route',private.recovery_sequence_next('public.builder_route_number'::regclass),
   'artwork',private.recovery_sequence_next('public.builder_book_artwork_number'::regclass),
   'display',private.recovery_sequence_next('public.certificate_display_number_seq'::regclass),
   'templateJournal',private.recovery_sequence_next(pg_get_serial_sequence('private.matn_template_link_changes','id')::regclass))),
  'matn_template_link_changes',coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from private.matn_template_link_changes t),'[]'::jsonb),
  'matn_source_recovery_history',coalesce((select jsonb_agg(to_jsonb(t) order by t.id) from private.matn_source_recovery_history t),'[]'::jsonb));
end $$;
revoke all on function private.full_application_backup() from public,anon,authenticated,service_role;
grant execute on function private.full_application_backup() to authenticated;
create or replace function public.full_application_backup() returns jsonb
language sql stable set search_path='' as $$select private.full_application_backup();$$;

create function private.assert_integrated_manifest(data jsonb) returns void
language plpgsql stable security invoker set search_path='' as $$
declare key text; entry jsonb; keys text[]; t regclass; duplicates bigint;
begin
 if jsonb_typeof(data) is distinct from 'object' then raise exception 'Complete backup required' using errcode='22023';end if;
 if not data ? '_recovery' then
  perform private.assert_recovery_manifest(data);
  -- A legacy archive cannot prove history for these newly introduced features.
  if exists(select 1 from jsonb_array_elements(data->'workspace_records') w where w->'payload' ? 'receivedMatnOrigin')
  then raise exception 'Imported provenance requires version 2 backup';end if;
  return;
 end if;
 if data->'_recovery'->'version' is distinct from '2'::jsonb
  or jsonb_typeof(data->'_recovery') is distinct from 'object'
  or (data->'_recovery')-array['version','next'] <> '{}'::jsonb
  or jsonb_typeof(data->'_recovery'->'next') is distinct from 'object'
  or not (data->'_recovery'->'next') ?& array['route','artwork','display','templateJournal']
  or (data->'_recovery'->'next')-array['route','artwork','display','templateJournal'] <> '{}'::jsonb
 then raise exception 'Unsupported backup format' using errcode='22023';end if;
 foreach key in array array['route','artwork','display','templateJournal'] loop
  if jsonb_typeof(data->'_recovery'->'next'->key) is distinct from 'number'
   or coalesce(data->'_recovery'->'next'->>key,'') !~ '^[1-9][0-9]*$'
  then raise exception 'Invalid recovery sequence floor' using errcode='22023';end if;
 end loop;
 perform private.assert_recovery_manifest(data-array['_recovery','matn_template_link_changes','matn_source_recovery_history']);
 foreach key in array array['matn_template_link_changes','matn_source_recovery_history'] loop
  if jsonb_typeof(data->key) is distinct from 'array' then raise exception 'Missing recovery journal: %',key using errcode='22023';end if;
  t:=to_regclass('private.'||key);
  select array_agg(attname::text order by attnum) into keys from pg_attribute where attrelid=t and attnum>0 and not attisdropped;
  for entry in select value from jsonb_array_elements(data->key) loop
   if jsonb_typeof(entry) is distinct from 'object' or not entry ?& keys
    or (select count(*) from jsonb_object_keys(entry))<>cardinality(keys) or entry->'id' is null or entry->'id'='null'
   then raise exception 'Invalid recovery journal row: %',key using errcode='22023';end if;
  end loop;
  execute format('select count(*) from (select id from jsonb_populate_recordset(null::%s,$1) group by id having count(*)>1) d',t)
   into duplicates using data->key;
  if duplicates>0 then raise exception 'Duplicate recovery journal identity: %',key using errcode='22023';end if;
 end loop;
end $$;
revoke all on function private.assert_integrated_manifest(jsonb) from public,anon,authenticated,service_role;

alter function private.restore_application_backup(jsonb,boolean) rename to restore_application_backup_v1;
revoke all on function private.restore_application_backup_v1(jsonb,boolean) from public,anon,authenticated,service_role;

create function private.restore_application_backup(data jsonb,overwrite boolean default false) returns jsonb
language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare result jsonb; version_two boolean; floors jsonb; operator_session boolean;
begin
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 if overwrite is null then raise exception 'Explicit recovery mode required' using errcode='22023';end if;
 operator_session:=session_user='postgres' and current_setting('role') in ('none','postgres');
 -- Lock every table written by the legacy restore, as well as authorization
 -- and archive evidence, before checking permissions or comparing history.
 lock table public.accounts,public.issuers,public.issuer_accounts,public.students,public.student_accounts,
  public.qiraat,public.riwayat,public.certificate_subjects,public.sanads,public.certificates,
  public.certificate_snapshots,public.workspace_records,public.matn_catalog,public.matn_requests,public.content_audit,
  public.builder_people,public.builder_books,public.builder_chains,public.builder_nodes,public.builder_person_merges,
  private.registration_counters,private.issuer_certificate_counters,private.certificate_number_allocations,
  private.annual_issuer_counters,private.annual_certificate_allocations,private.legacy_records,private.ijazah_verification_index,
  private.application_backups,private.account_deletions,private.matn_template_link_changes,private.matn_source_recovery_history,
  private.matn_approval_reviews in share row exclusive mode;
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 if private.recovery_active() then raise exception 'Nested restore prohibited';end if;
 perform private.assert_integrated_manifest(data);
 if not operator_session then
  if not exists(select 1 from private.application_backups where snapshot=data)
  then raise exception 'Use an exact retained backup or authorized operator recovery' using errcode='42501';end if;
  -- A genuine old archive may contain revoked permissions. Browser recovery
  -- cannot resurrect an account, issuer grant, recipient link or old profile,
  -- nor overwrite existing data. Identity recovery is an operator-only task.
  if overwrite or exists(select 1 from jsonb_populate_recordset(null::public.accounts,data->'accounts') b
   left join public.accounts a on a.id=b.id where a.id is null or
    (a.auth_user_id,a.role,a.active,a.can_issue,a.username,a.legacy_auth_id)
    is distinct from (b.auth_user_id,b.role,b.active,b.can_issue,b.username,b.legacy_auth_id))
   or exists(select 1 from jsonb_populate_recordset(null::public.issuers,data->'issuers') b
    left join public.issuers i on i.id=b.id where i.id is null or i.print_profile is distinct from b.print_profile)
   or exists(select 1 from jsonb_populate_recordset(null::public.issuer_accounts,data->'issuer_accounts') b
    where not exists(select 1 from public.issuer_accounts a where a.issuer_id=b.issuer_id and a.account_id=b.account_id))
   or exists(select 1 from jsonb_populate_recordset(null::public.student_accounts,data->'student_accounts') b
    where not exists(select 1 from public.student_accounts a where a.student_id=b.student_id and a.account_id=b.account_id))
  then raise exception 'Identity recovery or overwrite requires authorized operator recovery' using errcode='42501';end if;
 end if;
 version_two:=data ? '_recovery';
 -- Account tombstones survive logical recovery. Do not insert an old active
 -- identity that was intentionally deleted, even during operator recovery.
 if exists(select 1 from jsonb_populate_recordset(null::public.accounts,data->'accounts') b
  join private.account_deletions d on d.account_id=b.id where b.active or b.role='admin')
 then raise exception 'Backup conflicts with a deleted account';end if;
 -- Never silently reuse or discard historically allocated serials.
 if exists(select 1 from jsonb_populate_recordset(null::private.annual_certificate_allocations,data->'annual_certificate_allocations') b
  join private.annual_certificate_allocations a on a.certificate_id=b.certificate_id or (a.issuer_id,a.year,a.serial)=(b.issuer_id,b.year,b.serial)
  where to_jsonb(a) is distinct from to_jsonb(b))
 or exists(select 1 from jsonb_populate_recordset(null::private.certificate_number_allocations,data->'certificate_number_allocations') b
  join private.certificate_number_allocations a on a.certificate_id=b.certificate_id or (a.issuer_id,a.serial)=(b.issuer_id,b.serial)
  where to_jsonb(a) is distinct from to_jsonb(b))
 then raise exception 'Backup conflicts with historical number allocations';end if;
 -- The old merge inserts missing nodes even into existing confirmed routes.
 -- Refuse any alteration to an existing confirmed chain or its membership.
 if exists(select 1 from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b
  join public.builder_chains c on c.id=b.id and c.confirmed where to_jsonb(c) is distinct from to_jsonb(b))
 or exists(select 1 from jsonb_populate_recordset(null::public.builder_nodes,data->'builder_nodes') b
  join public.builder_chains c on c.id=b.chain_id and c.confirmed
  left join public.builder_nodes n on (n.chain_id,n.branch,n.position)=(b.chain_id,b.branch,b.position)
  where to_jsonb(n) is distinct from to_jsonb(b))
 then raise exception 'Backup conflicts with a confirmed scholarly route';end if;
 -- An older snapshot cannot erase a confirmed exceptional association or
 -- silently roll back journaled template links.
 if overwrite and (exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') b
  join public.certificates c on c.id=b.id join private.matn_source_recovery_history j on j.certificate_id=c.id
  where c.draft->'matnSource' is distinct from b.draft->'matnSource')
  or exists(select 1 from jsonb_populate_recordset(null::public.workspace_records,data->'workspace_records') b
  join public.workspace_records w on (w.kind,w.id)=(b.kind,b.id)
  join private.matn_template_link_changes j on j.source_id=w.id and j.source_kind=w.kind
  where private.matn_holding_links(w.kind,w.payload) is distinct from private.matn_holding_links(b.kind,b.payload)))
 then raise exception 'Backup conflicts with reviewed Matn source history';end if;
 -- Do not allow a merge to rewrite the sanad linked to an existing issued certificate.
 if exists(select 1 from jsonb_populate_recordset(null::public.sanads,data->'sanads') b join public.sanads s on s.id=b.id
  where to_jsonb(s)<>to_jsonb(b) and exists(select 1 from public.certificates c where c.sanad_id=s.id and c.status='finalized'))
 then raise exception 'Backup conflicts with issued sanad history';end if;
 -- Every incoming finalized row must contain its exact snapshot in the archive.
 -- Reject draft snapshots rather than letting the recovery marker issue a certificate.
 if exists(select 1 from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') s
  where not exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') c where c.id=s.certificate_id and c.status='finalized'))
 then raise exception 'Recovery snapshot does not belong to a finalized certificate';end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') c
  join jsonb_populate_recordset(null::public.certificate_subjects,data->'certificate_subjects') sub on sub.code=c.riwayah_code
  where c.status='finalized' and sub.kind='matn' and not exists(select 1 from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') s where s.certificate_id=c.id))
 then raise exception 'Finalized Matn snapshot missing';end if;
 if exists(select 1 from jsonb_populate_recordset(null::private.ijazah_verification_index,data->'verification_index') b
  join private.ijazah_verification_index v on v.registration_number=b.registration_number or v.certificate_id=b.certificate_id
  where to_jsonb(v)<>to_jsonb(b) and v.published)
 then raise exception 'Backup conflicts with published verification history';end if;
 if version_two then
  if exists(select 1 from jsonb_populate_recordset(null::private.matn_template_link_changes,data->'matn_template_link_changes') b join private.matn_template_link_changes j on j.id=b.id where to_jsonb(j)<>to_jsonb(b))
   or exists(select 1 from jsonb_populate_recordset(null::private.matn_source_recovery_history,data->'matn_source_recovery_history') b join private.matn_source_recovery_history j on j.id=b.id where to_jsonb(j)<>to_jsonb(b))
  then raise exception 'Backup conflicts with immutable Matn history';end if;
 end if;
 insert into private.recovery_execution values(pg_backend_pid(),txid_current());
 result:=private.restore_application_backup_v1(data-array['_recovery','matn_template_link_changes','matn_source_recovery_history'],overwrite);
 if exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') b
  left join public.certificates c on c.id=b.id where b.status='finalized' and to_jsonb(c) is distinct from to_jsonb(b))
  or exists(select 1 from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') b
   left join public.certificate_snapshots s on s.certificate_id=b.certificate_id where to_jsonb(s) is distinct from to_jsonb(b))
  or exists(select 1 from jsonb_populate_recordset(null::private.ijazah_verification_index,data->'verification_index') b
   left join private.ijazah_verification_index v on v.registration_number=b.registration_number where b.published and to_jsonb(v) is distinct from to_jsonb(b))
 then raise exception 'Recovered immutable certificate evidence differs';end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') c
  join jsonb_populate_recordset(null::public.sanads,data->'sanads') b on b.id=c.sanad_id
  left join public.sanads s on s.id=b.id where c.status='finalized' and to_jsonb(s) is distinct from to_jsonb(b))
 or exists(select 1 from jsonb_populate_recordset(null::private.annual_certificate_allocations,data->'annual_certificate_allocations') b
  left join private.annual_certificate_allocations a on a.certificate_id=b.certificate_id where to_jsonb(a) is distinct from to_jsonb(b))
 or exists(select 1 from jsonb_populate_recordset(null::private.certificate_number_allocations,data->'certificate_number_allocations') b
  left join private.certificate_number_allocations a on a.certificate_id=b.certificate_id where to_jsonb(a) is distinct from to_jsonb(b))
 then raise exception 'Recovered sanad or number evidence differs';end if;
 if version_two then
  insert into private.matn_template_link_changes overriding system value select * from jsonb_populate_recordset(null::private.matn_template_link_changes,data->'matn_template_link_changes') on conflict(id) do nothing;
  insert into private.matn_source_recovery_history select * from jsonb_populate_recordset(null::private.matn_source_recovery_history,data->'matn_source_recovery_history') on conflict(id) do nothing;
  floors:=data->'_recovery'->'next';
  perform private.raise_recovery_sequence_floor('public.builder_route_number'::regclass,(floors->>'route')::bigint-1);
  perform private.raise_recovery_sequence_floor('public.builder_book_artwork_number'::regclass,(floors->>'artwork')::bigint-1);
  perform private.raise_recovery_sequence_floor('public.certificate_display_number_seq'::regclass,(floors->>'display')::bigint-1);
  perform private.raise_recovery_sequence_floor(pg_get_serial_sequence('private.matn_template_link_changes','id')::regclass,
   greatest((floors->>'templateJournal')::bigint-1,(select max(id) from private.matn_template_link_changes)));
 end if;
 -- Verify provenance against the recovered immutable certificate, not the
 -- current issuer profile or current student link. An unresolved origin
 -- indicates incomplete/conflicting evidence and rolls back the entire restore.
 if exists(select 1 from public.workspace_records w
  cross join lateral (select w.payload->'receivedMatnOrigin' o) p
  left join public.certificates c on c.id::text=p.o->>'sourceCertificateId'
  left join public.certificate_snapshots s on s.certificate_id=c.id
  left join public.accounts a on a.id::text=p.o->>'importingAccountId'
  where w.kind='mutoonHoldings' and w.payload ? 'receivedMatnOrigin' and (
   c.status is distinct from 'finalized' or s.certificate_id is null or a.id is null
   or a.auth_user_id::text is distinct from w.payload->>'ownerId'
   or c.issuer_id::text is distinct from p.o->>'sourceIssuerId'
   or c.registration_number is distinct from p.o->>'sourceRegistrationNumber'
   or w.payload->>'catalogId' is distinct from p.o->>'originalCatalogId'
   or encode(sha256(convert_to(((s.content-'formatting')||jsonb_build_object('formatting',(s.content->>'formatting')::jsonb))::text,'UTF8')),'hex') is distinct from p.o->>'sourceSnapshotHash'))
 then raise exception 'Recovered Matn provenance cannot be verified';end if;
 delete from private.matn_approval_reviews;
 delete from private.recovery_execution where backend=pg_backend_pid() and transaction_id=txid_current();
 return result||jsonb_build_object('backupVersion',case when version_two then 2 else 1 end,'approvalReceiptsInvalidated',true);
end $$;
revoke all on function private.restore_application_backup(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function private.restore_application_backup(jsonb,boolean) to authenticated;
create or replace function public.restore_application_backup(data jsonb,overwrite boolean default false) returns jsonb
language sql set search_path='' as $$select private.restore_application_backup(data,overwrite);$$;

-- Full physical/logical database cloning may copy transient receipts as data.
-- Run this operator-only step before restoring access, never during normal issuance.
create function private.invalidate_recovered_matn_reviews() returns bigint
language plpgsql security definer set search_path='' as $$
declare n bigint;
begin
 if session_user<>'postgres' or current_setting('role') not in ('none','postgres') then raise exception 'Database operator required' using errcode='42501';end if;
 delete from private.matn_approval_reviews;
 get diagnostics n=row_count;
 delete from private.recovery_execution;
 return n;
end $$;
revoke all on function private.invalidate_recovered_matn_reviews() from public,anon,authenticated,service_role;

-- Explicit exceptional recovery; the stored evidence must actually describe
-- the currently bound source. No guessed historical association or fallback.
create function public.recover_unavailable_matn_source(target uuid,replacement_id uuid,expected_revision text default null,reason text default null)
returns jsonb language plpgsql security definer set search_path='' set lock_timeout='5s' as $$
declare c public.certificates; s public.sanads; i public.issuers; original jsonb; old_ref jsonb; identity jsonb;
 guest boolean; owner_id text; facts jsonb; prior jsonb; holding jsonb; ext jsonb; tpl jsonb; slot text; template_kind text; n integer; unavailable boolean:=false; fingerprint text;
begin
 if not private.issuance_allowed() then raise exception 'Issuing capability required' using errcode='42501';end if;
 -- Consistent table order with logical restore; acquire locks before checking
 -- authorization and evidence so source and recipient changes cannot race review.
 lock table public.accounts,public.issuers,public.issuer_accounts,public.sanads,public.certificates,
  public.workspace_records,public.matn_catalog in share row exclusive mode;
 if not private.issuance_allowed() then raise exception 'Issuing capability required' using errcode='42501';end if;
 select * into c from public.certificates where id=target and status='draft' and private.can_manage_issuer(issuer_id) for update;
 if not found then raise exception 'Issuer access required' using errcode='42501';end if;
 select * into strict s from public.sanads where id=c.sanad_id and issuer_id=c.issuer_id for share;
 if s.body->'editor'->>'matnCode' is distinct from c.riwayah_code or not exists(select 1 from public.certificate_subjects where code=c.riwayah_code and kind='matn') then raise exception 'Matn subject mismatch';end if;
 select * into strict i from public.issuers where id=c.issuer_id for share;
 original:=(s.body->'editor'->>'matnFormatting')::jsonb->'document';
 old_ref:=coalesce(c.draft->'matnSource',original->'sourceMatn');
 if jsonb_typeof(original) is distinct from 'object' or jsonb_typeof(original->'sanad') is distinct from 'string' or jsonb_typeof(original->'bookName') is distinct from 'string' or nullif(btrim(original->>'sanad'),'') is null or nullif(btrim(original->>'bookName'),'') is null
  or coalesce(old_ref->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
 then raise exception 'Insufficient historical evidence';end if;
 if original->'sourceMatn'->>'id' is distinct from old_ref->>'id' then
  select replacement_document into original from private.matn_source_recovery_history
  where certificate_id=c.id and replacement_document->'sourceMatn'=old_ref order by reviewed_at desc,id desc limit 1;
  if original is null then raise exception 'Insufficient historical evidence for current binding';end if;
 end if;
 guest:=nullif(i.print_profile->>'personalAccount','') is null or nullif(s.body->'editor'->>'additionalShaykh','') is not null;
 owner_id:=case when guest then auth.uid()::text else private.matn_personal_owner(i)::text end;
 if owner_id is null or (guest and not private.is_admin())
  or (old_ref ? 'ownerId' and old_ref->>'ownerId' is distinct from owner_id)
  or (old_ref ? 'issuerId' and old_ref->>'issuerId' is distinct from c.issuer_id::text)
  or (old_ref ? 'sourceType' and old_ref->>'sourceType' is distinct from (case when guest then 'additional' else 'personal' end))
  or coalesce(old_ref->>'guestId','') is distinct from (case when guest then c.issuer_id::text else '' end)
  or (original->'sourceMatn' ? 'ownerId' and original->'sourceMatn'->>'ownerId' is distinct from owner_id)
  or (original->'sourceMatn' ? 'issuerId' and original->'sourceMatn'->>'issuerId' is distinct from c.issuer_id::text)
  or (original->'sourceMatn' ? 'sourceType' and original->'sourceMatn'->>'sourceType' is distinct from (case when guest then 'additional' else 'personal' end))
  or (original->'sourceMatn' ? 'guestId' and coalesce(original->'sourceMatn'->>'guestId','') is distinct from (case when guest then c.issuer_id::text else '' end))
  or nullif(old_ref->>'catalogId','') is distinct from nullif(original->'sourceMatn'->>'catalogId','')
 then raise exception 'Historical source scope mismatch' using errcode='42501';end if;
 if replacement_id::text=old_ref->>'id' then raise exception 'Select a different source';end if;
 identity:=jsonb_build_object('issuerId',c.issuer_id,'ownerId',owner_id,'guestId',case when guest then c.issuer_id::text else '' end,'sourceType',case when guest then 'additional' else 'personal' end);
 -- Inspect the actual locked holding. Do not convert arbitrary validation,
 -- malformed documents, wrong ownership or ambiguous identity into absence.
 if guest then
  select count(*) into n from public.workspace_records where kind='additionalShaykhExtensions' and payload->>'shaykhId'=c.issuer_id::text;
  if n>1 then raise exception 'Ambiguous historical issuer extension';end if;
  select payload into ext from public.workspace_records where kind='additionalShaykhExtensions' and payload->>'shaykhId'=c.issuer_id::text;
  if ext is not null then
   if jsonb_typeof((ext->>'mutoonJson')::jsonb) is distinct from 'array' then raise exception 'Invalid historical issuer extension';end if;
   select count(*) into n from jsonb_array_elements((ext->>'mutoonJson')::jsonb) m where m->>'id'=old_ref->>'id';
   if n>1 then raise exception 'Ambiguous historical holding';end if;
   select m into holding from jsonb_array_elements((ext->>'mutoonJson')::jsonb) m where m->>'id'=old_ref->>'id';
  end if;
 else
  select payload into holding from public.workspace_records where kind='mutoonHoldings' and id=(old_ref->>'id')::uuid;
  if holding is not null and holding->>'ownerId' is distinct from owner_id then raise exception 'Historical holding owner mismatch' using errcode='42501';end if;
 end if;
 if holding is null then unavailable:=true;
 else
  if nullif(holding->>'catalogId','') is distinct from nullif(old_ref->>'catalogId','')
   or (nullif(old_ref->>'catalogId','') is null and holding->>'name' is distinct from original->>'bookName')
  then raise exception 'Historical holding identity changed';end if;
  if holding->'archived'='true'::jsonb then unavailable:=true;
  elsif nullif(holding->>'catalogId','') is not null and not exists(select 1 from public.matn_catalog where id=(holding->>'catalogId')::uuid and status='published') then unavailable:=true;
  else
   foreach template_kind in array array['introduction','conclusion'] loop
    slot:=nullif(holding->>(template_kind||'Id'),'');
    if slot is null then continue;end if;
    select payload into tpl from public.workspace_records where kind='mutoonTextTemplates' and id=slot::uuid;
    if tpl is null then unavailable:=true;continue;end if;
    if tpl->>'kind' is distinct from template_kind or (tpl->>'ownerId'=owner_id or coalesce(tpl->>'ownerId','')='' or tpl->'reusable'='true'::jsonb) is not true
    then raise exception 'Historical template scope mismatch';end if;
    if not private.matn_template_published(tpl) then unavailable:=true;end if;
   end loop;
  end if;
 end if;
 if not unavailable then
  -- Propagate any validation failure; only the conditions above qualify.
  prior:=public.read_matn_source(c.issuer_id,old_ref||identity);
  raise exception 'Use normal review for an available source';
 end if;
 facts:=public.read_matn_source(c.issuer_id,identity||jsonb_build_object('id',replacement_id));
 if nullif(facts->'document'->'sourceMatn'->>'catalogId','') is distinct from nullif(old_ref->>'catalogId','')
  or (nullif(old_ref->>'catalogId','') is null and facts->'document'->>'bookName' is distinct from original->>'bookName')
 then raise exception 'Select a holding for the same matn';end if;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(c.id,c.draft,s.body,original,old_ref,holding,facts->'document')::text,'UTF8')),'hex');
 if expected_revision is null and reason is not null then raise exception 'Review revision required';end if;
 if expected_revision is not null then
  if expected_revision is distinct from fingerprint or coalesce(length(btrim(reason)),0) not between 12 and 2000 then raise exception 'Review changed or recovery reason missing';end if;
  insert into private.matn_source_recovery_history(certificate_id,issuer_id,actor,reason,prior_binding,prior_document,replacement_document,review_hash)
   values(c.id,c.issuer_id,auth.uid(),btrim(reason),old_ref,original,facts->'document',fingerprint);
  update public.certificates set draft=jsonb_set(draft,'{matnSource}',facts->'document'->'sourceMatn') where id=c.id;
  delete from private.matn_approval_reviews where certificate_id=c.id;
 end if;
 return jsonb_build_object('before',original,'after',facts->'document','revision',fingerprint,'holdingId',replacement_id);
end $$;
revoke all on function public.recover_unavailable_matn_source(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.recover_unavailable_matn_source(uuid,uuid,text,text) to authenticated;
commit;
