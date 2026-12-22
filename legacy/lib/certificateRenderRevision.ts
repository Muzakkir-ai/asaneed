import {refreshRevisionVowels} from './routeVowels';
/** Render-only revision. Never replace the issued snapshot or its identity.
 * The database RLS checks that the revision's original hash still matches the
 * visible immutable source; this function additionally restricts the fields
 * that can affect the rendered copy. */
type Snapshot={chain?:string;heading?:string;formatting?:string;[key:string]:unknown};
export function applyCertificateRenderRevision(original:Snapshot,revision:unknown,certificateId:string):Snapshot{
 if(!revision||typeof revision!=='object')return original;
 const r=revision as Record<string,unknown>;
 if(r.version!==1||r.certificateId!==certificateId||typeof r.chain!=='string'||!r.chain.trim()||typeof r.heading!=='string'||typeof r.formatting!=='string')return original;
 try{
  const old=JSON.parse(original.formatting||'{}'),next=JSON.parse(r.formatting);
  if(old.matnDocument||next.qiraatFormattingVersion!==2||next.renderRevision!==1||!next.artworkSnapshot?.base)return original;
  if(r.footerOnly===true){
   if(old.artworkSnapshot?.issuerNumber!==next.artworkSnapshot.issuerNumber)return original;
   return {...original,formatting:JSON.stringify({...old,artworkSnapshot:next.artworkSnapshot})};
  }
  return {...original,chain:refreshRevisionVowels(r.chain,old.routeEmphasis),heading:r.heading,formatting:JSON.stringify({...old,qiraatFormattingVersion:2,renderRevision:1,artworkSnapshot:next.artworkSnapshot,phrases:Array.isArray(next.phrases)?next.phrases:old.phrases})};
 }catch{return original;}
}
