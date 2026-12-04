begin;
create unique index personal_matn_catalog_once on public.workspace_records
 ((payload->>'ownerId'),(payload->>'catalogId')) where kind='mutoonHoldings' and payload ? 'catalogId';
drop policy mutun_holding_scope on public.workspace_records;
drop index public.personal_matn_catalog_lookup;
drop trigger compare_shaykh_holdings on public.workspace_records;
drop function private.compare_shaykh_holdings();
drop trigger guard_matn_binding on public.certificates;
drop function private.guard_matn_binding();
drop trigger verify_matn_snapshot_source on public.certificate_snapshots;
drop function private.verify_matn_snapshot_source();
drop function public.confirm_matn_source(uuid,jsonb,text,jsonb,text);
drop function public.propose_matn_source(uuid,jsonb,jsonb);
drop function public.create_matn_draft(uuid,jsonb,text,uuid,text,boolean,date,jsonb);
drop function public.read_matn_source(uuid,jsonb);
commit;
