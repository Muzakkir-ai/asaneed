// Comparison only. Keep hamza, letters, punctuation and separators significant.
export const withoutTashkil=(value:string)=>value.replace(/[\u064b-\u0652\u0670]/gu,'');

// Translate a unique comparison match back into offsets in the original text.
// Never slice scholarly text using offsets into the comparison key.
export function uniqueVocalizedSpan(text:string,phrase:string){
 const key=withoutTashkil(text),needle=withoutTashkil(phrase);
 const at=key.indexOf(needle);
 if(!needle||at<0||at!==key.lastIndexOf(needle))return null;
 let start=-1,plain=0;
 for(let i=0;i<text.length;i++){
  if(!withoutTashkil(text[i]))continue;
  if(plain===at)start=i;
  if(plain===at+needle.length)return {start,end:i};
  plain++;
 }
 return {start,end:text.length};
}
