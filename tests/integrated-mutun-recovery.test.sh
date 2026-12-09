#!/usr/bin/env bash
# Fixture-only: separate ephemeral service, never a hosted connection.
set -euo pipefail
umask 077
: "$ASANEED_DR_PG_CONTAINER" "$ASANEED_DR_PG_MAJOR"
[[ "$ASANEED_DR_PG_CONTAINER" =~ ^[a-f0-9]{12,64}$ ]]
[[ "$ASANEED_DR_PG_MAJOR" =~ ^(17|18)$ ]]
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
sql() {
 local db=$1; shift
 docker exec -i -e PGTZ=UTC "$ASANEED_DR_PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"
}
version=$(sql postgres -Atc 'show server_version_num')
[[ "$((version/10000))" = "$ASANEED_DR_PG_MAJOR" ]]
new_db() {
 local db=$1
 [[ "$db" =~ ^asaneed_dr_(source|target|recovered|legacy)$ ]]
 docker exec "$ASANEED_DR_PG_CONTAINER" createdb -U postgres "$db"
 sql postgres -c "alter database $db set asaneed.qa_disposable='recovery'"
}
# Extract the actual preexisting authorization and issuance bodies used by the
# concurrency suite; the DR fixture already contains the full 35 app tables.
python3 - <<'PY' > "$work/issuance.sql"
import pathlib,re
root=pathlib.Path('supabase/migrations')
functions={
 '20261027195210_independent_foundation.sql':['private.is_staff','private.can_manage_issuer'],
 '20261104125019_unified_matn_catalog.sql':['private.issuance_allowed'],
 '20261103193314_matn_certificate_subjects.sql':['private.register_matn_subject','public.register_matn_subject'],
 '20261101163930_khatam_order_draft_numbers.sql':['private.reserve_certificate_number'],
 '20261110082014_serialize_certificate_finalization.sql':['private.finalize_certificate'],
}
for file,names in functions.items():
    body=(root/file).read_text()
    for name in names:
        matches=re.findall(r'create(?: or replace)? function '+re.escape(name)+r'\([\s\S]*?\$\$;',body,re.I)
        assert len(matches)==1,(file,name,len(matches))
        print(matches[0])
