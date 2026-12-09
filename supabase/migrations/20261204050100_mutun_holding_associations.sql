begin;
drop index public.personal_matn_catalog_once;
create index personal_matn_catalog_lookup on public.workspace_records
 ((payload->>'ownerId'),(payload->>'catalogId')) where kind='mutoonHoldings' and payload ? 'catalogId';

create function private.can_inspect_matn_owner(owner_id text) returns boolean
language sql stable security definer set search_path='' as $$
 select private.is_admin() and exists (
  select 1 from public.accounts a join public.issuer_accounts ia on ia.account_id=a.id
  join public.issuers i on i.id=ia.issuer_id where a.auth_user_id::text=owner_id and a.active
   and a.role in ('admin','shaykh') and i.print_profile->>'personalAccount'=a.id::text);
$$;
revoke all on function private.can_inspect_matn_owner(text) from public,anon;
grant execute on function private.can_inspect_matn_owner(text) to authenticated;
create policy mutun_holding_scope on public.workspace_records as restrictive for select to authenticated
 using (case kind when 'mutoonHoldings' then private.can_inspect_matn_owner(payload->>'ownerId') or (private.is_staff() and payload->>'ownerId'=auth.uid()::text)
  when 'additionalShaykhExtensions' then private.is_admin() else true end);
-- The baseline write policies remain in force. Limit administrator management
-- of personal rows to their own library; delegated issuance only reads them.
create policy mutun_insert on public.workspace_records as restrictive for insert to authenticated with check (case kind when 'mutoonHoldings' then private.issuance_allowed() and payload->>'ownerId'=auth.uid()::text when 'additionalShaykhExtensions' then private.is_admin() else true end);
create policy mutun_update on public.workspace_records as restrictive for update to authenticated using (case kind when 'mutoonHoldings' then private.issuance_allowed() and payload->>'ownerId'=auth.uid()::text when 'additionalShaykhExtensions' then private.is_admin() else true end) with check (case kind when 'mutoonHoldings' then private.issuance_allowed() and payload->>'ownerId'=auth.uid()::text when 'additionalShaykhExtensions' then private.is_admin() else true end);
create policy mutun_delete on public.workspace_records as restrictive for delete to authenticated using (case kind when 'mutoonHoldings' then private.issuance_allowed() and payload->>'ownerId'=auth.uid()::text when 'additionalShaykhExtensions' then private.is_admin() else true end);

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
create function private.matn_personal_owner(i public.issuers) returns uuid
language sql stable security definer set search_path='' as $$
 select a.auth_user_id from public.accounts a join public.issuer_accounts ia on ia.account_id=a.id
 where ia.issuer_id=i.id and a.id::text=i.print_profile->>'personalAccount'
 and a.active and a.role in ('admin','shaykh') and (a.auth_user_id=auth.uid() or private.is_admin());
$$;
revoke all on function private.matn_personal_owner(public.issuers) from public,anon,authenticated;

create function private.matn_formats(raw text) returns jsonb language plpgsql immutable set search_path='' as $$
declare value jsonb:=coalesce(nullif(raw,''),'[]')::jsonb; formats jsonb;
begin
 formats:=case when jsonb_typeof(value)='object' then value->'formats' else value end;
 if jsonb_typeof(formats) is distinct from 'array' or exists(select 1 from jsonb_array_elements(formats) f where
  (jsonb_typeof(f->'text')='string' and jsonb_typeof(f->'bold')='boolean' and jsonb_typeof(f->'center')='boolean'
   and jsonb_typeof(f->'indent')='number' and (f->>'indent')::numeric between 0 and 10
   and jsonb_typeof(f->'start')='number' and jsonb_typeof(f->'end')='number'
   and (f->>'start')::numeric=trunc((f->>'start')::numeric) and (f->>'end')::numeric=trunc((f->>'end')::numeric)
   and (f->>'start')::numeric>=0 and (f->>'end')::numeric>(f->>'start')::numeric) is not true)
 then raise exception 'Invalid source formatting';end if;
 return formats;
end $$;

-- Validate the user-editable print controls separately from the source document.
-- Keys outside the renderer's appearance contract cannot enter an issued snapshot.
create function private.matn_numeric_fields(opts jsonb,bounds jsonb) returns boolean
language sql immutable set search_path='' as $$
 select jsonb_typeof(opts)='object' and not exists(
  select 1 from jsonb_each(opts) e where not (bounds ? e.key) or
  case when jsonb_typeof(e.value)='number' then
   (e.value::text)::numeric not between (bounds->e.key->>0)::numeric and (bounds->e.key->>1)::numeric
  else true end);
