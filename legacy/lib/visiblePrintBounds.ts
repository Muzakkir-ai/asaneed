type Box=Pick<DOMRect,'top'|'bottom'|'left'|'right'>;

// Range rectangles follow transforms and CSS zoom. Use the browser's font
// metrics to remove leading on single-line runs. Keep multiline ranges intact.
function runs(root:Element,ctx:CanvasRenderingContext2D|null){
 const boxes:Box[]=[];
 const range=document.createRange(),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 for(let node=walk.nextNode();node;node=walk.nextNode()){
  if(!node.textContent?.trim()||!node.parentElement)continue;
  const style=getComputedStyle(node.parentElement);
  if(style.visibility==='hidden')continue;
  range.selectNodeContents(node);
  const rects=Array.from(range.getClientRects()).filter(r=>r.width&&r.height);
  if(ctx&&rects.length===1&&!node.textContent.includes('\n')){
   const r=rects[0];
   ctx.font=style.fontStyle+' '+style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
   ctx.direction=style.direction==='rtl'?'rtl':'ltr';
   const m=ctx.measureText(node.textContent);
   const scale=r.height/(m.fontBoundingBoxAscent+m.fontBoundingBoxDescent);
   const baseline=r.top+m.fontBoundingBoxAscent*scale;
   const top=baseline-m.actualBoundingBoxAscent*scale,bottom=baseline+m.actualBoundingBoxDescent*scale;
   if(Number.isFinite(top)&&Number.isFinite(bottom)&&bottom>top){
    boxes.push({top,bottom,left:r.left,right:r.right});continue;
   }
  }
  boxes.push(...rects);
 }
 for(const el of [root,...root.querySelectorAll('img,svg,canvas,[role="img"],.certificate-numbered-artwork > span')]){
  if(!el.matches('img,svg,canvas,[role="img"],.certificate-numbered-artwork > span'))continue;
  if(el.querySelector('img,svg,canvas,[role="img"],.certificate-numbered-artwork > span'))continue;
  const r=el.getBoundingClientRect();
  if(r.width&&r.height&&getComputedStyle(el).visibility!=='hidden')boxes.push(r);
 }
 return boxes;
}

export function printWarnings(page:Box,body:Box[],footer:Box[],header:Box[],ending?:[Box[],Box[]]){
 const mm=(page.right-page.left)/297;
 const warnings:string[]=[];
 if(!mm||!body.length||!footer.length)return ['تعذّر قياس النص أو التذييل. أعد المحاولة بعد تحميل الخطوط.'];
 const check=(label:string,gap:number,min:number)=>{
  if(gap>=min-0.01)return;
  const detail=gap<0?'تداخل بمقدار '+(-gap).toFixed(2):'المسافة '+gap.toFixed(2);
  warnings.push(label+' — '+detail+' مم، المطلوب '+min+' مم.');
 };
 const separation=(upper:Box[],lower:Box[])=>{
  let gap=Infinity;
  for(const a of upper)for(const b of lower){
   if(a.left<b.right&&b.left<a.right)gap=Math.min(gap,(b.top-a.bottom)/mm);
  }
  return gap;
 };
 check('بين النص والتذييل',separation(body,footer),0.6);
 check('بين العنوان والنص',separation(header,body),0.6);
 if(ending)check('بين السند والخاتمة',separation(...ending),0.3);
 for(const [label,list] of [['العنوان',header],['النص',body],['التذييل',footer]] as const){
  let side=Infinity,top=Infinity,bottom=Infinity;
  for(const box of list){
   side=Math.min(side,box.left-page.left,page.right-box.right);
   top=Math.min(top,box.top-page.top);
   bottom=Math.min(bottom,page.bottom-box.bottom);
  }
  check(label+' والإطار الجانبي',side/mm,12);
  check(label+' والإطار العلوي',top/mm,12);
  check(label+' والإطار السفلي',bottom/mm,12);
 }
 return warnings;
}

export function measurePrintWarnings(page:HTMLElement,body:HTMLElement,footer:HTMLElement,header:HTMLElement|null,ending:HTMLElement|null){
 const ctx=document.createElement('canvas').getContext('2d');
 const read=(el:Element)=>runs(el,ctx);
 const p=page.getBoundingClientRect();
 const issues=printWarnings(p,read(body),read(footer),header?read(header):[],
  ending?.previousElementSibling?[read(ending.previousElementSibling),read(ending)]:undefined);
 if(header){
  const parts=Array.from(header.querySelectorAll('.certificate-basmalah-svg,.certificate-ijazah-svg,.certificate-reading-svg-line,.certificate-reading-label'));
  for(let i=1;i<parts.length;i++){
   const upper=read(parts[i-1]),lower=read(parts[i]);
   const gap=(Math.min(...lower.map(r=>r.top))-Math.max(...upper.map(r=>r.bottom)))*297/p.width;
   if(gap< -0.03)issues.push('تداخل أسطر العنوان بمقدار '+(-gap).toFixed(2)+' مم.');
  }
 }
 return issues;
}
