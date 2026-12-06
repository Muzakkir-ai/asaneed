#!/usr/bin/env bash
# Only the ephemeral postgres service in the dedicated regression may be used.
set -euo pipefail
umask 077
: "$ASANEED_DR_PG_CONTAINER"
[[ "$ASANEED_DR_PG_CONTAINER" =~ ^[a-f0-9]{12,64}$ ]] || { echo "Disposable Docker container ID required" >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
mkdir -m 700 "$work/gpg" "$work/offsite" "$work/retrieved"
sql() {
  local db=$1
  shift
  docker exec -i -e PGTZ=UTC "$ASANEED_DR_PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"
}
# Require the actual server major, not just the matrix label.
: "${ASANEED_DR_PG_MAJOR}"
[[ "$ASANEED_DR_PG_MAJOR" =~ ^(16|17)$ ]]
version=$(sql postgres -Atc "show server_version_num")
[[ "$((version / 10000))" = "$ASANEED_DR_PG_MAJOR" ]] || { echo "Unexpected PostgreSQL major" >&2; exit 1; }
echo "Testing PostgreSQL server_version_num=$version"
new_db() {
  local db=$1
  [[ "$db" =~ ^asaneed_dr_(source|target|recovered)$ ]]
  # Fail if a database with this name already exists; never drop or overwrite one.
  docker exec "$ASANEED_DR_PG_CONTAINER" createdb -U postgres "$db"
  sql postgres -c "alter database $db set asaneed.qa_disposable='recovery'"
}
for db in asaneed_dr_source asaneed_dr_target; do
  new_db "$db"
  sql "$db" < tests/fixtures/disaster-recovery-schema.sql
  sql "$db" < supabase/migrations/20261203000000_disaster_recovery_integrity.sql
  sql "$db" <<'SQL'
create function public.restore_application_backup(data jsonb, overwrite boolean default false) returns jsonb
language sql set search_path='' as $$select private.restore_application_backup(data,overwrite)$$;
revoke all on function public.restore_application_backup(jsonb,boolean),private.restore_application_backup(jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.restore_application_backup(jsonb,boolean),private.restore_application_backup(jsonb,boolean) to authenticated;
SQL
done
sql asaneed_dr_source < tests/fixtures/disaster-recovery-seed.sql
sql asaneed_dr_source -At <<'SQL' > "$work/payload.json"
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select public.full_application_backup();
SQL
# Restore through the actual application function into an empty disposable
# destination that has only the bootstrap administrator identity.
sql asaneed_dr_target -v "payload=$(cat "$work/payload.json")" <<'SQL'
create temp table recovery_payload(data jsonb);
insert into recovery_payload values(:'payload'::jsonb);
grant select on recovery_payload to authenticated;
insert into auth.users values('00000000-0000-4000-8000-000000000001','fixture1@example.invalid');
insert into public.accounts select a.* from recovery_payload p cross join lateral jsonb_populate_recordset(null::public.accounts,p.data->'accounts') a where a.role='admin';
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$
declare p jsonb := (select data from recovery_payload);
begin
 begin
  perform public.restore_application_backup(p-'builder_person_merges',false);
  raise exception 'Incomplete manifest accepted';
 exception when sqlstate '22023' then null;end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{builder_person_merges}','{}'),false);
  raise exception 'Non-array manifest accepted';
 exception when sqlstate '22023' then null;end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{accounts,0}',(p->'accounts'->0)-'username'),false);
  raise exception 'Incomplete row accepted';
 exception when sqlstate '22023' then null;end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{accounts}',(p->'accounts')||jsonb_build_array(p->'accounts'->0)),false);
  raise exception 'Duplicate backup primary key accepted';
 exception when sqlstate '22023' then null;end;
 begin
  perform public.restore_application_backup(p,false);
  raise exception 'Missing auth identity accepted';
 exception when foreign_key_violation then
  if sqlerrm not like 'Authentication identities must be recovered%' then raise;end if;
 end;
end $$;
reset role;
insert into auth.users(id,email) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'fixture'||n||'@example.invalid' from generate_series(2,4) n;
-- Full successful restoration inside a transaction, then an intentional
-- rollback. This specifically exercises route, book and certificate sequences.
begin;
set local role authenticated;
select public.restore_application_backup((select data from recovery_payload),false);
reset role;
do $$ begin
 if (select count(*) from public.certificates where status='finalized')<>1
 or (select count(*) from public.builder_person_merges)<>1
 or (select count(*) from public.builder_chains where kind='route' and confirmed)<>1
 then raise exception 'Full restore fixture missing';end if;
 if (select last_value from public.builder_route_number)<>5102
 or (select last_value from public.builder_book_artwork_number)<>48
 or (select last_value from public.certificate_display_number_seq)<>701
 then raise exception 'Recovery sequence floor not raised';end if;
end $$;
rollback;
do $$ begin
 if exists(select 1 from public.certificates) or exists(select 1 from public.builder_person_merges)
 or exists(select 1 from public.builder_chains)
 or (select last_value from public.builder_route_number)<>1000
 or (select is_called from public.builder_route_number)
 or (select last_value from public.builder_book_artwork_number)<>2
 or (select is_called from public.builder_book_artwork_number)
 or (select last_value from public.certificate_display_number_seq)<>1
 or (select is_called from public.certificate_display_number_seq)
 then raise exception 'Rollback leaked rows or sequence changes';end if;
end $$;
set role authenticated;
select public.restore_application_backup((select data from recovery_payload),false);
select public.restore_application_backup((select data from recovery_payload),false);
do $$
declare p jsonb := (select data from recovery_payload);
begin
 begin
  perform public.restore_application_backup(jsonb_set(p,'{builder_person_merges,0,snapshot}','{"tampered":true}'),true);
  raise exception 'Narrator history overwrite accepted';
 exception when raise_exception then
  if sqlerrm<>'Backup conflicts with immutable narrator merge history' then raise;end if;
 end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{certificates,0,draft}','{"tampered":true}'),true);
  raise exception 'Final certificate overwrite accepted';
 exception when raise_exception then
  if sqlerrm<>'Backup conflicts with immutable certificates' then raise;end if;
 end;
 begin
  perform public.restore_application_backup(jsonb_set(p,'{certificate_snapshots,0,content}','{"tampered":true}'),true);
  raise exception 'Snapshot overwrite accepted';
 exception when raise_exception then
  if sqlerrm<>'Backup conflicts with immutable snapshots' then raise;end if;
 end;
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
do $$ begin
 begin
  perform public.restore_application_backup((select data from recovery_payload),false);
  raise exception 'Student restore accepted';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
SQL
application_fingerprints() {
  sql "$1" -At -F '|' <<'SQL'
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select key,jsonb_array_length(value),md5(coalesce((select string_agg(md5(x::text),'' order by md5(x::text)) from jsonb_array_elements(value) x),'')) from jsonb_each(public.full_application_backup()) order by key;
SQL
}
application_fingerprints asaneed_dr_source > "$work/app-before"
application_fingerprints asaneed_dr_target > "$work/app-after"
test "$(wc -l < "$work/app-before")" -eq 27
diff -u "$work/app-before" "$work/app-after"
echo 'PASS: all 27 logical application tables, immutable history, manifest, auth prerequisites and three transactional sequences'
# Exact operator recovery must include the history and infrastructure that
# the UI merge/restore cannot represent. The next fixtures contain ONLY
# synthetic identities, hashes, tokens and 54 synthetic backup records.
sql asaneed_dr_source <<'SQL'
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
-- Model an already-confirmed legacy Kubra record that predates the current
-- validator. This fixture-only bypass is NOT used by application restoration.
alter table public.builder_chains disable trigger unified_builder_validation;
insert into public.builder_chains(id,owner_id,book_id,book_chain_id,route_code,kind,title,qari_id,rawi,reading_scope,confirmed,continuation)
values('00000000-0000-4000-8000-000000000522','00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000510','00000000-0000-4000-8000-000000000520','5102','route','Legacy synthetic Kubra','fixture','fixture_rawi','kubra',true,'Historical fixture; preserve exactly without scholarly reapproval');
alter table public.builder_chains enable trigger unified_builder_validation;
alter sequence public.builder_route_number restart with 5103;
insert into private.application_backups(id,purpose,snapshot) values('00000000-0000-4000-8000-000000000900','Synthetic complete backup',public.full_application_backup());
insert into private.application_backups(purpose,snapshot) select 'Synthetic historical fragment',jsonb_build_object('fixture',n) from generate_series(1,53) n;
insert into private.account_deletions(account_id,deleted_by) values('00000000-0000-4000-8000-000000000104','00000000-0000-4000-8000-000000000101');
insert into private.account_setup_invitations(username,display_name,target_role,code_hash,created_by,expires_at)
values('fixture_invitation','Synthetic invitation','student',repeat('1',64),'00000000-0000-4000-8000-000000000101',now()+interval '1 day');
insert into private.artwork_refresh_credentials(name,token_hash) values('fixture',repeat('2',64));
insert into private.server_login_keys(purpose,key_hash) values('fixture',repeat('3',64));
insert into private.ownership_migration_audit(account_id,backup_id,aliases,changed_records,assigned_issuers)
values('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000900',array['fixture'],'{}','{}');
insert into private.verification_lookup_capability(secret_hash) values(sha256(convert_to(repeat('c',64),'UTF8')));
insert into private.verification_lookup_budget values(0,'fixture',1);
SQL
# Show that missing grandfathered routes are rejected by the application
# rather than bypassing validation. Exact physical/logical operator recovery
# below preserves these historical rows.
sql asaneed_dr_source -At <<'SQL' > "$work/legacy-payload.json"
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
select public.full_application_backup();
SQL
sql asaneed_dr_target -v "payload=$(cat "$work/legacy-payload.json")" <<'SQL'
create temp table recovery_payload(data jsonb);
insert into recovery_payload values(:'payload'::jsonb);
grant select on recovery_payload to authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$ begin
 begin
  perform public.restore_application_backup((select data from recovery_payload),false);
  raise exception 'Unreviewed Kubra route accepted';
 exception when sqlstate '22023' then
  if sqlerrm not like 'Legacy Kubra route requires isolated operator-level%' then raise;end if;
 end;
end $$;
reset role;
SQL
application_fingerprints asaneed_dr_target > "$work/app-after-legacy-rejection"
diff -u "$work/app-before" "$work/app-after-legacy-rejection"
all_fingerprints() {
  sql "$1" -At -F '|' <<'SQL'
select format('select %L,count(*),md5(coalesce(string_agg(md5(to_jsonb(t)::text),'''' order by md5(to_jsonb(t)::text)),'''')) from %I.%I t;',schemaname||'.'||tablename,schemaname,tablename)
from pg_tables where schemaname in ('public','private','auth') order by schemaname,tablename
\gexec
select 'sequence:route',last_value,is_called from public.builder_route_number;
select 'sequence:artwork',last_value,is_called from public.builder_book_artwork_number;
select 'sequence:certificate',last_value,is_called from public.certificate_display_number_seq;
SQL
}
all_fingerprints asaneed_dr_source > "$work/db-before"
test "$(wc -l < "$work/db-before")" -eq 39
docker exec "$ASANEED_DR_PG_CONTAINER" pg_dump -U postgres -Fc --no-owner asaneed_dr_source > "$work/source.dump"
openssl rand -hex 32 > "$work/key"
openssl rand -hex 32 > "$work/wrong-key"
gpg_base=(gpg --homedir "$work/gpg" --batch --quiet --yes --no-symkey-cache --pinentry-mode loopback)
"${gpg_base[@]}" --passphrase-file "$work/key" --cipher-algo AES256 --s2k-digest-algo SHA512 --output "$work/offsite/backup.gpg" --symmetric "$work/source.dump"
# The offsite folder is a synthetic transport rehearsal, not a configured cloud bucket.
cp "$work/offsite/backup.gpg" "$work/retrieved/backup.gpg"
"${gpg_base[@]}" --passphrase-file "$work/key" --output "$work/retrieved/recovered.dump" --decrypt "$work/retrieved/backup.gpg"
cmp "$work/source.dump" "$work/retrieved/recovered.dump"
if "${gpg_base[@]}" --passphrase-file "$work/wrong-key" --output "$work/bad.dump" --decrypt "$work/retrieved/backup.gpg" 2>/dev/null; then
  echo 'Wrong key unexpectedly decrypted backup' >&2;exit 1
fi
head -c -32 "$work/retrieved/backup.gpg" > "$work/retrieved/truncated.gpg"
if "${gpg_base[@]}" --passphrase-file "$work/key" --output "$work/bad.dump" --decrypt "$work/retrieved/truncated.gpg" 2>/dev/null; then
  echo 'Truncated backup unexpectedly passed integrity check' >&2;exit 1
fi
new_db asaneed_dr_recovered
docker exec -i "$ASANEED_DR_PG_CONTAINER" pg_restore -U postgres --exit-on-error --single-transaction --no-owner -d asaneed_dr_recovered < "$work/retrieved/recovered.dump"
all_fingerprints asaneed_dr_recovered > "$work/db-after"
diff -u "$work/db-before" "$work/db-after"
sql asaneed_dr_recovered <<'SQL'
do $$ begin
 if (select count(*) from private.application_backups)<>54
 or (select count(*) from public.builder_person_merges)<>1
 or (select count(*) from auth.users)<>4
 or exists(select 1 from public.accounts a left join auth.users u on u.id=a.auth_user_id where a.auth_user_id is not null and u.id is null)
 or not exists(select 1 from public.builder_chains where kind='route' and reading_scope='kubra' and confirmed and continuation_ids is null)
 then raise exception 'Operator recovery integrity failure';end if;
 if nextval('public.builder_route_number')<>5103 or nextval('public.builder_book_artwork_number')<>48 or nextval('public.certificate_display_number_seq')<>701 then
  raise exception 'Recovered sequence allocated wrong next value';end if;
end $$;
set role anon;
do $$ begin
 if public.verify_certificate_token(repeat('a',64))->>'verified' is distinct from 'true' then raise exception 'Historical QR failed';end if;
 if public.lookup_certificate_number('2601-0110',repeat('d',64),repeat('c',64))->>'status' is distinct from 'verified' then raise exception 'Recovered registration lookup failed';end if;
 begin perform public.restore_application_backup('{}',false);raise exception 'Anonymous restore accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$ begin if (select count(*) from jsonb_object_keys(public.full_application_backup()))<>27 then raise exception 'Recovered administrator access failed';end if;end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000003';
do $$ begin
 begin perform public.full_application_backup();raise exception 'Student backup accepted';exception when insufficient_privilege then null;end;
end $$;
reset role;
SQL
echo 'PASS: encrypted dump retrieval, wrong-key and truncation rejection, 36 tables and 3 sequence states, 54 fixture backups, synthetic Auth links, historical QR and registration verification'

# Verify the exact guarded rollback and forward reapplication on a populated
# database, including historical Kubra routes and the entire synthetic archive.
# No external database is reachable via this script.
all_fingerprints asaneed_dr_source > "$work/pre-migration"
sql asaneed_dr_source < ops/recovery/rollback-pr190.sql
sql asaneed_dr_source -At <<'SQL' > "$work/rollback-body"
select md5(prosrc) from pg_proc where oid='private.restore_application_backup(jsonb,boolean)'::regprocedure;
SQL
test "$(cat "$work/rollback-body")" = '2d67afa603fe35d077013e68c98bfb57'
all_fingerprints asaneed_dr_source > "$work/post-rollback"
diff -u "$work/pre-migration" "$work/post-rollback"
# A duplicate rollback must fail closed; do not change any existing records.
if sql asaneed_dr_source < ops/recovery/rollback-pr190.sql > "$work/rejected-rollback" 2>&1; then
  echo 'Unexpected-version rollback accepted' >&2; exit 1
fi
grep -q 'Unexpected recovery function version' "$work/rejected-rollback"
sql asaneed_dr_source < supabase/migrations/20261203000000_disaster_recovery_integrity.sql
all_fingerprints asaneed_dr_source > "$work/post-migration"
diff -u "$work/pre-migration" "$work/post-migration"
echo 'PASS: guarded rollback and forward reapplication preserve all 36 tables, 54 synthetic backups and three sequence states'
