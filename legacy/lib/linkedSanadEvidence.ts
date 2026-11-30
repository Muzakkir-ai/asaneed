import {normalizedSanadName,nameWitnesses} from './sanadNameEvidence';
type Witnesses=ReturnType<typeof nameWitnesses>;
export type LinkedContentEvidence={status:'compatible'|'narrators-differ'|'continuation-differs'|'unverified';reason:string;aliasesUsed:boolean;structuredBoundary:boolean};
/** Deliberately conservative: prove a contiguous single saved route, not just
 * names somewhere in prose. Multiple paths require a branch-aware witness.
 * This is record comparison, never scholarly approval. */
export function linkedContentEvidence(paths:readonly (readonly string[])[],body:string,continuation:string,w:Witnesses):LinkedContentEvidence{
 const answer=(status:LinkedContentEvidence['status'],reason:string,aliasesUsed=false,structuredBoundary=false)=>({status,reason,aliasesUsed,structuredBoundary});
 if(paths.length!==1||!paths[0].length||!body.trim())return answer('unverified','يلزم شاهد نصي محدد لكل فرع قبل إثبات التوافق');
 const ids=paths[0];
 if(new Set(ids).size!==ids.length)return answer('narrators-differ','تكرر معرّف راوٍ داخل المسار');
 const keys=ids.map(id=>(w.names.get(id)||[]).filter(k=>w.owners.get(k)?.size===1).sort((a,b)=>b.length-a.length));
 if(keys.some(k=>!k.length))return answer('unverified','لا يمكن تعيين جميع الهويات بأسماء فريدة');
 const source=normalizedSanadName(body),tail=normalizedSanadName(continuation);
 if(!tail)return answer('unverified','لا توجد تتمة محفوظة للمقارنة');
 const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const alternatives=(i:number)=>'('+keys[i].map(escape).join('|')+')';
 // The only tolerated inter-name variant is an explicit honorific after عن.
 // Do not skip unknown names, reverse روابط, or concatenate different branches.
 const pattern=new RegExp('(?:^| )عن (?:الامام )?'+alternatives(0)+ids.slice(1).map((_,i)=>' عن (?:الامام )?'+alternatives(i+1)).join('')+'(?= |$)','gu');
 const matches=[...source.matchAll(pattern)];
 if(matches.length!==1)return answer(matches.length?'unverified':'narrators-differ',matches.length?'تعدد موضع المسار النصي؛ يلزم تعيينه':'لم يثبت اتصال الأسماء بالترتيب نفسه في مقطع متصل');
 const match=matches[0],suffix=source.slice(match.index!+match[0].length).trim();
 const title='صاحب الرواية',hasTitle=suffix.startsWith(title+' ');
 const actual=hasTitle?suffix.slice(title.length+1):suffix;
 const alias=ids.some((id,i)=>match[i+1]!==normalizedSanadName(w.peopleById.get(id)||''));
 if(actual!==tail)return answer('continuation-differs','التتمة النصية بعد آخر راوٍ لا تطابق التتمة الحالية',alias,hasTitle);
 return answer('compatible','توافق المقطع المتصل والتتمة بعد التطبيع المحدود؛ لا يعني ذلك توثيق السند تاريخيًا',alias,hasTitle);
}
