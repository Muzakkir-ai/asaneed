-- Preserve existing Kubra classification, selected references and legacy ordered narrator identities.
create or replace function public.save_builder_chain(record jsonb)
returns uuid language plpgsql set search_path to '' as $$
declare target uuid; ids uuid[]; s record; kinds text[]:='{}'; prior public.builder_chains; effective_scope text; source_id uuid; saved_paths jsonb; requested_paths jsonb;
begin
 if auth.uid() is null or not private.is_admin() then raise exception 'Administrator required';end if;
 if record->>'id' is not null then
  select * into prior from public.builder_chains where id=(record->>'id')::uuid for update;
  if prior.id is null or prior.kind is distinct from record->>'kind' or prior.revision is distinct from (record->>'revision')::integer then raise exception 'This chain changed; reload before saving';end if;
 end if;
 effective_scope:=coalesce(record->>'reading_scope',prior.reading_scope,'unspecified');
 if record->>'kind'='route' then
  if prior.reading_scope='kubra' and effective_scope is distinct from 'kubra' then raise exception 'Change Kubra reading scope in a separately reviewed correction';end if;
  if prior.reading_scope='kubra' and prior.continuation_ids is not null and (record->'continuation_ids' is null or record->'continuation_ids'='null'::jsonb) then raise exception 'Preserve the selected Kubra continuation';end if;
  if prior.reading_scope='kubra' and prior.confirmed and prior.continuation_ids is null and length(prior.continuation)>0 then
   if effective_scope is distinct from prior.reading_scope or record->>'qari_id' is distinct from prior.qari_id or record->>'rawi' is distinct from prior.rawi or (record->>'book_id')::uuid is distinct from prior.book_id or (record->>'book_chain_id')::uuid is distinct from prior.book_chain_id or coalesce(record->>'continuation','') is distinct from prior.continuation or (record->'continuation_ids' is not null and record->'continuation_ids'<>'null'::jsonb) or coalesce((record->>'continuation_override')::boolean,false) is distinct from prior.continuation_override or not coalesce((record->>'confirmed')::boolean,false) then raise exception 'Preserve confirmed legacy Kubra continuation';end if;
   if record->>'kubra_source_id' is not null or jsonb_typeof(record->'branches') is distinct from 'array' then raise exception 'Preserve confirmed legacy Kubra continuation';end if;
   select coalesce(jsonb_agg(b.path_ids order by b.branch),'[]'::jsonb) into saved_paths from (select branch,jsonb_agg(person_id::text order by position) path_ids from public.builder_nodes where chain_id=prior.id group by branch) b;
   select coalesce(jsonb_agg((select coalesce(jsonb_agg(n->>'person_id' order by pos),'[]'::jsonb) from jsonb_array_elements(br) with ordinality bn(n,pos)) order by ord),'[]'::jsonb) into requested_paths from jsonb_array_elements(record->'branches') with ordinality paths(br,ord);
   if saved_paths is distinct from requested_paths then raise exception 'Preserve confirmed legacy Kubra narrator identities';end if;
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
  if old.kind='route' and old.reading_scope='kubra' and new.reading_scope is distinct from old.reading_scope then raise exception 'Change Kubra reading scope in a separately reviewed correction';end if;
  if old.kind='route' and old.reading_scope='kubra' and old.continuation_ids is not null and new.continuation_ids is null then raise exception 'Preserve the selected Kubra continuation';end if;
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
