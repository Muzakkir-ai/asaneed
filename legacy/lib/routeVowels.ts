import {arabicSearchKey} from './arabicSearch';
import {sanadTitleRanges,scholarlyNameRanges} from './sanadTitleRanges';

// Print-only. A name can be the route source in one reading and an ordinary
// intermediary in another. Only undo the exact previously decorated clauses.
const fixes:{source:string;marked?:string;misplaced:string[]}[]=[
  {source:'أبي الحسن علي بن أحمد الحمّامي البغدادي', misplaced:['أَبِي بَكرٍ مُحَمَّدِ بنِ هَارُونَ التَّمَّارِ الحَنَفِيِّ']},
  {source:'أبي الحسن علي بن محمد ابن خشنام المالكي البصري', misplaced:['أَبِي بَكرٍ مُحَمَّدِ بنِ وَهبٍ الثَّقَفِيِّ القَزَّازِ']},
  {source:'أبي بكر محمد بن وهب الثقفي القزّاز', misplaced:["أَبِي الحَسَنِ عَلِيِّ بنِ مُحَمَّدٍ ابنِ خَشنَامَ المَالِكِيِّ البَصرِيِّ"]},
  {source:'أبي الزعراء عبد الرحمن بن عبدوس البغدادي', misplaced:["أَبِي بَكرٍ أَحمَدَ بنِ مُوسَى ابنِ مُجَاهِدٍ البَغدَادِيِّ"]},
  {source:'أبي العباس الفضل بن شاذان الرازي', marked:'أَبِي العَبَّاسِ الفَضْلِ بْنِ شَاذَانَ الرَّازِيِّ', misplaced:["أَبِي الحَسَنِ أَحمَدَ بنِ يَزِيدَ الحُلوَانِيِّ","أَبِي مُوسَى عِيسَى بنِ مِينَا بنِ وَردَانَ المَدَنِيِّ المُلقَّبِ بِـ قَالُونَ"]},
  {source:'أبي عبد الله محمد بن يحيى الكسائي الصغير البغدادي', misplaced:["أَبِي بَكرٍ أَحمَدَ بنِ مُوسَى ابنِ مُجَاهِدٍ البَغدَادِيِّ"]},
  {source:'أبي جعفر محمد بن هارون البغدادي المعروف بـ أبي نشيط', misplaced:["أَبِي الحُسَينِ أَحمَدَ بنِ عُثمَانَ بنِ بُويَانَ البَغدَادِيِّ"]},
  {source:'أبي الحسين أحمد بن عبد الله السُوسَنْجِرْدِي البغدادي', marked:'أَبِي الحُسَيْنِ أَحْمَدَ بْنِ عَبْدِ اللهِ السُّوسَنْجِرْدِيِّ البَغْدَادِيِّ', misplaced:["أَبِي الحَسَنِ مُحَمَّدِ بنِ عَبدِ اللهِ الطُّوسِيِّ المَعرُوفِ بِابنِ أَبِي عُمَرَ النَّقَّاشِ"]},
  {source:'أبي القاسم عبد الله بن الحسن النخاس البغدادي', marked:'أَبِي القَاسِمِ عَبْدِ اللهِ بْنِ الحَسَنِ النَّخَّاسِ البَغْدَادِيِّ', misplaced:["أَبِي الحَسَنِ عَلِيِّ بنِ أَحمَدَ الحَمَّامِيِّ البَغدَادِيِّ","أَبِي بَكرٍ مُحَمَّدِ بنِ هَارُونَ التَّمَّارِ الحَنَفِيِّ"]},
  {source:'أبي الحسن أحمد بن يزيد الحُلواني', misplaced:["أَبِي بَكرٍ أَحمَدَ بنِ مُوسَى ابنِ مُجَاهِدٍ البَغدَادِيِّ"]},
  {source:'أبي أيوب سليمان بن داود الهاشمي', marked:'أَبِي أَيُّوبَ سُلَيْمَانَ بْنِ دَاوُدَ الهَاشِمِيِّ', misplaced:["أَبِي إِسحَاقَ إِسمَاعِيلَ بنِ جَعفَرٍ المَدَنِيِّ"]},
  {source:'أبي الحسين أحمد بن عثمان بن بويان البغدادي', misplaced:["أَبِي الحَسَنِ إِدرِيسَ بنِ عَبدِ الكَرِيمِ الحَدَّادِ الكُوفِيِّ"]},
];
const bare=(s:string)=>s.replace(/[ً-ْٰ]/gu,'');

