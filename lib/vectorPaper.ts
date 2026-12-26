import * as fontkit from '@pdf-lib/fontkit';
import {parseFragment,serialize} from 'parse5';
import type {Browser} from 'playwright-core';
import {toneFrame,frameNames,frameRevision,type FrameName} from '../legacy/lib/certificateFrames';
import {allowedAsset} from '../legacy/lib/assetPaths';
import {z} from 'zod';

const schema=z.object({html:z.string().max(24000000),css:z.string().max(12000000),border:z.enum(frameNames).optional(),color:z.string().regex(/^#[a-f0-9]{6}$/i).optional()});
const tags=new Set('wbr style div img span table tbody colgroup col tr td bdo bdi p br strong b em i small sup sub section header footer h1 h2 h3 main article label a thead tfoot th u'.split(' '));
function clean(html:string){
 const tree=parseFragment(html);
 let count=0;
 function visit(node:typeof tree.childNodes[number],depth:number){
  if(++count>16000||depth>64)throw Error('Large page');
  if(!('tagName' in node))return;
  if(!tags.has(node.tagName)||node.namespaceURI!=='http://www.w3.org/1999/xhtml')throw Error('Unsupported element '+node.tagName);
  node.attrs=node.attrs.filter(({name,value})=>['class','style','id','dir','lang','colspan','rowspan','width','height'].includes(name)||(name==='src'&&/^data:image\/(svg\+xml|png|jpeg|webp)[;,]/i.test(value)));
  node.childNodes.forEach(c=>visit(c,depth+1));
 }
 tree.childNodes.forEach(c=>visit(c,0));
 return serialize(tree);
}

export async function renderPaper(browser:Browser,input:unknown,asset:(revision:string,path:string)=>Promise<Buffer>){
 const {html,css,border,color}=schema.parse(input);
 if(/<\/style/i.test(css))throw Error('Invalid style');
 const fonts=new Map<string,string>();
 const matches=[...css.matchAll(/\/api\/certificate-assets\/([a-f0-9]{40})\/(fonts\/[\w.-]+)/g)];
 if(matches.length>28)throw Error('Too many fonts');
 await Promise.all(matches.map(async ([url,ref,path])=>{
  if(!allowedAsset(ref,path))throw Error('Invalid font');
  fonts.set(url,'data:font/ttf;base64,'+(await asset(ref,path)).toString('base64'));
 }));
 const styles=css.replace(/\/api\/certificate-assets\/[a-f0-9]{40}\/fonts\/[\w.-]+/g,url=>fonts.get(url)!);
 let frame='';
 if(border){
  const svg=await getFrame(border,color||'#000000',asset);
  frame='<img style="position:absolute;inset:0;width:100%;height:100%" src="data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')+'">';
 }
 const page=await browser.newPage({viewport:{width:1123,height:794},javaScriptEnabled:false,serviceWorkers:'block',acceptDownloads:false});
 try{
  await page.route('**/*',route=>route.abort());
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";
  await page.setContent('<!doctype html><html dir="rtl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'"><style>'+styles+'\n@page{size:A4 landscape;margin:0}html,body{margin:0!important;padding:0!important;background:white!important;width:297mm;height:210mm;overflow:hidden}body{-webkit-print-color-adjust:exact}body,body *{text-rendering:geometricPrecision!important}.certificate-verse-bracket{font-family:"Traditional Arabic","CTraditional Arabic","KSA Regular",serif!important}</style></head><body class="zite-app">'+clean(html).replace(/^(<div[^>]*>)/,root=>root+frame)+'</body></html>',{timeout:20000});
  // Draw only the two ornaments. The print server has no Windows fonts.
  if(/[﴿﴾]/u.test(html)){
   const font=fontkit.create(await asset('5529cd5fbcc14f77d4fa955202bd5d241bf07226','fonts/TraditionalArabic-Regular.ttf'));
   const marks=Array.from('﴿﴾',char=>{
    const glyph=font.glyphForCodePoint(char.codePointAt(0)!);
    if(!glyph.id)throw Error('Missing verse bracket');
    return {char,width:glyph.advanceWidth/font.unitsPerEm,path:glyph.path.toSVG()};
   });
   await page.evaluate(async marks=>{
    const images:HTMLImageElement[]=[];
    for(const el of document.querySelectorAll<HTMLElement>('.certificate-verse-bracket, #paper bdi')){
     for(const node of Array.from(el.childNodes)){
      if(node.nodeType!==Node.TEXT_NODE)continue;
      const mark=marks.find(m=>m.char===node.textContent);
      if(!mark)continue;
      const img=document.createElement('img');
      const color=getComputedStyle(el).color;
      const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -1536 1135 2176"><path transform="scale(1,-1)" fill="'+color+'" d="'+mark.path+'"/></svg>';
      img.src='data:image/svg+xml;base64,'+btoa(svg);
      img.style.cssText='display:inline-block;width:'+mark.width+'em;height:1.0625em;vertical-align:-0.3125em';
      node.replaceWith(img);
      images.push(img);
     }
    }
    await Promise.all(images.map(img=>img.decode()));
   },marks);
  }
  await page.evaluate(async()=>{
   await document.fonts.ready;
   await Promise.all([...document.images].map(img=>img.decode()));
   if([...document.fonts].some(f=>f.status==='error'))throw Error('Font unavailable');
   const paper=document.body.firstElementChild!.getBoundingClientRect();
   if(Math.abs(paper.width-1123)>2||Math.abs(paper.height-794)>2)throw Error('Page size');
  });
  // Computed heights from the preview go stale when Chromium wraps a line
  // differently. Keep blank spacers, typography and the footer unchanged.
  await page.evaluate(()=>{
   // Serialized preview heights can be one line too short after PDF reflow.
   for(const section of document.querySelectorAll<HTMLElement>('.certificate-composed-sanad .whitespace-pre-wrap')){
    const reset=(box:HTMLElement)=>{box.style.blockSize='auto';box.style.height='auto'};
    for(const line of section.querySelectorAll<HTMLElement>(':scope > div'))if(line.innerText.trim())reset(line);
    for(let box:HTMLElement|null=section;box&&!box.classList.contains('certificate-composed-sanad');box=box.parentElement)reset(box);
   }
   const paragraphs=document.querySelectorAll<HTMLElement>('.certificate-composed-sanad.certificate-qiraat-v2 > .certificate-sanad-paragraph,.certificate-composed-sanad.certificate-qiraat-v2 > .certificate-conclusion');
   for(const paragraph of paragraphs){
    if(!paragraph.innerText.trim())continue;
    paragraph.style.blockSize='auto';
    paragraph.style.height='auto';
   }
  });
  await page.emulateMedia({media:'screen'});
  return await page.pdf({printBackground:true,preferCSSPageSize:true,tagged:false});
 }finally{await page.close()}
}
async function getFrame(name:FrameName,color:string,asset:(revision:string,path:string)=>Promise<Buffer>){
 const svg=(await asset(frameRevision,'templates/borders/'+name+'.svg')).toString('utf8');
 return name==='ashr-sd'?svg.replace(/#c69c54/gi,'#B28C4C'):toneFrame(svg,name,color);
}
