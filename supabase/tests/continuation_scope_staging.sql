
-- Isolated synthetic staging only. Run the entire file in one transaction.
-- The legacy fixture setup deliberately models existing pre-migration records.
begin;
do $setup$
begin
 if (select count(*) from public.builder_chains where kind='route' and title like 'اختبار اصطناعي PR162%')<>6
 or (select count(*) from public.accounts where username='staging_admin' and role='admin' and active)<>1 then
  raise exception 'Refusing to run outside the isolated synthetic staging fixture';
 end if;
end $setup$;
alter table public.builder_chains disable trigger unified_builder_validation;
update public.builder_chains set reading_scope='kubra',continuation='نص قديم محفوظ لا يستبدل '||route_code,continuation_ids=null,continuation_override=false,confirmed=true
where kind='route' and title like 'اختبار اصطناعي PR162%' and route_code in ('1059','1068');
alter table public.builder_chains enable trigger unified_builder_validation;
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.accounts where username='staging_admin' and role='admin' and active),true);
set local role authenticated;
do $test$
declare
 c public.builder_chains; r jsonb; branches jsonb; source_id uuid; source_body text;
 qari_source uuid:=gen_random_uuid(); prophet_source uuid:=gen_random_uuid(); qari_body text:='عن شاهد تجريبي'; prophet_body text:='وقرأ على رسول الله ﷺ';
 rawi_id uuid; qari_id uuid; prophet_id uuid; suffix text; full_text text; target uuid; saved public.builder_chains; wrong uuid;
 code text; prior_text text;
