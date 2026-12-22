-- Delete only disposable output after the last draft reference goes away.
-- Definer visibility is needed to see references owned by other accounts.
create or replace function private.cleanup_generated_draft_sanad()
returns trigger language plpgsql security definer set search_path = '' as $$
declare candidate public.sanads%rowtype;
begin
 if old.status <> 'draft' or old.sanad_id is null then return old; end if;
 select * into candidate from public.sanads s
 where s.id=old.sanad_id and s.issuer_id=old.issuer_id and s.legacy_id is null
 and s.qiraah_id is null and (
   s.body#>'{editor,generatedForDraft}'='true'::jsonb
   or (s.body#>>'{editor,additionalShaykh}'=old.issuer_id::text and (
     (s.title like '% — سند خاص' and s.body->>'chain' like '【بيان القراءة:%'
      and s.body#>>'{editor,title}'=s.title)
     or (s.body#>>'{editor,matnCode}' is not null and s.body#>>'{editor,matnName}'=s.title
         and s.body#>>'{editor,matnFormatting}' is not null)))
   or (s.body#>>'{editor,orderedSanads,kind}'='holding'
       and s.body#>>'{editor,orderedSanads,version}'='1' and s.title like '% — السند المعتمد')
 ) for update;
 if not found then return old; end if;
 if exists(select 1 from public.certificates c where c.sanad_id=candidate.id)
 or exists(select 1 from public.workspace_records w where
    (w.kind='asaneed' and w.id=candidate.id)
    or w.payload->>'sanadId'=candidate.id::text
    or w.payload->>'sanad'=candidate.id::text
    or w.payload->>'sourceId'=candidate.id::text)
 then return old; end if;
 delete from public.sanads where id=candidate.id and issuer_id=old.issuer_id;
 return old;
end $$;
revoke all on function private.cleanup_generated_draft_sanad() from public,anon,authenticated;
create trigger cleanup_generated_draft_sanad after delete on public.certificates
for each row when (old.status='draft') execute function private.cleanup_generated_draft_sanad();
