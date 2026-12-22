import {explicitUpperSanadEvidence,REVIEWED_UPPER_EVIDENCE} from '../legacy/lib/upperSanadEvidence';
import {compareExplicitUpperSanad} from '../legacy/lib/sanadConsistency';
import assert from 'node:assert/strict';
import {orderedNameEvidence,nameWitnesses,auditSanadConsistency,validateRoute,validateLinkedRecord,selectKubraRawiSuffix,groupConsistencyIssues,prepareRouteContinuation,prepareBuilderRouteSave} from '../legacy/lib/sanadConsistency';
import type {BuilderLibrary,BuilderChain,BuilderPerson,BuilderSaveRecord} from '../legacy/lib/bookBuilder';
import {compareStructuredRoute,type ContinuationSection} from '../legacy/lib/unifiedSanad';
const p=(id:string,name:string,aliases:string[]=[]):BuilderPerson=>({id,name,display_name:'',archived:false,aliases:aliases.map(name=>({name,key:name}))});
const people=[p('author','أبي القاسم الشاطبي'),p('teacher','أبي محمد علي',['أبو محمد علي']),p('rawi','أبي موسى عيسى بن مينا المدني'),p('imam','أبي عبد الرحمن نافع المدني')];
const parent:BuilderChain={id:'parent',book_id:'book',book_chain_id:null,kind:'book',title:'سند الكتاب',route_code:'',qari_id:'',rawi:'',continuation:'',confirmed:true,archived:false,revision:1,branches:[[]]};
const route:BuilderChain={...parent,id:'route',kind:'route',book_chain_id:'parent',title:'قالون',qari_id:'nafi',rawi:'قالون',branches:[[{person_id:'teacher',route_source:false},{person_id:'rawi',route_source:false}]],continuation:'عن الإمام',continuation_ids:['rawi-ref','qari-ref','prophet-ref']};
const body='عن أبي القاسم الشاطبي، عن أَبُو محمد علي، عن أبي موسى عيسى بن مينا المدني صاحب الرواية، عن أبي عبد الرحمن نافع المدني صاحب القراءة';
const sections:ContinuationSection[]=[{id:'source',title:'CHAIN:nafi:قالون',body},...(['rawi','qari','prophet'] as const).map(kind=>({id:kind+'-ref',title:kind,body:'نص محفوظ',continuation:{version:1 as const,kind,qariId:'nafi',rawi:kind==='rawi'?'قالون':undefined,variant:'',status:'approved' as const}}))];
const lib:BuilderLibrary={people,books:[{id:'book',title:'الشاطبية والتيسير',author_id:'author',archived:false}],chains:[parent,route],suggestions:[],continuations:{},continuationSections:sections};
const record={id:'saved',kind:'ijazahHoldings',payload:{qariId:'nafi',rawi:'قالون',builderRouteId:'route',builderRevision:1,personalChain:body}};
const before=JSON.stringify({lib,record});
const witness=nameWitnesses(people);
assert.equal(orderedNameEvidence(['author','teacher','rawi'],body,witness).issues.length,0);
assert.equal(orderedNameEvidence(['teacher','author'],body,witness).issues[0].code,'name-out-of-order');
assert.equal(orderedNameEvidence(['teacher','teacher'],body,witness).issues[0].code,'name-out-of-order');
assert.equal(orderedNameEvidence(['teacher','teacher'],'أبي محمد علي، أبو محمد علي',witness).issues.length,0,'two written occurrences retained');
assert.equal(orderedNameEvidence(['teacher'],'عن أبي محمد عليان',witness).issues[0].code,'name-not-found','no partial-token match');
assert.equal(orderedNameEvidence(['teacher'],'أبو محمد علي',nameWitnesses([...people,p('ambiguous','شخص آخر',['أبو محمد علي'])])).issues[0].code,'ambiguous-name');
assert.equal(validateRoute(lib,route).status,'consistent');
assert.equal(validateRoute({...lib,people:people.map(x=>x.id==='teacher'?{...x,archived:true}:x)},route).status,'error');
assert.equal(validateRoute(lib,{...route,book_chain_id:'other'}).status,'error');
assert.equal(validateRoute(lib,{...route,rawi:'حفص'}).status,'error');
assert.equal(validateRoute(lib,{...route,continuation_ids:['rawi-ref','rawi-ref','prophet-ref']}).status,'error');
assert.ok(validateRoute(lib,{...route,continuation_ids:null,continuation:''}).issues.some(x=>x.code==='missing-continuation'));
assert.ok(validateRoute(lib,{...route,continuation_ids:null}).issues.some(x=>x.code==='legacy-continuation'));
assert.ok(validateRoute({...lib,continuationSections:[...sections,{...sections[0],id:'duplicate'}]},route).issues.some(x=>x.code==='source-selection'));
const otherBook={...lib,books:[{...lib.books[0],title:'المصباح'}]};
assert.equal(validateRoute(otherBook,route).pathsChecked,0,'do not use Shatibiyya text as another tariq witness');
const linkedLibrary={...lib,chains:[parent,{...route,continuation:'عن أبي عبد الرحمن نافع المدني صاحب القراءة'}]};
const linked=validateLinkedRecord(linkedLibrary,record)!;
assert.equal(linked.pathsMatched,1);
assert.equal(linked.status,'consistent');
assert.ok(validateLinkedRecord({...linkedLibrary,chains:[parent,{...linkedLibrary.chains[1],revision:2}]},record)!.issues.some(x=>x.code==='snapshot-revision'&&x.severity==='info'));
assert.equal(validateLinkedRecord(lib,{...record,payload:{...record.payload,rawi:'ورش'}})!.status,'error');
assert.equal(validateLinkedRecord(lib,{...record,payload:{...record.payload,builderRouteId:'missing'}})!.status,'error');
assert.equal(validateLinkedRecord(lib,{...record,payload:{...record.payload,unifiedSanad:{routeId:'other'}}})!.status,'error');
assert.equal(validateLinkedRecord(lib,{...record,payload:{personalChain:body}}),null);
const audit=auditSanadConsistency(lib,[record,{...record,id:'unlinked',payload:{personalChain:body}}]);
assert.equal(audit.routes.length,1);assert.equal(audit.linked.length,1);assert.equal(audit.unlinked,1);
assert.equal(JSON.stringify({lib,record}),before,'all original prose, IDs and branches byte-for-byte unchanged');
console.log('PASS consistency: scoped source, unique alias, word boundary, order, repeated witness, missing/archived identity, reading/continuation references, immutable linked snapshots and no-link exclusion');

 // Durrah sources start after their author. The implicit join must be
 // reported separately, not misrepresented as a missing name in the prose.
