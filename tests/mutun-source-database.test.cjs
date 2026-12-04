const assert=require('node:assert/strict');
const fs=require('node:fs');
const migration='supabase/migrations/20261204050100_mutun_holding_associations.sql';
const rollback='database/rollback-mutun-holding-associations.sql';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

(async()=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite();
 const run=file=>db.exec(fs.readFileSync(file,'utf8'));
 const value=async(sql,args=[])=>(await db.query(sql,args)).rows[0].value;
 const count=table=>value('select count(*)::int as value from public.'+table);
 const actor=async n=>{
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",['10000000-0000-4000-8000-'+String(n).padStart(12,'0')]);
  await db.exec('set role authenticated');
 };
 try{
  await run('tests/fixtures/catalog-database.sql');
  await run('supabase/migrations/20261104125019_unified_matn_catalog.sql');
  await db.exec(`
   create table public.issuers(id uuid primary key,display_name text,print_profile jsonb,issuer_code text default '01');
   create table public.sanads(id uuid primary key default gen_random_uuid(),title text,body jsonb,issuer_id uuid references issuers);
   create function public.normalize_arabic(text) returns text immutable language sql as 'select lower(trim($1))';
   create table public.students(id uuid primary key default gen_random_uuid(), display_name text,search_name text generated always as (public.normalize_arabic(display_name)) stored);
   create table public.student_accounts(student_id uuid primary key references students,account_id uuid references accounts);
   create table public.certificate_subjects(code text primary key,kind text);
   insert into public.certificate_subjects values ('21','matn');
   alter table public.certificates add column draft jsonb default '{}',add column completion_date date,add column student_id uuid references students,add column sanad_id uuid references sanads,add column riwayah_code text references certificate_subjects;
   create table public.issuer_accounts(issuer_id uuid references issuers,account_id uuid references accounts, primary key(issuer_id,account_id));
   alter table public.certificates add column registration_number text, add column verification_token text, add column recipient_account_id uuid;
   create function public.register_matn_subject(uuid,text) returns text language sql as $$select '21'::text$$;
   create function public.reserve_certificate_number(uuid) returns text language plpgsql as $$begin if current_setting('fixture.fail_reservation',true)='on' then raise exception 'Reservation failure';end if;return 'fixture';end$$;
   create function private.reserve_certificate_number(uuid) returns text language sql as $$ select public.reserve_certificate_number($1) $$;
   grant select,insert,update on public.students,public.sanads,public.issuers to authenticated;
   grant select on public.certificate_subjects,public.certificate_snapshots to authenticated;
  `);
  const sql=name=>fs.readFileSync('supabase/migrations/'+name,'utf8');
  const foundation=sql('20261027195210_independent_foundation.sql');
  await db.exec(foundation.slice(foundation.indexOf('create function private.can_manage_issuer'),foundation.indexOf('revoke all on function private.is_staff')));
  const atomic=sql('20261027195307_atomic_finalization.sql');
  await db.exec(atomic.slice(atomic.indexOf('revoke all on function private.finalize_certificate'),atomic.lastIndexOf('commit;')));
  await run('supabase/migrations/20261110082014_serialize_certificate_finalization.sql');
  await run(migration);await run(rollback);await run(migration);
  const issuer=uuid(1),guest=uuid(2),one=uuid(10),two=uuid(11);
  const owner='10000000-0000-4000-8000-000000000002';
  await db.query("insert into issuers values ($1,'issuer',$2),($3,'guest','{}')",[issuer,{personalAccount:'00000000-0000-4000-8000-000000000002'},guest]);
  await db.query('insert into issuer_accounts values($1,$2)',[issuer,uuid(2)]);
  await actor(1);
  const catalog=await value('select public.save_matn_catalog($1) value',[{title:'Fixture',category:'التجويد',status:'published'}]);
  const holding={catalogId:catalog,name:'Fixture',sanadText:'Independent text',ownerId:owner};
  await actor(2);
  await db.query("insert into workspace_records(kind,id,payload) values ('mutoonHoldings',$1,$2),('mutoonHoldings',$3,$4)",[one,holding,two,{...holding,label:'Second'}]);
  await actor(1);
  await db.query("insert into workspace_records(kind,payload) values ('additionalShaykhExtensions',$1)",[{shaykhId:guest,mutoonJson:JSON.stringify([{...holding,id:one},{...holding,id:two,label:'Guest two'}])}]);
  const ref={id:two,issuerId:issuer,ownerId:owner,guestId:'',sourceType:'personal',catalogId:catalog};
  const guestRef={...ref,guestId:guest,issuerId:guest,sourceType:'additional',ownerId:'10000000-0000-4000-8000-000000000001'};
  const read=(key=ref)=>value('select read_matn_source($1,$2) value',[key.issuerId,key]);
  assert.equal((await read(guestRef)).holding.label,'Guest two');
  await assert.rejects(()=>read({...guestRef,id:'0'}),/Permanent holding ID/);
  assert.equal((await read(ref)).holding.label,'Second','admin can inspect a linked personal profile');
  assert.equal((await db.query('select id from workspace_records where id=$1',[two])).rows.length,1);
  assert.equal((await db.query("update workspace_records set payload=payload where id=$1 returning id",[two])).rows.length,0);
  await actor(2);await assert.rejects(()=>read(guestRef),/Issuer access|issuer mismatch/);
  const facts=await read();assert.equal(facts.holding.label,'Second');
  const {readMatnSourceDocument}=require('../.vercel/matn-tests/legacy/lib/readMatnSource.js');
  const sourceClient={rpc:async(name,{ref})=>{assert.equal(name,'read_matn_source');return {data:await read(ref)};}};
  const doc=await readMatnSourceDocument(sourceClient,issuer,ref);
  assert.equal(doc.sourceRevision,facts.revision);assert.equal(doc.sanad,holding.sanadText);assert.equal(doc.sourceMatn.label,'Second');
  const create=(document=doc,chain=facts.chain,key=uuid(20))=>value('select public.create_matn_draft($1,$2,$3,$4,$5,true,$6,$7) value',[document.sourceMatn.issuerId,{document},chain,key,'Fixture student','2026-12-01',{}]);
  const {assembleMatnCertificate}=require('../.vercel/matn-tests/legacy/lib/matnCertificate.js');
  assert.equal(facts.chain,assembleMatnCertificate({name:doc.bookName,sanadText:doc.sanad,wordingText:doc.wording},doc.intro,doc.end));
  for(const field of ['bookName','sanad','wording','intro','end','heading','formats']){
   await assert.rejects(()=>create({...doc,[field]:'inconsistent'}),/differs from the selected source/);
  }
  await assert.rejects(()=>create(doc,'different chain'),/differs from the selected source/);
  await db.exec("set fixture.fail_reservation='on'");
  await assert.rejects(()=>create(),/Reservation failure/);
  for(const table of ['students','sanads','certificates'])assert.equal(await count(table),0);
  await db.exec("set fixture.fail_reservation='off'");
  const cert=await create();
  const metadata=await value("select body->'editor'->>'matnFormatting' value from sanads");
  const other=await read({...ref,id:one});
  const confirm=(source,previous,binding=null,raw=metadata)=>db.query('select public.confirm_matn_source($1,$2,$3,$4,$5,$6)',[cert,binding,raw,source.document.sourceMatn,source.revision,previous]);
  const patch=(id,fields)=>db.query('update workspace_records set payload=payload||$1 where id=$2',[fields,id]);
  await patch(two,{label:'Renamed'});
  await assert.rejects(()=>confirm(other,facts.revision),/Previous source changed/);
  await confirm(other,(await read()).revision);
  await assert.rejects(()=>confirm(other,facts.revision),/Draft changed/);
  const replacement=other.document.sourceMatn;
  await assert.rejects(()=>db.query("update certificates set draft=draft-'matnSource' where id=$1",[cert]),/Confirm the reviewed/);
  await assert.rejects(()=>db.query("update sanads set body='{}'"),/reviewed Matn/);
  await assert.rejects(()=>db.query("insert into certificates(issuer_id,riwayah_code) values($1,'21')",[issuer]),/reviewed Matn/);
  await assert.rejects(()=>db.query("insert into sanads(issuer_id,body) values($1,$2)",[issuer,{editor:{matnCode:'21'}}]),/reviewed Matn/);
  await patch(two,{sanadFormatting:'malformed'});
  await assert.rejects(()=>readMatnSourceDocument(sourceClient,issuer,ref));
  await patch(two,{archived:true,sanadFormatting:'[]'});await assert.rejects(read,/Inactive/);

  // A privileged fixture import represents a historical row already in place.
  const legacyDoc={document:{bookName:'Fixture',sanad:holding.sanadText,sourceMatn:{id:'0',ownerId:owner,catalogId:catalog}}};
  await db.exec('reset role');
  await db.query("update sanads set body=jsonb_set(body,'{editor,matnFormatting}',to_jsonb($1::text))",[JSON.stringify(legacyDoc)]);
  await db.query("update certificates set draft=draft-'matnSource'");
  await actor(2);
  const review=async()=>{
   const sid=await value('select sanad_id value from certificates where id=$1',[cert]);
   const current=await read({...replacement,reviewSanadId:sid});
   return {document:current.document,chain:current.chain,issuerDisplayName:'Shaykh',footerProfile:{footerLineStyles:'',printedName:'',scientificQualification:'',showScientificQualification:true,teachingRole:'',showTeachingRole:true,madrasaName:'',showMadrasaName:true,madrasaPlace:'',showMadrasaPlace:true,centerStampText:''},approval:{studentId:uuid(20),studentName:'Fixture student',completionDate:'2026-12-01',style:null}};
  };
  const getTicket=reviewed=>value('select public.review_matn_approval($1,$2) value',[cert,reviewed]);
  const font={font:'KSA Regular',size:9,color:'primary'};
  const settings={borderColor:'#123456',accentColor:'#654321',typography:{reading:font,sanad:font,conclusion:font,shaykh:font},phrases:[]};
  const approve=(receipt,extra={},appearance=settings)=>value('select public.finalize_certificate($1,$2) value',[cert,{formatting:JSON.stringify({approvalReceipt:receipt,settings:appearance}),...extra}]);
  await assert.rejects(()=>approve(uuid(80)),/Permanent holding ID/);
  await patch(two,{archived:false});
  const historic=()=>confirm(other,null,null,JSON.stringify(legacyDoc));
  await assert.rejects(historic,/unique exact match/);
  await patch(two,{sanadText:'distinct'});await historic();

  let reviewed=await review();
  for(const field of ['chain','issuerDisplayName','footerProfile','approval','document']){
   await assert.rejects(()=>getTicket({...reviewed,[field]:'incorrect'}),/Preview differs/);
  }
  await assert.rejects(()=>approve(uuid(80)),/Refresh the reviewed/);
  let ticket=await getTicket(reviewed);
  await assert.rejects(()=>approve(ticket,{chain:'incorrect'}),/Unexpected Matn/);
  await assert.rejects(()=>approve(ticket,{},{...settings,matnHeading:{mainHeightPt:1000}}),/Invalid certificate appearance/);
  await db.exec('reset role');
  await db.query('insert into student_accounts values($1,$2)',[uuid(20),uuid(4)]);
  await actor(2);
  await assert.rejects(()=>approve(ticket),/Refresh the reviewed/);
  ticket=await getTicket(reviewed);
  for(const [field,kind,key] of [['introductionId','introduction',uuid(40)],['conclusionId','conclusion',uuid(41)]]){
   await db.query("insert into workspace_records(kind,id,payload) values('mutoonTextTemplates',$1,$2)",[key,{ownerId:owner,kind,body:'Fixture '+kind}]);
   await patch(one,{[field]:key});
   await assert.rejects(()=>approve(ticket),/Refresh the reviewed/);
   reviewed=await review();ticket=await getTicket(reviewed);
  }
  await patch(one,{sanadFormatting:JSON.stringify([{text:'Independent',start:0,end:11,indent:0,bold:true,center:false}])});
  await assert.rejects(()=>approve(ticket),/Refresh the reviewed/);
  assert.equal(await count('certificate_snapshots'),0);
  await actor(1);
  const delegated=await read({...ref,id:one});assert.ok(await create(delegated.document,delegated.chain));
  const guestFacts=await read(guestRef);assert.ok(await create(guestFacts.document,guestFacts.chain));
  await actor(2);
  reviewed=await review();ticket=await getTicket(reviewed);
  await approve(ticket);
  const snapshot=()=>value('select content value from certificate_snapshots where certificate_id=$1',[cert]);
  const frozen=await snapshot(),fmt=JSON.parse(frozen.formatting);
  assert.deepEqual(fmt.matnDocument,reviewed.document);assert.equal(fmt.matnApproval.recipientAccount,uuid(4));assert.deepEqual(fmt.settings,settings);assert.equal(frozen.chain,reviewed.chain);
  await patch(one,{wordingText:'later wording'});await approve(ticket);assert.deepEqual(await snapshot(),frozen);
  const noCatalog={...holding,catalogId:undefined};
  for(const [n,title] of [[51,'First book'],[52,'Second book']]){
   await db.query("insert into workspace_records(kind,id,payload) values('mutoonHoldings',$1,$2)",[uuid(n),{...noCatalog,name:title}]);
  }
  const uncatalogued=async n=>read({...ref,catalogId:undefined,id:uuid(n)});
  const first=await uncatalogued(51),second=await uncatalogued(52);
  const unlinked=await create(first.document,first.chain);
  const raw=await value("select s.body->'editor'->>'matnFormatting' value from sanads s join certificates c on c.sanad_id=s.id where c.id=$1",[unlinked]);
  await assert.rejects(()=>db.query('select confirm_matn_source($1,null,$2,$3,$4,$5)',[unlinked,raw,second.document.sourceMatn,second.revision,first.revision]),/same matn/);
  await actor(3);await assert.rejects(()=>read(replacement),/Issuer access/);
  await db.exec('reset role');
  const foreignIssuer=uuid(30),foreignOwner='10000000-0000-4000-8000-000000000003';
  await db.query("insert into issuers values($1,'Second issuer',$2)",[foreignIssuer,{personalAccount:uuid(3)}]);
  await db.query('insert into issuer_accounts values($1,$2)',[foreignIssuer,uuid(3)]);
  await actor(3);
  await db.query("insert into workspace_records(kind,id,payload) values('mutoonHoldings',$1,$2)",[uuid(31),{...holding,ownerId:foreignOwner,sanadText:'Separate lineage'}]);
  assert.equal((await read({...ref,id:uuid(31),ownerId:foreignOwner,issuerId:foreignIssuer})).document.sanad,'Separate lineage');
  await db.exec('reset role');await db.query('update accounts set can_issue=false where id=$1',[uuid(1)]);
  await actor(1);
  const inspection=await read({...ref,id:one});
  await assert.rejects(()=>create(inspection.document,inspection.chain),/Issuing capability required/);
  await actor(4);await assert.rejects(()=>getTicket(reviewed));await assert.rejects(()=>read(replacement),/Issuer access/);
  await db.exec('reset role;set role anon');await assert.rejects(read,/permission denied/);
  await db.exec('reset role');await assert.rejects(()=>run(rollback),/unique index/);
  await db.exec('rollback');assert.equal(await count('certificate_snapshots'),1);
  console.log('PASS authoritative draft, reviewed historical and uncatalogued associations, issuer authorization, direct approval, stale templates and formats, immutable retry, atomic rollback');
 }finally{await db.close();}
})().catch(error=>{console.error(error.message,error.where||'');process.exitCode=1;});
