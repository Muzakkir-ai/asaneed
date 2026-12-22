-- One completion per student and issuer. Evidence is derived from immutable snapshots.
create view public.ashr_candidates with (security_invoker=true) as
with catalog(code,qari,rawi) as (values
 ('01','nafi','قالون'),
 ('02','nafi','ورش'),
 ('03','ibnkathir','البزّي'),
 ('04','ibnkathir','قُنبل'),
 ('05','abiamr','حفص الدوري'),
 ('06','abiamr','السوسي'),
 ('07','ibnamir','هشام'),
 ('08','ibnamir','ابن ذكوان'),
 ('09','asim','شعبة'),
 ('10','asim','حفص'),
 ('11','hamza','خلف'),
 ('12','hamza','خلّاد'),
 ('13','kisai','أبو الحارث'),
 ('14','kisai','حفص الدوري'),
 ('15','abujafar','ابن وردان'),
 ('16','abujafar','ابن جمّاز'),
 ('17','yaqub','رُويس'),
 ('18','yaqub','رَوح'),
 ('19','khalaf','إسحاق'),
 ('20','khalaf','إدريس')
), evidence as (
 select distinct on (c.issuer_id,c.student_id,c.riwayah_code)
 c.id,c.issuer_id,c.student_id,c.riwayah_code,c.completion_date,i.issuer_code,
 coalesce(nullif(c.draft->>'studentName',''),st.display_name) student_name,
 coalesce(nullif(fmt->>'sanadIssuerName',''),nullif(fmt->>'issuerDisplayName',''),i.display_name) issuer_name,
 coalesce((c.draft->'editor'->>'hijriDayOffset')::int,0) hijri_offset,
 s.content->>'chain' as chain
 from public.certificates c join public.certificate_snapshots s on c.id=s.certificate_id
 join public.issuers i on i.id=c.issuer_id join public.students st on st.id=c.student_id
 join catalog k on c.riwayah_code=k.code
 cross join lateral (select (s.content->>'formatting')::jsonb fmt) f
 where c.status='finalized' and c.completion_date is not null and private.can_manage_issuer(c.issuer_id)
 and exists(select 1 from public.accounts a where a.auth_user_id=auth.uid() and a.active and (a.can_issue or a.role='admin'))
 and fmt#>>'{transmission,qariId}'=k.qari and fmt#>>'{transmission,rawi}'=k.rawi
 and coalesce(fmt#>>'{transmission,tariqNumber}','')=''
 and regexp_replace(s.content->>'heading','[ً-ٰٟـ]','','g') ~
 case when k.code<='14' then ' من طريقي? الشاطبية والتيسير$' else ' من طريقي? الدرة والتحبير$' end
 order by c.issuer_id,c.student_id,c.riwayah_code,c.completion_date,c.created_at,c.id
)
select issuer_id,student_id,issuer_code,max(completion_date) completion_date,
 (array_agg(student_name order by completion_date desc,id))[1] student_name,
 (array_agg(issuer_name order by completion_date desc,id))[1] issuer_name,
 (array_agg(hijri_offset order by completion_date desc,id))[1] hijri_offset,
 array_agg(id order by riwayah_code) proof_ids,
 (array_agg(chain order by riwayah_code))[1] source_chain
from evidence group by issuer_id,student_id,issuer_code having count(*)=20;
revoke all on public.ashr_candidates from public,anon,authenticated;
grant select on public.ashr_candidates to authenticated;

create table public.ashr_awards(
 issuer_id uuid not null references public.issuers(id),
 student_id uuid not null references public.students(id),
 primary key(issuer_id,student_id),
 proof_ids uuid[] not null check(cardinality(proof_ids)=20),
 issued_by uuid not null default auth.uid(),issued_at timestamptz not null default now(),
 confirmed_eleven boolean not null check(confirmed_eleven),
 snapshot jsonb not null, template_version int not null default 1
);
alter table public.ashr_awards enable row level security;
revoke all on public.ashr_awards from public,anon,authenticated;
grant select,insert(issuer_id,student_id,proof_ids,confirmed_eleven) on public.ashr_awards to authenticated;
create policy ashr_read on public.ashr_awards for select to authenticated using(private.can_manage_issuer(issuer_id));
create policy ashr_issue on public.ashr_awards for insert to authenticated with check(private.can_manage_issuer(issuer_id) and issued_by=(select auth.uid()));
create function private.ashr_snapshot() returns trigger language plpgsql security invoker set search_path='' as $$
declare candidate public.ashr_candidates;
begin
 select * into strict candidate from public.ashr_candidates c where c.issuer_id=new.issuer_id and c.student_id=new.student_id and c.proof_ids=new.proof_ids;
 new.snapshot:=to_jsonb(candidate);
 return new;
end $$;
revoke all on function private.ashr_snapshot() from public,anon,authenticated;
create trigger freeze_ashr before insert on public.ashr_awards for each row execute function private.ashr_snapshot();
create index ashr_student_idx on public.ashr_awards(student_id);