const durrahPeople=[p('jazari','إمام المقرئين أبي الخير محمد بن محمد الجزري'),p('first','أبي محمد عبد الرحمن بن أحمد البغدادي'),p('second','أبي عبد الله محمد بن عبد الرحمن الحنفي'),p('teacher2','أبي عبد الله محمد بن أحمد الصائغ المصري'),p('rawi2','أبي يعقوب إسحاق بن إبراهيم الوراق'),p('imam2','أبي محمد خلف بن هشام البزار')];
const node=(person_id:string)=>({person_id,route_source:false});
const durrahParent={...parent,confirmed:false,branches:[[]]};
const durrahRoute={...route,qari_id:'khalaf',rawi:'إسحاق',confirmed:false,continuation:'',continuation_ids:null,branches:[['first','teacher2','rawi2'].map(node),['second','teacher2'].map(node)]};
const durrahSource={id:'durrah-source',title:'CHAIN:khalaf:إسحاق',body:'عن أبي محمد عبد الرحمن بن أحمد البغدادي، وأبي عبد الله محمد بن عبد الرحمن الحنفي، وهما قرءا على أبي عبد الله محمد بن أحمد الصائغ المصري، عن الإمام أبي يعقوب إسحاق بن إبراهيم الوراق صاحب الرواية، عن الإمام أبي محمد خلف بن هشام البزار صاحب القراءة'};
const durrahLib:BuilderLibrary={...lib,people:durrahPeople,books:[{...lib.books[0],title:'الدرة',author_id:'jazari'}],chains:[durrahParent,durrahRoute],continuationSections:[durrahSource]};
const savedDurrah=JSON.stringify(durrahLib);
const durrahAudit=validateRoute(durrahLib,durrahRoute);
assert.ok(durrahAudit.issues.some(i=>i.code==='author-boundary-unverified'));
assert.ok(!durrahAudit.issues.some(i=>i.code==='name-not-found'),'implicit author and attached conjunction not reported as missing written names');
assert.ok(!durrahAudit.issues.some(i=>i.code==='rawi-endpoint-missing'),'tahweel: a branch ending at the shared narrator reuses the saved tail');
assert.deepEqual(durrahAudit.issues.filter(i=>i.code==='shared-tail').map(i=>[i.branch,i.personId]),[[2,'teacher2']]);
const disconnected={...durrahRoute,branches:[durrahRoute.branches[0],[node('second')]]};
assert.deepEqual(validateRoute(durrahLib,disconnected).issues.filter(i=>i.code==='rawi-endpoint-missing').map(i=>i.branch),[2],'a genuinely unconnected branch still requires review');
const collisionId={...durrahLib,people:[...durrahPeople,p('other-teacher',durrahPeople[3].name)]};
const differentIdentity={...durrahRoute,branches:[durrahRoute.branches[0],[node('second'),node('other-teacher')]]};
assert.ok(validateRoute(collisionId,differentIdentity).issues.some(i=>i.code==='rawi-endpoint-missing'),'matching names do not establish a shared narrator ID');
const complete={...durrahRoute,branches:[durrahRoute.branches[0],[...durrahRoute.branches[1],node('rawi2')]]};
assert.ok(!validateRoute(durrahLib,complete).issues.some(i=>i.code==='rawi-endpoint-missing'));
const unwitnessed={...durrahLib,continuationSections:[{...durrahSource,body:durrahSource.body.replace('أبي عبد الله محمد بن أحمد الصائغ المصري','شيخ غير معين')}]};
assert.ok(validateRoute(unwitnessed,durrahRoute).issues.some(i=>i.code==='rawi-endpoint-missing'),'shared tail still needs its textual witness');
assert.ok(validateRoute({...durrahLib,books:[{...durrahLib.books[0],title:'الشاطبية'}]},durrahRoute).issues.some(i=>i.code==='name-not-found'&&i.personId==='jazari'),'do not suppress missing names for other books');
assert.equal(orderedNameEvidence(['second'],durrahSource.body,nameWitnesses(durrahPeople)).issues.length,0);
const collision=[...durrahPeople,p('another','وأبي عبد الله محمد بن عبد الرحمن الحنفي')];
assert.ok(orderedNameEvidence(['second'],durrahSource.body,nameWitnesses(collision)).issues.length,'attached conjunction cannot override a distinct registered spelling');
assert.equal(JSON.stringify(durrahLib),savedDurrah,'source and saved graph untouched');
console.log('PASS Durrah source scope, attached waw, tahweel shared tails, disconnected branch detection and original preservation');

const kubra={...route,reading_scope:'kubra' as const,continuation_ids:null,continuation:''};
const kubraLib={...otherBook,chains:[parent,kubra]};
const kubraPreview=selectKubraRawiSuffix(kubraLib,kubra,'source');
assert.equal(kubraPreview?.body,'عن أبي عبد الرحمن نافع المدني صاحب القراءة');
assert.equal(kubraPreview?.status,'preview');
assert.equal(selectKubraRawiSuffix(kubraLib,kubra,'rawi-ref'),null);
assert.equal(selectKubraRawiSuffix(lib,route,'source'),null);
assert.equal(selectKubraRawiSuffix(kubraLib,{...kubra,branches:[[node('teacher')]]},'source'),null);
assert.equal(selectKubraRawiSuffix({...kubraLib,continuationSections:[...sections,{...sections[0],id:'duplicate'}]},kubra,'source'),null);
assert.equal(JSON.stringify({lib,record}),before);
console.log('PASS explicit Kubra suffix preview without Shatibiyya prefix or approval');

const grouped=(entry:ReturnType<typeof validateRoute>)=>groupConsistencyIssues(entry).map(g=>g.category);
assert.deepEqual(orderedNameEvidence(['teacher'],body,witness).aliasesUsed,[{personId:'teacher',personName:people[1].name}]);
assert.ok(grouped(validateRoute(lib,route)).includes('aliases'));
assert.ok(!grouped(validateRoute(lib,route)).includes('names'));
assert.ok(grouped(validateRoute(lib,{...route,book_chain_id:'missing'})).includes('integrity'));
assert.ok(grouped(durrahAudit).includes('branches'));
assert.ok(grouped(durrahAudit).includes('boundaries'));
const tahweelSource={...durrahSource,body:durrahSource.body.replace('، وأبي',' (ح)، وأبي')};
assert.ok(validateRoute({...durrahLib,continuationSections:[tahweelSource]},durrahRoute).issues.some(i=>i.code==='tahweel-preserved'&&i.severity==='info'));
const changedSnapshot=validateLinkedRecord({...lib,chains:[parent,{...route,revision:2}]},{...record,payload:{...record.payload,personalChain:body.replace('عن أَبُو محمد علي، ','')}})!;
assert.equal(changedSnapshot.status,'review');
assert.ok(grouped(changedSnapshot).includes('snapshots'));
assert.ok(grouped(changedSnapshot).includes('names'));
assert.ok(grouped(validateRoute(kubraLib,kubra)).includes('kubra'));
assert.equal(validateRoute(kubraLib,kubra).pathsChecked,0);
assert.ok(!validateRoute(kubraLib,kubra).issues.some(i=>i.code==='source-selection'));
assert.equal(JSON.stringify({lib,record}),before);
console.log('PASS classified audit categories, preserved aliases, historical divergence, shared-tail/Tahweel, author boundary, and Kubra scope');

 // Save-path regressions: the normal API must not auto-attach the global
 // reading-slot continuation to Kubra or replace confirmed legacy prose.
