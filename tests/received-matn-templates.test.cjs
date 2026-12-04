// Called by the two-session PostgreSQL 17/18 suite after its production-derived
// issuer, recipient, workspace, annual allocator and finalization migrations.
const assert=require('node:assert/strict');
const fs=require('node:fs');
module.exports=async function receivedMatnTests({a,b,actor,row,race,read,uid,account,issuer,student,cert,reference,settings,stored,historical}){
 const migration=read('20261204140000_received_matn_templates.sql');
 const rollback=fs.readFileSync('database/rollback-received-matn-templates.sql','utf8');
 const template=cert(81),catalog=cert(82),guestHolding=cert(83),shared=cert(84);
 const records='public.workspace_records';
 const field=async(db,sql,params)=>(await row(db,sql,params)).v;
 const add=(db,kind,id,p)=>db.query('insert into '+records+'(kind,id,payload) values($1,$2,$3)',[kind,id,p]);
 const patch=(db,id,p)=>db.query('update '+records+' set payload=payload||$2 where id=$1 returning payload',[id,p]);
 const get=(db,id)=>field(db,'select payload v from '+records+' where id=$1',[id]);
 const usage=(db,id)=>field(db,'select matn_template_usage($1) v',[id]);
 await a.query('reset role');await b.query('reset role');
 await a.query("alter table matn_catalog enable row level security;create policy matn_catalog_read on matn_catalog for select to authenticated using(private.is_admin() or (status='published' and private.is_staff()));grant select on matn_catalog to authenticated");
 await a.query(read('20261118205028_reusable_issuer_matn_templates.sql'));
 await a.query("insert into matn_catalog(id,title,category,author,status,created_by,updated_by) values($1,'متن تجريبي','التجويد','مؤلف المثال','published',$2,$2)",[catalog,account(1)]);
 // This pre-schema row intentionally lacks status and a revision.
 const baseTemplate={ownerId:uid(2),kind:'introduction',name:'قالب تجريبي',body:'الحمد لله {{اسم المتن}}',formatting:'[]'};
 await add(a,'mutoonTextTemplates',template,baseTemplate);
 await a.query(migration);await a.query(rollback);assert.deepEqual(await get(a,template),baseTemplate);await a.query(migration);
 await actor(a,2);await actor(b,2);
 const save=async(db,id,revision,change)=>patch(db,id,{...change,expectedRevision:revision,...(Object.hasOwn(change,'status')||Object.hasOwn(change,'reusable')?{expectedUsage:await usage(db,id)}:{})});
 const format=JSON.stringify([{text:'لله',start:6,end:9,bold:true,center:false,indent:1,color:'primary'}]);
 await save(a,template,'legacy',{status:'published',reusable:true,formatting:format});
 let t=await get(a,template);assert.equal(t.formatting,format);assert.ok(t.createdAt&&t.modifiedAt&&t.revision);
 const [first,conflict]=await race(()=>save(a,template,t.revision,{name:'اسم جديد'}),()=>save(b,template,t.revision,{body:'نص قديم'}).catch(e=>e.message));
 assert.match(conflict,/تغيّر/);assert.equal(first.rows[0].payload.name,'اسم جديد');t=await get(a,template);
 for(const change of [{formatting:format.replace('"end":9','"end":13')},{body:'{{unrecognized}}'},{formatting:format.replace('"primary"','"bad"')},{status:null}]){
  await assert.rejects(()=>save(a,template,t.revision,change));
 }
 await actor(b,3);assert.equal((await get(b,template)).name,'اسم جديد');
 assert.equal((await save(b,template,t.revision,{name:'foreign edit'})).rowCount,0);
 const copy=cert(85);await add(b,'mutoonTextTemplates',copy,{...baseTemplate,ownerId:uid(3),status:'draft'});assert.equal((await row(a,'select id from workspace_records where id=$1',[copy])),undefined);
 await assert.rejects(()=>add(b,'mutoonTextTemplates',shared,{...baseTemplate,ownerId:'',status:'published'}));
 await actor(a,1);await add(a,'mutoonTextTemplates',shared,{...baseTemplate,ownerId:'',status:'published'});
 await a.query('reset role');
 await a.query("update matn_catalog set template_ids=array[$2::uuid] where id=$1",[catalog,shared]);
 await assert.rejects(()=>a.query("update matn_catalog set template_ids=array[$2::uuid] where id=$1",[catalog,template]));
 await a.query("update issuers set print_profile=jsonb_build_object('personalAccount',$1::text) where id=$2",[account(3),issuer(2)]);
 await a.query("insert into issuers(id,display_name,issuer_code) values($1,'شيخ الاختبار','03')",[issuer(3)]);
 const sourceText='عن الشيخ السابق، عن صاحب المتن';
 const sourceFields={catalogId:catalog,name:'متن تجريبي',sanadText:sourceText,introductionId:template};
 await actor(a,2);await patch(a,reference.id,sourceFields);
 const personal={...reference,catalogId:catalog};
 const guest={sourceType:'additional',guestId:issuer(3),issuerId:issuer(3),ownerId:uid(1),id:guestHolding,catalogId:catalog};
 await actor(b,1);await add(b,'additionalShaykhExtensions',cert(86),{shaykhId:issuer(3),mutoonJson:JSON.stringify([{...sourceFields,id:guestHolding,sanadText:'عن الشيخ شيخ الاختبار، عن الراوي السابق'}])});
 assert.equal((await usage(b,template)).additional,1);
 assert.equal((await usage(b,shared)).catalog,1);
 const source=(db,ref)=>field(db,'select read_matn_source($1,$2) v',[ref.issuerId,ref]);
 const newDraft=async(db,ref)=>{
  const facts=await source(db,ref);
  return field(db,'select create_matn_draft($1,$2,$3,$4,$5,false,$6,$7) v',[ref.issuerId,{document:facts.document},facts.chain,student,'Synthetic student','2026-08-01',{}]);
 };
 await assert.rejects(()=>patch(a,reference.id,{introductionId:copy}),/النموذج غير متاح/);
 const id=await newDraft(a,personal),guestId=await newDraft(b,guest);
 assert.equal((await usage(a,template)).drafts,1);
 const receipt=async(db,id,ref)=>{
  const sid=await field(db,'select sanad_id v from certificates where id=$1',[id]);
  const facts=await source(db,{...ref,reviewSanadId:sid}),name=ref===guest?'شيخ الاختبار':'Synthetic 2';
  return field(db,'select review_matn_approval($1,$2) v',[id,{chain:facts.chain,document:facts.document,issuerDisplayName:name,
   footerProfile:{footerLineStyles:'',printedName:ref===guest?name:'',scientificQualification:'',showScientificQualification:true,teachingRole:'',showTeachingRole:true,madrasaName:'',showMadrasaName:true,madrasaPlace:'',showMadrasaPlace:true,centerStampText:''},
   approval:{studentId:student,studentName:'Synthetic student',completionDate:'2026-08-01',style:null}}]);
 };
 const approve=(db,id,approvalReceipt)=>field(db,'select finalize_certificate($1,$2) v',[id,{formatting:JSON.stringify({approvalReceipt,settings})}]);
 const received=(db,id,review,changes={})=>field(db,'select received_matn($1,$2,$3,$4,$5,$6) v',[id,review?.snapshotHash??null,review?.reviewRevision??null,review?.personalChain??null,'عن المجيز',!!review].map((v,i)=>Object.hasOwn(changes,i)?changes[i]:v));
 await assert.rejects(()=>received(b,id)); // Drafts are ineligible even for administrators.
 await b.query('reset role');
 await b.query('insert into student_accounts(student_id,account_id) values($1,$2)',[student,account(3)]);
 await b.query('update certificates set recipient_account_id=$2 where id=$1',[guestId,account(2)]);
 await actor(b,1);
 const stale=await receipt(a,id,personal);
 await save(a,template,t.revision,{status:'archived'});t=await get(a,template);
 await assert.rejects(()=>source(a,personal));await assert.rejects(()=>source(b,guest));await assert.rejects(()=>approve(a,id,stale));
 await assert.rejects(()=>patch(a,template,{status:'draft',expectedRevision:t.revision}),/مواضع/);
 await save(a,template,t.revision,{status:'draft'});t=await get(a,template);await assert.rejects(()=>source(a,personal));
 await save(a,template,t.revision,{status:'published',body:'المقدمة الجديدة',formatting:'[]'});await assert.rejects(()=>approve(a,id,stale));
 assert.equal((await source(a,personal)).document.intro,'المقدمة الجديدة');
 await approve(a,id,await receipt(a,id,personal));await approve(b,guestId,await receipt(b,guestId,guest));
 const frozen=await stored(a,id),guestFrozen=await stored(b,guestId);
 assert.ok((await usage(a,template)).historical>=1);t=await get(a,template);await save(a,template,t.revision,{body:'نص بعد الإصدار'});assert.deepEqual(await stored(a,id),frozen);
 await b.query('reset role');await b.query("update issuers set display_name='اسم لاحق' where id=$1",[issuer(3)]);await actor(b,3);
 await assert.rejects(()=>received(b,guestId)); // A historical link cannot override the explicit assignment.
 await actor(a,2);const gp=await received(a,guestId);assert.equal(gp.teacherName,'شيخ الاختبار');assert.equal(gp.personalChain.split('شيخ الاختبار').length,2);
 assert.ok((await received(a,guestId,gp)).created);
 await assert.rejects(()=>received(a,id));await actor(a,1);await assert.rejects(()=>received(a,id));
 await actor(a,5);await assert.rejects(()=>received(a,id));await a.query('reset role;set role anon');await assert.rejects(()=>received(a,id),/permission denied/);
 await actor(a,3);
 for(const old of historical.slice(0,4)){
  const candidate=await received(a,old);assert.equal(candidate.status,'review');assert.equal(candidate.holdingId,'');
  await assert.rejects(()=>received(a,old,candidate),/مراجعة علمية/);
 }
 const second=await received(a,historical[4]);assert.equal(second.status,'ready');
 const another=await received(a,historical[4],second);assert.ok(another.created);
 const preview=await received(a,id);assert.equal(preview.status,'ready');assert.equal(preview.holdingId,'');assert.equal(preview.original,sourceText);
 assert.equal(preview.personalChain,'كما أخذته عن الشيخ Synthetic 2، '+sourceText);assert.ok(!preview.personalChain.includes('المقدمة'));
 await assert.rejects(()=>received(a,id,preview,{5:null}),/تأكيد صريح/);
 await assert.rejects(()=>received(a,id,preview,{1:'stale'}));await assert.rejects(()=>received(a,id,preview,{2:'stale'}));
 await a.query('begin');assert.ok((await received(a,id,preview)).created);await a.query('rollback');assert.equal((await received(a,id)).holdingId,'');
 const [imported,retried]=await race(()=>received(a,id,preview),()=>received(b,id,preview));assert.notEqual(imported.holdingId,another.holdingId);assert.equal(imported.holdingId,retried.holdingId);assert.equal(retried.created,false);
 const h=await get(a,imported.holdingId);assert.equal(h.receivedMatnOrigin.author,'مؤلف المثال');assert.equal(h.receivedMatnOrigin.sourceCertificateId,id);assert.equal(h.receivedMatnOrigin.sourceSnapshotHash,preview.snapshotHash);
 await patch(a,imported.holdingId,{sanadText:'عن شيخ آخر بعد مراجعة شخصية',archived:true});
 assert.equal((await received(a,id,preview)).holdingId,imported.holdingId);
 await assert.rejects(()=>patch(a,imported.holdingId,{receivedMatnOrigin:{}}));
 const copyId=cert(87);await add(a,'mutoonHoldings',copyId,{ownerId:uid(3),copyFromHoldingId:imported.holdingId,...sourceFields,introductionId:''});
 const duplicate=await get(a,copyId);assert.deepEqual(duplicate.receivedMatnOrigin,h.receivedMatnOrigin);assert.equal(duplicate.receivedMatnImport,undefined);
 const importedRef={sourceType:'personal',guestId:'',issuerId:issuer(2),ownerId:uid(3),id:imported.holdingId,catalogId:catalog};
 await patch(a,imported.holdingId,{archived:false});assert.ok(await newDraft(a,importedRef));
 const beforeUnpublish=await received(a,historical[5]);
 await b.query('reset role');await b.query("update matn_catalog set status='draft',author='تعديل لاحق' where id=$1",[catalog]);await assert.rejects(()=>source(a,importedRef));
 assert.match((await received(a,id)).warning,/غير منشور/);
 await assert.rejects(()=>received(a,historical[5],beforeUnpublish),/راجع السند/);
 const unavailable=await received(a,historical[5]);assert.match(unavailable.warning,/غير منشور/);
 const archivedCatalogCopy=await received(a,historical[5],unavailable);assert.ok(archivedCatalogCopy.created);await assert.rejects(()=>source(a,{...importedRef,id:archivedCatalogCopy.holdingId}));

 assert.deepEqual(await stored(b,id),frozen);assert.deepEqual(await stored(b,guestId),guestFrozen);
 await assert.rejects(()=>b.query(rollback),/Rollback would remove/);await b.query('rollback');
 console.log('PASS received personal and guest Matn, explicit recipient precedence, frozen teacher, duplicate and concurrent import, rollback, provenance, subsequent issuance gate, template permissions, concurrent revision conflict, dependency counts and receipt invalidation');
};
