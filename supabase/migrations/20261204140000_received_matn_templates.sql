begin;

-- One original import per recipient and certificate. Deliberate copies retain
-- provenance but never carry the original operation marker.
create unique index matn_original_import_once on public.workspace_records
 ((payload->'receivedMatnOrigin'->>'importingAccountId'),(payload->'receivedMatnOrigin'->>'sourceCertificateId'))
 where kind='mutoonHoldings' and payload ? 'receivedMatnImport';

create function private.guard_received_matn() returns trigger language plpgsql set search_path='' as $$
declare source public.workspace_records;
begin
 if tg_op<>'INSERT' and old.kind='mutoonHoldings' and old.payload ? 'receivedMatnOrigin' then
  if tg_op='DELETE' then raise exception 'Archive the imported holding';end if;
  if (new.id,new.kind,new.payload->'ownerId',new.payload->'receivedMatnOrigin',new.payload->'receivedMatnImport',new.payload->'catalogId')
   is distinct from (old.id,old.kind,old.payload->'ownerId',old.payload->'receivedMatnOrigin',old.payload->'receivedMatnImport',old.payload->'catalogId')
  then raise exception 'Historical provenance is immutable';end if;
 elsif tg_op<>'DELETE' and new.kind='mutoonHoldings' then
  if current_user='authenticated' and new.payload ?| array['receivedMatnImport','receivedMatnOrigin'] then raise exception 'Confirm the received certificate';end if;
  if new.payload ? 'copyFromHoldingId' then
   if tg_op<>'INSERT' or new.payload->>'ownerId' is distinct from auth.uid()::text then raise exception 'Invalid holding copy';end if;
   select * into strict source from public.workspace_records where kind='mutoonHoldings' and id=(new.payload->>'copyFromHoldingId')::uuid and payload->>'ownerId'=auth.uid()::text for share;
   if new.payload->'catalogId' is distinct from source.payload->'catalogId' then raise exception 'Copy catalog mismatch';end if;
   new.payload:=new.payload-'copyFromHoldingId';
   if source.payload ? 'receivedMatnOrigin' then new.payload:=new.payload||jsonb_build_object('receivedMatnOrigin',source.payload->'receivedMatnOrigin');end if;
  end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
create trigger guard_received_matn before insert or update or delete on public.workspace_records for each row execute function private.guard_received_matn();

