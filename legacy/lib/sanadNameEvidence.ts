import type {BuilderPerson} from './bookBuilder';
import type {ConsistencyIssue} from './sanadConsistency';

export const sanadKey=(s:string)=>s.normalize('NFKC').replace(/[\u064b-\u065f\u0670\u0640\u06d6-\u06ed]/gu,'').replace(/[أإآٱ]/gu,'ا').replace(/ى/gu,'ي').replace(/\s+/gu,' ').trim();
export const normalizedSanadName=(s:string)=>sanadKey(s).replace(/[^\p{L}\p{N}]+/gu,' ').replace(/\s+/g,' ').trim();
const namesFor=(p:BuilderPerson)=>[...new Set([normalizedSanadName(p.name),...(p.aliases||[]).map(a=>normalizedSanadName(a.name)).filter(a=>a.length>=5&&a.includes(' '))].filter(Boolean))];
/** Only whole-word name witnesses from the active registry; never fuzzy-merge
 * identities. A lexical match is not evidence of a direct transmission. */
export function nameWitnesses(people:readonly BuilderPerson[]){
 const peopleById=new Map(people.map(p=>[p.id,p.name]));
 const names=new Map<string,string[]>(),owners=new Map<string,Set<string>>();
 for(const person of people.filter(p=>!p.archived)){
  const keys=namesFor(person);names.set(person.id,keys);
  for(const k of keys){const set=owners.get(k)||new Set<string>();set.add(person.id);owners.set(k,set);}
 }
 return {names,owners,peopleById};
}
export function orderedNameEvidence(ids:readonly string[],body:string,witnesses:ReturnType<typeof nameWitnesses>){
 const source=' '+normalizedSanadName(body)+' ';let cursor=0;
 const issues:ConsistencyIssue[]=[];
 const aliasesUsed:{personId:string;personName?:string}[]=[];
 const matchedPositions:number[]=[];
 for(const [position,id] of ids.entries()){
  const keys=witnesses.names.get(id)||[];
  const safe=keys.filter(k=>witnesses.owners.get(k)?.size===1);
  // A written conjunction is not part of the narrator's name. Accept attached
  // waw only for the explicit kunya forms, and never override another identity.
  const variants=(k:string)=>[k,...(/^اب[ويا] /u.test(k)&&!witnesses.owners.get('و'+k)?.size?['و'+k]:[])];
  const positions=safe.flatMap(variants).flatMap(k=>{const i=source.indexOf(' '+k+' ',Math.max(0,cursor-1));return i<0||i+1<cursor?[]:[i+1+k.length];});
  if(positions.length){const end=Math.min(...positions);const canonical=normalizedSanadName(witnesses.peopleById.get(id)||'');const canonicalAtEnd=safe.includes(canonical)&&variants(canonical).some(k=>source.slice(end-k.length,end)===k&&source[end-k.length-1]===' ');if(!canonicalAtEnd)aliasesUsed.push({personId:id,personName:witnesses.peopleById.get(id)});matchedPositions.push(position);cursor=end;continue;}
  const has=(k:string)=>variants(k).some(v=>source.includes(' '+v+' '));
  const code=safe.some(has)?'name-out-of-order':keys.some(has)?'ambiguous-name':'name-not-found';
  issues.push({code,severity:'review',personId:id,personName:witnesses.peopleById.get(id),message:code==='name-out-of-order'?'الاسم موجود خارج الموضع المتوقع أو تكرر بلا شاهد مستقل':code==='ambiguous-name'?'اسم مشترك بين هويات؛ يلزم تعيين الراوي':'لم يُعثر على الاسم أو بديل فريد في النص المحدد'});
 }
 return {matched:ids.length-issues.length,issues,aliasesUsed,matchedPositions};
}

/** The Durrah source convention omits the author's implicit junction. Never infer the first teacher's connection from that omission. */
export function implicitDurrahBoundary(book:{title:string;author_id:string},parent:{branches:readonly (readonly unknown[])[]}){
 return sanadKey(book.title)==='الدرة'&&parent.branches.length===1&&parent.branches[0].length===0;
}
