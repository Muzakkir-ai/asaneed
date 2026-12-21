import {arabicSearchKey} from './arabicSearch';
import {canUsePersonalSanad,type PersonalChainHolding} from './personalSanadValidation';
import {QURRA} from './qurra';

type Holding=PersonalChainHolding & {id:string;sourceCertificateId?:string;shortName?:string};
function comparable(h:Holding){
 if(!h.ownerId||h.shortName||h.chainMode==='complete'||h.tariqNumber||h.tariqName||h.unifiedSanad||!canUsePersonalSanad(h))return;
 const [lead,...tail]=arabicSearchKey(h.personalChain||'').split('،');
 if(tail.length<2)return;
 // A legacy printed name can place بن one word earlier. Only group for
 // display, never infer a person ID, edit the name or transfer wording.
 const teacher=lead.trim().split(' ');
 const bin=teacher.indexOf('بن');
 if(bin>=0)teacher.splice(bin,1);
 return {bin,teacher:teacher.join(' '),tail:tail.join('').replace(/[.\s]/gu,'')};
}

/** Keep both certificate-linked riwayat visible. The whole-reading original
 * remains available on demand, with its own settings and draft references. */
export function overlappingWholeIds(holdings:readonly Holding[]){
 const grouped=new Set<string>();
 const imported=holdings.filter(h=>h.rawi&&h.sourceCertificateId).map(h=>({h,key:comparable(h)}));
 for(const original of holdings){
  if(original.rawi||original.sourceCertificateId)continue;
  const key=comparable(original);
  const imam=QURRA.find(q=>q.id===original.qariId);
  if(!key||!imam)continue;
  const pair=imam.rawis.map(rawi=>imported.filter(({h,key:k})=>
   h.ownerId===original.ownerId&&h.qariId===original.qariId&&h.rawi===rawi&&h.junction===original.junction
   &&k&&k.tail===key.tail&&k.teacher===key.teacher&&Math.abs(k.bin-key.bin)<=1));
  if(!pair.every(matches=>matches.length===1))continue;
  const linked=pair.map(([x])=>x.h);
  if(new Set(linked.map(h=>h.sourceCertificateId)).size!==linked.length)continue;
  if(new Set(linked.map(h=>arabicSearchKey(h.personalChain||''))).size===1)grouped.add(original.id);
 }
 return grouped;
}
