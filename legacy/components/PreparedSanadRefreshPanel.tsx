import {useEffect,useRef,useState} from 'react';
import {RefreshCw,CheckCircle2,Archive,AlertTriangle} from 'lucide-react';
import {Button} from '@project/components/ui/button';
import {prepareIjazah,type PrepareIjazahOutputType} from '../lib/api';

type Row=NonNullable<PrepareIjazahOutputType['savedRefreshRows']>[number];
const labels={pending:'لم يُفحص',verified:'مطابق',historical:'تاريخي',review:'يحتاج مراجعة'} as const;
export default function PreparedSanadRefreshPanel({admin=false}:{admin?:boolean}){
 const [rows,setRows]=useState<Row[]>([]),[busy,setBusy]=useState<string|null>('list'),[error,setError]=useState('');
 const [issuer,setIssuer]=useState(admin?'mine':'all');
 const running=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;void run('list');return()=>{mounted.current=false;};},[]);
 async function run(action:'list'|'one'|'all',id?:string){
  if(running.current)return;
  running.current=true;setBusy(id||action);setError('');
  try{
   const result=await prepareIjazah({holdingId:'',savedRefresh:action,preparationId:id,refreshScope:admin&&(action==='list'||issuer!=='mine')?'admin':'personal',refreshIssuer:action==='list'||issuer==='mine'?'all':issuer});
   if(!result.savedRefreshRows)throw Error('تعذر تحميل الأسانيد المحضّرة');
   if(!mounted.current)return;
   setRows(old=>action!=='list'?old.map(r=>result.savedRefreshRows!.find(v=>v.id===r.id)||r):result.savedRefreshRows!);
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'تعذر التحقق من الأسانيد');}
  finally{running.current=false;if(mounted.current)setBusy(null);}
 }
 const issuers=[...new Map(rows.filter(r=>!r.isOwn).map(r=>[r.issuerKey||'',r.issuerName||'حساب محفوظ'])).entries()].filter(([key])=>key).sort((a,b)=>a[1].localeCompare(b[1],'ar'));
 const visible=rows.filter(r=>issuer==='mine'?r.isOwn:issuer==='all'||r.issuerKey===issuer);
 const verified=visible.filter(r=>r.state==='verified').length;
 const review=visible.filter(r=>r.state==='review').length;
 const historical=visible.filter(r=>r.state==='historical').length;
 return <section aria-labelledby="prepared-refresh-title" className="rounded-xl border bg-card p-3 sm:p-4 space-y-3">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div><h2 id="prepared-refresh-title" className="text-lg font-bold">الأسانيد المحضّرة</h2><p className="text-xs text-muted-foreground">التحقق من المصادر المعتمدة مع حفظ نصوص الأسانيد الأصلية.</p></div>
   <Button type="button" size="sm" disabled={busy!==null||!visible.length} onClick={()=>void run('all')}><RefreshCw aria-hidden="true" className={'h-4 w-4 me-1 '+(busy==='all'?'animate-spin':'')}/>تحديث الكل</Button>
  </div>
  {admin&&<label className="block text-sm space-y-1">المجيز<select aria-label="تصفية حسب المجيز" className="block w-full rounded-md border bg-background p-2" value={issuer} disabled={busy!==null} onChange={e=>setIssuer(e.target.value)}><option value="mine">أسانيدي فقط</option><option value="all">جميع المجيزين في هذه المساحة</option>{issuers.map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>}
  {busy&&<p role="status" className="text-xs text-muted-foreground">{busy==='list'?'جارٍ تحميل الأسانيد المحضّرة…':'جارٍ التحقق من المصادر…'}</p>}
  {error&&<div role="alert" className="space-y-2 text-sm text-destructive"><p>{error}</p><Button type="button" variant="outline" size="sm" disabled={busy!==null} onClick={()=>void run('list')}>إعادة تحميل القائمة</Button></div>}
  {!visible.length&&!busy&&!error&&<p className="text-sm text-muted-foreground">لا توجد أسانيد محضّرة في هذه المساحة بعد.</p>}
  {visible.length>0&&<><div role="status" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span>المجموع: {visible.length}</span><span>مطابق: {verified}</span><span>تاريخي: {historical}</span><span>يحتاج مراجعة: {review}</span><span>لم يُفحص: {visible.length-verified-historical-review}</span><span>المسودات المرتبطة: {visible.reduce((n,r)=>n+(r.draftCount||0),0)}</span></div>
   <div className="divide-y rounded-lg border">{visible.map(r=><div key={r.id} className="p-2.5 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <div className="min-w-0 flex-1"><div className="flex items-center gap-2 flex-wrap"><strong className="text-sm break-words">{r.label}</strong><span className="inline-flex items-center gap-1 text-xs text-muted-foreground">{r.state==='verified'?<CheckCircle2 className="h-3.5 w-3.5 text-green-600"/>:r.state==='historical'?<Archive className="h-3.5 w-3.5"/>:r.state==='review'?<AlertTriangle className="h-3.5 w-3.5 text-amber-600"/>:null}{labels[r.state]}</span></div><p className="text-xs break-words text-muted-foreground mt-0.5">{admin&&issuer!=='mine'&&<span>{r.issuerName} · </span>}{r.message} · المسودات: {r.draftCount||0}</p></div>
     <Button type="button" size="sm" variant="outline" disabled={busy!==null} aria-label={'تحديث السند: '+r.label} onClick={()=>void run('one',r.id)}><RefreshCw aria-hidden="true" className={'h-3.5 w-3.5 me-1 '+(busy===r.id?'animate-spin':'')}/>تحديث السند</Button>
    </div>
    {r.before!==undefined&&r.after!==undefined&&<details className="rounded border p-2 text-sm"><summary className="cursor-pointer font-medium">معاينة الفرق — لم يُحفظ</summary><div className="grid gap-2 sm:grid-cols-2 mt-2"><div><strong>النص السابق</strong><p className="whitespace-pre-wrap break-words max-h-64 overflow-auto">{r.before}</p></div><div><strong>النص المقترح</strong><p className="whitespace-pre-wrap break-words max-h-64 overflow-auto">{r.after}</p></div></div></details>}
   </div>)}</div></>}
  <p className="text-xs text-muted-foreground">لا يُنشئ التحديث شهادة أو سندًا جديدًا. تُحفظ النسخ التاريخية؛ وأي فرق يحتاج إلى اعتماد قبل تغيير النص.</p>
 </section>;
}
