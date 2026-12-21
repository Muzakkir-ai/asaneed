/** Display-only ranges for qiraat certificate layout v2.
 * Ignore Arabic vowel marks and tatweel for matching; never rewrite stored text.
 * All offsets are UTF-16 offsets into the supplied original string. */
export type TextRange={start:number;end:number};
export type QiraatKind='reading'|'prophet'|'hadith'|'routeNarrator'|'routeSource'|'scholar'|'wording'|'personal'|'special';
export type QiraatRange=TextRange&{kind:QiraatKind};
const ignored=/[\u064b-\u065f\u0670\u0640]/u;
export function plainQiraat(value:string){
 return value.replace(/[\u064b-\u065f\u0670\u0640]/gu,'');
}
function indexText(value:string){
 let plain='';const positions:number[]=[];
 for(let i=0;i<value.length;i++){if(ignored.test(value[i]))continue;plain+=value[i];positions.push(i);}
 return {plain,positions,range:(start:number,end:number):TextRange=>({start:positions[start]??value.length,end:positions[end]??value.length})};
}
export function qiraatLiteralRanges(text:string,phrase:string):TextRange[]{
 const target=plainQiraat(phrase);if(!target)return [];
 const source=indexText(text),out:TextRange[]=[];let at=0;
 while((at=source.plain.indexOf(target,at))>=0){
  out.push(source.range(at,at+target.length));at+=target.length;
 }
 return out;
}
export function qiraatScopedRange(text:string,scope:string,start:number,end:number,phrase:string):TextRange|null{
 if(start<0||end<=start||end>scope.length||scope.slice(start,end)!==phrase)return null;
 const matches=qiraatLiteralRanges(text,scope);if(matches.length!==1)return null;
 const hit=matches[0];const source=indexText(text.slice(hit.start,hit.end));
 const a=plainQiraat(scope.slice(0,start)).length,b=plainQiraat(scope.slice(0,end)).length;
 if(b<=a)return null;
 const range=source.range(a,b);return {start:hit.start+range.start,end:hit.start+range.end};
}
export function qiraatRegexRanges(text:string,pattern:RegExp):TextRange[]{
 const source=indexText(text);
 return [...source.plain.matchAll(pattern)].filter(m=>m[0].length>0).map(m=>source.range(m.index!,m.index!+m[0].length));
}
const hadiths=['«خَيرُكُم مَن تَعَلَّم القُرآنَ وَعَلَّمَهُ»','«إِنَّ هَذَا القُرآنَ أُنْزِلَ عَلى سَبعَةِ أَحرُفٍ؛ فَاقرَؤُوا مَا تَيَسَّرَ مِنهُ»'];
const starters=['وقرأ أبي','وهؤلاء','وهذان'];
export function qiraatProphetRanges(text:string):TextRange[]{
 const source=indexText(text),out:TextRange[]=[];
 for(const m of source.plain.matchAll(/عن رب العالمين\s*b[.،]?/gu)){
  const end=m.index!+m[0].length,start=Math.max(...starters.map(s=>source.plain.lastIndexOf(s,m.index)));
  if(start<0||end-start>950||/\n\s*\n/u.test(source.plain.slice(start,end)))continue;
  const r=source.range(start,end);if(!out.length||out[out.length-1].end<=r.start)out.push(r);
 }
 return out;
}
export function qiraatReadingRanges(text:string,heading:string):TextRange[]{
 const q=indexText(text);
 // A reading is the bounded declaration in Kalimat al-ijazah; never style
 // another occurrence of the same name in an ordinary narrator chain.
 const found:TextRange[]=[];
 for(const m of q.plain.matchAll(/من حفظه\s+((?:ب(?:رواي(?:ة|تي|ات)|قراء(?:ة|تي|ات)|القراءات)|رواية)\s+[^،\n]{1,300})(?=،|\n|$)/gu)){
  const start=m.index!+m[0].lastIndexOf(m[1]);found.push(q.range(start,start+m[1].length));
 }
 if(found.length)return found;
 if(!heading.trim())return [];
 const cleaned=plainQiraat(heading).trim().replace(/^رواية/u,'برواية');
 const alternatives=[cleaned,cleaned.replace(/\s*[—–]\s*/gu,' ')];
 for(const candidate of alternatives){const ranges=qiraatLiteralRanges(text,candidate);if(ranges.length===1)return ranges;}
 return [];
}
export function fixedQiraatRanges(text:string,heading:string):QiraatRange[]{
 const tag=(kind:QiraatKind,rs:TextRange[])=>rs.map(r=>({...r,kind}));
 return [
  ...tag('reading',qiraatReadingRanges(text,heading)),
  ...tag('prophet',qiraatProphetRanges(text)),
  ...tag('hadith',hadiths.flatMap(h=>qiraatLiteralRanges(text,h))),
  ...tag('routeNarrator',qiraatRegexRanges(text,/(?<=عن\s)[^،؛\n.]{2,180}?\s*\(\s*ح\s*\)/gu)),
  ...tag('personal',qiraatRegexRanges(text,/\b(?:mujeez|mujaaz)\b/gu)),
  // Keep complete Quranic/symbol runs together so nested font overrides cannot split them.
  ...tag('special',qiraatRegexRanges(text,/﴿\s*ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞\s*﴾|ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞|ﲃﲄﲅﲆ|ﲈﲉﲊﲋ|[﴿﴾۞ﷺ]|\(\s*ح\s*\)|(?<![A-Za-z])[bcjkhn](?![A-Za-z])/gu)),
 ];
}
export function qiraatConclusionStart(text:string):number{
 const matches=qiraatLiteralRanges(text,'هذا، وأوصيه');return matches.at(-1)?.start??-1;
}
