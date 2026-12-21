-- Separate approved render revisions, archived original snapshots remain immutable.
alter table public.workspace_records drop constraint workspace_records_kind_check,
 add constraint workspace_records_kind_check check (kind in ('sanadSections','ijazahHoldings','sanadPrintStyles','preparedIjazahs','certificateSnapshots','sanadSectionVersions','shaykhPrintProfiles','riwayahPrintColors','assetSources','mutoonHoldings','mutoonTextTemplates','additionalShaykhExtensions','additionalShaykhReadingSanads','asaneed','certificateRenderRevisions'));
alter table public.workspace_records add constraint render_revision_payload_check check (kind <> 'certificateRenderRevisions' or (
 payload->>'certificateId'=id::text and payload->>'version'='1' and
 coalesce(payload->>'originalHash','') ~ '^[0-9a-f]{32}$' and
 jsonb_typeof(payload->'chain')='string' and jsonb_typeof(payload->'heading')='string' and jsonb_typeof(payload->'formatting')='string'
 ));
create policy render_revision_certificate_read on public.workspace_records for select to authenticated using (
 kind='certificateRenderRevisions' and exists(select 1 from public.certificate_snapshots cs where cs.certificate_id=workspace_records.id and md5(cs.content::text)=workspace_records.payload->>'originalHash')
);
create policy render_revision_read_guard on public.workspace_records as restrictive for select to authenticated using (
 kind<>'certificateRenderRevisions' or exists(select 1 from public.certificate_snapshots cs where cs.certificate_id=workspace_records.id and md5(cs.content::text)=workspace_records.payload->>'originalHash')
);
create policy render_revision_insert_guard on public.workspace_records as restrictive for insert to authenticated with check (kind<>'certificateRenderRevisions');
create policy render_revision_update_guard on public.workspace_records as restrictive for update to authenticated using (kind<>'certificateRenderRevisions') with check (kind<>'certificateRenderRevisions');
create policy render_revision_delete_guard on public.workspace_records as restrictive for delete to authenticated using (kind<>'certificateRenderRevisions');