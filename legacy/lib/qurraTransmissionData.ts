import {QURRA,displayRawi,plainReadingName} from './qurra';
import {routeIdentityLinks,type ReadingIdentityLink} from './qurraRouteIdentities';
import {builderNameKey,type BuilderLibrary,type BuilderChain} from './bookBuilder';

/** Historical segments are assembled ONLY from saved explicit narrator IDs
 * and the book -> parent-chain -> route-chain references. None of the
 * displayed segments proves an onward link past its final saved narrator.
 */
export type QurraStage='jazari-dani'|'dani-seven'|'jazari-three'|'other-seven'|'all-ten';
export type QurraWitness={
 id:string;stage:QurraStage;qariId:string;rawi:string;
 bookId:string;routeId:string;title:string;book:string;
 ids:string[];parentConfirmed:boolean;routeConfirmed:boolean;completeToRawi:false;
};
export type QurraTransmissionData={
 witnesses:QurraWitness[];
 names:Record<string,string>;
 jazariId:string|null;
 daniId:string|null;
 skipped:number;
 identityLinks:Record<string,ReadingIdentityLink>;
};

/** Stage one is a shared historical segment, not a selection of readings.
 * Several saved riwāyāt may cite the same EXACT chain of narrator IDs:
 * show that graph only once, while retaining the underlying source records.
 * Never infer new connections or merge merely similar sequences.
 */
export function sharedJazariDaniPaths(witnesses:readonly QurraWitness[]):QurraWitness[]{
 const seen=new Set<string>();
 return witnesses.filter(w=>{
  if(w.stage!=='jazari-dani')return false;
  const identity=JSON.stringify(w.ids);
  if(seen.has(identity))return false;
  seen.add(identity);
  return true;
 });
}

/** Labels are display metadata only. A repeated witness is one selectable saved record,
 * while distinct records never merge just because their titles or paths agree. */
export function qurraRouteOptions(witnesses:readonly QurraWitness[],library:BuilderLibrary){
 const routes=[...new Map(witnesses.map(w=>[w.routeId,w])).values()];
 const chains=new Map(library.chains.map(chain=>[chain.id,chain]));
 const people=new Map(library.people.filter(p=>!p.archived).map(person=>[person.id,person]));
 const normalizedRawi=(qariId:string,rawi:string)=>displayRawi(qariId,plainReadingName(rawi));
 const options=routes.map(witness=>{
  const rawi=normalizedRawi(witness.qariId,witness.rawi);
  const [lead,...rest]=witness.title.split(/\s+[—–-]\s+/u);
  const title=builderNameKey(normalizedRawi(witness.qariId,lead))===builderNameKey(rawi)
   ?rest.join(' — '):witness.title;
  return {witness,label:[rawi,witness.book,title].filter(Boolean).join(' · ')};
 });
 const counts=(items:typeof options)=>{
  const counts=new Map<string,number>();
  for(const {label} of items){const key=builderNameKey(label);counts.set(key,(counts.get(key)||0)+1);}
  return counts;
 };
 const baseCounts=counts(options);
 const detailed=options.map(({witness,label})=>{
  if(baseCounts.get(builderNameKey(label))===1)return {witness,label};
  const chain=chains.get(witness.routeId);
  const sources=[...new Set((chain?.branches||[]).flatMap(branch=>branch
   .filter(node=>node.route_source)
   .map(node=>people.get(node.person_id))
   .filter(person=>person!==undefined)
   .map(person=>person.display_name.trim()||person.name)))];
  const scope=chain?.reading_scope==='sughra'?'من طريق الشاطبية والدرة':chain?.reading_scope==='kubra'?'من الطيبة':'';
  const detail=[scope,sources.join('، '),chain?.route_code?'رقم الطريق '+chain.route_code:''].filter(Boolean);
  return {witness,label:[label,...detail].join(' · ')};
 });
 const detailedCounts=counts(detailed);
 // Missing or repeated route numbers and identical marked sources are
 // legitimate saved records. Use their stable record IDs as the final tie-break.
 return detailed.map(({witness,label})=>({witness,label:detailedCounts.get(builderNameKey(label))===1?label:label+' · معرّف السجل '+witness.routeId}));
}
export function qurraCanonicalReadingCount(witnesses:readonly QurraWitness[]){
 return QURRA.reduce((total,qari)=>total+qari.rawis.filter(rawi=>witnesses.some(w=>
  w.qariId===qari.id&&builderNameKey(displayRawi(w.qariId,plainReadingName(w.rawi)))===builderNameKey(displayRawi(qari.id,plainReadingName(rawi))),
 )).length,0);
}

