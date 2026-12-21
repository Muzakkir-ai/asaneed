import {bridgeIdentityText} from './ansariWording';
import {assembleIjazah,type AssemblySection} from './assembleIjazah';
import {reachesJunction} from './personalSanadValidation';
/** Locate a transmission segment without changing its saved Arabic spelling. */
function searchable(text:string){
 const chars:string[]=[],offsets:number[]=[];
 for(let i=0;i<text.length;i++){let c=text[i];if(/[\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/u.test(c))continue;c=c.replace(/[أإآٱ]/u,'ا').replace(/ى/u,'ي');if(/\s/u.test(c)){if(!chars.length||chars.at(-1)===' ')continue;c=' ';}chars.push(c);offsets.push(i);}
 return {text:chars.join(''),offsets};
}
export function extractTeacherTransmission(chain:string,personalChain='',conclusions:string[]=[]){
 const original=chain.replace(/^【بيان القراءة:[^】]+】\s*/u,'');
 const indexed=searchable(original);
 const anchor=personalChain?searchable(personalChain.trim().replace(/[.،؛\s]+$/u,'')).text:'';
 let start=anchor?indexed.text.indexOf(anchor):-1;
 if(start<0)start=indexed.text.indexOf('كما اخذته');
 if(start<0)throw Error('تعذر فصل السند من الشهادة؛ أضفه يدويًا في أسانيدي');
 let end=original.length;
 for(const conclusion of conclusions){const target=searchable(conclusion).text.trim();if(target.length<15)continue;const p=indexed.text.indexOf(target,start);if(p>=0)end=Math.min(end,indexed.offsets[p]);}
 // Historical certificates may predate structured transmission snapshots.
 for(const marker of ['هذا واوصيه','واوصيه بتقوى الله']){const p=indexed.text.indexOf(marker,start);if(p>=0)end=Math.min(end,indexed.offsets[p]);}
 let body=original.slice(indexed.offsets[start],end).trim();
 const leading=searchable(body);const phrase=leading.text.match(/^كما اخذته\s*/u);
 if(phrase)body=body.slice(leading.offsets[phrase[0].length]??body.length).trim();
 body=body.replace(/^[،؛.\s]+|[،؛\s]+$/gu,'');
 if(body.length<100)throw Error('السند المنقول غير مكتمل؛ راجعه يدويًا');
 return body;
}
export function receivedPersonalChain(issuerName:string,teacherChain:string){
 if(!issuerName.trim()||teacherChain.trim().length<100)throw Error('اسم المجيز وسنده الكامل مطلوبان');
 return `كما أخذته عن الشيخ ${issuerName.trim()}، ${teacherChain.trim()}`;
}

type Prefix={prefix:string;junction:'jazari'|'ubaydi';routeId?:string};
export function snapshotPrefix(h?:{personalChain?:string;junction?:string;chainMode?:'junction'|'complete';tariqNumber?:string;unifiedSanad?:{prefix:string;routeId:string}|null}):Prefix|undefined{
 if(h?.unifiedSanad)return {prefix:h.unifiedSanad.prefix,routeId:h.unifiedSanad.routeId,junction:'jazari'};
 if(!h?.personalChain||h.chainMode==='complete'||h.tariqNumber||!reachesJunction(h))return;
 return {prefix:h.personalChain,junction:h.junction==='ubaydi'?'ubaydi':'jazari'};
}

// Require the entire saved continuation to match. A narrator may occur in several branches.
export function legacyPrefix(chain:string,reading:{qariId:string;rawi:string},sections:AssemblySection[]):Prefix|undefined{
 const choices:{junction:Prefix['junction'];text:string}[]=[];
 for(const junction of ['ubaydi','jazari'] as const){
  const result=assembleIjazah({...reading,junction,personalChain:'PREFIX'},sections.filter(s=>s.sectionType!=='conclusion'));
  if(!result.missing.length)choices.push({junction,text:result.chain.split('PREFIX')[1]});
 }
 return matchContinuation(chain,choices)??matchContinuation(bridgeIdentityText(chain),choices.filter(c=>c.junction==='ubaydi').map(c=>({...c,text:bridgeIdentityText(c.text)})));
}
export function matchContinuation(chain:string,choices:{junction:Prefix["junction"];text:string;routeId?:string}[]):Prefix|undefined{
 const source=searchable(chain.replace(/[.،؛\s]+$/u,''));
 for(const {junction,text,routeId} of choices){
  const tail=searchable(text?.replace(/^[.،؛\s]+|[.،؛\s]+$/gu,'')||'').text;
  if(!tail||!source.text.endsWith(tail))continue;
  const start=source.text.length-tail.length;
  if(!/[.،؛\s]/u.test(source.text[start-1]||''))continue;
  const prefix=chain.slice(0,source.offsets[start]).replace(/[.،؛\s]+$/u,'');
  if(reachesJunction({personalChain:'كما أخذته '+prefix,junction}))return {prefix,junction,routeId};
 }
}

export function receivedPrefix(issuer:string,ref:Prefix){
 const indexed=searchable(ref.prefix);
 const lead=indexed.text.match(/^كما اخذته\s*/u);
 const body=ref.prefix.slice(lead?(indexed.offsets[lead[0].length]??ref.prefix.length):0).replace(/^[،؛.\s]+/u,'').trim();
 const personalChain=`كما أخذته عن الشيخ ${issuer.trim()}، ${body}`;
 if(!issuer.trim()||!reachesJunction({personalChain:'كما أخذته عن الشيخ '+body,junction:ref.junction}))throw Error('تعذر تحديد نقطة الالتقاء في السند');
 return personalChain;
}