const originalKubra={...kubra,confirmed:false};
const sourceParts=[
 {id:'qari-source',title:'QARI:nafi',body:'عن الصحابي التجريبي'},
 {id:'prophet-source',title:'PROPHET:nafi',body:'وقرأ على رسول الله ﷺ'},
];
const scopedSections=[sections[0],...sourceParts,...(['rawi','qari','prophet'] as const).map((kind,i)=>{
 const source=i===0?sections[0]:sourceParts[i-1];
 const start=i===0?body.indexOf('، عن أبي عبد الرحمن'):0;
 return {...sections[i+1],body:source.body.slice(start),sourceSelection:{id:source.id,start,end:source.body.length},sourceBody:source.body};
})];
const scoped={...kubraLib,chains:[parent,originalKubra],continuationSections:scopedSections};
const selected={...originalKubra,continuation_ids:['rawi-ref','qari-ref','prophet-ref'],kubra_source_id:'source'};
const untouched=JSON.stringify(scoped);
assert.equal(prepareRouteContinuation(scoped,originalKubra).continuation,'','no implicit Kubra selection');
assert.throws(()=>prepareRouteContinuation(scoped,{...selected,kubra_source_id:undefined}),/explicit Kubra/u);
assert.throws(()=>prepareRouteContinuation(scoped,{...selected,kubra_source_id:'qari-source'}),/source or rawi/u);
assert.throws(()=>prepareRouteContinuation(scoped,{...selected,branches:[[node('teacher')]]}),/source or rawi/u);
assert.throws(()=>prepareRouteContinuation(scoped,{...selected,revision:0}),/reload/u);
assert.throws(()=>prepareRouteContinuation(scoped,{...selected,reading_scope:'sughra'}),/scope/u);
assert.throws(()=>prepareRouteContinuation(scoped,{...originalKubra,continuation_override:true,continuation:'arbitrary'}),/source-backed/u);
const chosen=prepareRouteContinuation(scoped,selected);
assert.deepEqual(chosen.continuation_ids,['rawi-ref','qari-ref','prophet-ref']);
assert.ok(chosen.continuation?.startsWith('عن أبي عبد الرحمن نافع المدني صاحب القراءة'));
assert.ok(!chosen.continuation?.includes('صاحب الرواية'));
assert.throws(()=>prepareRouteContinuation({...scoped,continuationSections:scopedSections.map(s=>s.id==='qari-ref'?{...s,body:'changed'}:s)},selected),/source changed/u);
const legacy={...originalKubra,confirmed:true,continuation:'نص قديم محفوظ لا يستبدل',continuation_ids:null,continuation_override:false};
const legacyLib={...scoped,chains:[parent,legacy]};
assert.throws(()=>prepareRouteContinuation(legacyLib,{...legacy,continuation:'automatic replacement',continuation_ids:selected.continuation_ids}),/legacy Kubra/u);
const preserved=prepareRouteContinuation(legacyLib,legacy);
assert.equal(preserved.continuation,legacy.continuation);
assert.equal(preserved.continuation_ids,null);
assert.equal(preserved.confirmed,true);
assert.throws(()=>prepareRouteContinuation(legacyLib,{...legacy,rawi:'ورش'}),/legacy Kubra/u);
assert.throws(()=>prepareRouteContinuation(legacyLib,{...legacy,kubra_source_id:'source'}),/legacy Kubra/u);
assert.throws(()=>prepareRouteContinuation(legacyLib,{...legacy,branches:[[node('teacher')]]}),/narrator identities/u);
const alreadyLinked={...originalKubra,continuation:chosen.continuation!,continuation_ids:chosen.continuation_ids};
assert.throws(()=>prepareRouteContinuation({...scoped,chains:[parent,alreadyLinked]},{...alreadyLinked,continuation:'',continuation_ids:null}),/explicit Kubra/u);
const sughra={...originalKubra,reading_scope:'sughra' as const};
assert.deepEqual(prepareRouteContinuation({...scoped,chains:[parent,sughra]},sughra).continuation_ids,selected.continuation_ids,'ordinary Sughra resolution unchanged');
assert.equal(JSON.stringify(scoped),untouched);
console.log('PASS save scope: explicit Kubra provenance, stale revision, source drift, legacy protection and Sughra compatibility');

 // Explicit upper-source associations never replace the historical source
 // or the approved continuation. Use production identity-only fixtures;
 // no personal data, no database writes.
for(const ref of REVIEWED_UPPER_EVIDENCE.filter(r=>r.kind!=='published'&&!r.branchChildren)){
 const author=p(ref.authorId,'مؤلف الكتاب');
 const all=[author,...ref.parents.map(w=>p(w.id,w.name)),...ref.children.map(w=>p(w.id,w.name))];
 const pp:BuilderChain={...parent,id:ref.parentId,book_id:ref.bookId,confirmed:false,branches:[ref.parents.map(w=>node(w.id))]};
 const rr:BuilderChain={...route,id:ref.routeId,route_code:ref.routeCode,book_id:ref.bookId,book_chain_id:ref.parentId,qari_id:ref.qariId,rawi:ref.rawi,reading_scope:ref.scope as BuilderChain['reading_scope'],confirmed:false,continuation_ids:null,continuation:'عن الإمام نص محفوظ',branches:[ref.children.map(w=>node(w.id))]};
 const ss={id:ref.sourceId!,title:ref.kind==='independent'?'مرجع مستقل':'CHAIN:'+ref.qariId+':'+ref.rawi,body:ref.kind==='independent'?[...ref.parents.map(w=>w.name),author.name,...ref.children.map(w=>w.name)].join('، عن '):'نص الرواية القديم المحفوظ بلا تغيير'};
 const ll:BuilderLibrary={...lib,people:all,books:[{id:ref.bookId,title:ref.kind==='independent'?'المصباح':'الدرة',author_id:ref.authorId,archived:false}],chains:[pp,rr],continuationSections:[ss]};
 const original=JSON.stringify(ll);
 assert.equal(explicitUpperSanadEvidence(ll,rr)?.valid,true);
 const audit=validateRoute(ll,rr);
 assert.equal(audit.pathsChecked,1);
 assert.equal(audit.pathsMatched,1);
 assert.ok(audit.issues.some(i=>i.code==='upper-source-selected'));
 assert.ok(!audit.issues.some(i=>['name-not-found','author-boundary-unverified','kubra-independent-source-needed'].includes(i.code)));
 const result=compareExplicitUpperSanad(ll,rr,audit)!;
 assert.equal(result.status,'review','separate scholarly confirmation still required');
 assert.equal(result.paths[0].missing.length,0);
 assert.ok(result.sourceText.includes(ref.citation));
 assert.deepEqual(result.sourceIds,ref.kind==='independent'?[ref.sourceId]:[]);
 assert.equal(JSON.stringify(ll),original,'source texts, continuation and identity arrays unchanged');
 for(const bad of [{...rr,rawi:'other'},{...rr,reading_scope:ref.scope==='kubra'?'sughra' as const:'kubra' as const},{...rr,branches:[rr.branches[0].slice(1)]},{...rr,book_chain_id:'other'}]){
  assert.equal(explicitUpperSanadEvidence(ll,bad)?.valid,false);
  assert.equal(validateRoute(ll,bad).pathsMatched,0,'scope or graph changes fail closed, no old witness fallback');
 }
 assert.equal(explicitUpperSanadEvidence(ll,{...rr,id:'unrelated-route'}),null);
 assert.equal(compareExplicitUpperSanad(ll,{...rr,id:'unrelated-route'}),null);
 assert.equal(validateRoute({...ll,continuationSections:[]},rr).pathsMatched,0,'missing reference not inferred');
 assert.equal(validateRoute({...ll,people:all.map(person=>person.id===ref.children[0].id?{...person,archived:true}:person)},rr).pathsMatched,0);
 if(ref.kind==='independent')assert.equal(validateRoute({...ll,continuationSections:[{...ss,body:'نص غير مطابق'}]},rr).pathsMatched,0);
}
console.log('PASS explicit upper references: exact reviewed IDs, preserved titles and old source, scope, parent, missing reference, no automatic review');

 // Both renderer and audit use the same ordered alias evidence, including
 // repeated identities, ambiguous aliases and an implicit author boundary.
