begin;
drop index public.personal_matn_catalog_once;
create index personal_matn_catalog_lookup on public.workspace_records
 ((payload->>'ownerId'),(payload->>'catalogId')) where kind='mutoonHoldings' and payload ? 'catalogId';

create policy mutun_holding_scope on public.workspace_records as restrictive for all to authenticated
 using (case kind when 'mutoonHoldings' then private.is_staff() and payload->>'ownerId'=auth.uid()::text
  when 'additionalShaykhExtensions' then private.is_admin() else true end)
 with check (case kind when 'mutoonHoldings' then private.issuance_allowed() and payload->>'ownerId'=auth.uid()::text
  when 'additionalShaykhExtensions' then private.is_admin() else true end);

create function private.compare_shaykh_holdings() returns trigger language plpgsql set search_path='' as $$
begin
 if new.payload ? 'expectedMutoonJson' then
  if new.payload->>'expectedMutoonJson' is distinct from old.payload->>'mutoonJson' then raise exception 'Additional holdings changed';end if;
  new.payload:=new.payload-'expectedMutoonJson';
 end if;
 return new;
end $$;
create trigger compare_shaykh_holdings before update on public.workspace_records for each row
 when (new.kind='additionalShaykhExtensions') execute function private.compare_shaykh_holdings();

