import type {CSSProperties,ReactNode} from 'react';
import {fixedQiraatRanges,qiraatConclusionStart,qiraatLiteralRanges,qiraatScopedRange,type QiraatRange} from '../lib/qiraatPrintRanges';
import {sanadTitleRanges,scholarlyNameRanges} from '../lib/sanadTitleRanges';
import {ijazahWordingRanges} from '../lib/ijazahWordingRanges';
import type {SectionFormatting} from '../lib/sanadFormatting';

type Phrase=SectionFormatting['phrases'][number];
type Range={start:number;end:number;priority:number;className?:string;style?:CSSProperties;personal?:boolean;special?:boolean};
const jazari='إِمَامِ المُقرِئِينَ أَبِي الخَيرِ مُحَمَّدِ بنِ مُحَمَّدٍ الجَزَرِيِّ';
const bold=(color:string,font='Sakkal Kitab'):CSSProperties=>({fontFamily:font,fontWeight:700,fontSynthesis:'none',fontSize:'calc(10pt * var(--certificate-text-scale, 1))',color});
/** Qiraat v2 only. Legacy issued snapshots retain their original renderer.
 * The source stays untouched, including letters and vowel marks. */
export function renderQiraatCertificateBody({text,heading,teacher,student,primary,secondary,routeEmphasis,phrases,conclusionStyle,renderSpecial}:{
 text:string;heading:string;teacher:string;student:string;primary:string;secondary:string;routeEmphasis:{bookAuthor?:string;routeSource?:string;routeSources?:string[]};phrases:Phrase[];conclusionStyle:CSSProperties;renderSpecial:(value:string)=>ReactNode;
}):ReactNode{
 const ranges:Range[]=[];
 const color=(value:string)=>value==='primary'?primary:value==='secondary'?secondary:'#303030';
 const add=(rs:{start:number;end:number}[],style:CSSProperties,priority:number,className?:string)=>ranges.push(...rs.map(r=>({...r,style,priority,className})));
 for(const p of phrases){
  const hits=p.scope===undefined?qiraatLiteralRanges(text,p.text):p.start!==undefined&&p.end!==undefined?[qiraatScopedRange(text,p.scope,p.start,p.end,p.text)].filter((r):r is NonNullable<typeof r>=>r!==null):[];
  add(hits,{fontFamily:p.font,fontSize:'calc('+p.size*1.1+'pt * var(--certificate-text-scale, 1))',fontWeight:p.font==='Sakkal Kitab'?700:400,color:color(p.color)},10);
  if(p.scope!==undefined&&p.start!==undefined)for(const f of p.rich||[]){
   const r=qiraatScopedRange(text,p.scope,p.start+f.start,p.start+f.end,f.text);
   if(r)add([r],{fontFamily:f.font||(f.bold?'Sakkal Kitab':p.font),fontWeight:f.bold?700:400,fontSynthesis:'none',fontSize:'calc('+(f.sizePt??p.size*1.1*(f.sizePercent||100)/100)+'pt * var(--certificate-text-scale, 1))',color:color(f.color==='default'?p.color:f.color)},20);
  }
 }
 add([...sanadTitleRanges(text),...scholarlyNameRanges(text),...scholarlyNameRanges(text,[routeEmphasis.bookAuthor||'',jazari])],bold(primary),40,'certificate-aimma-name');
 add(scholarlyNameRanges(text,[...new Set([routeEmphasis.routeSource||'',...(routeEmphasis.routeSources||[])])]),bold(primary),45,'certificate-route-source');
 add(ijazahWordingRanges(text),bold(primary),50,'certificate-aimma-name');
 const fixed=(r:QiraatRange)=>{
  switch(r.kind){
   case 'reading': return {...r,priority:60,className:'certificate-emphasized-name',style:bold(secondary)};
   case 'prophet': return {...r,priority:70,className:'certificate-prophet-chain',style:bold(primary)};
   case 'routeNarrator': return {...r,priority:80,className:'certificate-route-narrator',style:bold(secondary,'KSA Regular')};
   case 'hadith': return {...r,priority:90,className:'certificate-hadith',style:bold(primary)};
   case 'personal': return {...r,priority:95,className:'certificate-personal-name',style:bold(primary),personal:true};
   case 'special': return {...r,priority:100,special:true};
   default:return {...r,priority:40,style:bold(primary)};
  }
 };
 ranges.push(...fixedQiraatRanges(text,heading).map(fixed));
 const format=(start:number,end:number)=>{
  const active=ranges.filter(r=>r.start<end&&r.end>start);
  const cuts=[...new Set([start,end,...active.flatMap(r=>[Math.max(start,r.start),Math.min(end,r.end)])])].sort((a,b)=>a-b);
  const runs:{start:number;end:number;winner?:Range}[]=[];
  for(let i=0;i<cuts.length-1;i++){
   const a=cuts[i],b=cuts[i+1],winner=active.filter(r=>r.start<=a&&r.end>=b).sort((x,y)=>y.priority-x.priority||(x.end-x.start)-(y.end-y.start))[0];
   const prev=runs.at(-1);if(prev&&prev.winner===winner)prev.end=b;else runs.push({start:a,end:b,winner});
  }
  return runs.map(({start:a,end:b,winner})=>{
   let value=text.slice(a,b);
   if(winner?.personal)value=value==='mujeez'?teacher:value==='mujaaz'?student:value;
   if(winner?.special)return <span key={a}>{renderSpecial(value)}</span>;
   return <span key={a} className={winner?.className} style={winner?.style}>{value}</span>;
  });
 };
 const closing=qiraatConclusionStart(text),bodyEnd=closing<0?text.length:closing;
 const result:ReactNode[]=[];let cursor=0;
 for(const m of text.slice(0,bodyEnd).matchAll(/\n\s*\n/gu)){
  if(m.index!>cursor)result.push(<div key={cursor} dir="rtl" className="certificate-sanad-paragraph">{format(cursor,m.index!)}</div>);
  cursor=m.index!+m[0].length;
 }
 if(cursor<bodyEnd)result.push(<div key={cursor} dir="rtl" className="certificate-sanad-paragraph">{format(cursor,bodyEnd)}</div>);
 if(closing>=0)result.push(<div key={closing} dir="rtl" className="certificate-conclusion" style={{...conclusionStyle,color:primary,textAlign:'justify',textAlignLast:'center'}}>{format(closing,text.length)}</div>);
 return result;
}
