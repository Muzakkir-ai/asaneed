import {isInheritedPersonalSanad} from '../legacy/lib/sharedShaykhSanad';
import {routeSanadConnectors} from '../legacy/lib/sanadConnectorRouting';
import {verifiedOnwardSources} from '../legacy/lib/verifiedOnwardSources';
import type {BuilderChain,BuilderLibrary} from '../legacy/lib/bookBuilder';
import {combinedSanad} from '../legacy/lib/combinedSanad';
import {preparedSanadGraph} from '../legacy/lib/preparedSanadGraph';
import assert from 'node:assert/strict';
import {attachIbrahimUbaydiRoot,isIbrahimUbaydiName,automaticSharedBridgeId,personalSanadEndsAtSavedNarrator,composeReferencedPersonalSanad,joinSharedBridgeRoutes,linkedBridgeTails,linkSharedBridge,matchesSharedBridgeSuffix,recoverSharedBridgePrefix,reviewedSharedBridge,savedSharedBridgeDiagram,sharedBridgePaths} from '../legacy/lib/sharedBridge';

const tail='عن مُحَمَّد، عن خالد (ح). وقرأ مُحَمَّد أيضًا على أحمد، عن مشايخ؛ منهم زيد، وعمرو، وهم على ابن الجزري';
const body='عن البَقَرِيّ، '+tail;
const source={id:'reviewed-source',body};
const names=['البَقَرِيّ','مُحَمَّد','خالد','أحمد','زيد','عمرو','ابن الجزري'];
const people=names.map((name,i)=>({id:String(i),name,archived:false,display_name:''}));
people[0]={...people[0],name:'شمس الدين البقري'};
const aliased=[{...people[0],aliases:[{name:'البقري',key:'البقري'}]},...people.slice(1)];
assert.equal(matchesSharedBridgeSuffix(body,tail),true);
assert.equal(matchesSharedBridgeSuffix(body,tail.replace('زيد','سعيد')),false);
assert.equal(matchesSharedBridgeSuffix(body,tail.slice(3)),false);
assert.equal(sharedBridgePaths('عن أحمد، عن ابن الجزري'),null);
assert.equal(linkSharedBridge(source,people)?.routes,null);
const linked=linkSharedBridge(source,aliased);
assert.deepEqual(linked?.routes?.map(route=>route.map(node=>node.id)),[['0','1','2','6'],['0','1','3','4','6'],['0','1','3','5','6']]);
assert.equal(linked?.routes?.[0][0].name,'البَقَرِيّ');
assert.equal(linked?.source.body,body);
assert.deepEqual(linkSharedBridge(source,[...aliased,{...people[1],id:'duplicate'}])?.unresolved,[{name:'مُحَمَّد',ids:['1','duplicate']}]);
console.log('PASS exact continuation boundaries, parallel paths, shared junctions, aliases, source spelling and duplicate review');

const personal='كما أخذته عن عبد الله، عن يوسف، عن إسماعيل (ح). وقرأ عبد الله أيضًا على يعقوب، عن إسماعيل، عن البَقَرِيّ';
const ids=['student','teacher1','join','teacher2','join','0'];
const complete=personal+'، '+tail;
const recovered=recoverSharedBridgePrefix(complete,ids,[source]);
assert.ok(recovered);
const personalGraph=preparedSanadGraph(recovered,recovered.tokens.map((token,i)=>({...token,personId:ids[i]})));
assert.deepEqual(personalGraph?.paths,[['student','teacher1','join','0'],['student','teacher2','join','0']]);
const continuations=linkedBridgeTails(linked!,tail,'0');
assert.deepEqual(continuations?.map(path=>path.map(node=>node.id)),[['1','2','6'],['1','3','4','6'],['1','3','5','6']]);
const routes=joinSharedBridgeRoutes(personalGraph!.paths,continuations!,'0');
assert.ok(routes);
assert.equal(joinSharedBridgeRoutes([['student','wrong-junction']],continuations!,'0'),null);
assert.equal(joinSharedBridgeRoutes([['student','1','0']],continuations!,'0'),null);
assert.equal(routes.length,6);
assert.ok(routes.every(route=>route.filter(id=>id==='0').length===1&&route.at(-1)==='6'));
assert.equal(linkedBridgeTails(linked!,tail,'wrong-id'),null);
assert.equal(recoverSharedBridgePrefix(complete,[],[source]),null);
assert.equal(recoverSharedBridgePrefix(complete.replace('زيد','سعيد'),ids,[source]),null);

