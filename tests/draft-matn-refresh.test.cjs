const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),swc=require('next/dist/build/swc');
(async()=>{
 await swc.loadBindings();const presentation=require(path.resolve('.vercel/matn-tests/legacy/lib/matnPresentation.js')),matn=require(path.resolve('.vercel/matn-tests/legacy/lib/matnCertificate.js'));
 const original={editorVersion:2,bookName:'الجزرية',intro:'مقدمة قديمة',wording:'إجازة قديمة',sanad:'سند قديم',end:'خاتمة قديمة',sourceMatn:{id:'0',guestId:'guest',ownerId:'owner',name:'الجزرية'}};
 let source={id:'11111111-1111-4111-8111-111111111111',name:'الجزرية',sanadText:'سند قديم',wordingText:'أجزت {{mujaaz}}',introductionId:'intro',conclusionId:'end',sanadFormatting:JSON.stringify([{text:'جديد',start:4,end:8,bold:true,center:false,indent:0}])},sources=[source],personal=[],snapshots=[],frozen,finalizeCalls=0,admin=true,subject='matn',catalog=null;
 const sanad={id:'sid',shaykh:['owner'],additionalShaykh:'guest',matnCode:'21',chain:'نسخة سابقة',matnFormatting:JSON.stringify({document:original})},cert={id:'cert',shaykh:['owner'],additionalShaykh:'guest',sanad:['sid'],studentName:'طالب تجريبي',publicationStatus:'draft'};
 const templates=[{id:'intro',body:'مقدمة جديدة'},{id:'end',body:'خاتمة جديدة'}];
 const ticket="00000000-0000-4000-8000-000000000021";let reviewedState;
 const client={from:table=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:table==='matn_catalog'?catalog:{draft:{certificatePrintStyle:{version:1,printMode:'none'}}}}),single:async()=>({data:table==='certificate_subjects'?{kind:subject}:{content:frozen}})})})}),rpc:async(name,{snapshot,reviewed})=>{if(name==='review_matn_approval'){reviewedState=structuredClone(reviewed);return {data:ticket};}assert.equal(name,'finalize_certificate');finalizeCalls++;const intent=JSON.parse(snapshot.formatting);assert.equal(intent.approvalReceipt,ticket);assert.deepEqual(Object.keys(snapshot),['formatting']);frozen={chain:reviewedState.chain,heading:'إجازة',formatting:JSON.stringify({matnDocument:reviewedState.document,settings:intent.settings,printMode:'number',headerPosition:'fixed',footerWidthLinked:true})};cert.publicationStatus='final';return {error:null}}};
 const zite={asaneed:{findOne:async()=>sanad,update:async()=>{throw Error('must not rewrite source')}},mutoonHoldings:{findAll:async()=>({records:personal})},additionalShaykhExtensions:{findAll:async()=>({records:[{shaykhId:'guest',mutoonJson:JSON.stringify(sources)}]})},mutoonTextTemplates:{findAll:async()=>({records:templates})},sanadPrintStyles:{findAll:async()=>({records:[]})},certificateSnapshots:{findAll:async()=>({records:snapshots})},certificates:{findOne:async()=>cert},shaykhPrintProfiles:{findAll:async()=>({records:[]})},auth:{findAllUsers:async()=>({records:[{id:'owner',name:'المجيز'}]})},additionalShaykhs:{findAll:async()=>({records:[{id:'guest',name:'شيخ تجريبي'}]})},assetSources:{findAll:async()=>({records:[]})}};
 async function loadRevision(){const code=(await swc.transform(fs.readFileSync('legacy/lib/matnReviewRevision.ts','utf8'),{jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}})).code;const mod=new Module(__filename,module);mod._compile(code,__filename);return mod.exports;}
 const common={'../lib/matnReviewRevision':await loadRevision(),'./reviewedLegacyPreparedRefresh':{ReviewedLegacySourceError:class extends Error{},reviewedLegacySource:()=>undefined},'zitejs/db':{zite},'zitejs/backend':{createEndpoint:x=>x},'../compat/context':{context:()=>({client,scope:{},account:{role:'admin'}})},'../lib/admin':{isAppAdmin:async()=>admin},'./certificateAppearance':{personalAppearance:async()=>null},'./matnPresentation':presentation,'../lib/matnPresentation':presentation,'../lib/qiraatHeadingSettings':require(path.resolve('.vercel/matn-tests/legacy/lib/qiraatHeadingSettings.js')),'./matnCertificate':matn,'../lib/certificateRegistration':{ensureCertificateRegistration:async()=> '26030121'},'../lib/artworkCatalog':{artworkListSchema:require('zod').z.array(require('zod').z.any())}};
 async function load(file,extras={}){const {code}=await swc.transform(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});const mod=new Module(path.resolve(file),module);mod.paths=module.paths;mod.require=id=>id in extras?extras[id]:id in common?common[id]:id.startsWith('.')?{}:require(id);mod._compile(code,path.resolve(file));return mod.exports;}
 const collector=await load('legacy/lib/certificateSnapshot.ts');const preview=(await load('legacy/api/certificateDraftPreview.ts',{'../lib/certificateSnapshot':collector})).default;const finalize=(await load('legacy/api/finalizeCertificate.ts',{'../lib/certificateSnapshot':collector})).default;
 const ctx={user:{id:'owner',email:'fixture@example.test'}},read=async()=>preview.execute({input:{certificateId:'cert'},context:ctx});
 let p=await read();assert.ok(p.chain.includes('سند قديم'));assert.ok(p.chain.includes('مقدمة جديدة'));assert.ok(p.chain.includes('أجزت mujaaz'));assert.equal(JSON.parse(p.formatting).matnDocument.sanad,'سند قديم');assert.equal(JSON.parse(p.formatting).matnDocument.formats[0].text,'جديد');assert.equal(sanad.chain,'نسخة سابقة');assert.equal(JSON.parse(p.formatting).matnDocument.sourceMatn.id,source.id);
 templates[0].status='draft';await assert.rejects(read,/غير متاح/);templates[0].status='published';
 sources=[{id:'other',name:'متن آخر',sanadText:'لا تختاره'},source];p=await read();assert.ok(p.chain.includes('سند قديم'),'legacy reference resolves only exact unique chain after reordering');
 snapshots=[{ownerId:'owner',chain:'نسخة تاريخية'}];

 // No draft can use a historical snapshot when the linked sanad itself is
 // missing, inaccessible, or owned by another issuer. Legacy documents without
 // verifiable structured matn data are blocked, not rewritten.
 const fetchSanad=zite.asaneed.findOne,fetchSnapshots=zite.certificateSnapshots.findAll;
 let invalidFallbackReads=0;
 zite.certificateSnapshots.findAll=async()=>{invalidFallbackReads++;return {records:snapshots}};
 const verifyDraftDenial=async(pattern)=>{
  await assert.rejects(read,pattern);
  await assert.rejects(()=>collector.getDraftSanadForCertificate('sid','owner','cert'),pattern);
 };
 zite.asaneed.findOne=async()=>null;await verifyDraftDenial(/السند غير موجود/);
 zite.asaneed.findOne=async()=>{throw Error('lookup failed')};await verifyDraftDenial(/السند غير موجود/);
 zite.asaneed.findOne=async()=>({...sanad,shaykh:['another']});await verifyDraftDenial(/السند غير موجود/);
 zite.asaneed.findOne=fetchSanad;
 const structuredFormatting=sanad.matnFormatting;
 for(const invalid of ['{}','{"document":null}','{"document":{"bookName":"الجزرية"}}','invalid-json']){
  sanad.matnFormatting=invalid;await verifyDraftDenial(/راجع السند المرتبط/);
 }
 sanad.matnFormatting=structuredFormatting;
 assert.equal(invalidFallbackReads,0,'invalid source must never read historical fallback');
 zite.certificateSnapshots.findAll=fetchSnapshots;

 source.sanadText='سند أحدث';await assert.rejects(read,/راجع السند المرتبط/);
 sources=[source,{...source,id:'another'}];await assert.rejects(read,/راجع السند المرتبط/);sources=[source];
 original.sourceMatn={id:source.id,guestId:'guest',ownerId:'owner',name:'الجزرية'};sanad.matnFormatting=JSON.stringify({document:original});source.name='اسم جديد';p=await read();assert.equal(JSON.parse(p.formatting).matnDocument.bookName,'اسم جديد','persistent ID survives rename');
 sources=[{...source,id:'replacement'}];await assert.rejects(read,/راجع السند المرتبط/);sources=[source];
 sanad.additionalShaykh='';cert.additionalShaykh='';original.sourceMatn={id:'mine',ownerId:'owner',name:'الجزرية'};sanad.matnFormatting=JSON.stringify({document:original});personal=[{...source,id:'mine',ownerId:'owner'}];p=await read();assert.ok(p.chain.includes('سند أحدث'),'personal holding refreshed too');personal[0].ownerId='someone';await assert.rejects(read,/راجع السند المرتبط/);personal[0].ownerId='owner';
 personal[0].catalogId='catalog';
 catalog={status:'published',title:'عنوان من الفهرس',artwork_number:'12',heading:{...presentation.DEFAULT_MATN_HEADING,mainHeightPt:48}};
 const readDocument=async()=>JSON.parse((await read()).formatting).matnDocument;
 let document=await readDocument();
 assert.equal(document.bookName,catalog.title);assert.equal(document.headingArtworkNumber,'12');assert.equal(document.heading.mainHeightPt,48);catalog.status='draft';await assert.rejects(read,/المتن المشترك غير متاح/);catalog.status='published';
 const personalFormatting={version:2,formats:[],heading:{...presentation.DEFAULT_MATN_HEADING,mainHeightPt:63}};
 personal[0].sanadFormatting=JSON.stringify(personalFormatting);
 catalog.title='عنوان منشور محدّث';catalog.heading.mainHeightPt=52;
 document=await readDocument();
 assert.equal(document.bookName,catalog.title);assert.equal(document.heading.mainHeightPt,63);assert.equal(document.wording,source.wordingText);
 const t={font:'KSA Regular',size:9.5,color:'primary'},settings={borderColor:'#123456',accentColor:'#654321',typography:{reading:t,sanad:t,conclusion:t,shaykh:t},phrases:[]};let reviewed=(await read()).previewRevision;const issue=()=>finalize.execute({input:finalize.inputSchema.parse({certificateId:'cert',settings,approvalReceipt:ticket,previewRevision:reviewed,printMode:'qr'}),context:ctx});const beforeInvalid=finalizeCalls;zite.asaneed.findOne=async()=>null;await assert.rejects(issue,/السند غير موجود/);zite.asaneed.findOne=fetchSanad;const savedFormatting=sanad.matnFormatting;sanad.matnFormatting='{}';await assert.rejects(issue,/راجع السند المرتبط/);sanad.matnFormatting=savedFormatting;assert.equal(finalizeCalls,beforeInvalid,'invalid drafts never publish');personal[0].ownerId='someone';await assert.rejects(issue,/راجع السند المرتبط/);personal[0].ownerId='owner';templates[1].status='draft';await assert.rejects(issue,/غير متاح/);assert.equal(frozen,undefined);templates[1].status='published';personal[0].label='اسم مراجع';await assert.rejects(issue,/المعاينة الجديدة/);reviewed=(await read()).previewRevision;const final=await issue();assert.ok(final.chain.includes('سند أحدث'));assert.equal(JSON.parse(frozen.formatting).printMode,'number');assert.equal(JSON.parse(frozen.formatting).headerPosition,'fixed');assert.equal(JSON.parse(frozen.formatting).footerWidthLinked,true);const saved=JSON.stringify(frozen);personal[0].sanadText='تغيير بعد النشر';catalog.title='تعديل بعد الإصدار';templates[0].body='مقدمة لاحقة';await assert.rejects(read,/نهائية/);assert.equal(JSON.stringify(frozen),saved,'finalized content stays frozen');assert.equal(JSON.parse(frozen.formatting).matnDocument.sanad,'سند أحدث');assert.equal(sanad.chain,'نسخة سابقة');
 const retryInput=finalize.inputSchema.parse({certificateId:'cert',settings:{...settings,borderColor:'#000000'}});
 assert.deepEqual(await finalize.execute({input:retryInput,context:ctx}),final,'retry returns the first snapshot despite source and print-setting changes');
 assert.equal(finalizeCalls,1,'retry makes no publication call');
 admin=false;
 await assert.rejects(()=>finalize.execute({input:retryInput,context:{user:{id:'other'}}}),/صلاحية/);
 cert.publicationStatus='draft';await assert.rejects(()=>preview.execute({input:{certificateId:'cert'},context:{user:{id:'other'}}}),/غير متاحة/);
 admin=true;const guest={id:'guest',name:'شيخ تجريبي',readingsJson:'[]'};zite.additionalShaykhs.findOne=async()=>guest;zite.additionalShaykhs.update=async({record})=>Object.assign(guest,record);zite.additionalShaykhReadingSanads={findAll:async()=>({records:[]})};zite.additionalShaykhExtensions.findAll=async()=>({records:[{id:'ext',shaykhId:'guest',mutoonJson:JSON.stringify(sources)}]});zite.additionalShaykhExtensions.update=async({record})=>{sources=JSON.parse(record.mutoonJson);};
 const guestKubra=await load('legacy/lib/guestKubra.ts');const sharedShaykhSanad=await load('legacy/lib/sharedShaykhSanad.ts');const orderedSanads=await load('legacy/lib/orderedSanads.ts',{'zod':require('zod')});const extra=(await load('legacy/api/additionalShaykhs.ts',{'../lib/guestKubra':guestKubra,'../lib/sharedShaykhSanad':sharedShaykhSanad,'../lib/orderedSanads':orderedSanads})).default;const save=async mutoon=>extra.execute({input:extra.inputSchema.parse({action:'save',id:'guest',name:guest.name,mutoon}),context:ctx});
 await assert.rejects(()=>save([{name:"عمل",category:"تصنيف",sanadText:"سند"}]),/category/);sources=[];
 const firstSave=await save([{name:'الجزرية',category:'التجويد',sanadText:'سند متصل'}]);const assigned=firstSave.sheikhs[0].mutoon[0];assert.match(assigned.id,/^[a-f0-9-]{36}$/);const reopened=await save([{...assigned,sanadText:'سند معدل'}]);assert.equal(reopened.sheikhs[0].mutoon[0].id,assigned.id,'ordinary edit preserves stable ID');await assert.rejects(()=>save([assigned,assigned]),/Duplicate/);

 // Exercise the production certificate resolver used by both preview and finalization.
 // The exact route planner itself is covered by the sanad consistency suite.
 let pin={routeId:'route-1070',routeRevision:9,parentRevision:2,sourceId:'old-source'},seen=[],lookupFailure=false,missingHolding=false,wrongOwner=false,duplicate=false,stale=false,missingParts=false;
 const preserved={id:'prepared-sid',shaykh:['owner'],chain:'personal | corrected | suffix'};
 const prep={id:'prep',ownerId:'owner',sanadId:preserved.id,holdingId:'holding',rawi:'ابن وردان',routeRefresh:pin};
 const holding={id:'holding',ownerId:'owner',qariId:'abujafar',junction:'ubaydi',personalChain:'personal'};
 const savedSnapshot={ownerId:'owner',chain:'historical snapshot',formatting:'unchanged'};
 const originalSnapshot=JSON.stringify(savedSnapshot);
 const lib={chains:[],people:[]};
 let writes=0,readsOfSnapshot=0;
 let reviewedLegacy=false,legacyStale=false;
 class LegacyError extends Error {}
 const quranZite={asaneed:{findOne:async()=>preserved,update:async()=>{writes++;}},preparedIjazahs:{findAll:async({filters})=>{assert.equal(filters.ownerId,'owner');return {records:duplicate?[prep,{...prep,id:'another'}]:[prep]};}},ijazahHoldings:{findOne:async()=>{if(missingHolding)throw Error('missing');return {...holding,ownerId:wrongOwner?'other':'owner'};}},sanadSections:{findAll:async()=>({records:[]})},certificateSnapshots:{findAll:async()=>{readsOfSnapshot++;return {records:[savedSnapshot]};}}};
 const quran=await load('legacy/lib/certificateSnapshot.ts',{
  'zitejs/db':{zite:quranZite},
  './assembleHoldingIjazah':{assembleHoldingIjazah:async(h)=>({chain:h.personalChain+' | old | suffix',missing:missingParts?['source']:[]})},
  './personalSanadValidation':{canUsePersonalSanad:()=>true,sanadInChain:(chain,prefix)=>chain.startsWith(prefix),sanadBlockMessage:'invalid prefix'},
  '../../lib/sanad-library':{loadBuilderLibrary:async(c,uid)=>{assert.equal(c,client);assert.equal(uid,'owner');if(lookupFailure)throw Error('library unavailable');return lib;}},
  './reviewedLegacyPreparedRefresh':{ReviewedLegacySourceError:LegacyError,reviewedLegacySource:()=>reviewedLegacy,verifyReviewedLegacyPrepared:(chain,h,p,rawi,l)=>{assert.equal(chain,preserved.chain);assert.equal(h.ownerId,'owner');assert.equal(p,prep);assert.equal(l,lib);if(legacyStale)throw new LegacyError('changed source');return {chain,changed:false};}},
  './preparedRouteRefresh':{planPreparedRefresh:(chain,h,rawi,selection,library)=>{assert.equal(library,lib);assert.equal(h.personalChain,'personal');assert.equal(h.junction,'ubaydi');assert.equal(rawi,prep.rawi);assert.equal(selection,prep.routeRefresh);seen.push(rawi);if(stale)throw Error('stale reviewed route');return {chain:chain.replace(' | old | ',' | corrected | ')};}}
 });
 const resolve=()=>quran.getDraftSanadForCertificate(preserved.id,'owner','cert');
 for(const rawi of ['ابن وردان','رَوح']){prep.rawi=rawi;assert.deepEqual(await resolve(),{chain:preserved.chain,source:'current'});assert.equal(await quran.getCurrentSanadForIssuance(preserved.id,'owner',{persist:false}),preserved.chain);}
 assert.deepEqual(seen,['ابن وردان','ابن وردان','رَوح','رَوح']);
 stale=true;await assert.rejects(resolve,/stale reviewed route/);stale=false;
 lookupFailure=true;await assert.rejects(resolve,/library unavailable/);lookupFailure=false;
 missingParts=true;await assert.rejects(resolve,/غير مكتمل/);missingParts=false;
 missingHolding=true;await assert.rejects(resolve,/حُذفت/);missingHolding=false;
 wrongOwner=true;await assert.rejects(resolve,/حُذفت/);wrongOwner=false;
 duplicate=true;await assert.rejects(resolve,/تعددت/);duplicate=false;
 assert.equal(readsOfSnapshot,0,'pinned failures cannot fall back to stale historical certificates');
 prep.routeRefresh=undefined;assert.deepEqual(await resolve(),{chain:'personal | old | suffix',source:'current'});
 missingHolding=true;assert.deepEqual(await resolve(),{chain:'historical snapshot',source:'saved'});
 assert.equal(readsOfSnapshot,1,'unlinked historical drafts retain existing owner-bound fallback');
 missingHolding=false;reviewedLegacy=true;
 assert.deepEqual(await resolve(),{chain:preserved.chain,source:'current'});
 legacyStale=true;await assert.rejects(resolve,/changed source/);legacyStale=false;
 lookupFailure=true;await assert.rejects(resolve,/library unavailable/);lookupFailure=false;
 duplicate=true;await assert.rejects(resolve,/تعددت/);duplicate=false;
 assert.equal(readsOfSnapshot,1,'reviewed legacy failure cannot fall back to stale snapshot');

 // Every affected standard reading must reject known obsolete clauses even
 // if the generic historical fallback is eligible or an additional shaykh
 // or ordered chain bypasses the preparation pin.
 const cases=[
 ['برواية رَوح عن الإمام يعقوب الحضرمي من طَرِيقَيِ الدُّرَّةِ والتَّحْبِيرِ','محمد بن محمد الجزري، عن أبي محمد عبد الرحمن بن أحمد البغدادي،','محمد بن محمد الجزري، عن أبي المعالي محمد بن أحمد ابن اللبان الدمشقي،'],
 ['برواية ابن وردان عن الإمام أبي جعفر من طريقي الدرة والتحبير','عن أبي حفص عمر بن الحسن الدمشقي، عن أبي الحسن علي بن أحمد المقدِسي','عن أبي عبد الله محمد بن عبد الرحمن الحنفي، عن أبي عبد الله محمد بن أحمد الصائغ المصري'],
 ['برواية ابن جمّاز عن الإمام أبي جعفر من طريقي الدرة والتحبير','عن أبي علي الحسن بن الفضل الشرمقاني،','عن أبي علي الحسن بن أبي الفضل الشرمقاني،'],
 ['برواية خلف عن الإمام حمزة الزيات مِن طَرِيقَيِ الشَّاطِبِيَّةِ وَالتَّيسِيرِ','عن أبي الحسن إدريس بن عبد الكريم الحداد،','عن أبي الحسن إدريس بن عبد الكريم الحداد الكوفي،']
 ];
 for(const [heading,oldText,newText] of cases){
  const old='【بيان القراءة:'+heading+'】\nمقدمة مخصصة، '+oldText+' خاتمة محفوظة';
  const corrected=old.replace(oldText,newText);
  assert.throws(()=>quran.assertCurrentDraftSanad(old),/نصًا قديمًا/);
  assert.equal(quran.assertCurrentDraftSanad(corrected),corrected);
  assert.equal(quran.assertCurrentDraftSanad(old.replace(heading,'من طريق المستنير')),old.replace(heading,'من طريق المستنير'));
  // A missing holding can still preview an unrelated safe historical
  // snapshot, but never a snapshot with known obsolete wording.
  reviewedLegacy=false;missingHolding=true;savedSnapshot.chain=old;
  await assert.rejects(resolve,/نصًا قديمًا/);
  savedSnapshot.chain=corrected;
  assert.deepEqual(await resolve(),{chain:corrected,source:'saved'});
  missingHolding=false;preserved.orderedSanads={version:1};preserved.chain=old;
  await assert.rejects(resolve,/نصًا قديمًا/);
  await assert.rejects(()=>quran.getCurrentSanadForIssuance(preserved.id,'owner',{persist:false}),/نصًا قديمًا/);
  preserved.chain=corrected;
  assert.deepEqual(await resolve(),{chain:corrected,source:'current'});
  delete preserved.orderedSanads;
 }
 savedSnapshot.chain='historical snapshot';
 preserved.chain='personal | corrected | suffix';
 // Exercise the server's final approval guard, not just its helper.
 const safeFinalize=(await load('legacy/api/finalizeCertificate.ts',{'../lib/certificateSnapshot':{getDraftSanadForCertificate:quran.getDraftSanadForCertificate,collectSnapshotFormatting:async()=>JSON.stringify({phrases:[]})}})).default;
 cert.sanad=[preserved.id];cert.publicationStatus='draft';
 preserved.orderedSanads={version:1};preserved.chain='【بيان القراءة:'+cases[0][0]+'】\n'+cases[0][1];
 const beforeCalls=finalizeCalls;
 await assert.rejects(()=>safeFinalize.execute({input:{certificateId:'cert',settings},context:ctx}),/نصًا قديمًا/);
 assert.equal(finalizeCalls,beforeCalls);
 preserved.chain='【بيان القراءة:'+cases[0][0]+'】\n'+cases[0][2];
 await assert.rejects(()=>safeFinalize.execute({input:{certificateId:'cert',settings,expectedChain:'stale preview'},context:ctx}),/تغير نص السند/);
 assert.equal(finalizeCalls,beforeCalls);
 delete preserved.orderedSanads;
 console.log('PASS obsolete draft snapshot and current text blocked for four readings, scoped Kubra preservation, final approval rejects stale reviewed text');
 assert.equal(writes,0,'draft resolution must never rewrite a sanad or historical snapshot');
 assert.equal(JSON.stringify(savedSnapshot),originalSnapshot);
 console.log('PASS certificate draft and issuance route pin, fail-closed stale or ambiguous pin, preserved historical fallback and no writes');
 console.log('PASS: actual preview/finalize use current guest/personal matn text, templates and formats; stable IDs survive reorder/rename; deleted/other-owner links do not switch; finalized snapshot stays immutable');
})().catch(e=>{console.error(e);process.exitCode=1});
