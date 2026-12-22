// Exact alternate wording of the same four parallel teachers. Never infer
// equivalence from an isolated name or normalize a stored certificate.
const shared='عن شيخ الإسلام زين الدين زكريا بن محمد الأَنصَارِيِّ، عن مشايخ؛ منهم أبو العباس أحمد بن أبي بكر القَلقِيلِيُّ، وأبو الحسن طاھر بن محمد النُّوَيرِيُّ، وأبو النَّعِيم رضوان بن محمد العُقبِيُّ، وأبو العباس أحمد بن أسد الأُميُوطِيُّ، وهم على إِمَامِ المُقرِئِينَ';
const approved='عن شيخ الإسلام زكريا بن محمد الأَنصَارِيِّ، عن أَبِي العَبَّاسِ أَحْمَدَ بْنِ أَبِي بَكْرٍ القَلْقِيلِيِّ، وَأَبِي الحَسَنِ طَاهِرِ بْنِ مُحَمَّدٍ النُّوَيْرِيِّ، وَأَبِي النَّعِيمِ رِضْوَانَ بْنِ مُحَمَّدٍ العُقْبِيِّ، وَأَبِي العَبَّاسِ أَحْمَدَ بْنِ أَسَدٍ الأُمِيُوطِيِّ، وهم قرأوا على إِمَامِ المُقرِئِينَ';
const unmarkedBridge=approved.replaceAll('ْ','');
export const bridgeIdentityText=(s:string)=>s.replaceAll(approved,shared).replaceAll(unmarkedBridge,shared);
// All issuers use the same reviewed passage. Keep the old form only for
// exact matching against archived records and graph identities.
export function issuerWording(s:string,code?:string){
 const text=s.replaceAll(shared,approved);
 if(code==='02')return text.replace(/mujaaz فقد (?=قرأ عليَّ القرآن|جاء إليّ وقرأ القرآن)/u,'mujaaz ');
 return code==='05'
  ?text.replace(/mujaaz فقد (?:قرأ عليَّ|جاء إليّ وقرأ) القرآن/u,'mujaaz قرأ عليَّ القرآن')
  :text;
}

// Legacy auto-delivery looks for the original shared bridge. Supply the
// exact personal prefix explicitly when the approved bridge occurs.
export function approvedBridgePrefix(chain:string,body:string){
 const bridge=issuerWording(body.trim().replace(/[،.]+$/u,''),'01');
 if(!bridge.includes(approved)&&!bridge.includes(unmarkedBridge))return;
 const pos=chain.indexOf(bridge);
 if(pos<1||pos!==chain.lastIndexOf(bridge))return;
 const prefix=chain.slice(0,pos).trim().replace(/[،.]+$/u,'');
 if(/إبراهيم العُبَيدِي$/u.test(prefix))return {prefix,junction:'ubaydi' as const};
}


// Keep archived identity evidence unchanged. These labels follow عن in the reviewed bridge.
const genitives=new Map<string,string>([
 ['أبو العباس أحمد بن أبي بكر القَلقِيلِيُّ','أَبِي العَبَّاسِ أَحمَدَ بنِ أَبِي بَكرٍ القَلقِيلِيِّ'],
 ['أبو الحسن طاھر بن محمد النُّوَيرِيُّ','أَبِي الحَسَنِ طَاهِرِ بنِ مُحَمَّدٍ النُّوَيرِيِّ'],
 ['أبو النَّعِيم رضوان بن محمد العُقبِيُّ','أَبِي النَّعِيمِ رِضوَانَ بنِ مُحَمَّدٍ العُقبِيِّ'],
 ['أبو العباس أحمد بن أسد الأُميُوطِيُّ','أَبِي العَبَّاسِ أَحمَدَ بنِ أَسَدٍ الأُمِيُوطِيِّ'],
]);
export function bridgeGenitive(name:string){
 return genitives.get(name.replace(/^أبي /u,'أبو '))??name;
}
