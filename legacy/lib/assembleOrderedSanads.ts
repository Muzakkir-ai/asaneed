import {assembleIjazah,type AssemblySection} from './assembleIjazah';
import {assembleHoldingIjazah,type UnifiedHolding} from './assembleHoldingIjazah';
import {joinOrderedSanads,type SanadBranch} from './orderedSanads';
import {mergeOrderedSanadText} from './mergeOrderedSanadText';
import type {BuilderLibrary} from './bookBuilder';
import {mergeReceived,type Source} from './directTeachers';

export async function assembleOrderedSanads(sources:{original?:Source;holding:UnifiedHolding;branch:SanadBranch}[],sections:AssemblySection[],library?:BuilderLibrary,refresh?:(assembled:ReturnType<typeof assembleIjazah>,index:number)=>Promise<ReturnType<typeof assembleIjazah>>) {
 const first=sources[0]?.holding;
 if(!first)throw Error('اختر سندًا محفوظًا');
 if(sources.some(({holding})=>holding.qariId!==first.qariId||holding.rawi!==first.rawi||
  (holding.tariqNumber||'')!==(first.tariqNumber||'')||(holding.tariqName||'')!==(first.tariqName||''))) {
  throw Error('اختر أسانيد تشترك في الرواية والطريق لعنوان إجازة واحد');
 }
 // A single selected sanad may itself contain many verified paths.
 // Compact its identity-backed personal prefix before attaching the common
 // continuation; never parse or rewrite the independently saved tail.
 const results=await Promise.all(sources.map(async ({holding,branch},index)=>{
  const compact=sources.length===1&&!holding.unifiedSanad&&!holding.tariqNumber&&holding.chainMode!=='complete'
   ?mergeOrderedSanadText([holding.personalChain],[branch]):null;
  const assembled=await assembleHoldingIjazah(compact?{...holding,personalChain:compact}:holding,sections,library);
  return refresh?refresh(assembled,index):assembled;
 }));
 for(const result of results)if(result.missing.length||!result.isnad)throw Error('أكمل السند قبل الدمج: '+result.missing.join('، '));
 const assembled=sources.length===1?results[0]:assembleIjazah({
  ...first,chainMode:'complete',personalChain:mergeReceived(sources.map(({original,holding,branch},i)=>({original:original??holding,selected:holding,isnad:results[i].isnad,choices:branch.directTeachers})))
   ??mergeOrderedSanadText(results.map(result=>result.isnad),sources.map(source=>source.branch))
   ??joinOrderedSanads(results.map(result=>result.isnad)),
 },sections);
 if(assembled.missing.length)throw Error('أكمل السند قبل الدمج: '+assembled.missing.join('، '));
 return {...assembled,branches:sources.map(({branch})=>branch)};
}
