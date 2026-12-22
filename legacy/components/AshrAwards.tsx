import {fitAshrStamp} from '../lib/fitAshrStamp';
import {vectorPage} from '../lib/vectorPage';
import {inspectAward} from '../lib/bulkAshr';
import {PDFDocument} from 'pdf-lib';
import {addA4Page,shareBatchFile} from '../lib/bulkCertificateFiles';
import {useEffect,useState,useRef} from 'react';
import {Button} from '@project/components/ui/button';

type Item={issuer:string;student:string;name:string;teacher:string;date:string;issued:boolean};
type Preview={html:string;review:string;issued:boolean};
async function request<T>(body:object):Promise<T>{
 const response=await fetch('/api/ashr',{method:'POST',headers:{'Content-Type':'application/json','X-Ashr':'1'},body:JSON.stringify(body)});
 const data=await response.json();
 if(!response.ok)throw Error(data.message||'تعذر تحميل البيانات');
 return data;
}
export default function AshrAwards({close}:{close:()=>void}){
 const [items,setItems]=useState<Item[]>([]),[selected,select]=useState<Item>(),[preview,setPreview]=useState<Preview>();
 const [busy,setBusy]=useState(true),[checked,confirm]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState('');
 const frame=useRef<HTMLIFrameElement>(null);
 useEffect(()=>{
  let active=true;
  request<{items:Item[]}>({action:'list'}).then(d=>{if(active)setItems(d.items)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setBusy(false)});
  return ()=>{active=false};
 },[]);
 async function open(item:Item,issue=false){
  setBusy(true);setError('');select(item);setReady(false);confirm(false);
  try{
   const result=await request<Preview>({action:issue?'issue':'preview',issuer:item.issuer,student:item.student,review:preview?.review,confirmed:checked});
   setPreview(result);
   if(result.issued)setItems(old=>old.map(r=>r.student===item.student&&r.issuer===item.issuer?{...r,issued:true}:r));
  }catch(e){setPreview(undefined);setError(e instanceof Error?e.message:'تعذّر التحميل')}
  finally{setBusy(false)}
 }
 async function inspect(el:HTMLIFrameElement){
  const doc=el.contentDocument;
  if(!doc?.getElementById('body'))return;
  try{
   await doc.fonts.ready;
   for(const name of ['H34','KSA Regular','Sakkal Kitab','KFGQPC Symbols']){
    const faces=await doc.fonts.load((name==='Sakkal Kitab'?'700':'400')+' 12px "'+name+'"');
    if(!faces.length)throw Error();
   }
   await Promise.all(Array.from(doc.images).map(i=>i.decode()));
   if(!fitAshrStamp(doc)){setError('لا تتوفر مساحة ٤٤ مم للختم أسفل الدعاء.');return;}
   const box=(selector:string)=>doc.querySelector(selector)!.getBoundingClientRect();
   if(box('#body').bottom+4>=box('.certificate-footer-head td').bottom-15||box('.certificate-footer').bottom>box('#paper').bottom-32){
    setError('تجاوز النص مساحة الطباعة. راجع السند قبل الإصدار.');return;
   }
   if(frame.current===el)setReady(true);
  }catch{setError('تعذر تحميل الخطوط أو الزخرفة. أعد فتح المعاينة.')}
 }
 async function download(image=false){
  const paper=frame.current?.contentDocument?.getElementById('paper');
  if(!paper||!preview?.issued||!ready||!selected)return;
  setBusy(true);setError('');
  try{
   if(image){
    const png=await inspectAward(selected.issuer,selected.student,true,false);
    if(typeof png!=='string')throw Error('تعذّر تجهيز الصورة');
    const pdf=await PDFDocument.create();await addA4Page(pdf,png);
    await shareBatchFile(await pdf.save(),'ashr-image-'+selected.name+'.pdf','application/pdf');
   }else await shareBatchFile(await vectorPage(paper),'ashr-vector-'+selected.name+'.pdf','application/pdf');
  }
  catch(e){setError(e instanceof Error?e.message:'تعذّر إنشاء الملف')}
  finally{setBusy(false)}
 }
 return <section dir="rtl" className="space-y-4 rounded-xl border p-4">
  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold">إجازة القراءات العشر من طريق الشاطبية والدرة</h2>
   <Button variant="outline" disabled={busy} onClick={()=>{if(!selected)return close();select(undefined);setPreview(undefined);setError('')}}>رجوع</Button>
  </div>
  {busy&&<p role="status">جارٍ التحميل…</p>}
  {error&&<p role="alert" className="text-destructive">{error}</p>}
  {!selected&&<>
   <p>يظهر الطالب بعد اعتماد الروايات العشرين مع مجيز واحد. لا تُحتسب المسودات ولا طرق الطيبة ولا الروايات المكررة.</p>
   {!items.length&&!busy&&!error&&<p>لا توجد إجازات مستوفية للشروط حتى الآن.</p>}
   {items.map(r=><div className="flex flex-wrap items-center justify-between gap-3 border-t py-3" key={r.issuer+r.student}>
    <div><strong>{r.name}</strong><div>{r.teacher} · <bdi>{r.date}</bdi> · ٢٠ من ٢٠</div></div>
    <Button disabled={busy} onClick={()=>open(r)}>{r.issued?'عرض الإجازة المعتمدة':'معاينة وإصدار'}</Button>
   </div>)}
  </>}
  {selected&&preview&&<>
   <p>{selected.name} · {selected.teacher} · <bdi>{selected.date}</bdi></p>
   <div style={{overflow:'auto'}}><iframe ref={frame} key={preview.issued?'issued':'preview'} title="إجازة العشر" sandbox="allow-same-origin allow-modals" style={{width:1124,height:796,border:0,maxWidth:'none'}} srcDoc={preview.html} onLoad={e=>void inspect(e.currentTarget)}/></div>
   {preview.issued?<><Button disabled={!ready||busy} onClick={()=>void download()}>حفظ PDF متجه</Button> <Button variant="outline" disabled={!ready||busy} onClick={()=>void download(true)}>PDF مصوّر بدقة عالية</Button> <Button disabled={!ready||busy} onClick={()=>frame.current?.contentWindow?.print()}>طباعة الإجازة المعتمدة</Button></>:<>
    <label className="block"><input type="checkbox" checked={checked} onChange={e=>confirm(e.target.checked)}/> أقرّ بصحة السند واسم الطالب وتاريخ الإتمام وإتمام إحدى عشرة ختمة مع هذا المجيز. الاعتماد نهائي.</label>
    <Button disabled={busy||!ready||!checked} onClick={()=>open(selected,true)}>اعتماد إجازة العشر وإصدارها</Button>
   </>}
  </>}
 </section>
}
