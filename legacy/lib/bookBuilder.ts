export type BuilderPerson={aliases?:{name:string;key:string}[];id:string;name:string;display_name:string;archived:boolean};
export type BuilderBook={artwork_number?:string;id:string;title:string;author_id:string;archived:boolean};
export type BuilderNode={person_id:string;route_source:boolean;source_level?:'upper'|'branch'|null};
export type BuilderChain={id:string;book_id:string;book_chain_id:string|null;route_code:string;kind:'book'|'route';title:string;qari_id:string;rawi:string;continuation:string;continuation_ids?:string[]|null;continuation_override?:boolean;confirmed:boolean;archived:boolean;revision:number;upper_route_name?:string;branch_route_name?:string;reading_scope?:'unspecified'|'sughra'|'kubra';branches:BuilderNode[][]};
export type QuranMeetingPerson={id:string;name:string;sources:string[]};
export type BuilderLibrary={reviewedPersonalGraphs?:import('./sharedBridge').ReviewedSharedBridge[];sharedBridgeGraphs?:NonNullable<ReturnType<typeof import('./sharedBridge').reviewedSharedBridge>>[];quranMeetingPeople?:QuranMeetingPerson[];canManage?:boolean;unificationReady?:boolean;people:BuilderPerson[];books:BuilderBook[];chains:BuilderChain[];suggestions:string[];continuations:Record<string,string>;continuationSections?:import('./unifiedSanad').ContinuationSection[];prefixContinuations?:import('./builderPrefix').BuilderPrefixContinuation[]};
export {sanadKey as builderNameKey} from './unifiedSanad';
import {sanadKey as builderNameKey,composeStructuredSanad} from './unifiedSanad';
export const builderPreview=composeStructuredSanad;

export const builderRouteName=(book:BuilderBook,route:BuilderChain)=>[book.title,route.upper_route_name,route.branch_route_name,route.title].filter((v,i,all)=>v&&all.indexOf(v)===i).join(' — ');

/** Compact UI labels only; full stored names remain unchanged for sanad/print. */
export function compactRouteBook(title:string){const book=title.split(/\s*[—–]\s*/u)[0].trim();const key=builderNameKey(book);return key.includes('الشاطبية')?'الشاطبية والتيسير':key.includes('الدرة')?'الدرة والتحبير':book;}
export function builderCompactRouteName(book:BuilderBook,route:BuilderChain,people:BuilderPerson[]){
 const title=compactRouteBook(book.title);if(route.reading_scope==='sughra')return title;
 const sources=[...new Set(route.branches.flatMap(b=>b.filter(n=>n.route_source).map(n=>people.find(p=>p.id===n.person_id)?.display_name.trim()||'')).filter(Boolean))];
 return title+(sources.length?' عن '+sources.join(' و'):'');
}

/** Preserve selected narrator identities when previewing unsaved route edits. */
export function builderDraftPreviewNodes(people:BuilderPerson[],draft:{name:string;personId?:string;source:boolean}[][]){
 const previewPeople=[...people];
 const branches=draft.map((branch,bi)=>branch.map((node,ni)=>{
  const saved=node.personId?people.find(p=>p.id===node.personId&&!p.archived):undefined;
  if(saved)return {person_id:saved.id,route_source:node.source};
  // Freely typed matching names are not proof of shared identity.
  const id=`draft-${bi}-${ni}`;
  previewPeople.push({id,name:node.name,display_name:'',archived:false});
  return {person_id:id,route_source:node.source};
 }));
 return {people:previewPeople,branches};
}

/** Infer a new-route default only when existing book classification is unambiguous. */
export function builderBookScope(book:BuilderBook|undefined,chains:BuilderChain[]):'unspecified'|'sughra'|'kubra'{
 if(!book)return 'unspecified';
 const scopes=[...new Set(chains.filter(c=>c.book_id===book.id&&!c.archived).map(c=>c.reading_scope).filter((s):s is 'sughra'|'kubra'=>s==='sughra'||s==='kubra'))];
 if(scopes.length===1)return scopes[0];
 if(scopes.length>1)return 'unspecified';
 const title=compactRouteBook(book.title);
 return title==='الشاطبية والتيسير'||title==='الدرة والتحبير'?'sughra':'unspecified';
}
export function builderParentSelection(parents:Pick<BuilderChain,'id'>[],current:string){return parents.some(p=>p.id===current)?current:parents.length===1?parents[0].id:'';}

