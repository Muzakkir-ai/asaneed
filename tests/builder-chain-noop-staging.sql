-- Run only in a disposable staging database containing the fixture routes.
-- All data changes below are rolled back. No production credentials required.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.accounts where role='admin' and active and auth_user_id is not null order by id limit 1),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('request.jwt.claim.sub'),'role','authenticated')::text,true);
set local role authenticated;
do $test$
declare c public.builder_chains; payload jsonb; paths jsonb; before_chain jsonb; before_nodes jsonb; after_nodes jsonb; target uuid; actual public.builder_chains; n int:=0; stale_rejected boolean; changed jsonb; chain_tid tid; after_tid tid; rejected boolean;
begin
 if not private.is_admin() then raise exception 'Admin required for test';end if;
 for c in select * from public.builder_chains where not archived and route_code in ('9201','9202','9203','1057','1059','1068','1074','1075','1021') order by route_code loop
  select coalesce(jsonb_agg(b.nodes order by b.branch),'[[]]'::jsonb) into paths from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) nodes from public.builder_nodes where chain_id=c.id group by branch)b;
  payload:=to_jsonb(c)||jsonb_build_object('branches',paths);
  before_chain:=to_jsonb(c);
  select ctid into chain_tid from public.builder_chains where id=c.id;
  select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('tuple',t.ctid::text) order by t.branch,t.position),'[]'::jsonb) into before_nodes from public.builder_nodes t where chain_id=c.id;
  target:=public.save_builder_chain(payload);
  select * into actual from public.builder_chains where id=c.id;
  select ctid into after_tid from public.builder_chains where id=c.id;
  select coalesce(jsonb_agg(to_jsonb(t)||jsonb_build_object('tuple',t.ctid::text) order by t.branch,t.position),'[]'::jsonb) into after_nodes from public.builder_nodes t where chain_id=c.id;
  if target<>c.id or before_chain<>to_jsonb(actual) or before_nodes<>after_nodes or chain_tid<>after_tid then raise exception 'No-op mutated %',c.route_code;end if;
  stale_rejected:=false;
  begin perform public.save_builder_chain(payload||jsonb_build_object('revision',c.revision+1));exception when others then if sqlerrm like '%changed; reload%' then stale_rejected:=true;else raise;end if;end;
  if not stale_rejected then raise exception 'Stale accepted %',c.route_code;end if;
  changed:=payload||jsonb_build_object('title',c.title||' test');
  perform public.save_builder_chain(changed);
  select * into actual from public.builder_chains where id=c.id;
  if actual.revision<>c.revision+1 or actual.title<>c.title||' test' then raise exception 'Real change not recorded %',c.route_code;end if;
  perform public.save_builder_chain(changed||jsonb_build_object('revision',actual.revision));
  if (select revision from public.builder_chains where id=c.id)<>c.revision+1 then raise exception 'Repeated save incremented %',c.route_code;end if;
  if c.route_code='1075' then
   changed:=changed||jsonb_build_object('revision',actual.revision,'branches',jsonb_build_array(paths->1,paths->0));
   perform public.save_builder_chain(changed);
   select * into actual from public.builder_chains where id=c.id;
   if actual.revision<>c.revision+2 then raise exception 'Branch reorder lost';end if;
   changed:=jsonb_set(changed||jsonb_build_object('revision',actual.revision),'{branches,0,0,route_source}','true'::jsonb);
   changed:=jsonb_set(changed,'{branches,0,0,source_level}','"upper"'::jsonb);
   perform public.save_builder_chain(changed);
   select * into actual from public.builder_chains where id=c.id;
   if actual.revision<>c.revision+3 or not exists(select 1 from public.builder_nodes where chain_id=c.id and branch=0 and position=0 and route_source and source_level='upper') then raise exception 'Source flag lost';end if;
   changed:=changed||jsonb_build_object('revision',actual.revision);
   changed:=changed #- '{branches,0,0,source_level}';
   perform public.save_builder_chain(changed);
   if (select revision from public.builder_chains where id=c.id)<>actual.revision then raise exception 'Omitted source level incremented';end if;
   changed:=jsonb_set(changed,'{branches,0,0,source_level}','"branch"'::jsonb);
   perform public.save_builder_chain(changed);
   if (select revision from public.builder_chains where id=c.id)<>actual.revision+1 then raise exception 'Source level change ignored';end if;
  end if;
  n:=n+1;
 end loop;
 if n<>9 then raise exception 'Missing fixtures %',n;end if;
end $test$;
reset role;
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.accounts where role='student' and active and auth_user_id is not null order by id limit 1),true);
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('request.jwt.claim.sub'),'role','authenticated')::text,true);
set local role authenticated;
do $test$
declare denied boolean:=false;
begin
 begin perform public.save_builder_chain('{}'::jsonb); exception when others then if sqlerrm='Administrator required' then denied:=true;else raise;end if;end;
 if not denied then raise exception 'Student save allowed';end if;
end $test$;
reset role;
set local role anon;
do $test$
declare denied boolean:=false;
begin
 begin perform public.save_builder_chain('{}'::jsonb); exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'Anonymous save allowed';end if;
end $test$;
reset role;
rollback;
select 'PASS no-op physical identity, changed and repeated saves, stale revisions, branch order, source flags, source level fallback, student and anon denial' result;
