-- Scoped server-only certificate finalization credential. No existing rows
-- are read or rewritten by this additive migration. Provision separately.
begin;
create table private.certificate_finalization_capability (
  singleton boolean primary key default true check (singleton),
  secret_sha256 text not null check (secret_sha256 ~ '^[a-f0-9]{64}$')
);
alter table private.certificate_finalization_capability enable row level security;
revoke all on table private.certificate_finalization_capability from public,anon,authenticated,service_role;
-- The authenticated JWT determines the actor. A caller cannot substitute
-- an actor ID or use the public RPC without the independent server token.
create function private.finalize_certificate_batch_guarded(items jsonb,expected_revision text,capability text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or capability is null or length(capability)<>64 or capability !~ '^[a-f0-9]{64}$' then
  raise exception 'Finalization capability required' using errcode='42501';
 end if;
 if not exists(select 1 from private.certificate_finalization_capability c where c.singleton and c.secret_sha256=encode(sha256(convert_to(capability,'UTF8')),'hex')) then
  raise exception 'Finalization capability required' using errcode='42501';
 end if;
 return private.finalize_certificate_batch(items,expected_revision);
end $$;
create function public.finalize_certificate_batch_guarded(items jsonb,expected_revision text,capability text)
returns jsonb language sql security invoker set search_path='' as $$
 select private.finalize_certificate_batch_guarded(items,expected_revision,capability)
$$;
revoke all on function private.finalize_certificate_batch_guarded(jsonb,text,text),public.finalize_certificate_batch_guarded(jsonb,text,text) from public,anon,authenticated,service_role;
grant execute on function private.finalize_certificate_batch_guarded(jsonb,text,text),public.finalize_certificate_batch_guarded(jsonb,text,text) to authenticated;
commit;
