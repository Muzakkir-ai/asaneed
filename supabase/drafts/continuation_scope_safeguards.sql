-- Protect existing confirmed Kubra prose and require source-backed explicit associations.
-- No stored rows are migrated. Existing RLS and actor/revision checks remain in force.
create or replace function private.assert_kubra_continuation_sources(route jsonb, ids uuid[])
returns uuid language plpgsql set search_path to '' as $$
declare part record; source jsonb; selection jsonb; rawi_source uuid; original text; suffix text; role_clause text; endpoint uuid; found integer; marker constant text := 'صاحب الرواية'; branches jsonb; rawi_text text; qari_text text; prophet_text text; composed text;
begin
 if cardinality(ids) is distinct from 3 then raise exception 'Select three continuation segments'; end if;
 for part in select id,payload from public.workspace_records where kind='sanadSections' and id=any(ids) for share loop
  if part.payload->'continuation'->>'version' is distinct from '1' then raise exception 'Kubra continuation version unavailable';end if;
  selection:=part.payload->'sourceSelection';
  if jsonb_typeof(selection) is distinct from 'object' then raise exception 'Kubra continuation requires exact source evidence'; end if;
  select payload into source from public.workspace_records where kind='sanadSections' and id=(selection->>'id')::uuid and coalesce(payload->>'ownerId','')='' and payload->'continuation' is null for share;
  original:=source->>'body';
  if original is null or part.payload->>'sourceBody' is distinct from original
    or private.sanad_utf16_selection(original,(selection->>'start')::integer,(selection->>'end')::integer) is distinct from part.payload->>'body'
  then raise exception 'Kubra source changed; review again'; end if;
  if part.payload->'continuation'->>'kind'='qari' then qari_text:=part.payload->>'body'; elsif part.payload->'continuation'->>'kind'='prophet' then prophet_text:=part.payload->>'body';end if;
  if part.payload->'continuation'->>'kind'='rawi' then
   rawi_text:=part.payload->>'body';
   rawi_source:=(selection->>'id')::uuid;
   if public.normalize_arabic(source->>'title') is distinct from public.normalize_arabic('CHAIN:'||(route->>'qari_id')||':'||(route->>'rawi')) then raise exception 'Kubra rawi source mismatch'; end if;
   if (select count(*) from public.workspace_records w where w.kind='sanadSections' and coalesce(w.payload->>'ownerId','')='' and w.payload->'continuation' is null and public.normalize_arabic(w.payload->>'title')=public.normalize_arabic(source->>'title'))<>1 then raise exception 'Ambiguous Kubra source'; end if;
   if strpos(original,marker)=0 or strpos(substr(original,strpos(original,marker)+length(marker)),marker)>0 then raise exception 'Kubra rawi boundary unavailable'; end if;
   suffix:=regexp_replace(substr(original,strpos(original,marker)+length(marker)),'^[[:space:]،,؛.]+','');
   if suffix !~ '^عن[[:space:]]' or strpos(suffix,'صاحب القراءة')=0 or regexp_replace(part.payload->>'body','^[[:space:]،,؛.]+','') is distinct from suffix then raise exception 'Kubra selection must be the exact post-rawi suffix'; end if;
   role_clause:=trim(public.normalize_arabic(substring(left(original,strpos(original,marker)-1) from '[^،]+$')));
   role_clause:=trim(regexp_replace(role_clause,'^عن[[:space:]]+(الامام[[:space:]]+|امام (المدينة|البصرة|الكوفة|مكة)[[:space:]]+)?',''));
   select count(*),(array_agg(p.id))[1] into found,endpoint from public.builder_people p where not p.archived and (trim(public.normalize_arabic(p.name))=role_clause or exists(select 1 from jsonb_array_elements(coalesce(p.aliases,'[]'::jsonb)) a where trim(public.normalize_arabic(a->>'name'))=role_clause));
   if found<>1 then raise exception 'Kubra rawi identity unavailable'; end if;
   branches:=route->'branches';
   if jsonb_typeof(branches) is distinct from 'array' or jsonb_array_length(branches)=0 or exists(select 1 from jsonb_array_elements(branches) b where jsonb_typeof(b) is distinct from 'array' or (b->-1->>'person_id') is distinct from endpoint::text) then raise exception 'Kubra rawi endpoint mismatch'; end if;
  end if;
 end loop;
 if rawi_source is null or qari_text is null or prophet_text is null then raise exception 'Kubra rawi source required'; end if;
 -- Match composeSanadSegments punctuation while retaining exact selected source bodies.
 rawi_text:=regexp_replace(rawi_text,'^[،,.؛;[:space:]]+','');
 qari_text:=regexp_replace(qari_text,'^[،,.؛;[:space:]]+','');
 prophet_text:=regexp_replace(regexp_replace(prophet_text,'^[،,.؛;[:space:]]+',''),'[[:space:]]+$','');
 composed:=regexp_replace(rawi_text,'[.،؛[:space:]]+$','')||'، '||regexp_replace(qari_text,'[.،؛[:space:]]+$','')||'. '||prophet_text;
 composed:=regexp_replace(composed,'ا[ً-ٰٟ]*ل[ً-ٰٟ]*ل[ً-ٰٟ]*ه[ً-ٰٟ]*(?![[:alpha:]ً-ٰٟ])','الله','g');
 composed:=regexp_replace(composed,'(ص[ً-ٰٟ]*ا[ً-ٰٟ]*ح[ً-ٰٟ]*ب[ً-ٰٟ]*[[:space:]]+ا[ً-ٰٟ]*ل[ً-ٰٟ]*ق[ً-ٰٟ]*ر[ً-ٰٟ]*ا[ً-ٰٟ]*ء[ً-ٰٟ]*ة[ً-ٰٟ]*)[ \t]*[.۔]+','\1','g');
 composed:=regexp_replace(composed,'([.۔])[[:space:]]*[،,]+[[:space:]]*','\1 ','g');
 composed:=regexp_replace(composed,'[،,][[:space:]]*([.۔])','\1','g');
 composed:=regexp_replace(composed,'([،,])[[:space:]]*[،,]+','\1','g');
 if route->>'continuation' is distinct from composed then raise exception 'Kubra continuation text must match selected exact sources';end if;
 return rawi_source;
