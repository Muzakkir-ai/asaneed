const marked=(word:string)=>Array.from(word).map(c=>c+'\\p{M}*').join('');
const zaka=new RegExp('(?<![\\p{L}\\p{M}])'+['ذكاء','الله'].map(marked).join('\\s*')+'\\s+(?:'+[['راغب','بن'],['بن','راغب']].map(parts=>parts.map(marked).join('\\s+')).join('|')+')\\s+'+marked('محمد')+'\\s+'+marked('سليمان')+'(?![\\p{L}\\p{M}]|\\s+'+marked('القاسمي')+')','gu');

export function zakaNisba(text:string){
 return text.replace(/(رَاغِبُ? )بنُ(?= مُحَمَّد)/gu,'$1بن').replace(zaka,'$& القَاسِمِيّ');
}
