#!/usr/bin/env bash
# Actual GoTrue HTTP recovery, exclusively against disposable CI containers.
# No hosted URLs, user secrets, or project credentials accepted.
set -euo pipefail
umask 077
: "$ASANEED_DR_PG_CONTAINER"
[[ "$ASANEED_DR_PG_CONTAINER" =~ ^[a-f0-9]{12,64}$ ]]
work=$(mktemp -d)
suffix=$(openssl rand -hex 6)
net="asaneed-auth-$suffix"
source="asaneed-auth-source-$suffix"
target="asaneed-auth-target-$suffix"
cleanup() {
  docker rm -f "$source" "$target" >/dev/null 2>&1 || true
  docker network disconnect "$net" "$ASANEED_DR_PG_CONTAINER" >/dev/null 2>&1 || true
  docker network rm "$net" >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT
sql() { local db=$1; shift; docker exec -i -e PGTZ=UTC "$ASANEED_DR_PG_CONTAINER" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d "$db" "$@"; }
for db in asaneed_auth_source asaneed_auth_target; do
  docker exec "$ASANEED_DR_PG_CONTAINER" createdb -U postgres "$db"
done
sql asaneed_auth_source -c 'create schema auth'
# Pull the pinned upstream Auth release before attaching the service. All
# actual HTTP requests go to loopback, and only synthetic users are created.
docker pull supabase/auth:v2.176.0 >/dev/null
docker network create "$net" >/dev/null
docker network connect --alias fixture-db "$net" "$ASANEED_DR_PG_CONTAINER"
start_auth() {
  local name=$1 db=$2 secret=$3
  docker run -d --name "$name" --network "$net" -p 127.0.0.1::9999 \
    -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 \
    -e API_EXTERNAL_URL=http://localhost:9999 -e GOTRUE_SITE_URL=http://localhost:9999 \
    -e GOTRUE_DB_DRIVER=postgres -e DB_NAMESPACE=auth \
    -e "DATABASE_URL=postgres://postgres:fixture-only@fixture-db:5432/$db?sslmode=disable&options=-csearch_path%3Dauth%2Cpublic" \
    -e "GOTRUE_JWT_SECRET=$secret" -e GOTRUE_JWT_EXP=3600 \
    -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
    -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_EXTERNAL_PHONE_ENABLED=false \
    supabase/auth:v2.176.0 >/dev/null
  local port
  port=$(docker port "$name" 9999/tcp | awk -F: 'NR==1 {print $NF}')
  [[ "$port" =~ ^[0-9]+$ ]] || { echo "Missing loopback Auth port" >&2; return 1; }
  for i in $(seq 1 45); do
    if curl -fsS --max-time 2 "http://127.0.0.1:$port/health" >/dev/null 2>&1; then
      printf '%s\n' "$port"; return
    fi
    sleep 1
  done
  docker logs --tail 30 "$name" >&2
  return 1
}
source_key=$(openssl rand -hex 32)
target_key=$(openssl rand -hex 32)
source_port=$(start_auth "$source" asaneed_auth_source "$source_key")
python3 - "$source_port" "$work" <<'PY'
import json, sys, urllib.request, urllib.error
from pathlib import Path
port, work = sys.argv[1], Path(sys.argv[2])
def req(path, body=None, token=None):
    headers = {"Content-Type":"application/json"}
    if token: headers["Authorization"]="Bearer "+token
    r=urllib.request.Request("http://127.0.0.1:"+port+path, data=json.dumps(body).encode() if body is not None else None, headers=headers)
    with urllib.request.urlopen(r, timeout=10) as res: return json.load(res)
users={}
for role in ("admin","shaykh","student"):
    credentials={"email":role+"@fixture.example.invalid","password":"Synthetic!Pass-984327-"+role}
    req("/signup", credentials)
    login=req("/token?grant_type=password", credentials)
    user=req("/user", token=login["access_token"])
    assert user["email"]==credentials["email"]
    users[role]={"id":user["id"],"old_token":login["access_token"],"credentials":credentials}
(work/"users.json").write_text(json.dumps(users))
print("PASS: real GoTrue source signup and password login for three synthetic identities")
PY
sql asaneed_auth_source <<'SQL'
create schema private;
create table public.accounts(id uuid primary key default gen_random_uuid(), auth_user_id uuid not null unique references auth.users(id), role text not null, active boolean not null);
insert into public.accounts(auth_user_id,role,active) select id,split_part(email,'@',1),true from auth.users;
-- Supabase Auth normally provides this helper. For this isolated GoTrue
-- instance, emulate PostgREST's verified request claim propagation.
create or replace function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists (
 select 1 from public.accounts where auth_user_id = (select auth.uid()) and active and role = 'admin');
$$;
revoke all on function private.is_admin() from public,anon,service_role;
grant usage on schema private,auth to authenticated;
grant execute on function private.is_admin() to authenticated;
SQL
docker stop "$source" >/dev/null
identity_fingerprints() {
  sql "$1" -At <<'SQL'
select 'users',count(*),md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' order by md5(to_jsonb(t)::text)),'')) from auth.users t;
select 'identities',count(*),md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' order by md5(to_jsonb(t)::text)),'')) from auth.identities t;
select 'accounts',count(*),md5(coalesce(string_agg(md5(to_jsonb(t)::text),'' order by md5(to_jsonb(t)::text)),'')) from public.accounts t;
SQL
}
identity_fingerprints asaneed_auth_source > "$work/before"
docker exec "$ASANEED_DR_PG_CONTAINER" pg_dump -U postgres -Fc --no-owner asaneed_auth_source > "$work/auth.dump"
docker exec -i "$ASANEED_DR_PG_CONTAINER" pg_restore -U postgres --exit-on-error --single-transaction --no-owner -d asaneed_auth_target < "$work/auth.dump"
identity_fingerprints asaneed_auth_target > "$work/after"
diff -u "$work/before" "$work/after"
# New signing key and fresh sessions: do not transfer old session privileges.
sql asaneed_auth_target <<'SQL'
delete from auth.refresh_tokens;
delete from auth.sessions;
SQL
target_port=$(start_auth "$target" asaneed_auth_target "$target_key")
python3 - "$target_port" "$work" <<'PY'
import json, sys, urllib.request, urllib.error, base64
from pathlib import Path
port, work = sys.argv[1], Path(sys.argv[2])
users=json.loads((work/"users.json").read_text())
def req(path, body=None, token=None):
    h={"Content-Type":"application/json"}
    if token: h["Authorization"]="Bearer "+token
    r=urllib.request.Request("http://127.0.0.1:"+port+path,data=json.dumps(body).encode() if body is not None else None,headers=h)
    with urllib.request.urlopen(r,timeout=10) as res: return json.load(res)
for role,u in users.items():
    try: req("/user",token=u["old_token"])
    except urllib.error.HTTPError as e: assert e.code in (401,403)
    else: raise AssertionError("Old token accepted with new signing key")
    try: req("/token?grant_type=password",{"email":u["credentials"]["email"],"password":"WrongPassword!123"})
    except urllib.error.HTTPError as e: assert e.code in (400,401,403)
    else: raise AssertionError("Wrong password accepted")
    login=req("/token?grant_type=password",u["credentials"])
    user=req("/user",token=login["access_token"])
    assert user["id"]==u["id"] and user["email"]==u["credentials"]["email"]
    raw=login["access_token"].split(".")[1]
    claims=json.loads(base64.urlsafe_b64decode(raw+"="*((-len(raw))%4)))
    assert claims["sub"]==user["id"] and claims["role"]=="authenticated"
    (work/(role+".id")).write_text(user["id"])
print("PASS: real recovered GoTrue users retain UUIDs, password login works, old tokens and wrong passwords rejected")
PY
for role in admin shaykh student; do
  id=$(cat "$work/$role.id")
  [[ "$id" =~ ^[0-9a-f-]{36}$ ]]
  result=$(sql asaneed_auth_target -At -c "set request.jwt.claim.sub='$id';set role authenticated;select private.is_admin();")
  if [[ "$role" == admin ]]; then [[ "$result" == t ]]; else [[ "$result" == f ]]; fi
done
echo 'PASS: recovered authenticated identity claims preserve application admin/issuer/student boundary'
