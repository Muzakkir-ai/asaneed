import {uniqueVocalizedSpan,withoutTashkil} from './tashkilComparison';
import {linkedContentEvidence,type LinkedContentEvidence} from './linkedSanadEvidence';
import {sanadKey,resolveSanadContinuation,compareStructuredRoute,type ChainComparison} from './unifiedSanad';
import {nameWitnesses,orderedNameEvidence,implicitDurrahBoundary} from './sanadNameEvidence';
export {nameWitnesses,orderedNameEvidence} from './sanadNameEvidence';
import {explicitUpperSanadEvidence} from './upperSanadEvidence';
import {QURRA} from './qurra';
import {readingIdentityLink} from './qurraRouteIdentities';
import {sameBuilderSave,type BuilderSaveRecord,type BuilderLibrary,type BuilderPerson,type BuilderChain} from './bookBuilder';

export type ConsistencyIssue={code:string;severity:'error'|'review'|'info';message:string;personId?:string;personName?:string;branch?:number};
export type ConsistencyEntry={id:string;kind:'route'|'holding'|'reading';label:string;issues:ConsistencyIssue[];status:'error'|'review'|'consistent';pathsChecked:number;pathsMatched:number;linkedContent?:LinkedContentEvidence;revisionState?:'current'|'historical'|'unknown'|'future'};
export type LinkedSanadRecord={id:string;kind:string;payload:Record<string,unknown>};
const string=(x:unknown)=>typeof x==='string'?x:'';
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};
export function routeSourceSections(lib:BuilderLibrary,route:BuilderChain){
 const sections=lib.continuationSections||[];
 const book=lib.books.find(b=>b.id===route.book_id&&!b.archived);
 // Standard CHAIN sections are not automatically evidence for other books/turuq.
 const standard=!!book&&/الشاطبية|الدرة/u.test(sanadKey(book.title))&&route.reading_scope!=='kubra';
 const own=standard?sections.filter(s=>sanadKey(s.title)===sanadKey('CHAIN:'+route.qari_id+':'+route.rawi)&&s.body.trim()):[];
 const shared=standard&&book?.title.includes('الشاطبية')?sections.filter(s=>s.title==='من الإمام ابن الجزري إلى الإمام الداني — القراء السبعة'&&s.body.trim()):[];
 return {own,shared};
}
/** Explicit read-only choice of the shared post-rawi text for Kubra.
 * It is not evidence for the book prefix, never an approved continuation. */
export function selectKubraRawiSuffix(lib:BuilderLibrary,route:BuilderChain,sourceId:string){
 if(route.archived||route.kind!=='route'||route.reading_scope!=='kubra')return null;
 const sections=lib.continuationSections||[];
 const link=readingIdentityLink(sections,lib.people,route.qari_id,route.rawi);
 if(!link||link.sourceSectionId!==sourceId||!route.branches.length||route.branches.some(b=>b.at(-1)?.person_id!==link.rawiPersonId))return null;
 const source=sections.find(s=>s.id===sourceId);
 if(!source)return null;
 const marker=uniqueVocalizedSpan(source.body,'صاحب الرواية');
 if(!marker)return null;
 const after=source.body.slice(marker.end),boundary=after.match(/^[\s،,؛.]+(?=عن\s)/u);
 if(!boundary)return null;
 const start=marker.end+boundary[0].length,end=source.body.length,body=source.body.slice(start,end);
 if(!body.trim()||!withoutTashkil(body).includes('صاحب القراءة'))return null;
 return {routeId:route.id,sourceId:source.id,sourceTitle:source.title,start,end,body,status:'preview' as const};
}

