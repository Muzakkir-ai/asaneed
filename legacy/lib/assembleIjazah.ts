import {withoutTashkil} from './tashkilComparison';
import {composeSanadSegments} from './unifiedSanad';
import {cleanAllahSpelling} from './sanadPunctuation';
import {certificateRoutePhrase,certificateRouteWording} from './certificateRouteChoice';
import {QURRA,routeFor,readingText} from './qurra';
import {vocalizeReadingLabel} from './vocalizedReading';
export type AssemblyHolding={chainMode?:'junction'|'complete';tariqNumber?:string;tariqName?:string;qariId:string;rawi?:string;personalChain:string;junction:string;introductionId?:string;wordingId?:string};
export type AssemblySection={id:string;title:string;body:string;sectionType:string;formatting?:string};

// Owner-reviewed wording corrections apply to generated text only. Restrict
// them to the named classical CHAIN source and exact comma-delimited clauses.
// Never expand optional lineages or rewrite a personal prefix / source record.
const preparedWordingCorrections:Readonly<Record<string,readonly (readonly [string,string])[]>>={
 'CHAIN:hamza:خلف':[
  ['عن أبي الحسن إدريس بن عبد الكريم الحداد','عن أبي الحسن إدريس بن عبد الكريم الحداد الكوفي'],
 ],
 'CHAIN:abujafar:ابن جمّاز':[
  ['عن أبي علي الحسن بن الفضل الشرمقاني','عن أبي علي الحسن بن أبي الفضل الشرمقاني'],
  ['عن الإمام أبي الربيع سليمان بن محمد المعروف بـ ابن جمّاز صاحب الرواية','عن الإمام أبي الربيع سليمان بن مسلم المعروف بـ ابن جمّاز صاحب الرواية'],
 ],
};
export function correctPreparedSourceWording(title:string,body:string):string{
 // Canonical legacy Durrah sources must not be regenerated from superseded
 // upper-chain text. The same check covers personal and additional-shaykh
 // preparation, ordered preparation, and previews. Do not touch Kubra or
 // complete personal texts, or names in other readings.
 const obsoleteUpper:Record<string,readonly string[]>={
  'CHAIN:yaqub:رَوح':['عن أبي محمد عبد الرحمن بن أحمد البغدادي، عن أبي عبد الله محمد بن أحمد الصائغ المصري','عن أبي الفضل عبد القاهر بن عبد السلام الشريف المكي، عن أبي عبد الله محمد بن الحسين الكارزِينِي'],
  'CHAIN:abujafar:ابن وردان':['عن أبي حفص عمر بن الحسن الدمشقي،','عن أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط، عن أبي الفضل عبد القاهر بن عبد السلام الشريف المكي'],
 };
 const normalize=(v:string)=>v.replace(/[ً-ْٰـ]/gu,'').replace(/\s+/gu,' ');
 if(obsoleteUpper[title]?.some(old=>normalize(body).includes(normalize(old))))throw Error('مصدر السند قديم؛ يلزم اعتماد نص الطريق المصحح قبل الإصدار');
 const rules=preparedWordingCorrections[title];
 if(!rules)return body;
 const clauses=body.split('،');
 const matches=rules.map(([oldName,newName])=>clauses.flatMap((clause,index)=>withoutTashkil(clause.trim())===withoutTashkil(oldName)||withoutTashkil(clause.trim())===withoutTashkil(newName)?[index]:[]));
 // Other editions/fixtures with none of the exact reviewed clauses are not
 // inferred from names alone. A partial or duplicate match is ambiguous.
 if(matches.every(m=>m.length===0))return body;
 if(matches.some(m=>m.length!==1))throw Error('تحتاج أسماء الرواة في المصدر إلى مراجعة');
 for(const [i,[oldName,newName]] of rules.entries()){
  const index=matches[i][0];
  if(clauses[index].trim()===oldName)clauses[index]=clauses[index].replace(oldName,newName);
 }
 return clauses.join('،');
}

export function assembleIjazah(holding:AssemblyHolding,sections:AssemblySection[]){
 const imam=QURRA.find(q=>q.id===holding.qariId);
 if(!imam)return {chain:'',heading:'',isnad:'',missing:['القارئ غير معروف'],sectionIds:[] as string[]};
 const narrators=holding.rawi?[holding.rawi]:[...imam.rawis];
 const missing:string[]=[];
 const used:AssemblySection[]=[];
 const byTitle=(title:string,required:boolean)=>{
  const item=sections.find(s=>s.title===title);
  if(!item?.body?.trim()){if(required)missing.push(title);return '';}
  const body=correctPreparedSourceWording(title,item.body);
  if(body!==item.body&&sections.filter(s=>s.title===title).length!==1)throw Error('تعددت مصادر الرواية');
  used.push(item);return body.trim();
 };
 const customRoute=Boolean(holding.tariqNumber&&holding.tariqName);
 const completeChain=customRoute||holding.chainMode==='complete';
 const rawis=completeChain?[]:narrators.map(r=>byTitle(`CHAIN:${imam.id}:${r}`,true));
 const sahaba=completeChain?'':byTitle(`CHAIN:${imam.id}:sahaba`,true);
 const prophet=completeChain?'':byTitle(`CHAIN:${imam.id}:prophet`,true);
 const common=!completeChain&&imam.family==='seven'?byTitle('من الإمام ابن الجزري إلى الإمام الداني — القراء السبعة',true):'';
 const ubaidi=!completeChain&&holding.junction==='ubaydi'?byTitle('من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند',true):'';
 const intro=holding.introductionId?sections.find(s=>s.id===holding.introductionId):undefined;
 const wording=holding.wordingId?sections.find(s=>s.id===holding.wordingId):undefined;
 const conclusion=sections.find(s=>s.sectionType==='conclusion'&&!!s.body?.trim());
 if(holding.introductionId&&!intro)missing.push('المقدمة الثابتة');
 if(holding.wordingId&&!wording)missing.push('كلمات الإجازة');
 if(!holding.personalChain?.trim())missing.push('السند الشخصي');
 for(const x of [intro,wording,conclusion])if(x)used.push(x);
 const reading=readingText({qariId:imam.id,rawi:holding.rawi||undefined});
 const route=customRoute?certificateRoutePhrase(holding.tariqName!):routeFor([imam.id]);
 if(completeChain&&holding.personalChain.trim().length<100)missing.push('السند الكامل لهذا الطريق إلى النبي ﷺ');
 const heading=[reading,route].filter(Boolean).join(' ');
 const wordingRoute=customRoute?certificateRouteWording(holding.tariqName!):route;
 const words=(wording?.body||'').replaceAll('{{القراءة/الرواية}}',vocalizeReadingLabel([reading,wordingRoute].filter(Boolean).join(' ')));
 const isnad=composeSanadSegments([holding.personalChain,ubaidi,common,...rawis,sahaba,prophet]);
 const chain=cleanAllahSpelling(`【بيان القراءة:${heading}】\n${[intro?.body,[words,isnad].filter(Boolean).join(' '),conclusion?.body].filter(Boolean).join('\n\n')}`).replaceAll('ْ','');
 return {chain:missing.length?'':chain,heading,isnad,missing,sectionIds:[...new Set(used.map(s=>s.id))]};
}
