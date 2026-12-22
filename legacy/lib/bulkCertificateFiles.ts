import {PDFDocument} from 'pdf-lib';
import {toSvg} from 'html-to-image';
export {MAX_BATCH} from './certificateBatchLimit';
export async function previewDigest(value:unknown){
 const canonical=JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)))).map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function captureBulkPage(node:HTMLElement){
 node.classList.add('certificate-export-original-paper');
 const canvas=document.createElement('canvas');
 try{
  const width=node.offsetWidth,height=node.offsetHeight;
  const image=new Image();
  image.src=await toSvg(node,{width,height,cacheBust:false,style:{transform:'none',margin:'0',boxShadow:'none'}});
  await image.decode();
  canvas.width=width*4;canvas.height=height*4;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('تعذر تجهيز صورة الشهادة');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const png=canvas.toDataURL('image/png');
  if(!png.startsWith('data:image/png;'))throw Error('تعذر تجهيز صورة الشهادة');
  return png;
 }
 finally{canvas.width=canvas.height=0;node.classList.remove('certificate-export-original-paper');}
}
// Capture the already checked page before the hidden renderer moves on.
// html-to-image's toCanvas waits for a paint frame, which hidden tabs suspend.
export async function captureDraftPage(node:HTMLElement){
 node.classList.add('certificate-export-original-paper');
 const canvas=document.createElement('canvas');
 try{
  const width=node.offsetWidth,height=node.offsetHeight;
  const image=new Image();
  image.src=await toSvg(node,{width,height,style:{transform:'none',margin:'0',boxShadow:'none'}});
  await image.decode();
  canvas.width=width*2;canvas.height=height*2;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('تعذر إنشاء معاينة الشهادة');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const jpeg=canvas.toDataURL('image/jpeg',.92);
  if(!jpeg.startsWith('data:image/jpeg;'))throw Error('تعذر تجهيز صورة المعاينة');
  return jpeg;
 }finally{canvas.width=canvas.height=0;node.classList.remove('certificate-export-original-paper');}
}
export async function draftReviewPdf(images:string[]){
 const pdf=await PDFDocument.create();
 pdf.setTitle('معاينة المسودات قبل الاعتماد');
 for(const [i,image] of images.entries()){
  const page=pdf.addPage([841.89,595.28]);
  page.drawImage(await pdf.embedJpg(image),{x:0,y:0,width:841.89,height:595.28});
  page.drawText('DRAFT   '+(i+1)+' / '+images.length,{x:395,y:3,size:7});
 }
 return new Blob([new Uint8Array(await pdf.save())],{type:'application/pdf'});
}
export async function addA4Page(pdf:PDFDocument,png:string){
 const page=pdf.addPage([841.89,595.28]);const img=await pdf.embedPng(png);
 page.drawImage(img,{x:0,y:0,width:841.89,height:595.28});
}
export function safePdfName(name:string,id:string,draft:boolean){
 const clean=name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').trim().slice(0,120)||'certificate';
 return (draft?'DRAFT-':'')+clean+'-'+id+'.pdf';
}
export async function shareBatchFile(bytes:Uint8Array,name:string,type:string){
 const file=new File([new Uint8Array(bytes)],name,{type});
 const nav=navigator as Navigator&{canShare?:(d:{files:File[]})=>boolean};
 if(nav.canShare?.({files:[file]})){try{await nav.share({files:[file],title:name});return;}catch(e){if((e as Error).name==='AbortError')return;}}
 saveBatchFile(bytes,name,type);
}
export function saveBatchFile(bytes:Uint8Array,name:string,type:string){
 const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
// ZIP STORE: UTF-8 filenames and CRC32, no external service or dependencies.
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes){c^=b;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
export function makePdfZip(files:{name:string;bytes:Uint8Array}[]){
 const names=new Set<string>(),parts:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0,centralSize=0;
 for(const file of files){
  if(names.has(file.name))throw Error('Duplicate PDF filename');names.add(file.name);
  const name=new TextEncoder().encode(file.name),size=file.bytes.length,crc=crc32(file.bytes);
  if(name.length>65535||offset+size>250_000_000)throw Error('Export exceeds 250 MB; split the selection');
  const local=new Uint8Array(30+name.length),l=new DataView(local.buffer);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);local.set(name,30);
  const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46);
  parts.push(local,file.bytes);central.push(dir);offset+=local.length+size;centralSize+=dir.length;
 }
 const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 const out=new Uint8Array(offset+centralSize+22);let pos=0;for(const p of [...parts,...central,end]){out.set(p,pos);pos+=p.length;}return out;
}