const cmp=compareStructuredRoute(lib.books[0],parent,route,people,[sections[0]]);
assert.equal(cmp.status,'match');
assert.equal(cmp.paths[0].missing.length,0);
assert.ok(cmp.notes.some(n=>n.includes('بديل محفوظ فريد')));
const ambiguousPeople=[...people,p('ambiguous','شخص آخر',['أبو محمد علي'])];
assert.equal(compareStructuredRoute(lib.books[0],parent,route,ambiguousPeople,[sections[0]]).status,'review');
assert.ok(compareStructuredRoute(lib.books[0],parent,route,ambiguousPeople,[sections[0]]).paths[0].missing.includes(people[1].name));
const repeated={...route,branches:[[node('teacher'),node('teacher'),node('rawi')]]};
const repeatedComparison=compareStructuredRoute(lib.books[0],parent,repeated,people,[sections[0]]);
assert.equal(repeatedComparison.paths[0].matched.filter(n=>n===people[1].name).length,1);
assert.equal(repeatedComparison.paths[0].missing.filter(n=>n===people[1].name).length,1);
const durrahComparison=compareStructuredRoute(durrahLib.books[0],durrahParent,{...durrahRoute,continuation:'عن الإمام'},durrahPeople,[durrahSource]);
assert.equal(durrahComparison.status,'review','unverified author junction remains explicit');
assert.ok(durrahComparison.paths.every(p=>!p.missing.length&&!p.matched.includes(durrahPeople[0].name)&&p.names.includes(durrahPeople[0].name)));
assert.ok(durrahComparison.notes.some(n=>n.includes('اتصال المؤلف')));
assert.ok(compareStructuredRoute({...durrahLib.books[0],title:'الشاطبية'},durrahParent,{...durrahRoute,continuation:'عن الإمام'},durrahPeople,[durrahSource]).paths.every(p=>p.missing.includes(durrahPeople[0].name)));
const missingTeacher={...durrahSource,body:durrahSource.body.replace('أبي عبد الله محمد بن أحمد الصائغ المصري','شيخ آخر')};
assert.ok(compareStructuredRoute(durrahLib.books[0],durrahParent,{...durrahRoute,continuation:'عن الإمام'},durrahPeople,[missingTeacher]).paths.every(p=>p.missing.includes(durrahPeople[3].name)));
for(const ref of REVIEWED_UPPER_EVIDENCE.filter(r=>r.kind==='published')){
 const all=[p(ref.authorId,ref.authorName!),...ref.parents.map(w=>p(w.id,w.name)),...ref.children.map(w=>p(w.id,w.name))];
 const pp:BuilderChain={...parent,id:ref.parentId,book_id:ref.bookId,confirmed:true,reading_scope:'kubra',branches:[ref.parents.map(w=>node(w.id))]};
 const rr:BuilderChain={...route,id:ref.routeId,route_code:ref.routeCode,book_id:ref.bookId,book_chain_id:ref.parentId,qari_id:ref.qariId,rawi:ref.rawi,reading_scope:'kubra',confirmed:true,continuation_ids:null,continuation_override:false,continuation:ref.rawiClause+'، عن الإمام',branches:[ref.children.map(w=>node(w.id))]};
 const ll:BuilderLibrary={...lib,people:all,books:[{id:ref.bookId,title:'المستنير',author_id:ref.authorId,archived:false}],chains:[pp,rr],continuationSections:[]};
 const original=JSON.stringify(ll);
 assert.equal(explicitUpperSanadEvidence(ll,rr)?.valid,true);
 const audit=validateRoute(ll,rr);
 assert.equal(audit.pathsMatched,1);
 assert.ok(audit.issues.some(i=>i.code==='legacy-continuation'));
 assert.ok(!audit.issues.some(i=>i.code==='kubra-independent-source-needed'));
 const comparison=compareExplicitUpperSanad(ll,rr,audit)!;
 assert.equal(comparison.status,'review');
 assert.equal(comparison.paths[0].missing.length,0);
 assert.deepEqual(comparison.sourceIds,[]);
 assert.ok(comparison.sourceText.includes(ref.citation)&&comparison.sourceText.includes(ref.parentUrl!));
 assert.equal(selectKubraRawiSuffix(ll,rr,ref.url),null);
 assert.equal(prepareRouteContinuation(ll,rr).continuation,rr.continuation);
 for(const bad of [{...rr,confirmed:false},{...rr,reading_scope:'sughra' as const},{...rr,continuation:'changed'},{...rr,continuation_ids:['new']},{...rr,branches:[rr.branches[0].slice(1)]},{...rr,rawi:'other'}]){
  assert.equal(explicitUpperSanadEvidence(ll,bad)?.valid,false);
  assert.equal(validateRoute(ll,bad).pathsMatched,0);
 }
 assert.equal(explicitUpperSanadEvidence({...ll,people:all.map(person=>person.id===ref.authorId?{...person,name:'other'}:person)},rr)?.valid,false);
 assert.equal(JSON.stringify(ll),original,'legacy data preserved');
}
console.log('PASS unified comparison: aliases, repeated occurrences, Durrah boundary, published Mustanir witnesses and legacy isolation');

for(const ref of REVIEWED_UPPER_EVIDENCE.filter(r=>r.branchChildren)){
 const branches=ref.branchChildren!;
 const all=[p(ref.authorId,'مؤلف الكتاب'),...new Map(branches.flat().map(w=>[w.id,p(w.id,w.name)])).values()];
 const pp:BuilderChain={...parent,id:ref.parentId,book_id:ref.bookId,branches:[[]]};
 const rr:BuilderChain={...route,id:ref.routeId,route_code:ref.routeCode,book_id:ref.bookId,book_chain_id:ref.parentId,qari_id:ref.qariId,rawi:ref.rawi,reading_scope:'sughra',confirmed:true,continuation_ids:null,continuation:'عن الإمام نص محفوظ',branches:branches.map(b=>b.map(w=>node(w.id)))};
 const ss={id:ref.sourceId!,title:'CHAIN:'+ref.qariId+':'+ref.rawi,body:'نص الرواية القديم المحفوظ بلا تغيير'};
 const ll:BuilderLibrary={...lib,people:all,books:[{id:ref.bookId,title:'الدرة',author_id:ref.authorId,archived:false}],chains:[pp,rr],continuationSections:[ss]};
 const before=JSON.stringify(ll);
 const audit=validateRoute(ll,rr);
 assert.equal(explicitUpperSanadEvidence(ll,rr)?.valid,true);
 assert.equal(audit.pathsChecked,2);
 assert.equal(audit.pathsMatched,2);
 const cmp=compareExplicitUpperSanad(ll,rr,audit)!;
 assert.ok(cmp.paths.every(path=>path.missing.length===0));
 assert.ok(cmp.sourceText.includes('(ح)'));
 if(ref.routeCode==='1074')assert.equal(cmp.paths[0].names.at(-1),cmp.paths[1].names.at(-1));
 if(ref.routeCode==='1075')assert.ok(cmp.sourceText.includes('من الكتاب'));
 for(const bad of [{...rr,branches:[rr.branches[0]]},{...rr,branches:[rr.branches[1],rr.branches[0]]},{...rr,branches:[rr.branches[0],rr.branches[1].slice(1)]}]){
  assert.equal(explicitUpperSanadEvidence(ll,bad)?.valid,false);
  assert.equal(validateRoute(ll,bad).pathsMatched,0);
 }
 assert.equal(JSON.stringify(ll),before);
}
assert.equal(REVIEWED_UPPER_EVIDENCE.length,9);
console.log('PASS nine qualified references and exact multi-branch evidence; saved shared tail unchanged');

