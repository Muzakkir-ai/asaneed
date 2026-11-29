import {useState} from 'react';
import {arabicDigits} from '../lib/arabicDigits';
import {CONSISTENCY_CATEGORIES,groupConsistencyIssues,type ConsistencyCategory,type ConsistencyEntry,type auditSanadConsistency} from '../lib/sanadConsistency';
type Report=ReturnType<typeof auditSanadConsistency>;
const stateLabel={error:'خطأ في المراجع',review:'يحتاج مراجعة',consistent:'لا تعارض مكتشف'};
const severityLabel={error:'خطأ',review:'مراجعة',info:'معلومة'};
const categoryLabel:Record<ConsistencyCategory,string>={integrity:'سلامة المراجع',names:'الأسماء وترتيبها',snapshots:'النسخ النصية المحفوظة',branches:'الفروع والتحويل',aliases:'الأسماء البديلة المحفوظة',boundaries:'اتصال المؤلف',kubra:'مصادر العشر الكبرى',completion:'اكتمال السند واعتماده',other:'ملاحظات أخرى'};
export default function SanadConsistencyPanel({report,onRefresh}:{report:Report;onRefresh:()=>void}){
 const [filter,setFilter]=useState<'all'|'error'|'review'|'consistent'>('all');
 const [kind,setKind]=useState<'route'|'linked'>('route');
 const [category,setCategory]=useState<'all'|ConsistencyCategory>('all');
 const entries=kind==='route'?report.routes:report.linked;
 const grouped=entries.map(entry=>({entry,groups:groupConsistencyIssues(entry)}));
 const visible=grouped.filter(({entry,groups})=>(filter==='all'||entry.status===filter)&&(category==='all'||groups.some(g=>g.category===category)));
 const counts=(status:ConsistencyEntry['status'])=>entries.filter(e=>e.status===status).length;
 const categoryCount=(c:ConsistencyCategory)=>grouped.filter(e=>e.groups.some(g=>g.category===c)).length;
 return <section dir="rtl" className="my-3 min-w-0 space-y-3 rounded-lg border p-3" aria-label="فحص اتساق الأسانيد">
  <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">فحص اتساق الأسانيد تلقائيًا</h3><button type="button" onClick={onRefresh} className="rounded border px-3 py-1 text-sm">إعادة الفحص</button></div>
  <p className="text-xs text-muted-foreground">فحص آلي للهوية والمراجع وترتيب الأسماء؛ لا يثبت اتصال السند ولا يغير النصوص أو يعتمدها. النسخة القديمة ليست خطأ بحد ذاتها.</p>
  <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={kind==='route'} className="rounded border px-2 py-1 text-sm aria-pressed:bg-muted" onClick={()=>{setKind('route');setCategory('all');setFilter('all');}}>الطرق ({arabicDigits(report.routes.length)})</button><button type="button" aria-pressed={kind==='linked'} className="rounded border px-2 py-1 text-sm aria-pressed:bg-muted" onClick={()=>{setKind('linked');setCategory('all');setFilter('all');}}>النصوص المرتبطة ({arabicDigits(report.linked.length)})</button></div>
  <div className="grid gap-2 sm:grid-cols-3">{(['error','review','consistent'] as const).map(status=><button key={status} type="button" aria-pressed={filter===status} onClick={()=>setFilter(v=>v===status?'all':status)} className="min-w-0 rounded border p-2 text-start text-sm aria-pressed:bg-muted"><strong className="block text-lg">{arabicDigits(counts(status))}</strong>{stateLabel[status]}</button>)}</div>
  <label className="block text-xs">نوع الملاحظة<select className="mt-1 block w-full min-w-0 rounded border bg-background p-2 text-sm" value={category} onChange={e=>setCategory(e.target.value as 'all'|ConsistencyCategory)}><option value="all">جميع الملاحظات</option>{CONSISTENCY_CATEGORIES.map(c=><option key={c} value={c}>{categoryLabel[c]} ({arabicDigits(categoryCount(c))})</option>)}</select></label>
  <p className="text-xs text-muted-foreground" role="status">النتائج: {arabicDigits(visible.length)} / {arabicDigits(entries.length)}. نصوص بلا مرجع طريق منظم: {arabicDigits(report.unlinked)} — لم تدخل في المقارنة الآلية.</p>
  {!visible.length&&<p className="text-sm text-muted-foreground">لا نتائج لهذا الاختيار.</p>}
  {visible.map(({entry:e,groups})=><details key={e.kind+':'+e.id} className="min-w-0 rounded border p-2"><summary className="cursor-pointer break-words text-sm">{e.label||e.id} · {stateLabel[e.status]}</summary><p className="my-2 text-xs text-muted-foreground">{e.pathsChecked?<>المسارات المطابقة في ترتيب الأسماء: {arabicDigits(e.pathsMatched)} / {arabicDigits(e.pathsChecked)}</>:'لم تُفحص مسارات نصية في هذه المقارنة'}</p>{groups.filter(g=>category==='all'||g.category===category).map(g=><div key={g.category} data-consistency-category={g.category} className="my-2 min-w-0 rounded border p-2"><h4 className="mb-1 text-xs font-semibold">{categoryLabel[g.category]}</h4>{g.issues.map((issue,i)=><p key={i} className="my-1 break-words text-xs" data-consistency-code={issue.code}>{severityLabel[issue.severity]}: {issue.message}{issue.branch?' · الفرع '+arabicDigits(issue.branch):''}{issue.personName&&<span className="block font-medium">{issue.personName}</span>}{issue.personId&&<span className="block break-all text-muted-foreground" dir="ltr">{issue.personId}</span>}</p>)}</div>)}<p className="break-all text-xs text-muted-foreground" dir="ltr">{e.id}</p></details>)}
 </section>;
}
