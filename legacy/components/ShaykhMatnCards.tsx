import {useState} from 'react';
import {Input} from '@project/components/ui/input';
import {Button} from '@project/components/ui/button';
import {matchesArabic} from '../lib/arabicSearch';

type Holding={id?:string;catalogId?:string;name:string;category:string;label?:string;teacher?:string;archived?:boolean;sanadText?:string};
type Action=(index:number)=>void;

export default function ShaykhMatnCards({mutoon,onOpen,onArchive,onDuplicate,onMove}:{
 mutoon:Holding[];onOpen:Action;onArchive?:Action;onDuplicate?:Action;onMove?:Action
}){
 const [query,setQuery]=useState('');
 const groups=new Map<string,number[]>();
 mutoon.forEach((m,index)=>{
  if(!matchesArabic([m.name,m.label,m.teacher].join(' '),query))return;
  const key=m.catalogId||m.name;
  const group=groups.get(key);
  if(group)group.push(index);else groups.set(key,[index]);
 });
 return <div className="space-y-2"><Input aria-label="بحث في الأسانيد" value={query} onChange={e=>setQuery(e.target.value)} placeholder="بحث في الأسانيد"/>
 {Array.from(groups,([key,indices])=><details key={key} className="rounded-lg border p-3"><summary>{mutoon[indices[0]].name} · {indices.length} أسانيد</summary>
 {indices.map(index=>{const m=mutoon[index];return <div key={m.id||index} className="flex flex-wrap items-center gap-2 py-1">
 <Button type="button" size="sm" variant="outline" onClick={()=>onOpen(index)}>{m.label||m.sanadText?.slice(0,40)||m.name}</Button>
 <small>{m.archived?'مؤرشف':'نشط'}</small>
 {onDuplicate&&<Button size="sm" variant="ghost" onClick={()=>onDuplicate(index)}>نسخ</Button>}
 {onArchive&&<Button size="sm" variant="ghost" onClick={()=>onArchive(index)}>{m.archived?'تنشيط':'أرشفة'}</Button>}
 {onMove&&<Button size="sm" variant="ghost" onClick={()=>onMove(index)}>نقل إلى البداية</Button>}
 </div>})}</details>)}</div>;
}