// Actual 22 anonymized holding suffixes; no private prefix or owner/record IDs.
import {linkedHoldingFixtures} from './fixtures/linked-holding-revisions';
import {linkedContentEvidence} from '../legacy/lib/linkedSanadEvidence';
import {normalizedSanadName} from '../legacy/lib/sanadNameEvidence';
assert.equal(linkedHoldingFixtures.length,22);
assert.equal(new Set(linkedHoldingFixtures.map(x=>x.route)).size,17);
for(const f of linkedHoldingFixtures){
 const ids=f.people.map(p=>p.id),w=nameWitnesses(f.people),before=JSON.stringify(f);
 const evidence=linkedContentEvidence([ids],f.body,f.continuation,w);
 assert.equal(evidence.status,'compatible',f.fixture+' route '+f.route+' '+evidence.reason);
 const rr:BuilderChain={...route,id:'fixture-route',book_chain_id:'fixture-parent',revision:f.currentRevision,branches:[ids.slice(1).map(node)],continuation:f.continuation};
 const ll:BuilderLibrary={...lib,people:f.people,books:[{id:'book',title:'كتاب تجريبي',author_id:ids[0],archived:false}],chains:[{...parent,id:'fixture-parent'},rr]};
 const rec={id:f.fixture,kind:'ijazahHoldings',payload:{qariId:rr.qari_id,rawi:rr.rawi,builderRouteId:rr.id,builderRevision:f.savedRevision,personalChain:f.body}};
 const entry=validateLinkedRecord(ll,rec)!;
 assert.equal(entry.status,'consistent',f.fixture+' '+JSON.stringify(entry.issues));
 assert.equal(entry.revisionState,'historical');
 assert.ok(entry.issues.some(i=>i.code==='compatible-historical-revision'));
 assert.equal(validateLinkedRecord(ll,{...rec,payload:{...rec.payload,builderRevision:f.currentRevision}})?.revisionState,'current');
 assert.equal(validateLinkedRecord(ll,{...rec,payload:{...rec.payload,builderRevision:f.currentRevision+1}})?.status,'review');
 const missing=linkedContentEvidence([[...ids.slice(0,1),'missing-person',...ids.slice(1)]],f.body,f.continuation,w);
 assert.notEqual(missing.status,'compatible');
 assert.equal(linkedContentEvidence([ids],f.body+' نص زائد',f.continuation,w).status,'continuation-differs');
 assert.equal(linkedContentEvidence([ids],f.body,f.continuation+' نص محرف',w).status,'continuation-differs');
 assert.equal(linkedContentEvidence([ids,[...ids].reverse()],f.body,f.continuation,w).status,'unverified');
 assert.equal(linkedContentEvidence([[ids[0],ids[0],...ids.slice(1)]],f.body,f.continuation,w).status,'narrators-differ');
 const normal=normalizedSanadName(f.body),first=normalizedSanadName(f.people[0].name);
 assert.notEqual(linkedContentEvidence([ids],normal.replace(first,first+' عن راو زائد'),f.continuation,w).status,'compatible');
 assert.notEqual(linkedContentEvidence([ids],normal.replace(first,first+' ح'),f.continuation,w).status,'compatible');
 assert.equal(JSON.stringify(f),before,'fixture preserved');
}
assert.equal(linkedContentEvidence([['author','teacher','rawi']],body,'عن أبي عبد الرحمن نافع المدني صاحب القراءة',witness).status,'compatible');
assert.equal(linkedContentEvidence([['author','teacher','rawi']],body.replace('عن أَبُو محمد علي، ','') ,'عن أبي عبد الرحمن نافع المدني صاحب القراءة',witness).status,'narrators-differ');
assert.equal(linkedContentEvidence([['author','teacher','rawi']],body.replace('عن أَبُو محمد علي','عن راو زائد، عن أَبُو محمد علي'),'عن أبي عبد الرحمن نافع المدني صاحب القراءة',witness).status,'narrators-differ');
assert.equal(linkedContentEvidence([['author','teacher','rawi']],body,'عن أبي عبد الرحمن نافع المدني صاحب القراءة',nameWitnesses([...people,p('ambiguous','شخص آخر',['أبو محمد علي'])])).status,'narrators-differ');
console.log('PASS all 22 anonymized holdings, 17 routes, historical and current classifications, missing and extra narrators, changed continuation, ambiguous names and unverified branches');

import {MISBAH_PARENT_WITNESS} from '../legacy/lib/upperSanadEvidence';
{
 const ref=REVIEWED_UPPER_EVIDENCE.find(r=>r.routeCode==='1021')!;
 const fixture=linkedHoldingFixtures.find(f=>f.route==='1021')!;
 const known=[...ref.parents,{id:ref.authorId,name:fixture.people[ref.parents.length].name},...ref.children];
 const people:BuilderPerson[]=known.map((w,i)=>({...fixture.people[i],id:w.id}));
 people.push(p(MISBAH_PARENT_WITNESS.teacher.id,MISBAH_PARENT_WITNESS.teacher.name));
 const pp:BuilderChain={...parent,id:ref.parentId,book_id:ref.bookId,confirmed:true,revision:8,branches:[ref.parents.map(w=>node(w.id)),[node(MISBAH_PARENT_WITNESS.teacher.id),...ref.parents.slice(1).map(w=>node(w.id))]]};
 const rr:BuilderChain={...route,id:ref.routeId,route_code:ref.routeCode,book_id:ref.bookId,book_chain_id:pp.id,qari_id:ref.qariId,rawi:ref.rawi,reading_scope:'kubra',revision:7,confirmed:true,continuation:fixture.continuation,continuation_ids:null,branches:[ref.children.map(w=>node(w.id))]};
 const source={id:ref.sourceId!,title:'مرجع مستقل',body:known.map(w=>w.name).join('، عن ')};
 const ll:BuilderLibrary={...lib,people,books:[{id:ref.bookId,title:'المصباح',author_id:ref.authorId,archived:false}],chains:[pp,rr],continuationSections:[source]};
 const rec={id:'holding',kind:'ijazahHoldings',payload:{qariId:rr.qari_id,rawi:rr.rawi,builderRouteId:rr.id,builderRevision:1,personalChain:fixture.body}};
 const before=JSON.stringify({ll,rec});
 assert.equal(explicitUpperSanadEvidence(ll,rr)?.parallelParent,true);
 assert.equal(explicitUpperSanadEvidence(ll,rr)?.valid,true);
 const audit=validateRoute(ll,rr);assert.equal(audit.pathsChecked,2);assert.equal(audit.pathsMatched,2);
 assert.ok(audit.issues.some(i=>i.code==='upper-source-parallel-parent'));
 const cmp=compareExplicitUpperSanad(ll,rr,audit)!;
 assert.equal(cmp.paths.length,2);assert.equal(cmp.paths[0].names.length,cmp.paths[1].names.length);
 assert.ok(cmp.paths.every(x=>x.missing.length===0));assert.ok(cmp.sourceText.includes(MISBAH_PARENT_WITNESS.url));
 assert.equal(cmp.paths[0].names[0],ref.parents[0].name);assert.equal(cmp.paths[1].names[0],MISBAH_PARENT_WITNESS.teacher.name);
 assert.equal(validateLinkedRecord(ll,rec)?.status,'consistent');
 assert.equal(validateLinkedRecord(ll,rec)?.pathsMatched,1);
 assert.ok(validateLinkedRecord(ll,rec)?.issues.some(i=>i.code==='linked-selected-book-path'));
 const reading={...rec,kind:'additionalShaykhReadingSanads',payload:{...rec.payload,personalChain:undefined,sanadText:fixture.body}};
 assert.equal(validateLinkedRecord(ll,reading)?.status,'consistent');
 const wrong={...pp,branches:[pp.branches[0],[node('unverified'),...pp.branches[1].slice(1)]]};
 assert.equal(explicitUpperSanadEvidence({...ll,chains:[wrong,rr]},rr)?.valid,false);
 assert.equal(validateRoute({...ll,chains:[wrong,rr]},rr).pathsMatched,0);
 assert.equal(validateRoute({...ll,continuationSections:[{...source,body:'غير مطابق'}]},rr).pathsMatched,0);
 assert.equal(explicitUpperSanadEvidence({...ll,people:people.map(x=>x.id===MISBAH_PARENT_WITNESS.teacher.id?{...x,archived:true}:x)},rr)?.valid,false);
 assert.equal(validateLinkedRecord(ll,{...rec,payload:{...rec.payload,personalChain:fixture.body+' نص زائد'}})?.status,'review');
 assert.equal(JSON.stringify({ll,rec}),before);
}
console.log('PASS Misbah exact parallel parent evidence, equal path counts, legacy personal path selection and invalid branch rejection');