/** Compare editor values, not derived previews, before materializing a save.
 * The returned record still goes through server authorization and the locked RPC. */
export type BuilderSaveDraft={id?:string;revision?:number;title:string;qari:string;rawi:string;continuation:string;continuationIds?:string[];kubraSourceId?:string;legacyLocked?:boolean;override:boolean;confirmed:boolean;upper:string;branch:string;scope:NonNullable<BuilderChain['reading_scope']>;branches:{name:string;source:boolean;sourceLevel?:BuilderNode['source_level']}[][]};
export type BuilderSaveRecord=Pick<BuilderChain,'book_id'|'kind'|'title'|'qari_id'|'rawi'|'continuation'|'confirmed'|'branches'> & {id?:string;revision?:number;book_chain_id:string|null;continuation_ids:string[]|null;continuation_override:boolean;upper_route_name:string;branch_route_name:string;reading_scope:NonNullable<BuilderChain['reading_scope']>;kubra_source_id?:string;unchanged?:boolean};
const equalIds=(a:readonly string[]|null|undefined,b:readonly string[]|null|undefined)=>JSON.stringify(a??[])===JSON.stringify(b??[]);
const nodeValues=(branches:BuilderNode[][])=>branches.map(b=>b.map(n=>[n.person_id,!!n.route_source,n.route_source?n.source_level??null:null]));
/** Full snapshot check also used at the API boundary. No client assertion
 * is sufficient to bypass validation or optimistic concurrency. */
export function sameBuilderSave(record:BuilderSaveRecord,prior:BuilderChain){
 return !prior.archived&&record.id===prior.id&&record.revision===prior.revision&&record.kind===prior.kind&&record.book_id===prior.book_id&&record.book_chain_id===prior.book_chain_id&&record.title===prior.title&&record.qari_id===prior.qari_id&&record.rawi===prior.rawi&&record.continuation===prior.continuation&&equalIds(record.continuation_ids,prior.continuation_ids)&&record.continuation_override===!!prior.continuation_override&&record.confirmed===prior.confirmed&&record.upper_route_name===(prior.upper_route_name||'')&&record.branch_route_name===(prior.branch_route_name||'')&&record.reading_scope===(prior.reading_scope||'unspecified')&&JSON.stringify(nodeValues(record.branches))===JSON.stringify(nodeValues(prior.branches));
}
export function builderSaveRecord(kind:'book'|'route',bookId:string,parentId:string,d:BuilderSaveDraft,branches:BuilderNode[][],prior:BuilderChain|undefined,resolve:()=>{text:string;sectionIds:string[];missing:unknown[]}):BuilderSaveRecord{
 if(d.id&&(!prior||prior.id!==d.id||prior.revision!==d.revision||prior.kind!==kind||prior.archived))throw Error('This chain changed; reload before saving');
 const raw:BuilderSaveRecord={id:d.id,revision:d.revision,book_id:bookId,book_chain_id:kind==='route'?parentId:null,kind,title:d.title,qari_id:kind==='route'?d.qari:prior?.qari_id||'',rawi:kind==='route'?d.rawi:prior?.rawi||'',continuation:kind==='book'?prior?.continuation||'':d.continuation,continuation_ids:kind==='book'?prior?.continuation_ids||null:d.continuationIds||null,continuation_override:kind==='book'?!!prior?.continuation_override:d.override,confirmed:d.confirmed,upper_route_name:d.upper,branch_route_name:d.branch,reading_scope:d.scope,branches,kubra_source_id:kind==='route'&&d.scope==='kubra'?d.kubraSourceId:undefined};
 if(prior&&sameBuilderSave(raw,prior))return {...raw,unchanged:true};
 // A book chain has no reading-specific continuation picker. Never derive one
 // from hidden default Qalun fields, even when editing its title or branches.
 if(kind==='book')return raw;
 const resolved=d.override||d.legacyLocked?null:resolve();
 const names=(level:'upper'|'branch')=>[...new Set(d.branches.flat().filter(n=>n.source&&n.sourceLevel===level).map(n=>n.name))].join('، ');
 return {...raw,continuation:d.override||d.legacyLocked?d.continuation:resolved!.text,continuation_ids:d.override||d.legacyLocked||resolved!.missing.length?null:resolved!.sectionIds,upper_route_name:d.upper||names('upper'),branch_route_name:d.branch||names('branch')};
}
