-- Removes batch entrypoints only; never removes issued snapshots.
begin;
drop function public.finalize_certificate_batch(jsonb,text,uuid);
drop function public.certificate_batch_revision(uuid[]);
drop function private.finalize_certificate_batch(jsonb,text);
drop function private.certificate_batch_revision(uuid[]);
-- Restore exactly the pre-migration grants for the original application.
grant execute on function public.finalize_certificate(uuid,jsonb) to authenticated,service_role;
grant execute on function private.finalize_certificate(uuid,jsonb) to authenticated;
commit;