$$;
create function private.matn_heading_valid(h jsonb) returns boolean language sql immutable set search_path='' as $$
 select h ?& array['version','mainHeightPt','secondaryHeightPt','lineGapMm','afterGapMm'] and h->'version'='1'::jsonb
 and (not h ? 'borderNumber' or (jsonb_typeof(h->'borderNumber')='string' and h->>'borderNumber' ~ '^(default|none|[0-9]{2,4})$'))
 and (not h ? 'sectionBreaks' or ((h->'sectionBreaks') - array['afterIntro','afterWording','afterSanad']='{}'
  and jsonb_typeof(h->'sectionBreaks'->'afterIntro')='boolean' and jsonb_typeof(h->'sectionBreaks'->'afterWording')='boolean' and jsonb_typeof(h->'sectionBreaks'->'afterSanad')='boolean'))
 and private.matn_numeric_fields(h-array['version','borderNumber','sectionBreaks'],
 '{"bodyWidthMm":[100,265],"bodyScalePercent":[50,200],"basmalahOffsetMm":[0,30],"introductionSizePt":[6,72],"conclusionSizePt":[6,72],"basmalahWidthMm":[15,80],"basmalahGapMm":[0,30],"mainWidthMm":[5,250],"secondaryWidthMm":[5,250],"mainHeightPt":[5,150],"secondaryHeightPt":[1,120],"lineGapMm":[0,15],"afterGapMm":[0,20],"sectionGapAfterIntroMm":[0,20],"sectionGapAfterWordingMm":[0,20],"sectionGapAfterSanadMm":[0,20],"conclusionOffsetMm":[-15,15]}');
