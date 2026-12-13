-- Operator-only rollback. NEVER run as an application RPC or automatic migration.
-- Restore exact function definitions from production db082bf before PR #190.
-- Does not roll back data, sequence values, or migration history.
begin;
set local lock_timeout='5s';
set local statement_timeout='60s';
do $guard$
begin
 if current_user <> 'postgres' then raise exception 'Recovery rollback requires postgres operator';end if;
 if (select prosrc from pg_proc where oid='private.restore_application_backup(jsonb,boolean)'::regprocedure) is distinct from $expected_restore$
declare mutable uuid[]; new_routes uuid[]; n integer;
begin
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 perform private.assert_recovery_manifest(data);
 -- Auth identities must be restored separately before logical application data.
 if exists(select 1 from jsonb_populate_recordset(null::public.accounts,data->'accounts') b
  where b.auth_user_id is not null and not exists(select 1 from auth.users u where u.id=b.auth_user_id)) then
  raise exception 'Authentication identities must be recovered before application records' using errcode='23503';
 end if;
 lock table public.accounts,public.issuers,public.students,public.sanads,public.certificates,
  public.certificate_snapshots,public.workspace_records,public.builder_people,public.builder_books,
  public.builder_chains,public.builder_nodes,public.builder_person_merges in share row exclusive mode;
 if exists(select 1 from jsonb_populate_recordset(null::public.builder_person_merges,data->'builder_person_merges') b
  join public.builder_person_merges m on m.id=b.id where to_jsonb(m)<>to_jsonb(b)) then
  raise exception 'Backup conflicts with immutable narrator merge history';
 end if;
 -- Existing scholarly records are not replaced by a merge restore. A missing
 -- grandfathered Kubra route requires operator-level database recovery; it cannot
 -- be republished through today's stricter scholarly validation.
 if exists(select 1 from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b
  where b.kind='route' and b.reading_scope='kubra' and not b.archived and b.continuation_ids is null
  and (b.confirmed or length(b.continuation)>0 or b.continuation_override)
  and not exists(select 1 from public.builder_chains c where c.id=b.id)) then
  raise exception 'Legacy Kubra route requires isolated operator-level database recovery' using errcode='22023';
 end if;
 select array_agg(b.id) into new_routes
 from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b
 where b.kind='route' and not exists(select 1 from public.builder_chains c where c.id=b.id);
 if data ? 'builder_chains' then
 data:=jsonb_set(data,'{builder_chains}',coalesce((select jsonb_agg(x||jsonb_build_object('continuation_ids',coalesce(x->'continuation_ids','null'::jsonb),'continuation_override',case when x ? 'continuation_override' then x->'continuation_override' else to_jsonb(coalesce(x->>'kind','')='route' and coalesce((x->>'confirmed')::boolean,false)) end)) from jsonb_array_elements(data->'builder_chains') x),'[]'::jsonb));
 end if;
  if data ? 'accounts' then data:=jsonb_set(data,'{accounts}',(select coalesce(jsonb_agg(case when a ? 'can_issue' then a else a||jsonb_build_object('can_issue',a->>'role' in ('admin','shaykh')) end),'[]') from jsonb_array_elements(data->'accounts') a));end if;
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 if jsonb_typeof(data)<>'object' or not data ? 'certificates' or not data ? 'workspace_records' then raise exception 'Complete database backup required'; end if;
 -- Never overwrite a finalized certificate or its snapshot, even from an administrator upload.
 if exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') b join public.certificates c on c.id=b.id where c.status='finalized' and to_jsonb(c)<>to_jsonb(b)) then raise exception 'Backup conflicts with immutable certificates'; end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') b join public.certificate_snapshots s on s.certificate_id=b.certificate_id where to_jsonb(s)<>to_jsonb(b)) then raise exception 'Backup conflicts with immutable snapshots'; end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.accounts,data->'accounts') b join public.accounts a on a.id=b.id where b.auth_user_id is distinct from a.auth_user_id) then raise exception 'Authentication identities cannot be reassigned'; end if;
 select array_agg(b.id) into mutable from jsonb_populate_recordset(null::public.certificates,data->'certificates') b left join public.certificates c on c.id=b.id where c.id is null or (overwrite and c.status='draft');
 insert into public.accounts select * from jsonb_populate_recordset(null::public.accounts,data->'accounts') on conflict(id) do nothing;
 if overwrite then update public.accounts a set display_name=b.display_name,role=b.role,active=b.active from jsonb_populate_recordset(null::public.accounts,data->'accounts') b where a.id=b.id and a.auth_user_id is distinct from auth.uid(); end if;
 insert into public.issuers select * from jsonb_populate_recordset(null::public.issuers,data->'issuers') on conflict(id) do update set display_name=case when overwrite then excluded.display_name else public.issuers.display_name end,print_profile=case when overwrite then excluded.print_profile else public.issuers.print_profile end;
 insert into public.issuer_accounts select * from jsonb_populate_recordset(null::public.issuer_accounts,data->'issuer_accounts') on conflict do nothing;
 insert into public.students(id,display_name,legacy_id,created_at) select id,display_name,legacy_id,created_at from jsonb_populate_recordset(null::public.students,data->'students') on conflict(id) do update set display_name=case when overwrite then excluded.display_name else public.students.display_name end;
 insert into public.qiraat select * from jsonb_populate_recordset(null::public.qiraat,data->'qiraat') on conflict(id) do nothing;
 insert into public.riwayat select * from jsonb_populate_recordset(null::public.riwayat,data->'riwayat') on conflict(code) do nothing;
 if data ? 'certificate_subjects' then
 if exists(select 1 from jsonb_populate_recordset(null::public.certificate_subjects,data->'certificate_subjects') b join public.certificate_subjects c on c.code=b.code where c.kind<>b.kind or c.name_key<>b.name_key) then raise exception 'Certificate subject code conflict';end if;
 insert into public.certificate_subjects select * from jsonb_populate_recordset(null::public.certificate_subjects,data->'certificate_subjects') on conflict(code) do nothing;
 else
 insert into public.certificate_subjects(code,kind,display_name,name_key) select code,'riwayah',display_name,code from public.riwayat on conflict(code) do nothing;
 end if;
 insert into public.sanads select * from jsonb_populate_recordset(null::public.sanads,data->'sanads') on conflict(id) do update set title=case when overwrite then excluded.title else public.sanads.title end,body=case when overwrite then excluded.body else public.sanads.body end;
 insert into public.certificates(id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,status,registration_number,verification_token,recipient_account_id,draft,legacy_id,created_at)
 select id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,'draft',registration_number,verification_token,recipient_account_id,draft,legacy_id,created_at from jsonb_populate_recordset(null::public.certificates,data->'certificates')
 on conflict(id) do update set student_id=excluded.student_id,sanad_id=excluded.sanad_id,riwayah_code=excluded.riwayah_code,completion_date=excluded.completion_date,registration_number=excluded.registration_number,verification_token=excluded.verification_token,recipient_account_id=excluded.recipient_account_id,draft=excluded.draft where overwrite and public.certificates.status='draft' and public.certificates.issuer_id=excluded.issuer_id;
 insert into public.certificate_snapshots select * from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') on conflict(certificate_id) do nothing;
 update public.certificates c set status='finalized' from jsonb_populate_recordset(null::public.certificates,data->'certificates') b where c.id=b.id and c.id=any(mutable) and b.status='finalized';
 insert into public.workspace_records select * from jsonb_populate_recordset(null::public.workspace_records,data->'workspace_records') on conflict(kind,id) do update set payload=case when overwrite then excluded.payload else public.workspace_records.payload end;
 insert into private.registration_counters select * from jsonb_populate_recordset(null::private.registration_counters,data->'registration_counters') on conflict(issuer_id,completion_year,riwayah_code) do update set last_number=greatest(private.registration_counters.last_number,excluded.last_number);
 insert into private.legacy_records select * from jsonb_populate_recordset(null::private.legacy_records,data->'legacy_records') on conflict(source_table,source_id) do nothing;
 insert into private.ijazah_verification_index select * from jsonb_populate_recordset(null::private.ijazah_verification_index,data->'verification_index') on conflict(registration_number) do update set student_name=excluded.student_name,issuer_name=excluded.issuer_name,qiraah_name=excluded.qiraah_name,riwayah_name=excluded.riwayah_name,completion_date=excluded.completion_date,published=excluded.published where private.ijazah_verification_index.certificate_id=any(mutable);
 if data ? 'student_accounts' then insert into public.student_accounts select * from jsonb_populate_recordset(null::public.student_accounts,data->'student_accounts') on conflict(student_id) do update set account_id=case when overwrite then excluded.account_id else public.student_accounts.account_id end; end if; if data ? 'builder_people' then data:=jsonb_set(data,'{builder_chains}',coalesce((select jsonb_agg('{"upper_route_name":"","branch_route_name":"","reading_scope":"unspecified"}'::jsonb||entry) from jsonb_array_elements(coalesce(data->'builder_chains','[]'::jsonb)) entry),'[]'::jsonb)); insert into public.builder_people select * from jsonb_populate_recordset(null::public.builder_people,data->'builder_people') on conflict(id) do nothing; insert into public.builder_books
 select b.* from jsonb_populate_recordset(null::public.builder_books,data->'builder_books') b
 where not exists(select 1 from public.builder_books e where e.id=b.id) on conflict(id) do nothing;
 insert into public.builder_chains
 select b.* from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b
 where b.kind='book' and not exists(select 1 from public.builder_chains c where c.id=b.id) on conflict(id) do nothing;
 -- Structured routes must have their nodes and source sections present before
 -- the existing confirmation validator runs. Never disable scholarly triggers.
 insert into public.builder_chains(id,owner_id,book_id,book_chain_id,route_code,kind,title,qari_id,rawi,
  continuation,confirmed,archived,revision,upper_route_name,branch_route_name,reading_scope,continuation_ids,continuation_override)
 select b.id,b.owner_id,b.book_id,b.book_chain_id,b.route_code,b.kind,b.title,b.qari_id,b.rawi,
  '',false,b.archived,b.revision,b.upper_route_name,b.branch_route_name,b.reading_scope,null,false
 from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b where b.id=any(new_routes);
 insert into public.builder_nodes select * from jsonb_populate_recordset(null::public.builder_nodes,data->'builder_nodes') on conflict do nothing;
 update public.builder_chains c set continuation=b.continuation,confirmed=b.confirmed,
  continuation_ids=b.continuation_ids,continuation_override=b.continuation_override
 from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') b
 where c.id=b.id and c.id=any(new_routes);
 end if; perform private.raise_recovery_sequence_floor('public.builder_route_number'::regclass,(select coalesce(max(route_code::bigint),1000) from public.builder_chains)); perform private.raise_recovery_sequence_floor('public.builder_book_artwork_number'::regclass,(select max(artwork_number::bigint) from public.builder_books)); if data ? 'issuer_certificate_counters' then insert into private.issuer_certificate_counters select * from jsonb_populate_recordset(null::private.issuer_certificate_counters,data->'issuer_certificate_counters') on conflict(issuer_id) do update set last_number=greatest(private.issuer_certificate_counters.last_number,excluded.last_number); end if; if data ? 'certificate_number_allocations' then insert into private.certificate_number_allocations select * from jsonb_populate_recordset(null::private.certificate_number_allocations,data->'certificate_number_allocations') on conflict do nothing; end if; insert into private.issuer_certificate_counters select issuer_id,max(serial) from private.certificate_number_allocations group by issuer_id on conflict(issuer_id) do update set last_number=greatest(private.issuer_certificate_counters.last_number,excluded.last_number); if data ? 'annual_issuer_counters' then insert into private.annual_issuer_counters select * from jsonb_populate_recordset(null::private.annual_issuer_counters,data->'annual_issuer_counters') on conflict(issuer_id,year) do update set last_number=greatest(private.annual_issuer_counters.last_number,excluded.last_number); end if; if data ? 'annual_certificate_allocations' then insert into private.annual_certificate_allocations select * from jsonb_populate_recordset(null::private.annual_certificate_allocations,data->'annual_certificate_allocations') on conflict do nothing; end if; insert into private.annual_certificate_allocations select c.id,c.issuer_id,extract(year from c.completion_date)::int,substring(split_part(c.registration_number,'-',2) from 1 for length(split_part(c.registration_number,'-',2))-2)::bigint from public.certificates c where c.registration_number ~ '^[0-9]{4}-[0-9]{4,21}$' on conflict do nothing; insert into private.annual_issuer_counters select issuer_id,year,max(serial) from private.annual_certificate_allocations group by issuer_id,year on conflict(issuer_id,year) do update set last_number=greatest(private.annual_issuer_counters.last_number,excluded.last_number); if data ? 'matn_catalog' then insert into public.matn_catalog(id,title,category,author,description,artwork_number,heading,template_ids,status,created_by,updated_by,created_at,updated_at) select id,title,category,author,description,artwork_number,heading,template_ids,status,created_by,updated_by,created_at,updated_at from jsonb_populate_recordset(null::public.matn_catalog,data->'matn_catalog') on conflict(id) do nothing;end if; if data ? 'matn_requests' then insert into public.matn_requests(id,account_id,title,category,author,reference,notes,status,catalog_id,decision_by,decision_at,explanation,seen_at,created_at) select id,account_id,title,category,author,reference,notes,status,catalog_id,decision_by,decision_at,explanation,seen_at,created_at from jsonb_populate_recordset(null::public.matn_requests,data->'matn_requests') on conflict(id) do nothing;end if; if data ? 'content_audit' then insert into public.content_audit select * from jsonb_populate_recordset(null::public.content_audit,data->'content_audit') on conflict(id) do nothing;end if;insert into public.builder_person_merges
 select * from jsonb_populate_recordset(null::public.builder_person_merges,data->'builder_person_merges')
 on conflict(id) do nothing;
 return jsonb_build_object('success',true,'restoredCertificates',coalesce(array_length(mutable,1),0));