import {planPreparedRefresh} from '../legacy/lib/preparedRouteRefresh';
import {resolveSanadContinuation} from '../legacy/lib/unifiedSanad';
for(const code of ['1070','1073']){
 const ref=REVIEWED_UPPER_EVIDENCE.find(r=>r.routeCode===code)!;
 const author='إِمَامِ المُقرِئِينَ أَبِي الخَيرِ مُحَمَّدِ بنِ مُحَمَّدٍ الجَزَرِيِّ';
 const prefix='عن الشيخ محمد التجريبي، عن الشيخ إبراهيم العبيدي';
 const bridge='عن راو مشترك تجريبي، عن '+author;
 const rawiClause='عن الإمام صاحب القراءة';
 const old='عن راو سابق تجريبي، عن الإمام '+ref.children.at(-1)!.name+' صاحب الرواية، '+rawiClause;
 const sections:ContinuationSection[]=[{id:ref.sourceId!,title:'CHAIN:'+ref.qariId+':'+ref.rawi,body:old},{id:'bridge',title:'من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند',body:bridge},{id:'old-sahaba',title:'CHAIN:'+ref.qariId+':sahaba',body:'عن الصحابي'},{id:'old-prophet',title:'CHAIN:'+ref.qariId+':prophet',body:'قرأ على النبي ﷺ'},...(['rawi','qari','prophet'] as const).map((kind,i)=>({id:'new-'+kind,title:kind,body:[rawiClause,'عن الصحابي','قرأ على النبي ﷺ'][i],continuation:{version:1 as const,kind,qariId:ref.qariId,rawi:kind==='rawi'?ref.rawi:undefined,variant:'',status:'approved' as const}}))];
 const pp:BuilderChain={...parent,id:ref.parentId,book_id:ref.bookId,confirmed:true,revision:2,branches:[[]]};
 const rr:BuilderChain={...route,id:ref.routeId,route_code:code,book_id:ref.bookId,book_chain_id:pp.id,qari_id:ref.qariId,rawi:ref.rawi,reading_scope:'sughra',revision:9,confirmed:true,continuation_ids:['new-rawi','new-qari','new-prophet'],continuation:resolveSanadContinuation(sections,ref.qariId,ref.rawi,['new-rawi','new-qari','new-prophet']).text,branches:[ref.children.map(w=>node(w.id))]};
 const library:BuilderLibrary={...lib,people:[p(ref.authorId,author),...ref.children.map(w=>p(w.id,w.name))],books:[{id:ref.bookId,title:'الدرة',author_id:ref.authorId,archived:false}],chains:[pp,rr],continuationSections:sections};
 const holding={qariId:ref.qariId,rawi:'',junction:'ubaydi',personalChain:prefix};
 const selection={routeId:rr.id,routeRevision:9,parentRevision:2,sourceId:ref.sourceId!};
 const chain='مقدمة ثابتة\n'+prefix+'، '+bridge+'، '+old+'، عن الصحابي. قرأ على النبي ﷺ.\n\nخاتمة ثابتة';
 const snapshot=JSON.stringify({holding,library,chain});
 const result=planPreparedRefresh(chain,holding,ref.rawi,selection,library);
 assert.equal(result.changed,true);assert.ok(result.chain.startsWith('مقدمة ثابتة\n'+prefix+'، '+bridge+'، '));
 assert.ok(result.chain.endsWith('، عن الصحابي. قرأ على النبي ﷺ.\n\nخاتمة ثابتة'));assert.ok(result.chain.includes(ref.children[0].name));
 assert.equal(planPreparedRefresh(result.chain,holding,ref.rawi,selection,library).changed,false);
 const vocalized=result.chain.replace('صاحب الرواية','صَاحِبِ الرِّوَايَةِ').replace('صاحب القراءة','صَاحِبِ القِرَاءَةِ').replace('التجريبي','التَّجريبي');
 const markedLibrary={...library,continuationSections:sections.map(x=>x.id===ref.sourceId?{...x,body:x.body.replace('صاحب الرواية','صَاحِبِ الرِّوَايَةِ').replace('صاحب القراءة','صَاحِبِ القِرَاءَةِ')}:x)};
 const verified=planPreparedRefresh(vocalized,holding,ref.rawi,selection,markedLibrary);
 assert.equal(verified.changed,false);assert.equal(verified.chain,vocalized);
 assert.throws(()=>planPreparedRefresh(vocalized.replace('الرِّوَايَةِ','القراءة'),holding,ref.rawi,selection,markedLibrary));
 assert.throws(()=>planPreparedRefresh(chain,holding,ref.rawi,{...selection,routeRevision:8},library));
 assert.throws(()=>planPreparedRefresh(chain,{...holding,personalChain:prefix+'، عن آخر'},ref.rawi,selection,library));
 assert.throws(()=>planPreparedRefresh(chain+'، '+bridge+'، '+old,holding,ref.rawi,selection,library));
 assert.throws(()=>planPreparedRefresh(chain.replace('عن الصحابي','عن شخص آخر'),holding,ref.rawi,selection,library));
 assert.throws(()=>planPreparedRefresh(chain,holding,'رواية أخرى',selection,library));
 assert.throws(()=>planPreparedRefresh(chain,holding,ref.rawi,selection,{...library,chains:[pp,{...rr,reading_scope:'kubra'}]}));
 assert.throws(()=>planPreparedRefresh(chain,holding,ref.rawi,selection,{...library,chains:[pp,{...rr,branches:[...rr.branches,...rr.branches]}]}));
 assert.equal(JSON.stringify({holding,library,chain}),snapshot);
}
console.log('PASS exact prepared Durrah refresh, preserved prefix and suffix, idempotence, stale revision and ambiguous route rejection');