$$;
create function private.matn_appearance_valid(settings jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare item jsonb; area jsonb:=settings->'typography';
begin
 if (jsonb_typeof(settings)='object' and settings->>'borderColor' ~ '^#[0-9a-fA-F]{6}$' and settings->>'accentColor' ~ '^#[0-9a-fA-F]{6}$'
  and private.matn_numeric_fields(settings-array['borderColor','accentColor','typography','phrases','matnHeading','qiraatHeading'],
  '{"contentScalePercent":[50,150],"headingOffsetMm":[-12,12],"footerOffsetMm":[-15,4]}')
  and jsonb_typeof(area)='object' and area ?& array['reading','sanad','shaykh','conclusion'] and area-array['reading','sanad','shaykh','conclusion']='{}'
  and jsonb_typeof(settings->'phrases')='array' and jsonb_array_length(settings->'phrases')<=80) is not true then return false;end if;
 if nullif(settings->'matnHeading','null') is not null and private.matn_heading_valid(settings->'matnHeading') is not true then return false;end if;
 if nullif(settings->'qiraatHeading','null') is not null and private.matn_numeric_fields(settings->'qiraatHeading',
  '{"basmalahWidthMm":[15,80],"basmalahGapMm":[0,20],"ijazahWidthMm":[55,145],"ijazahOffsetMm":[-8,8],"riwayahHeightMm":[5,16],"riwayahGapMm":[0,20],"riwayahOffsetMm":[-8,8],"afterGapMm":[0,20]}') is not true then return false;end if;
 for item in select value from jsonb_each(area) union all select value from jsonb_array_elements(settings->'phrases') loop
  if (item->>'font' in ('KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','Amiri') and item->>'color' in ('primary','secondary','charcoal') and item ? 'size'
   and (not item ? 'alignment' or item->>'alignment' in ('right','center','justify'))
   and (not item ? 'lastLineAlignment' or item->>'lastLineAlignment' in ('right','center'))
   and private.matn_numeric_fields(item-array['font','color','alignment','lastLineAlignment','text'],
    '{"size":[6,30],"headingGapMm":[0,20],"svgHeightPt":[5,100],"scalePercent":[50,150],"lineSpacing":[1,3],"paragraphSpacing":[0,30],"firstLineIndent":[0,25],"offsetMm":[-15,15]}')) is not true then return false;end if;
 end loop;
 return not exists(select 1 from jsonb_each(area) where value ? 'text')
  and not exists(select 1 from jsonb_array_elements(settings->'phrases') f where
   (f-array['text','font','size','color']='{}' and jsonb_typeof(f->'text')='string' and length(f->>'text') between 1 and 300) is not true);
end $$;

create function private.matn_chain(doc jsonb) returns text language sql immutable set search_path='' as $$
 select '【بيان القراءة:إجازة في '||btrim(doc->>'bookName')||'】'||chr(10)||
 string_agg(regexp_replace(regexp_replace(regexp_replace(section,
  '[{][{][[:space:]]*(mujaaz|اسم الطالب|الطالب|المجاز)[[:space:]]*[}][}]','mujaaz','g'),
  '[{][{][[:space:]]*(mujeez|اسم الشيخ|الشيخ|المجيز)[[:space:]]*[}][}]','mujeez','g'),
  '[{][{][[:space:]]*(kitab_name|اسم المتن|المتن)[[:space:]]*[}][}]',replace(doc->>'bookName',chr(92),chr(92)||chr(92)),'g'),chr(10)||chr(10) order by n)
 from unnest(array[doc->>'intro',doc->>'wording',doc->>'sanad',doc->>'end']) with ordinality t(section,n)
 where section ~ '[^[:space:]]';
$$;

create function public.read_matn_source(target_issuer uuid, ref jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 issuer public.issuers; holding jsonb; extension jsonb; catalog jsonb;
 template jsonb; templates jsonb:='[]'; template_id text; source_owner uuid; appearance jsonb; intro jsonb; ending jsonb; name text; doc jsonb; identity jsonb; revision text;
begin
 if not (private.issuance_allowed() or private.is_admin()) or not private.can_manage_issuer(target_issuer) then
  raise exception 'Issuer access required' using errcode='42501';
 end if;
 if ref->>'id' is null or ref->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'Permanent holding ID required';end if;
 select * into strict issuer from public.issuers where id=target_issuer for share;
 if ref->>'issuerId' is distinct from target_issuer::text then raise exception 'Issuer mismatch'; end if;
 if ref->>'sourceType'='additional' then
  if issuer.print_profile->>'personalAccount' is not null and coalesce(issuer.print_profile->>'loginLinked','false')<>'true' then raise exception 'Additional issuer required';end if;
  if not private.is_admin() or ref->>'guestId' is distinct from target_issuer::text then raise exception 'Additional issuer mismatch'; end if;
  source_owner:=auth.uid();
  if ref->>'ownerId' is distinct from source_owner::text then raise exception 'Additional owner mismatch';end if;
  select w.payload into strict extension from public.workspace_records w
   where w.kind='additionalShaykhExtensions' and w.payload->>'shaykhId'=target_issuer::text for share;
  select m into strict holding from jsonb_array_elements((extension->>'mutoonJson')::jsonb) m where m->>'id'=ref->>'id';
 elsif ref->>'sourceType'='personal' then
  source_owner:=private.matn_personal_owner(issuer);
  if source_owner is null or ref->>'ownerId' is distinct from source_owner::text or coalesce(ref->>'guestId','')<>'' then raise exception 'Holding owner mismatch';end if;
  select w.payload into strict holding from public.workspace_records w where w.kind='mutoonHoldings'
   and w.id=(ref->>'id')::uuid and w.payload->>'ownerId'=source_owner::text for share;
 else raise exception 'Source type required'; end if;
 if jsonb_typeof(holding->'sanadText') is distinct from 'string' or (holding ? 'wordingText' and jsonb_typeof(holding->'wordingText')<>'string') then raise exception 'Invalid holding document';end if;
 if coalesce(holding->>'archived','false')<>'false' or btrim(coalesce(holding->>'sanadText',''))='' then raise exception 'Inactive or empty holding'; end if;
 if ref ? 'catalogId' and nullif(ref->>'catalogId','') is distinct from nullif(holding->>'catalogId','') then raise exception 'Catalog mismatch';end if;
 if nullif(holding->>'catalogId','') is not null then
  select to_jsonb(c) into strict catalog from public.matn_catalog c where c.id=(holding->>'catalogId')::uuid and c.status='published' for share;
 end if;
 foreach template_id in array array[holding->>'introductionId',holding->>'conclusionId'] loop
  if coalesce(template_id,'')<>'' then
   select w.payload into strict template from public.workspace_records w where w.kind='mutoonTextTemplates' and w.id=template_id::uuid
    and (w.payload->>'ownerId'=source_owner::text or ((coalesce(w.payload->>'ownerId','')='' or w.payload->>'reusable'='true')
    and coalesce(w.payload->>'status','published')='published')) for share;
   if (template_id=holding->>'introductionId' and template->>'kind' is distinct from 'introduction') or
      (template_id=holding->>'conclusionId' and template->>'kind' is distinct from 'conclusion') then raise exception 'Template kind mismatch';end if;
   if jsonb_typeof(template->'body') is distinct from 'string' or nullif(btrim(template->>'body'),'') is null then raise exception 'Template body required';end if;
   if template_id=holding->>'introductionId' then intro:=template;else ending:=template;end if;
   templates:=templates||jsonb_build_array(template||jsonb_build_object('id',template_id));
  end if;
 end loop;
 select jsonb_agg(to_jsonb(style) order by style.id) into appearance from (
  select w.id,w.payload from public.workspace_records w where
   (w.kind='shaykhPrintProfiles' and w.payload->>'ownerId'=case when ref->>'sourceType'='additional' then 'guest:'||target_issuer::text else source_owner::text end)
   or (w.kind='certificateAppearance' and ref->>'sourceType'='personal' and w.payload->>'ownerId'=source_owner::text)
   or (w.kind='sanadPrintStyles' and w.payload->>'ownerId'=source_owner::text and w.payload->>'sanadId'=ref->>'reviewSanadId')
   order by w.id for share
 ) style;
 name:=coalesce(nullif(catalog->>'title',''),holding->>'name');
 if (catalog is null and jsonb_typeof(holding->'name') is distinct from 'string') or nullif(btrim(name),'') is null then raise exception 'Matn name required';end if;
 identity:=jsonb_strip_nulls(jsonb_build_object('id',ref->>'id','issuerId',target_issuer,'ownerId',source_owner,
  'guestId',case when ref->>'sourceType'='additional' then target_issuer::text else '' end,'sourceType',ref->>'sourceType',
  'catalogId',holding->'catalogId','name',name,'teacher',holding->'teacher','label',holding->'label',
  'introductionId',holding->'introductionId','conclusionId',holding->'conclusionId','reviewSanadId',ref->'reviewSanadId'));
 revision:=encode(sha256(convert_to(jsonb_build_array(identity,holding,catalog,templates,appearance,issuer.display_name,issuer.print_profile)::text,'UTF8')),'hex');
 doc:=jsonb_build_object('editorVersion',2,'sourceRevision',revision,'sourceReviewRequired',false,'sourceMatn',identity,
  'bookName',name,'sanad',holding->>'sanadText','wording',coalesce(nullif(regexp_replace(holding->>'wordingText','^[[:space:]]+|[[:space:]]+$','','g'),''),'وقد قرأ عليَّ mujaaz هذا المتن، فأجزته بروايته عني بالسند المذكور.'),
  'intro',coalesce(intro->>'body',''),'end',coalesce(ending->>'body',''),
  'formats',private.matn_formats(holding->>'sanadFormatting'),'introFormats',private.matn_formats(intro->>'formatting'),'endFormats',private.matn_formats(ending->>'formatting'),
  'heading',coalesce(nullif(nullif(holding->>'sanadFormatting','')::jsonb->'heading','null'),nullif(catalog->'heading','null'),
  '{"version":1,"mainHeightPt":42,"secondaryHeightPt":24,"lineGapMm":2,"afterGapMm":4}'::jsonb));
 if nullif(catalog->>'artwork_number','') is not null then doc:=doc||jsonb_build_object('headingArtworkNumber',catalog->>'artwork_number');end if;
 if private.matn_heading_valid(doc->'heading') is not true then raise exception 'Invalid source heading';end if;
 return jsonb_build_object('document',doc,'chain',private.matn_chain(doc),'revision',revision,'holding',holding||jsonb_build_object('id',ref->>'id'));
end $$;

create function public.create_matn_draft(target_issuer uuid, metadata jsonb, assembled_chain text,
 student_key uuid, student_name text, new_student boolean, completed date, editor jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 doc jsonb:=metadata->'document'; ref jsonb:=doc->'sourceMatn'; facts jsonb; subject text;
 sid uuid; cid uuid; matches uuid[]; sanad_editor jsonb;
begin
 if not private.issuance_allowed() then raise exception 'Issuing capability required';end if;
 facts:=public.read_matn_source(target_issuer,ref);
 if doc->>'sourceRevision' is distinct from facts->>'revision' then raise exception 'Source changed';end if;
 if ref ? 'reviewSanadId' or metadata is distinct from jsonb_build_object('document',facts->'document') or assembled_chain is distinct from facts->>'chain'
 then raise exception 'Draft differs from the selected source';end if;
 if completed is null or nullif(btrim(student_name),'') is null then raise exception 'Student and date required';end if;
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
 select display_name into strict student_name from public.students where id=student_key for share;
 subject:=public.register_matn_subject(target_issuer,doc->>'bookName');
 sanad_editor:=jsonb_build_object('shaykh',ref->>'ownerId','additionalShaykh',ref->>'guestId','matnCode',subject,
  'matnName',doc->>'bookName','matnFormatting',metadata::text);
 insert into public.sanads(issuer_id,title,body) values(target_issuer,doc->>'bookName',jsonb_build_object('chain',assembled_chain,'editor',sanad_editor)) returning id into sid;
 insert into public.certificates(issuer_id,student_id,sanad_id,riwayah_code,completion_date,draft)
 values(target_issuer,student_key,sid,subject,completed,jsonb_build_object('studentName',student_name,'editor',jsonb_build_object(
 'studentName',student_name,'shaykh',ref->>'ownerId','sanad',sid,'additionalShaykh',ref->>'guestId','notes',editor->>'notes','hijriDayOffset',editor->'hijriDayOffset'))) returning id into cid;
 perform public.reserve_certificate_number(cid);
 return cid;
end $$;

-- One bounded, private review receipt per certificate and reviewer. Only trusted
-- functions can record a preview or consume it. Historical rows are untouched.
create table private.matn_approval_reviews (
 certificate_id uuid not null references public.certificates(id) on delete cascade,
 reviewer uuid not null, state_hash text not null, receipt uuid not null default gen_random_uuid(),
 primary key(certificate_id,reviewer)
);
revoke all on private.matn_approval_reviews from public,anon,authenticated;

create function private.matn_approval_state(target uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 c public.certificates; s public.sanads; issuer public.issuers; ref jsonb; facts jsonb; doc jsonb;
 guest boolean; owner_id text; source_profile jsonb; footer jsonb; issuer_name text; student_name text;
 recipient uuid; assets jsonb; repository text[]; cdn text; phrases jsonb; approval jsonb; identity jsonb;
begin
 select * into strict c from public.certificates where id=target and status='draft' for share;
 if not private.issuance_allowed() or not private.can_manage_issuer(c.issuer_id) then raise exception 'Issuer access required';end if;
 select * into strict s from public.sanads where id=c.sanad_id and issuer_id=c.issuer_id for share;
 if c.riwayah_code is distinct from s.body->'editor'->>'matnCode' or not exists(select 1 from public.certificate_subjects where code=c.riwayah_code and kind='matn') then raise exception 'Matn subject mismatch';end if;
 doc:=(s.body->'editor'->>'matnFormatting')::jsonb->'document';
 if nullif(btrim(doc->>'bookName'),'') is null or nullif(btrim(doc->>'sanad'),'') is null then raise exception 'Historical source requires review';end if;
 ref:=coalesce(c.draft->'matnSource',doc->'sourceMatn');
 select * into strict issuer from public.issuers where id=c.issuer_id for share;
 guest:=nullif(issuer.print_profile->>'personalAccount','') is null or nullif(s.body->'editor'->>'additionalShaykh','') is not null;
 owner_id:=case when guest then auth.uid()::text else private.matn_personal_owner(issuer)::text end;
 if (ref ? 'sourceType' and ref->>'sourceType' is distinct from case when guest then 'additional' else 'personal' end) or owner_id is null or (ref ? 'ownerId' and ref->>'ownerId' is distinct from owner_id) or
  (ref ? 'issuerId' and ref->>'issuerId' is distinct from c.issuer_id::text) or
  (nullif(ref->>'guestId','') is not null and ref->>'guestId' is distinct from c.issuer_id::text)
 then raise exception 'Matn owner mismatch';end if;
 identity:=jsonb_build_object('ownerId',owner_id,'issuerId',c.issuer_id,'sourceType',case when guest then 'additional' else 'personal' end,
  'guestId',case when guest then c.issuer_id::text else '' end,'reviewSanadId',s.id);
 facts:=public.read_matn_source(c.issuer_id,ref||identity);
 doc:=facts->'document';
 select display_name into strict student_name from public.students where id=c.student_id for share;
 select account_id into recipient from public.student_accounts where student_id=c.student_id for share;
 if guest then
  source_profile:=issuer.print_profile;issuer_name:=issuer.display_name;
 else
  source_profile:=(select payload from public.workspace_records where kind='shaykhPrintProfiles' and payload->>'ownerId'=owner_id for share);
  select coalesce(nullif(btrim(source_profile->>'printedName'),''),a.display_name) into strict issuer_name from public.accounts a where a.auth_user_id=owner_id::uuid for share;
 end if;
 footer:=jsonb_build_object('footerLineStyles',case when guest then '' else coalesce(source_profile->>'footerLineStyles','') end,
  'printedName',case when guest then issuer_name else coalesce(source_profile->>'printedName','') end,
  'scientificQualification',coalesce(case when guest then source_profile->>'qualification' end,source_profile->>'scientificQualification',''),
  'showScientificQualification',guest or coalesce((source_profile->>'showScientificQualification')::boolean,true),
  'teachingRole',coalesce(source_profile->>'teachingRole',''),'showTeachingRole',guest or coalesce((source_profile->>'showTeachingRole')::boolean,true),
  'madrasaName',coalesce(source_profile->>'madrasaName',''),'showMadrasaName',guest or coalesce((source_profile->>'showMadrasaName')::boolean,true),
  'madrasaPlace',coalesce(source_profile->>'madrasaPlace',''),'showMadrasaPlace',guest or coalesce((source_profile->>'showMadrasaPlace')::boolean,true),
  'centerStampText',case when guest then '' else coalesce(source_profile->>'centerStampText','') end);
 assets:=(select payload from public.workspace_records where kind='assetSources' and payload->>'key'='default' for share);
 repository:=regexp_match(btrim(assets->>'gitHubRepository'),'github[.]com/([[:alnum:]_.-]+)/([[:alnum:]_.-]+?)([.]git)?/?$');
 cdn:=case when repository is null then '' else 'https://cdn.jsdelivr.net/gh/'||repository[1]||'/'||repository[2]||'@'||coalesce(nullif(assets->>'revision',''),nullif(assets->>'branch',''),'main') end;
 select coalesce(jsonb_agg(jsonb_build_object('text',f->>'text','font',case when (f->>'bold')::boolean then 'Sakkal Kitab' else 'KSA Regular' end,
  'size',9,'color',case when f->>'color' in ('primary','secondary') then f->>'color' else 'charcoal' end) order by n),'[]') into phrases
 from jsonb_array_elements((doc->'formats')||(doc->'introFormats')||(doc->'endFormats')) with ordinality x(f,n) where strpos(facts->>'chain',f->>'text')>0;
 approval:=jsonb_build_object('studentId',c.student_id,'studentName',student_name,'completionDate',c.completion_date,'style',c.draft->'certificatePrintStyle');
 return jsonb_build_object('document',doc,'chain',facts->>'chain','heading',substring(facts->>'chain' from '^【بيان القراءة:([^】]+)】'),
  'footerProfile',footer,'issuerDisplayName',issuer_name,'approval',approval,'phrases',phrases,
  'artwork',jsonb_build_object('base',cdn,'artwork',coalesce(assets->'artwork','[]'),'issuerNumber',issuer.issuer_code),
  'recipientAccount',coalesce(c.recipient_account_id,recipient),'draft',c.draft,'issuerId',issuer.id,'sanadId',s.id);
end $$;
revoke all on function private.matn_approval_state(uuid) from public,anon,authenticated;

create function public.review_matn_approval(target uuid,reviewed jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare state jsonb:=private.matn_approval_state(target); fingerprint text; token uuid;
begin
 if reviewed is distinct from jsonb_build_object('document',state->'document','chain',state->'chain','footerProfile',state->'footerProfile',
  'issuerDisplayName',state->'issuerDisplayName','approval',state->'approval') then raise exception 'Preview differs from current certificate';end if;
 fingerprint:=encode(sha256(convert_to(state::text,'UTF8')),'hex');
 insert into private.matn_approval_reviews as existing(certificate_id,reviewer,state_hash) values(target,auth.uid(),fingerprint)
 on conflict(certificate_id,reviewer) do update set state_hash=excluded.state_hash,
 receipt=case when existing.state_hash=excluded.state_hash then existing.receipt else excluded.receipt end
 returning receipt into token;
 return token;
end $$;
revoke all on function public.review_matn_approval(uuid,jsonb) from public,anon;
grant execute on function public.review_matn_approval(uuid,jsonb) to authenticated;

-- The shared number allocator / finalizer has already locked the certificate,
-- generated the verification token and serialized concurrent approval retries.
create function private.verify_matn_snapshot_source() returns trigger language plpgsql security definer set search_path='' as $$
declare state jsonb; fmt jsonb; settings jsonb; matched uuid;
begin
 if not exists(select 1 from public.certificates c left join public.certificate_subjects sub on sub.code=c.riwayah_code
  left join public.sanads s on s.id=c.sanad_id where c.id=new.certificate_id and
  (sub.kind='matn' or c.draft ? 'matnSource' or nullif(s.body->'editor'->>'matnCode','') is not null
   or nullif(s.body->'editor'->>'matnFormatting','') is not null)) then return new;end if;
 state:=private.matn_approval_state(new.certificate_id);
 fmt:=(new.content->>'formatting')::jsonb;
 if new.content - array['formatting','issuedAt'] <> '{}' or
  fmt - array['settings','approvalReceipt','verificationToken','registrationNumber'] <> '{}' then raise exception 'Unexpected Matn snapshot content';end if;
 settings:=fmt->'settings';
 if private.matn_appearance_valid(settings) is not true then raise exception 'Invalid certificate appearance';end if;
 delete from private.matn_approval_reviews where certificate_id=new.certificate_id and reviewer=auth.uid() and receipt=(fmt->>'approvalReceipt')::uuid
 and state_hash=encode(sha256(convert_to(state::text,'UTF8')),'hex') returning receipt into matched;
 if matched is null then raise exception 'Refresh the reviewed Matn preview';end if;
 delete from private.matn_approval_reviews where certificate_id=new.certificate_id;
 new.content:=jsonb_build_object('chain',state->'chain','heading',state->'heading','issuedAt',new.content->'issuedAt',
  'formatting',jsonb_build_object('matnDocument',state->'document','matnApproval',(state->'approval')||jsonb_build_object('recipientAccount',state->'recipientAccount'),'issuerDisplayName',state->'issuerDisplayName',
   'footerProfile',state->'footerProfile','artworkSnapshot',(state->'artwork')||jsonb_build_object('issuerNumber',substring(fmt->>'registrationNumber',3,2)),'phrases',state->'phrases','settings',settings,
   'headerPosition','fixed','footerWidthLinked',true,'printMode','number','matnHeadingArtwork',true,'transmission',null,'routeEmphasis','{}'::jsonb,
   'verificationToken',fmt->>'verificationToken','registrationNumber',fmt->>'registrationNumber')::text);
 return new;
end $$;
create trigger verify_matn_snapshot_source before insert on public.certificate_snapshots for each row execute function private.verify_matn_snapshot_source();
revoke all on function public.read_matn_source(uuid,jsonb), public.create_matn_draft(uuid,jsonb,text,uuid,text,boolean,date,jsonb) from public,anon;
grant execute on function public.read_matn_source(uuid,jsonb), public.create_matn_draft(uuid,jsonb,text,uuid,text,boolean,date,jsonb) to authenticated;
-- Count the entire issuer-scoped candidate set before proposing any historical link.
create function public.propose_matn_source(target_issuer uuid,scope_ref jsonb,doc jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare old_ref jsonb:=doc->'sourceMatn'; ext jsonb; eligible bigint; candidate text;
begin
 if not (private.issuance_allowed() or private.is_admin()) or not private.can_manage_issuer(target_issuer) then raise exception 'Issuer access required';end if;
 if scope_ref->>'sourceType'='additional' then
  if not private.is_admin() or scope_ref->>'ownerId' is distinct from auth.uid()::text or target_issuer::text is distinct from scope_ref->>'guestId' then raise exception 'Additional issuer mismatch';end if;
 elsif scope_ref->>'sourceType' is distinct from 'personal' or not exists(select 1 from public.issuers i where i.id=target_issuer and private.matn_personal_owner(i)::text=scope_ref->>'ownerId') then raise exception 'Personal issuer mismatch';end if;
  if scope_ref->>'sourceType'='additional' then
   select payload into strict ext from public.workspace_records where kind='additionalShaykhExtensions' and payload->>'shaykhId'=target_issuer::text;
  end if;
  with candidates as (
   select m as holding from jsonb_array_elements((ext->>'mutoonJson')::jsonb) m
   union all select payload||jsonb_build_object('id',id) from public.workspace_records
    where ext is null and kind='mutoonHoldings' and payload->>'ownerId'=scope_ref->>'ownerId'
  ) select count(*),min(holding->>'id') into eligible,candidate from candidates
   where coalesce(holding->>'archived','false')='false' and holding->>'sanadText'=doc->>'sanad' and
    case when nullif(old_ref->>'catalogId','') is not null then holding->>'catalogId'=old_ref->>'catalogId'
    else holding->>'name'=coalesce(old_ref->>'name',doc->>'bookName') end;

 return jsonb_build_object('status',case when eligible=0 then 'missing' when eligible>1 then 'ambiguous' else 'review' end,
  'id',case when eligible=1 then candidate end);
end $$;
revoke all on function public.propose_matn_source(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.propose_matn_source(uuid,jsonb,jsonb) to authenticated;

create function public.confirm_matn_source(target uuid,expected_binding jsonb,expected_metadata text,proposed jsonb,revision text,previous_revision text)
returns void language plpgsql security definer set search_path='' as $$
declare doc jsonb; c public.certificates; metadata text; old_ref jsonb; facts jsonb; prior jsonb;
begin
 select * into strict c from public.certificates where id=target and status='draft' for update;
 if not private.issuance_allowed() or not private.can_manage_issuer(c.issuer_id) then raise exception 'Issuer access required';end if;
 select s.body->'editor'->>'matnFormatting' into strict metadata from public.sanads s where s.id=c.sanad_id and s.issuer_id=c.issuer_id and s.body->'editor'->>'matnCode'=c.riwayah_code and exists(select 1 from public.certificate_subjects where code=c.riwayah_code and kind='matn') for share;
 if metadata is distinct from expected_metadata or c.draft->'matnSource' is distinct from expected_binding then raise exception 'Draft changed';end if;
 facts:=public.read_matn_source(c.issuer_id,proposed);
 if facts->>'revision' is distinct from revision then raise exception 'Source changed';end if;
 doc:=metadata::jsonb->'document';
 if nullif(btrim(doc->>'bookName'),'') is null or nullif(btrim(doc->>'sanad'),'') is null then raise exception 'Historical exception';end if;
 if coalesce(proposed->>'guestId','') is distinct from coalesce(nullif(c.draft->'editor'->>'additionalShaykh',''),nullif(doc->'sourceMatn'->>'guestId',''),'') then raise exception 'Certificate issuer mismatch';end if;
 old_ref:=coalesce(expected_binding,metadata::jsonb->'document'->'sourceMatn');
 if (old_ref ? 'issuerId' and old_ref->>'issuerId' is distinct from c.issuer_id::text)
  or (old_ref ? 'ownerId' and old_ref->>'ownerId' is distinct from proposed->>'ownerId')
  or (old_ref ? 'sourceType' and old_ref->>'sourceType' is distinct from proposed->>'sourceType')
 then raise exception 'Certificate source scope mismatch';end if;
 if proposed is distinct from facts->'document'->'sourceMatn' or proposed ? 'reviewSanadId' then raise exception 'Source identity mismatch';end if;
 if coalesce(old_ref->>'id','') !~ '^[0-9]*$' then
  prior:=public.read_matn_source(c.issuer_id,(proposed-'catalogId')||jsonb_build_object('id',old_ref->>'id'));
  if prior->>'revision' is distinct from previous_revision then raise exception 'Previous source changed';end if;
 end if;
 if (nullif(old_ref->>'catalogId','') is not null and old_ref->>'catalogId' is distinct from facts->'holding'->>'catalogId')
  or coalesce(prior->'holding'->>'catalogId',old_ref->>'catalogId','') is distinct from coalesce(facts->'holding'->>'catalogId','')
  or (nullif(facts->'holding'->>'catalogId','') is null and coalesce(prior->'holding'->>'name',doc->>'bookName') is distinct from facts->'holding'->>'name')
 then raise exception 'Select a holding for the same matn';end if;
 if coalesce(old_ref->>'guestId','')<>'' and proposed->>'guestId' is distinct from old_ref->>'guestId' then raise exception 'Additional issuer mismatch';end if;
 if coalesce(old_ref->>'id','') ~ '^[0-9]*$' then
  -- Keep the exact-match candidate set stable, including concurrent inserts.
  lock table public.workspace_records in share mode;
  if facts->'holding'->>'sanadText' is distinct from doc->>'sanad' then raise exception 'Historical text mismatch';end if;
  if public.propose_matn_source(c.issuer_id,proposed,doc)->>'id' is distinct from proposed->>'id' then raise exception 'Historical source requires a unique exact match';end if;
 end if;
 update public.certificates set draft=jsonb_set(draft,'{matnSource}',proposed) where id=c.id;
end $$;
revoke all on function public.confirm_matn_source(uuid,jsonb,text,jsonb,text,text) from public,anon;
grant execute on function public.confirm_matn_source(uuid,jsonb,text,jsonb,text,text) to authenticated;
-- A normal authenticated draft update can preserve the binding. Replacing it
-- goes through the validated, definer-owned confirmation procedure above.
create function private.guard_matn_binding() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user <> 'authenticated' then return new;end if;
 if tg_table_name='sanads' then
  if new.body->'editor' ? 'matnCode' or (tg_op='UPDATE' and (old.body->'editor' ? 'matnCode' or exists(
   select 1 from public.certificates c join public.certificate_subjects sub on sub.code=c.riwayah_code where c.sanad_id=old.id and sub.kind='matn')))
  then raise exception 'Use the reviewed Matn draft procedure';end if;
 elsif tg_op='INSERT' then
  if new.draft ? 'matnSource' or exists(select 1 from public.certificate_subjects where code=new.riwayah_code and kind='matn')
   or exists(select 1 from public.sanads s where s.id=new.sanad_id and s.body->'editor' ? 'matnCode')
  then raise exception 'Use the reviewed Matn draft procedure';end if;
 elsif old.draft->'matnSource' is distinct from new.draft->'matnSource' then raise exception 'Confirm the reviewed Matn source';
 elsif exists(select 1 from public.certificate_subjects where code in (old.riwayah_code,new.riwayah_code) and kind='matn')
  or exists(select 1 from public.sanads where id=new.sanad_id and body->'editor' ? 'matnCode') then
  if (old.id,old.sanad_id,old.issuer_id,old.riwayah_code,old.status,old.recipient_account_id) is distinct from
   (new.id,new.sanad_id,new.issuer_id,new.riwayah_code,new.status,new.recipient_account_id)
   or (old.draft-'editor'-'certificatePrintStyle'-'studentName') is distinct from (new.draft-'editor'-'certificatePrintStyle'-'studentName')
   or ((old.draft->'editor')-array['studentId','studentName','completionDate','notes','hijriDayOffset']) is distinct from
      ((new.draft->'editor')-array['studentId','studentName','completionDate','notes','hijriDayOffset'])
  then raise exception 'Matn draft identity is immutable';end if;
 end if;
 return new;
end $$;
create trigger guard_matn_binding before insert or update on public.certificates for each row execute function private.guard_matn_binding();
create trigger guard_matn_sanad before insert or update on public.sanads for each row execute function private.guard_matn_binding();
commit;