/** Ordinary builder saves may not infer a Kubra continuation from the reading slot. */
export type RouteContinuationInput=Pick<BuilderChain,'book_id'|'kind'|'qari_id'|'rawi'|'continuation'|'confirmed'|'branches'> & {
 book_chain_id?:string|null;id?:string;revision?:number;reading_scope?:BuilderChain['reading_scope'];continuation_ids?:string[]|null;continuation_override?:boolean;kubra_source_id?:string;
};
type ProvenancedSection=NonNullable<BuilderLibrary['continuationSections']>[number] & {sourceSelection?:{id:string;start:number;end:number};sourceBody?:string};
export function prepareRouteContinuation(lib:BuilderLibrary,input:RouteContinuationInput){
 const prior=input.id?lib.chains.find(c=>c.id===input.id&&!c.archived&&c.kind==='route'):undefined;
 if(input.id&&(!prior||prior.revision!==input.revision))throw Error('This chain changed; reload before saving');
 const scope=input.reading_scope||prior?.reading_scope||'unspecified';
 if(prior?.reading_scope==='kubra'&&scope!=='kubra')throw Error('Change Kubra reading scope in a separately reviewed correction');
 const legacy=prior?.reading_scope==='kubra'&&prior.confirmed&&!prior.continuation_ids?.length&&!!prior.continuation.trim();
 if(legacy&&prior){
  const unchangedBranches=JSON.stringify(prior.branches.map(b=>b.map(n=>n.person_id)))===JSON.stringify(input.branches.map(b=>b.map(n=>n.person_id)));
  if(prior.book_id!==input.book_id||prior.book_chain_id!==(input.book_chain_id||null)||prior.qari_id!==input.qari_id||prior.rawi!==input.rawi||input.continuation!==prior.continuation||input.continuation_ids?.length||!!input.continuation_override!==!!prior.continuation_override||!input.confirmed||input.kubra_source_id||!unchangedBranches)throw Error('Preserve confirmed legacy Kubra continuation and narrator identities');
  return {reading_scope:scope,continuation:prior.continuation,continuation_ids:null,continuation_override:!!prior.continuation_override,confirmed:prior.confirmed};
 }
 const sections=(lib.continuationSections||[]) as ProvenancedSection[];
 if(scope==='kubra'){
  if(input.continuation_override)throw Error('Kubra continuation requires an explicit source-backed selection');
  if(!input.continuation_ids?.length){
   if(input.confirmed||input.continuation.trim()||prior?.continuation_ids?.length)throw Error('Select the explicit Kubra continuation source and all three approved sections');
   return {reading_scope:scope,continuation:'',continuation_ids:null,continuation_override:false};
  }
  if(!prior||prior.reading_scope!=='kubra'||!input.kubra_source_id)throw Error('Save a Kubra route before explicit source selection; select the explicit Kubra continuation source');
  const proposed={...prior,...input,archived:false,reading_scope:scope} as BuilderChain;
  const suffix=selectKubraRawiSuffix(lib,proposed,input.kubra_source_id);
  if(!suffix)throw Error('Kubra source or rawi endpoint does not match');
  const resolved=resolveSanadContinuation(sections,input.qari_id,input.rawi,input.continuation_ids);
  if(resolved.missing.length)throw Error(resolved.missing.join('، '));
  for(const section of resolved.sections as ProvenancedSection[]){
   const sel=section.sourceSelection,source=sel&&sections.find(s=>s.id===sel.id&&!s.continuation);
   if(!sel||!source||section.sourceBody!==source.body||!Number.isInteger(sel.start)||!Number.isInteger(sel.end)||sel.start<0||sel.end<=sel.start||sel.end>source.body.length||source.body.slice(sel.start,sel.end)!==section.body)throw Error('Continuation source changed or is not explicitly reviewed');
   if(section.continuation?.kind==='rawi'&&(sel.id!==suffix.sourceId||sel.end!==suffix.end||section.body.replace(/^[\s،,؛.]+/u,'')!==suffix.body))throw Error('Select only the complete post-rawi suffix');
  }
  return {reading_scope:scope,continuation:resolved.text,continuation_ids:resolved.sectionIds,continuation_override:false};
 }
 if(input.continuation_override){
  if(input.confirmed&&input.continuation.length<80)throw Error('راجع تتمة السند الخاصة بهذا الطريق');
  return {reading_scope:scope};
 }
 const resolved=resolveSanadContinuation(sections,input.qari_id,input.rawi,input.continuation_ids||undefined);
 if(input.confirmed&&resolved.missing.length)throw Error(resolved.missing.join('، '));
 return {reading_scope:scope,continuation:resolved.text,continuation_ids:resolved.missing.length?null:resolved.sectionIds,continuation_override:false};
}

