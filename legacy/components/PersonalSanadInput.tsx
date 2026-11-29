import {verifiedOnwardSources,type OnwardContext} from '../lib/verifiedOnwardSources';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '@project/components/ui/tabs';
import SanadPathView from './SanadPathView';
import BranchPersonCard from './BranchPersonCard';
import {arabicDigits} from '../lib/arabicDigits';
import {automaticSharedBridgeId,composeReferencedPersonalSanad,recoverSharedBridgePrefix,savedSharedBridgeDiagram} from '../lib/sharedBridge';
import SavedRouteGraph from './SavedRouteGraph';
import {prepareSavedSanadPeople,type PreparedSanadPeople} from '../lib/preparedSanadPeople';
import {UBAYDI_BRIDGE_TITLE} from '../lib/builderPrefix';
import {useEffect,useRef,useState} from 'react';
import {Button} from '@project/components/ui/button';
import BuilderPrefixInput from './BuilderPrefixInput';
import type {BuilderLibrary} from '../lib/bookBuilder';
import {resolveBuilderPrefix,savedPrefixSelection} from '../lib/builderPrefix';
import {workspaceHeaders} from '../lib/workspaceSelection';
/** Direct personal-sanad entry: saved narrator identities and a reviewed meeting point; existing prose stays readable. */
export default function PersonalSanadInput({value,personIds=[],complete=false,preparation:initialPreparation,onApply,onPendingChange,onEditingChange,routeId,issuer,onwardContext,personalPrefix,continuationId,saveContinuation=false,readOnly=false,initialEditing,adoptLabel} :{onwardContext?:OnwardContext;personalPrefix?:{text:string;ids:string[]};continuationId?:string|null;saveContinuation?:boolean;issuer?:{id:string;name:string};readOnly?:boolean;initialEditing?:boolean;adoptLabel?:string;routeId?:string;value:string;preparation?:PreparedSanadPeople|null;personIds?:string[];complete?:boolean;onApply:(text:string,ids:string[],junction:'jazari',continuationId?:string|null)=>void;onPendingChange?:(pending:boolean)=>void;onEditingChange?:(editing:boolean)=>void}){
 const [editing,setEditing]=useState(!readOnly&&(initialEditing??(!value&&!personIds.length&&!initialPreparation)));
 const [preparation,setPreparation]=useState(initialPreparation);
 const [library,setLibrary]=useState<BuilderLibrary|null>(null),[error,setError]=useState(''),[draft,setDraft]=useState(value),[selected,setSelected]=useState(''),[pending,setPending]=useState(false),[revision,setRevision]=useState(0);
 const preselected=useRef(false);
 const markPending=(next:boolean)=>{setPending(next);onPendingChange?.(next);};
 useEffect(()=>{if(!pending)return;const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[pending]);
 const load=async()=>{setError('');try{const response=await fetch('/api/book-builder',{headers:workspaceHeaders()});const data=await response.json();if(!response.ok)throw Error(data.error||'تعذر تحميل الرواة');setLibrary(data);}catch(e){setError(e instanceof Error?e.message:'تعذر تحميل الرواة');}};
 useEffect(()=>{void load();},[]);
 useEffect(()=>{onEditingChange?.(editing);if(editing&&preparation&&!preparation.reviewed)markPending(true);},[editing]);
 useEffect(()=>{if(library&&!complete&&!preselected.current&&(preparation||personIds.length)){preselected.current=true;const saved=savedPrefixSelection(value,personIds,library.people,library.prefixContinuations);const storedChoice=continuationId&&library.prefixContinuations?.find(option=>option.id.startsWith('shared-bridge:'+continuationId+':')&&option.anchorName===library.people.find(person=>person.id===personIds.at(-1))?.name);
  if(storedChoice){setSelected(storedChoice.id);return;}
  if(saved){
   setSelected(saved);
   const continuation=library.prefixContinuations?.find(c=>c.id===saved);
   const body=continuation?.body.trim();
   if(!preparation&&value.includes('(ح)')){
    const text=body&&value.trim().endsWith(body)?value.trim().slice(0,-body.length).replace(/[،\s]+$/u,''):value;
    const reopened=prepareSavedSanadPeople(text,true,'end');
    if(reopened?.tokens.length===personIds.length)setPreparation(reopened);
   }
   return;
  }if(preparation){const bridges=library.prefixContinuations?.filter(c=>c.title===UBAYDI_BRIDGE_TITLE)||[];if(bridges.length===1)setSelected(bridges[0].id);}}},[library,complete,preparation]);
 const context={...onwardContext,routeId};
 const onward=library?verifiedOnwardSources(library,context):[];
 const onwardIds=saveContinuation&&!complete?new Set(onward.flatMap(source=>source.routes.flatMap(path=>path.slice(0,-1).map(node=>node.id)))):undefined;
 const [viewSource,setViewSource]=useState<string|null>(null);
 const selectedSource=viewSource??continuationId??'';
 const resolved=savedSharedBridgeDiagram(personalPrefix?.text??value,personalPrefix?.ids??personIds,onward,initialPreparation,issuer,selectedSource||undefined,context);
 const diagram=resolved?.diagram;
 let generatedComplete='';
 if(diagram&&!editing){try{generatedComplete=composeReferencedPersonalSanad(personalPrefix?.text??value,personalPrefix?.ids??personIds,onward,diagram.sourceId,true);}catch{/* A diagram alone is not sufficient to generate reviewed prose. */}}
 const meetingId=(personalPrefix?.ids??personIds).at(-1);
 const meeting=library?.people.find(person=>person.id===meetingId&&!person.archived);
 const recovered=issuer&&library?recoverSharedBridgePrefix(personalPrefix?.text??value,personalPrefix?.ids??personIds,(library.sharedBridgeGraphs??[]).map(bridge=>bridge.source)):null;
 const savedBranch=personIds.length>0&&draft.includes('(ح)');
 const fullPreparation=savedBranch?prepareSavedSanadPeople(draft,true,'end'):null;
 const activePreparation=preparation||diagram?.preparation||recovered||(fullPreparation?.tokens.length===personIds.length?fullPreparation:null);
 const unresolvedBranch=savedBranch&&!activePreparation;
 const route=routeId?library?.chains.find(chain=>chain.id===routeId&&chain.kind==='route'&&!chain.archived):undefined;
 const apply=(text:string,ids:string[])=>{setError('');try{
  if(!complete&&saveContinuation){
   const explicit=selectedSource;
   if(explicit&&!savedSharedBridgeDiagram(text,ids,onward,undefined,undefined,explicit,context)?.diagram)throw Error('اختر تتمة معتمدة تطابق نقطة الالتقاء الحالية');
   const sourceId=explicit||automaticSharedBridgeId(text,ids,onward,context);
   onApply(text,ids,'jazari',sourceId);setDraft(text);markPending(false);return;
  }
  const composed=complete?text:resolveBuilderPrefix(text,library?.prefixContinuations,selected).text;if(complete&&composed.trim().length<100)throw Error('أكمل رواة السند إلى النبي ﷺ ثم اعتمد الترتيب');if(!complete&&(saveContinuation||diagram?.personalText===value.trim())&&composed!==text.trim())throw Error('اختر تتمة مشتركة معتمدة مرتبطة بهوية راوي نقطة الالتقاء لحفظها مستقلة عن السند الشخصي.');onApply(composed,ids,'jazari',saveContinuation?null:undefined);setDraft(composed);markPending(false);}catch(e){markPending(true);setError(e instanceof Error?e.message:'راجع نقطة الالتقاء');}};
 return <section className="space-y-3" aria-label="محرر السند الشخصي بالرواة" data-sanad-mode={editing?"edit":"view"}>{!readOnly&&<div className="flex justify-end"><Button type="button" variant="outline" onClick={()=>setEditing(v=>!v)}>{editing?"عرض السند":"تعديل السند"}</Button></div>}{saveContinuation&&(!complete||personalPrefix)&&<div className="rounded-md border px-3 py-2 text-sm">
  <strong>نقطة الالتقاء</strong>
  {meeting&&<p>{meeting.display_name||meeting.name}</p>}
  {editing&&(!!selectedSource||!!resolved?.options.length)&&<label className="block space-y-1">التتمة المعتمدة
   <select className="w-full rounded border bg-background p-2" value={selectedSource} onChange={event=>{setViewSource(event.target.value);markPending(true);}}>
    <option value="">اختيار تلقائي عند وجود تتمة واحدة</option>
    {selectedSource&&!resolved?.options.includes(selectedSource)&&<option value={selectedSource}>التتمة المحفوظة تحتاج مراجعة</option>}
    {resolved?.options.map((id,i)=><option key={id} value={id}>{onward.find(source=>source.source.id===id)?.source.title||'تتمة '+arabicDigits(i+1)}</option>)}
   </select>
  </label>}
  {editing&&<p className="text-muted-foreground">اختر راوي نقطة الالتقاء آخرَ راوٍ في السند الشخصي، ثم اعتمد ترتيب الرواة.</p>}
  {!editing&&!meeting&&<p className="text-muted-foreground">لم تُربط نقطة الالتقاء براوٍ محفوظ.</p>}
 </div>}{editing&&!complete&&!preparation&&draft&&!personIds.length&&<Button type="button" variant="outline" onClick={()=>{const prepared=prepareSavedSanadPeople(draft);if(!prepared){setError('راجع الرواة والفروع قبل إعداد هذا السند.');return;}setPreparation(prepared);markPending(true);setRevision(v=>v+1);}}>إعداد الرواة من السند السابق للمراجعة</Button>}{editing&&preparation&&<p className="text-sm text-muted-foreground">راجع الرواة والفروع حتى نقطة الالتقاء قبل التأكيد.</p>}{editing&&complete&&!preparation&&<p className="text-sm text-muted-foreground">هذا سند كامل: أدخل الرواة بالترتيب إلى النبي ﷺ. راجع السند قبل حفظه.</p>}{library?<>{issuer&&!editing?<Tabs defaultValue="personal" dir="rtl">
  <TabsList aria-label="نوع عرض السند" className="grid h-auto w-full grid-cols-2">
   <TabsTrigger value="personal" className="whitespace-normal">السند الشخصي</TabsTrigger>
   <TabsTrigger value="complete" className="whitespace-normal">السند المتصل الكامل</TabsTrigger>
  </TabsList>
  <TabsContent value="personal">
   {complete&&!personalPrefix?<p className="text-sm text-muted-foreground">لم يُحفظ حدّ السند الشخصي منفصلًا لهذا الطريق.</p>:<BuilderPrefixInput adoptLabel={adoptLabel} readOnly={!editing||unresolvedBranch} key={revision+'|'+Boolean(activePreparation)} value={diagram?.personalText??personalPrefix?.text??draft} library={library} preparation={personalPrefix?(diagram?.preparation??recovered??undefined):activePreparation} initialPersonIds={personalPrefix?.ids??(unresolvedBranch?[]:personIds)} onPendingChange={markPending} showJunction={!complete&&!saveContinuation} onwardIds={onwardIds} names={library.people.filter(p=>!p.archived).map(p=>p.name)} onPersonCreated={person=>setLibrary(v=>v?{...v,people:[...v.people.filter(p=>p.id!==person.id),person]}:v)} continuations={library.prefixContinuations} selectedId={selected} onSelect={id=>{setSelected(id);markPending(true);}} onChange={text=>{setDraft(text);markPending(true);}} onAssemble={apply} onCreated={source=>setLibrary(v=>v?{...v,prefixContinuations:[...(v.prefixContinuations||[]),source]}:v)}/>}
  </TabsContent>
  <TabsContent value="complete">{resolved&&resolved.options.length>1&&<div className="flex flex-wrap gap-2" aria-label="مصادر السند المحفوظة">{resolved.options.map((id,i)=><Button key={id} type="button" size="sm" variant="outline" aria-pressed={selectedSource===id} onClick={()=>setViewSource(id)}>{onward.find(item=>item.source.id===id)?.source.title??'مسار محفوظ '+arabicDigits(i+1)}</Button>)}</div>}{diagram?<><SanadPathView paths={diagram.paths} renderPerson={(id,positions)=><BranchPersonCard name={diagram.names[id]} number={positions[0]} badgeLabels={positions.map(arabicDigits)}/>}/>{generatedComplete?<details open className="rounded border p-3"><summary>النص المولّد من الرسم</summary><p data-generated-sanad="complete" className="whitespace-pre-wrap leading-loose">{generatedComplete}</p></details>:<p role="status" className="text-xs text-muted-foreground">تعذر توليد النص الكامل؛ راجع النص المحفوظ.</p>}<details className="rounded border p-3"><summary>النص المحفوظ سابقًا</summary><p className="whitespace-pre-wrap leading-loose">{value}</p></details></>:<><p className="text-sm text-muted-foreground">لا يمكن عرض السند الكامل حتى تتوفر تتمة مشتركة معتمدة تطابق هوية راوي نقطة الالتقاء.</p>{value&&<details open className="rounded border p-3"><summary>النص المحفوظ سابقًا</summary><p className="whitespace-pre-wrap leading-loose">{value}</p></details>}</>}</TabsContent>
 </Tabs>:<>{route&&<details open className="rounded-lg border p-3"><summary className="cursor-pointer text-sm">إسناد الكتاب والطريق من المكتبة</summary><SavedRouteGraph library={library} route={route}/></details>}<BuilderPrefixInput adoptLabel={adoptLabel} readOnly={!editing||unresolvedBranch} key={revision+'|'+Boolean(activePreparation)} value={draft} library={library} preparation={activePreparation} initialPersonIds={unresolvedBranch?[]:personIds} onPendingChange={markPending} showJunction={!complete&&!saveContinuation} onwardIds={onwardIds} names={library.people.filter(p=>!p.archived).map(p=>p.name)} onPersonCreated={person=>setLibrary(v=>v?{...v,people:[...v.people.filter(p=>p.id!==person.id),person]}:v)} continuations={library.prefixContinuations} selectedId={selected} onSelect={id=>{setSelected(id);markPending(true);}} onChange={text=>{setDraft(text);markPending(true);}} onAssemble={apply} onCreated={source=>setLibrary(v=>v?{...v,prefixContinuations:[...(v.prefixContinuations||[]),source]}:v)}/></>}
{editing&&pending&&value&&<Button type="button" variant="outline" size="sm" className="text-destructive hover:text-destructive" onClick={()=>{setDraft(value);setPreparation(initialPreparation);setSelected('');setError('');setRevision(v=>v+1);markPending(false);}}>إلغاء بناء الرواة واستخدام السند المحفوظ</Button>}</>:!error?<p role="status">جارٍ تحميل محرر الرواة…</p>:<Button type="button" variant="outline" onClick={load}>إعادة تحميل الرواة</Button>}{editing&&error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</section>;
}
