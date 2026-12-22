import {useEffect,useRef,useState} from 'react';
import {orderBulkCertificates} from '../lib/orderBulkCertificates';
import {Button} from '@project/components/ui/button';
import {PDFDocument} from 'pdf-lib';
import {issuedAwards,inspectAward} from '../lib/bulkAshr';
import type {Cert as OrdinaryCert,Data} from '../App';
import type {CertificateFilters} from '../lib/certificateFilters';
import {certificatePrintAuthorization,certificateBatch,getDashboard} from '../lib/api';
import CertificatePrint,{type BatchPreflight,type CertificateBatchControl} from './CertificatePrint';
import {MAX_BATCH,addA4Page,draftReviewPdf,makePdfZip,safePdfName,saveBatchFile,shareBatchFile} from '../lib/bulkCertificateFiles';

type Cert=OrdinaryCert & {ashrIssuer?:string};
type Props={filters:CertificateFilters;data:Data;readOnly:boolean;onClose:()=>void;onChanged:()=>void};
type RowResult={id:string;message:string;ok:boolean;item?:BatchPreflight;preview?:string};
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const readingKey=(c:Cert)=>c.qariId+'|'+c.rawi;
const studentKey=(c:Cert)=>c.studentId||c.studentName;
const noOp=()=>{};

