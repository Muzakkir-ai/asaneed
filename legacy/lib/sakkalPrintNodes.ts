import {Children,cloneElement,createElement,isValidElement,type CSSProperties,type ReactNode} from 'react';
import {sakkalInitialBa} from './sakkalInitialBa';
import {cleanAllahSpelling} from './sanadPunctuation';

// Match complete words without changing their original spelling or mark order.
function nameFeatures(text:string):ReactNode{
 const words=Array.from(text.matchAll(/[\p{L}\p{M}]+/gu));
 const plain=words.map(w=>w[0].replace(/[\p{M}ـ]/gu,'').replace(/ک/g,'ك').replace(/ی/g,'ي'));
 const parts:ReactNode[]=[];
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
  parts.push(text.slice(cursor,start),createElement('span',{key:start,style:{fontFeatureSettings:features}},text.slice(start,end)));
  cursor=end;
 }
 return cursor?[...parts,text.slice(cursor)]:text;
}

/** Apply the glyph only to text inheriting Sakkal; explicit other fonts opt out. */
export function sakkalPrintNodes(nodes:ReactNode,inherited=false,routeFont='Sakkal Kitab',prophet=false,inheritedFont='KSA Regular'):ReactNode{
 return Children.map(nodes,node=>{
  if(typeof node==='string'){
   const clean=inheritedFont.includes('KSA Regular')?cleanAllahSpelling(node):node,text=inherited?sakkalInitialBa(clean):clean;
   return inherited?nameFeatures(text):text;
  }
  if(!isValidElement<{style?:CSSProperties;className?:string;children?:ReactNode}>(node))return node;
  let font=node.props.style?.fontFamily;
  if(font?.includes('--certificate-route-source-font'))font=routeFont;
  const classes=node.props.className?.split(/\s+/)||[];
  const forced=prophet||classes.includes('certificate-prophet-chain');
  const exempt=classes.some(c=>['certificate-symbol','certificate-qcf','certificate-ayah-marker','certificate-verse-bracket'].includes(c));
  const active=exempt?false:forced||classes.includes('certificate-footer-name')||classes.includes('certificate-salawat')?true:font?font.includes('Sakkal Kitab'):inherited;
  if(node.props.children===undefined)return node;
  return cloneElement(node,active?{style:{...node.props.style,fontFeatureSettings:'"ss14" 1, "ss16" 1'}}:font?{style:{...node.props.style,fontFeatureSettings:node.props.style?.fontFeatureSettings||'normal'}}:{},sakkalPrintNodes(node.props.children,active,routeFont,forced&&!exempt,active?'Sakkal Kitab':font||inheritedFont));
 });
}