end $$;
revoke all on function private.assert_kubra_continuation_sources(jsonb,uuid[]) from public,anon;
grant execute on function private.assert_kubra_continuation_sources(jsonb,uuid[]) to authenticated;
-- Pure UTF-16 slice function, needed by the security-invoker validator.
grant execute on function private.sanad_utf16_selection(text,integer,integer) to authenticated;

create or replace function public.save_builder_chain(record jsonb)
returns uuid language plpgsql set search_path to '' as $$
declare target uuid; ids uuid[]; s record; kinds text[]:='{}'; prior public.builder_chains; effective_scope text; source_id uuid;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator required';end if;
 if record->>'id' is not null then
  select * into prior from public.builder_chains where id=(record->>'id')::uuid for update;
  if prior.id is null or prior.kind is distinct from record->>'kind' or prior.revision is distinct from (record->>'revision')::integer then raise exception 'This chain changed; reload before saving';end if;
 end if;
 effective_scope:=coalesce(record->>'reading_scope',prior.reading_scope,'unspecified');
 if record->>'kind'='route' then
  if prior.reading_scope='kubra' and prior.confirmed and prior.continuation_ids is null and length(prior.continuation)>0 then
   if effective_scope is distinct from prior.reading_scope or record->>'qari_id' is distinct from prior.qari_id or record->>'rawi' is distinct from prior.rawi or (record->>'book_id')::uuid is distinct from prior.book_id or (record->>'book_chain_id')::uuid is distinct from prior.book_chain_id or coalesce(record->>'continuation','') is distinct from prior.continuation or (record->'continuation_ids' is not null and record->'continuation_ids'<>'null'::jsonb) or coalesce((record->>'continuation_override')::boolean,false) is distinct from prior.continuation_override or not coalesce((record->>'confirmed')::boolean,false) then raise exception 'Preserve confirmed legacy Kubra continuation';end if;
   return private.save_builder_chain(record||jsonb_build_object('reading_scope',effective_scope));
  end if;
  if prior.id is not null and effective_scope is distinct from prior.reading_scope and (effective_scope='kubra' or prior.reading_scope='kubra') and (prior.continuation_ids is not null or length(prior.continuation)>0 or length(coalesce(record->>'continuation',''))>0 or (record->'continuation_ids' is not null and record->'continuation_ids'<>'null'::jsonb)) then raise exception 'Review reading scope separately before linking continuation';end if;
  if record->'continuation_ids' is not null and record->'continuation_ids'<>'null'::jsonb then
   select array_agg(value::uuid) into ids from jsonb_array_elements_text(record->'continuation_ids');
   if cardinality(ids)<>3 or (select count(distinct id) from unnest(ids) id)<>3 then raise exception 'Select three continuation segments';end if;
   for s in select id,payload from public.workspace_records where kind='sanadSections' and id=any(ids) for share loop
    if coalesce(s.payload->>'ownerId','')<>'' or s.payload->'continuation'->>'status' is distinct from 'approved' or s.payload->'continuation'->>'qariId' is distinct from record->>'qari_id' or (s.payload->'continuation'->>'kind'='rawi' and s.payload->'continuation'->>'rawi' is distinct from record->>'rawi') then raise exception 'Continuation unavailable';end if;
    kinds:=array_append(kinds,s.payload->'continuation'->>'kind');
   end loop;
   if not (kinds @> array['rawi','qari','prophet'] and cardinality(kinds)=3) then raise exception 'Incomplete continuation';end if;
   if effective_scope='kubra' then
    if prior.id is null or prior.reading_scope is distinct from 'kubra' or coalesce((record->>'continuation_override')::boolean,false) then raise exception 'Save a Kubra route before explicit source selection';end if;
    source_id:=private.assert_kubra_continuation_sources(record,ids);
    if (record->>'kubra_source_id')::uuid is distinct from source_id then raise exception 'Explicit Kubra source required';end if;
   end if;
  elsif effective_scope='kubra' and (coalesce((record->>'confirmed')::boolean,false) or length(coalesce(record->>'continuation',''))>0 or coalesce((record->>'continuation_override')::boolean,false)) then
   raise exception 'Explicit Kubra source required';
  elsif coalesce((record->>'confirmed')::boolean,false) and (not coalesce((record->>'continuation_override')::boolean,false) or length(coalesce(record->>'continuation',''))<80) then raise exception 'Approved continuation or reviewed override required';end if;
 end if;
 target:=private.save_builder_chain(record||jsonb_build_object('reading_scope',effective_scope,'confirmed',false)||case when effective_scope='kubra' and ids is not null then jsonb_build_object('continuation',case when prior.continuation_ids is not null then prior.continuation else '' end) else '{}'::jsonb end);
 update public.builder_chains set continuation=coalesce(record->>'continuation',''),continuation_ids=ids,continuation_override=coalesce((record->>'continuation_override')::boolean,false),confirmed=coalesce((record->>'confirmed')::boolean,false) where id=target;
 return target;
