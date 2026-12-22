import {approvedNumber} from './issuedAmendment';
import {refreshRevisionVowels} from './routeVowels';
/** Render-only revision. Never replace the issued snapshot or its identity.
 * The database RLS checks that the revision's original hash still matches the
 * visible immutable source; this function additionally restricts the fields
 * that can affect the rendered copy. */
type Snapshot={chain?:string;heading?:string;formatting?:string;[key:string]:unknown};
function applyContentRevision(original:Snapshot,revision:unknown,certificateId:string):Snapshot{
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

export function applyCertificateRenderRevision(original:Snapshot,revision:unknown,certificateId:string):Snapshot{
 const rendered=applyContentRevision(original,revision,certificateId);
 if(!revision||typeof revision!=='object')return rendered;
 const r=revision as Record<string,unknown>;
 if(r.version!==1||r.certificateId!==certificateId||!r.issuedAmendment||typeof r.issuedAmendment!=='object')return rendered;
 const amendment=r.issuedAmendment as Record<string,unknown>;
 const style=JSON.parse(rendered.formatting||'{}');
 if(!style.registrationNumber||amendment.originalNumber!==style.registrationNumber)return rendered;
 const {primaryColor,secondaryColor}=amendment;
 if(typeof primaryColor!=='string'||typeof secondaryColor!=='string'||![primaryColor,secondaryColor].every(c=>/^#[0-9a-f]{6}$/i.test(c)))return rendered;
 const settings={...style.settings,borderColor:primaryColor,accentColor:secondaryColor};
 return {...rendered,formatting:JSON.stringify({...style,registrationNumber:approvedNumber(style.registrationNumber,amendment),settings,palette:{primaryColor,secondaryColor}})};
}
