/** Only the first teacher after the recipient's shaykh is selectable.
 * A named switch belonging to a more distant narrator stays literal. */
import {cleanSanadPunctuation} from './sanadPunctuation';
export type Source={
 personalChain?:string;sourceTeacherName?:string;sourceCertificateId?:string;
 sourceRegistrationNumber?:string;chainMode?:string;junction?:string;
 unifiedSanad?:{prefix:string;routeId:string}|null;
};
type Lane={teacher:string;steps:string[]};
type Group={root:string;lanes:Lane[];suffix:string};
const key=(s:string)=>s.normalize('NFKC').replace(/[ً-ٰٟـ]/gu,'').replace(/\s+/gu,' ').trim();
const person=(s:string)=>key(s).replace(/^الشيخ\s+/u,'');
const opening='كما أخذته عن ';
const join='، عن ';
const branch=' (ح) وأخذ شيخي أيضًا عن ';
const invalid=()=>new Error('تغيّرت فروع السند أو تعذّر تحديد موضع الالتقاء. أعد اختيار المشايخ.');
const simple=(s:string)=>s.length>1&&s.length<=250&&!/[،؛.()\n]/u.test(s);

export function directTeachers(h:Source):Group|null{
 if(h.chainMode==='complete'&&!h.unifiedSanad)return null;
 const source=(h.unifiedSanad?.prefix||h.personalChain||'').trim();
 const first=/^كما أخذته عن ([^،\n]+)،\s*عن\s+/u.exec(source);
 if(!first||!simple(first[1])||!h.sourceCertificateId)return null;
 const root=first[1];
 if(h.sourceTeacherName&&person(root)!==person(h.sourceTeacherName))return null;
 const rest=source.slice(first[0].length);
 const parts=rest.split(/(\s*\(ح\)\.?\s*)/u);
 const rows=[parts[0]];
 for(let i=1;i<parts.length;i+=2){
  const segment=parts[i+1];
  const named=/^(?:وقرأ|وأخذ)\s+([^،.]+?)\s+أيض[ًا]*\s+(?:عن|على)\s+/u.exec(segment);
  const direct=named&&person(named[1])===person(root)?named:
   /^(?:وقد أخذت أيض[ًا]* عن|كما أخذته عن)\s+/u.exec(segment);
  if(direct)rows.push(segment.slice(direct[0].length));
  else rows[rows.length-1]+=parts[i]+segment;
 }
 if(rows.length>32)return null;
 // Only expand a coordinated first hop with an explicit dual/plural return.
 const joint=/^([^،]+(?:،\s*و[^،]+)+)،\s*(وهما|وهم)\s+عن\s+(.+)$/su.exec(rows[0]);
 if(joint&&rows.length===1){
  const teachers=joint[1].split(/،\s*و/u);
  if(teachers.length>32||(teachers.length===2)!==(joint[2]==='وهما')||!teachers.every(simple))return null;
  rows.splice(0,1,...teachers.map(t=>t+join+joint[3]));
 }
 const suffix=source.match(/[.؛،\s]+$/u)?.[0]||'';
 const lanes:Lane[]=rows.map(row=>{
  const steps=row.trim().replace(/[.؛،\s]+$/u,'').split(/،\s*عن\s+/u);
  return {teacher:steps[0],steps};
 });
 if(lanes.some(l=>!simple(l.teacher)||l.steps.length>200)||new Set(lanes.map(l=>person(l.teacher))).size!==lanes.length)return null;
 // A short lane ends at a meeting written out again in a later lane.
 // Inherit only an unambiguous identical continuation, never a guessed name.
 for(let i=lanes.length-2;i>=0;i--){
  const path=lanes[i].steps,last=path.at(-1)!;
  const tails=new Map<string,string[]>();
  for(const later of lanes.slice(i+1)){
   later.steps.forEach((step,j)=>{
    if(j>0&&key(step.split(/\s*\(ح\)/u)[0])===key(last)){
     const tail=later.steps.slice(j+1);
     tails.set(JSON.stringify([step,...tail]),[step,...tail]);
    }
   });
  }
  if(tails.size!==1)return null;
  path.splice(-1,1,...[...tails.values()][0]);
  if(path.length>200)return null;
 }
 if(lanes.length>1&&lanes.some(l=>l.steps.length<2))return null;
 return {root,lanes,suffix};
}