const review={version:1,sourceBody:body,identities:names.map((name,i)=>({name,personId:String(i),evidence:'reviewed fixture'}))};
assert.deepEqual(reviewedSharedBridge(source,review,aliased)?.routes,linked?.routes);
assert.equal(reviewedSharedBridge({...source,body:body+' '},review,aliased),null);
assert.equal(reviewedSharedBridge(source,review,aliased.map(p=>p.id==='0'?{...p,archived:true}:p)),null);
assert.equal(reviewedSharedBridge(source,{...review,identities:review.identities.slice(1)},aliased),null);

const reviewed=reviewedSharedBridge(source,review,aliased)!;
const diagram=savedSharedBridgeDiagram(complete,ids,[reviewed])?.diagram;
assert.equal(diagram?.paths.length,6);
assert.ok(diagram.paths.every(path=>path[0]==='6'&&path.filter(id=>id==='0').length===1));
assert.equal(savedSharedBridgeDiagram(complete,[],[reviewed]),null);
assert.equal(savedSharedBridgeDiagram(complete.replace('زيد','سعيد'),ids,[reviewed])?.diagram??null,null);
const lateTail='عن مشايخ؛ منهم زيد، وعمرو، وهم على ابن الجزري';
const beforeParallel='عن أحمد، '+lateTail;
assert.deepEqual(linkedBridgeTails(reviewed,beforeParallel,'1'),null,'the branch-origin continuation cannot skip its other path');
assert.deepEqual(linkedBridgeTails(reviewed,lateTail,'3'),null,'an unattested text boundary cannot be joined');

const separated=savedSharedBridgeDiagram(personal,ids,[reviewed])?.diagram;
assert.deepEqual(separated?.paths,diagram?.paths);
assert.equal(separated?.personalText,personal);
assert.equal(diagram?.personalText,personal);
const another={...reviewed,source:{...reviewed.source,id:'another'}};
assert.deepEqual(savedSharedBridgeDiagram(personal,ids,[reviewed,another])?.options,['reviewed-source','another']);
assert.deepEqual(savedSharedBridgeDiagram(personal,ids,[reviewed,another])?.diagram?.paths,separated?.paths,'identical approved tails saved under another source are not ambiguous');
assert.deepEqual(savedSharedBridgeDiagram(personal,ids,[reviewed,another],undefined,undefined,'another')?.diagram?.paths,separated?.paths);

const draft=composeReferencedPersonalSanad(personal,ids,[reviewed],source.id);
assert.equal(draft,complete,'issuance appends the reviewed wording at the saved meeting ID');
assert.equal(personalGraph?.paths.length,2);
assert.throws(()=>composeReferencedPersonalSanad(complete,ids,[reviewed],source.id),/نقطة الالتقاء/,'composed prose cannot be saved as a referenced personal sanad');
assert.throws(()=>composeReferencedPersonalSanad(personal,[...ids.slice(0,-1),'wrong'],[reviewed],source.id),/نقطة الالتقاء/);
assert.throws(()=>composeReferencedPersonalSanad(personal,ids,[reviewed],'wrong-source'),/نقطة الالتقاء/);

const anchor={id:'ubaydi',name:'إبراهيم العُبيدي'};
const rooted={...reviewed,routes:reviewed.routes.map(route=>[anchor,...route])};
const rootPersonal='كما أخذته عن عبد الله، عن إبراهيم العُبيدي';
assert.equal(composeReferencedPersonalSanad(rootPersonal,['student',anchor.id],[rooted],source.id),rootPersonal+'، '+body);
assert.throws(()=>composeReferencedPersonalSanad(rootPersonal,['student','distinct-ubaydi'],[rooted],source.id),/نقطة الالتقاء/);

