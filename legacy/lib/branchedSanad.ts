import {sanadPathLayout} from './sanadPathLayout';
/** Format new narrator labels only; never pass saved transmission prose here. */
export function sanadSequenceName(name:string){
 return name.trim().replace(/^(?:ع[\u064b-\u065f\u0670]*ن[\u064b-\u065f\u0670]*(?:\s+|$))+/u,'').replace(/[،,؛;.۔\s]+$/u,'').trim();
}
export function renderSanadSequence(names:string[]){
 return names.map(name=>{const clean=sanadSequenceName(name);if(!clean)throw Error('أكمل اسم الراوي');return 'عن '+clean;}).join('، ');
}
/** Render explicit splits and joins, preserving free-text fallbacks. */
export function renderBranchedSanad(paths:string[][],name:(id:string)=>string,subject:(id:string)=>string,prefix:string,continuation:string){
 const head=prefix.trim().replace(/[،.\s]+$/u,''),tail=continuation.trim();
 const label=(id:string)=>sanadSequenceName(name(id));
 const chain=(ids:string[])=>renderSanadSequence(ids.map(name));
 const join=(...parts:string[])=>parts.filter(Boolean).join('، ');
 const complete=()=>paths.map(ids=>join(head,chain(ids),tail)).join('\n\n(ح)\n\n');
 // In crossing routes the layout may deliberately refuse a nested split.
 // Group only explicit paths that differ at one interior teacher slot and
 // have identical origin and onward identities. Never walk a union of edges.
 const groupedFallback=()=>{
  const unique=paths.filter((p,i,all)=>all.findIndex(q=>JSON.stringify(q)===JSON.stringify(p))===i);
  if(unique.some(p=>new Set(p).size!==p.length)||!/^عن\s+/u.test(tail))return complete();
  const remaining=new Set(unique.map((_,i)=>i));
  const groups:{path:string[];slot:number;teachers:string[]}[]=[];
  for(let i=0;i<unique.length;i++){
   if(!remaining.has(i))continue;
   const path=unique[i];let best:number[]=[i],slot=-1;
   for(let at=1;at<path.length-1;at++){
    const matches=[...remaining].filter(j=>unique[j].length===path.length&&path.every((id,k)=>k===at||id===unique[j][k]));
    if(matches.length>best.length){best=matches;slot=at;}
   }
   best.forEach(j=>remaining.delete(j));
   groups.push({path,slot,teachers:slot<0?[]:best.map(j=>unique[j][slot])});
  }
  if(groups.every(g=>g.slot<0))return complete();
  const render=(g:typeof groups[number],start=0)=>g.path.slice(start).map((id,i)=>'عن '+(start+i===g.slot?g.teachers.map(label).join('، و'):label(id))).join('، ');
  const common=groups[0].path.findIndex((id,i)=>groups.some(g=>g.path[i]!==id));
  // A genuine shared prefix can be stated once; repeat only the divergent
  // part, retaining explicit tahweel. If the pivot cannot be proven, keep
  // complete independent statements rather than guessing a connection.
  if(common>0&&groups.every(g=>g.path.length>common&& (g.slot<0||g.slot>=common))){
   return join(head,render(groups[0]),tail)+groups.slice(1).map(g=>' (ح). وقرأ '+sanadSequenceName(subject(g.path[common-1]))+' أيضًا على '+render(g,common).replace(/^عن /u,'')+'، '+tail).join('');
  }
  return groups.map(g=>join(head,render(g),tail)).join('\n\n(ح)\n\n');
 };
 if(paths.length<2)return complete();
 const blocks=sanadPathLayout(paths);
 if(!blocks||blocks[0]?.kind!=='person'||!/^عن\s+/u.test(tail))return groupedFallback();
 if(blocks.some(b=>b.kind==='split'&&b.lanes.some(l=>!l.length||l.some(n=>n.kind!=='person'))))return groupedFallback();
 let text=head,lead=head?'، عن ':'عن ',pivot='';
 for(const block of blocks){
  if(block.kind==='person'){text+=lead+label(block.id);lead='، عن ';pivot=block.id;continue;}
  const lanes=block.lanes.map(l=>l.map(n=>(n as {kind:'person';id:string}).id));
  if(lanes.every(l=>l.length===1)){
   text+=lead+lanes.map(l=>label(l[0])).join('، و');
   lead='، عن ';
  }else{
   text+=lead+chain(lanes[0]).replace(/^عن /u,'');
   for(const lane of lanes.slice(1))text+=' (ح). وقرأ '+sanadSequenceName(subject(pivot))+' أيضًا على '+label(lane[0])+(lane.length>1?'، '+chain(lane.slice(1)):'');
   text+='.';lead=' وقرأ '+lanes.map(l=>sanadSequenceName(subject(l[l.length-1]))).join(' و')+' على ';
  }
 }
 return text+lead+tail.replace(/^عن\s+/u,'');
}
/** Saved familiar name when available; change the explicit Abu genitive for a verb subject. */
export const sanadSubjectName=(name:string)=>(name.match(/(?:المعروف|الشهير)\s+بـ?\s+(.+)$/u)?.[1]||name).replace(/^أَبِي(?=\s)/u,'أَبُو').replace(/^أبي(?=\s)/u,'أبو');
