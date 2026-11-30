import {useId,useState,type ReactNode} from 'react';
import {arabicDigits} from '../lib/arabicDigits';
import NarratorLinkStatus from './NarratorLinkStatus';
import {useSanadNodePresentation} from './SanadNodePresentation';

/** The same narrator header is used for editable people and fixed endpoints. */
export default function BranchPersonCard({name,label,number,badgeLabels,secondaryNumbers,connected,controls,children,editorKey}:{name:string;label?:string;number:number|null;badgeLabels?:string[];secondaryNumbers?:number[];connected?:boolean;controls?:ReactNode;children?:ReactNode;editorKey?:string}){
 const presentation=useSanadNodePresentation();
 const actual=presentation?.labels||[];
 // Some older callers supply formatted numeric labels rather than positions.
 // Accept only numeric ordinals, never letter suffixes or identity markers.
 const fallback=(badgeLabels||[]).map(s=>s.replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))).filter(s=>/^\d+$/.test(s)).map(Number);
 const positions=[...new Set(actual.length?actual.map(p=>p.position):[number,...(secondaryNumbers||[]),...fallback].filter((n):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0))].sort((a,b)=>a-b);
 const primary=positions.length?arabicDigits(positions[0]):'—';
 const secondary=positions.slice(1);
 const [expanded,setExpanded]=useState(false);
 const panel=useId();
 return <article id={editorKey?'personal-rawi-'+editorKey:undefined} data-personal-rawi={editorKey} className={`narrator-person-card min-w-0 rounded-lg border bg-background${secondary.length?' flex flex-col':''}`} dir="rtl">
  <div className="flex min-h-20 min-w-0 items-start gap-2 p-3">
   <span data-narrator-level={primary} aria-label={positions.length?'الموقع في السند: '+primary:'لم يحدد'} className="inline-flex min-h-8 min-w-8 shrink-0 flex-col items-center justify-center rounded-full border border-primary/30 bg-primary/10 px-1 text-sm font-bold text-primary">{primary}</span>
   <div className="min-w-0 flex-1">
    <p className="break-words text-sm font-medium leading-relaxed">{name||'اختر الراوي'}</p>
    {label&&<span className="block text-xs leading-relaxed text-primary">{label}</span>}
   </div>
   <div className="flex w-14 shrink-0 items-center justify-end gap-1">{connected!==undefined&&<NarratorLinkStatus connected={connected}/>} {controls}</div>
  </div>
  {!!secondary.length&&<div className="mt-auto px-2 pb-2">
   <button type="button" data-sanad-positions-toggle="" aria-expanded={expanded} aria-controls={panel} className="rounded border px-1.5 py-1 text-[10px] text-muted-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" onClick={()=>setExpanded(v=>!v)}>{expanded?'إخفاء المواضع الأخرى':'المواضع الأخرى'}</button>
   <div id={panel} hidden={!expanded} className={expanded?'mt-1 flex flex-wrap justify-end gap-1':'hidden'} aria-label="درجات الراوي الأخرى">
    {secondary.map(position=><span key={position} data-narrator-secondary-level="" aria-label={arabicDigits(position)} className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-0.5 text-[10px] leading-none text-muted-foreground">{arabicDigits(position)}</span>)}
   </div>
  </div>}
  {children}
 </article>;
}
