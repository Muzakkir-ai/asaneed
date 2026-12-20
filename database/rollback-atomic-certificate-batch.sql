-- Removes batch entrypoints only; never removes issued snapshots.
begin;
-- Remove the dedicated credential and wrapper if the follow-up migration is installed.
drop function if exists public.finalize_certificate_batch_guarded(jsonb,text,text);
drop function if exists private.finalize_certificate_batch_guarded(jsonb,text,text);
drop table if exists private.certificate_finalization_capability;
drop function public.finalize_certificate_batch(jsonb,text,uuid);
drop function public.certificate_batch_revision(uuid[]);
drop function private.finalize_certificate_batch(jsonb,text);
drop function private.certificate_batch_revision(uuid[]);
-- Restore exactly the pre-migration grants for the original application.
grant execute on function public.finalize_certificate(uuid,jsonb) to authenticated,service_role;
grant execute on function private.finalize_certificate(uuid,jsonb) to authenticated;
commit;
