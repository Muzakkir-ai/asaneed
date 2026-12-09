-- Synthetic source for integrated recovery. Never execute on a hosted database.
do $$ begin
 if current_database()<>'asaneed_dr_source' or current_setting('asaneed.qa_disposable',true) is distinct from 'recovery'
 then raise exception 'Disposable source required';end if;
end $$;
create function pg_temp.f(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
insert into auth.users(id,email) values(pg_temp.f(5),'fixture5@example.invalid');
insert into public.accounts(id,auth_user_id,display_name,role,active,can_issue) values(pg_temp.f(105),pg_temp.f(5),'Synthetic recipient','shaykh',true,true);
update public.issuers set print_profile=jsonb_build_object('personalAccount',pg_temp.f(102)) where id=pg_temp.f(201);
update public.matn_catalog set status='published',heading=null where id=pg_temp.f(701);
insert into public.workspace_records(kind,id,payload) values
('mutoonTextTemplates',pg_temp.f(800),jsonb_build_object('ownerId',pg_temp.f(2),'name','Synthetic introduction','kind','introduction','body','الحمد لله','formatting','[]','status','published')),
('mutoonHoldings',pg_temp.f(801),jsonb_build_object('ownerId',pg_temp.f(2),'catalogId',pg_temp.f(701),'name','متن تجريبي','category','التجويد','sanadText','عن الراوي السابق، عن صاحب المتن','sanadFormatting','[]')),
('mutoonHoldings',pg_temp.f(802),jsonb_build_object('ownerId',pg_temp.f(2),'catalogId',pg_temp.f(701),'name','متن تجريبي','category','التجويد','sanadText','عن الراوي الثاني، عن صاحب المتن','sanadFormatting','[]')),
('mutoonHoldings',pg_temp.f(803),jsonb_build_object('ownerId',pg_temp.f(2),'name','Other matn','category','Other','sanadText','عن راو آخر','sanadFormatting','[]'));
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
update public.workspace_records set payload=payload||jsonb_build_object('introductionId',pg_temp.f(800)) where id=pg_temp.f(801);
create temp table result_ids(id uuid,kind text);
create function pg_temp.reviewed(target uuid) returns jsonb language plpgsql as $$
declare st jsonb:=private.matn_approval_state(target);
begin return jsonb_build_object('document',st->'document','chain',st->'chain','footerProfile',st->'footerProfile','issuerDisplayName',st->'issuerDisplayName','approval',st->'approval');end $$;
do $$
declare ref jsonb:=jsonb_build_object('issuerId',pg_temp.f(201),'ownerId',pg_temp.f(2),'guestId','','sourceType','personal','id',pg_temp.f(801),'catalogId',pg_temp.f(701));
 facts jsonb; issued uuid; draft_id uuid; ticket uuid; r jsonb; settings jsonb; typography jsonb:='{"font":"Amiri","size":12,"color":"primary"}';
begin
 facts:=public.read_matn_source(pg_temp.f(201),ref);
 issued:=public.create_matn_draft(pg_temp.f(201),jsonb_build_object('document',facts->'document'),facts->>'chain',pg_temp.f(301),'Synthetic student',false,'2026-08-01','{}');
 draft_id:=public.create_matn_draft(pg_temp.f(201),jsonb_build_object('document',facts->'document'),facts->>'chain',pg_temp.f(301),'Synthetic student',false,'2026-08-02','{}');
 if (select count(*) from public.certificates c where c.id in (issued,draft_id) and nullif(c.draft->'editor'->>'shahadaNumber','') is not null and registration_number is not null)<>2
 then raise exception 'Privileged Matn draft_id skipped number allocation';end if;
 if (select count(distinct c.draft->'editor'->>'shahadaNumber') from public.certificates c where c.id in (issued,draft_id))<>2 then raise exception 'Duplicate display number';end if;
 update public.certificates set recipient_account_id=pg_temp.f(105) where id=issued;
 settings:=jsonb_build_object('borderColor','#112233','accentColor','#223344','typography',jsonb_build_object('reading',typography,'sanad',typography,'conclusion',typography,'shaykh',typography),'phrases','[]'::jsonb);
 ticket:=public.review_matn_approval(issued,pg_temp.reviewed(issued));
 perform public.finalize_certificate(issued,jsonb_build_object('formatting',jsonb_build_object('settings',settings,'approvalReceipt',ticket)::text));
 insert into result_ids values(issued,'issued'),(draft_id,'draft');
 ticket:=public.review_matn_approval(draft_id,pg_temp.reviewed(draft_id));
 begin
  perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(802));
  raise exception 'Available source exceptional switch accepted' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Use normal review%' then raise;end if;end;
 -- A private template owned by another account, including a legacy template
 -- without the optional reusable flag, is not a legitimate unavailable source.
 begin
  insert into public.workspace_records(kind,id,payload) values('mutoonTextTemplates',pg_temp.f(804),
   jsonb_build_object('ownerId',pg_temp.f(5),'name','Private legacy introduction','kind','introduction','body','الحمد لله','formatting','[]','status','archived'));
  -- The bad association is historical fixture data, not an allowed normal write.
  -- Disable only the link check in this synthetic transaction, never in runtime.
  alter table public.workspace_records disable trigger check_matn_holding_links;
  update public.workspace_records set payload=payload||jsonb_build_object('introductionId',pg_temp.f(804)) where id=pg_temp.f(801);
  alter table public.workspace_records enable trigger check_matn_holding_links;
  perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(802));
  raise exception 'Cross-owner template treated as unavailable' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Historical template scope mismatch%' then raise;end if;end;
 -- Invalid source content is not an unavailable historical source.
 begin
  update public.workspace_records set payload=payload||'{"sanadText":""}' where id=pg_temp.f(801);
  perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(802));
  raise exception 'Malformed source treated as unavailable' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Inactive or empty holding%' then raise;end if;end;
 update public.workspace_records set payload=payload||'{"archived":true}' where id=pg_temp.f(801);
 update public.workspace_records set payload=payload||'{"status":"archived"}' where id=pg_temp.f(800);
 begin
  perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(803));
  raise exception 'Unrelated replacement accepted' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Select a holding for the same matn%' then raise;end if;end;
 r:=public.recover_unavailable_matn_source(draft_id,pg_temp.f(802));
 begin
  perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(802),'stale','Synthetic recovery review');
  raise exception 'Stale review accepted' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Review changed%' then raise;end if;end;
 if exists(select 1 from private.matn_source_recovery_history) then raise exception 'Opening review wrote history';end if;
 perform public.recover_unavailable_matn_source(draft_id,pg_temp.f(802),r->>'revision','Synthetic archived-source review');
 if (select count(*) from private.matn_source_recovery_history)<>1 or exists(select 1 from private.matn_approval_reviews where certificate_id=draft_id)
 then raise exception 'Exceptional recovery history or receipt invalidation failed';end if;
 begin
  perform public.finalize_certificate(draft_id,jsonb_build_object('formatting',jsonb_build_object('settings',settings,'approvalReceipt',ticket)::text));
  raise exception 'Old receipt accepted' using errcode='XX000';
 exception when raise_exception then if sqlerrm not like 'Refresh the reviewed%' then raise;end if;end;
 perform public.review_matn_approval(draft_id,pg_temp.reviewed(draft_id));
 if not exists(select 1 from private.matn_approval_reviews where certificate_id=draft_id) then raise exception 'Fresh receipt missing';end if;
end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000005';
do $$ declare issued uuid:=(select id from result_ids where kind='issued'); r jsonb; begin
 r:=public.received_matn(issued);
 if r->>'status'<>'ready' then raise exception 'Synthetic import not ready: %',r;end if;
 r:=public.received_matn(issued,r->>'snapshotHash',r->>'reviewRevision',r->>'personalChain','Synthetic import',true);
 if r->>'created'<>'true' then raise exception 'Synthetic import not created';end if;
end $$;
-- Deliberate unused number floors must survive recovery even beyond max rows.
alter sequence public.certificate_display_number_seq restart with 900;
alter sequence private.matn_template_link_changes_id_seq restart with 40;
set request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
