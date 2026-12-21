type Rect={left:number;right:number;top:number;bottom:number;width:number};
/** A footer starts with empty padding. Measure the rendered heading runs
 * instead of treating that padding as ink. DOM ranges follow CSS zoom. */
export function footerContentTop(footer:HTMLElement,mm:number){
 const box=footer.getBoundingClientRect();
 const headings=footer.querySelectorAll<HTMLElement>('.certificate-footer-head td');
 const tops:number[]=[];
 for(const cell of headings){
  if(!cell.textContent?.trim())continue;
  const range=document.createRange();
  range.selectNodeContents(cell);
  for(const rect of Array.from(range.getClientRects())){
   if(rect.width&&rect.height)tops.push(rect.top);
  }
 }
 if(!tops.length)return box.top+mm;
 const details=footer.querySelector('.certificate-footer-details');
 // Keep a small print clearance even when the baseline is very close.
 return Math.min(...tops,details?.getBoundingClientRect().top??box.bottom)-0.6*mm;
}

export function bodyContentBottom(body:HTMLElement){
 const range=document.createRange();
 const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);
 let bottom=-Infinity;
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  if(!node.textContent?.trim())continue;
  range.selectNodeContents(node);
  for(const rect of Array.from(range.getClientRects())){
   if(rect.width&&rect.height)bottom=Math.max(bottom,rect.bottom);
  }
 }
 for(const image of body.querySelectorAll('img,svg,canvas,[role="img"]'))bottom=Math.max(bottom,image.getBoundingClientRect().bottom);
 return Number.isFinite(bottom)?bottom:body.getBoundingClientRect().bottom;
}
export type PrintLayout={page:Rect;footer:Rect;body?:Rect;header?:Rect;bodyInkBottom?:number;footerLimit?:number;scrollHeight:number;clientHeight:number;scrollWidth:number;clientWidth:number};
/** Compare rendered coordinates, accounting for the preview's scale. */
export function certificateOverflows({page:p,footer:f,body:b,header:h,...size}:PrintLayout){
 const mm=p.width/297;
 return size.scrollHeight>size.clientHeight+2||size.scrollWidth>size.clientWidth+2||
  f.bottom>p.bottom-mm*5||f.left<p.left-mm||f.right>p.right+mm||
  Boolean(b&&((size.bodyInkBottom??b.bottom)>(size.footerLimit??f.top+mm)||b.left<p.left-mm||b.right>p.right+mm))||
  Boolean(h&&b&&h.bottom>b.top+mm);
}
