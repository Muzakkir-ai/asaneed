import type {Locale} from '../../lib/i18n';
import {mutunLabel} from '../lib/mutunLabels';
import {useEffect,useState} from 'react';
import {Button} from '@project/components/ui/button';
import {Input} from '@project/components/ui/input';
import {mutoonTemplates} from '../lib/api';
import {matchesArabic} from '../lib/arabicSearch';
import MatnFormatting,{MatnPreview,parseMatnFormat,type MatnFormat} from './MatnFormatting';
import EditorPage from './EditorPage';

const types={introduction:'مقدمة',conclusion:'خاتمة',wording:'كلمات الإجازة'};
type Kind=keyof typeof types;
type Template=Awaited<ReturnType<typeof mutoonTemplates>>['templates'][number];
type Usage=NonNullable<Awaited<ReturnType<typeof mutoonTemplates>>['usage']>;
type Draft={id?:string;revision?:string;shared:boolean;reusable:boolean;name:string;kind:Kind;body:string;status:'draft'|'published'|'archived'};
const fresh=(shared:boolean):Draft=>({name:'',kind:'introduction',body:'',shared,reusable:false,status:shared?'draft':'published'});
const usageLabels:Record<keyof Usage,string>={personal:'أسانيدي',additional:'أسانيد الشيوخ الإضافيين',catalog:'الفهرس',drafts:'المسودات',historical:'الشهادات النهائية'};