export function routeVowels(text:string,sources:readonly string[]){
 const selected=new Set(sources.map(arabicSearchKey));
 const clauses=text.split('،');
 for(const {source,marked,misplaced} of fixes){
  if(!selected.has(arabicSearchKey(source)))continue;
  for(const {start,end} of scholarlyNameRanges(text,[source])){
   const at=text.slice(0,start).split('،').length-1;
   const original=text.slice(start,end);
   if(marked&&bare(original)===bare(marked))clauses[at]=clauses[at].replace(original,marked);
   for(let i=Math.max(0,at-2);i<=Math.min(clauses.length-1,at+2);i++){
    const name=misplaced.find(n=>clauses[i].trim()==='عن '+n);
    if(!name||selected.has(arabicSearchKey(name)))continue;
    const restored=bare(name).replace('الحلواني','الحُلواني');
    clauses[i]=clauses[i].replace(name,restored);
   }
  }
 }
 return clauses.join('،');
}

// Called only on the identification span after عن or على.
export function vocalizeQariTitle(title:string){
 if(!/صاحب\s+القراءة/u.test(bare(title)))return title;
 const key=arabicSearchKey(title);
 const titles=[
  ['ابي معبد عبد الله بن كثير','إِمَامِ مَكَّةَ – زَادَهَا اللهُ مَهَابَةً –'],
  ['ابي جعفر يزيد بن القعقاع','إِمَامِ المَدِينَةِ – زَادَهَا اللهُ شَرَفًا –'],
  ['ابي عامر عبد الله بن عامر','إِمَامِ الشَّامِ'],
  ['ابي عمارة حمزة بن حبيب','إِمَامِ الكُوفَةِ'],
  ['ابي الحسن علي بن حمزة الكسائي','إِمَامِ الكُوفَةِ'],
  ['ابي محمد يعقوب بن اسحاق','إِمَامِ البَصْرَةِ'],
  ['ابي محمد خلف بن هشام','الإِمَامِ المُقْرِئِ'],
 ];
 if(key.startsWith('امام الكوفة '))return title.replace(/^\S+\s+\S+/u,'إِمَامِ الكُوفَةِ');
 if(key.startsWith('امام البصرة '))return title.replace(/^\S+\s+\S+/u,'إِمَامِ البَصْرَةِ');
 if(key.startsWith('امام المدينة')&&key.includes('نافع بن عبد الرحمن المدني')){
  const words=title.trim().split(/\s+/u);
  const index=words.findIndex(w=>arabicSearchKey(w)==='نافع');
  if(index>=0&&arabicSearchKey(words.slice(index,index+5).join(' '))==='نافع بن عبد الرحمن المدني'){
   return ['إِمَامِ المَدِينَةِ – زَادَهَا اللهُ شَرَفًا – أَبِي عَبدِ الرَّحمَنِ نَافِعِ بنِ عَبدِ الرَّحمَنِ المَدَنِيِّ',...words.slice(index+5)].join(' ');
  }
 }
 const chosen=titles.find(([name])=>key.startsWith('الامام '+name+' '));
 if(chosen)return title.replace(/^[^\s]+/u,chosen[1]);
 return title.replace(/^(?:ا[ً-ْٰ]*ل[ً-ْٰ]*)?إ[ً-ْٰ]*م[ً-ْٰ]*ا[ً-ْٰ]*م[ً-ْٰ]*(?=\s)/u,word=>word.startsWith('ا')?'الإِمَامِ':'إِمَامِ');
}

/** Recompute only the visible revision, using its original route metadata. */
export function refreshRevisionVowels(chain:string,emphasis?:{routeSource?:string;routeSources?:string[]}){
 const sources=[emphasis?.routeSource,...(Array.isArray(emphasis?.routeSources)?emphasis.routeSources:[])].filter((v):v is string=>typeof v==='string'&&!!v);
 let result=routeVowels(chain,sources);
 for(const {start,end} of sanadTitleRanges(result).reverse()){
  result=result.slice(0,start)+vocalizeQariTitle(result.slice(start,end))+result.slice(end);
 }
 return result;
}
