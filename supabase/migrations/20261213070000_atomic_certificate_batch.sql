-- Additive; no production data changes. Never apply to a hosted database without approval.
begin;
create function private.certificate_batch_revision(ids uuid[]) returns text
language plpgsql security definer set search_path='' as $$
begin
 if not private.issuance_allowed() then raise exception 'Issuing capability required' using errcode='42501';end if;
 if ids is null or cardinality(ids)<1 or cardinality(ids)>60 or
 (select count(distinct x) from unnest(ids) x)<>cardinality(ids) then raise exception 'Invalid batch selection';end if;
 if (select count(*) from public.certificates c where c.id=any(ids) and c.status='draft'
 and c.sanad_id is not null and nullif(c.registration_number,'') is not null
 and private.can_manage_issuer(c.issuer_id))<>cardinality(ids) then
 raise exception 'Batch includes an unavailable, finalized or unnumbered certificate' using errcode='42501';end if;
 return encode(sha256(convert_to(concat_ws('|',array_to_string(array(select x from unnest(ids) x order by x),','),(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.annual_certificate_allocations t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.annual_issuer_counters t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.certificate_number_allocations t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.issuer_certificate_counters t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.legacy_records t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from private.registration_counters t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.accounts t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.builder_books t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.builder_chains t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.builder_nodes t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.builder_people t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.builder_person_merges t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.certificate_snapshots t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.certificate_subjects t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.certificates t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.issuer_accounts t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.issuers t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.matn_catalog t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.matn_requests t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.qiraat t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.riwayat t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.sanads t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.student_accounts t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.students t) a),
(select encode(sha256(convert_to(coalesce(string_agg(h,',' order by h),''),'UTF8')),'hex') from (select encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') h from public.workspace_records t) a)), 'UTF8')),'hex');
end $$;
create function public.certificate_batch_revision(ids uuid[]) returns text
language sql set search_path='' as $$ select private.certificate_batch_revision(ids) $$;
create function private.finalize_certificate_batch(items jsonb,expected_revision text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare ids uuid[]; issuer uuid; item jsonb; result text; actual text; changed jsonb:='[]'::jsonb;
begin
 if not private.issuance_allowed() then raise exception 'Issuing capability required' using errcode='42501';end if;
 if items is null or jsonb_typeof(items)<>'array' then raise exception 'Invalid batch';end if;
 if jsonb_array_length(items)<1 or jsonb_array_length(items)>60 then raise exception 'Invalid batch size';end if;
 select array_agg((v->>'certificateId')::uuid) into ids from jsonb_array_elements(items) v;
 -- Match the existing per-issuer allocation lock order before locking tables.
 perform set_config('lock_timeout','5s',true);
 perform private.certificate_batch_revision(ids);
 for issuer in select distinct c.issuer_id from public.certificates c where c.id=any(ids) order by c.issuer_id loop
  perform pg_advisory_xact_lock(hashtextextended('khatam-numbers:'||issuer::text,0));
 end loop;
 -- Fail closed on all shared source/identity/number changes since preflight. Locks
 -- are acquired before the revision comparison and retained through the atomic
 -- commit. Concurrent single issuance can cause a deadlock/lock timeout; retry
 -- only after a new preflight, never after partially publishing.
 lock table private.annual_certificate_allocations,
 private.annual_issuer_counters,
 private.certificate_number_allocations,
 private.issuer_certificate_counters,
 private.legacy_records,
 private.registration_counters,
 public.accounts,
 public.builder_books,
 public.builder_chains,
 public.builder_nodes,
 public.builder_people,
 public.builder_person_merges,
 public.certificate_snapshots,
 public.certificate_subjects,
 public.certificates,
 public.issuer_accounts,
 public.issuers,
 public.matn_catalog,
 public.matn_requests,
 public.qiraat,
 public.riwayat,
 public.sanads,
 public.student_accounts,
 public.students,
 public.workspace_records in share row exclusive mode;
 actual:=private.certificate_batch_revision(ids);
 if expected_revision is null or actual is distinct from expected_revision then raise exception 'Batch sources changed; repeat preflight' using errcode='40001';end if;
 for item in select v from jsonb_array_elements(items) v order by v->>'certificateId' loop
  if jsonb_typeof(item->'snapshot') is distinct from 'object' or
   nullif(item->'snapshot'->>'chain','') is null or
   nullif(item->'snapshot'->>'formatting','') is null or
   ((item->'snapshot'->>'formatting')::jsonb->>'sanadEmphasisVersion') is distinct from '1' then
   raise exception 'Invalid batch snapshot';
  end if;
  if not exists(select 1 from public.certificates c where c.id=(item->>'certificateId')::uuid and c.status='draft'
   and c.registration_number=item->>'registrationNumber') then raise exception 'Certificate number changed';end if;
  result:=private.finalize_certificate((item->>'certificateId')::uuid,item->'snapshot');
  if result is distinct from item->>'registrationNumber' then raise exception 'Certificate number changed';end if;
  changed:=changed||jsonb_build_array(item->>'certificateId');
 end loop;
 return changed;
end $$;
-- Only the trusted backend can submit computed snapshots. Rebind the verified
-- original actor (not a selected workspace account) for existing issuer checks.
create function public.finalize_certificate_batch(items jsonb,expected_revision text,actor uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if actor is null then raise exception 'Actor required' using errcode='42501';end if;
 perform set_config('request.jwt.claim.sub',actor::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',actor::text,'role','authenticated')::text,true);
 return private.finalize_certificate_batch(items,expected_revision);
end $$;
revoke all on function private.certificate_batch_revision(uuid[]),public.certificate_batch_revision(uuid[]),private.finalize_certificate_batch(jsonb,text),public.finalize_certificate_batch(jsonb,text,uuid) from public,anon,authenticated,service_role;
grant execute on function private.certificate_batch_revision(uuid[]),public.certificate_batch_revision(uuid[]) to authenticated;
grant execute on function public.finalize_certificate_batch(jsonb,text,uuid) to service_role;
-- Retire direct snapshot submission through the old individual RPC too.
revoke execute on function public.finalize_certificate(uuid,jsonb),private.finalize_certificate(uuid,jsonb) from public,anon,authenticated,service_role;
commit;