assert.equal(automaticSharedBridgeId(personal,ids,[reviewed]),source.id);
assert.equal(automaticSharedBridgeId(rootPersonal,['student',anchor.id],[rooted]),source.id);

// Regression for Sheikh Uwais's Hafs sanad: the reviewed continuation is
// headed by the existing canonical identity «الشيخ إبراهيم العُبَيدِي».
// The older bare-name lookup omitted that anchor and left his saved path
// under review, even though the identity IDs and text were already saved.
assert.equal(isIbrahimUbaydiName('الشيخ إبراهيم العُبَيدِي'),true);
assert.equal(isIbrahimUbaydiName('إبراهيم العبيدي'),true);
assert.equal(isIbrahimUbaydiName('الشيخ إبراهيم بن فلان'),false);
const canonicalUbaydi={id:'ubaydi',name:'الشيخ إبراهيم العُبَيدِي',display_name:'',archived:false};
const rootedCanon=attachIbrahimUbaydiRoot([reviewed],[canonicalUbaydi]);
assert.equal(rootedCanon[0].routes[0][0].id,canonicalUbaydi.id);
assert.equal(rootedCanon[0].routes[0][0].name,'الشيخ إبراهيم العُبَيدِي');
assert.equal(rootedCanon[0].source.body,body,'scholarly source text must remain unchanged');
assert.ok(rootedCanon[0].routes.every(route=>route.filter(node=>node.id===canonicalUbaydi.id).length===1));
const canonicalPersonal='كما أخذته عن عبد الله، عن الشيخ إبراهيم العُبَيدِي';
const canonicalPersonalIds=['student',canonicalUbaydi.id];
assert.equal(automaticSharedBridgeId(canonicalPersonal,canonicalPersonalIds,rootedCanon),source.id,
 'the reviewed Ubaydi bridge is automatically available for the saved Hafs reading');
assert.equal(savedSharedBridgeDiagram(canonicalPersonal,canonicalPersonalIds,rootedCanon)?.diagram?.paths.length,3);
assert.equal(composeReferencedPersonalSanad(canonicalPersonal,canonicalPersonalIds,rootedCanon,source.id),
 canonicalPersonal+'، '+body,'the approved continuation joins without rewriting the personal text');
assert.deepEqual(attachIbrahimUbaydiRoot([reviewed],[canonicalUbaydi,{...canonicalUbaydi,id:'duplicate'}]),
 [reviewed],'ambiguous narrator identities must not be auto-merged');
assert.deepEqual(attachIbrahimUbaydiRoot([reviewed],[{...canonicalUbaydi,archived:true}]),
 [reviewed],'archived narrators must not become a new meeting point');

assert.equal(automaticSharedBridgeId(personal,ids,[reviewed,another]),source.id,'equivalent approved sources share one continuation');
const distinctTail={...another,routes:another.routes.map(route=>[...route.slice(0,-1),{id:'different-teacher',name:'شيخ مختلف'},route.at(-1)!])};
assert.equal(savedSharedBridgeDiagram(personal,ids,[reviewed,distinctTail])?.diagram,null,'different saved tails still require explicit selection');
assert.equal(automaticSharedBridgeId(personal,ids,[reviewed,distinctTail]),null);
assert.equal(automaticSharedBridgeId(personal,ids,[]),null);
assert.equal(personalSanadEndsAtSavedNarrator(personal,ids),true);
assert.equal(personalSanadEndsAtSavedNarrator(complete,ids),false);