export default function BulkCertificateManager({filters,data,readOnly,onClose,onChanged}:Props){
 const [vector,setVector]=useState(true);
 const [includeAshr,setIncludeAshr]=useState(false);
 const [records,setRecords]=useState<Cert[]>([]),[loading,setLoading]=useState(true);
 const [selected,setSelected]=useState<string[]>([]),[student,setStudent]=useState('all'),[reading,setReading]=useState('all'),[route,setRoute]=useState('all');
  const [issuer,setIssuer]=useState('all');
   const [active,setActive]=useState<Cert|null>(null),[busy,setBusy]=useState(''),[error,setError]=useState(''),[progress,setProgress]=useState(0),[results,setResults]=useState<RowResult[]>([]);
 const [readyFile,setReadyFile]=useState<{bytes:Uint8Array;name:string;type:string}|null>(null);
 const [plan,setPlan]=useState<{revision:string;items:BatchPreflight[];pdf:Blob;pages:string[]}|null>(null),[confirmed,setConfirmed]=useState(false),[attempt,setAttempt]=useState(0);
 const [reviewIndex,setReviewIndex]=useState(0);
 const [reviewUrl,setReviewUrl]=useState('');
 useEffect(()=>{
  if(!plan){setReviewUrl('');return;}
  const url=URL.createObjectURL(plan.pdf);
  setReviewUrl(url);
  return()=>URL.revokeObjectURL(url);
 },[plan]);
 const [checkedRevision,setCheckedRevision]=useState<string|null>(null);
 const retainSelection=useRef<string[]|null>(null);
 const approvedSelection=useRef<string[]>([]);
 const control=useRef<CertificateBatchControl|null>(null),running=useRef(false),cancel=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancel.current=true;};},[]);
 useEffect(()=>{
  let live=true;
  setLoading(true);setCheckedRevision(null);setError('');setPlan(null);setSelected([]);setResults([]);setConfirmed(false);
  (async()=>{
   const all:Cert[]=[];let pages=1,total=-1;
   for(let page=0;page<pages;page++){
    const status=approvedSelection.current.length?'all':filters.status==='draft'||filters.status==='final'?filters.status:'all';
    const response=await getDashboard({listPage:{filters:{...filters,status},view:'certificates',page}});
    if(!live)return;
    const p=response.certificatePage;
    if(!p||p.page!==page||p.pages>100||p.totalCertificates>3000)throw Error('ضيّق نطاق التصفية أولًا');
    if(total>=0&&(p.totalCertificates!==total||p.pages!==pages))throw Error('تغيرت القائمة؛ أعد تحميلها');
    total=p.totalCertificates;pages=p.pages;all.push(...response.certificates);
   }
   if(new Set(all.map(c=>c.id)).size!==all.length||all.length!==total)throw Error('تغيرت القائمة؛ أعد تحميلها');
   if(includeAshr)all.push(...await issuedAwards(all));
   if(live){setRecords(orderBulkCertificates(all));setSelected((retainSelection.current??approvedSelection.current).filter(id=>all.some(c=>c.id===id)));retainSelection.current=null;}
  })().catch(e=>{if(live)setError(message(e));}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[JSON.stringify(filters),attempt,includeAshr]);
 const chosen=orderBulkCertificates(records.filter(c=>selected.includes(c.id)));
 const students=Array.from(new Map(records.map(c=>[studentKey(c),c.studentName])).entries());
 const readings=Array.from(new Map(records.map(c=>[readingKey(c),c.rawi||c.qiraahName])).entries());
 const routes=Array.from(new Set(records.map(c=>c.qiraahName)));
  const issuers=Array.from(new Map(records.map(c=>[c.issuerKey,c.shaykhName])).entries());
  const visible=records.filter(c=>(student==='all'||studentKey(c)===student)&&(reading==='all'||readingKey(c)===reading)&&(route==='all'||c.qiraahName===route)&&(issuer==='all'||c.issuerKey===issuer));
   const resetPlan=()=>{setCheckedRevision(null);setReadyFile(null);setPlan(null);setConfirmed(false);setResults([]);setError('');};
 const changeSelection=(ids:string[])=>{if(ids.length>MAX_BATCH){setError('الحد الأقصى '+MAX_BATCH.toLocaleString('ar-EG')+' شهادة في الدفعة');return;}setSelected(ids);resetPlan();};
 const allDraft=chosen.length>0&&chosen.every(c=>c.publicationStatus==='draft');
 const allFinal=chosen.length>0&&chosen.every(c=>c.publicationStatus==='final');
 const oneAccount=new Set(chosen.map(c=>c.shaykhId)).size===1;
 const canApprove=allDraft&&oneAccount&&!readOnly;
 const checkCancelled=()=>{if(cancel.current||!mounted.current)throw Error('أُلغيت العملية');};
 const permissions=useRef(new Map<string,{allowed:boolean;message:string}|undefined>());
 const authorizeGroup=async(cert:Cert)=>{
  if(cert.publicationStatus!=='final'||permissions.current.has(cert.id))return;
  const ids=chosen.filter(c=>!c.ashrIssuer&&c.publicationStatus==='final'&&c.issuerKey===cert.issuerKey).map(c=>c.id);
  // Retry a failed group through the original single-certificate endpoint.
  for(const id of ids)permissions.current.set(id,undefined);
  try{
   const {decisions}=await certificatePrintAuthorization({certificateId:ids[0],batch:ids});
   for(const id of ids)if(decisions?.[id])permissions.current.set(id,decisions[id]);
  }catch{/* Single checks remain authoritative when the grouped request fails. */}
 };
 const run=async(kind:string,operation:()=>Promise<void>)=>{
  if(running.current)return;
  permissions.current.clear();running.current=true;cancel.current=false;setBusy(kind);setError('');setProgress(0);if(kind!=='preflight')setResults([]);
  try{await operation();}catch(e){if(mounted.current)setError(message(e));}
  finally{running.current=false;control.current=null;if(mounted.current){setActive(null);setBusy('');}}
 };
 const inspectOne=async(cert:Cert,capture=false)=>{
  checkCancelled();if(cert.ashrIssuer)return {inspected:null,preview:undefined,png:await inspectAward(cert.ashrIssuer,cert.studentId!,capture,vector)};
  await authorizeGroup(cert);checkCancelled();control.current=null;setActive(cert);
  const getControl=():CertificateBatchControl|null=>control.current;
  // A minimized browser may suspend timers for longer than the visible timeout.
  let timer:number|undefined;
  let expire:()=>void;
  const timeout=new Promise<never>((_,reject)=>{expire=()=>reject(Error('انتهت مهلة فحص الشهادة'));});
  const reset=()=>{
   window.clearTimeout(timer);
   if(!document.hidden)timer=window.setTimeout(expire,capture&&vector?110000:45000);
  };
  document.addEventListener('visibilitychange',reset);
  reset();
  try{while(true){
   checkCancelled();
   const c=getControl();
   if(c&&capture){
    const png=await Promise.race([c.capture(vector),timeout]);
    if(png)return {inspected:null,preview:undefined,png};
   }else if(c){
    const inspected=await Promise.race([c.inspect(),timeout]);
    if(inspected!==undefined){checkCancelled();return {inspected,preview:!capture&&canApprove&&inspected?await c.preview():undefined,png:undefined};}
   }
   await Promise.race([pause(55),timeout]);
  }}finally{
   window.clearTimeout(timer);
   document.removeEventListener('visibilitychange',reset);
  }
 };
 const revision=async()=>{const r=await certificateBatch({action:'revision',certificateId:chosen[0].id,ids:chosen.map(c=>c.id)});if(!r.revision)throw Error('تعذر إنشاء مرجع الفحص');return r.revision;};
 const percent=chosen.length?Math.round(100*progress/chosen.length):0;
 const taskLabel=busy==='preflight'&&canApprove?'فحص الشهادات وتجهيز المعاينة':busy==='preflight'?'فحص جاهزية الطباعة':busy==='approve'?'الاعتماد النهائي':busy==='zip'?'تجهيز ملفات PDF':'تجهيز ملف PDF';
 const retryCount=results.filter(r=>!r.ok).length;
 const preflight=()=>run('preflight',async()=>{
  setPlan(null);setConfirmed(false);setReadyFile(null);
  const before=canApprove?await revision():null;
  // A successful draft is reusable only for this selection and source revision.
  // Final certificates are immutable. Unversioned drafts must be checked again.
  const reuse=retryCount>0&&(allFinal||!!before&&before===checkedRevision);
  const rows=new Map<string,RowResult>();
  if(reuse)for(const row of results)if(row.ok&&(allFinal||row.item))rows.set(row.id,row);
  setCheckedRevision(before);
  setResults([...rows.values()]);setProgress(rows.size);
  for(const cert of chosen){
   if(rows.has(cert.id))continue;
   checkCancelled();
   try{
    const {inspected,preview}=await inspectOne(cert);
    rows.set(cert.id,{id:cert.id,ok:true,message:'جاهزة للطباعة',item:inspected??undefined,preview});
   }catch(e){rows.set(cert.id,{id:cert.id,ok:false,message:message(e)});}
   setResults([...rows.values()]);setProgress(rows.size);
  }
  checkCancelled();
  const ordered=chosen.map(c=>rows.get(c.id)!);
  if(ordered.some(r=>!r.ok))throw Error('عالج الشهادات غير الجاهزة أولًا');
  if(before){
   const items=ordered.flatMap(row=>row.item?[row.item]:[]);
   if(items.length!==chosen.length||await revision()!==before)throw Error('تغيرت المصادر أثناء الفحص؛ أعد الفحص');
   const pages=ordered.flatMap(row=>row.preview?[row.preview]:[]);
   if(pages.length!==items.length)throw Error('معاينة المسودات غير مكتملة');
   const pdf=await draftReviewPdf(pages);
   checkCancelled();
   setResults(ordered.map(({id,message,ok})=>({id,message,ok})));
   setReviewIndex(0);
   setPlan({revision:before,items,pdf,pages});
  }
 });
 const approve=()=>run('approve',async()=>{
  if(!plan||!confirmed||!canApprove||plan.items.length!==chosen.length||plan.items.some((item,i)=>item.certificateId!==chosen[i].id))throw Error('أعد الفحص والتأكيد');
  const approvedPlan=plan;setPlan(null);setConfirmed(false);
  try{
   const result=await certificateBatch({action:'approve',certificateId:chosen[0].id,revision:approvedPlan.revision,items:approvedPlan.items});
   const ids=result.finalized||[];
   if(ids.length!==chosen.length||chosen.some(c=>!ids.includes(c.id)))throw Error('تعذر تأكيد النتيجة؛ حدّث القائمة');
   setProgress(chosen.length);approvedSelection.current=[...ids];
   onChanged();setAttempt(v=>v+1);
  }catch(e){onChanged();throw Error('لم يتم تأكيد الاعتماد. حدّث القائمة قبل أي إعادة محاولة. '+message(e));}
 });
 const exportFiles=(zip:boolean)=>run('export',async()=>{
  setReadyFile(null);
  if(!allFinal)throw Error('اختر الشهادات النهائية فقط للتصدير');
  const combined=zip?null:await PDFDocument.create(),files:{name:string;bytes:Uint8Array}[]=[];
  const mobile=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const maxBytes=mobile?80_000_000:250_000_000;
  let total=0;
  for(const cert of chosen){
   checkCancelled();const {png}=await inspectOne(cert,true);checkCancelled();
   if(!png)throw Error('تعذر التقاط الشهادة');
   // Conservative bound avoids excessive memory on mobile devices.
   total+=png.length;if(total>maxBytes)throw Error('حجم الدفعة كبير؛ قسّم الاختيار');
   if(combined){
    if(typeof png==='string')await addA4Page(combined,png);
    else{
     const source=await PDFDocument.load(png);
     const [page]=await combined.copyPages(source,[0]);combined.addPage(page);
    }
   }else{
    let bytes:Uint8Array;
    if(typeof png==='string'){const pdf=await PDFDocument.create();await addA4Page(pdf,png);bytes=await pdf.save()}
    else bytes=png;
    files.push({name:safePdfName(String(files.length+1).padStart(3,'0')+'-'+cert.studentName+'-'+cert.rawi+(cert.ashrIssuer?'':'-'+cert.registrationNumber),cert.ashrIssuer?'ashr':cert.id,false),bytes});
   }
   setProgress(p=>p+1);
  }
  checkCancelled();
  const file=combined?{bytes:await combined.save(),name:vector?'asaneed-vector.pdf':'asaneed-image.pdf',type:'application/pdf'}:{bytes:makePdfZip(files),name:vector?'asaneed-vector.zip':'asaneed-image.zip',type:'application/zip'};
  checkCancelled();setReadyFile(file);
 });
 return <section dir="rtl" className="space-y-4 rounded-xl border bg-card p-4">
  <div className="flex flex-wrap gap-2 justify-between items-center"><h2 className="font-bold text-lg">إدارة الشهادات الجماعية</h2><Button disabled={!!busy} variant="outline" onClick={onClose}>رجوع</Button></div>
  <p className="text-sm text-muted-foreground">اختر الشهادات من نتائج التصفية. الفحص يعيد قراءة السند الحالي دون تغيير بيانات الشهادة.</p>
  {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
  {!readOnly&&filters.status!=='draft'&&<label className="flex items-center gap-2"><input className="bulk-check" type="checkbox" disabled={loading||!!busy} checked={includeAshr} onChange={e=>{setIncludeAshr(e.target.checked);setReading('all');setRoute('all');resetPlan();retainSelection.current=selected.filter(id=>!id.startsWith('ashr:'));}}/>إظهار إجازات العشر المعتمدة للاختيار ضمن PDF وZIP</label>}
  {loading?<p role="status">جارٍ تحميل جميع الصفحات…</p>:<>
   <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
    <label>الطالب<select disabled={!!busy} className="block w-full rounded border bg-background p-2" value={student} onChange={e=>setStudent(e.target.value)}><option value="all">الكل</option>{students.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label>الرواية<select disabled={!!busy} className="block w-full rounded border bg-background p-2" value={reading} onChange={e=>setReading(e.target.value)}><option value="all">الكل</option>{readings.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label>القراءة والطريق<select disabled={!!busy} className="block w-full rounded border bg-background p-2" value={route} onChange={e=>setRoute(e.target.value)}><option value="all">الكل</option>{routes.map(name=><option key={name}>{name}</option>)}</select></label>
      <label>الشيخ<select disabled={!!busy} className="block w-full rounded border bg-background p-2" value={issuer} onChange={e=>setIssuer(e.target.value)}><option value="all">الكل</option>{issuers.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
         </div>
   <div className="flex flex-wrap items-center gap-2"><Button disabled={!!busy} variant="outline" onClick={()=>changeSelection([...new Set([...selected,...visible.map(c=>c.id)])])}>اختيار جميع النتائج الظاهرة</Button><Button disabled={!!busy} variant="outline" onClick={()=>changeSelection([])}>إلغاء الاختيار</Button><Button disabled={!!busy} variant="outline" onClick={()=>setAttempt(v=>v+1)}>{retryCount?'إعادة تحميل القائمة كاملة':'تحديث القائمة'}</Button><span>المختارة {chosen.length} · الظاهرة {visible.length} · حد الدفعة {MAX_BATCH}</span></div>
   <div className="max-h-96 overflow-auto divide-y border rounded-md">{visible.map(c=><label key={c.id} style={{marginTop:0}} className="flex gap-2 items-start p-2 cursor-pointer"><input type="checkbox" className="bulk-check" checked={selected.includes(c.id)} disabled={!!busy} onChange={e=>changeSelection(e.target.checked?[...selected,c.id]:selected.filter(id=>id!==c.id))}/><span className="min-w-0 flex-1 space-y-1"><span className="flex flex-wrap gap-x-4 gap-y-1"><span className="font-medium">{c.studentName}</span><span dir="ltr">{c.ashrIssuer?'العشر':c.registrationNumber}</span></span><span className="block whitespace-normal break-words">{c.qiraahName}</span><small className="block text-muted-foreground">{c.shaykhName} · {c.publicationStatus==='draft'?'مسودة':'نهائية'}</small></span><span className={results.find(r=>r.id===c.id)?.ok?'text-primary font-medium':'text-destructive'}>{results.find(r=>r.id===c.id)?.message}</span></label>)}</div>
   <div className="flex gap-2 flex-wrap">
    {allFinal&&<label>صيغة التصدير <select className="rounded border bg-background p-2" value={vector?'vector':'image'} disabled={!!busy} onChange={e=>{setVector(e.target.value==='vector');setReadyFile(null)}}><option value="vector">PDF متجه للطباعة</option><option value="image">PDF مصوّر بدقة عالية</option></select></label>}
    {allFinal&&<p className="w-full text-sm text-muted-foreground">يمكنك التصدير مباشرةً. يُفحص كل سند تلقائيًا أثناء إنشاء الملف.</p>}
    <Button disabled={!!busy||!chosen.length} onClick={preflight}>{retryCount&&!busy&&(canApprove||allFinal)?'إعادة فحص الشهادات غير الجاهزة ('+retryCount+')':'فحص جاهزية الطباعة'}</Button>
    <Button disabled={!!busy||!allFinal} variant="outline" onClick={()=>exportFiles(false)}>PDF موحد</Button>
    <Button disabled={!!busy||!allFinal} variant="outline" onClick={()=>exportFiles(true)}>ملفات PDF منفصلة (ZIP)</Button>
   </div>
   {readyFile&&<div className="border rounded-md p-3 space-y-2"><p>{readyFile.name}</p><Button disabled={!!busy} onClick={()=>void shareBatchFile(readyFile.bytes,readyFile.name,readyFile.type).catch(e=>setError(message(e)))}>حفظ أو مشاركة الملف</Button><Button disabled={!!busy} variant="outline" onClick={()=>saveBatchFile(readyFile.bytes,readyFile.name,readyFile.type)}>تنزيل الملف</Button></div>}
   {plan&&reviewUrl&&<div className="bulk-review rounded-xl border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-3 p-4">
     <div><h3 className="font-semibold text-primary">معاينة المسودات قبل الاعتماد</h3>
      <p className="text-sm text-muted-foreground">اجتازت {chosen.length} شهادة الفحص. راجع جميع الصفحات قبل الاعتماد.</p></div>
     <div className="flex flex-wrap gap-2 text-sm">
      <a href={reviewUrl} target="_blank" rel="noopener noreferrer">فتح المعاينة في تبويب جديد</a>
      <a href={reviewUrl} download="asaneed-drafts.pdf">تنزيل معاينة PDF</a>
     </div>
    </div>
    <div className="bulk-pages border-y p-3">
     <nav aria-label="صفحات المسودات" className="flex flex-wrap items-center justify-center gap-2 mb-3">
      <Button size="sm" variant="outline" disabled={!reviewIndex} onClick={()=>setReviewIndex(i=>i-1)}>السابق</Button>
      <select aria-label="صفحة المعاينة" value={reviewIndex} onChange={e=>setReviewIndex(Number(e.target.value))}>
       {chosen.map((c,i)=><option key={c.id} value={i}>{i+1} من {chosen.length} · {'\u2066'+c.registrationNumber+'\u2069'} · {c.studentName}</option>)}
      </select>
      <Button size="sm" variant="outline" disabled={reviewIndex===chosen.length-1} onClick={()=>setReviewIndex(i=>i+1)}>التالي</Button>
     </nav>
     <img className="block mx-auto w-full shadow-sm" style={{maxWidth:'1100px'}} src={plan.pages[reviewIndex]} alt={'معاينة المسودة '+(reviewIndex+1)+' من '+chosen.length}/>
    </div>
    <div className="bulk-confirm flex flex-wrap items-center justify-between gap-4 p-4">
     <div>
      <label><input className="bulk-check" type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
       <span>أؤكد اعتماد {chosen.length} شهادة نهائيًا</span></label>
      <p className="mt-1 text-xs text-muted-foreground">بعد الاعتماد لا يمكن تعديل النص أو التنسيق.</p>
     </div>
     <Button disabled={!!busy||!confirmed} onClick={approve}>اعتماد نهائي جماعي</Button>
    </div>
   </div>}
   {busy&&<div className="bulk-progress rounded-xl border p-4 space-y-3">
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-sm">
     <span className="font-semibold">{taskLabel}</span>
     <span className="tabular-nums">{progress} من {chosen.length} <strong className="ms-2 text-primary" dir="ltr">{percent}%</strong></span>
    </div>
    <div className="bulk-progress-track" role="progressbar" aria-label={taskLabel} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={chosen.length}>
     <div style={{width:percent+'%'}}/>
    </div>
    {busy!=='approve'&&<div className="flex flex-wrap items-center justify-between gap-2">
     <span className="text-xs text-muted-foreground">{busy==='preflight'?'يمكنك الانتقال إلى تبويب آخر أثناء الفحص. اترك هذه الصفحة مفتوحة.':''}</span>
     <Button size="sm" variant="outline" onClick={()=>{cancel.current=true;}}>إلغاء العملية</Button>
    </div>}
   </div>}
   <p className="text-xs text-muted-foreground">يُحفظ النص في النسخة المتجهة كمسارات ثابتة للحفاظ على التشكيل، ولا يمكن تحديده.</p>
  </>}
  {active&&<div className="no-print" aria-hidden="true" style={{position:'fixed',left:-16000,top:0,width:1400,pointerEvents:'none'}}><CertificatePrint key={active.id} batchControl={control} batchDecision={permissions.current.get(active.id)} readOnly cert={active} sanad={active.snapshotChain?{id:active.sanadId,title:'',qiraahName:'',shaykhId:active.shaykhId,chain:active.snapshotChain}:data.asaneed.find(s=>s.id===active.sanadId)} shaykhName={active.shaykhName} onClose={noOp} onFinalized={noOp}/></div>}
 </section>;
}
