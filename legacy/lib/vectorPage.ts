import {toSvg} from 'html-to-image';

async function coloredSvg(url:string,color?:string){
 const response=await fetch(url);
 if(!response.ok)throw Error('تعذّر تحميل الرسم');
 const xml=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
 const root=xml.documentElement;
 if(root.localName!=='svg')throw Error('تعذّر قراءة الرسم');
 if(color)for(const el of root.querySelectorAll<SVGElement>('path,rect,circle,ellipse,polygon,polyline,line,use,g')){
  if(el.getAttribute('fill')!=='none'&&el.style.fill!=='none')el.style.setProperty('fill',color,'important');
  if((el.getAttribute('stroke')||el.style.stroke)&&el.getAttribute('stroke')!=='none')el.style.setProperty('stroke',color,'important');
 }
 const bytes=new TextEncoder().encode(new XMLSerializer().serializeToString(root));
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return 'data:image/svg+xml;base64,'+btoa(binary);
}

export async function vectorPage(node:HTMLElement){
 const doc=node.ownerDocument,award=node.id==='paper';
 const frame=node.querySelector<HTMLElement>('[data-certificate-frame]');
 const border=award?'ashr-sd':frame?.dataset.certificateFrame;
 const original=node.classList.contains('certificate-export-original-paper');
 if(!award)node.classList.add('certificate-export-original-paper');
 try{
  await doc.fonts.ready;
  const css=award?Array.from(doc.querySelectorAll('style'),s=>s.textContent).join('\n'):
   Array.from(doc.styleSheets).flatMap(sheet=>{
    try{return Array.from(sheet.cssRules).filter(r=>r.type===5&&/certificate-assets/.test(r.cssText)).map(r=>r.cssText)}catch{return []}
   }).join('\n');
  let paper:HTMLElement;
  if(award){
   paper=node.cloneNode(true) as HTMLElement;
   paper.querySelector('img[src*="ashr-sd.svg"]')?.remove();
  }else{
   const url=await toSvg(node,{skipFonts:!!css,width:node.offsetWidth,height:node.offsetHeight,filter:n=>n!==frame,style:{transform:'none',margin:'0',boxShadow:'none'}});
   const xml=new DOMParser().parseFromString(decodeURIComponent(url.slice(url.indexOf(',')+1)),'image/svg+xml');
   paper=xml.querySelector<HTMLElement>('foreignObject > div')!;
   if(!paper)throw Error('تعذّر قراءة الصفحة');
  }
  const art=Array.from(paper.querySelectorAll<HTMLElement>('[style],[data-vector-source]'));
  await Promise.all(art.map(async el=>{
   if(el.dataset.vectorSource){
    el.setAttribute('src',await coloredSvg(el.dataset.vectorSource,el.dataset.vectorColor));
    el.removeAttribute('data-vector-source');
    return;
   }
   const style=el.style;
   const url=(style.maskImage||style.webkitMaskImage||'').match(/^url\(["']?([^"')]+)["']?\)$/)?.[1];
   if(!url||url.startsWith('data:image/webp;base64,'))return;
   const image=await coloredSvg(url,style.backgroundColor);
   const size=style.maskSize||style.webkitMaskSize||'contain',pos=style.maskPosition||style.webkitMaskPosition||'center';
   style.mask='none';style.webkitMask='none';
   style.background='url("'+image+'") '+pos+' / '+size+' no-repeat';
  }));
  const payload=JSON.stringify({html:paper.outerHTML,css:css.replaceAll(location.origin+'/api/certificate-assets/','/api/certificate-assets/'),border,color:frame?.dataset.frameColor});
  const stream=new Blob([payload]).stream().pipeThrough(new CompressionStream('gzip'));
  const body=await new Response(stream).blob();
  const r=await fetch('/api/vector-pdf',{method:'POST',headers:{'X-Certificate-PDF':'1'},body});
  if(!r.ok)throw Error('تعذّر إنشاء النسخة المتجهة ('+r.status+')');
  return new Uint8Array(await r.arrayBuffer());
 }finally{if(!original)node.classList.remove('certificate-export-original-paper')}
}