const registry=['author','bookTeacher','routeTeacher','otherTeacher','student'].map(id=>({id,name:id,display_name:'',archived:false}));
const branch=(...ids:string[])=>ids.map(person_id=>({person_id,route_source:false}));
const chain:BuilderChain={id:'parent',book_id:'book',book_chain_id:null,route_code:'',kind:'book',title:'أصل الكتاب',qari_id:'',rawi:'',continuation:'',confirmed:true,archived:false,revision:1,branches:[branch('bookTeacher')]};
const route:BuilderChain={...chain,id:'route1',kind:'route',book_chain_id:'parent',qari_id:'asim',rawi:'حفص',title:'طريق حفص',branches:[branch('routeTeacher')]};
const other:BuilderChain={...route,id:'route2',rawi:'شعبة',branches:[branch('otherTeacher')]};
const library:BuilderLibrary={people:registry,books:[{id:'book',title:'كتاب',author_id:'author',archived:false}],chains:[chain,route,other,{...route,id:'draft',confirmed:false}],suggestions:[],continuations:{}};
const sourceIndex=verifiedOnwardSources(library);
const bookOnly='كما أخذته عن student، عن bookTeacher';
assert.deepEqual(savedSharedBridgeDiagram(bookOnly,['student','bookTeacher'],sourceIndex)?.options,['parent','route1','route2']);
assert.equal(automaticSharedBridgeId(bookOnly,['student','bookTeacher'],sourceIndex),'parent','equivalent book/route tails resolve once');
const hafsContext={qariId:'asim',rawi:'حفص'};
const hafsSources=verifiedOnwardSources(library,hafsContext);
assert.equal(automaticSharedBridgeId(bookOnly,['student','bookTeacher'],hafsSources,hafsContext),'route1');
assert.deepEqual(savedSharedBridgeDiagram(bookOnly,['student','bookTeacher'],hafsSources,undefined,undefined,undefined,hafsContext)?.diagram?.paths,[['@ibn-al-jazari','bookTeacher','student']]);
const routeOnly='كما أخذته عن student، عن routeTeacher';
assert.equal(automaticSharedBridgeId(routeOnly,['student','routeTeacher'],hafsSources,hafsContext),'route1');
assert.equal(composeReferencedPersonalSanad(routeOnly,['student','routeTeacher'],hafsSources,'route1'),routeOnly+'، عن author، عن bookTeacher، عن الإمام ابن الجزري');
assert.equal(automaticSharedBridgeId(routeOnly,['student','routeTeacher'],verifiedOnwardSources(library,{qariId:'asim',rawi:'شعبة'})),null);
assert.throws(()=>composeReferencedPersonalSanad(routeOnly,['student','routeTeacher'],sourceIndex,'route2'),/نقطة الالتقاء/);
assert.ok(sourceIndex.every(item=>item.routes.every(path=>!path.some(node=>node.id==='routeTeacher')||!path.some(node=>node.id==='otherTeacher'))));

const sameShaykh=verifiedOnwardSources({...library,reviewedPersonalGraphs:[{...reviewed,source:{...reviewed.source,id:'private',kind:'personal',shaykhId:'one',qariId:'asim',rawi:'حفص'}}]},{...hafsContext,shaykhId:'one'});
assert.ok(sameShaykh.some(source=>source.source.id==='private'));
assert.ok(verifiedOnwardSources({...library,reviewedPersonalGraphs:sameShaykh.filter(source=>source.source.id==='private')},{...hafsContext,shaykhId:'two'}).some(source=>source.source.id==='private'),'an already authorized reviewed continuation remains reusable for the same reading under another shaykh');
assert.ok(!verifiedOnwardSources({...library,people:registry.map(person=>person.id==='routeTeacher'?{...person,archived:true}:person)}).some(source=>source.source.id==='route1'));
const combined=combinedSanad([['jazari','umyuti','a','join'],['jazari','ansari','b','c','join'],['jazari','umyuti','b','c','join']])!;
assert.deepEqual(combined.directStudents,['umyuti','ansari']);
assert.deepEqual(combined.lengths,[4,5]);
assert.deepEqual(combined.shortestRoutes,[0]);
assert.equal(combined.rows.flat().filter(id=>id==='join').length,1);
assert.deepEqual(combined.edges.filter(edge=>edge.from==='umyuti').map(edge=>edge.to),['a','b']);
assert.equal(combined.edges.some(edge=>edge.from==='ansari'&&edge.to==='a'),false);
assert.deepEqual(combined.edges.find(edge=>edge.from==='b'&&edge.to==='c')?.routes,[1,2]);
assert.equal(combinedSanad([['a','b'],['b','a']]),null);