export default function MatnTemplateLibrary({shared=false,readOnly=false,locale='ar'}:{shared?:boolean;readOnly?:boolean;locale?:Locale}){
 const tx=(label:string)=>mutunLabel(locale,label);
 const [rows,setRows]=useState<Template[]>([]),[query,setQuery]=useState(''),[filter,setFilter]=useState('');
 const [draft,setDraft]=useState<Draft|null>(null),[formats,setFormats]=useState<MatnFormat[]>([]);
 const [selected,setSelected]=useState<Template|null>(null),[usage,setUsage]=useState<Usage>(),[failure,setFailure]=useState(''),[busy,setBusy]=useState(true);
 const load=async()=>{setFailure('');setBusy(true);try{setRows((await mutoonTemplates({action:'list',shared,library:true})).templates);}
  catch(e){setFailure(e instanceof Error?e.message:'تعذر التحميل');}finally{setBusy(false);}};
 useEffect(()=>{void load();},[shared]);
 useEffect(()=>{let active=true;setUsage(undefined);
  if(selected)void mutoonTemplates({action:'usage',id:selected.id}).then(r=>{if(active)setUsage(r.usage);}).catch(()=>{if(active)setFailure('تعذر تحميل مواضع الاستخدام');});
  return()=>{active=false;};},[selected]);
 const edit=(row?:Template,copy=false)=>{
  setFailure('');setSelected(row??null);setFormats(parseMatnFormat(row?.formatting??'[]'));
  setDraft(row?{id:copy?undefined:row.id,revision:copy?undefined:row.revision,name:row.name+(copy?' (نسخة)':''),kind:row.kind as Kind,body:row.body,
   shared:!copy&&row.shared,reusable:!copy&&row.reusable,status:copy?'draft':row.status as Draft['status']}:fresh(shared));
 };
 const save=async()=>{if(!draft)return false;setFailure('');setBusy(true);try{
  await mutoonTemplates({action:'save',...draft,expectedUsage:usage,formatting:JSON.stringify(formats)});setDraft(null);setSelected(null);await load();return true;
 }catch(e){setFailure(e instanceof Error?e.message:'تعذر حفظ النموذج');return false;}finally{setBusy(false);}};
 const dependencies=usage&&<dl className="flex flex-wrap gap-3 text-xs">{Object.entries(usageLabels).map(([k,label])=><div key={k}><dt>{tx(label)}</dt><dd>{usage[k as keyof Usage]}</dd></div>)}</dl>;
 const preview=(body:string,kind:string,spans:MatnFormat[])=><MatnPreview sanad="" bookName="متن تجريبي" studentName="طالب المثال" teacherName="شيخ المثال" bare
  intro={kind==='introduction'?body:''} introFormats={kind==='introduction'?spans:[]} end={kind==='conclusion'?body:''} endFormats={kind==='conclusion'?spans:[]}
  wording={kind==='wording'?body:''} formats={kind==='wording'?spans.map(f=>({...f,target:'wording'})):[]}/>;
 if(draft)return <EditorPage title={tx(draft.id?'تعديل النموذج':'إضافة نموذج')} context="المتون / نماذج المقدمات والخواتيم" backLabel={tx('العودة إلى النماذج')}
  onBack={()=>{setDraft(null);setSelected(null);}} onSave={save} busy={busy} saveLabel={tx('حفظ النموذج')} saveDisabled={!draft.name.trim()||!draft.body.trim()||!!draft.id&&!usage} dirtyKey={JSON.stringify([draft,formats])}>
  <div dir="rtl" className="min-w-0 space-y-3">{failure&&<p role="alert">{failure}</p>}
   <label>{tx('اسم النموذج')}<Input value={draft.name} maxLength={150} onChange={e=>setDraft({...draft,name:e.target.value})}/></label>
   <div className="flex flex-wrap gap-3"><label>{tx('النوع')}<select aria-label={tx('النوع')} disabled={!!draft.id} value={draft.kind} onChange={e=>setDraft({...draft,kind:e.target.value as Kind})}>{Object.entries(types).map(([k,v])=><option key={k} value={k}>{tx(v)}</option>)}</select></label>
   <label>{tx('الحالة')}<select aria-label={tx('الحالة')} value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value as Draft['status']})}><option value="draft">{tx('مسودة')}</option><option value="published">{tx('متاح للاستخدام')}</option><option value="archived">{tx('مؤرشف')}</option></select></label>
   {!draft.shared&&<label><input type="checkbox" checked={draft.reusable} onChange={e=>setDraft({...draft,reusable:e.target.checked})}/>{tx('إتاحة النموذج للمجيزين')}</label>}</div>
   {draft.id&&dependencies}
   <MatnFormatting label={tx('نص النموذج')} sanad={draft.body} formats={formats} onChange={body=>setDraft({...draft,body})} onFormatsChange={setFormats}/>
   <details><summary>{tx('معاينة بأسماء تجريبية')}</summary>{preview(draft.body,draft.kind,formats)}</details>
  </div></EditorPage>;
 const visible=rows.filter(r=>(!filter||r.kind===filter)&&matchesArabic(r.name+' '+r.body,query));
 return <section dir={locale==='en'?'ltr':'rtl'} className="min-w-0 space-y-3"><h2 className="text-lg font-bold">{tx('نماذج المقدمات والخواتيم')}</h2>
  <div className="flex flex-wrap items-center gap-2"><Input aria-label={tx('بحث في النماذج')} className="min-w-0 sm:max-w-xs" placeholder={tx('بحث في النماذج')} value={query} onChange={e=>setQuery(e.target.value)}/>
   <select aria-label={tx('نوع النموذج')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{tx('كل الأنواع')}</option>{Object.entries(types).map(([k,v])=><option key={k} value={k}>{tx(v)}</option>)}</select>
   {!readOnly&&<Button size="sm" onClick={()=>edit()}>{tx('إضافة نموذج')}</Button>}</div>
  {failure&&<div role="alert">{failure} <Button variant="outline" onClick={load}>{tx('إعادة المحاولة')}</Button></div>}
  {busy?<p role="status">{tx('جارٍ التحميل…')}</p>:!visible.length&&!failure&&<p>{tx('لا توجد نماذج مطابقة.')}</p>}
  {visible.map(r=><article key={r.id} className="min-w-0 space-y-1 rounded-lg border p-3">
   <h3 className="break-words font-semibold">{r.name}</h3><small>{tx(types[r.kind as Kind])} · {tx(r.shared?'مشترك إداري':r.reusable?'متاح للمجيزين':'شخصي')} · {tx(r.status==='published'?'معتمد':r.status==='archived'?'مؤرشف':'مسودة')}</small>
   <p dir="rtl" className="line-clamp-2 break-words text-sm text-muted-foreground">{r.body}</p>
   <div className="flex flex-wrap gap-1"><Button size="sm" variant="outline" onClick={()=>setSelected(selected?.id===r.id?null:r)}>{tx('معاينة واستخدام')}</Button>
   {!readOnly&&<><Button size="sm" variant="outline" onClick={()=>edit(r,true)}>{tx('نسخ إلى مكتبتي')}</Button>{r.editable&&<Button size="sm" variant="outline" onClick={()=>edit(r)}>{tx('تعديل')}</Button>}</>}</div>
   {selected?.id===r.id&&<div className="space-y-2">{dependencies}{preview(r.body,r.kind,parseMatnFormat(r.formatting))}</div>}
  </article>)}</section>;
}