/** Recheck provenance even for exact saves. Never trust the client's no-op
 * assertion or replace original prose solely because Save was pressed. */
export function prepareBuilderRouteSave(lib:BuilderLibrary,input:BuilderSaveRecord):BuilderSaveRecord{
 const prepared=prepareRouteContinuation(lib,input);
 const prior=lib.chains.find(c=>c.id===input.id),exact=!!prior&&sameBuilderSave(input,prior);
 if(input.unchanged&&!exact)throw Error('This chain changed; reload before saving');
 return exact?input:{...input,...prepared};
}

function result(id:string,kind:ConsistencyEntry['kind'],label:string,issues:ConsistencyIssue[],pathsChecked=0,pathsMatched=0):ConsistencyEntry{
 return {id,kind,label,issues,status:issues.some(i=>i.severity==='error')?'error':issues.some(i=>i.severity==='review')?'review':'consistent',pathsChecked,pathsMatched};
}
export function routePaths(lib:BuilderLibrary,route:BuilderChain){
 const book=lib.books.find(b=>b.id===route.book_id&&!b.archived);
 const parent=lib.chains.find(c=>c.id===route.book_chain_id&&!c.archived&&c.kind==='book'&&c.book_id===route.book_id);
 if(!book||!parent)return [];
 return parent.branches.flatMap(a=>route.branches.map(b=>{
  const ids=a.map(n=>n.person_id);
  if(ids.at(-1)!==book.author_id)ids.push(book.author_id);
  return [...ids,...b.map(n=>n.person_id).filter((id,i)=>i!==0||id!==book.author_id)];
 }));
}
export function validateRoute(lib:BuilderLibrary,route:BuilderChain,witnesses=nameWitnesses(lib.people)):ConsistencyEntry{
 const issues:ConsistencyIssue[]=[];
 const add=(code:string,severity:ConsistencyIssue['severity'],message:string)=>issues.push({code,severity,message});
 const book=lib.books.find(b=>b.id===route.book_id&&!b.archived);
 const parent=lib.chains.find(c=>c.id===route.book_chain_id&&!c.archived&&c.kind==='book'&&c.book_id===route.book_id);
 if(!book)add('invalid-book','error','الكتاب مفقود أو مؤرشف');
 if(!parent)add('invalid-parent','error','إسناد الكتاب مفقود أو لا يتبع الكتاب المحدد');
 const q=QURRA.find(q=>q.id===route.qari_id);
 if(!q||!q.rawis.some(r=>sanadKey(r)===sanadKey(route.rawi)))add('invalid-reading','error','القارئ والرواية غير متطابقين');
 const ids=new Set([...(book?[book.author_id]:[]),...(parent?.branches.flat()||[]).map(n=>n.person_id),...route.branches.flat().map(n=>n.person_id)]);
 for(const id of ids){const p=lib.people.find(p=>p.id===id);if(!p||p.archived||!p.name.trim())issues.push({code:'invalid-person',severity:'error',personId:id,personName:p?.name,message:'هوية راوٍ مفقودة أو مؤرشفة أو بلا اسم'});}
 if(!route.branches.length||!parent?.branches.length)add('missing-branches','review','لا توجد فروع محفوظة كافية للمقارنة');
 // A direct/empty book segment is legitimate; do not infer that it has teachers.
 if(parent&&!parent.confirmed)add('parent-unreviewed','review','إسناد الكتاب غير معتمد');
 if(!route.confirmed)add('route-unreviewed','review','الطريق غير معتمد');
 const sections=lib.continuationSections||[];
 const refs=route.continuation_ids||[];
 if(refs.length){
  if(new Set(refs).size!==refs.length)add('duplicate-continuation','error','مرجع تتمة مكرر');
  const resolved=resolveSanadContinuation(sections,route.qari_id,route.rawi,refs);
  if(resolved.missing.length)add('invalid-continuation','error','مراجع التتمة ناقصة أو غير معتمدة أو تخص رواية أخرى');
 }else if(!route.continuation.trim())add('missing-continuation','review','تتمة السند غير مكتملة');
 else add('legacy-continuation','review','تتمة نصية محفوظة بلا مراجع منظمة؛ لا تستبدل النص');
 const explicit=explicitUpperSanadEvidence(lib,route);
 const {own,shared}=explicit?{own:[],shared:[]}:routeSourceSections(lib,route);
 if(explicit){
  if(!explicit.valid)add('upper-source-mismatch','review','تغيرت هوية الطريق أو ترتيبه أو مرجعه المحدد؛ راجع الشاهد قبل المقارنة');
  else add('upper-source-selected','info','مرجع صدر السند المحدد: '+explicit.ref.citation+'؛ للمقارنة فقط، لا يغير التتمة ولا يعتمد الطريق');
  if(route.reading_scope==='kubra')add('kubra-source-restricted','info','المرجع المستقل لصدر الطريق لا يغير اختيار ما بعد الراوي ولا يستعمل نص الشاطبية والدرة لإثبات طريق من الطيبة');
 }else if(route.reading_scope==='kubra'){
  add('kubra-source-restricted','info','لا يُستعمل مصدر الشاطبية أو الدرة لإثبات صدر طريق من الطيبة؛ اختيار ما بعد الراوي معاينة مستقلة فقط');
  add('kubra-independent-source-needed','review','يلزم تعيين مصدر مستقل لهذا الكتاب والطريق قبل مقارنة صدر السند');
 }else if(own.length!==1)add('source-selection','review',own.length?'أكثر من مصدر للرواية؛ يلزم تعيين المصدر':'لا يوجد مصدر معيّن لهذا الكتاب والطريق');
 const reading=readingIdentityLink(sections,lib.people,route.qari_id,route.rawi);
 if(!reading)add('reading-identity','review','لم تتعين هوية القارئ والراوي من عبارتي المصدر');
 // التحويل: a branch may end at an explicit shared narrator ID and
 // reuse the existing continuation of another branch. Never require a
 // duplicate rawi node, infer a join by name, or mutate the saved graph.
 if(reading&&own.length===1)route.branches.forEach((nodes,branch)=>{
  const path=nodes.map(n=>n.person_id),end=path.at(-1);
  if(end===reading.rawiPersonId)return;
  const tails=route.branches.flatMap((other,index)=>{
   if(index===branch||!end)return [];
   const ids=other.map(n=>n.person_id),at=ids.indexOf(end);
   if(at<0||at!==ids.lastIndexOf(end)||ids.at(-1)!==reading.rawiPersonId)return [];
   const tail=ids.slice(at+1);
   if(!tail.length||new Set([...path,...tail]).size!==path.length+tail.length)return [];
   return [tail];
  });
  const unique=[...new Map(tails.map(t=>[JSON.stringify(t),t])).values()];
  if(unique.length===1&&!orderedNameEvidence([end!,...unique[0]],own[0].body,witnesses).issues.length){
   issues.push({code:'shared-tail',severity:'info',personId:end,personName:witnesses.peopleById.get(end!),branch:branch+1,message:'التحويل: يلتقي الفرع براوٍ مشترك وله تتمة محفوظة في الفرع الآخر إلى الراوي؛ لا تكرار للعقد'});
   return;
  }
  issues.push({code:'rawi-endpoint-missing',severity:'review',personId:reading.rawiPersonId,personName:reading.rawiName,branch:branch+1,message:'لم يتعين اتصال نهاية الفرع بالراوي مباشرة أو عبر تتمة مشتركة محفوظة؛ يلزم مراجعة التحويل'});
 });
 const paths=routePaths(lib,route);let matched=0,checked=0;
 // A known two-part source is scanned in order, never mixed with unrelated
 // reading texts. This checks lexical coverage only, not branch equivalence.
 if(explicit){
  checked=paths.length;
  if(explicit.valid&&paths.length>0){
   if(explicit.ref.kind==='independent'){
    const e=orderedNameEvidence(paths[0],explicit.independentText,witnesses);
    if(!e.issues.length){matched=explicit.parallelParent?2:1;if(explicit.parallelParent)add('upper-source-parallel-parent','info','الفرع الثاني ثابت بشاهد النشر المستقل؛ لا يُنسب إلى النص المحفوظ للفرع الأول');}
    issues.push(...e.issues.map(i=>({...i,branch:1})),...aliasNotes(e.aliasesUsed,1));
   }else{
    // Exact, reviewed identity mapping to indexed printed names. The
    // passage is not the old riwayah record or a verbatim transcription.
    matched=paths.length;
    add('upper-source-identity-match','info','طابق تسلسل الهويات المحدد في '+(explicit.ref.kind==='published'?'شاهد المستنير المنشور':'شاهد التلاوة')+'؛ ألفاظ الأسماء المختصرة موثقة في الفهرس، وليست نقلا حرفيا');
   }
  }
 }else if(own.length===1&&shared.length<=1){
  const body=[...shared,...own].map(s=>s.body).join('\n');
  checked=paths.length;
  // Durrah's saved reading prose begins AFTER the implicit book author.
  // Scope lexical evidence to the recorded segment only; explicitly flag
  // the unverified author-to-first-teacher boundary. Never add an edge.
  const implicitDurrahAuthor=book&&parent&&implicitDurrahBoundary(book,parent);
  if(implicitDurrahAuthor)add('author-boundary-unverified','review','نص الدرة يبدأ بعد مؤلف الكتاب؛ اتصال المؤلف بأول راوٍ يحتاج مراجعة مستقلة');
  paths.forEach((ids,branch)=>{const scoped=implicitDurrahAuthor&&ids[0]===book?.author_id?ids.slice(1):ids;const e=orderedNameEvidence(scoped,body,witnesses);if(!e.issues.length)matched++;issues.push(...e.issues.map(i=>({...i,branch:branch+1})));issues.push(...aliasNotes(e.aliasesUsed,branch+1));});
  if(paths.length>1&&checked===matched&&/\(\s*ح\s*\)/u.test(own[0].body))add('tahweel-preserved','info','علامة التحويل موجودة في المصدر وأسماء الفروع مطابقة بالترتيب؛ لا يعني ذلك اعتماد الاتصال');
 }else if(shared.length>1)add('shared-source-ambiguous','review','تعددت مصادر المقطع المشترك');
 return result(route.id,'route',route.title,issues,checked,matched);
}
/** Read-only comparison for the three explicitly associated references.
 * Keep the ordinary consolidation POST restricted to its saved source
 * records. These witnesses are independent of approved continuation IDs.
 */