end; $expected_restore$
 or (select prosrc from pg_proc where oid='private.allocate_certificate_display_number()'::regprocedure) is distinct from $expected_display$
declare existing_number text; assigned bigint; editor jsonb;
begin
 -- A restore runs as postgres. Preserve historical JSON exactly and only raise the sequence floor.
 if current_user='postgres' then
   existing_number:=coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number');
   if existing_number ~ '^[1-9][0-9]*$' then
     if existing_number::numeric>=9007199254740991 then raise exception 'Certificate display number outside supported range';end if;
     perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
     perform private.raise_recovery_sequence_floor('public.certificate_display_number_seq'::regclass,existing_number::bigint);
   end if;
   return new;
 end if;
 if tg_op='UPDATE' then
   if coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number') is distinct from coalesce(old.draft->'editor'->>'shahadaNumber',old.draft->'source'->>'shahadaNumber',old.draft->'source'->>'Certificate Number') then
     raise exception 'Existing certificate display numbers cannot be changed' using errcode='22023';
   end if;
   return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
 assigned:=pg_catalog.nextval('public.certificate_display_number_seq'::regclass);
 editor:=case when jsonb_typeof(new.draft->'editor')='object' then new.draft->'editor' else '{}'::jsonb end;
 new.draft:=coalesce(new.draft,'{}'::jsonb)||jsonb_build_object('editor',editor||jsonb_build_object('shahadaNumber',assigned));
 return new;
