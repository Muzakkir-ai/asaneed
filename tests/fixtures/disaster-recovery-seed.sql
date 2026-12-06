-- Synthetic data only, including all 27 application snapshot tables.
do $$ begin
 if current_database()<>'asaneed_dr_source' or current_setting('asaneed.qa_disposable',true) is distinct from 'recovery' then raise exception 'Disposable source required';end if;
end $$;
create function pg_temp.fixture_id(n integer) returns uuid language sql immutable as $$select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid$$;
insert into auth.users(id,email) select pg_temp.fixture_id(n),'fixture'||n||'@example.invalid' from generate_series(1,4) n;
insert into public.accounts(id,auth_user_id,display_name,role,active,username,can_issue,created_at) values
(pg_temp.fixture_id(101),pg_temp.fixture_id(1),'Fixture admin','admin',true,'fixture_admin',true,'2026-01-01 00:00:00+00'),
(pg_temp.fixture_id(102),pg_temp.fixture_id(2),'Fixture issuer','shaykh',true,'fixture_issuer',true,'2026-01-01 00:00:00+00'),
(pg_temp.fixture_id(103),pg_temp.fixture_id(3),'Fixture student','student',true,'fixture_student',false,'2026-01-01 00:00:00+00'),
(pg_temp.fixture_id(104),pg_temp.fixture_id(4),'Fixture inactive','shaykh',false,'fixture_inactive',false,'2026-01-01 00:00:00+00');
insert into public.issuers(id,display_name,issuer_code) values(pg_temp.fixture_id(201),'Synthetic issuer','01');
insert into public.issuer_accounts(issuer_id,account_id) values(pg_temp.fixture_id(201),pg_temp.fixture_id(102));
insert into public.students(id,display_name) values(pg_temp.fixture_id(301),'Synthetic student');
insert into public.student_accounts(student_id,account_id) values(pg_temp.fixture_id(301),pg_temp.fixture_id(103));
insert into public.qiraat(id,display_name) values('fixture','Synthetic reading');
insert into public.riwayat(code,qiraah_id,display_name) values('10','fixture','Synthetic narration');
insert into public.certificate_subjects(code,kind,display_name,name_key) values('10','riwayah','Synthetic narration','10');
insert into public.sanads(id,issuer_id,qiraah_id,title,body) values(pg_temp.fixture_id(310),pg_temp.fixture_id(201),'fixture','Synthetic sanad','{"chain":"عن شيخ تجريبي"}');
insert into public.certificates(id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,registration_number,verification_token,recipient_account_id,draft) values
(pg_temp.fixture_id(401),pg_temp.fixture_id(201),pg_temp.fixture_id(301),pg_temp.fixture_id(310),'10','2026-01-02','2601-0110',repeat('a',64),pg_temp.fixture_id(103),'{"editor":{"shahadaNumber":700},"chain":"نص تجريبي"}');
insert into public.certificate_snapshots(certificate_id,content) values(pg_temp.fixture_id(401),'{"chain":"عن شيخ تجريبي","formatting":"{}"}');
update public.certificates set status='finalized' where id=pg_temp.fixture_id(401);
insert into private.registration_counters values(pg_temp.fixture_id(201),2026,'10',1);
insert into private.issuer_certificate_counters values(pg_temp.fixture_id(201),1);
insert into private.certificate_number_allocations values(pg_temp.fixture_id(401),pg_temp.fixture_id(201),1);
insert into private.annual_issuer_counters values(pg_temp.fixture_id(201),2026,1);
insert into private.annual_certificate_allocations values(pg_temp.fixture_id(401),pg_temp.fixture_id(201),2026,1);
insert into private.legacy_records(source_table,source_id,payload) values('synthetic','fixture','{"body":"نص محفوظ"}');
insert into public.builder_people(id,owner_id,name,search_key,archived,aliases) values
(pg_temp.fixture_id(501),pg_temp.fixture_id(101),'راو تجريبي','fixture-narrator',false,'[]'),
(pg_temp.fixture_id(502),pg_temp.fixture_id(101),'راو سابق','fixture-archived',true,'[]');
insert into public.builder_books(id,owner_id,title,author_id,artwork_number) values(pg_temp.fixture_id(510),pg_temp.fixture_id(101),'كتاب تجريبي',pg_temp.fixture_id(501),'47');
insert into public.builder_chains(id,owner_id,book_id,book_chain_id,route_code,kind,title,qari_id,rawi,reading_scope) values
(pg_temp.fixture_id(520),pg_temp.fixture_id(101),pg_temp.fixture_id(510),null,'5100','book','أصل تجريبي','','','unspecified');
insert into public.builder_chains(id,owner_id,book_id,book_chain_id,route_code,kind,title,qari_id,rawi,reading_scope) values
(pg_temp.fixture_id(521),pg_temp.fixture_id(101),pg_temp.fixture_id(510),pg_temp.fixture_id(520),'5101','route','طريق تجريبي','fixture','fixture_rawi','sughra');
insert into public.builder_nodes(chain_id,branch,position,person_id,route_source) values
(pg_temp.fixture_id(520),0,0,pg_temp.fixture_id(501),false),
(pg_temp.fixture_id(521),0,0,pg_temp.fixture_id(501),false),
(pg_temp.fixture_id(521),1,0,pg_temp.fixture_id(501),false);
insert into public.workspace_records(kind,id,payload) values
('sanadSections',pg_temp.fixture_id(601),'{"ownerId":"","continuation":{"kind":"rawi","status":"approved","qariId":"fixture","rawi":"fixture_rawi"},"body":"عن راو تجريبي"}'),
('sanadSections',pg_temp.fixture_id(602),'{"ownerId":"","continuation":{"kind":"qari","status":"approved","qariId":"fixture"},"body":"عن قارئ تجريبي"}'),
('sanadSections',pg_temp.fixture_id(603),'{"ownerId":"","continuation":{"kind":"prophet","status":"approved","qariId":"fixture"},"body":"نص تجريبي"}');
update public.builder_chains set confirmed=true,continuation='Synthetic reviewed continuation',continuation_ids=array[pg_temp.fixture_id(601),pg_temp.fixture_id(602),pg_temp.fixture_id(603)] where id=pg_temp.fixture_id(521);
insert into public.builder_person_merges(id,actor_id,snapshot) values(pg_temp.fixture_id(530),pg_temp.fixture_id(101),jsonb_build_object('source',pg_temp.fixture_id(502),'target',pg_temp.fixture_id(501),'historical','أثر محفوظ'));
insert into public.matn_catalog(id,title,category,heading,created_by,updated_by) values(pg_temp.fixture_id(701),'متن تجريبي','التجويد','{}',pg_temp.fixture_id(101),pg_temp.fixture_id(101));
insert into public.matn_requests(id,account_id,title,category) values(pg_temp.fixture_id(702),pg_temp.fixture_id(102),'طلب تجريبي','التجويد');
insert into public.content_audit(id,actor_id,action,target_id,before_data,after_data) values(pg_temp.fixture_id(703),pg_temp.fixture_id(101),'fixture',pg_temp.fixture_id(701),'{}','{"preserved":true}');
-- These floors are higher than the database defaults. The recovery functions
-- must never reuse historical numbers.
alter sequence public.builder_route_number restart with 5102;
alter sequence public.builder_book_artwork_number restart with 48;