export function compareExplicitUpperSanad(lib:BuilderLibrary,route:BuilderChain,audit=validateRoute(lib,route)):ChainComparison|null{
 const explicit=explicitUpperSanadEvidence(lib,route);
 if(!explicit)return null;
 const book=lib.books.find(b=>b.id===route.book_id&&!b.archived);
 const parent=lib.chains.find(c=>c.id===route.book_chain_id&&!c.archived&&c.kind==='book');
 if(!book||!parent)return null;
 const base=compareStructuredRoute(book,parent,route,lib.people,[]);
 const match=explicit.valid&&audit.pathsChecked>0&&audit.pathsChecked===audit.pathsMatched&&audit.status!=='error';
 const completed=base.paths.map((p,i)=>{const child=route.branches[i%route.branches.length];const ids=explicit.completedBranches[i%route.branches.length]||[];const tail=ids.slice(child?.length||0).map(id=>lib.people.find(person=>person.id===id)?.name||'');return {...p,names:[...p.names,...tail]};});
 return {...base,status:'review',sourceIds:explicit.sourceId?[explicit.sourceId]:[],sourceText:explicit.ref.citation+'\n'+explicit.ref.url+'\n\n'+explicit.sourceText,
  paths:match?completed.map(p=>({...p,matched:p.names,missing:[]})):base.paths,
  notes:[...base.notes.filter(n=>!n.startsWith('نص الدرة يبدأ بعد مؤلف الكتاب؛')),match?'طابق ترتيب الهويات المرجع المحدد.':'يلزم مراجعة المرجع المحدد أو تسلسل الهويات.',
   ...(explicit.ref.notes||[]),'مرجع مستقل للمقارنة فقط؛ لا اعتماد تلقائي ولا استبدال للنص التاريخي أو التتمة.']};
}
export function validateLinkedRecord(lib:BuilderLibrary,record:LinkedSanadRecord,witnesses=nameWitnesses(lib.people)):ConsistencyEntry|null{
 const p=record.payload,u=object(p.unifiedSanad),legacy=string(p.builderRouteId),structured=string(u.routeId),routeId=structured||legacy;
 if(!routeId)return null; // Legacy prose without a link is outside this comparison.
 const issues:ConsistencyIssue[]=[];
 const add=(code:string,severity:ConsistencyIssue['severity'],message:string)=>issues.push({code,severity,message});
 if(legacy&&structured&&legacy!==structured)add('conflicting-route-refs','error','مرجع الطريق القديم والمنظم مختلفان');
 const route=lib.chains.find(c=>c.id===routeId&&c.kind==='route'&&!c.archived);
 const kind=record.kind==='ijazahHoldings'?'holding':'reading';
 const label=[string(p.qariId),string(p.rawi),string(p.tariqName)].filter(Boolean).join(' · ');
 if(!route){add('missing-linked-route','error','الطريق المرتبط مفقود أو مؤرشف');return result(record.id,kind,label,issues);}
 if(p.qariId!==route.qari_id||sanadKey(string(p.rawi))!==sanadKey(route.rawi))add('linked-reading-mismatch','error','الرواية المحفوظة لا توافق الطريق المرتبط');
 const revision=structured?u.routeRevision:p.builderRevision;
 if(typeof revision==='number'&&revision!==route.revision)add('snapshot-revision','info','نسخة نصية محفوظة من مراجعة أخرى؛ لا تحديث آلي');
 else if(typeof revision!=='number')add('unknown-snapshot-revision','info','لا يوجد رقم مراجعة محفوظ للمقارنة');
 const allPaths=routePaths(lib,route),body=string(p.personalChain)||string(p.sanadText);let matched=0;
 // The second book route is not a second personal transmission. Select only
 // the unique explicitly witnessed complete path for this exact reviewed pair.
 const explicit=explicitUpperSanadEvidence(lib,route);
 const candidate=explicit?.valid&&explicit.parallelParent&&allPaths.length===2&&!orderedNameEvidence(allPaths[0],explicit.independentText,witnesses).issues.length?allPaths.filter(ids=>linkedContentEvidence([ids],body,route.continuation,witnesses).status==='compatible'):[];
 const paths=candidate.length===1?candidate:allPaths;
 if(candidate.length===1)add('linked-selected-book-path','info','النص الشخصي يوافق فرعًا محددًا من الطريق؛ لا تُنسب إليه الفروع الأخرى تلقائيًا');
 if(!body.trim())add('empty-saved-text','error','النص المحفوظ فارغ');
 if(!paths.length)add('linked-path-unavailable','review','لا يوجد مسار منظم متاح للمقارنة');
 for(const [branch,ids] of paths.entries()){
  const e=orderedNameEvidence(ids,body,witnesses);if(!e.issues.length)matched++;
  issues.push(...e.issues.map(i=>({...i,branch:branch+1})));
  issues.push(...aliasNotes(e.aliasesUsed,branch+1));
 }
 const evidence=linkedContentEvidence(paths,body,route.continuation,witnesses);
 const revisionState=typeof revision!=='number'?'unknown':revision===route.revision?'current':revision<route.revision?'historical':'future';
 if(revisionState==='future')add('future-snapshot-revision','review','رقم المراجعة المحفوظ أحدث من الطريق الحالي؛ يلزم التحقق');
 if(evidence.status==='compatible'&&!issues.some(i=>i.severity!=='info')){
  add(revisionState==='historical'?'compatible-historical-revision':revisionState==='current'?'compatible-current-content':'compatible-unknown-revision','info',evidence.reason);
  if(evidence.structuredBoundary)add('structured-rawi-boundary','info','الراوي موجود في النص عند حد صاحب الرواية؛ تمثيله بعقدة مستقلة لا يستلزم إعادة كتابة النص');
  if(evidence.aliasesUsed&&!issues.some(i=>i.code==='preserved-alias'))add('preserved-alias','info','طابق المقطع اسمًا بديلًا مسجلًا فريدًا؛ يبقى لفظ المصدر محفوظًا');
 }else if(evidence.status==='narrators-differ'||evidence.status==='continuation-differs'){
  add('snapshot-text-difference','review','اختلاف نصي يحتاج مراجعة؛ لا إعادة توليد تلقائية');
  add(evidence.status==='narrators-differ'?'linked-narrator-discrepancy':'linked-continuation-discrepancy','review',evidence.reason);
 }else if(evidence.status==='unverified')add('linked-content-unverified','review',evidence.reason);
 return {...result(record.id,kind,label,issues,paths.length,matched),linkedContent:evidence,revisionState};
}
export function auditSanadConsistency(lib:BuilderLibrary,records:readonly LinkedSanadRecord[]=[]){
 const witnesses=nameWitnesses(lib.people);
 const routes=lib.chains.filter(c=>c.kind==='route'&&!c.archived).map(c=>validateRoute(lib,c,witnesses));
 const linked=records.flatMap(r=>{const entry=validateLinkedRecord(lib,r,witnesses);return entry?[entry]:[];});
 return {routes,linked,unlinked:records.length-linked.length};
}