import {assembleIjazah,correctPreparedSourceWording} from '../legacy/lib/assembleIjazah';
{
 const oldKhalaf='عن شيخ محفوظ، عن أبي الحسن إدريس بن عبد الكريم الحداد، عن راو محفوظ';
 const newKhalaf='عن شيخ محفوظ، عن أبي الحسن إدريس بن عبد الكريم الحداد الكوفي، عن راو محفوظ';
 const oldJammaz='عن شيخ محفوظ، عن أبي علي الحسن بن الفضل الشرمقاني، عن الإمام أبي الربيع سليمان بن محمد المعروف بـ ابن جمّاز صاحب الرواية، عن إمام محفوظ';
 const newJammaz='عن شيخ محفوظ، عن أبي علي الحسن بن أبي الفضل الشرمقاني، عن الإمام أبي الربيع سليمان بن مسلم المعروف بـ ابن جمّاز صاحب الرواية، عن إمام محفوظ';
 assert.equal(correctPreparedSourceWording('CHAIN:hamza:خلف',oldKhalaf),newKhalaf);
 assert.equal(correctPreparedSourceWording('CHAIN:abujafar:ابن جمّاز',oldJammaz),newJammaz);
 assert.equal(correctPreparedSourceWording('CHAIN:abujafar:ابن جمّاز',newJammaz),newJammaz);
 assert.throws(()=>correctPreparedSourceWording('CHAIN:abujafar:ابن جمّاز',oldJammaz.replace('سليمان بن محمد','سليمان بن آخر')));
 assert.throws(()=>correctPreparedSourceWording('CHAIN:hamza:خلف',oldKhalaf+'، عن أبي الحسن إدريس بن عبد الكريم الحداد'));
 const shortDuri='عن الإمام أبي عمر حفص بن عمر البغدادي الدوري صاحب الرواية';
 assert.equal(correctPreparedSourceWording('CHAIN:kisai:حفص الدوري',shortDuri),shortDuri);
 assert.equal(correctPreparedSourceWording('CHAIN:khalaf:إدريس',oldKhalaf),oldKhalaf);
 const sourceRows=[
  {id:'synthetic-rawi',title:'CHAIN:abujafar:ابن جمّاز',body:oldJammaz,sectionType:'narrator'},
  {id:'synthetic-sahaba',title:'CHAIN:abujafar:sahaba',body:'عن الصحابي',sectionType:'narrator'},
  {id:'synthetic-prophet',title:'CHAIN:abujafar:prophet',body:'عن رسول الله ﷺ',sectionType:'narrator'},
  {id:'synthetic-bridge',title:'من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند',body:'عن ابن الجزري',sectionType:'narrator'},
 ];
 const h={qariId:'abujafar',rawi:'ابن جمّاز',junction:'ubaydi',personalChain:'عن الشيخ سليمان بن محمد، عن إبراهيم العبيدي'};
 const snapshot=JSON.stringify({sourceRows,h});
 const result=assembleIjazah(h,sourceRows);
 assert.equal(result.missing.length,0);
 assert.ok(result.chain.includes('عن الشيخ سليمان بن محمد'));
 assert.ok(result.chain.includes('الحسن بن أبي الفضل الشرمقاني'));
 assert.ok(result.chain.includes('سليمان بن مسلم المعروف بـ ابن جمّاز'));
 assert.ok(result.sectionIds.includes('synthetic-rawi'));
 assert.equal(JSON.stringify({sourceRows,h}),snapshot);
 assert.throws(()=>assembleIjazah(h,[...sourceRows,{...sourceRows[0],id:'duplicate'}]));
}
console.log('PASS generated narrator wording, unchanged source records and prefixes, optional short names, and ambiguous source rejection');