const points=new Map([['root',{x:180}],['a',{x:80}],['b',{x:240}],['c',{x:320}],['d',{x:400}],['end',{x:180}]]);
const direct=routeSanadConnectors([['root'],['end']],points,[{from:'root',to:'end',x1:180,x2:180}],480,100,70,false);
assert.match(direct.connectors[0].d,/^M180 70 V\d+$/u,'direct narration must stay a single straight vertical connector');
const fan=routeSanadConnectors([['root'],['a','b','c','d'],['end']],points,[
 {from:'root',to:'a',x1:156,x2:80},{from:'root',to:'b',x1:172,x2:240},
 {from:'root',to:'c',x1:188,x2:320},{from:'root',to:'d',x1:204,x2:400},
 {from:'a',to:'end',x1:80,x2:156},{from:'b',to:'end',x1:240,x2:172},
 {from:'c',to:'end',x1:320,x2:188},{from:'d',to:'end',x1:400,x2:204},
],480,100,70,false);
const lane=(i:number)=>Number(/ V(\d+) H/u.exec(fan.connectors[i].d)?.[1]);
assert.ok(Math.abs(lane(2)-lane(3))>=14);
assert.ok(Math.abs(lane(6)-lane(7))>=14);
const skipped=routeSanadConnectors([['root'],['a'],['end']],points,[{from:'root',to:'end',x1:180,x2:180}],480,100,70,false);
assert.equal(skipped.connectors[0].bypass,180);

const inheritedPrefix = 'عن محمد، عن إبراهيم';
const sharedPersonal = inheritedPrefix + '، عن أحمد';
for (const mode of ['sughra', 'kubra']) {
 for (let qari = 0; qari < 10; qari++) {
  for (let rawi = 0; rawi < 2; rawi++) {
   const inherited = {mode, qari, rawi, sanadText: inheritedPrefix + '.'};
   assert.equal(isInheritedPersonalSanad(sharedPersonal, inherited), true);
   assert.equal(isInheritedPersonalSanad(sharedPersonal, {...inherited, tariqNumber:'1061'}), false);
   assert.equal(isInheritedPersonalSanad(sharedPersonal, {...inherited, variantName:'distinct'}), false);
   assert.equal(isInheritedPersonalSanad(sharedPersonal, {...inherited, personalPersonIds:['different']}, ['saved']), false);
  }
 }
}
assert.equal(isInheritedPersonalSanad(sharedPersonal, {sanadText:'عن محمد، عن إبرا'}), false);

// Preview uses the same strict composer, and embedded reviewed prose remains byte-exact.
assert.equal(composeReferencedPersonalSanad(complete,ids,[reviewed],source.id,true),complete);
const dirtyStructured={source:{id:'dirty-structured',body:'',kind:'book' as const},routes:[[{id:'meeting-dirty',name:'الملتقى'},{id:'teacher-dirty',name:'عن عن الشيخ مُحَمَّد،،'},{id:'end-dirty',name:'ابن الجزري.'}]],unresolved:[]};
const dirtySource=JSON.stringify(dirtyStructured);
const dirtyPrefix='كما أخذته عن الشيخ الأول، عن الملتقى';
assert.equal(composeReferencedPersonalSanad(dirtyPrefix,['first-dirty','meeting-dirty'],[dirtyStructured],'dirty-structured'),dirtyPrefix+'، عن الشيخ مُحَمَّد، عن ابن الجزري');
assert.equal(JSON.stringify(dirtyStructured),dirtySource);
assert.throws(()=>composeReferencedPersonalSanad(dirtyPrefix,['first-dirty','wrong'],[dirtyStructured],'dirty-structured'),/نقطة الالتقاء/);