begin
 if not private.is_admin() then raise exception 'fixture admin missing';end if;
 select * into strict c from public.builder_chains where route_code='1021' and kind='route' and title like 'اختبار اصطناعي PR162%';
 select jsonb_agg(path order by branch) into branches from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a;
 r:=to_jsonb(c)||jsonb_build_object('branches',branches);
 begin perform public.save_builder_chain(r||jsonb_build_object('reading_scope','sughra'));raise exception 'ASSERT: empty Kubra scope switch accepted';exception when others then if sqlerrm not like '%reading scope%' then raise;end if;end;
 if c.reading_scope<>'kubra' or c.continuation<>'' or c.confirmed then raise exception 'fixture not empty';end if;
 select id,payload->>'body' into strict source_id,source_body from public.workspace_records where kind='sanadSections' and payload->>'title'='CHAIN:asim:حفص';
 suffix:=substr(source_body,strpos(source_body,'صاحب الرواية')+length('صاحب الرواية'));
 insert into public.workspace_records(id,kind,payload) values(qari_source,'sanadSections',jsonb_build_object('title','Synthetic scope QA qari','body',qari_body,'sectionType','narrator','ownerId','')),(prophet_source,'sanadSections',jsonb_build_object('title','Synthetic scope QA prophet','body',prophet_body,'sectionType','narrator','ownerId',''));
 rawi_id:=public.save_sanad_continuation(jsonb_build_object('title','QA rawi','body',suffix,'formatting','{}','kind','rawi','qariId','asim','rawi','حفص','variant','','status','approved','source',jsonb_build_object('id',source_id,'start',length(source_body)-length(suffix),'end',length(source_body)),'sourceBody',source_body));
 qari_id:=public.save_sanad_continuation(jsonb_build_object('title','QA qari','body',qari_body,'formatting','{}','kind','qari','qariId','asim','variant','','status','approved','source',jsonb_build_object('id',qari_source,'start',0,'end',length(qari_body)),'sourceBody',qari_body));
 prophet_id:=public.save_sanad_continuation(jsonb_build_object('title','QA prophet','body',prophet_body,'formatting','{}','kind','prophet','qariId','asim','variant','','status','approved','source',jsonb_build_object('id',prophet_source,'start',0,'end',length(prophet_body)),'sourceBody',prophet_body));
 full_text:=regexp_replace(suffix,'^[،,.;؛[:space:]]+','','g')||'، '||qari_body||'. '||prophet_body;
 r:=r||jsonb_build_object('continuation_ids',jsonb_build_array(rawi_id,qari_id,prophet_id),'continuation',full_text);
 begin perform public.save_builder_chain(r);raise exception 'ASSERT: accepted implicit selection';exception when others then if sqlerrm not like '%Explicit Kubra%' then raise;end if;end;
 begin perform public.save_builder_chain(r||jsonb_build_object('kubra_source_id',qari_source));raise exception 'ASSERT: accepted wrong source';exception when others then if sqlerrm not like '%Explicit Kubra%' then raise;end if;end;
 begin perform public.save_builder_chain(r||jsonb_build_object('reading_scope','sughra'));raise exception 'ASSERT: accepted scope switch';exception when others then if sqlerrm not like '%reading scope%' then raise;end if;end;
 begin perform public.save_builder_chain(r||jsonb_build_object('revision',c.revision-1,'kubra_source_id',source_id));raise exception 'ASSERT: accepted stale revision';exception when others then if sqlerrm not like '%reload before saving%' then raise;end if;end;
 begin perform public.save_builder_chain(r||jsonb_build_object('kubra_source_id',source_id,'continuation','changed original words'));raise exception 'ASSERT: accepted changed prose';exception when others then if sqlerrm not like '%text must match%' then raise;end if;end;
 select person_id into wrong from public.builder_nodes where chain_id=c.id order by position limit 1;
 begin perform public.save_builder_chain(r||jsonb_build_object('kubra_source_id',source_id,'branches',jsonb_build_array(jsonb_build_array(jsonb_build_object('person_id',wrong)))));raise exception 'ASSERT: accepted wrong endpoint';exception when others then if sqlerrm not like '%endpoint mismatch%' then raise;end if;end;
 target:=public.save_builder_chain(r||jsonb_build_object('kubra_source_id',source_id));
 select * into strict saved from public.builder_chains where id=target;
 if saved.continuation is distinct from full_text or saved.confirmed or saved.revision<>c.revision+1 or saved.continuation_ids is distinct from array[rawi_id,qari_id,prophet_id] then raise exception 'ASSERT: correct explicit Kubra save failed';end if;
 if (select jsonb_agg(path order by branch) from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a) is distinct from branches then raise exception 'ASSERT: Kubra graph changed';end if;
 begin perform public.save_builder_chain(to_jsonb(saved)||jsonb_build_object('branches',branches,'continuation','', 'continuation_ids',null));raise exception 'ASSERT: selected Kubra continuation cleared';exception when others then if sqlerrm not like '%Preserve the selected Kubra%' then raise;end if;end;
 foreach code in array array['1059','1068'] loop
  select * into strict c from public.builder_chains where route_code=code and title like 'اختبار اصطناعي PR162%';
  prior_text:=c.continuation;
  select jsonb_agg(path order by branch) into branches from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a;
  r:=to_jsonb(c)||jsonb_build_object('branches',branches);
  begin perform public.save_builder_chain(r||jsonb_build_object('continuation','changed legacy'));raise exception 'ASSERT: legacy replaced';exception when others then if sqlerrm not like '%legacy Kubra%' then raise;end if;end;
  begin perform public.save_builder_chain(r||jsonb_build_object('continuation_ids',jsonb_build_array(rawi_id,qari_id,prophet_id)));raise exception 'ASSERT: legacy linked';exception when others then if sqlerrm not like '%legacy Kubra%' then raise;end if;end;
  begin perform public.save_builder_chain(r||jsonb_build_object('branches',jsonb_build_array(jsonb_build_array(jsonb_build_object('person_id',wrong)))));raise exception 'ASSERT: legacy narrator changed';exception when others then if sqlerrm not like '%legacy Kubra narrator%' then raise;end if;end;
  begin update public.builder_chains set continuation='changed direct prose' where id=c.id;raise exception 'ASSERT: direct legacy prose changed';exception when others then if sqlerrm not like '%legacy Kubra%' then raise;end if;end;
  target:=public.save_builder_chain(r);
  select * into strict saved from public.builder_chains where id=target;
  if saved.continuation<>prior_text or saved.continuation_ids is not null or not saved.confirmed or saved.continuation_override then raise exception 'ASSERT: legacy save altered state';end if;
  if (select jsonb_agg(path order by branch) from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a) is distinct from branches then raise exception 'ASSERT: legacy graph changed';end if;

 end loop;
 -- Normal Sughra saves keep the stored shared-tail and Tahweel paths intact.
 qari_id:=public.save_sanad_continuation(jsonb_build_object('title','QA Khalaf qari','body',qari_body,'formatting','{}','kind','qari','qariId','khalaf','variant','','status','approved','source',jsonb_build_object('id',qari_source,'start',0,'end',length(qari_body)),'sourceBody',qari_body));
 prophet_id:=public.save_sanad_continuation(jsonb_build_object('title','QA Khalaf prophet','body',prophet_body,'formatting','{}','kind','prophet','qariId','khalaf','variant','','status','approved','source',jsonb_build_object('id',prophet_source,'start',0,'end',length(prophet_body)),'sourceBody',prophet_body));
 foreach code in array array['1074','1075'] loop
  select * into strict c from public.builder_chains where route_code=code and reading_scope='sughra' and title like 'اختبار اصطناعي PR162%';
  select jsonb_agg(path order by branch) into branches from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a;
  if jsonb_array_length(branches)<>2 or jsonb_array_length(branches->0)<>9 or jsonb_array_length(branches->1)<>(case when code='1074' then 8 else 9 end) then raise exception 'ASSERT: expected shared-tail/Tahweel fixture missing';end if;
  select id,payload->>'body' into strict source_id,source_body from public.workspace_records where kind='sanadSections' and payload->>'title'='CHAIN:khalaf:'||c.rawi;
  suffix:=substr(source_body,strpos(source_body,'صاحب الرواية')+length('صاحب الرواية'));
  rawi_id:=public.save_sanad_continuation(jsonb_build_object('title','QA Khalaf rawi '||code,'body',suffix,'formatting','{}','kind','rawi','qariId','khalaf','rawi',c.rawi,'variant','','status','approved','source',jsonb_build_object('id',source_id,'start',length(source_body)-length(suffix),'end',length(source_body)),'sourceBody',source_body));
  full_text:=regexp_replace(suffix,'^[،,.;؛[:space:]]+','','g')||'، '||qari_body||'. '||prophet_body;
  r:=to_jsonb(c)||jsonb_build_object('branches',branches,'continuation',full_text,'continuation_ids',jsonb_build_array(rawi_id,qari_id,prophet_id));
  target:=public.save_builder_chain(r);
  select * into strict saved from public.builder_chains where id=target;
  if saved.continuation is distinct from full_text or saved.confirmed or saved.reading_scope<>'sughra' or saved.continuation_ids is distinct from array[rawi_id,qari_id,prophet_id] then raise exception 'ASSERT: Sughra save failed';end if;
  if (select jsonb_agg(path order by branch) from (select branch,jsonb_agg(jsonb_build_object('person_id',person_id,'route_source',route_source,'source_level',source_level) order by position) as path from public.builder_nodes where chain_id=c.id group by branch) a) is distinct from branches then raise exception 'ASSERT: shared tail or Tahweel graph changed';end if;
 end loop;
end $test$;
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
do $test$
begin
 begin perform public.save_builder_chain('{}'::jsonb);raise exception 'ASSERT: anonymous write allowed';exception when others then if sqlerrm not like '%Administrator required%' and sqlerrm not like '%permission denied%' then raise;end if;end;
end $test$;
reset role;
select set_config('request.jwt.claim.sub',(select auth_user_id::text from public.accounts where role='shaykh' and active order by created_at limit 1),true);
set local role authenticated;
do $test$
begin
 if auth.uid() is null or private.is_admin() then raise exception 'Staff fixture missing or not restricted';end if;
 begin perform public.save_builder_chain('{}'::jsonb);raise exception 'ASSERT: non-admin write allowed';exception when others then if sqlerrm not like '%Administrator required%' and sqlerrm not like '%permission denied%' then raise;end if;end;
end $test$;
reset role;
select 'PASS: Kubra scope and source, stale revision, preserved linked and legacy text/graphs, direct update, shared-tail and Tahweel Sughra saves, anonymous and staff denial' as result;
rollback;