-- Check the authenticated issuer explicitly before reading and locking source rows for the enclosing
-- creation, confirmation or finalization transaction finishes.
create function public.read_matn_source(target_issuer uuid, ref jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 issuer public.issuers; holding jsonb; extension jsonb; catalog jsonb;
 template jsonb; templates jsonb:='[]'; template_id text; account_id uuid; appearance jsonb;
begin
 if not private.issuance_allowed() or not private.can_manage_issuer(target_issuer) then
  raise exception 'Issuer access required' using errcode='42501';
 end if;
 if ref->>'id' is null or ref->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Permanent holding ID required';end if;
 select * into strict issuer from public.issuers where id=target_issuer for share;
 if ref->>'issuerId' is distinct from target_issuer::text then raise exception 'Issuer mismatch'; end if;
 if ref->>'sourceType'='additional' then
  if issuer.print_profile->>'personalAccount' is not null and coalesce(issuer.print_profile->>'loginLinked','false')<>'true' then raise exception 'Additional issuer required';end if;
  if not private.is_admin() or ref->>'guestId' is distinct from target_issuer::text then raise exception 'Additional issuer mismatch'; end if;
  select w.payload into strict extension from public.workspace_records w
   where w.kind='additionalShaykhExtensions' and w.payload->>'shaykhId'=target_issuer::text for share;
  select m into strict holding from jsonb_array_elements((extension->>'mutoonJson')::jsonb) m where m->>'id'=ref->>'id';
 elsif ref->>'sourceType'='personal' then
  select id into strict account_id from public.accounts where auth_user_id=auth.uid() and active;
  if issuer.print_profile->>'personalAccount' is distinct from account_id::text or ref->>'ownerId' is distinct from auth.uid()::text then raise exception 'Holding owner mismatch';end if;
  select w.payload into strict holding from public.workspace_records w where w.kind='mutoonHoldings'
   and w.id=(ref->>'id')::uuid and w.payload->>'ownerId'=auth.uid()::text for share;
 else raise exception 'Source type required'; end if;
 if coalesce(holding->>'archived','false')<>'false' or btrim(coalesce(holding->>'sanadText',''))='' then raise exception 'Inactive or empty holding'; end if;
 if ref ? 'catalogId' and nullif(ref->>'catalogId','') is distinct from nullif(holding->>'catalogId','') then raise exception 'Catalog mismatch';end if;
 if nullif(holding->>'catalogId','') is not null then
  select to_jsonb(c) into strict catalog from public.matn_catalog c where c.id=(holding->>'catalogId')::uuid and c.status='published' for share;
 end if;
 foreach template_id in array array[holding->>'introductionId',holding->>'conclusionId'] loop
  if coalesce(template_id,'')<>'' then
   select w.payload into strict template from public.workspace_records w where w.kind='mutoonTextTemplates' and w.id=template_id::uuid
    and (w.payload->>'ownerId'=auth.uid()::text or ((coalesce(w.payload->>'ownerId','')='' or w.payload->>'reusable'='true')
    and coalesce(w.payload->>'status','published')='published')) for share;
   if (template_id=holding->>'introductionId' and template->>'kind' is distinct from 'introduction') or
      (template_id=holding->>'conclusionId' and template->>'kind' is distinct from 'conclusion') then raise exception 'Template kind mismatch';end if;
   if nullif(btrim(template->>'body'),'') is null then raise exception 'Template body required';end if;
   templates:=templates||jsonb_build_array(template||jsonb_build_object('id',template_id));
  end if;
 end loop;
 select jsonb_agg(to_jsonb(style) order by style.id) into appearance from (
  select w.id,w.payload from public.workspace_records w where
   (w.kind='shaykhPrintProfiles' and w.payload->>'ownerId'=case when ref->>'sourceType'='additional' then 'guest:'||target_issuer::text else auth.uid()::text end)
   or (w.kind='certificateAppearance' and ref->>'sourceType'='personal' and w.payload->>'ownerId'=auth.uid()::text)
   or (w.kind='sanadPrintStyles' and w.payload->>'ownerId'=auth.uid()::text and w.payload->>'sanadId'=ref->>'reviewSanadId')
   order by w.id for share
 ) style;
 return jsonb_build_object('holding',holding||jsonb_build_object('id',ref->>'id'),'catalog',catalog,'templates',templates,'revision',encode(sha256(convert_to(jsonb_build_array(target_issuer,ref->>'id',holding,catalog,templates,appearance,issuer.display_name,issuer.print_profile)::text,'UTF8')),'hex'));
end $$;

create function public.create_matn_draft(target_issuer uuid, metadata jsonb, assembled_chain text,
 student_key uuid, student_name text, new_student boolean, completed date, editor jsonb)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
 doc jsonb:=metadata->'document'; ref jsonb:=doc->'sourceMatn'; revision text; subject text;
 sid uuid; cid uuid; matches uuid[]; sanad_editor jsonb;
begin
 revision:=public.read_matn_source(target_issuer,ref)->>'revision';
 if doc->>'sourceRevision' is distinct from revision then raise exception 'Source changed';end if;
 if student_key is null then
  if new_student then raise exception 'New student ID required';end if;
  select array_agg(id) into matches from public.students where search_name=public.normalize_arabic(student_name);
  if cardinality(matches)>1 then raise exception 'Choose the student by ID';end if;
  student_key:=matches[1];
  if student_key is null then insert into public.students(display_name) values(trim(student_name)) returning id into student_key;end if;
 elsif not exists(select 1 from public.students where id=student_key and search_name=public.normalize_arabic(student_name)) then
  if not new_student then raise exception 'Student mismatch';end if;
  insert into public.students(id,display_name) values(student_key,trim(student_name));
 end if;
 subject:=public.register_matn_subject(target_issuer,doc->>'bookName');
 sanad_editor:=jsonb_build_object('shaykh',auth.uid(),'additionalShaykh',ref->>'guestId','matnCode',subject,
  'matnName',doc->>'bookName','matnFormatting',metadata::text);
 insert into public.sanads(issuer_id,title,body) values(target_issuer,doc->>'bookName',jsonb_build_object('chain',assembled_chain,'editor',sanad_editor)) returning id into sid;
 insert into public.certificates(issuer_id,student_id,sanad_id,riwayah_code,completion_date,draft)
 values(target_issuer,student_key,sid,subject,completed,jsonb_build_object('studentName',student_name,'editor',jsonb_build_object(
 'studentName',student_name,'shaykh',auth.uid(),'sanad',sid,'additionalShaykh',ref->>'guestId','notes',editor->>'notes','hijriDayOffset',editor->'hijriDayOffset'))) returning id into cid;
 perform public.reserve_certificate_number(cid);
 return cid;
end $$;

-- The existing finalization RPC inserts its snapshot while holding the draft row lock.
create function private.verify_matn_snapshot_source() returns trigger language plpgsql set search_path='' as $$
declare c public.certificates; original jsonb; rendered jsonb; ref jsonb; facts jsonb;
begin
 select * into strict c from public.certificates where id=new.certificate_id;
 if c.status='finalized' then return new;end if;
 if not exists(select 1 from public.certificate_subjects where code=c.riwayah_code and kind='matn') then return new;end if;
 select ((s.body->'editor'->>'matnFormatting')::jsonb)->'document' into strict original from public.sanads s where s.id=c.sanad_id and s.issuer_id=c.issuer_id for share;
 if ((new.content->>'formatting')::jsonb->'matnApproval'->>'studentId') is distinct from c.student_id::text
  or ((new.content->>'formatting')::jsonb->'matnApproval'->>'completionDate') is distinct from c.completion_date::text
  or nullif((new.content->>'formatting')::jsonb->'matnApproval'->'style','null'::jsonb) is distinct from c.draft->'certificatePrintStyle'
 then raise exception 'Draft changed after preview';end if;
 ref:=coalesce(c.draft->'matnSource',original->'sourceMatn');
 rendered:=(new.content->>'formatting')::jsonb->'matnDocument';
 if ref->>'guestId' is distinct from rendered->'sourceMatn'->>'guestId' and nullif(ref->>'guestId','') is not null then raise exception 'Additional issuer mismatch';end if;
 if coalesce(rendered->'sourceMatn'->>'guestId','') is distinct from coalesce(
  nullif(c.draft->'editor'->>'additionalShaykh',''),nullif(original->'sourceMatn'->>'guestId',''),'')
 then raise exception 'Certificate source type changed';end if;
 if ref->>'id' is distinct from rendered->'sourceMatn'->>'id' then raise exception 'Source identity changed';end if;
 facts:=public.read_matn_source(c.issuer_id,(rendered->'sourceMatn')||jsonb_build_object('id',ref->>'id','reviewSanadId',c.sanad_id));
 if ((new.content->>'formatting')::jsonb->'matnApproval'->>'studentName') is distinct from
  (select s.display_name from public.students s where s.id=c.student_id for share) then raise exception 'Student changed after preview';end if;
 if facts->'holding'->>'sanadText' is distinct from rendered->>'sanad' then raise exception 'Refresh the matn preview';end if;
 if facts->>'revision' is distinct from rendered->>'sourceRevision' then raise exception 'Refresh the matn preview';end if;
 return new;
end $$;
create trigger verify_matn_snapshot_source before insert on public.certificate_snapshots for each row execute function private.verify_matn_snapshot_source();
revoke all on function public.read_matn_source(uuid,jsonb), public.create_matn_draft(uuid,jsonb,text,uuid,text,boolean,date,jsonb) from public,anon;
grant execute on function public.read_matn_source(uuid,jsonb), public.create_matn_draft(uuid,jsonb,text,uuid,text,boolean,date,jsonb) to authenticated;
-- Count the entire issuer-scoped candidate set before proposing any historical link.
create function public.propose_matn_source(target_issuer uuid,scope_ref jsonb,doc jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare old_ref jsonb:=doc->'sourceMatn'; ext jsonb; eligible bigint; candidate text;
begin
 if not private.issuance_allowed() or not private.can_manage_issuer(target_issuer) then raise exception 'Issuer access required';end if;
 if scope_ref->>'sourceType'='additional' then
  if not private.is_admin() or target_issuer::text is distinct from scope_ref->>'guestId' then raise exception 'Additional issuer mismatch';end if;
 elsif not exists(select 1 from public.issuers i join public.accounts a on i.print_profile->>'personalAccount'=a.id::text
  where i.id=target_issuer and a.active and a.auth_user_id=auth.uid()) then raise exception 'Personal issuer mismatch';end if;
  if scope_ref->>'sourceType'='additional' then
   select payload into strict ext from public.workspace_records where kind='additionalShaykhExtensions' and payload->>'shaykhId'=target_issuer::text;
  end if;
  with candidates as (
   select m as holding from jsonb_array_elements((ext->>'mutoonJson')::jsonb) m
   union all select payload||jsonb_build_object('id',id) from public.workspace_records
    where ext is null and kind='mutoonHoldings' and payload->>'ownerId'=auth.uid()::text
  ) select count(*),min(holding->>'id') into eligible,candidate from candidates
   where coalesce(holding->>'archived','false')='false' and holding->>'sanadText'=doc->>'sanad' and
    case when nullif(old_ref->>'catalogId','') is not null then holding->>'catalogId'=old_ref->>'catalogId'
    else holding->>'name'=coalesce(old_ref->>'name',doc->>'bookName') end;

 return jsonb_build_object('status',case when eligible=0 then 'missing' when eligible>1 then 'ambiguous' else 'review' end,
  'id',case when eligible=1 then candidate end);
end $$;
revoke all on function public.propose_matn_source(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.propose_matn_source(uuid,jsonb,jsonb) to authenticated;

create function public.confirm_matn_source(target uuid,expected_binding jsonb,expected_metadata text,proposed jsonb,revision text)
returns void language plpgsql security definer set search_path='' as $$
declare doc jsonb; c public.certificates; metadata text; old_ref jsonb; facts jsonb;
begin
 select * into strict c from public.certificates where id=target and status='draft' for update;
 if not private.issuance_allowed() or not private.can_manage_issuer(c.issuer_id) then raise exception 'Issuer access required';end if;
 select s.body->'editor'->>'matnFormatting' into strict metadata from public.sanads s where s.id=c.sanad_id and s.issuer_id=c.issuer_id for share;
 if metadata is distinct from expected_metadata or c.draft->'matnSource' is distinct from expected_binding then raise exception 'Draft changed';end if;
 facts:=public.read_matn_source(c.issuer_id,proposed);
 if facts->>'revision' is distinct from revision then raise exception 'Source changed';end if;
 doc:=metadata::jsonb->'document';
 if nullif(btrim(doc->>'bookName'),'') is null or nullif(btrim(doc->>'sanad'),'') is null then raise exception 'Historical exception';end if;
 if coalesce(proposed->>'guestId','') is distinct from coalesce(nullif(c.draft->'editor'->>'additionalShaykh',''),nullif(doc->'sourceMatn'->>'guestId',''),'') then raise exception 'Certificate issuer mismatch';end if;
 old_ref:=coalesce(expected_binding,metadata::jsonb->'document'->'sourceMatn');
 if nullif(old_ref->>'catalogId','') is not null and old_ref->>'catalogId' is distinct from proposed->>'catalogId' then raise exception 'Select a holding for the same matn';end if;
 if coalesce(old_ref->>'guestId','')<>'' and proposed->>'guestId' is distinct from old_ref->>'guestId' then raise exception 'Additional issuer mismatch';end if;
 if coalesce(old_ref->>'id','') ~ '^[0-9]*$' then
  if facts->'holding'->>'sanadText' is distinct from doc->>'sanad' then raise exception 'Historical text mismatch';end if;
  if public.propose_matn_source(c.issuer_id,proposed,doc)->>'id' is distinct from proposed->>'id' then raise exception 'Historical source requires a unique exact match';end if;
 end if;
 update public.certificates set draft=jsonb_set(draft,'{matnSource}',proposed) where id=c.id;
end $$;
revoke all on function public.confirm_matn_source(uuid,jsonb,text,jsonb,text) from public,anon;
grant execute on function public.confirm_matn_source(uuid,jsonb,text,jsonb,text) to authenticated;
-- A normal authenticated draft update can preserve the binding. Replacing it
-- goes through the validated, definer-owned confirmation procedure above.
create function private.guard_matn_binding() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user='authenticated' and old.draft->'matnSource' is distinct from new.draft->'matnSource'
 then raise exception 'Confirm the reviewed Matn source' using errcode='42501';end if;
 return new;
end $$;
create trigger guard_matn_binding before update of draft on public.certificates for each row execute function private.guard_matn_binding();
commit;