const noRepeats=(ids:readonly string[])=>new Set(ids).size===ids.length;
const isDani=(name:string)=>/(?:^|\s)الداني$/u.test(builderNameKey(name));
const isJazari=(name:string)=>/الجزري$/u.test(builderNameKey(name))&&builderNameKey(name).includes('محمد');

export function buildQurraTransmissionData(lib:BuilderLibrary):QurraTransmissionData{
 const active=lib.people.filter(p=>!p.archived),names=Object.fromEntries(active.map(p=>[p.id,p.name]));
 const daniCandidates=active.filter(p=>isDani(p.name));
 const daniId=daniCandidates.length===1?daniCandidates[0].id:null;
 // A book authored by Ibn al-Jazari identifies the same saved narrator
 // used in the other book chains, without inventing a person or a new ID.
 const threeAuthors=[...new Set(lib.chains.filter(c=>!c.archived&&c.kind==='route'&&QURRA.some(q=>q.id===c.qari_id&&q.family==='three'))
  .map(c=>lib.books.find(b=>b.id===c.book_id&&!b.archived)?.author_id).filter((id):id is string=>!!id))];
 const jazariCandidates=threeAuthors.filter(id=>names[id]&&isJazari(names[id]));
 const jazariId=jazariCandidates.length===1?jazariCandidates[0]:null;
 const witnesses:QurraWitness[]=[];
 let skipped=0;
 const parentPaths=(chain:BuilderChain,author:string):string[][]=>{
  const branches=chain.branches.length?chain.branches:[[]];
  return branches.map(branch=>{
   const path=[...(jazariId?[jazariId]:[]),...branch.map(n=>n.person_id),author]
    .filter((id,i,ids)=>i===0||id!==ids[i-1]);
   return path;
  }).filter(ids=>!!jazariId&&ids[0]===jazariId&&ids.every(id=>!!names[id])&&noRepeats(ids));
 };
 // Display saved drafts too, explicitly flagged for review. Editing an
 // approved path invalidates its approval; hiding drafts would make the
 // path disappear immediately after a user saves a new narrator.
 for(const route of lib.chains.filter(c=>c.kind==='route'&&!c.archived)){
  const q=QURRA.find(q=>q.id===route.qari_id);
  if(!q)continue;
  const book=lib.books.find(b=>b.id===route.book_id&&!b.archived);
  const parent=lib.chains.find(c=>c.id===route.book_chain_id&&c.kind==='book'&&!c.archived&&c.book_id===route.book_id);
  if(!book||!parent||!names[book.author_id]){skipped++;continue;}
  const prefixes=parentPaths(parent,book.author_id);
  const branches=route.branches.filter(b=>b.length).map(branch=>[book.author_id,...branch.map(n=>n.person_id)])
   .filter(ids=>ids.every(id=>!!names[id])&&noRepeats(ids));
  if(!branches.length){skipped++;continue;}
  const push=(stage:QurraStage,ids:string[],index:number)=>{
   if(ids.length<2||!noRepeats(ids))return;
   witnesses.push({
    id:route.id+':'+stage+':'+index,stage,qariId:route.qari_id,rawi:route.rawi,
    bookId:book.id,routeId:route.id,title:route.title,book:book.title,
    ids,parentConfirmed:parent.confirmed,routeConfirmed:route.confirmed,completeToRawi:false,
   });
  };
  branches.forEach((branch,branchIndex)=>{
   // Stage 2: follow only the saved route edges from al-Dani onward.
   if(q.family==='seven'){
    const cut=daniId?branch.indexOf(daniId):-1;
    if(cut>=0&&cut<branch.length-1)push('dani-seven',branch.slice(cut),branchIndex);
    else push('other-seven',branch,branchIndex);
   }
   // Stages 1 and 3 need a saved parent book segment from Ibn al-Jazari.
   prefixes.forEach((prefix,prefixIndex)=>{
    const full=[...prefix,...branch.slice(1)];
    const index=prefixIndex*branches.length+branchIndex;
    if(!noRepeats(full)){skipped++;return;}
    // Single ten-reader overview: the REAL saved book-to-route concatenation.
    // It may end before the historical rāwī/imam, so never label it complete.
    push('all-ten',full,index);
    if(q.family==='seven'&&daniId){
     const cut=full.indexOf(daniId);
     if(cut>0)push('jazari-dani',full.slice(0,cut+1),index);
    }
    if(q.family==='three')push('jazari-three',full,index);
   });
  });
 }
 return {witnesses,names,jazariId,daniId,skipped,identityLinks:routeIdentityLinks(lib.chains,lib.continuationSections||[],lib.people)};
}
