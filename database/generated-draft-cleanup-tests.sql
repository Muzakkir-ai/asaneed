begin;
create temporary table cleanup_fixture (issuer_id uuid,sanad_id uuid,status text);
create trigger fixture after delete on cleanup_fixture for each row execute function private.cleanup_generated_draft_sanad();
do $$
declare issuer uuid; generated uuid:=gen_random_uuid(); original uuid:=gen_random_uuid(); prepared uuid:=gen_random_uuid(); published uuid:=gen_random_uuid(); shared uuid; marker jsonb:='{"editor":{"generatedForDraft":true}}';
begin
select id into strict issuer from public.issuers order by id limit 1;
insert into public.sanads(id,issuer_id,title,body) values
(generated,issuer,'fixture',marker),(original,issuer,'fixture — سند خاص','{}'),(prepared,issuer,'fixture',marker),(published,issuer,'fixture',marker);
insert into public.workspace_records(kind,id,payload) values ('preparedIjazahs',gen_random_uuid(),jsonb_build_object('sanadId',prepared));
insert into cleanup_fixture values (issuer,generated,'draft'),(issuer,original,'draft'),(issuer,prepared,'draft'),(issuer,published,'final');
delete from cleanup_fixture;
if exists(select 1 from public.sanads where id=generated) or (select count(*) from public.sanads where id in(original,prepared,published))<>3 then raise exception 'cleanup isolation failed';end if;
select c.issuer_id,c.sanad_id into issuer,shared from public.certificates c join public.sanads s on s.id=c.sanad_id where c.status='draft' and s.title like '% — سند خاص' and s.issuer_id=c.issuer_id limit 1;
if found then
 insert into cleanup_fixture values (issuer,shared,'draft');
 delete from cleanup_fixture;
 if not exists(select 1 from public.sanads where id=shared) then raise exception 'shared reference failed';end if;
end if;
end $$;
select true as passed;
rollback;
