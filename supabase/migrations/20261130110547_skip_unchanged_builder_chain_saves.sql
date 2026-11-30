CREATE OR REPLACE FUNCTION public.save_builder_chain(record jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare target uuid; ids uuid[]; s record; kinds text[]:='{}'; prior public.builder_chains; effective_scope text; source_id uuid; saved_paths jsonb; requested_paths jsonb; legacy_kubra boolean:=false; saved_nodes jsonb; requested_nodes jsonb;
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
   legacy_kubra:=true;
  end if;
  if not legacy_kubra then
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
 end if;
 -- Compare final effective values, not the temporary unconfirmed payload.
 -- The existing row lock and all authorization/provenance checks above
 -- remain in force. Compare the actual ordered stored node tuples.
 if prior.id is not null then
  if jsonb_typeof(record->'branches') is distinct from 'array' or jsonb_array_length(record->'branches') not between 1 and 100 then raise exception 'Add a chain branch';end if;
  if exists(select 1 from jsonb_array_elements(record->'branches') b where jsonb_typeof(b) is distinct from 'array') then raise exception 'Invalid chain branch';end if;
  if not exists(select 1 from public.builder_books b where b.id=(record->>'book_id')::uuid and not b.archived) then raise exception 'Book unavailable';end if;
  if record->>'kind'='route' and not exists(select 1 from public.builder_chains c where c.id=(record->>'book_chain_id')::uuid and c.kind='book' and c.book_id=(record->>'book_id')::uuid and not c.archived) then raise exception 'Book chain unavailable';end if;
  if exists(select 1 from jsonb_array_elements(record->'branches') b cross join lateral jsonb_array_elements(b) n where not exists(select 1 from public.builder_people p where p.id=(n->>'person_id')::uuid and not p.archived)) then raise exception 'Narrator unavailable';end if;
  if row(prior.title,prior.book_id,prior.book_chain_id,prior.qari_id,prior.rawi,prior.continuation,prior.confirmed,prior.upper_route_name,prior.branch_route_name,prior.reading_scope,prior.continuation_ids,prior.continuation_override)
     is not distinct from row(record->>'title',(record->>'book_id')::uuid,case when record->>'kind'='route' then (record->>'book_chain_id')::uuid else null::uuid end,coalesce(record->>'qari_id',''),coalesce(record->>'rawi',''),coalesce(record->>'continuation',''),coalesce((record->>'confirmed')::boolean,false),coalesce(record->>'upper_route_name',prior.upper_route_name),coalesce(record->>'branch_route_name',prior.branch_route_name),effective_scope,ids,coalesce((record->>'continuation_override')::boolean,false)) then
   select coalesce(jsonb_agg(jsonb_build_array(n.branch,n.position,n.person_id,n.route_source,n.source_level) order by n.branch,n.position),'[]'::jsonb) into saved_nodes from public.builder_nodes n where n.chain_id=prior.id;
   select coalesce(jsonb_agg(jsonb_build_array(br-1,pos-1,(n->>'person_id')::uuid,coalesce((n->>'route_source')::boolean,false),case when coalesce((n->>'route_source')::boolean,false) then case when n ? 'source_level' then nullif(n->>'source_level','') else old.source_level end else null end) order by br,pos),'[]'::jsonb)
     into requested_nodes
     from jsonb_array_elements(record->'branches') with ordinality b(branch,br)
     cross join lateral jsonb_array_elements(b.branch) with ordinality nn(n,pos)
     left join public.builder_nodes old on old.chain_id=prior.id and old.branch=br-1 and old.position=pos-1 and old.person_id::text=n->>'person_id';
   if saved_nodes=requested_nodes then return prior.id;end if;
  end if;
 end if;
 if legacy_kubra then return private.save_builder_chain(record||jsonb_build_object('reading_scope',effective_scope));end if;
 target:=private.save_builder_chain(record||jsonb_build_object('reading_scope',effective_scope,'confirmed',false)||case when effective_scope='kubra' and ids is not null then jsonb_build_object('continuation',case when prior.continuation_ids is not null then prior.continuation else '' end) else '{}'::jsonb end);
 update public.builder_chains set continuation=coalesce(record->>'continuation',''),continuation_ids=ids,continuation_override=coalesce((record->>'continuation_override')::boolean,false),confirmed=coalesce((record->>'confirmed')::boolean,false) where id=target;
 return target;
end $function$
;
