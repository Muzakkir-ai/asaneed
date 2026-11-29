-- Scope-safe continuation saves. No data changes.
-- Keep the existing function signature and grants; enforce authorization in the RPC.
create or replace function public.save_builder_chain(record jsonb)
returns uuid
language plpgsql
set search_path to ''
as $function$
declare
 target uuid; ids uuid[]; s record; kinds text[]:='{}';
 previous public.builder_chains; scope text; legacy boolean:=false;
 linked boolean:=false; source jsonb; selected_source uuid; chosen_source uuid;
 rawi_name text; source_text text; rawi_prefix text; marker_pos integer;
 endpoint uuid; endpoint_count integer; suffix text; section_body text;
 parts text[]:=array[null::text,null::text,null::text]; idx integer;
 expected_text text;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator required'; end if;
 if record->>'kind'='route' then
  if record->>'id' is not null then
   select * into previous from public.builder_chains where id=(record->>'id')::uuid and kind='route' and not archived for update;
   if previous.id is null or previous.revision is distinct from (record->>'revision')::integer then raise exception 'This chain changed; reload before saving';end if;
  end if;
  scope:=coalesce(record->>'reading_scope',previous.reading_scope,'unspecified');
  if scope not in ('sughra','kubra','unspecified') then raise exception 'Invalid reading scope';end if;
  if previous.id is not null and previous.reading_scope<>'unspecified' and scope<>previous.reading_scope then raise exception 'Change reading scope in a separately reviewed correction';end if;
  linked:=coalesce(cardinality(previous.continuation_ids),0)>0;
  legacy:=previous.id is not null and previous.reading_scope<>'sughra' and not linked and btrim(coalesce(previous.continuation,''))<>'';
  if (legacy or linked) and (previous.book_id is distinct from (record->>'book_id')::uuid or previous.book_chain_id is distinct from (record->>'book_chain_id')::uuid or previous.qari_id is distinct from record->>'qari_id' or previous.rawi is distinct from record->>'rawi') then
   raise exception 'Review the saved continuation before changing its route identity';
  end if;
  if record->'continuation_ids' is not null and record->'continuation_ids'<>'null'::jsonb then
   select array_agg(value::uuid order by ord) into ids from jsonb_array_elements_text(record->'continuation_ids') with ordinality t(value,ord);
   if coalesce(cardinality(ids),0)<>3 or (select count(distinct id) from unnest(ids) id)<>3 then raise exception 'Select three continuation segments';end if;
  end if;
  if legacy then
   if ids is not null or record->>'kubra_source_id' is not null or scope is distinct from previous.reading_scope or record->>'continuation' is distinct from previous.continuation or coalesce((record->>'continuation_override')::boolean,false) is distinct from previous.continuation_override or coalesce((record->>'confirmed')::boolean,false) is distinct from previous.confirmed then
    raise exception 'Legacy continuation requires a separate reviewed correction';
   end if;
  else
   if scope='kubra' and coalesce((record->>'continuation_override')::boolean,false) then raise exception 'Kubra continuation requires an explicit source-backed selection';end if;
   if scope='unspecified' and ids is not null then raise exception 'Select the reading scope before linking a continuation';end if;
   if scope='kubra' and ids is null and (linked or btrim(coalesce(record->>'continuation',''))<>'' or coalesce((record->>'confirmed')::boolean,false) or record->>'kubra_source_id' is not null) then
    raise exception 'Select the explicit Kubra continuation source and all three approved sections';
   end if;
   if ids is not null then
    for s in select id,payload from public.workspace_records where kind='sanadSections' and id=any(ids) for share loop
     if coalesce(s.payload->>'ownerId','')<>'' or s.payload->'continuation'->>'status' is distinct from 'approved' or s.payload->'continuation'->>'version' is distinct from '1' or s.payload->'continuation'->>'qariId' is distinct from record->>'qari_id' or (s.payload->'continuation'->>'kind'='rawi' and s.payload->'continuation'->>'rawi' is distinct from record->>'rawi') then raise exception 'Continuation unavailable';end if;
     kinds:=array_append(kinds,s.payload->'continuation'->>'kind');
     if scope='kubra' then
      chosen_source:=nullif(s.payload->'sourceSelection'->>'id','')::uuid;
      source:=null;
      select payload into source from public.workspace_records where kind='sanadSections' and id=chosen_source and coalesce(payload->>'ownerId','')='' and (payload->'continuation' is null or payload->'continuation'='null'::jsonb) for share;
      section_body:=s.payload->>'body';
      if source is null or s.payload->>'sourceBody' is distinct from source->>'body' or btrim(coalesce(section_body,''))='' or private.sanad_utf16_selection(source->>'body',(s.payload->'sourceSelection'->>'start')::int,(s.payload->'sourceSelection'->>'end')::int) is distinct from section_body then
       raise exception 'Continuation source changed or is not explicitly reviewed';
      end if;
      idx:=case s.payload->'continuation'->>'kind' when 'rawi' then 1 when 'qari' then 2 when 'prophet' then 3 else null end;
      if idx is null then raise exception 'Invalid continuation kind';end if;
      parts[idx]:=regexp_replace(btrim(section_body),'^[،,.;؛[:space:]]+','','g');
      if idx=1 then
       selected_source:=nullif(record->>'kubra_source_id','')::uuid;
       if selected_source is null or selected_source<>chosen_source then raise exception 'Select the explicit Kubra continuation source';end if;
       if btrim(public.normalize_arabic(source->>'title')) is distinct from btrim(public.normalize_arabic('CHAIN:'||(record->>'qari_id')||':'||(record->>'rawi'))) or
        (select count(*) from public.workspace_records where kind='sanadSections' and coalesce(payload->>'ownerId','')='' and btrim(public.normalize_arabic(payload->>'title'))=btrim(public.normalize_arabic(source->>'title')))<>1 then raise exception 'Kubra source or rawi endpoint does not match';end if;
       source_text:=source->>'body';marker_pos:=strpos(source_text,'صاحب الرواية');
       if marker_pos=0 or strpos(substr(source_text,marker_pos+length('صاحب الرواية')),'صاحب الرواية')>0 then raise exception 'Invalid rawi source boundary';end if;
       suffix:=regexp_replace(substr(source_text,marker_pos+length('صاحب الرواية')),'^[،,.;؛[:space:]]+','','g');
       if suffix not like 'عن %' or strpos(suffix,'صاحب القراءة')=0 or parts[1] is distinct from suffix then raise exception 'Select only the complete post-rawi suffix';end if;
       rawi_prefix:=btrim(public.normalize_arabic(substr(source_text,1,marker_pos-1)));
       rawi_name:=btrim(regexp_replace(regexp_replace(rawi_prefix,'^.*،',''),'^.*?(عن |علي )',''));
       rawi_name:=btrim(regexp_replace(rawi_name,'^(الامام[[:space:]]+|امام (المدينة|البصرة|الكوفة|مكة)[[:space:]]*)',''));
       if rawi_name='' then raise exception 'Kubra source or rawi endpoint does not match';end if;
       select count(*),(array_agg(p.id))[1] into endpoint_count,endpoint from public.builder_people p where not p.archived and
        (btrim(public.normalize_arabic(p.name))=rawi_name or exists(select 1 from jsonb_array_elements(coalesce(p.aliases,'[]'::jsonb)) a where btrim(public.normalize_arabic(a->>'name'))=rawi_name));
       if endpoint_count<>1 or jsonb_array_length(record->'branches')=0 or exists(select 1 from jsonb_array_elements(record->'branches') b where b->-1->>'person_id' is distinct from endpoint::text) then raise exception 'Kubra source or rawi endpoint does not match';end if;
      end if;
     end if;
    end loop;
    if not (kinds @> array['rawi','qari','prophet'] and cardinality(kinds)=3) then raise exception 'Incomplete continuation';end if;
    if scope='kubra' then
     expected_text:=regexp_replace(parts[1],'[.،؛[:space:]]+$','','g')||'، '||regexp_replace(parts[2],'[.،؛[:space:]]+$','','g')||'. '||btrim(parts[3]);
     -- Same punctuation normalization used by the application; source slices themselves remain exact.
     expected_text:=regexp_replace(expected_text,'ا[ً-ٰٟ]*ل[ً-ٰٟ]*ل[ً-ٰٟ]*ه[ً-ٰٟ]*(?![[:alpha:]ً-ٰٟ])','الله','g');
     expected_text:=regexp_replace(expected_text,'(صاحب القراءة)[[:blank:]]*[.۔]+','\1','g');
     expected_text:=regexp_replace(expected_text,'([.۔])[[:space:]]*[،,]+[[:space:]]*','\1 ','g');
     expected_text:=regexp_replace(expected_text,'[،,][[:space:]]*([.۔])','\1','g');
     expected_text:=regexp_replace(expected_text,'([،,])[[:space:]]*[،,]+','\1','g');
     if record->>'continuation' is distinct from expected_text then raise exception 'Continuation text does not match approved sections';end if;
    end if;
   elsif coalesce((record->>'confirmed')::boolean,false) and (not coalesce((record->>'continuation_override')::boolean,false) or length(coalesce(record->>'continuation',''))<80) then
    raise exception 'Approved continuation or reviewed override required';
   end if;
  end if;
  record:=record||jsonb_build_object('reading_scope',scope);
 end if;
 target:=private.save_builder_chain(record||jsonb_build_object('confirmed',false));
 update public.builder_chains set continuation_ids=ids,continuation_override=coalesce((record->>'continuation_override')::boolean,false),confirmed=coalesce((record->>'confirmed')::boolean,false) where id=target;
 return target;
end
$function$;