// Factor equal suffixes recursively. A pair that meets earlier than the
// others shares its own continuation before joining the larger group.
function fold(paths:string[][]):string{
 if(paths.length===1)return paths[0].join(join);
 const common:string[]=[];
 while(paths.every(p=>p.length>1&&key(p.at(-1)!)===key(paths[0].at(-1)!))){
  common.unshift(paths[0].at(-1)!);
  paths=paths.map(p=>p.slice(0,-1));
 }
 if(!common.length)throw invalid();
 const groups=new Map<string,string[][]>();
 for(const p of paths){
  const k=key(p.at(-1)!);
  if(!groups.has(k))groups.set(k,[]);
  groups.get(k)!.push(p);
 }
 const arms=[...groups.values()].map(fold);
 const separator=paths.every(p=>p.length===1)?'، و':branch;
 return arms.join(separator)+(arms.length===2?'، وهما عن ':'، وهم عن ')+common.join(join);
}

export function renderTeachers(group:Group,selection:string[]){
 const wanted=new Set(selection);
 const chosen=group.lanes.filter(l=>wanted.has(l.teacher));
 if(!selection.length||wanted.size!==selection.length||chosen.length!==selection.length)throw invalid();
 return opening+group.root+join+fold(chosen.map(l=>l.steps))+group.suffix;
}

export function selectTeachers<T extends Source>(h:T,selection:string[]):T{
 const group=directTeachers(h);
 if(!group||group.lanes.length<2)throw invalid();
 const text=renderTeachers(group,selection);
 return {...h,personalChain:text,personalPersonIds:[],...(h.unifiedSanad?{unifiedSanad:{...h.unifiedSanad,prefix:text,prefixPersonIds:[]}}:{})};
}

// Combine distinct certificates only when the issuing code, named shaykh,
// route and actual assembled continuation agree. Never infer from name alone.
export function mergeReceived(entries:{original:Source;selected:Source;isnad:string;choices?:string[]}[]){
 if(entries.length<2)return null;
 const first=entries[0].original;
 const issuer=(h:Source)=>h.sourceRegistrationNumber?.match(/^\d{2}(\d{2})-\d+$/)?.[1];
 if(!issuer(first)||new Set(entries.map(e=>e.original.sourceCertificateId)).size!==entries.length)return null;
 const lanes:Lane[]=[];
 let root='',tail:string|undefined;
 for(const {original,selected,isnad,choices} of entries){
  const group=directTeachers(original);
  if(!group||issuer(original)!==issuer(first)||original.junction!==first.junction||
    original.unifiedSanad?.routeId!==first.unifiedSanad?.routeId||root&&person(root)!==person(group.root))return null;
  root ||= group.root;
  const prefix=cleanSanadPunctuation((selected.unifiedSanad?.prefix||selected.personalChain||'').trim().replace(/[.؛،\s]+$/u,''));
  if(!prefix||!isnad.startsWith(prefix))return null;
  const rest=isnad.slice(prefix.length);
  if(tail!==undefined&&rest!==tail)return null;
  tail=rest;
  lanes.push(...group.lanes.filter(l=>!choices||choices.includes(l.teacher)));
 }
 if(lanes.length>32||new Set(lanes.map(l=>person(l.teacher))).size!==lanes.length)return null;
 if(!lanes.every(l=>l.steps.length>1&&key(l.steps.at(-1)!)===key(lanes[0].steps.at(-1)!)))return null;
 return opening+root+join+fold(lanes.map(l=>l.steps))+tail;
}