PY
cat >> "$work/issuance.sql" <<'SQL'
create function public.reserve_certificate_number(certificate_id uuid) returns text language sql set search_path='' as $$select private.reserve_certificate_number(certificate_id);$$;
create function public.finalize_certificate(certificate_id uuid,snapshot jsonb) returns text language sql set search_path='' as $$select private.finalize_certificate(certificate_id,snapshot);$$;
create function public.restore_application_backup(data jsonb,overwrite boolean default false) returns jsonb language sql set search_path='' as $$select private.restore_application_backup(data,overwrite);$$;
revoke all on function public.finalize_certificate(uuid,jsonb),private.finalize_certificate(uuid,jsonb),public.restore_application_backup(jsonb,boolean),private.restore_application_backup(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.finalize_certificate(uuid,jsonb),private.finalize_certificate(uuid,jsonb),public.restore_application_backup(jsonb,boolean),private.restore_application_backup(jsonb,boolean) to authenticated;
SQL
# Wrapper for the old restore must be created after PR #190.
for db in asaneed_dr_source asaneed_dr_target asaneed_dr_legacy; do
 new_db "$db"
 sql "$db" < tests/fixtures/disaster-recovery-schema.sql
 sql "$db" < supabase/migrations/20261203000000_disaster_recovery_integrity.sql
 sql "$db" < "$work/issuance.sql"
done
sql asaneed_dr_source < tests/fixtures/disaster-recovery-seed.sql
sql asaneed_dr_source -At <<'SQL' > "$work/legacy.json"
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select public.full_application_backup();
SQL
for db in asaneed_dr_source asaneed_dr_target asaneed_dr_legacy; do
 sql "$db" < supabase/migrations/20261204050100_mutun_holding_associations.sql
 sql "$db" < supabase/migrations/20261204140000_received_matn_templates.sql
 sql "$db" < supabase/migrations/20261207000000_integrated_mutun_recovery.sql
done
# Verify guarded pre-use rollback and reapplication on the empty target.
sql asaneed_dr_target < database/rollback-integrated-mutun-recovery.sql
sql asaneed_dr_target < supabase/migrations/20261207000000_integrated_mutun_recovery.sql
# The historical 27-array archive remains recoverable and is never rewritten.
sql asaneed_dr_legacy -v "payload=$(cat "$work/legacy.json")" <<'SQL'
create temp table incoming(data jsonb);
insert into incoming values(:'payload'::jsonb);
insert into auth.users(id,email) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'fixture'||n||'@example.invalid' from generate_series(1,4) n;
insert into public.accounts select a.* from incoming p cross join lateral jsonb_populate_recordset(null::public.accounts,p.data->'accounts') a where a.role='admin';
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select public.restore_application_backup((select data from incoming),false);
do $$ begin
 if (select count(*) from public.certificates where status='finalized')<>1 or exists(select 1 from private.matn_template_link_changes)
 then raise exception 'Legacy archive recovery failed';end if;
end $$;
SQL
sql asaneed_dr_source < tests/fixtures/integrated-mutun-recovery-source.sql
if sql asaneed_dr_source < database/rollback-integrated-mutun-recovery.sql > "$work/rollback-rejection" 2>&1; then echo "Used recovery rollback accepted" >&2; exit 1; fi
grep -q "Rollback would remove active recovery evidence" "$work/rollback-rejection"
sql asaneed_dr_source -At <<'SQL' > "$work/payload.json"
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select public.full_application_backup();
SQL
# Preserve a full archive of synthetic history, including older partial
# manifests; none of the real 59 production archives is accessed.
sql asaneed_dr_source -v "payload=$(cat "$work/payload.json")" <<'SQL'
insert into private.application_backups(purpose,snapshot) values('Synthetic current archive',:'payload'::jsonb);
insert into private.application_backups(purpose,snapshot)
select 'Synthetic old archive',jsonb_build_object('fixture',n) from generate_series(1,58) n;
SQL
sql asaneed_dr_target -v "payload=$(cat "$work/payload.json")" <<'SQL'
create temp table incoming(data jsonb);
insert into incoming values(:'payload'::jsonb);
grant select on incoming to authenticated;
insert into auth.users(id,email) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'fixture'||n||'@example.invalid' from generate_series(1,5) n;
insert into public.accounts select a.* from incoming p cross join lateral jsonb_populate_recordset(null::public.accounts,p.data->'accounts') a where a.role='admin';
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),false);
  raise exception 'Unverified external archive accepted';
 exception when insufficient_privilege then null;end;
 begin
  insert into private.recovery_execution values(pg_backend_pid(),txid_current());
  raise exception 'Recovery context writable';
 exception when insufficient_privilege then null;end;
 perform set_config('asaneed.recovery_active','true',true);
 if private.recovery_active() then raise exception 'Caller forged recovery context';end if;
end $$;
reset role;
insert into private.application_backups(purpose,snapshot) select 'Trusted fixture archive',data from incoming;
set role authenticated;
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),false);
  raise exception 'Browser restored missing identity grants';
 exception when insufficient_privilege then
  if sqlerrm not like 'Identity recovery or overwrite%' then raise;end if;
 end;
end $$;
reset role;
begin;
select public.restore_application_backup((select data from incoming),false);
do $$ begin
 if (select count(*) from public.certificates where status='finalized')<>2
 or not exists(select 1 from private.matn_source_recovery_history)
 or not exists(select 1 from private.matn_template_link_changes)
 or exists(select 1 from private.matn_approval_reviews) or private.recovery_active()
 then raise exception 'Integrated logical restore incomplete';end if;
end $$;
rollback;
do $$ begin
 if exists(select 1 from public.certificates) or exists(select 1 from private.matn_source_recovery_history)
 or exists(select 1 from private.matn_template_link_changes) or private.recovery_active()
 then raise exception 'Failed restore leaked state';end if;