// Shared classical sources feed personal, guest, ordered and preview assembly.
{
 const obsoleteRawh='عن أبي محمد عبد الرحمن بن أحمد البغدادي، عن أبي عبد الله محمد بن أحمد الصائغ المصري';
 const obsoleteWardan='عن أبي حفص عمر بن الحسن الدمشقي، عن أبي الحسن علي بن أحمد المقدسي';
 const correctedRawh='عن أبي المعالي محمد بن أحمد ابن اللبان الدمشقي، عن أبي عبد الله محمد بن أحمد الصائغ المصري، عن أبي طاهر أحمد بن علي ابن سوار البغدادي، عن أبي القاسم المسافر بن طيب البصري';
 const correctedWardan='عن أبي عبد الله محمد بن عبد الرحمن الحنفي، عن أبي منصور محمد بن عبد الملك ابن خيرون البغدادي';
 assert.throws(()=>correctPreparedSourceWording('CHAIN:yaqub:رَوح',obsoleteRawh),/مصدر السند قديم/);
 assert.throws(()=>correctPreparedSourceWording('CHAIN:abujafar:ابن وردان',obsoleteWardan),/مصدر السند قديم/);
 assert.equal(correctPreparedSourceWording('CHAIN:yaqub:رَوح',correctedRawh),correctedRawh);
 assert.equal(correctPreparedSourceWording('CHAIN:abujafar:ابن وردان',correctedWardan),correctedWardan);
 assert.equal(correctPreparedSourceWording('CHAIN:yaqub:رُويس',obsoleteRawh),obsoleteRawh);
 for(const [qariId,rawi,corrected,obsolete] of [['yaqub','رَوح',correctedRawh,obsoleteRawh],['abujafar','ابن وردان',correctedWardan,obsoleteWardan]]){
  const sections=[{id:'bridge',title:'من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند',body:'عن الإمام ابن الجزري',sectionType:'chain'},...[[rawi,corrected],['sahaba','عن الصحابي'],['prophet','عن رسول الله ﷺ']].map(([key,body],i)=>({id:'canonical-'+i,title:'CHAIN:'+qariId+':'+key,body,sectionType:'chain'}))];
  const holding={qariId,rawi,personalChain:'كما أخذته عن الشيخ إبراهيم العُبيدي',junction:'ubaydi'};
  const generated=assembleIjazah(holding,sections);
  assert.equal(generated.missing.length,0);
  assert.ok(generated.chain.includes(corrected));
  assert.throws(()=>assembleIjazah(holding,sections.map(s=>s.title==='CHAIN:'+qariId+':'+rawi?{...s,body:obsolete}:s)),/مصدر السند قديم/);
 }
 console.log('PASS canonical Durrah assembly rejects obsolete Rawh and Ibn Wardan sources without affecting other readings');
}
import {reviewedSourceFingerprint,verifyReviewedLegacyPrepared} from '../legacy/lib/reviewedLegacyPreparedRefresh';
import {REVIEWED_LEGACY_SOURCES,type LegacySourceWitness} from '../legacy/lib/reviewedLegacySourceWitnesses';
import {issuerWording} from '../legacy/lib/ansariWording';
{
 assert.equal(REVIEWED_LEGACY_SOURCES.length,18);
 assert.equal(new Set(REVIEWED_LEGACY_SOURCES.map(w=>w.route_id)).size,18);
 const rawi='إدريس',qari='khalaf';
 const prefix='عن الشيخ صاحب السند الشخصي، عن إبراهيم العبيدي';
 const sections=[
  {id:'bridge',legacyId:'old-bridge',title:'من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند',body:'عن الإمام ابن الجزري'},
  {id:'rawi-section',legacyId:'old-rawi',title:'CHAIN:khalaf:إدريس',body:'عن شيخ أول، (ح) وعن شيخ ثان، وهما عن إدريس'},
  {id:'sahaba',title:'CHAIN:khalaf:sahaba',body:'عن الصحابي'},
  {id:'prophet',title:'CHAIN:khalaf:prophet',body:'عن رسول الله ﷺ'},
 ];
 const parentRoute:BuilderChain={...parent,id:'legacy-parent',book_id:'legacy-book',revision:5};
 const child:BuilderChain={...route,id:'legacy-route',book_id:'legacy-book',book_chain_id:parentRoute.id,route_code:'1075',qari_id:qari,rawi,reading_scope:'sughra',revision:9,continuation_ids:['rawi-section','sahaba','prophet'],branches:[[{person_id:'a',route_source:false},{person_id:'c',route_source:false}],[{person_id:'b',route_source:false},{person_id:'c',route_source:false}]]};
 const lib:BuilderLibrary={people:[p('author','ابن الجزري'),p('a','شيخ أول'),p('b','شيخ ثان'),p('c','إدريس')],books:[{id:'legacy-book',title:'الكتاب',author_id:'author',archived:false}],chains:[parentRoute,child],continuationSections:sections,suggestions:[],continuations:{}};
 const witness:LegacySourceWitness={code:'1075',route_id:child.id,revision:9,parent_rev:5,qari,rawi,parts:4,tails:3,witness:''};
 witness.witness=reviewedSourceFingerprint(witness,lib).fingerprint;
 const holding={id:'holding',ownerId:'owner',legacyId:'old-holding',junction:'ubaydi',qariId:qari,personalChain:prefix};
 const prep={ownerId:'owner',holdingId:'holding',rawi,sourceSignature:JSON.stringify({holdingId:'old-holding',rawi,sectionIds:['old-bridge','old-rawi','sahaba','prophet'],chain:'older customized wording'})};
 const chain='مقدمة مخصصة\n'+[prefix,...sections.map(s=>s.body)].join('، ')+'\nخاتمة محفوظة';
 const verify=(c=chain,h=holding,pr=prep,l=lib)=>verifyReviewedLegacyPrepared(c,h,pr,rawi,l,[witness]);
 const snapshot=JSON.stringify({lib,holding,prep,chain});
 assert.equal(verify()?.chain,chain);
 assert.equal(verify()?.changed,false);
 assert.equal(verify(chain.replace('شيخ أول','شَيْخ أَوَّل'))?.changed,false);
 const oldBridge='عن شيخ الإسلام زين الدين زكريا بن محمد الأَنصَارِيِّ، عن مشايخ؛ منهم أبو العباس أحمد بن أبي بكر القَلقِيلِيُّ، وأبو الحسن طاھر بن محمد النُّوَيرِيُّ، وأبو النَّعِيم رضوان بن محمد العُقبِيُّ، وأبو العباس أحمد بن أسد الأُميُوطِيُّ، وهم على إِمَامِ المُقرِئِينَ';
 const alternate=issuerWording(oldBridge,'01');
 const withBridge={...lib,continuationSections:[{...sections[0],body:oldBridge},...sections.slice(1)]};
 const reviewed={...witness,witness:reviewedSourceFingerprint(witness,withBridge).fingerprint};
 const checkBridge=(s:string)=>verifyReviewedLegacyPrepared(s,holding,prep,rawi,withBridge,[reviewed]);
 const updated=chain.replace(sections[0].body,alternate);
 assert.notEqual(alternate,oldBridge);
 assert.equal(checkBridge(updated)?.chain,updated);
 const approvedLib={...withBridge,continuationSections:[{...sections[0],body:alternate},...sections.slice(1)]};
 assert.equal(verifyReviewedLegacyPrepared(updated,holding,prep,rawi,approvedLib,[reviewed])?.chain,updated);
 assert.throws(()=>reviewedSourceFingerprint(reviewed,{...approvedLib,continuationSections:[]}));
 assert.throws(()=>verifyReviewedLegacyPrepared(updated,holding,prep,rawi,{...approvedLib,continuationSections:[{...sections[0],body:alternate+' زيادة'},...sections.slice(1)]},[reviewed]));
 assert.throws(()=>checkBridge(updated.replace('وهم قرأوا','وهو قرأ')));
 assert.throws(()=>checkBridge(updated+' '+chain.replace(sections[0].body,oldBridge)));
 assert.throws(()=>verify(chain.replace('(ح)','')));
 assert.throws(()=>verify(chain.replace('وهما','وهو')));
 assert.throws(()=>verify(chain+'\n'+chain));
 assert.throws(()=>verify(chain,{...holding,ownerId:'other'}));
 assert.throws(()=>verify(chain,holding,{...prep,sourceSignature:JSON.stringify({holdingId:'holding',rawi,sectionIds:['bridge']})}));
 assert.throws(()=>verify(chain,holding,prep,{...lib,chains:[parentRoute,{...child,revision:10}]}));
 assert.throws(()=>verify(chain,holding,prep,{...lib,chains:[parentRoute,{...child,branches:[child.branches[1],child.branches[0]]}]}));
 assert.throws(()=>verify(chain,holding,prep,{...lib,continuationSections:[...sections,{...sections[0],id:'duplicate'}]}));
 assert.throws(()=>verify(chain,holding,prep,{...lib,continuationSections:sections.map(s=>s.id==='rawi-section'?{...s,body:s.body+' تغيير'}:s)}));
 assert.equal(verifyReviewedLegacyPrepared(chain,holding,{...prep,routeRefresh:{}},rawi,lib,[witness]),undefined);
 assert.equal(JSON.stringify({lib,holding,prep,chain}),snapshot);
}
console.log('PASS reviewed legacy source fingerprint, complete branch text, legacy IDs, unchanged customized text, and stale evidence rejection');

{
 const old={...route,reading_scope:'sughra' as const,book_chain_id:'parent',continuation:'عن النص القديم المحفوظ، بلا إعادة تركيب',continuation_ids:route.continuation_ids!,continuation_override:false,upper_route_name:'',branch_route_name:''} satisfies BuilderSaveRecord;
 const ll={...lib,chains:[parent,old]};
 const before=JSON.stringify(ll);
 const checked=prepareRouteContinuation(ll,old);
 assert.notEqual(checked.continuation,old.continuation);
 assert.deepEqual(prepareBuilderRouteSave(ll,old),old);
 assert.deepEqual(prepareBuilderRouteSave(ll,{...old,unchanged:true}),{...old,unchanged:true});
 assert.throws(()=>prepareBuilderRouteSave(ll,{...old,revision:old.revision-1}),/changed; reload/);
 assert.throws(()=>prepareBuilderRouteSave(ll,{...old,unchanged:true,title:'changed'}),/changed; reload/);
 assert.throws(()=>prepareBuilderRouteSave({...ll,continuationSections:[]},old),/التتمة|مرجع/);
 const changed=prepareBuilderRouteSave(ll,{...old,title:'عنوان معدّل'});
 assert.equal(changed.continuation,checked.continuation);assert.equal(changed.title,'عنوان معدّل');
 assert.equal(JSON.stringify(ll),before);
 const unlinked={...old,confirmed:false,continuation:'',continuation_ids:null};
 assert.deepEqual(prepareBuilderRouteSave({...ll,chains:[parent,unlinked]},unlinked),unlinked);
}
console.log('PASS exact route save including older clients, false no-op flag, stale revision, approved continuation validation and preserved prose');

{
 const title='CHAIN:abujafar:ابن جمّاز';
 const name='عن الإمام أَبِي الرَّبِيعِ سُلَيمَانَ بنِ مُسلِمٍ المَعرُوفِ بِـ ابنِ جَمَّازٍ صَاحِبِ الرِّوَايَةِ';
 const body='عن أبي علي الحسن بن أبي الفضل الشرمقاني، '+name;
 assert.equal(correctPreparedSourceWording(title,body),body);
 assert.throws(()=>correctPreparedSourceWording(title,body+'، '+name));
 assert.throws(()=>correctPreparedSourceWording(title,body.replace('مُسلِمٍ','آخر')));
}