end $expected_display$
 then raise exception 'Unexpected recovery function version; stop and review';end if;
end $guard$;

CREATE OR REPLACE FUNCTION private.restore_application_backup(data jsonb, overwrite boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare mutable uuid[]; n integer;
begin
 if data ? 'builder_chains' then
 data:=jsonb_set(data,'{builder_chains}',coalesce((select jsonb_agg(x||jsonb_build_object('continuation_ids',coalesce(x->'continuation_ids','null'::jsonb),'continuation_override',case when x ? 'continuation_override' then x->'continuation_override' else to_jsonb(coalesce(x->>'kind','')='route' and coalesce((x->>'confirmed')::boolean,false)) end)) from jsonb_array_elements(data->'builder_chains') x),'[]'::jsonb));
 end if;
  if data ? 'accounts' then data:=jsonb_set(data,'{accounts}',(select coalesce(jsonb_agg(case when a ? 'can_issue' then a else a||jsonb_build_object('can_issue',a->>'role' in ('admin','shaykh')) end),'[]') from jsonb_array_elements(data->'accounts') a));end if;
 if not private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 if jsonb_typeof(data)<>'object' or not data ? 'certificates' or not data ? 'workspace_records' then raise exception 'Complete database backup required'; end if;
 -- Never overwrite a finalized certificate or its snapshot, even from an administrator upload.
 if exists(select 1 from jsonb_populate_recordset(null::public.certificates,data->'certificates') b join public.certificates c on c.id=b.id where c.status='finalized' and to_jsonb(c)<>to_jsonb(b)) then raise exception 'Backup conflicts with immutable certificates'; end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') b join public.certificate_snapshots s on s.certificate_id=b.certificate_id where to_jsonb(s)<>to_jsonb(b)) then raise exception 'Backup conflicts with immutable snapshots'; end if;
 if exists(select 1 from jsonb_populate_recordset(null::public.accounts,data->'accounts') b join public.accounts a on a.id=b.id where b.auth_user_id is distinct from a.auth_user_id) then raise exception 'Authentication identities cannot be reassigned'; end if;
 select array_agg(b.id) into mutable from jsonb_populate_recordset(null::public.certificates,data->'certificates') b left join public.certificates c on c.id=b.id where c.id is null or (overwrite and c.status='draft');
 insert into public.accounts select * from jsonb_populate_recordset(null::public.accounts,data->'accounts') on conflict(id) do nothing;
 if overwrite then update public.accounts a set display_name=b.display_name,role=b.role,active=b.active from jsonb_populate_recordset(null::public.accounts,data->'accounts') b where a.id=b.id and a.auth_user_id is distinct from auth.uid(); end if;
 insert into public.issuers select * from jsonb_populate_recordset(null::public.issuers,data->'issuers') on conflict(id) do update set display_name=case when overwrite then excluded.display_name else public.issuers.display_name end,print_profile=case when overwrite then excluded.print_profile else public.issuers.print_profile end;
 insert into public.issuer_accounts select * from jsonb_populate_recordset(null::public.issuer_accounts,data->'issuer_accounts') on conflict do nothing;
 insert into public.students(id,display_name,legacy_id,created_at) select id,display_name,legacy_id,created_at from jsonb_populate_recordset(null::public.students,data->'students') on conflict(id) do update set display_name=case when overwrite then excluded.display_name else public.students.display_name end;
 insert into public.qiraat select * from jsonb_populate_recordset(null::public.qiraat,data->'qiraat') on conflict(id) do nothing;
 insert into public.riwayat select * from jsonb_populate_recordset(null::public.riwayat,data->'riwayat') on conflict(code) do nothing;
 if data ? 'certificate_subjects' then
 if exists(select 1 from jsonb_populate_recordset(null::public.certificate_subjects,data->'certificate_subjects') b join public.certificate_subjects c on c.code=b.code where c.kind<>b.kind or c.name_key<>b.name_key) then raise exception 'Certificate subject code conflict';end if;
 insert into public.certificate_subjects select * from jsonb_populate_recordset(null::public.certificate_subjects,data->'certificate_subjects') on conflict(code) do nothing;
 else
 insert into public.certificate_subjects(code,kind,display_name,name_key) select code,'riwayah',display_name,code from public.riwayat on conflict(code) do nothing;
 end if;
 insert into public.sanads select * from jsonb_populate_recordset(null::public.sanads,data->'sanads') on conflict(id) do update set title=case when overwrite then excluded.title else public.sanads.title end,body=case when overwrite then excluded.body else public.sanads.body end;
 insert into public.certificates(id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,status,registration_number,verification_token,recipient_account_id,draft,legacy_id,created_at)
 select id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,'draft',registration_number,verification_token,recipient_account_id,draft,legacy_id,created_at from jsonb_populate_recordset(null::public.certificates,data->'certificates')
 on conflict(id) do update set student_id=excluded.student_id,sanad_id=excluded.sanad_id,riwayah_code=excluded.riwayah_code,completion_date=excluded.completion_date,registration_number=excluded.registration_number,verification_token=excluded.verification_token,recipient_account_id=excluded.recipient_account_id,draft=excluded.draft where overwrite and public.certificates.status='draft' and public.certificates.issuer_id=excluded.issuer_id;
 insert into public.certificate_snapshots select * from jsonb_populate_recordset(null::public.certificate_snapshots,data->'certificate_snapshots') on conflict(certificate_id) do nothing;
 update public.certificates c set status='finalized' from jsonb_populate_recordset(null::public.certificates,data->'certificates') b where c.id=b.id and c.id=any(mutable) and b.status='finalized';
 insert into public.workspace_records select * from jsonb_populate_recordset(null::public.workspace_records,data->'workspace_records') on conflict(kind,id) do update set payload=case when overwrite then excluded.payload else public.workspace_records.payload end;
 insert into private.registration_counters select * from jsonb_populate_recordset(null::private.registration_counters,data->'registration_counters') on conflict(issuer_id,completion_year,riwayah_code) do update set last_number=greatest(private.registration_counters.last_number,excluded.last_number);
 insert into private.legacy_records select * from jsonb_populate_recordset(null::private.legacy_records,data->'legacy_records') on conflict(source_table,source_id) do nothing;
 insert into private.ijazah_verification_index select * from jsonb_populate_recordset(null::private.ijazah_verification_index,data->'verification_index') on conflict(registration_number) do update set student_name=excluded.student_name,issuer_name=excluded.issuer_name,qiraah_name=excluded.qiraah_name,riwayah_name=excluded.riwayah_name,completion_date=excluded.completion_date,published=excluded.published where private.ijazah_verification_index.certificate_id=any(mutable);
 if data ? 'student_accounts' then insert into public.student_accounts select * from jsonb_populate_recordset(null::public.student_accounts,data->'student_accounts') on conflict(student_id) do update set account_id=case when overwrite then excluded.account_id else public.student_accounts.account_id end; end if; if data ? 'builder_people' then data:=jsonb_set(data,'{builder_chains}',coalesce((select jsonb_agg('{"upper_route_name":"","branch_route_name":"","reading_scope":"unspecified"}'::jsonb||entry) from jsonb_array_elements(coalesce(data->'builder_chains','[]'::jsonb)) entry),'[]'::jsonb)); insert into public.builder_people select * from jsonb_populate_recordset(null::public.builder_people,data->'builder_people') on conflict(id) do nothing; insert into public.builder_books select * from jsonb_populate_recordset(null::public.builder_books,data->'builder_books') on conflict(id) do nothing; insert into public.builder_chains select * from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') where kind='book' on conflict(id) do nothing; insert into public.builder_chains select * from jsonb_populate_recordset(null::public.builder_chains,data->'builder_chains') where kind='route' on conflict(id) do nothing; insert into public.builder_nodes select * from jsonb_populate_recordset(null::public.builder_nodes,data->'builder_nodes') on conflict do nothing; end if; perform setval('public.builder_route_number',greatest((select coalesce(max(route_code::integer),1000) from public.builder_chains), (select last_value from public.builder_route_number)),true); if data ? 'issuer_certificate_counters' then insert into private.issuer_certificate_counters select * from jsonb_populate_recordset(null::private.issuer_certificate_counters,data->'issuer_certificate_counters') on conflict(issuer_id) do update set last_number=greatest(private.issuer_certificate_counters.last_number,excluded.last_number); end if; if data ? 'certificate_number_allocations' then insert into private.certificate_number_allocations select * from jsonb_populate_recordset(null::private.certificate_number_allocations,data->'certificate_number_allocations') on conflict do nothing; end if; insert into private.issuer_certificate_counters select issuer_id,max(serial) from private.certificate_number_allocations group by issuer_id on conflict(issuer_id) do update set last_number=greatest(private.issuer_certificate_counters.last_number,excluded.last_number); if data ? 'annual_issuer_counters' then insert into private.annual_issuer_counters select * from jsonb_populate_recordset(null::private.annual_issuer_counters,data->'annual_issuer_counters') on conflict(issuer_id,year) do update set last_number=greatest(private.annual_issuer_counters.last_number,excluded.last_number); end if; if data ? 'annual_certificate_allocations' then insert into private.annual_certificate_allocations select * from jsonb_populate_recordset(null::private.annual_certificate_allocations,data->'annual_certificate_allocations') on conflict do nothing; end if; insert into private.annual_certificate_allocations select c.id,c.issuer_id,extract(year from c.completion_date)::int,substring(split_part(c.registration_number,'-',2) from 1 for length(split_part(c.registration_number,'-',2))-2)::bigint from public.certificates c where c.registration_number ~ '^[0-9]{4}-[0-9]{4,21}$' on conflict do nothing; insert into private.annual_issuer_counters select issuer_id,year,max(serial) from private.annual_certificate_allocations group by issuer_id,year on conflict(issuer_id,year) do update set last_number=greatest(private.annual_issuer_counters.last_number,excluded.last_number); if data ? 'matn_catalog' then insert into public.matn_catalog(id,title,category,author,description,artwork_number,heading,template_ids,status,created_by,updated_by,created_at,updated_at) select id,title,category,author,description,artwork_number,heading,template_ids,status,created_by,updated_by,created_at,updated_at from jsonb_populate_recordset(null::public.matn_catalog,data->'matn_catalog') on conflict(id) do nothing;end if; if data ? 'matn_requests' then insert into public.matn_requests(id,account_id,title,category,author,reference,notes,status,catalog_id,decision_by,decision_at,explanation,seen_at,created_at) select id,account_id,title,category,author,reference,notes,status,catalog_id,decision_by,decision_at,explanation,seen_at,created_at from jsonb_populate_recordset(null::public.matn_requests,data->'matn_requests') on conflict(id) do nothing;end if; if data ? 'content_audit' then insert into public.content_audit select * from jsonb_populate_recordset(null::public.content_audit,data->'content_audit') on conflict(id) do nothing;end if;return jsonb_build_object('success',true,'restoredCertificates',coalesce(array_length(mutable,1),0));
end; $function$;
CREATE OR REPLACE FUNCTION private.allocate_certificate_display_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare existing_number text; assigned bigint; editor jsonb;
begin
 -- A restore runs as postgres. Preserve historical JSON exactly and only raise the sequence floor.
 if current_user='postgres' then
   existing_number:=coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number');
   if existing_number ~ '^[1-9][0-9]*$' then
     if existing_number::numeric>=9007199254740991 then raise exception 'Certificate display number outside supported range';end if;
     perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
     select last_value into assigned from public.certificate_display_number_seq;
     if existing_number::bigint>=assigned then perform pg_catalog.setval('public.certificate_display_number_seq'::regclass,existing_number::bigint,true);end if;
   end if;
   return new;
 end if;
 if tg_op='UPDATE' then
   if coalesce(new.draft->'editor'->>'shahadaNumber',new.draft->'source'->>'shahadaNumber',new.draft->'source'->>'Certificate Number') is distinct from coalesce(old.draft->'editor'->>'shahadaNumber',old.draft->'source'->>'shahadaNumber',old.draft->'source'->>'Certificate Number') then
     raise exception 'Existing certificate display numbers cannot be changed' using errcode='22023';
   end if;
   return new;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('certificate-display-number-v1',0));
 assigned:=pg_catalog.nextval('public.certificate_display_number_seq'::regclass);
 editor:=case when jsonb_typeof(new.draft->'editor')='object' then new.draft->'editor' else '{}'::jsonb end;
 new.draft:=coalesce(new.draft,'{}'::jsonb)||jsonb_build_object('editor',editor||jsonb_build_object('shahadaNumber',assigned));
 return new;
end $function$;
drop function private.assert_recovery_manifest(jsonb);
drop function private.raise_recovery_sequence_floor(regclass,bigint);
commit;
