import type {CSSProperties,ReactNode} from 'react';
import {scopedPhraseRanges,type SectionFormatting} from '../lib/sanadFormatting';
import type {MatnFormat} from '../lib/matnRichText';
import {prophetChainRanges} from '../lib/prophetChainRanges';
import {readingClauseRanges} from '../lib/readingClauseRanges';
type Phrase=SectionFormatting['phrases'][number];
const color=(value:string,primary:string,secondary:string)=>value==='primary'?primary:value==='secondary'?secondary:'#303030';
/** Source boundaries produce inline runs; only explicit newlines produce paragraphs. */
export function renderRichSanadFlow(text:string,primary:string,secondary:string,phrases:Phrase[],renderPlain:(text:string)=>ReactNode,conclusionStyle?:CSSProperties,emphasizeProphet=false,readingHeading=''){
 const readingRanges=readingClauseRanges(text,readingHeading);
 const prophetRanges=emphasizeProphet?prophetChainRanges(text):[];
 const scoped=scopedPhraseRanges(text,phrases);
 const spans:{start:number;end:number;style:CSSProperties;layout?:MatnFormat}[]=[];
 for(const r of scoped){const p=phrases[r.index];spans.push({...r,style:{fontFamily:p.font,fontSize:`calc(${p.size*1.1}pt * var(--certificate-text-scale, 1))`,color:color(p.color,primary,secondary),...(readingRanges.length&&!phrases.some(p=>p.rich)&&p.font==='Sakkal Kitab'?{fontWeight:700,fontSynthesis:'none'}:{})}});
  for(const f of p.rich||[]){const mapped=scopedPhraseRanges(text,[{...p,text:f.text,start:(p.start||0)+f.start,end:(p.start||0)+f.end}])[0];if(!mapped)continue;spans.push({...mapped,layout:f,style:{fontFamily:f.font||(f.bold?'Sakkal Kitab':p.font),fontWeight:f.bold?700:400,fontSynthesis:'none',fontSize:`calc(${f.sizePt??p.size*1.1*(f.sizePercent||100)/100}pt * var(--certificate-text-scale, 1))`,color:f.color==='default'?color(p.color,primary,secondary):color(f.color,primary,secondary)}});}
 }
 const closingStart=text.lastIndexOf('هذا، وأوصيه');
 let offset=0;
 const lines=text.split('\n').flatMap(line=>{
  const start=offset;
  offset+=line.length+1;
  if(closingStart>start&&closingStart<start+line.length){
   const split=closingStart-start;
   return [{line:line.slice(0,split).trimEnd(),start},{line:line.slice(split),start:closingStart}];
  }
  return [{line,start}];
 });
 return lines.map(({line,start},index)=>{const end=start+line.length;// Blank separator lines already have paragraph spacing. Advance the source
  // offset above so scoped formatting still matches the frozen document.
  if(!line.trim())return null;
  const active=spans.filter(s=>s.start<end&&s.end>start);const prophet=prophetRanges.filter(s=>s.start<end&&s.end>start);const reading=readingRanges.filter(s=>s.start<end&&s.end>start);const points=[...new Set([start,end,...reading.flatMap(s=>[Math.max(start,s.start),Math.min(end,s.end)]),...active.flatMap(s=>[Math.max(start,s.start),Math.min(end,s.end)]),...prophet.flatMap(s=>[Math.max(start,s.start),Math.min(end,s.end)])])].sort((a,b)=>a-b);
  const content=points.slice(0,-1).map((a,i)=>{const b=points[i+1],marks=active.filter(s=>s.start<=a&&s.end>=b);const value=text.slice(a,b);const sacred=prophet.some(s=>s.start<=a&&s.end>=b);const readingClause=reading.some(s=>s.start<=a&&s.end>=b);const style=Object.assign({},...marks.map(s=>s.style),sacred?{color:primary,fontFamily:'Sakkal Kitab',fontWeight:700,fontSynthesis:'none'}:{},readingClause?{color:secondary,fontFamily:'Sakkal Kitab',fontWeight:700,fontSynthesis:'none',fontSize:'calc(10pt * var(--certificate-text-scale, 1))'}:{});return <span key={a} className={readingClause?'certificate-reading-clause':sacred?'certificate-prophet-chain':undefined} style={marks.length||sacred||readingClause?style:undefined}>{renderPlain(marks.length||readingClause?value.replace(/[\uE100-\uE10B]/gu,''):value)}</span>;});
  const layout=active.map(s=>s.layout).find(f=>f&&(f.alignment||f.center||f.lastLineAlignment||f.lineSpacing||f.paragraphSpacing!==undefined||f.firstLineIndent!==undefined||f.indent));
  const layoutStyle=layout?Object.fromEntries(Object.entries({'--certificate-alignment':layout.alignment||(layout.center?'center':undefined),'--certificate-last-alignment':layout.lastLineAlignment??(layout.alignment||layout.center?'auto':undefined),textAlign:layout.alignment||(layout.center?'center':undefined),textAlignLast:layout.lastLineAlignment??(layout.alignment||layout.center?'auto':undefined),lineHeight:layout.lineSpacing,marginBlockEnd:layout.paragraphSpacing===undefined?undefined:`${layout.paragraphSpacing}pt`,textIndent:layout.firstLineIndent===undefined?undefined:`${layout.firstLineIndent}mm`,paddingInlineStart:layout.indent?layout.indent*16:undefined}).filter(([,v])=>v!==undefined)):{};
  const closing=closingStart>=0&&end>closingStart;
  return <div key={index} className={closing?'certificate-conclusion':'certificate-sanad-paragraph'} style={{marginBlockEnd:'var(--certificate-paragraph-gap)',textIndent:'var(--certificate-first-indent)',textAlign:'var(--certificate-alignment, justify)' as CSSProperties['textAlign'],textAlignLast:'var(--certificate-last-alignment, right)' as CSSProperties['textAlignLast'],...(closing?{color:primary,textAlign:'center',...conclusionStyle}:{}),...layoutStyle}}>{content.length?content:<br/>}</div>;
 });
}