end $$;

create or replace function private.validate_unified_builder()
returns trigger language plpgsql set search_path to '' as $$
declare branches jsonb;
begin
 if tg_op='UPDATE' then
  if old.kind='route' and old.reading_scope='kubra' and old.confirmed and old.continuation_ids is null and length(old.continuation)>0 then
   if new.kind is distinct from old.kind or new.reading_scope is distinct from old.reading_scope or new.qari_id is distinct from old.qari_id or new.rawi is distinct from old.rawi or new.book_id is distinct from old.book_id or new.book_chain_id is distinct from old.book_chain_id or new.continuation is distinct from old.continuation or new.continuation_ids is distinct from old.continuation_ids or new.continuation_override is distinct from old.continuation_override or new.confirmed is distinct from old.confirmed then raise exception 'Preserve confirmed legacy Kubra continuation';end if;
   return new;
  end if;
  if old.kind='route' and old.reading_scope is distinct from new.reading_scope and (old.reading_scope='kubra' or new.reading_scope='kubra') and (old.continuation_ids is not null or new.continuation_ids is not null or length(old.continuation)>0 or length(new.continuation)>0) then raise exception 'Review reading scope separately before linking continuation';end if;
 end if;
 if new.kind='route' and not new.archived then
  if new.reading_scope='kubra' and new.continuation_ids is not null then
   perform private.assert_builder_continuation(new);
   if new.continuation_override then raise exception 'Explicit Kubra source required';end if;
   select jsonb_agg(nodes order by branch) into branches from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id) order by position) nodes from public.builder_nodes where chain_id=new.id group by branch) b;
   perform private.assert_kubra_continuation_sources(to_jsonb(new)||jsonb_build_object('branches',branches),new.continuation_ids);
  elsif new.reading_scope='kubra' and (new.confirmed or length(new.continuation)>0 or new.continuation_override) then raise exception 'Explicit Kubra source required';
  elsif new.confirmed then
   if new.continuation_ids is null and (not coalesce(new.continuation_override,false) or length(new.continuation)<80) then raise exception 'Approved continuation or reviewed override required';end if;
   perform private.assert_builder_continuation(new);
  end if;
 end if;
 return new;
end $$;
