/** Locate the reading-and-route clause without rewriting stored words or vowels.
 * Heading is the same vocalized label used by the certificate's title.
 * Match complete phrases only, including plain or vocalized versions.
 */
export function readingClauseRanges(text:string,heading:string):{start:number;end:number}[]{
 const ignored=/[\u064b-\u065f\u0670\u0640\uE100-\uE10B]/u;
 const normalize=(value:string)=>{
  let key='';const positions:number[]=[];
  for(let i=0;i<value.length;i++){
   const c=value[i];if(ignored.test(c))continue;
   const ch=/\s/u.test(c)?' ':c;
   if(ch===' '&&key.endsWith(' '))continue;
   key+=ch;positions.push(i);
  }
  return {key,positions};
 };
 const {key,positions}=normalize(text);
 const target=normalize(heading).key.trim();
 if(!/^برواية\s/u.test(target)||!/\sمن\sطريق/u.test(target))return [];
 const candidates=[target,target.replace(/(^|\s)أبي(?=\s)/gu,'$1أبو')];
 const ranges:{start:number;end:number}[]=[];
 for(const wanted of new Set(candidates)){
  for(let at=key.indexOf(wanted);at>=0;at=key.indexOf(wanted,at+wanted.length)){
   if(/[\p{L}\p{N}]/u.test(key[at-1]||'')||/[\p{L}\p{N}]/u.test(key[at+wanted.length]||''))continue;
   let start=positions[at],end=positions[at+wanted.length-1]+1;
   while(start>0&&/[\uE100\uE102\uE104\uE106\uE108\uE10A]/u.test(text[start-1]))start--;
   while(end<text.length&&/[\u064b-\u065f\u0670\u0640\uE101\uE103\uE105\uE107\uE109\uE10B]/u.test(text[end]))end++;
   if(!ranges.some(r=>r.start===start&&r.end===end))ranges.push({start,end});
  }
 }
 return ranges.sort((a,b)=>a.start-b.start);
}
