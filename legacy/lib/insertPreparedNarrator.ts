import {preparedSanadGraph} from './preparedSanadGraph';
import type {PreparedSanadPeople} from './preparedSanadPeople';
import {sanadKey} from './unifiedSanad';

/** Insert into one existing directed edge, including all its written
 * occurrences. Never replace a narrator or introduce a new route. */
export function insertPreparedNarrator<T extends {name:string;personId?:string}>(source:PreparedSanadPeople,people:T[],from:string,to:string,inserted:T){
 if(!inserted.personId||people.some(p=>!p.personId||p.personId===inserted.personId))return null;
 const graph=preparedSanadGraph(source,people);
 if(!graph?.edges.some(e=>e.from===from&&e.to===to))return null;
 const key=(value:string)=>sanadKey(value).replace(/^(?:الشيخ|المقرئ|الإمام|الامام)\s+/u,'');
 const indices:number[]=[];
 for(let i=1;i<people.length;i++){
  if(people[i].personId!==to)continue;
  const before=source.tokens[i].before;
  const branch=/\(ح\)\.?\s*(?:وأخذ|وقرأ)\s+(.+?)\s+أيضًا\s+(?:عن|على)/u.exec(before);
  if(branch){
   const origin=key(branch[1]);
   const candidates=graph.nodes.filter(n=>n.indices.some(j=>j<i&&(' '+key(people[j].name)+' ').includes(' '+origin+' ')));
   if(candidates.length===1&&candidates[0].id===from)indices.push(i);
  }else if(/^،\s*عن\s+$/u.test(before)&&people[i-1].personId===from)indices.push(i);
 }
 if(!indices.length||people.length+indices.length>100)return null;
 const tokens:PreparedSanadPeople['tokens']=[],next:T[]=[];
 for(let i=0;i<people.length;i++){
  const token=source.tokens[i];
  if(indices.includes(i)){
   tokens.push({before:token.before,name:inserted.name});next.push({...inserted});
   tokens.push({...token,before:'، عن '});
  }else tokens.push({...token});
  next.push(people[i]);
 }
 const preparation={...source,tokens};
 const actual=preparedSanadGraph(preparation,next);
 const expected=graph.paths.map(path=>path.flatMap((id,i)=>id===from&&path[i+1]===to?[id,inserted.personId!]:[id]));
 const signature=(paths:string[][])=>JSON.stringify(paths.map(p=>JSON.stringify(p)).sort());
 return actual&&signature(actual.paths)===signature(expected)?{preparation,people:next}:null;
}
