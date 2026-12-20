-- Admin-only, atomic removal of one finalized certificate.
begin;
create table private.certificate_deletion_guard (transaction_id bigint not null, certificate_id uuid not null, primary key (transaction_id, certificate_id));
alter table private.certificate_deletion_guard enable row level security;
revoke all on private.certificate_deletion_guard from public, anon, authenticated, service_role;
create table private.certificate_deletion_audit (certificate_id uuid primary key, registration_number text not null, actor uuid not null, deleted_at timestamptz not null default now());
alter table private.certificate_deletion_audit enable row level security;
revoke all on private.certificate_deletion_audit from public, anon, authenticated, service_role;
create or replace function private.protect_final_certificate() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
if tg_op = 'DELETE' and exists (select 1 from private.certificate_deletion_guard
where transaction_id = txid_current() and certificate_id = old.id) then return old; end if;
if old.status = 'finalized' then raise exception 'Finalized certificates are immutable'; end if;
if tg_op = 'DELETE' then return old; end if;
if new.status = 'finalized' and not exists (select 1 from public.certificate_snapshots
where certificate_id = new.id) then raise exception 'A finalized certificate requires a snapshot'; end if;
return new;
end;
$$;
create or replace function private.protect_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
if tg_op = 'DELETE' and exists (select 1 from private.certificate_deletion_guard
where transaction_id = txid_current() and certificate_id = old.certificate_id) then return old; end if;
raise exception 'Certificate snapshots are immutable';
end;
$$;
create function public.admin_delete_final_certificate(p_certificate_id uuid, p_registration_number text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_registration text; v_status text; v_count integer;
begin
if not private.is_admin() then raise exception 'Admin required' using errcode = '42501'; end if;
select c.registration_number, c.status into v_registration, v_status
from public.certificates c where c.id = p_certificate_id for update;
if not found or v_status <> 'finalized' or p_registration_number is null
or v_registration is distinct from p_registration_number then
raise exception 'Finalized certificate or registration number not found' using errcode = 'P0001';
end if;
insert into private.certificate_deletion_guard values (txid_current(), p_certificate_id);
insert into private.certificate_deletion_audit (certificate_id, registration_number, actor)
values (p_certificate_id, v_registration, auth.uid());
delete from private.ijazah_verification_index where certificate_id = p_certificate_id;
delete from public.certificate_snapshots where certificate_id = p_certificate_id;
get diagnostics v_count = row_count;
if v_count <> 1 then raise exception 'Expected exactly one snapshot'; end if;
delete from public.certificates where id = p_certificate_id;
if not found then raise exception 'Certificate was not deleted'; end if;
delete from private.certificate_deletion_guard where transaction_id = txid_current()
and certificate_id = p_certificate_id;
return true;
end;
$$;
revoke all on function public.admin_delete_final_certificate(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.admin_delete_final_certificate(uuid, text) to authenticated;
commit;