end $$;
-- Operator restores the authorization graph; retained browser merge is now
-- permitted only when every incoming authorization relationship still exists.
select public.restore_application_backup((select data from incoming),false);
set role authenticated;
select public.restore_application_backup((select data from incoming),false);
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),true);
  raise exception 'Browser overwrite accepted';
 exception when insufficient_privilege then
  if sqlerrm not like 'Identity recovery or overwrite%' then raise;end if;
 end;
end $$;
reset role;
begin;
delete from public.issuer_accounts where account_id='00000000-0000-4000-8000-000000000102';
set local role authenticated;
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),false);
  raise exception 'Revoked issuer grant resurrected';
 exception when insufficient_privilege then
  if sqlerrm not like 'Identity recovery or overwrite%' then raise;end if;
 end;
end $$;
rollback;
begin;
update private.annual_certificate_allocations set serial=serial+10000 where certificate_id=(select id from public.certificates order by id limit 1);
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),false);
  raise exception 'Conflicting allocation accepted' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm not like 'Backup conflicts with historical number allocations%' then raise;end if;
 end;
end $$;
rollback;
begin;
update public.builder_nodes set person_id='00000000-0000-4000-8000-000000000502' where chain_id='00000000-0000-4000-8000-000000000521' and branch=0;
do $$ begin
 begin
  perform public.restore_application_backup((select data from incoming),false);
  raise exception 'Conflicting confirmed node accepted' using errcode='XX000';
 exception when raise_exception then
  if sqlerrm not like 'Backup conflicts with a confirmed scholarly route%' then raise;end if;
 end;
end $$;
rollback;
do $$ declare p jsonb:=(select data from incoming); k text; expected jsonb; actual jsonb; begin
 actual:=public.full_application_backup();
 for k in select jsonb_object_keys(p) loop
  if k='_recovery' then continue;end if;
  select coalesce(jsonb_agg(value order by value::text),'[]') into expected from jsonb_array_elements(p->k);
  if expected is distinct from (select coalesce(jsonb_agg(value order by value::text),'[]') from jsonb_array_elements(actual->k)) then raise exception 'Integrated restored table differs: %',k;end if;
 end loop;
 if actual->'_recovery' is distinct from p->'_recovery' then raise exception 'Sequence floors differ';end if;
 if not exists(select 1 from public.workspace_records where kind='mutoonHoldings' and payload ? 'receivedMatnImport')
 or exists(select 1 from private.matn_approval_reviews) then raise exception 'Provenance or receipt recovery failed';end if;
end $$;
-- An authenticated admin must not be able to bypass a reviewed approval.
set role authenticated;
do $$ declare p jsonb:=(select data from incoming); begin
 begin
  perform public.restore_application_backup(p-'matn_template_link_changes',false);
  raise exception 'Missing journal accepted';
 exception when sqlstate '22023' then null;end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{matn_template_link_changes,0,after_links}','{}'),false);
  raise exception 'Altered archive accepted';
 exception when insufficient_privilege then null;end;
 begin
  perform private.invalidate_recovered_matn_reviews();
  raise exception 'Operator invalidation accessible';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
