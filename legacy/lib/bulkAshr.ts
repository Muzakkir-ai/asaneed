import {fitAshrStamp} from '../lib/fitAshrStamp';
import {vectorPage} from './vectorPage';
import type {Cert} from '../App';


type Award={student:string;issuer:string;issuerCode:string;issued:boolean;date:string;name:string;teacher:string};
async function request<T>(body:object):Promise<T>{
 const response=await fetch('/api/ashr',{method:'POST',headers:{'Content-Type':'application/json','X-Ashr':'1'},body:JSON.stringify(body)});
 if(!response.ok)throw Error('تعذّر تحميل إجازات العشر');
 return response.json();
}
export async function issuedAwards(rows:Cert[]){
 const {items}=await request<{items:Award[]}>({action:'list'});
 return items.flatMap(a=>{
  if(!a.issued)return [];
  const source=rows.find(c=>c.publicationStatus==='final'&&c.studentId===a.student&&c.registrationNumber.slice(2).split('-')[0]===a.issuerCode);
  if(!source)return [];
  return [{...source,id:'ashr:'+a.issuer+':'+a.student,ashrIssuer:a.issuer,issuerCode:a.issuerCode,studentName:a.name,shaykhName:a.teacher,
   completionDate:a.date,registrationNumber:'',qariId:'ashr',rawi:'القراءات العشر',tariqNumber:undefined,
   qiraahName:'القراءات العشر من طريق الشاطبية والدرة'}];
 });
}

export async function inspectAward(issuer:string,student:string,capture:boolean,vector=false){
 const result=await request<{issued:boolean;html:string}>({action:'preview',issuer,student});
 if(!result.issued)throw Error('إجازة العشر غير معتمدة');
 const frame=document.createElement('iframe');
 frame.setAttribute('sandbox','allow-same-origin');
 frame.setAttribute('aria-hidden','true');
 frame.style.cssText='position:fixed;left:-16000px;top:0;width:1124px;height:796px;border:none;pointer-events:none';
 try{
  const html=capture&&!vector?await embedAssets(result.html):result.html;
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('تعذّر تحميل إجازة العشر')),60000);
   frame.onload=()=>{clearTimeout(timer);resolve()};
   frame.srcdoc=html;
   document.body.appendChild(frame);
  });
  const doc=frame.contentDocument!;
  const paper=doc.getElementById('paper');
  if(!paper)throw Error('تعذّر عرض إجازة العشر');
  await doc.fonts.ready;
  for(const name of ['H34','KSA Regular','Sakkal Kitab','KFGQPC Symbols']){
   if(!(await doc.fonts.load((name==='Sakkal Kitab'?'700':'400')+' 12px "'+name+'"')).length)throw Error('تعذّر تحميل الخطوط');
  }
  await Promise.all(Array.from(doc.images,i=>i.decode()));
  if(!fitAshrStamp(doc))throw Error('لا تتوفر مساحة ٤٤ مم للختم أسفل الدعاء.');
  const bottom=(selector:string)=>doc.querySelector(selector)!.getBoundingClientRect().bottom;
  if(bottom('#body')+4>=bottom('.certificate-footer-head td')-15||bottom('.certificate-footer')>bottom('#paper')-32)throw Error('تجاوز النص مساحة الطباعة');
  if(capture)return vector?await vectorPage(paper):await captureAward(doc,paper);
 }finally{frame.remove()}
}

// Preserve the self-contained document's own font faces and RTL heading.
// Cloning individual nodes into the host document loses the QCF glyphs.
async function embedAssets(html:string){
 const paths=new Set(html.match(/\/api\/certificate-assets\/[^"')\s]+/g));
 for(const path of paths){
  const response=await fetch(path);
  if(!response.ok)throw Error('تعذّر تحميل زخارف العشر');
  const blob=await response.blob();
  const data=await new Promise<string>((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(String(reader.result));
   reader.onerror=()=>reject(reader.error);
   reader.readAsDataURL(blob);
  });
  html=html.replaceAll(path,()=>data);
 }
 return html;
}
async function captureAward(doc:Document,paper:HTMLElement){
 doc.documentElement.style.background='white';doc.body.style.background='white';paper.style.backgroundColor='white';
 const xml=new XMLSerializer().serializeToString(doc.documentElement);
 const width=paper.offsetWidth,height=paper.offsetHeight;
 const image=new Image();
 image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><foreignObject width="100%" height="100%">'+xml+'</foreignObject></svg>');
 await image.decode();
 const canvas=document.createElement('canvas');
 try{
  canvas.width=4*width;canvas.height=4*height;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('تعذّر تجهيز صورة العشر');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  return canvas.toDataURL('image/png');
 }finally{canvas.width=canvas.height=0}
}
