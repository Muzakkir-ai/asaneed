const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),swc=require('next/dist/build/swc');

async function exerciseOrderedSanads({ createDraft, reserve, publish } = {}){
 await swc.loadBindings();
 const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const owner=id(1),guestId=id(2),jazari=id(3);
 const names=['الشيخ أَحْمَد','الشيخ بَكْر','الشيخ حَسَن','الشيخ خَالِد','الشيخ زَيْد','الشيخ سَعِيد'];
 const variants=names.map((name,i)=>({id:id(10+i),shaykhId:guestId,qariId:'asim',rawi:'حفص',variantName:name,junction:'jazari',
  personalPersonIds:[id(20+i),jazari],sanadText:'كما أخذته عن '+name+'، عن الإمام ابن الجزري'}));
 const guest={id:guestId,name:'شيخ تجريبي',junction:'jazari',personalChain:'كما أخذته عن شيخ رابع، عن الإمام ابن الجزري',sharedSughraSanad:true,
  readingsJson:JSON.stringify(['حفص','شعبة'].map(rawi=>({qariId:'asim',rawi})))};
 const sections=[{id:'intro',title:'مقدمة',sectionType:'introduction',body:'مقدمة تجريبية'},
  ...['من الإمام ابن الجزري إلى الإمام الداني — القراء السبعة','CHAIN:asim:حفص','CHAIN:asim:sahaba','CHAIN:asim:prophet']
   .map((title,i)=>({id:'section-'+i,title,sectionType:'chain',body:['عن الإمام الداني','عن القارئ التجريبي','عن الصحابي التجريبي','عن رسول الله ﷺ'][i]}))];
 const holdings=variants.map(v=>({...v,ownerId:owner,personalChain:v.sanadText,shortName:v.variantName,introductionId:'intro'}));
 const sanads=[],certs=[],snapshots=[];
 let admin=true,finalized;
 const entity=rows=>({findAll:async()=>({records:structuredClone(rows)}),findOne:async({id})=>structuredClone(rows.find(r=>r.id===id)),
  update:async({id,record})=>structuredClone(Object.assign(rows.find(row=>row.id===id),record)),
  create:async({record})=>{const row=structuredClone({...record,id:crypto.randomUUID()});rows.push(row);if(rows===certs&&createDraft)await createDraft(row);return row;}});
 const db={additionalShaykhs:entity([guest]),additionalShaykhExtensions:entity([]),additionalShaykhReadingSanads:entity(variants),
  sanadSections:entity(sections),ijazahHoldings:entity(holdings),asaneed:entity(sanads),certificates:entity(certs),
  certificateSnapshots:entity(snapshots),students:entity([]),sanadPrintStyles:entity([]),riwayahPrintColors:entity([]),
  preparedIjazahs:entity([]),shaykhPrintProfiles:entity([]),assetSources:entity([]),
  auth:{findAllUsers:async()=>({records:[{id:owner,name:'مُجيز تجريبي'}]})}};
 const client={from(table){return {select(){return this;},eq(){return this;},range:async()=>({data:[]}),
  single:async()=>({data:table==='certificate_snapshots'?{content:finalized}:null})};},
  rpc:async(name,payload)=>{assert.equal(name,'finalize_certificate');finalized=publish?await publish(payload):structuredClone(payload.snapshot);return {error:null};}};
 const context={user:{id:owner,email:'fixture@example.invalid'}};
 const node=person_id=>({person_id,route_source:false});
 const library={books:[{id:id(40),title:'المستنير',author_id:id(43)}],chains:[
  {id:id(42),kind:'book',book_id:id(40),confirmed:true,branches:[[node(jazari)]]},
  {id:id(41),kind:'route',book_id:id(40),book_chain_id:id(42),confirmed:true,reading_scope:'kubra',qari_id:'asim',rawi:'حفص',
   route_code:'1031',title:'طريق تجريبي',branches:[[node(id(44))]],continuation:'عن رسول الله ﷺ'}],
  people:[[jazari,'الإمام ابن الجزري'],[id(43),'مؤلف الكتاب التجريبي'],[id(44),'الراوي التجريبي']]
   .map(([id,name])=>({id,name,display_name:'',archived:false})),prefixContinuations:[],reviewedPersonalGraphs:[]};
 const mocks={'zitejs/backend':{createEndpoint:definition=>definition},'zitejs/db':{zite:db},'../lib/admin':{isAppAdmin:async()=>admin},
  '../compat/context':{context:()=>({client})},'../../lib/sanad-library':{loadBuilderLibrary:async()=>library},
  '../lib/certificateRegistration':{ensureCertificateRegistration:async id=>{const number=reserve?await reserve(id):'2601-0101';const row=certs.find(c=>c.id===id);if(row)row.registrationNumber=number;return number;}},'../lib/trustedFinalization':{finalizationRevision:async ids=>{assert.equal(ids.length,1);return 'a'.repeat(64);},commitPreparedSnapshots:async(items,revision)=>{assert.equal(revision,'a'.repeat(64));assert.equal(items.length,1);assert.ok(items[0].registrationNumber);await client.rpc('finalize_certificate',{certificate_id:items[0].certificateId,snapshot:items[0].snapshot});return [items[0].certificateId];}},'../lib/shahadaSequence':{nextShahadaNumber:async()=>1},
  './certificateAppearance':{personalAppearance:async()=>null}};
 const cache=new Map();
 function load(file){
  file=path.resolve(file);
  if(cache.has(file))return cache.get(file);
  const mod=new Module(file,module);
  mod.paths=module.paths;
  mod.require=request=>{
   if(request in mocks)return mocks[request];
   if(request.startsWith('.')){
    const local=path.resolve(path.dirname(file),request);
    if(request.endsWith('.json'))return require(local);
    if(fs.existsSync(local+'.ts'))return load(local+'.ts');
   }
   return require(request);
  };
  mod._compile(swc.transformSync(fs.readFileSync(file,'utf8'),{
   filename:file,jsc:{parser:{syntax:'typescript',tsx:file.endsWith('.tsx')},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'},
  }).code,file);
  cache.set(file,mod.exports);
  return mod.exports;
 }
 const call=async(file,value)=>{
  const endpoint=load('legacy/api/'+file+'.ts').default;
  return endpoint.outputSchema.parse(await endpoint.execute({input:endpoint.inputSchema.parse(value),context}));
 };
 const {mergeOrderedSanadText}=load('legacy/lib/mergeOrderedSanadText.ts');
 const graphNames={a:'الشيخ عبد الوهاب',b:'الشيخ عبد الغفار',c:'الشيخ بكري',d:'الشيخ الحلواني',e:'الشيخ الأجهوري',f:'الشيخ السنباطي',g:'الشيخ ابن غانم',h:'الإمام ابن الجزري'};
 const graphPaths=[['a','b','d','e','f','h'],['a','b','d','e','g','h'],['a','c','d','e','f','h'],['a','c','d','e','g','h']];
 const graphText=path=>'كما أخذته عن '+path.map(id=>graphNames[id]).join('، عن ')+'.';
 const graphBranch=(path,names=graphNames)=>({paths:[[...path].reverse()],names});
 const merged=mergeOrderedSanadText(graphPaths.map(graphText),graphPaths.map(path=>graphBranch(path)));
 assert.ok(merged && !merged.includes('ثم تلتقي الطرق عند'));
 assert.equal((merged.match(/الشيخ الحلواني/gu)||[]).length,1,'junction is formally introduced only once');

 assert.equal((merged.match(/الإمام ابن الجزري/gu)||[]).length,1,'shared endpoint prints once');
 assert.equal((merged.match(/\(ح\)/gu)||[]).length,0,'no (ح) for direct parallel narrators sharing both endpoints');
 assert.equal(mergeOrderedSanadText(graphPaths.slice(0,2).map(graphText),[
  graphBranch(graphPaths[0]),graphBranch(graphPaths[1],{...graphNames,e:'اسم آخر'})]),null,'conflicting identity display must not merge');
 assert.equal(mergeOrderedSanadText([graphText(graphPaths[0]),graphText(graphPaths[1]).replace(/\.$/u,'، عن تتمة مختلفة.')],
  graphPaths.slice(0,2).map(path=>graphBranch(path))),null,'different continuations remain separate');
 const partial=graphPaths.slice(0,3);
 assert.equal(mergeOrderedSanadText(partial.map(graphText),partial.map(path=>graphBranch(path))),null,'do not introduce a missing crossed route');
 const independent=[['a','d','h'],['b','d','h']];
 const independentText=mergeOrderedSanadText(independent.map(graphText),independent.map(path=>graphBranch(path)));
 assert.match(independentText||'',/الشيخ الحلواني \(ح\) وقد أخذت أيضًا عن الشيخ عبد الغفار، عن الشيخ الحلواني/u);
 // When three or four teachers share the same student and same onward teacher,
 // the group is not three or four independent (ح) transmission switches.
 for(const count of [3,4]){
  const middle=['b','c','f','g'].slice(0,count),routes=middle.map(mid=>['a',mid,'d','e','h']);
  const together=mergeOrderedSanadText(routes.map(graphText),routes.map(p=>graphBranch(p)));
  assert.ok(together,'direct parallel narrator alternatives are safe to group');
  assert.equal((together.match(/\(ح\)/gu)||[]).length,0,'single-hop teacher group needs no (ح)');
  assert.equal((together.match(/الشيخ الحلواني/gu)||[]).length,1,'common meeting is recorded once');
  assert.ok(middle.every(mid=>together.includes(graphNames[mid])),'no teacher is omitted');
 }
 // Sheikh Uwais Hafs-style fixture: 5 incoming paths × 5 outward routes,
 // partly overlapping at Salim, Ubaydi, al-Baqari, al-Umyuti and al-Jazari.
 const base=[
  ['wa','dar','eyes','salim','mar','ub','aj','smah','baq'],
  ['wa','bkri','salim','mar','ub','aj','smah','baq'],
  ['ammar','f1','f2','mun','baq'],
  ['ay','a1','khal','kahil','had','ub','aj','smah','baq'],
  ['ay','a1','nafisa','kahil','had','ub','aj','smah','baq']
 ];
 const onward=[
  ['yam','ibnghan','samad','umy','jaz'],
  ['yam','sun','shad','tab','zak','qal','jaz'],
  ['yam','sun','shad','tab','zak','nuwa','jaz'],
  ['yam','sun','shad','tab','zak','uqbi','jaz'],
  ['yam','sun','shad','tab','zak','umy','jaz']
 ];
 const nameById=Object.fromEntries([...new Set([...base,...onward].flat())].map(x=>[x,'الشيخ '+x]));
 const fullRoutes=base.map(prefix=>onward.map(tail=>[...prefix,...tail]));
 const fullTexts=fullRoutes.map(paths=>paths.map(path=>graphText(path.map(x=>x))).join('\n\n(ح)\n\n'));
 const exactTexts=fullRoutes.map(paths=>paths.map(path=>'كما أخذته عن '+path.map(x=>nameById[x]).join('، عن ')).join('\n\n(ح)\n\n'));
 const exactBranches=fullRoutes.map(paths=>({paths:paths.map(path=>[...path].reverse()),names:nameById}));
 const compact=mergeOrderedSanadText(exactTexts,exactBranches);
 assert.ok(compact,'25 valid overlapping routes should merge without invented combinations');
 assert.ok(compact.length<exactTexts.join('\n\n(ح)\n\n').length/2,'shared routes must be compressed');
 const meetings=['salim','ub','baq'].map(id=>compact.indexOf(nameById[id]));
 assert.ok(meetings[0]>=0&&meetings[0]<meetings[1]&&meetings[1]<meetings[2],
  'newest meeting comes first: Salim, then Ubaydi, then al-Baqari');

 assert.ok(compact.endsWith('عن الشيخ jaz.'));
 assert.equal(compact.split(nameById.zak).length-1,1,'Zakariyya must be mentioned once even when one teacher also joins the earlier route');
 assert.ok(compact.includes('عن '+nameById.zak+'، عن '+['umy','qal','nuwa','uqbi'].map(id=>nameById[id]).join('، و')+'، عن '+nameById.jaz),'all four direct teachers are grouped in the first mention');
 assert.ok(!compact.includes('وقرأ '+nameById.zak+' أيضًا'),'no artificial second tahweel at Zakariyya');
 // Exact Arabic example, including the earlier real shared al-Umyuti path.
 const zNames={p:'الشيخ عبد الرحمن',s:'الشيخ السمديسي',t:'الشيخ الطبلاوي',z:'شيخ الإسلام زين الدين زكريا بن محمد الأنصاري',umy:'أبي العباس أحمد بن أسد الأميوطي',qal:'أبي العباس أحمد بن أبي بكر القلقيلي',nuwa:'أبي الحسن طاهر بن محمد النويري',uqbi:'أبي النعيم رضوان بن محمد العقبي',jaz:'إمام المقرئين أبي الخير محمد بن محمد الجزري'};
 const zPaths=[['p','s','umy','jaz'],...['qal','nuwa','uqbi','umy'].map(id=>['p','t','z',id,'jaz'])];
 const zTexts=zPaths.map(path=>'عن '+path.map(id=>zNames[id]).join('، عن '));
 const zBranches=zPaths.map(path=>graphBranch(path,zNames));
 const zBefore=JSON.stringify([zTexts,zBranches]);
 const zMerged=mergeOrderedSanadText(zTexts,zBranches);
 assert.ok(zMerged);
 assert.ok(zMerged.includes(zNames.umy+' (ح). وقرأ '));
 assert.equal(zMerged.split(zNames.jaz).length-1,1);
 assert.equal(zMerged.split(zNames.z).length-1,1);
 assert.ok(zMerged.includes('عن '+zNames.z+'، عن '+['umy','qal','nuwa','uqbi'].map(id=>zNames[id]).join('، و')+'، وهم قرأوا على '+zNames.jaz));
 assert.equal((zMerged.match(/\(ح\)/gu)||[]).length,1,'genuine earlier tahweel remains');
 assert.equal(JSON.stringify([zTexts,zBranches]),zBefore);
 // One selected additional-shaykh source with two incoming and five onward paths.
 const exactUwaisNames={wa:'الشيخ عبد الوهاب بن قحطان',dar:'الشيخ عبد الغفار الدُّروبي',eyes:'الشيخ عبد العزيز عيون السود',bkri:'الشيخ بكري الطرابيشي',salim:'الشيخ محمد سليم الحلواني',mar:'الشيخ أحمد بن محمد المرزوقي',ub:'إبراهيم العُبيدي',aj:'أبي زيد عبد الرحمن بن حسن الأجهوري',smah:'أبي السماح أحمد بن رجب البقري',baq:'شمس الدين محمد بن عمر بن قاسم البقري',yam:'عبد الرحمن بن شحاذة اليمني',ibnghan:'نور الدين علي بن محمد الخزرجي المعروف بـ ابن غانم المقدسي',samad:'أبي الفتح محمد بن إبراهيم السمديسي',umy:'أبو العباس أحمد بن أسد الأُميُوطِيُّ',sun:'شهاب الدين أحمد بن أحمد بن عبد الحق السنباطي',shad:'أبي عبد الرحمن شحاذة اليمني',tab:'ناصر الدين محمد بن سالم الطبلاوي',zak:'شيخ الإسلام زين الدين زكريا بن محمد الأنصاري',qal:'أبو العباس أحمد بن أبي بكر القلقيلي',nuwa:'أبو الحسن طاهر بن محمد النويري',uqbi:'أبو النعيم رضوان بن محمد العقبي',jaz:'إمام المقرئين أبي الخير محمد بن محمد الجزري'};
 const ten=[...fullRoutes[0],...fullRoutes[1]];
 const tenText=ten.map(p=>'كما أخذته عن '+p.map(n=>exactUwaisNames[n]).join('، عن ')).join('\n\n(ح)\n\n');
 const tenBranch={sourceId:'fixture-uwais',continuationId:null,routeId:null,label:'fixture',paths:ten.map(p=>[...p].reverse()),names:exactUwaisNames};
 const singleSource={holding:{qariId:'asim',rawi:'حفص',junction:'jazari',personalChain:tenText},branch:tenBranch};
 const originalTen=JSON.stringify(singleSource);
 const {assembleOrderedSanads}=load('legacy/lib/assembleOrderedSanads.ts');
 const singleResult=await assembleOrderedSanads([singleSource],sections,library);
 assert.equal((singleResult.isnad.match(/كما أخذته عن/gu)||[]).length,1,'single source must not repeat complete paths');
 assert.equal((singleResult.isnad.match(/\(ح\)/gu)||[]).length,2,'two genuine switches only');
 assert.equal(singleResult.isnad.split(exactUwaisNames.zak).length-1,1);
 assert.ok(singleResult.isnad.includes('عن أَبِي العَبَّاسِ أَحمَدَ بنِ أَسَدٍ الأُمِيُوطِيِّ، وأبي العباس أحمد بن أبي بكر القلقيلي، وأبي الحسن طاهر بن محمد النويري، وأبي النعيم رضوان بن محمد العقبي'));
 assert.ok(!singleResult.isnad.includes('عن أبو'));
 assert.equal(singleResult.isnad.split('عن الإمام الداني').length-1,1,'common continuation appears once');
 assert.equal(JSON.stringify(singleSource),originalTen);
 assert.equal(mergeOrderedSanadText([tenText.split('\n\n(ح)\n\n').slice(1).join('\n\n(ح)\n\n')],[{...tenBranch,paths:tenBranch.paths.slice(1)}]),null,'incomplete correlated graph cannot be compacted');
 const {sanadNarratorCount}=load('legacy/lib/sanadNarratorCount.ts');
 const countSections=require('./fixtures/sanad-count-sources.json');
 assert.equal(sanadNarratorCount(singleSource.holding,tenBranch,countSections),28,'shortest route excludes the issuing shaykh and the Prophet');

 assert.ok(!compact.includes('ثم تلتقي الطرق عند'));
 assert.match(compact,/عن الشيخ salim \(ح\) وقرأ الشيخ wa أيضًا على الشيخ bkri، عن الشيخ salim، عن الشيخ mar، عن الشيخ ub \(ح\) وقد أخذت أيضًا عن الشيخ ay/u);
 // Dropping one correlated input route must not be mistaken for a complete DAG.
 const incompleteRoutes=fullRoutes.map(paths=>[...paths]);
 incompleteRoutes[2]=incompleteRoutes[2].slice(0,4);
 const incompleteTexts=incompleteRoutes.map(paths=>paths.map(path=>'كما أخذته عن '+path.map(x=>nameById[x]).join('، عن ')).join('\n\n(ح)\n\n'));
 const incompleteBranches=incompleteRoutes.map(paths=>({paths:paths.map(path=>[...path].reverse()),names:nameById}));
 assert.equal(mergeOrderedSanadText(incompleteTexts,incompleteBranches),null,
  'no synthetic paths may be inferred when only some combinations were saved');

 const uwaisNames={wa:'الشيخ عبد الوهاب بن قحطان',dar:'الشيخ عبد الغفار الدُّروبي',eyes:'الشيخ عبد العزيز عيون السود',
  bkri:'الشيخ بكري الطرابيشي',salim:'الشيخ محمد سليم الحلواني',ub:'الشيخ إبراهيم العبيدي',
  ay:'الشيخ أيمن',jaz:'الإمام ابن الجزري'};
 const uwaisPaths=[['wa','dar','eyes','salim','ub','jaz'],['wa','bkri','salim','ub','jaz'],['ay','ub','jaz']];
 const uwaisText=mergeOrderedSanadText(uwaisPaths.map(path=>'كما أخذته عن '+path.map(id=>uwaisNames[id]).join('، عن ')),
  uwaisPaths.map(path=>graphBranch(path,uwaisNames)));
 assert.equal(uwaisText,'كما أخذته عن الشيخ عبد الوهاب بن قحطان، عن الشيخ عبد الغفار الدُّروبي، عن الشيخ عبد العزيز عيون السود، عن الشيخ محمد سليم الحلواني (ح) وقرأ الشيخ عبد الوهاب بن قحطان أيضًا على الشيخ بكري الطرابيشي، عن الشيخ محمد سليم الحلواني، عن الشيخ إبراهيم العبيدي (ح) وقد أخذت أيضًا عن الشيخ أيمن، عن الشيخ إبراهيم العبيدي، عن الإمام ابن الجزري.');
 // The live report adds Ayyub to the three earlier Hafs sources.
 const ayyub=['ayyub','khalil','makki','malik','saad','juraysi','mutawalli','tihami','salamuna','ub','aj','smah','baq'];
 const fourSources=[[base[0],base[1]],[base[3],base[4]],[ayyub],[base[2]]];
 const fourSourcePaths=fourSources.map(prefixes=>prefixes.flatMap(prefix=>onward.map(tail=>[...prefix,...tail])));
 const liveNames={...nameById,...uwaisNames,ayyub:'الشيخ محمد أيوب بن محمد يوسف',saad:'إبراهيم بن سعد المصري',
  salamuna:'الشيخ أحمد بن محمد سَلَمونه المصري',...Object.fromEntries(['khalil','makki','malik','juraysi','mutawalli','tihami'].map(id=>[id,'الشيخ '+id]))};
 assert.equal(fourSourcePaths.flat().length,30);
 const fourSourceText=mergeOrderedSanadText(fourSourcePaths.map(paths=>paths.map(path=>
  'كما أخذته عن '+path.map(id=>liveNames[id]).join('، عن ')).join('\n\n(ح)\n\n')),
  fourSourcePaths.map(paths=>({paths:paths.map(path=>[...path].reverse()),names:liveNames})));
 assert.ok(fourSourceText);
 assert.ok(!fourSourceText.includes('ثم تلتقي الطرق عند'));
 assert.ok(!fourSourceText.includes('ومن طريق'));
 assert.ok(fourSourceText.includes('عن الشيخ محمد سليم الحلواني (ح) وقرأ الشيخ عبد الوهاب بن قحطان'));
 assert.ok(fourSourceText.includes('عن الشيخ إبراهيم العبيدي (ح) وقد أخذت أيضًا عن الشيخ محمد أيوب بن محمد يوسف'));
 assert.ok(fourSourceText.includes('عن الشيخ أحمد بن محمد سَلَمونه المصري، عن الشيخ إبراهيم العبيدي، عن الشيخ aj'));
 const ids=variants.map(v=>v.id);
 const branchFixture={...variants[0],id:id(90),prepareNarratorBoxes:true,personalPeopleReviewed:true,junction:'ubaydi',
  sanadText:'كما أخذته عن الشيخ أَحْمَد، عن الشيخ خالد، عن إبراهيم العُبيدي (ح). وقرأ الشيخ أَحْمَد أيضًا على الشيخ صالح، عن إبراهيم العُبيدي',
  personalPersonIds:[id(20),id(91),id(92),id(93),id(92)]};
 variants.push(branchFixture);
 const savedReading=await call('additionalReadingSanads',{action:'save',shaykhId:guestId,variantId:branchFixture.id,variantName:branchFixture.variantName,qariId:'asim',rawi:'حفص',junction:branchFixture.junction,sanadText:branchFixture.sanadText,personalPersonIds:branchFixture.personalPersonIds,continuationId:null});
 const rows=(await call('additionalReadingSanads',{action:'list',shaykhId:guestId})).sanads;
 const reopened=rows.find(row=>row.id===branchFixture.id);
 assert.equal(reopened.preparedPeople.tokens.length,5,'reload prepares the branch as well as the first route');
 assert.deepEqual(savedReading.sanads.find(row=>row.id===branchFixture.id),reopened);
 assert.deepEqual(reopened.personalPersonIds,branchFixture.personalPersonIds);
 assert.equal(reopened.continuationId,null);
 assert.equal(load('legacy/lib/preparedSanadPeople.ts').preparedSanadText(reopened.preparedPeople),branchFixture.sanadText);
 assert.deepEqual(load('legacy/lib/orderedSanads.ts').personalBranchDiagram(reopened.sanadText,reopened.personalPersonIds).paths,[[id(92),id(91),id(20)],[id(92),id(93),id(20)]]);
 variants.pop();
 const issue={action:'issue',id:guestId,qariId:'asim',rawi:'حفص',studentName:'طالب تجريبي',completionDate:'2026-11-10'};
 const preview=async(personalSanadIds,tariqNumber='')=>(await call('additionalShaykhs',{...issue,previewOnly:true,personalSanadIds,tariqNumber})).preview;
 const assertOrder=(result,selected)=>{
  assert.deepEqual(result.branches.map(branch=>branch.sourceId),selected);
  let offset=-1;
  for(const branch of result.branches){
   const name=names[ids.indexOf(branch.sourceId)];
   const position=result.chain.indexOf(name.replaceAll('ْ',''));
   assert.ok(position>offset);
   offset=position;
   assert.ok(branch.paths.length&&branch.paths.every(p=>p.some(n=>branch.names[n]===name)));
  }
 };
 await assert.rejects(()=>preview([]));
 await assert.rejects(()=>preview([ids[0],ids[0]]),/مختلفة/);
 await assert.rejects(()=>preview([ids[0],id(999)]),/غير متاح/);
 const {maxOrderedSanads,orderedSanadIds}=load('legacy/lib/orderedSanads.ts');
 assert.equal(maxOrderedSanads,2000);assert.equal(orderedSanadIds.parse(Array.from({length:2000},(_,i)=>id(10000+i))).length,2000);
 assert.throws(()=>orderedSanadIds.parse(Array.from({length:2001},(_,i)=>id(10000+i))));
 const sourceBefore=JSON.stringify({variants,holdings,sections});
 const previews=[];
 for(const selected of ids.map((_,i)=>ids.slice(0,i+1).reverse())){
  const result=await preview(selected);
  assertOrder(result,selected);
  assert.equal(result.chain.split('(ح)').length-1,selected.length-1,'independent incoming sanads reach their meeting before switching');
  assert.equal(result.chain.split('مقدمة تجريبية').length-1,1);
  previews.push({selected,result});
 }
 variants[2].rawi='شعبة';
 await assert.rejects(()=>preview(ids),/غير متاح/);
 variants[2].rawi='حفص';
 variants[2].shaykhId=id(98);
 await assert.rejects(()=>preview(ids),/غير متاح/);
 variants[2].shaykhId=guestId;
 admin=false;
 await assert.rejects(()=>preview(ids),/Permission denied/);
 admin=true;
 assert.match((await preview([guestId,ids[0]])).chain,/شيخ رابع.*الشيخ أَحمَد/su);
 guest.libraryKubra=true;
 const kubra=await preview(ids.slice(0,2),'1031');
 assertOrder(kubra,ids.slice(0,2));
 assert.ok(kubra.branches.every(branch=>branch.routeId===id(41)));
 assert.equal(sanads.length,0,'preview is read-only');
 assert.equal(JSON.stringify({variants,holdings,sections}),sourceBefore,'selection and preview never rewrite any input source');
 // The public verification suite supplies real disposable DB callbacks and tests one
 // finalized draft below. Keep the expanded save/reopen matrix in the standalone suite.
 if(!createDraft){
  const snapshot=load('legacy/lib/certificateSnapshot.ts');
  const {JSDOM}=require('jsdom'),{renderToStaticMarkup}=require('react-dom/server');
  const filename=path.resolve('legacy/components/CertificatePrint.tsx'),mod=new Module(filename,module);mod.paths=module.paths;
  const renderDeps=new Set(['./RichSanadFlow','../lib/sanadFormatting','../lib/prophetChainRanges','../lib/readingClauseRanges','../lib/sanadTitleRanges','../lib/qiraatPrintRanges']);
  mod.require=request=>{if(renderDeps.has(request)){const target=path.resolve(path.dirname(filename),request);return load(target+(request==='./RichSanadFlow'?'.tsx':'.ts'));}if(request.startsWith('.')||request.startsWith('@project/'))return {};return require(request);};
  mod._compile(swc.transformSync(fs.readFileSync(filename,'utf8')+'\nexport {renderSanadWithConclusion};',{filename,jsc:{parser:{syntax:'typescript',tsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}}).code,filename);
  const normalize=text=>text.replace(/\s+/gu,' ').trim();
  for(const {selected,result} of previews){
   const {createdCertificateId}=await call('additionalShaykhs',{...issue,personalSanadIds:selected});
   const cert=certs.find(row=>row.id===createdCertificateId);
   const reopened=await snapshot.getDraftSanadForCertificate(cert.sanad,owner,cert.id);
   const formatting=JSON.parse(await snapshot.collectSnapshotFormatting(cert.sanad,owner,reopened.chain));
   if(selected===previews[0].selected){
    const sources=['مقدمة تجريبية مطولة لاختبار ترتيب التنسيق','عن الشيخ بالسند المتصل إلى نهاية السند'].map((body,i)=>({
     id:'formatted-'+i,body,sectionType:'route',formatting:JSON.stringify({font:'Amiri',size:9,color:'primary',phrases:[]})
    }));
    const sample=reopened.chain+'\n'+sources.map(s=>s.body).join('\n');
    const collect=()=>snapshot.collectSnapshotFormatting(cert.sanad,owner,sample);
    sections.push(...sources);
    const original=await collect();
    assert.ok(JSON.parse(original).phrases.length>=2);
    sections.splice(-2,2,...sources.slice().reverse());
    assert.ok(await collect()===original,'database row order must not change the bulk preview');
    sources[0].formatting=sources[0].formatting.replace('primary','secondary');
    assert.notEqual(await collect(),original,'an actual style edit changes the preview');
    sections.splice(-2);
   }
   assert.equal(formatting.hasConclusion,false,'sanad alone keeps its own alignment');
   const endsWithConclusion=async tail=>JSON.parse(await snapshot.collectSnapshotFormatting(cert.sanad,owner,reopened.chain+'\n\n'+tail)).hasConclusion;
   assert.equal(await endsWithConclusion('هٰذا، وأوصيه بتقوى الله.\nوصلى الله وسلم على نبينا محمد.'),true);
   sections.push({id:'closing',sectionType:'conclusion',body:'خاتمة خاصة\nوالحمد لله.'});
   assert.equal(await endsWithConclusion('خاتمة خاصة\nوالحمد لله.'),true);
   sections.pop();
   assert.equal(reopened.chain,result.chain);assert.deepEqual(formatting.orderedSanads.branches,result.branches.map(({narratorCount,...b})=>b));
   const body=result.chain.replace(/^【بيان القراءة:[^】]+】\s*/u,'');
   const dom=new JSDOM(renderToStaticMarkup(mod.exports.renderSanadWithConclusion(body,'#123456','#654321')));
   assert.equal(normalize([...dom.window.document.querySelectorAll('.certificate-sanad-paragraph,.certificate-conclusion')].map(p=>p.textContent).join(' ')),normalize(body));
   assert.equal(dom.window.document.querySelectorAll('.certificate-route-switch').length,(body.match(/\(ح\)/gu)||[]).length);dom.window.close();
   const personalInput={holdingId:selected[0],holdingIds:selected,rawi:'حفص'};
   const personalPreview=(await call('prepareIjazah',{...personalInput,previewOnly:true})).preview;
   const {sanadId}=await call('prepareIjazah',personalInput);
   const reopenedPersonal=await snapshot.getDraftSanadForCertificate(sanadId,owner,'fixture');
   assert.equal(reopenedPersonal.chain,personalPreview.chain);
   assert.deepEqual(JSON.parse(await snapshot.collectSnapshotFormatting(sanadId,owner,reopenedPersonal.chain)).orderedSanads.branches,personalPreview.branches.map(({narratorCount,...b})=>b));
   await assert.rejects(()=>call('manageAsaneed',{action:'update',id:sanadId,title:'fixture',chain:'changed'}),/محفوظ مع مصادره/);
   await assert.rejects(()=>call('manageAsaneed',{action:'delete',id:sanadId}),/محفوظ مع مصادره/);
  }
  assert.equal(JSON.stringify({variants,holdings,sections}),sourceBefore);
  console.log('PASS: one through six selections, exact saved draft reopen and ordered provenance, certificate renderer parity, protected generated sources and 2000-ID capacity');
 }
 const beforeReady=JSON.stringify({sanads,certs,snapshots});
 assert.equal((await call('additionalShaykhs',{...issue,studentName:undefined,completionDate:undefined,readinessOnly:true,previewOnly:true,personalSanadIds:ids.slice(0,2),tariqNumber:'1031'})).ready,true);
 await assert.rejects(()=>call('additionalShaykhs',{...issue,readinessOnly:true,previewOnly:true,personalSanadIds:[id(999)]}),/غير متاح/);
 assert.equal(JSON.stringify({sanads,certs,snapshots}),beforeReady,'Kubra readiness never persists records');
 const references=[id(50),id(51)],meeting=id(52);
 library.reviewedPersonalGraphs=references.map((id,i)=>({source:{id,kind:'personal',shaykhId:guestId,qariId:'asim',rawi:'حفص',body:''},
  routes:[[{id:meeting,name:'الشيخ مُلْتَقًى'},{id:'teacher-'+i,name:i?'شيخ التتمة الثانية':'شيخ التتمة الأولى'},{id:jazari,name:'الإمام ابن الجزري'}]]}));
 for(let i=0;i<2;i++)Object.assign(variants[i],{sanadText:'كما أخذته عن '+names[i]+'، عن الشيخ مُلْتَقًى',
  personalPersonIds:[id(20+i),meeting],continuationId:references[0]});
 assert.equal((await preview(ids.slice(0,2))).chain.split('شيخ التتمة الأولى').length-1,1,'reviewed shared continuation prints only once');
 variants[1].continuationId=references[1];
 const order=[ids[1],ids[0]],expected=await preview(order);
 const persistedBranches=expected.branches.map(({narratorCount,...branch})=>branch);
 assertOrder(expected,order);
 assert.deepEqual(expected.branches.map(b=>b.continuationId),[...references].reverse());
 const {createdCertificateId}=await call('additionalShaykhs',{...issue,personalSanadIds:order});
 const cert=certs.find(row=>row.id===createdCertificateId);
 assert.deepEqual(sanads.find(row=>row.id===cert.sanad).orderedSanads.branches,persistedBranches);
 variants.shift();
 await assert.rejects(()=>preview(order),/غير متاح/);
 const snapshot=load('legacy/lib/certificateSnapshot.ts');
 assert.equal((await snapshot.getDraftSanadForCertificate(cert.sanad,owner,cert.id)).chain,expected.chain);
 const style={font:'Amiri',size:9,color:'charcoal'};
 await call('finalizeCertificate',{certificateId:cert.id,printMode:'qr',settings:{borderColor:'#000000',accentColor:'#000000',
  typography:{reading:style,sanad:style,conclusion:style,shaykh:style},phrases:[]}});
 assert.equal(finalized.chain,expected.chain);
 assert.equal(JSON.parse(finalized.formatting).printMode,'number');
 assert.deepEqual(JSON.parse(finalized.formatting).orderedSanads.branches,persistedBranches);
 await call('additionalShaykhs',{...issue,personalSanadId:ids[2]});
 assert.equal(sanads.at(-1).orderedSanads,undefined);
 {
  const {directTeachers}=load('legacy/lib/directTeachers.ts');
  const root='الشيخ المجيز التجريبي',lead='كما أخذته عن '+root+'، عن ';
  const higher=' (ح) وقرأ عبد الرحمن بن شحاذة أيضًا على شيخ متقدم، عن الإمام ابن الجزري';
  const paths=['الأول، عن ملتقى أول','الثاني، عن ملتقى أول، عن وسيط، عن ملتقى ثان','الثالث، عن ملتقى ثان، عن ملتقى أخير','الرابع، عن ملتقى أخير'+higher];
  const received={...holdings[0],id:id(601),sourceCertificateId:id(602),sourceTeacherName:root,sourceRegistrationNumber:'2602-0101',
    personalPersonIds:[],personalChain:lead+paths.join(' (ح) وقد أخذت أيضًا عن ')};
  const copy=JSON.stringify(received);
  const teachers=directTeachers(received).lanes.map(l=>l.teacher);
  assert.deepEqual(teachers,['الأول','الثاني','الثالث','الرابع']);
  assert.equal(directTeachers({...received,personalChain:lead+'الأول، عن بعيد'+higher}).lanes.length,1);
  assert.equal(directTeachers({...received,personalChain:lead+'الأول، عن مجهول (ح) وقد أخذت أيضًا عن الثاني، عن آخر'}),null);
  holdings.push(received);
  const input={holdingId:received.id,holdingIds:[received.id],rawi:'حفص'};
  for(let mask=1;mask<16;mask++){
   const chosen=teachers.filter((_,i)=>mask&(1<<i));
   const plan={...input,teacherChoices:{[received.id]:chosen}};
   const {preview}=await call('prepareIjazah',{...plan,previewOnly:true});
   for(const t of teachers)assert.equal(preview.chain.includes(t),chosen.includes(t));
   for(const word of [root,'ملتقى أخير','عبد الرحمن بن شحاذة'])assert.equal(preview.chain.split(word).length,2);
   assert.equal(preview.chain.includes('وسيط'),!!(mask&3));
   if(mask===5){
    const saved=await call('prepareIjazah',plan);
    assert.equal((await snapshot.getDraftSanadForCertificate(saved.sanadId,owner,'fixture')).chain,preview.chain);
   }
  }
  for(const bad of [['شيخ متقدم'],[teachers[0],teachers[0]],[]])
   await assert.rejects(()=>call('prepareIjazah',{...input,teacherChoices:{[received.id]:bad},previewOnly:true}));
  assert.equal(JSON.stringify(received),copy);
  holdings.pop();
  const separate=teachers.map((teacher,i)=>({...received,id:id(610+i),sourceCertificateId:id(620+i),sourceRegistrationNumber:'2602-0'+(i+1)+'01',
   personalChain:lead+teacher+'، عن ملتقى أخير'+higher}));
  holdings.push(...separate);
  const multiple={holdingId:separate[0].id,holdingIds:separate.map(h=>h.id),rawi:'حفص',previewOnly:true};
  const merged=(await call('prepareIjazah',multiple)).preview;
  assert.equal(merged.branches.length,4);
  for(const word of [root,...teachers,'ملتقى أخير'])assert.equal(merged.chain.split(word).length,2);
  separate[2].sourceRegistrationNumber='2603-0301';
  assert.ok((await call('prepareIjazah',multiple)).preview.chain.split(root).length>2);
  holdings.splice(-4);
 }
 const prepare={holdingId:order[0],holdingIds:order,rawi:'حفص'};
 const beforeHoldingReady=JSON.stringify({sanads,certs,snapshots});
 assert.equal((await call('prepareIjazah',{...prepare,previewOnly:true,readinessOnly:true})).ready,true);
 assert.equal(JSON.stringify({sanads,certs,snapshots}),beforeHoldingReady,'ordered holding readiness never persists records');
 const personal=(await call('prepareIjazah',{...prepare,previewOnly:true})).preview;
 assertOrder(personal,order);
 const {sanadId}=await call('prepareIjazah',prepare);
 assert.equal((await call('prepareIjazah',prepare)).sanadId,sanadId,'retry reuses identical prepared content');
 assert.equal((await snapshot.getDraftSanadForCertificate(sanadId,owner,'fixture')).chain,personal.chain);
 // Owner-scoped refresh controls must never create or update rows, even on
 // historical, ambiguous or unreviewed sources.
 const savedPrep={id:id(801),ownerId:owner,holdingId:holdings[0].id,rawi:'حفص',name:'حفص — محفوظ',sanadId:id(811)};
 const orphanPrep={id:id(802),ownerId:owner,holdingId:id(899),rawi:'حفص',name:'تاريخي',sanadId:id(812)};
 const foreignPrep={...savedPrep,id:id(803),ownerId:id(98),name:'foreign'};
 const preparedRows=[savedPrep,orphanPrep,foreignPrep];
 const savedRows=[{id:id(811),shaykh:owner,chain:holdings[0].personalChain},{id:id(812),shaykh:owner,chain:'historical'}];
 const previousPrepEntity=db.preparedIjazahs,previousSanadEntity=db.asaneed;
 db.preparedIjazahs=entity(preparedRows);db.asaneed=entity(savedRows);
 const beforeRefresh=JSON.stringify({preparedRows,savedRows,holdings,certs,snapshots});
 const refreshCall=(savedRefresh,preparationId)=>call('prepareIjazah',{holdingId:'',savedRefresh,preparationId});
 const list=await refreshCall('list');
 assert.equal(list.savedRefreshRows.length,2);
 assert.ok(list.savedRefreshRows.every(r=>r.state==='pending'&&r.before===undefined));
 assert.ok(!list.savedRefreshRows.some(r=>r.id===foreignPrep.id));
 await assert.rejects(()=>refreshCall('one',foreignPrep.id),/غير متاح/);
 const bulk=await refreshCall('all');
 assert.deepEqual(bulk.savedRefreshRows.map(r=>r.state),['review','historical']);
 assert.equal((await refreshCall('one',orphanPrep.id)).savedRefreshRows[0].state,'historical');
 assert.equal((await refreshCall('one',savedPrep.id)).savedRefreshRows[0].state,'review');
 await assert.rejects(()=>call('prepareIjazah',{holdingId:'',savedRefresh:'all',ownerId:id(98)}),/غير مصرح/);
 assert.equal(JSON.stringify({preparedRows,savedRows,holdings,certs,snapshots}),beforeRefresh);
 // Admin-wide refresh is explicitly read-only and requires a trusted system scope.
 const guestPrep={...savedPrep,id:id(804),ownerId:'guest:'+guestId,holdingId:id(805),sanadId:id(806),name:'ضيف'};
 const guestHolding={...holdings[0],id:id(805),ownerId:guestPrep.ownerId};
 preparedRows.push(guestPrep);holdings.push(guestHolding);
 savedRows.push({id:id(806),shaykh:owner,additionalShaykh:guestId,chain:guestHolding.personalChain});
 const draft={id:id(807),sanad:[id(806)],additionalShaykh:guestId,shaykh:[owner],publicationStatus:'draft'};
 certs.push(draft);
 const allBefore=JSON.stringify({preparedRows,savedRows,holdings,certs,snapshots});
 const adminRefresh=(savedRefresh,refreshIssuer='all',preparationId)=>call('prepareIjazah',{holdingId:'',savedRefresh,refreshScope:'admin',refreshIssuer,preparationId});
 await assert.rejects(()=>adminRefresh('all'),/غير مصرح/);
 context.account={role:'admin',active:true};context.scope={system:true,inspection:false,readOnly:false};
 admin=false;await assert.rejects(()=>adminRefresh('list'),/غير مصرح/);admin=true;
 context.scope.inspection=true;await assert.rejects(()=>adminRefresh('list'),/غير مصرح/);context.scope.inspection=false;
 const adminList=await adminRefresh('list');
 assert.equal(adminList.savedRefreshRows.length,4);
 assert.equal(adminList.savedRefreshRows.find(r=>r.id===savedPrep.id).isOwn,true);
 assert.equal(adminList.savedRefreshRows.find(r=>r.id===guestPrep.id).isOwn,false);
 assert.equal(adminList.savedRefreshRows.find(r=>r.id===guestPrep.id).issuerKey,'guest:'+guestId);
 assert.equal(adminList.savedRefreshRows.find(r=>r.id===guestPrep.id).draftCount,1);
 const filtered=await adminRefresh('all','guest:'+guestId);
 assert.equal(filtered.savedRefreshRows.length,1);
 assert.equal(filtered.savedRefreshRows[0].state,'review');
 await assert.rejects(()=>adminRefresh('one','guest:'+guestId,savedPrep.id),/غير متاح/);
 assert.equal(JSON.stringify({preparedRows,savedRows,holdings,certs,snapshots}),allBefore);
 delete context.account;delete context.scope;
 holdings.pop();certs.pop();
 db.preparedIjazahs=previousPrepEntity;db.asaneed=previousSanadEntity;
 console.log('PASS individual and bulk saved refresh controls, owner isolation, historical preservation and zero writes');
 holdings[0].ownerId=id(98);
 await assert.rejects(()=>call('prepareIjazah',prepare),/غير متاح/);
 console.log('PASS: branched reload, ordered personal and additional sanads, Ṣughrā and Kubrā, reviewed continuations, stale/foreign denial, draft reload and immutable snapshot payload');
}

module.exports=exerciseOrderedSanads;
if(require.main===module)exerciseOrderedSanads().catch(error=>{console.error(error);process.exitCode=1;});