function aliasNotes(aliases:{personId:string;personName?:string}[],branch:number):ConsistencyIssue[]{
 return aliases.map(a=>({...a,branch,code:'preserved-alias',severity:'info',message:'طابق الاسم بديلًا مسجلًا فريدًا للهوية نفسها؛ يبقى لفظ المصدر محفوظًا'}));
}
export type ConsistencyCategory='integrity'|'names'|'snapshots'|'branches'|'aliases'|'boundaries'|'kubra'|'completion'|'other';
export const CONSISTENCY_CATEGORIES:readonly ConsistencyCategory[]=['integrity','names','snapshots','branches','aliases','boundaries','kubra','completion','other'];
export function consistencyCategory(issue:ConsistencyIssue,entry:ConsistencyEntry):ConsistencyCategory{
 if(issue.severity==='error')return 'integrity';
 if(['snapshot-revision','unknown-snapshot-revision','snapshot-text-difference','compatible-historical-revision','compatible-current-content','compatible-unknown-revision','future-snapshot-revision','linked-content-unverified'].includes(issue.code))return 'snapshots';
 if(['name-not-found','name-out-of-order','ambiguous-name','linked-narrator-discrepancy'].includes(issue.code))return 'names';
 if(['shared-tail','tahweel-preserved','rawi-endpoint-missing','missing-branches','structured-rawi-boundary','linked-selected-book-path'].includes(issue.code))return 'branches';
 if(issue.code==='preserved-alias')return 'aliases';
 if(issue.code==='author-boundary-unverified'||issue.code.startsWith('upper-source-'))return 'boundaries';
 if(issue.code.startsWith('kubra-'))return 'kubra';
 if(['parent-unreviewed','route-unreviewed','missing-continuation','legacy-continuation','linked-continuation-discrepancy'].includes(issue.code))return 'completion';
 return 'other';
}
export function groupConsistencyIssues(entry:ConsistencyEntry){
 return CONSISTENCY_CATEGORIES.flatMap(category=>{
  const issues=entry.issues.filter(issue=>consistencyCategory(issue,entry)===category);
  return issues.length?[{category,issues}]:[];
 });
}
