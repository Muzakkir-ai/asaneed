-- One completion per student and issuer. Evidence is derived from immutable snapshots.
create or replace view public.ashr_candidates with (security_invoker=true) as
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
 c.id,c.created_at,c.issuer_id,c.student_id,c.riwayah_code,d.effective_date as completion_date,i.issuer_code,
 coalesce(nullif(c.draft->>'studentName',''),st.display_name) student_name,
 coalesce(nullif(fmt->>'sanadIssuerName',''),nullif(fmt->>'issuerDisplayName',''),i.display_name) issuer_name,
 coalesce((r.payload#>>'{issuedDate,hijriDayOffset}')::int,(c.draft->'editor'->>'hijriDayOffset')::int,(c.draft->'source'->>'hijriDayOffset')::int,0) hijri_offset,
 s.content->>'chain' as chain
 from public.certificates c join public.certificate_snapshots s on c.id=s.certificate_id
 join public.issuers i on i.id=c.issuer_id join public.students st on st.id=c.student_id
 left join public.workspace_records r on r.id=c.id and r.kind='certificateRenderRevisions'
 cross join lateral (select coalesce((r.payload#>>'{issuedDate,completionDate}')::date,c.completion_date) effective_date) d
 join catalog k on c.riwayah_code=k.code
 cross join lateral (select (s.content->>'formatting')::jsonb fmt) f
 where c.status='finalized' and c.completion_date is not null and private.can_manage_issuer(c.issuer_id)
 and exists(select 1 from public.accounts a where a.auth_user_id=auth.uid() and a.active and (a.can_issue or a.role='admin'))
 and fmt#>>'{transmission,qariId}'=k.qari and fmt#>>'{transmission,rawi}'=k.rawi
 and coalesce(fmt#>>'{transmission,tariqNumber}','')=''
 and regexp_replace(s.content->>'heading','[ً-ٰٟـ]','','g') ~
 case when k.code<='14' then ' من طريقي? الشاطبية والتيسير$' else ' من طريقي? الدرة والتحبير$' end
 order by c.issuer_id,c.student_id,c.riwayah_code,d.effective_date,c.created_at,c.id
)
select issuer_id,student_id,issuer_code,(array_agg(completion_date order by completion_date desc,created_at desc,id desc))[1] completion_date,
 (array_agg(student_name order by completion_date desc,id))[1] student_name,
 (array_agg(issuer_name order by completion_date desc,id))[1] issuer_name,
 (array_agg(hijri_offset order by completion_date desc,created_at desc,id desc))[1] hijri_offset,
 array_agg(id order by riwayah_code) proof_ids,
 (array_agg(chain order by riwayah_code))[1] source_chain
from evidence group by issuer_id,student_id,issuer_code having count(*)=20;