SQL
# Encrypted full dump recovery is a different path. Restore the complete data,
# then explicitly invalidate transient receipts before allowing approval.
mkdir -m 700 "$work/gpg" "$work/offsite" "$work/retrieved"
docker exec "$ASANEED_DR_PG_CONTAINER" pg_dump -U postgres -Fc --no-owner asaneed_dr_source > "$work/source.dump"
head -c 48 /dev/urandom | base64 > "$work/key"
gpg_base=(gpg --homedir "$work/gpg" --batch --quiet --yes --no-symkey-cache --pinentry-mode loopback)
"${gpg_base[@]}" --passphrase-file "$work/key" --cipher-algo AES256 --s2k-digest-algo SHA512 --output "$work/offsite/backup.gpg" --symmetric "$work/source.dump"
cp "$work/offsite/backup.gpg" "$work/retrieved/backup.gpg"
test "$(sha256sum "$work/offsite/backup.gpg" | cut -d' ' -f1)" = "$(sha256sum "$work/retrieved/backup.gpg" | cut -d' ' -f1)"
"${gpg_base[@]}" --passphrase-file "$work/key" --output "$work/retrieved/recovered.dump" --decrypt "$work/retrieved/backup.gpg"
new_db asaneed_dr_recovered
docker exec -i "$ASANEED_DR_PG_CONTAINER" pg_restore -U postgres --exit-on-error --single-transaction --no-owner -d asaneed_dr_recovered < "$work/retrieved/recovered.dump"
sql asaneed_dr_recovered -v "payload=$(cat "$work/payload.json")" <<'SQL'
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
create temp table incoming(data jsonb);
insert into incoming values(:'payload'::jsonb);
do $$ declare p jsonb:=(select data from incoming); k text; actual jsonb:=public.full_application_backup(); begin
 for k in select jsonb_object_keys(p) loop
  if k='_recovery' then continue;end if;
  if (select coalesce(jsonb_agg(value order by value::text),'[]') from jsonb_array_elements(p->k))
   is distinct from (select coalesce(jsonb_agg(value order by value::text),'[]') from jsonb_array_elements(actual->k))
  then raise exception 'Encrypted restored table differs: %',k;end if;
 end loop;
 if actual->'_recovery' is distinct from p->'_recovery' or (select count(*) from private.application_backups)<>59
 or not exists(select 1 from private.matn_approval_reviews) then raise exception 'Full recovery evidence missing';end if;
end $$;
create temp table old_review as select * from private.matn_approval_reviews;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
-- The copied receipt must already be unusable in the recovered database,
-- even before the required operator purge.
do $$ declare old_ticket private.matn_approval_reviews; settings jsonb; typography jsonb:='{"font":"Amiri","size":12,"color":"primary"}'; begin
 select * into strict old_ticket from old_review;
 settings:=jsonb_build_object('borderColor','#112233','accentColor','#223344','typography',jsonb_build_object('reading',typography,'sanad',typography,'conclusion',typography,'shaykh',typography),'phrases','[]'::jsonb);
 begin
  perform public.finalize_certificate(old_ticket.certificate_id,jsonb_build_object('formatting',jsonb_build_object('settings',settings,'approvalReceipt',old_ticket.receipt)::text));
  raise exception 'Copied receipt accepted before purge' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Refresh the reviewed%' then raise;end if;end;
end $$;
select private.invalidate_recovered_matn_reviews();
do $$ begin if exists(select 1 from private.matn_approval_reviews) or private.recovery_active() then raise exception 'Recovered receipts remain active';end if;end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$ declare old_ticket private.matn_approval_reviews; st jsonb; reviewed jsonb; ticket uuid; settings jsonb; typography jsonb:='{"font":"Amiri","size":12,"color":"primary"}'; begin
 select * into strict old_ticket from old_review;
 settings:=jsonb_build_object('borderColor','#112233','accentColor','#223344','typography',jsonb_build_object('reading',typography,'sanad',typography,'conclusion',typography,'shaykh',typography),'phrases','[]'::jsonb);
 begin
  perform public.finalize_certificate(old_ticket.certificate_id,jsonb_build_object('formatting',jsonb_build_object('settings',settings,'approvalReceipt',old_ticket.receipt)::text));
  raise exception 'Restored stale receipt accepted' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Refresh the reviewed%' then raise;end if;end;
 st:=private.matn_approval_state(old_ticket.certificate_id);
 reviewed:=jsonb_build_object('document',st->'document','chain',st->'chain','footerProfile',st->'footerProfile','issuerDisplayName',st->'issuerDisplayName','approval',st->'approval');
 ticket:=public.review_matn_approval(old_ticket.certificate_id,reviewed);
 perform public.finalize_certificate(old_ticket.certificate_id,jsonb_build_object('formatting',jsonb_build_object('settings',settings,'approvalReceipt',ticket)::text));
 if not exists(select 1 from public.certificates where id=old_ticket.certificate_id and status='finalized') then raise exception 'Fresh post-recovery approval failed';end if;
end $$;
SQL
echo 'PASS integrated migration ordering, v1/v2 logical recovery, archived sources, immutable certificates, provenance, journals, sequence floors, transactional rollback, and encrypted full database recovery';
