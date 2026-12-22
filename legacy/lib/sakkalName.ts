// Personal-name slots only. Never add a missing patronymic or change a stored identity.
export function certificatePersonalName(name:string):string{
 const plain=name.replace(/[\p{M}ـ]/gu,'').replace(/ی/g,'ي').replace(/ک/g,'ك').trim().replace(/\s+/gu,' ');
 switch(plain){
  case 'محمد مذكر بن محمد مناظر الحسن':return 'مُحَمَّد مُذَكِّر بن مُحَمَّد مُنَاظِر الحَسَن';
  case 'محمد مذكر بن مناظر الحسن':return 'مُحَمَّد مُذَكِّر بن مُنَاظِر الحَسَن';
  case 'عمر محمد قريشي بن محمد سيادت قريشي':return 'عُمَر مُحَمَّد قُرَيشِي بن مُحَمَّد سِيَادَت قُرَيشِي';
  default:return name;
 }
}

// Match complete words without changing their original spelling or mark order.
export function styledName<T>(text:string,wrap:(word:string,features:string,start:number)=>T):(string|T)[]{
 const words=Array.from(text.matchAll(/[\p{L}\p{M}]+/gu));
 const plain=words.map(w=>w[0].replace(/[\p{M}ـ]/gu,'').replace(/ک/g,'ك').replace(/ی/g,'ي'));
 const parts:(string|T)[]=[];
 let cursor=0;
 for(const [i,word] of words.entries()){
  const name=plain[i],next=words[i+1];
  const follows=(value:string)=>next&&plain[i+1]===value&&/^\s+$/u.test(text.slice(word.index+word[0].length,next.index));
  let start=word.index,end=start+word[0].length;
  let features='"ss14" 1, "ss18" 1';
  if(name==='مذكر'||name==='ذكاءالله'||(name==='ذكاء'&&follows('الله'))){
   const kaf=/[كک]\p{M}*/u.exec(word[0]);
   if(!kaf)continue;
   start+=kaf.index;
   end=start+kaf[0].length;
   features='"ss14" 1, "ss16" 1, "ss06" 1';
  }else if(name==='عمر'&&follows('محمد')){
   end=next.index+next[0].length;
  }else if(!['سيادت','سليمان','مناظر'].includes(name))continue;
  parts.push(text.slice(cursor,start),wrap(text.slice(start,end),features,start));
  cursor=end;
 }
 return [...parts,text.slice(cursor)];
}