create function public.received_matn(target uuid,review_hash text default null,review_revision text default null,
 derivative text default null,holding_label text default null,confirmed boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor public.accounts; cert public.certificates; snapshot jsonb; fmt jsonb; doc jsonb; catalog public.matn_catalog;
 teacher text; original text; proposed text; book text; catalog_key text; hash text; revision text; issue text;
 result jsonb; existing uuid; holding uuid; origin jsonb; label text; catalog_status text; at_time timestamptz:=now();
begin
 if confirmed is null then raise exception 'يلزم تأكيد صريح للاستيراد';end if;
 select * into strict actor from public.accounts where auth_user_id=auth.uid() and active and can_issue and role in ('admin','shaykh') for share;
 select * into cert from public.certificates where id=target and status='finalized' for share;
 if not found or coalesce(cert.recipient_account_id,(select account_id from public.student_accounts where student_id=cert.student_id for share)) is distinct from actor.id then
  raise exception 'اختر شهادة نهائية مستلمة في حسابك' using errcode='42501';end if;
 if not exists(select 1 from public.certificate_subjects where code=cert.riwayah_code and kind='matn') then raise exception 'الشهادة ليست شهادة متن';end if;
 select content into snapshot from public.certificate_snapshots where certificate_id=cert.id for share;
 begin
  fmt:=(snapshot->>'formatting')::jsonb; doc:=fmt->'matnDocument';
  teacher:=coalesce(nullif(btrim(fmt->>'issuerDisplayName'),''),nullif(btrim(fmt->'footerProfile'->>'printedName'),''));
  original:=doc->>'sanad';book:=doc->>'bookName';catalog_key:=doc->'sourceMatn'->>'catalogId';
  if jsonb_typeof(doc)='object' then
   perform private.matn_formats((doc->'formats')::text),private.matn_formats((doc->'introFormats')::text),private.matn_formats((doc->'endFormats')::text);
  end if;
  if teacher is null or doc->'sourceReviewRequired'='true' or exists(select 1 from unnest(array['intro','end','wording']) k where doc ? k and jsonb_typeof(doc->k)<>'string')
   or (nullif(doc->'heading','null') is not null and private.matn_heading_valid(doc->'heading') is not true) or (fmt->'matnApproval' ? 'studentId' and fmt->'matnApproval'->>'studentId' is distinct from cert.student_id::text)
   or (jsonb_typeof(fmt->'issuerDisplayName') not in ('null','string')) or (jsonb_typeof(fmt->'footerProfile'->'printedName') not in ('null','string'))
   or nullif(btrim(original),'') is null or nullif(btrim(book),'') is null
   or jsonb_typeof(doc->'sanad') is distinct from 'string' or jsonb_typeof(doc->'bookName') is distinct from 'string'
   or length(original)>60000 or length(book)>200 or length(teacher)>240
   or snapshot->>'chain' is distinct from private.matn_chain(doc) or snapshot->>'heading' is distinct from 'إجازة في '||btrim(book)
   or doc->'sourceMatn'->>'issuerId'<>cert.issuer_id::text or nullif(doc->'sourceMatn'->>'guestId','')<>cert.issuer_id::text then
   issue:='تعذّر توثيق اسم المجيز أو فصل السند عن وثيقة الشهادة';
  elsif nullif(catalog_key,'') is null then issue:='هوية المتن في الفهرس غير محفوظة';
  else
   select * into catalog from public.matn_catalog where id=catalog_key::uuid for share;
   if not found then issue:='مرجع الفهرس التاريخي غير متاح';end if;
  end if;
  if issue is null then
   -- Only a separated, third-person transmission clause can be prefixed
   -- without attributing the issuer's first-person statements to the recipient.
   proposed:=regexp_replace(btrim(original),'^كما أخذته[[:space:]]+','');
   if exists(select 1 from unnest(array[doc->>'intro',doc->>'wording',doc->>'end']) section where length(btrim(section))>=8 and strpos(original,section)>0)
    or proposed ~ '[{}【】…]|[.][.][.]|(^|[[:space:]،])(قرأت|أخبرني|تلقيت|أجازني)([[:space:]،]|$)' or proposed ~* '\m(mu[jg]aaz|mujeez)\M' or proposed !~ '^عن[[:space:]]+[^[:space:]]' then issue:='صيغة نقل السند تحتاج إلى مراجعة علمية';
   elsif starts_with(proposed,'عن الشيخ '||teacher||'،') or starts_with(proposed,'عن '||teacher||'،') then proposed:='كما أخذته '||proposed;
   elsif strpos(public.normalize_arabic(proposed),public.normalize_arabic(teacher))>0 then issue:='موضع اسم المجيز في السند يحتاج إلى مراجعة';
   else proposed:='كما أخذته عن الشيخ '||teacher||'، '||proposed;end if;
  end if;
 exception when data_exception or raise_exception then issue:='وثيقة تاريخية غير منتظمة';end;
 if issue is not null then
  if confirmed then raise exception 'تحتاج الشهادة إلى مراجعة علمية';end if;
  return jsonb_build_object('status','review','warning',issue,'heading',coalesce(book,''),'teacherName',coalesce(teacher,''),'original',coalesce(original,''),'personalChain','','registrationNumber',cert.registration_number,'holdingId','','created',false);
 end if;
 hash:=encode(sha256(convert_to(((snapshot-'formatting')||jsonb_build_object('formatting',fmt))::text,'UTF8')),'hex');
 catalog_status:=catalog.status;
 revision:=encode(sha256(convert_to(jsonb_build_array(target,actor.id,hash,cert.registration_number,cert.issuer_id,catalog.id,catalog.title,catalog.category,catalog_status,proposed)::text,'UTF8')),'hex');
 label:=left('عن '||teacher,120);
 result:=jsonb_build_object('status','ready','original',original,'personalChain',proposed,'teacherName',teacher,'heading',book,'catalogId',catalog.id,'catalogTitle',case when catalog_status='published' then catalog.title else book end,'label',label,
  'registrationNumber',cert.registration_number,'snapshotHash',hash,'reviewRevision',revision,'warning',case when catalog_status='published' then '' else 'المتن غير منشور؛ لا يتاح الإصدار من هذا السند' end,'holdingId','','created',false);
 if confirmed then
  if review_hash is distinct from hash then raise exception 'تغيّرت نسخة الشهادة';end if;
  perform pg_advisory_xact_lock(hashtextextended(actor.id::text||target::text,0));
 end if;
 select id into existing from public.workspace_records where kind='mutoonHoldings' and payload ? 'receivedMatnImport'
  and payload->'receivedMatnOrigin'->>'importingAccountId'=actor.id::text and payload->'receivedMatnOrigin'->>'sourceCertificateId'=target::text;
 if existing is not null then return result||jsonb_build_object('holdingId',existing);end if;
 if not confirmed then return result;end if;
 if review_revision is distinct from revision or nullif(btrim(derivative),'') is null or length(derivative)>60000 or length(holding_label)>120 then raise exception 'راجع السند المقترح قبل الحفظ';end if;
 origin:=jsonb_strip_nulls(jsonb_build_object('sourceCertificateId',target,'sourceSnapshotHash',hash,'sourceRegistrationNumber',cert.registration_number,'sourceTeacherName',teacher,'sourceIssuerId',cert.issuer_id,
  'importedAt',at_time,'importingAccountId',actor.id,'originalCatalogId',catalog.id,'originalTitle',book,'author',coalesce(doc->'author',doc->'bookAuthor')));
 insert into public.workspace_records(kind,payload) values('mutoonHoldings',jsonb_build_object('ownerId',auth.uid(),'name',book,'category',case when catalog_status='published' then catalog.category else coalesce(nullif(doc->>'category',''),'أخرى') end,'catalogId',catalog.id,'label',coalesce(holding_label,label),
  'teacher',teacher,'sanadText',derivative,'wordingText','','sanadFormatting','[]','createdAtText',at_time,'modifiedAt',at_time,'receivedMatnImport',true,'receivedMatnOrigin',origin))
 returning id into holding;
 return result||jsonb_build_object('holdingId',holding,'created',true);
end $$;
revoke all on function public.received_matn(uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.received_matn(uuid,text,text,text,text,boolean) to authenticated;

-- Missing status is the pre-publication-schema representation. Explicit null,
-- malformed status and archived rows are never eligible for new certificates.
create function private.matn_template_published(p jsonb) returns boolean language sql immutable set search_path='' as $$
 select not p ? 'status' or p->'status'='"published"'::jsonb;
$$;
create function private.validate_matn_template(p jsonb) returns void language plpgsql immutable set search_path='' as $$
declare body text:=p->>'body'; spans jsonb; f jsonb; boundaries int[]; lo int; hi int;
begin
 if (p ? 'reusable' and jsonb_typeof(p->'reusable')<>'boolean') or (p ? 'ownerId' and jsonb_typeof(p->'ownerId') not in ('string','null')) then raise exception 'بيانات إتاحة النموذج غير صالحة';end if;
 if jsonb_typeof(p->'name') is distinct from 'string' or nullif(btrim(p->>'name'),'') is null or length(p->>'name')>150
  or coalesce(p->>'kind','') not in ('introduction','conclusion','wording') or jsonb_typeof(p->'body') is distinct from 'string'
  or nullif(btrim(body),'') is null or length(body)>30000 then raise exception 'أكمل اسم النموذج ونوعه ونصه';end if;
 if regexp_replace(body,'[{][{][[:space:]]*(mujaaz|mujeez|kitab_name|اسم الطالب|الطالب|المجاز|اسم الشيخ|الشيخ|المجيز|اسم المتن|المتن)[[:space:]]*[}][}]','','g') ~ '[{}]'
  then raise exception 'رمز استبدال غير مدعوم';end if;
 if p ? 'formatting' and jsonb_typeof(p->'formatting')<>'string' then raise exception 'تنسيق غير صالح';end if;
 spans:=private.matn_formats(p->>'formatting');
 if jsonb_array_length(spans)>1000 then raise exception 'تنسيق طويل جدًا';end if;
 -- JavaScript selection ranges use UTF-16 units. PostgreSQL substring uses code points.
 if body ~ '[𐀀-􏿿]' and jsonb_array_length(spans)>0 then
  select array[0]||array_agg(units::int order by n) into boundaries from
   (select n,sum(case when octet_length(ch)=4 then 2 else 1 end) over(order by n) units from regexp_split_to_table(body,'') with ordinality c(ch,n)) chars;
 end if;
 for f in select value from jsonb_array_elements(spans) loop
  lo:=(f->>'start')::int;hi:=(f->>'end')::int;
  if boundaries is not null then lo:=array_position(boundaries,lo)-1;hi:=array_position(boundaries,hi)-1;end if;
  if lo is null or hi is null or hi>length(body) or substring(body from lo+1 for hi-lo) is distinct from f->>'text'
   or f-array['text','start','end','bold','center','indent','target','preset','font','color','alignment','lastLineAlignment','sizePt','sizePercent','lineSpacing','paragraphSpacing','firstLineIndent']<>'{}'
   or (f ? 'font' and coalesce(f->>'font','') not in ('KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','Amiri'))
   or (f ? 'color' and coalesce(f->>'color','') not in ('primary','secondary','default'))
   or (f ? 'alignment' and coalesce(f->>'alignment','') not in ('right','center','justify'))
   or (f ? 'target' and coalesce(f->>'target','') not in ('sanad','wording'))
   or (f ? 'lastLineAlignment' and coalesce(f->>'lastLineAlignment','') not in ('right','center'))
   or (f ? 'preset' and (jsonb_typeof(f->'preset')<>'string' or length(f->>'preset')>100))
   or private.matn_numeric_fields(f-array['text','start','end','bold','center','indent','target','preset','font','color','alignment','lastLineAlignment'],
   '{"sizePt":[1,120],"sizePercent":[10,300],"lineSpacing":[0.5,5],"paragraphSpacing":[0,60],"firstLineIndent":[0,60]}') is not true then raise exception 'تنسيق النص لا يطابق مواضع الحروف';end if;
 end loop;
end $$;

create function private.guard_matn_template() returns trigger language plpgsql set search_path='' as $$
declare p jsonb; owner_id text;
begin
 if tg_op<>'INSERT' and old.kind='mutoonTextTemplates' then
  if tg_op='DELETE' then raise exception 'Archive the template';end if;
  if (new.kind,new.id,coalesce(new.payload->>'ownerId',''),new.payload->>'kind') is distinct from
   (old.kind,old.id,coalesce(old.payload->>'ownerId',''),old.payload->>'kind') then raise exception 'Template identity is immutable';end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 if new.kind<>'mutoonTextTemplates' then return new;end if;
 -- Trusted historical restore must replay the original revision, timestamp
 -- and legacy representation exactly. The public editor writes as authenticated.
 if current_user<>'authenticated' then return new;end if;
 p:=new.payload;owner_id:=p->>'ownerId';
 if current_user='authenticated' then
  if not private.is_staff() or (case when owner_id='' then not private.is_admin() else owner_id is distinct from auth.uid()::text or not private.issuance_allowed() end) then raise exception 'Template owner required';end if;
  if tg_op='UPDATE' and (old.kind<>'mutoonTextTemplates' or p->>'expectedRevision' is distinct from coalesce(old.payload->>'revision','legacy')) then raise exception 'تغيّر النموذج؛ أعد فتحه للمراجعة';end if;
  if tg_op='UPDATE' and (coalesce(old.payload->>'status','published'),coalesce(old.payload->>'reusable','false')) is distinct from
    (p->>'status',coalesce(p->>'reusable','false')) and p->'expectedUsage' is distinct from public.matn_template_usage(old.id)
  then raise exception 'راجع مواضع استخدام النموذج قبل تغيير إتاحته';end if;
 end if;
 if coalesce(p->>'status','') not in ('draft','published','archived') or (p ? 'reusable' and jsonb_typeof(p->'reusable')<>'boolean') then raise exception 'حالة نشر غير صالحة';end if;
 perform private.validate_matn_template(p);
 new.payload:=(p-'expectedRevision'-'expectedUsage')||jsonb_build_object('revision',gen_random_uuid(),'createdAt',case when tg_op='UPDATE' then old.created_at else now() end,'modifiedAt',now());
 return new;
end $$;
create trigger guard_matn_template before insert or update or delete on public.workspace_records for each row execute function private.guard_matn_template();

create policy matn_template_scope on public.workspace_records as restrictive for select to authenticated using(
 kind<>'mutoonTextTemplates' or (private.is_staff() and (payload->>'ownerId'=auth.uid()::text
 or (coalesce(payload->>'ownerId','')='' and private.is_admin())
 or (private.matn_template_published(payload) and (coalesce(payload->>'ownerId','')='' or payload->'reusable'='true')))));

-- Keep one authoritative source assembler. Install the extra availability and
-- rich-text checks immediately after its existing locked, scoped template lookup.
do $$
declare definition text:=pg_get_functiondef('public.read_matn_source(uuid,jsonb)'::regprocedure);
 anchor text:='   if (template_id=holding->>';
begin
 if strpos(definition,anchor)=0 then raise exception 'Unknown source resolver';end if;
 if strpos(definition,' return jsonb_build_object(''document'',doc,')=0 then raise exception 'Unknown Matn document';end if;
 definition:=replace(definition,' return jsonb_build_object(''document'',doc,',E' if nullif(catalog->>''author'','''') is not null then doc:=doc||jsonb_build_object(''author'',catalog->>''author'');end if;\n return jsonb_build_object(''document'',doc,');
 execute replace(definition,anchor,E'   if private.matn_template_published(template) is not true then raise exception ''النموذج غير متاح؛ راجع المقدمة أو الخاتمة المرتبطة'';end if;\n   perform private.validate_matn_template(template);\n'||anchor);
end $$;

create function private.parse_matn_json(raw text) returns jsonb language plpgsql immutable set search_path='' as $$
begin return raw::jsonb;exception when invalid_text_representation then return null;end $$;

create function public.matn_template_usage(template_id uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare key text:=template_id::text; result jsonb;
begin
 if not private.is_staff() or not exists(select 1 from public.workspace_records where kind='mutoonTextTemplates' and id=template_id) then raise exception 'النموذج غير متاح';end if;
 -- Invoker RLS scopes every count. Only counts leave this function.
 with drafts as (select c.draft,s.body,c.id from public.certificates c join public.sanads s on s.id=c.sanad_id where c.status='draft'),
 refs as (select coalesce(draft->'matnSource',private.parse_matn_json(body->'editor'->>'matnFormatting')->'document'->'sourceMatn') ref from drafts),
 holdings as (select id::text id,payload p,payload->>'ownerId' owner_id,'' guest_id from public.workspace_records where kind='mutoonHoldings'
 union all select h->>'id',h,'',payload->>'shaykhId' from public.workspace_records cross join lateral jsonb_array_elements(
 case when kind='additionalShaykhExtensions' and jsonb_typeof(private.parse_matn_json(payload->>'mutoonJson'))='array' then private.parse_matn_json(payload->>'mutoonJson') else '[]'::jsonb end) h),
 used as (select * from holdings where key in (p->>'introductionId',p->>'conclusionId'))
 select jsonb_build_object('personal',(select count(*) from used where guest_id=''),'additional',(select count(*) from used where guest_id<>''),
 'catalog',(select count(*) from public.matn_catalog where template_id=any(template_ids)),
 'drafts',(select count(*) from refs where key in (ref->>'introductionId',ref->>'conclusionId') or exists(select 1 from used h where h.id=ref->>'id' and
  (h.guest_id<>'' and h.guest_id=ref->>'guestId' or h.guest_id='' and h.owner_id=ref->>'ownerId'))),
 'historical',(select count(*) from public.certificate_snapshots s where key in (private.parse_matn_json(s.content->>'formatting')->'matnDocument'->'sourceMatn'->>'introductionId',
 private.parse_matn_json(s.content->>'formatting')->'matnDocument'->'sourceMatn'->>'conclusionId'))) into result;
 return result;
end $$;
revoke all on function public.matn_template_usage(uuid) from public,anon;
grant execute on function public.matn_template_usage(uuid) to authenticated;

-- Preserve only changed template references. Store no certificate text or recipient names.
create table private.matn_template_link_changes(
 id bigint generated always as identity primary key, changed_at timestamptz not null default now(),
 actor uuid, source_kind text not null, source_id uuid not null, before_links jsonb not null, after_links jsonb not null
);
alter table private.matn_template_link_changes enable row level security;
revoke all on private.matn_template_link_changes from public,anon,authenticated;
create function private.matn_holding_links(k text,p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when k='mutoonHoldings' then jsonb_strip_nulls(jsonb_build_object('introduction',nullif(p->>'introductionId',''),'conclusion',nullif(p->>'conclusionId','')))
 else (select coalesce(jsonb_object_agg(h->>'id',links),'{}') from jsonb_array_elements(case when jsonb_typeof(private.parse_matn_json(p->>'mutoonJson'))='array' then private.parse_matn_json(p->>'mutoonJson') else '[]'::jsonb end) h
 cross join lateral (select jsonb_strip_nulls(jsonb_build_object('introduction',nullif(h->>'introductionId',''),'conclusion',nullif(h->>'conclusionId',''))) links) ref where h->>'id' is not null and links<>'{}') end;
$$;
-- Validate changed selections only. A now-unavailable prior template can
-- still be explicitly replaced or removed without republishing it.
create function private.check_matn_holding_links() returns trigger language plpgsql security definer set search_path='' as $$
declare old_links jsonb:='{}'; links jsonb; owner_id text; h record; slot record; template jsonb;
begin
 if auth.uid() is null then return new;end if;
 if tg_op='UPDATE' then old_links:=private.matn_holding_links(old.kind,old.payload);end if;
 links:=private.matn_holding_links(new.kind,new.payload);
 if old_links=links then return new;end if;
 if new.kind='mutoonHoldings' then
  owner_id:=new.payload->>'ownerId';old_links:=jsonb_build_object(new.id::text,old_links);links:=jsonb_build_object(new.id::text,links);
 else owner_id:=auth.uid()::text;end if;
 for h in select * from jsonb_each(links) loop
  for slot in select * from jsonb_each_text(h.value) loop
   if old_links->h.key->>slot.key is not distinct from slot.value then continue;end if;
   select w.payload into template from public.workspace_records w where w.kind='mutoonTextTemplates' and w.id=slot.value::uuid
    and w.payload->>'kind'=slot.key and private.matn_template_published(w.payload) and
    (coalesce(w.payload->>'ownerId','')='' or w.payload->>'ownerId'=owner_id or w.payload->'reusable'='true') for share;
   if template is null then raise exception 'النموذج غير متاح؛ اختر نموذجًا منشورًا من النوع الصحيح';end if;
   perform private.validate_matn_template(template);
  end loop;
 end loop;
 return new;
end $$;
create trigger check_matn_holding_links before insert or update on public.workspace_records for each row
 when (new.kind in ('mutoonHoldings','additionalShaykhExtensions')) execute function private.check_matn_holding_links();

create function private.record_matn_template_links() returns trigger language plpgsql security definer set search_path='' as $$
declare prior jsonb; next_links jsonb; source_kind text;
begin
 if tg_table_name='matn_catalog' then
  source_kind:='catalog';prior:=to_jsonb(old.template_ids);next_links:=to_jsonb(new.template_ids);
 else source_kind:=new.kind;prior:=private.matn_holding_links(old.kind,old.payload);next_links:=private.matn_holding_links(new.kind,new.payload);end if;
 if prior is distinct from next_links then
  insert into private.matn_template_link_changes(actor,source_kind,source_id,before_links,after_links) values(auth.uid(),source_kind,new.id,prior,next_links);
 end if;
 return new;
end $$;
create trigger record_matn_holding_links after update on public.workspace_records for each row
 when (new.kind in ('mutoonHoldings','additionalShaykhExtensions')) execute function private.record_matn_template_links();
create trigger record_catalog_template_links after update of template_ids on public.matn_catalog for each row execute function private.record_matn_template_links();

create function private.check_matn_catalog_templates() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and new.template_ids is not distinct from old.template_ids then return new;end if;
 if exists(select 1 from unnest(new.template_ids) t where not exists(select 1 from public.workspace_records w
  where w.kind='mutoonTextTemplates' and w.id=t and coalesce(w.payload->>'ownerId','')='' and private.matn_template_published(w.payload))) then raise exception 'اختر نموذجًا مشتركًا منشورًا';end if;
 return new;
end $$;
create trigger check_catalog_template_links before insert or update of template_ids on public.matn_catalog for each row execute function private.check_matn_catalog_templates();

revoke all on function private.guard_received_matn(),private.guard_matn_template(),private.matn_holding_links(text,jsonb),
 private.check_matn_holding_links(),private.record_matn_template_links(),private.check_matn_catalog_templates() from public,anon,authenticated;
revoke all on function private.matn_template_published(jsonb),private.validate_matn_template(jsonb),private.parse_matn_json(text) from public,anon;
grant execute on function private.matn_template_published(jsonb),private.validate_matn_template(jsonb),private.parse_matn_json(text) to authenticated;
commit;
