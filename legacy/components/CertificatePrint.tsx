import {vectorPage} from '../lib/vectorPage';
import {shareBatchFile} from '../lib/bulkCertificateFiles';
import {sharafName,issuerLicense,inlineOpening,issuingName} from '../lib/issuerLicense';
import {certificatePersonalName} from '../lib/sakkalName';
import {currentLicenseText} from '../lib/ijazahWordingRanges';
import {zakaNisba} from '../lib/zakaNisba';
import {frameFor} from '../lib/certificateFrames';
import {useCertificateFrame} from './useCertificateFrame';
import {issuerWording} from '../lib/ansariWording';
import {footerArtwork} from '../lib/issuerFooterChoice';
import {studioBase} from '../lib/assetPaths';
import { QARI_ZAKA_SIGNATURE, QARI_ZAKA_SIGNATURE_BASE, readIssuerSignature } from '../lib/issuerSignature';
import PrintSafeIssuerArtwork,{type ArtworkStatus} from './PrintSafeIssuerArtwork';
import CertificateBorder from './CertificateBorder';
import {MatnHeadingControls} from './MatnHeadingControls';
import QiraatHeadingControls from './QiraatHeadingControls';
import type {QiraatHeadingSettings} from '../lib/qiraatHeadingSettings';
import {headingTextTopMm,matnArtwork,resolveMatnHeading,type MatnHeadingSettings} from '../lib/matnPresentation';
import {renderRichSanadFlow} from './RichSanadFlow';
import {scopedPhraseRanges} from '../lib/sanadFormatting';
import {MatnPreview} from './MatnFormatting';
import {sakkalPrintNodes} from '../lib/sakkalPrintNodes';
import CertificateViewport from './CertificateViewport';
import {certificateBalance} from '../lib/certificateBalance';
import {certificateFooterLift} from '../lib/certificateFooterLift';
import {measurePrintWarnings} from '../lib/visiblePrintBounds';
import type {Artwork} from '../lib/artworkCatalog';
import RegistrationNumber from './RegistrationNumber';
import { useEffect, useRef, useState, useImperativeHandle } from 'react';
import {captureBulkPage,captureDraftPage,previewDigest} from '../lib/bulkCertificateFiles';
import type {FinalizeCertificateInputType} from '../lib/api';
import {currentArtwork,currentArtworkBase,assetBase} from '../lib/assets';
import { exportCertificatePdf } from '../lib/exportPdf';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { MoveVertical, ArrowRight, Printer, Pencil, Eye, CheckCircle2 } from 'lucide-react';
import type { Cert, Data } from '../App';
import { arDate } from '../lib/date';
import {certificateDate} from '../lib/certificateDates';
import {routeVowels,vocalizeQariTitle} from '../lib/routeVowels';
import { vocalizeReadingLabel } from '../lib/vocalizedReading';
import CertificateHeading from './CertificateHeading';
import { sanadTitleRanges,scholarlyNameRanges,lightVocalizeTitle } from '../lib/sanadTitleRanges';
import CertificateQR from './CertificateQR';
import { prophetChainRanges } from '../lib/prophetChainRanges';
import {plainQiraat,qiraatLiteralRanges,qiraatProphetRanges,qiraatConclusionStart,qiraatReadingRanges} from '../lib/qiraatPrintRanges';
import { readingClauseRanges } from '../lib/readingClauseRanges';
import { ijazahWordingRanges } from '../lib/ijazahWordingRanges';
import { shaykhPrintProfile, certificatePrintAuthorization, certificateDraftPreview, certificateDraftFormatting, finalizeCertificate, type ShaykhPrintProfileOutputType } from '../lib/api';
import { toast } from 'sonner';
import {AlertDialog,AlertDialogAction,AlertDialogCancel,AlertDialogContent,AlertDialogDescription,AlertDialogFooter,AlertDialogHeader,AlertDialogTitle} from '@project/components/ui/alert-dialog';
type PrintProfile=ShaykhPrintProfileOutputType['profile'];
const blankPrintProfile:PrintProfile={footerLineStyles:'',scientificQualification:'',showScientificQualification:true,printedName:'',teachingRole:'',madrasaName:'',madrasaPlace:'',centerStampText:'',showTeachingRole:true,showMadrasaName:true,showMadrasaPlace:true};
// Each date separator and numeral is an independent justified item, rather
// than pushing one large date string away from its label.
function FooterDateRow({label,date,suffix}:{label:string;date:string;suffix:string}) {
  const parts=date.split(/\s*\/\s*/u);
  return <div className="certificate-date-row" dir="rtl">
    <span className="certificate-date-label">{label}</span>
    {parts.flatMap((part,i)=>i ? [<span key={`sep-${i}`} className="certificate-date-separator">/</span>,<span key={`part-${i}`} className="certificate-date-part" dir="rtl">{part}</span>] : [<span key={`part-${i}`} className="certificate-date-part" dir="rtl">{part}</span>])}
    <span className="certificate-date-suffix">{suffix}</span>
  </div>;
}
// Browsers pause animation frames when a tab is hidden. Batch measurements
// still need a layout pass, including when visibility changes mid-frame.
function scheduleLayout(callback:()=>void,batch:boolean){
  let timer:number|undefined;
  const cancel=()=>{cancelAnimationFrame(frame);window.clearTimeout(timer);};
  const run=()=>{cancel();callback();};
  const frame=requestAnimationFrame(run);
  if(batch)timer=window.setTimeout(run,document.hidden?0:120);
  return cancel;
}
export type BatchPreflight={certificateId:string;registrationNumber:string;expectedChain:string;expectedPreview:string;settings:FinalizeCertificateInputType['settings']};
export type CertificateBatchControl={inspect:()=>Promise<BatchPreflight|null|undefined>;preview:()=>Promise<string>;capture:(vector?:boolean)=>Promise<string|Uint8Array|undefined>};
type Props = { batchDecision?:{allowed:boolean;message:string};batchControl?:React.Ref<CertificateBatchControl>;previewPalette?:{primaryColor:string;secondaryColor:string};readOnly?:boolean;cert: Cert; sanad?: Data['asaneed'][0]; shaykhName: string; onClose: () => void; onFinalized:(result:{chain:string;heading:string;formatting:string})=>void };
const hafs192 = '\uf5ab\uf5ac\uf5ad\uf5ae\uf5af';
const hafs193 = '\uf5b0\uf5b1\uf5b2\uf5b3\uf5b4';
const hadiths = [
  '«خَيرُكُم مَن تَعَلَّم القُرآنَ وَعَلَّمَهُ»',
  '«إِنَّ هَذَا القُرآنَ أُنْزِلَ عَلى سَبعَةِ أَحرُفٍ؛ فَاقرَؤُوا مَا تَيَسَّرَ مِنهُ»',
];
const versePattern = /﴿\s*ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞\s*﴾|ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞/;
const styledPartsPattern = /(﴿\s*ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞\s*﴾|ﲃﲄﲅﲆ۞ﲈﲉﲊﲋ۞|ﲃﲄﲅﲆ|ﲈﲉﲊﲋ|﴿|﴾|«خَيرُكُم مَن تَعَلَّم القُرآنَ وَعَلَّمَهُ»|«إِنَّ هَذَا القُرآنَ أُنْزِلَ عَلى سَبعَةِ أَحرُفٍ؛ فَاقرَؤُوا مَا تَيَسَّرَ مِنهُ»|ﷺ|صلى الله عليه وسلم|\(\s*ح\s*\)|(?<![A-Za-z])[bcjkhn](?![A-Za-z]))/g;
const tolerantHadithPattern=(phrase:string)=>[...plainQiraat(phrase)].map(ch=>ch.replace(/[.*+?^{}()|[\]\\]/g,match=>'\\'+match)+(/[\u0621-\u064a]/u.test(ch)?'[\\u064b-\\u065f\\u0670\\u0640]*':'')).join('');
const styledPartsPatternV2=new RegExp(hadiths.reduce((pattern,h)=>pattern.replace(h,()=>tolerantHadithPattern(h)),styledPartsPattern.source),'gu');

/** Render the first two letters of بِرِوَايَةِ as independently shaped
 *  Sakkal Kitab presentation-form glyphs, without altering saved sanad text.
 *  Retain the attached vowels and leave وَايَةِ at its natural font spacing. */
type ColorChoice = 'primary'|'secondary'|'charcoal';
type StyledPhrase = {rich?:import('../lib/matnRichText').MatnFormat[];scope?:string;start?:number;end?:number;text:string; font:FontChoice; size:number; color:ColorChoice};
const resolvedColor=(choice:ColorChoice,primary:string,secondary:string)=>choice==='primary'?primary:choice==='secondary'?secondary:'#303030';
// Dedicated print-only markers: retain exact text and isolate only the specified names/reading.
const emphasizedStart='\uE100';
const emphasizedEnd='\uE101';
const emphasize=(s:string)=>emphasizedStart+s+emphasizedEnd;
const routeNarratorStart='\uE108';
const routeNarratorEnd='\uE109';
const personalNameStart='\uE106';
const personalNameEnd='\uE107';
const emphasizePersonalName=(s:string)=>personalNameStart+certificatePersonalName(s)+personalNameEnd;
const titleStart='\uE102';
const titleEnd='\uE103';
const jazariNormalStart='\uE104';
const jazariNormalEnd='\uE105';
const emphasizeTitle=(s:string)=>titleStart+s+titleEnd;
const jazariFullName='إِمَامِ المُقرِئِينَ أَبِي الخَيرِ مُحَمَّدِ بنِ مُحَمَّدٍ الجَزَرِيِّ';
function highlightCertificateNames(chain:string,teacher:string,student:string,heading:string,routeEmphasis:{bookAuthor?:string;routeSource?:string;routeSources?:string[]}={},draftReading=false,modernQiraat=false){
  // Wrap every raawi / imam identification in print-only markers, including
  // old assembled sanad text and old certificate snapshots.
  // Older issued snapshots contain an unvoweled reading inside Kalimat al-Ijazah.
  // Apply the same vocalization there as in the title beneath ijazah.svg.
  const possibleReadings=heading?[heading,heading.replace(/^برواية/u,'رواية'),heading.replace(/^رواية/u,'برواية')].filter(Boolean):[];
  const oldReading=possibleReadings.find(value=>chain.includes(value));
  const sourceNames=[...new Set([routeEmphasis.routeSource||'',...(routeEmphasis.routeSources||[])])].filter(Boolean);
  const updatedChain=!modernQiraat&&oldReading?chain.replace(oldReading,vocalizeReadingLabel(oldReading)):modernQiraat?routeVowels(chain,sourceNames):chain;
  const readingRanges=draftReading?(modernQiraat?qiraatReadingRanges(updatedChain,vocalizeReadingLabel(heading)):readingClauseRanges(updatedChain,vocalizeReadingLabel(heading))):[];
  const outsideReading=(r:{start:number;end:number})=>!readingRanges.some(t=>r.start<t.end&&t.start<r.end);
  const sources=scholarlyNameRanges(updatedChain,sourceNames).filter(outsideReading);
  const ranges=[...sanadTitleRanges(updatedChain),...scholarlyNameRanges(updatedChain),...scholarlyNameRanges(updatedChain,[routeEmphasis.bookAuthor||'',...(modernQiraat?[jazariFullName]:[])])].filter(r=>outsideReading(r)&&!sources.some(t=>r.start<t.end&&t.start<r.end))
    .sort((a,b)=>a.start-b.start);
  let withTitles=updatedChain;
  // Wrap names in the same Sakkal Kitab 10pt, primary-color markers used for Ibn al-Jazari.
  // All formatting is display-only: keep every sanad character exactly as stored.
  const uniqueRanges=ranges.filter((r,i)=>!ranges.slice(0,i).some(t=>r.start<t.end&&t.start<r.end));
  for(const range of [...uniqueRanges.map(r=>({...r,source:false})),...sources.map(r=>({...r,source:true}))].sort((a,b)=>b.start-a.start)){
    withTitles=withTitles.slice(0,range.start)+(range.source?'\uE10A'+withTitles.slice(range.start,range.end)+'\uE10B':emphasizeTitle(withTitles.slice(range.start,range.end)))+withTitles.slice(range.end);
  }
  // Mark placeholders before they are replaced: other instances of the same personal
  // names in narrator chains must keep their original typography.
  const keepSukun=teacher===sharafName;
  let result=withTitles.replaceAll('mujeez',keepSukun?'mujeez':emphasizePersonalName(zakaNisba(teacher))).replaceAll('mujaaz',emphasizePersonalName(student));
  // The assembled kalimat al-ijazah inserts the reading with a leading ب.
  const readings=heading?[heading.startsWith('ب')?heading:'ب'+heading,(heading.startsWith('ب')?heading:'ب'+heading).replace(/\s*[—–]\s*/gu,' ')]:[];
  const reading=readings.find(value=>result.includes(value));
  if(reading&&!readingRanges.length)result=result.replace(reading,emphasize(reading));
  // The al-Ajhuri route now names Ibn al-Jazari once, after وهم على.
  // Match that full name alone, and use Sakkal Kitab 10pt in the primary color.
  const last=result.lastIndexOf(jazariFullName);
  if(last>=0&&!modernQiraat)result=result.slice(0,last)+emphasizeTitle(jazariFullName)+result.slice(last+jazariFullName.length);
  // Cover the different saved Kalimat al-Ijazah wordings, with or without vowels.
  // Work in reverse offsets so inserted print markers never shift later ranges.
  for(const range of [...ijazahWordingRanges(result)].reverse()){
    result=result.slice(0,range.start)+emphasizeTitle(result.slice(range.start,range.end))+result.slice(range.end);
  }
  // Mark only the narrator after the nearest عن through (ح).
  // Preserve the word عن and every saved sanad character unchanged.
  result=result.replace(/(عن\s+)([^،؛\n.\uE100-\uE10B]{2,180}?\s*\(\s*ح\s*\))/gu,
    (_all,prefix,name)=>prefix+routeNarratorStart+name+routeNarratorEnd);
  const cleaned=result.replaceAll('ْ','').replaceAll('تَعَلَّم القُرآنَ','تَعَلَّمَ القُرآنَ');
  return keepSukun?cleaned.replaceAll('mujeez',emphasizePersonalName(teacher)):cleaned;
}
function renderSanadText(text: string, primaryColor: string, secondaryColor: string, phrases:StyledPhrase[] = [],modernQiraat=false) {
  if(text.includes('\uE110')){
    const output:React.ReactNode[]=[];let cursor=0;const matcher=/\uE110(\d+):([\s\S]*?)\uE111/gu;let match;
    while((match=matcher.exec(text))){output.push(renderSanadText(text.slice(cursor,match.index),primaryColor,secondaryColor,phrases,modernQiraat));const p=phrases[Number(match[1])];output.push(<span key={match.index} style={{fontFamily:p.font,fontSize:`calc(${p.size*1.1}pt * var(--certificate-text-scale, 1))`,color:resolvedColor(p.color,primaryColor,secondaryColor),fontWeight:p.font==='Sakkal Kitab'?700:undefined}}>{p.rich?<MatnPreview bare sanad={p.text} formats={p.rich} certificateFont={p.font} bodyStyle={{fontSize:`${p.size*1.1}pt`}}/>:renderSanadText(match[2].replace(/[\uE100-\uE10B]/gu,''),primaryColor,secondaryColor,[],modernQiraat)}</span>);cursor=matcher.lastIndex;}
    output.push(renderSanadText(text.slice(cursor),primaryColor,secondaryColor,phrases,modernQiraat));return output;
  }
  if(text.includes(emphasizedStart)||text.includes(titleStart)||text.includes(jazariNormalStart)||text.includes(personalNameStart)||text.includes(routeNarratorStart)||text.includes('\uE10A')){
    const fragments:React.ReactNode[]=[];
    let remaining=text;
    let i=0;
    while(remaining.length){
      const ordinary=remaining.indexOf(emphasizedStart);
      const identified=remaining.indexOf(titleStart);
      const plainName=remaining.indexOf(jazariNormalStart);
      const personalName=remaining.indexOf(personalNameStart);
      const routeNarrator=remaining.indexOf(routeNarratorStart);
      const routeSource=remaining.indexOf('\uE10A');
      const available=[ordinary,identified,plainName,personalName,routeNarrator,routeSource].filter(n=>n>=0);
      if(!available.length){fragments.push(<span key={i++}>{renderSanadText(remaining,primaryColor,secondaryColor,phrases,modernQiraat)}</span>);break;}
      const start=Math.min(...available);
      if(start>0)fragments.push(<span key={i++}>{renderSanadText(remaining.slice(0,start),primaryColor,secondaryColor,phrases,modernQiraat)}</span>);
      const isRouteSource=start===routeSource;
      const isTitle=start===identified;
      const isPlainName=start===plainName;
      const isPersonalName=start===personalName;
      const isRouteNarrator=start===routeNarrator;
      const opening=isRouteSource?'\uE10A':isRouteNarrator?routeNarratorStart:isPlainName?jazariNormalStart:isPersonalName?personalNameStart:isTitle?titleStart:emphasizedStart;
      const closing=isRouteSource?'\uE10B':isRouteNarrator?routeNarratorEnd:isPlainName?jazariNormalEnd:isPersonalName?personalNameEnd:isTitle?titleEnd:emphasizedEnd;
      const end=remaining.indexOf(closing,start+opening.length);
      if(end<0){fragments.push(<span key={i++}>{renderSanadText(remaining.slice(start+opening.length),primaryColor,secondaryColor,phrases,modernQiraat)}</span>);break;}
      const inner=remaining.slice(start+opening.length,end);
      const printedInner=isTitle?(modernQiraat?vocalizeQariTitle(inner).replaceAll('ْ',''):lightVocalizeTitle(inner)):inner;
      // Names marked by sanadTitleRanges/scholarlyNameRanges use the real
      // Sakkal Kitab Bold face. The separately highlighted ijazah wording
      // keeps its previous normal weight.
      const isImamName=isTitle;
      fragments.push(<span key={i++} className={isRouteSource?'certificate-route-source':isRouteNarrator?'certificate-route-narrator':isPlainName?'certificate-jazari-normal':isPersonalName?'certificate-personal-name':isImamName?'certificate-aimma-name':'certificate-emphasized-name'} style={isPlainName?{fontFamily:"'KSA Regular', serif",fontSize:'calc(9.9pt * var(--certificate-text-scale, 1))',fontWeight:400}: {fontFamily:isRouteSource?"var(--certificate-route-source-font, 'Sakkal Kitab'), serif":isRouteNarrator?"'KSA Regular', serif":"'Sakkal Kitab', serif",fontSize:'calc(10pt * var(--certificate-text-scale, 1))',fontWeight:700,fontSynthesis:'none',...(isRouteNarrator?{color:secondaryColor}:{}),...((isRouteSource||isTitle||isPersonalName)?{color:primaryColor}:{})}}>{renderSanadText(printedInner,primaryColor,secondaryColor,[],modernQiraat)}</span>);
      remaining=remaining.slice(end+closing.length);
    }
    return fragments;
  }
  const targets=phrases.filter(p=>p.scope===undefined&&p.text.trim()).sort((a,b)=>b.text.length-a.text.length);
  if(targets.length){
    // Split only on complete user-selected phrases; preserve text and apply styling locally.
    const output:React.ReactNode[]=[];
    let cursor=0;
    while(cursor<text.length){
      let hit:{phrase:StyledPhrase;index:number;end:number}|undefined;
      for(const phrase of targets){
        const match=modernQiraat?qiraatLiteralRanges(text,phrase.text).find(r=>r.start>=cursor):undefined;
        const index=modernQiraat?match?.start??-1:text.indexOf(phrase.text,cursor),end=match?.end??index+phrase.text.length;
        if(index>=0&&(!hit||index<hit.index||(index===hit.index&&end-index>hit.end-hit.index))) hit={phrase,index,end};
      }
      if(!hit){output.push(<span key={`rest-${cursor}`}>{renderSanadText(text.slice(cursor),primaryColor,secondaryColor,[],modernQiraat)}</span>);break;}
      if(hit.index>cursor)output.push(<span key={`prefix-${cursor}`}>{renderSanadText(text.slice(cursor,hit.index),primaryColor,secondaryColor,[],modernQiraat)}</span>);
      output.push(<span key={`styled-${hit.index}`} style={{fontFamily:`'${hit.phrase.font}', serif`,fontWeight:hit.phrase.font==='Sakkal Kitab'?700:undefined,fontSynthesis:hit.phrase.font==='Sakkal Kitab'?'none':undefined,fontSize:`calc(${+(hit.phrase.size*1.1).toFixed(2)}pt * var(--certificate-text-scale, 1))`,color:resolvedColor(hit.phrase.color,primaryColor,secondaryColor)}}>{renderSanadText(text.slice(hit.index,hit.end),primaryColor,secondaryColor,targets.filter(p=>p!==hit!.phrase&&(!modernQiraat?hit!.phrase.text.includes(p.text):plainQiraat(hit!.phrase.text).includes(plainQiraat(p.text)))),modernQiraat)}</span>);
      cursor=hit.end;
    }
    return output;
  }

  return text.split(modernQiraat?styledPartsPatternV2:styledPartsPattern).map((part, i) => {
    if (part==='ﲃﲄﲅﲆ'||part==='ﲈﲉﲊﲋ') return <bdo key={i} dir="rtl" className="certificate-qcf hafs29" style={{color:primaryColor}}>{(part==='ﲃﲄﲅﲆ'?hafs192:hafs193).slice(0,-1)}</bdo>;
    if (versePattern.test(part)) return <span key={i} className="certificate-verse-inline" style={{color:primaryColor}}><span className="certificate-verse-bracket" style={{fontFamily:'Traditional Arabic',fontSize:'calc(8.8pt * var(--certificate-text-scale, 1))',color:primaryColor}}>﴿</span><bdo dir="rtl" className="certificate-qcf hafs29">{hafs192+hafs193}</bdo><span className="certificate-verse-bracket" style={{fontFamily:'Traditional Arabic',fontSize:'calc(8.8pt * var(--certificate-text-scale, 1))',color:primaryColor}}>﴾</span></span>;
    if(part==='﴿'||part==='﴾')return <span key={i} className="certificate-verse-bracket" style={{fontFamily:'Traditional Arabic',fontSize:'calc(8.8pt * var(--certificate-text-scale, 1))',color:primaryColor}}>{part}</span>;
    if (hadiths.includes(part)||(modernQiraat&&hadiths.some(h=>plainQiraat(h)===plainQiraat(part)))) return <span key={i} className="certificate-hadith" style={{color:primaryColor,fontFamily:"'Sakkal Kitab', serif",fontWeight:700,fontSynthesis:'none'}}>{part}</span>;
    if (/^\(\s*ح\s*\)$/.test(part)) return <span key={i} className="certificate-route-switch" style={{color:secondaryColor}}>{part}</span>;
    if (/^[bcjkhn]$/.test(part)) return <span key={i} className="certificate-symbol" style={{color:secondaryColor}}>{part}</span>;
    if (part === 'ﷺ' || part === 'صلى الله عليه وسلم') return <span key={i} className="certificate-salawat" style={{color:secondaryColor,fontFamily:"'Sakkal Kitab', serif"}}>ﷺ</span>;
    return <span key={i}>{part}</span>;
  });
}
function renderSanadWithConclusion(text: string, primaryColor: string, secondaryColor:string, conclusionStyle?: React.CSSProperties, phrases:StyledPhrase[] = [],emphasizeDraftProphet=false,readingHeading='',modernQiraat=false):React.ReactNode {
  if(modernQiraat){const closing=qiraatConclusionStart(text);if(closing>0&&!/\n\s*$/u.test(text.slice(0,closing)))text=text.slice(0,closing).trimEnd()+'\n\n'+text.slice(closing);}
  const readingRanges=modernQiraat?qiraatReadingRanges(text,readingHeading):readingClauseRanges(text,readingHeading);
  const overlapsReading=scopedPhraseRanges(text,phrases,modernQiraat).some(r=>readingRanges.some(t=>r.start<t.end&&t.start<r.end));
  if(phrases.some(p=>p.rich)||overlapsReading)return renderRichSanadFlow(text,primaryColor,secondaryColor,phrases,part=>renderSanadText(part,primaryColor,secondaryColor,phrases.filter(p=>p.scope===undefined),modernQiraat),conclusionStyle,emphasizeDraftProphet,readingHeading,modernQiraat);
  for(const r of scopedPhraseRanges(text,phrases,modernQiraat).sort((a,b)=>b.start-a.start))text=text.slice(0,r.start)+'\uE110'+r.index+':'+text.slice(r.start,r.end)+'\uE111'+text.slice(r.end);
  // Keep the final Sahaba full stop and the Prophet section on the same
  // justified paragraph line (with a Sakkal Kitab, primary-color span).
  const paragraphs=(value:string)=>value.trim().split(/\n\s*\n/u).filter(Boolean).map((part,i)=>{
    const pieces:React.ReactNode[]=[];
    let cursor=0;
    let n=0;
    const ranges=[...(modernQiraat?qiraatProphetRanges(part):prophetChainRanges(part)).map(r=>({...r,reading:false})),...(modernQiraat?qiraatReadingRanges(part,readingHeading):readingClauseRanges(part,readingHeading)).map(r=>({...r,reading:true}))].sort((a,b)=>a.start-b.start);
    for(const range of ranges){
      const before=part.slice(cursor,range.start);
      if(before)pieces.push(<span key={`${i}-body-${n}`}>{renderSanadText(before,primaryColor,secondaryColor,phrases,modernQiraat)}</span>);
      pieces.push(<span key={`${i}-highlight-${n}`} className={range.reading?'certificate-reading-clause':'certificate-prophet-chain'} dir="rtl">{renderSanadText(range.reading?part.slice(range.start,range.end).replace(/[\uE100-\uE10B]/gu,''):part.slice(range.start,range.end),primaryColor,secondaryColor,range.reading?[]:phrases,modernQiraat)}</span>);
      cursor=range.end;
      n++;
    }
    const after=part.slice(cursor);
    if(after)pieces.push(<span key={`${i}-tail`}>{renderSanadText(after,primaryColor,secondaryColor,phrases,modernQiraat)}</span>);
    return <div className="certificate-sanad-paragraph" style={{marginBlockEnd:"calc(var(--certificate-paragraph-gap) * var(--paragraph-fit, 1))",textIndent:/^(?:الحمد لله|أمَّا بعد)/u.test(part.trimStart())?"max(2em, var(--certificate-first-indent, 0mm))":"var(--certificate-first-indent)",textAlign:'var(--certificate-alignment, justify)' as React.CSSProperties['textAlign'],textAlignLast:'var(--certificate-last-alignment, var(--certificate-alignment, right))' as React.CSSProperties['textAlignLast']}} key={i}>{pieces.length?pieces:renderSanadText(part,primaryColor,secondaryColor,phrases,modernQiraat)}</div>;
  });
  const closingIndex = modernQiraat?qiraatConclusionStart(text):text.lastIndexOf('هذا، وأوصيه');
  if (closingIndex < 0) return <>{paragraphs(text)}</>;
  return <>
    {paragraphs(text.slice(0, closingIndex))}
    <div className="certificate-conclusion" style={{color: primaryColor, textAlign:'center', ...conclusionStyle}}>{renderSanadText(text.slice(closingIndex).trim(), primaryColor, secondaryColor, phrases)}</div>
  </>;
}
type Area = 'reading' | 'sanad' | 'conclusion' | 'shaykh';
type FontChoice = 'KSA Regular' | 'Sakkal Kitab' | 'Majalla' | 'Bahij Muna' | 'Amiri';
type Typography = { font: FontChoice; size: number; color:ColorChoice;headingGapMm?:number;lastLineAlignment?:'right'|'center';scalePercent?:number;svgHeightPt?:number;lineSpacing?:number;paragraphSpacing?:number;firstLineIndent?:number;offsetMm?:number;alignment?:'right'|'center'|'justify' };
const labels: Record<Area,string> = {reading:'القراءة والرواية والطريق', sanad:'متن السند', conclusion:'الخاتمة', shaykh:'اسم المُجيز'};
const choices: {value:FontChoice;label:string}[] = [
  {value:'KSA Regular',label:'KSA Regular'},
  {value:'Sakkal Kitab',label:'Sakkal Kitab'},
  {value:'Majalla',label:'Majalla'},
  {value:'Bahij Muna',label:'Bahij Muna'},
  {value:'Amiri',label:'Amiri'},
];
const defaults:Record<Area,Typography> = {
  reading:{font:'Sakkal Kitab',size:11,color:'secondary'},
  sanad:{font:'KSA Regular',size:9.5,color:'charcoal'},
  conclusion:{font:'KSA Regular',size:9,color:'primary'},
  shaykh:{font:'KSA Regular',size:17,color:'secondary'},
};
export default function CertificatePrint({ cert, sanad, shaykhName, onClose, onFinalized,readOnly=false,previewPalette,batchControl,batchDecision }: Props) {
  const isDraft=cert.publicationStatus==='draft';
  // Frozen opt-in: never reinterpret historical snapshots using a later style rule.
  const modernSanadEmphasis=isDraft||(()=>{try{return JSON.parse(cert.snapshotFormatting||'{}').sanadEmphasisVersion===1;}catch{return false;}})();
  // Existing issued snapshots may use QR or omit the registration number.
  const printMode=(()=>{
    if(isDraft)return 'number';
    try{
      const mode=JSON.parse(cert.snapshotFormatting||'{}').printMode;
      return mode==='number'||mode==='none'?mode:'qr';
    }catch{return 'qr';}
  })();
  const [draftData,setDraftData]=useState<Awaited<ReturnType<typeof certificateDraftPreview>>|null>(null);
  const [printPermission,setPrintPermission]=useState<'checking'|'allowed'|'blocked'>('checking');
  const [printMessage,setPrintMessage]=useState('');
  const [previewAttempt,setPreviewAttempt]=useState(0);
  const [confirmFinal,setConfirmFinal]=useState(false);
  const [finalizing,setFinalizing]=useState(false);
  useEffect(()=>{
    let live=true;
    setPrintPermission('checking');setDraftData(null);setPrintMessage('');
    if(isDraft){
      certificateDraftPreview({certificateId:cert.id}).then(r=>{
        if(!live)return;
        setDraftData(r);setPrintPermission('allowed');
      }).catch(e=>{if(live){setPrintPermission('blocked');setPrintMessage(e instanceof Error?e.message:'تعذرت معاينة هذه المسودة');}});
    }else{
      (batchDecision?Promise.resolve(batchDecision):certificatePrintAuthorization({certificateId:cert.id})).then(x=>{
        if(!live)return;
        setPrintPermission(x.allowed?'allowed':'blocked');setPrintMessage(x.message);
      }).catch(()=>{if(live){setPrintPermission('blocked');setPrintMessage('تعذّر فتح هذه الشهادة النهائية.');}});
    }
    return()=>{live=false;};
  },[cert.id,isDraft,previewAttempt,batchDecision]);
  const activeSanad=isDraft&&draftData?{...(sanad||{id:cert.sanadId,title:'',qiraahName:'',shaykhId:cert.shaykhId}),chain:draftData.chain}:sanad;
  const readingMarker = activeSanad?.chain?.match(/^【بيان القراءة:([^】]+)】\s*/);
  const readingLabel = vocalizeReadingLabel(((!isDraft&&cert.snapshotHeading)||readingMarker?.[1]?.trim() || [cert.qiraahName?.trim(), activeSanad?.title?.trim()].filter((item, index, arr): item is string => Boolean(item) && arr.indexOf(item) === index).join(' '))
    .replace(/\s*[—–-]\s*(?=مِن\s+طَرِيق|من\s+طَرِيق|من\s+طريق|مِن\s+طريق)/gu,' ')
    .replace(/\s+/g,' ').trim());
  const verificationToken=(()=>{
    if(isDraft)return '';
    try{return JSON.parse(cert.snapshotFormatting||'{}').verificationToken||'';}catch{return '';}
  })();
  // Older issued snapshots can have the original placeholder instead of a token.
  const verificationUrl=verificationToken?`https://asaneed.vercel.app/verify/${verificationToken}`:'';
  const historicalQrPlaceholderUrl='https://asaneed.vercel.app/verify/demo';
  const snapshotDetails=(()=>{
    if(isDraft||!cert.snapshotFormatting)return null;
    try{return JSON.parse(cert.snapshotFormatting) as {issuerNameVersion?:number;footerProfile?:PrintProfile;issuerDisplayName?:string;sanadIssuerName?:string;artworkSnapshot?:{base:string;artwork:Artwork[];issuerNumber:string};settings?:{sectionFitStep?:number;paragraphFitStep?:number;sanadAutoFitStep?:number}};}catch{return null;}
  })();
  const [finalFooterProfile,setFinalFooterProfile]=useState<PrintProfile>(blankPrintProfile);
  useEffect(()=>{
    // A draft receives its issuer identity and print profile together in the
    // authorized preview response. Do not load or fall back to the viewer's profile.
    if(isDraft)return;
    let active=true;
    setFinalFooterProfile(blankPrintProfile);
    if(snapshotDetails?.footerProfile){setFinalFooterProfile({...blankPrintProfile,...snapshotDetails.footerProfile});return()=>{active=false;};}
    shaykhPrintProfile({action:'get',ownerId:cert.additionalShaykh?'guest:'+cert.additionalShaykh:cert.shaykhId}).then(r=>{if(active)setFinalFooterProfile(r.profile);}).catch(()=>{if(active)toast.error('تعذر تحميل تفاصيل المُجيز');});
    return()=>{active=false;};
  },[cert.shaykhId,cert.additionalShaykh,cert.snapshotFormatting,isDraft]);
  const footerProfile=isDraft?(draftData?.footerProfile??blankPrintProfile):finalFooterProfile;
  const footerName=isDraft?(draftData?.issuerName||''):(footerProfile.printedName?.trim()||snapshotDetails?.issuerDisplayName||shaykhName);
  const snapshotArtwork=snapshotDetails?.artworkSnapshot;
  const activeArtwork=isDraft?currentArtwork():(snapshotArtwork?.artwork||[]);
  const activeArtworkBase=isDraft?currentArtworkBase():studioBase(snapshotArtwork?.base||'');
  const issuerNumber=isDraft?(cert.registrationNumber||'').slice(2,4):snapshotArtwork?.issuerNumber||'';
  const [issuerThirdLine,setIssuerThirdLine]=useState<'kahf'|'dua'>('kahf');
  const issuerArtwork=(isDraft?footerArtwork(activeArtwork,issuerNumber,issuerThirdLine):activeArtwork).filter(a=>a.kind==='mashaykh'&&a.number===issuerNumber).sort((a,b)=>['name','line-02','line-03'].indexOf(a.line)-['name','line-02','line-03'].indexOf(b.line));
  const [issuerArtStatus,setIssuerArtStatus]=useState<ArtworkStatus>('loading'),[issuerArtRetry,setIssuerArtRetry]=useState(0);
  const marks=(isDraft||snapshotDetails?.footerProfile)?(footerProfile as PrintProfile & {guestMarks?:import('../lib/guestMarks').GuestMarks}).guestMarks:undefined;
  const webp=(s:string)=>'data:image/webp;base64,'+s;
  const nameRatio=marks?.long?131/510:201/510;
  const markWidth=10.5/nameRatio;
  // Center the 54 mm seal between the registration text (inset 8 mm within its 45 mm column) and the issuer artwork.
  const stampInset=(45-8+(265-markWidth)/2-54)/2;
  const nameArt=(s:string,ratio:number,color:string)=> <div style={{width:markWidth+'mm',height:markWidth*ratio+'mm',marginInline:'auto',backgroundColor:color,maskImage:'url("'+webp(s)+'")',maskSize:'contain',maskPosition:'center',maskRepeat:'no-repeat'}}/>;
  const hasNumberedArtwork=!marks&&issuerArtwork.some(a=>a.line==='name');
  const hasIssuerSignature=!marks&&readIssuerSignature((isDraft||snapshotDetails?.footerProfile)?footerProfile.footerLineStyles:'')===QARI_ZAKA_SIGNATURE;const [signatureStatus,setSignatureStatus]=useState<ArtworkStatus>('loading'),[signatureRetry,setSignatureRetry]=useState(0);
  const zakaullahArtwork=!!cert.additionalShaykh&&cert.additionalShaykh==='64dd31bc-7105-4732-8646-148f27fe7fca'&&!!assetBase();
  const footerLineStyle=(line:'name'|'qualification'|'teaching'|'place'):React.CSSProperties=>{
    let configured:Record<string,{bold?:boolean,size?:number}>={};
    try{configured=JSON.parse(footerProfile.footerLineStyles||'{}');}catch{}
    const settings=configured[line]||{};
    const size=typeof settings.size==='number'&&Number.isFinite(settings.size)?Math.min(18,Math.max(7,settings.size)):line==='name'?11:9;
    return {'--footer-line-font-size':`calc(${size}pt * var(--certificate-content-scale, 1))`,'--footer-line-font-weight':settings.bold?700:400} as React.CSSProperties;
  };
  const documentFormatting=(()=>{try{return JSON.parse((isDraft?draftData?.formatting:cert.snapshotFormatting)||'{}');}catch{return null;}})();
  const matnDocument=documentFormatting?.matnDocument;
  const hasConclusion=!matnDocument&&documentFormatting?.hasConclusion===true;
  const fixedHeader=isDraft||(()=>{try{return JSON.parse(cert.snapshotFormatting||'{}').headerPosition==='fixed';}catch{return false;}})();
  const linkedFooter=isDraft||(()=>{try{return JSON.parse(cert.snapshotFormatting||'{}').footerWidthLinked===true;}catch{return false;}})();
  const fixedContentLayout=isDraft||(()=>{try{return JSON.parse(cert.snapshotFormatting||'{}').settings?.contentScalePercent!==undefined;}catch{return false;}})();
  const modernMatnLayout=isDraft||!!(()=>{try{return JSON.parse(cert.snapshotFormatting||'{}').matnHeadingArtwork;}catch{return false;}})();
  const routeEmphasis=documentFormatting?.routeEmphasis||{};
  const correctedRevision=!matnDocument&&!isDraft&&documentFormatting?.renderRevision===1;
  const modernQiraat=!matnDocument&&(isDraft||documentFormatting?.qiraatFormattingVersion===2);
  const sanadIssuerName=(isDraft?draftData?.sanadIssuerName:snapshotDetails?.sanadIssuerName)||footerName;
  const sanadBody = activeSanad?.chain ? highlightCertificateNames(currentLicenseText(zakaNisba(issuerWording(matnDocument?activeSanad.chain:issuerLicense(activeSanad.chain,cert.registrationNumber?.slice(2,4)||issuerNumber)).replace(/mujaaz فقد (?=قرأ عليَّ القرآن)/u,'mujaaz ').replaceAll('،،','،'))).replace(/^【بيان القراءة:[^】]+】\s*/, ''),matnDocument?sanadIssuerName:issuingName(sanadIssuerName,cert.registrationNumber?.slice(2,4)||issuerNumber,!isDraft&&snapshotDetails?.issuerNameVersion!==2),cert.studentName,readingMarker?.[1]?.trim()||'',routeEmphasis,modernSanadEmphasis,modernQiraat) : undefined;
  const hijriDate=certificateDate(cert.completionDate,'islamic-umalqura',cert.hijriDayOffset);
  const gregorianDate=certificateDate(cert.completionDate,'gregory');
  const [borderColor,setBorderColor]=useState('#926e35');
  const frameName=matnDocument?null:frameFor(cert.registrationNumber?.slice(2,4)||issuerNumber,!!cert.pairedBorder,readingLabel,documentFormatting?.transmission?.tariqNumber||cert.tariqNumber);
  const frame=useCertificateFrame(frameName,borderColor);
  const preparingIssuerArtwork=frame.pending||(hasNumberedArtwork&&issuerArtStatus!=='ready')||(hasIssuerSignature&&signatureStatus!=='ready');
  const [accentColor,setAccentColor]=useState('#075f69');
  const [headingOverride,setHeadingOverride]=useState<MatnHeadingSettings|null|undefined>();
  const [qiraatHeading,setQiraatHeading]=useState<QiraatHeadingSettings|null|undefined>();
  const [typography,setTypography]=useState<Record<Area,Typography>>(defaults);
  // Independent per-certificate artwork positioning; neither changes sanad data.
  // Negative mm = move upward; positive mm = move downward.
  const [headingOffsetMm,setHeadingOffsetMm]=useState(0);
  const [footerOffsetMm,setFooterOffsetMm]=useState(0);
  const [signatureOffsetMm,setSignatureOffsetMm]=useState(-1);
  const [contentScalePercent,setContentScalePercent]=useState(100);
  const contentLayout=useRef<HTMLDivElement>(null);
  const sharedHeading=!!matnDocument&&(isDraft||!!matnDocument.heading);
  const resolvedHeading=resolveMatnHeading(matnDocument?.heading,headingOverride,typography.reading,matnArtwork(matnDocument?.bookName||'',activeArtwork,matnDocument?.headingArtworkNumber));
  const [activeArea,setActiveArea]=useState<Area>('sanad');
  const [savingFormat,setSavingFormat]=useState(false);
  const sanadElement=useRef<HTMLDivElement>(null);
  const bodyArea=useRef<HTMLDivElement>(null);
  const [styledPhrases,setStyledPhrases]=useState<StyledPhrase[]>([]);
  const [sharedPhrases,setSharedPhrases]=useState<StyledPhrase[]>([]);
  const printArea=useRef<HTMLDivElement>(null);
  const headerArea=useRef<HTMLDivElement>(null);
  const footerArea=useRef<HTMLDivElement>(null);
  const [centerFits,setCenterFits]=useState(true);
  const [warningText,setWarningText]=useState("");
  const overflow=Boolean(warningText);
  const [layoutChecked,setLayoutChecked]=useState(false);
  const overflowDiagnostic=useRef('');
  // Measure the saved text with the current renderer on every export.
  const autoFitApplicable=!matnDocument&&!!sanadBody?.trim();
  const sanadFitStep=useRef(0);
  // Keep authored draft compression preferences.
  const [reduceGaps,setReduceGaps]=useState(isDraft||correctedRevision);
  const paragraphFitStep=useRef(0);
  const sectionFitStep=useRef(0);
  const frozenSectionFit=snapshotDetails?.settings?.sectionFitStep;
  const frozenParagraphFit=snapshotDetails?.settings?.paragraphFitStep;
  const fitCertificate=()=>{
    const page=printArea.current,body=bodyArea.current,footer=footerArea.current;
    if(!page||!body||!footer)return;
    const apply=(step:number)=>{
      sanadFitStep.current=step;
      body.style.setProperty('--sanad-auto-font',String(1+step*0.008));
      body.style.setProperty('--sanad-auto-line',String(1+step*0.025));
      body.dataset.sanadAutofitStep=String(step);
    };
    const applySections=(step:number)=>{
      sectionFitStep.current=step;
      if(step)body.style.setProperty('--section-gap-height',((10-step)/10)+'lh');
      else body.style.removeProperty('--section-gap-height');
    };
    const applyGaps=(step:number)=>{
      paragraphFitStep.current=step;
      body.style.setProperty('--paragraph-fit',String((10-step)/10));
    };
    if(!isDraft&&matnDocument){
      applySections(frozenSectionFit!==undefined&&Number.isInteger(frozenSectionFit)&&frozenSectionFit>=0&&frozenSectionFit<=10?frozenSectionFit:0);
      apply(0);
      applyGaps(frozenParagraphFit!==undefined&&Number.isInteger(frozenParagraphFit)&&frozenParagraphFit>=0&&frozenParagraphFit<=10?frozenParagraphFit:0);
      return;
    }
    applySections(0);
    applyGaps(0);
    // Start at the authored typography on every measurement. Never compound,
    // shrink or chase a perfect fill; allow a clear 5mm gap above the footer.
    apply(0);
    const p=page.getBoundingClientRect(),mm=p.width/297;
    if(!mm)return;
    const gap=()=> (footer.getBoundingClientRect().top-body.getBoundingClientRect().bottom)/mm;
    const layout=contentLayout.current??page;
    const tooTall=()=>gap()<0||layout.scrollHeight>layout.clientHeight+2;
    if((reduceGaps||(!isDraft&&!matnDocument))&&tooTall()){
      if(body.querySelector('[data-section-gap]')){
        for(let step=1;step<=10;step++){
          applySections(step);
          if(!tooTall())return;
        }
      }
      // Keep the largest usable gaps. The full safety check still runs below.
      for(let step=1;step<=10;step++){
        applyGaps(step);
        if(!tooTall())break;
      }
      return;
    }
    if(!autoFitApplicable)return;
    // Remove full-line separators when there is room to use natural leading.
    if(!tooTall())applySections(10);
    if(gap()<=10)return;
    let best=0;
    for(let step=1;step<=10;step++){
      apply(step);
      const remaining=gap(),b=body.getBoundingClientRect();
      if(remaining<5||b.left<p.left-mm||b.right>p.right+mm||layout.scrollWidth>layout.clientWidth+2||layout.scrollHeight>layout.clientHeight+2)break;
      best=step;
      if(remaining<=7)break;
    }
    apply(best);
  };
  const measureOverflow=()=>{
    const page=printArea.current,body=bodyArea.current,footer=footerArea.current,header=headerArea.current;
    if(!page||!footer)return false;
    fitCertificate();
    const ending=body?.querySelector<HTMLElement>('[data-matn-section="conclusion"], .certificate-conclusion');
    const movedUp=(matnDocument?(resolvedHeading.conclusionOffsetMm??0):(typography.conclusion.offsetMm??0))<0;
    const issues=body?measurePrintWarnings(page,body,footer,header,movedUp&&ending?ending:null):['تعذّر قياس نص الشهادة.'];
    overflowDiagnostic.current=issues.join(' ');
    setWarningText(overflowDiagnostic.current);
    setLayoutChecked(true);
    return issues.length>0;
  };
  const [textTopMm,setTextTopMm]=useState(52.8);
  const [selectedPhrase,setSelectedPhrase]=useState('');
  const [phraseFont,setPhraseFont]=useState<FontChoice>('Sakkal Kitab');
  const [phraseSize,setPhraseSize]=useState(12);
  const [phraseColor,setPhraseColor]=useState<ColorChoice>('primary');
  // Reapply formatting explicitly on Restore even when the source JSON is
  // identical to its previously loaded value (local unsaved edits may exist).
  const loadFormatting=(raw:string|undefined)=>{
    setIssuerThirdLine('kahf');
    setReduceGaps(isDraft);
    setHeadingOverride(undefined);setQiraatHeading(undefined);setTypography(defaults);setStyledPhrases([]);setSharedPhrases([]);
    setHeadingOffsetMm(0);setFooterOffsetMm(0);setContentScalePercent(100);setSignatureOffsetMm(-1);
    setBorderColor('#926e35');setAccentColor('#075f69');
    if(!raw)return;
    try{
      const saved=JSON.parse(raw);
      if(Array.isArray(saved.phrases))setSharedPhrases(saved.phrases);
      if(saved.settings){
        if(saved.settings.issuerThirdLine==='dua')setIssuerThirdLine('dua');
        setReduceGaps(isDraft?saved.settings.reduceGaps!==false:Number.isInteger(saved.settings.paragraphFitStep));
        setHeadingOverride(saved.settings.matnHeading);
        setQiraatHeading(saved.settings.qiraatHeading);
        setTypography(saved.settings.typography||defaults);
        setHeadingOffsetMm(saved.settings.headingOffsetMm??0);
        setFooterOffsetMm(saved.settings.footerOffsetMm??0);
        const savedSignatureOffset=saved.settings.signatureOffsetMm;setSignatureOffsetMm(Number.isFinite(savedSignatureOffset)?Math.max(-2,Math.min(0,savedSignatureOffset)):(-1));
        const savedScale=saved.settings.contentScalePercent;
        setContentScalePercent(Number.isFinite(savedScale)?Math.max(50,Math.min(150,savedScale)):100);
        setStyledPhrases(saved.settings.phrases||[]);
        setBorderColor(saved.settings.borderColor||'#926e35');
        setAccentColor(saved.settings.accentColor||'#075f69');
      }
      // While drafting, the latest global riwayah palette must remain live.
      // Final certificates use only their approved frozen colors.
      if(isDraft&&saved.palette&&!saved.appearanceDefaults){
        setBorderColor(saved.palette.primaryColor||'#926e35');
        setAccentColor(saved.palette.secondaryColor||'#075f69');
      }else if(saved.palette&&!saved.appearanceDefaults&&(!saved.settings||!saved.footerProfile)){
        // Preserve the display rules of certificates finalized before this workflow.
        setBorderColor(saved.palette.primaryColor||'#926e35');
        setAccentColor(saved.palette.secondaryColor||'#075f69');
      }
    }catch{toast.error('تعذر قراءة تنسيق الشهادة');}
  };
  useEffect(()=>{
    loadFormatting(isDraft?draftData?.formatting:cert.snapshotFormatting);
  },[cert.id,isDraft,cert.snapshotFormatting,draftData?.formatting]);
  useEffect(()=>{if(isDraft&&previewPalette){setBorderColor(previewPalette.primaryColor);setAccentColor(previewPalette.secondaryColor);}},[isDraft,previewPalette?.primaryColor,previewPalette?.secondaryColor,draftData?.formatting]);
  useEffect(()=>{
    const update=()=>{
      const page=printArea.current;
      const header=headerArea.current;
      if(!page||!header)return;
      const a=page.getBoundingClientRect(), b=header.getBoundingClientRect();
      if(a.width){const gap=sharedHeading?0:typography.reading.headingGapMm??2;const mm=headingTextTopMm(header.offsetTop,header.offsetHeight,page.offsetWidth)+headingOffsetMm+gap;setTextTopMm(matnDocument&&(isDraft||typography.reading.headingGapMm!==undefined)?mm:Math.max(43,mm));}
    };
    update();
    const observer=new ResizeObserver(update);
    if(headerArea.current)observer.observe(headerArea.current);
    if(printArea.current)observer.observe(printArea.current);
    document.fonts.ready.then(update).catch(()=>{});
    return()=>observer.disconnect();
  },[printPermission,typography.reading.size,typography.reading.font,typography.reading.headingGapMm,JSON.stringify(resolvedHeading),headingOffsetMm,sharedHeading,!!matnDocument,isDraft,activeSanad?.id]);
  // Drafts and new snapshots anchor the basmalah at its established top.
  // Older snapshots retain their whole-composition balance. Long content
  // falls back to the established layout without squeezing or clipping.
  useEffect(()=>{
    setCenterFits(true);
    const page=printArea.current;
    if(page){page.style.setProperty('--certificate-center-shift','0px');page.style.setProperty('--certificate-footer-lift','0px');}
  },[cert.id,activeSanad?.id,sanadBody,footerName,typography,headingOverride,contentScalePercent,styledPhrases]);
  useEffect(()=>{
    if(!centerFits)return;
    const page=printArea.current,header=headerArea.current,footer=footerArea.current,body=bodyArea.current;
    if(!page||!header||!footer||!body)return;
    let cancel=()=>{};
    const center=()=>{
      const p=(contentLayout.current??page).getBoundingClientRect(),a=header.getBoundingClientRect(),b=footer.getBoundingClientRect();
      const old=parseFloat(page.style.getPropertyValue('--certificate-center-shift'))||0;
      const balanced=certificateBalance({pageTop:p.top,pageBottom:p.bottom,pageWidth:p.width,layoutWidth:page.offsetWidth,headerTop:a.top,footerBottom:b.bottom,previousShift:old,anchorHeader:fixedHeader,pinnedFooter:true});
      if(!balanced.fits){page.style.setProperty('--certificate-center-shift','0px');page.style.setProperty('--certificate-footer-lift','0px');setCenterFits(false);return;}
      if(Math.abs(balanced.shift-old)>0.25)page.style.setProperty('--certificate-center-shift',balanced.shift.toFixed(2)+'px');
      const oldLift=parseFloat(page.style.getPropertyValue('--certificate-footer-lift'))||0;
      const lift=fixedContentLayout?0:certificateFooterLift({
       pageWidth:p.width,layoutWidth:page.offsetWidth,
       bodyBottom:body.getBoundingClientRect().bottom,
       footerTop:b.top,previousLift:oldLift,manualOffsetMm:footerOffsetMm,
      });
      if(Math.abs(lift-oldLift)>0.25){
       page.style.setProperty('--certificate-footer-lift',lift.toFixed(2)+'px');
       // Positioning the footer with a transform does not resize it, so
       // recheck actual print bounds after shifting the full signing block.
       measureOverflow();
      }
    };
    const request=()=>{cancel();cancel=scheduleLayout(center,!!batchControl);};
    request();
    const observer=new ResizeObserver(request);
    observer.observe(header);observer.observe(footer);observer.observe(body);
    if(sanadElement.current)observer.observe(sanadElement.current);
    document.fonts.ready.then(request).catch(()=>{});
    return()=>{cancel();observer.disconnect();};
  },[reduceGaps,frozenSectionFit,frozenParagraphFit,isDraft,fixedHeader,fixedContentLayout,printPermission,centerFits,textTopMm,activeSanad?.id,cert.id,sanadBody,cert.notes,footerName,typography,headingOverride,qiraatHeading,headingOffsetMm,footerOffsetMm,contentScalePercent,styledPhrases]);
  useEffect(()=>{
    if(printPermission!=='allowed'){setLayoutChecked(false);return;}
    let cancel=()=>{};
    const check=()=>{cancel();cancel=scheduleLayout(measureOverflow,!!batchControl);};
    const observer=new ResizeObserver(check);
    for(const node of [printArea.current,bodyArea.current,sanadElement.current,footerArea.current,headerArea.current])if(node)observer.observe(node);
    check();document.fonts.ready.then(check).catch(()=>{});
    return()=>{cancel();observer.disconnect();};
  },[reduceGaps,frozenSectionFit,frozenParagraphFit,isDraft,printPermission,cert.id,sanadBody,cert.notes,typography,headingOverride,qiraatHeading,headingOffsetMm,footerOffsetMm,contentScalePercent,styledPhrases,textTopMm,centerFits,footerName,issuerArtStatus,signatureStatus]);
  const printCertificate=()=>{if(preparingIssuerArtwork){toast.error('انتظر تجهيز رسم المجيز للطباعة');return;}if(measureOverflow()){toast.error(overflowDiagnostic.current);return;}window.print();};
  const captureSelection=()=>{
    const selection=window.getSelection();
    if(!selection||selection.isCollapsed||!sanadElement.current)return;
    const text=selection.toString().replace(/\uFE91\u0640?/gu,'ب').replace(/ب\u0640(?=\p{M})/gu,'ب').trim();
    if(!text||text.length>300||!sanadBody?.includes(text))return;
    const range=selection.getRangeAt(0);
    if(!sanadElement.current.contains(range.commonAncestorContainer))return;
    setSelectedPhrase(text);
    const previous=styledPhrases.find(x=>x.text===text);
    if(previous){setPhraseFont(previous.font);setPhraseSize(previous.size);setPhraseColor(previous.color);}
  };
  const applyPhrase=()=>{
    const text=selectedPhrase.trim();if(!text||!sanadBody?.includes(text))return;
    setStyledPhrases(prev=>[...prev.filter(p=>p.text!==text),{text,font:phraseFont,size:phraseSize,color:phraseColor}]);
    window.getSelection()?.removeAllRanges();
  };

  const [exporting,setExporting]=useState(false);
  // Native print/PDF preserves selectable Arabic text and vector SVG masks.
  // The older html-to-image -> PNG -> PDF path rasterized the entire A4 page.
  const savePdf=async(image=false)=>{
    if(preparingIssuerArtwork){toast.error('انتظر تجهيز رسم المجيز للطباعة');return;}
    if(printPermission!=='allowed'||!printArea.current)return;
    if(measureOverflow()){toast.error(overflowDiagnostic.current);return;}
    setExporting(true);
    printArea.current.classList.add('certificate-export-original-paper');
    try{
      // An open draft can outlive a correction. Revalidate just before export;
      // don't export stale DOM or reset the user's unsaved print settings.
      if(isDraft){
        const fresh=await certificateDraftPreview({certificateId:cert.id});
        if(!draftData||fresh.chain!==draftData.chain){
          setDraftData(null);setPrintPermission('checking');setPreviewAttempt(v=>v+1);
          toast.error('تغير نص السند؛ راجع المعاينة الجديدة قبل حفظ PDF');
          return;
        }
      }
      await document.fonts.ready;
      await Promise.all(Array.from(printArea.current.querySelectorAll('img')).map(img=>img.decode().catch(()=>{})));
      if(measureOverflow()){toast.error(overflowDiagnostic.current);return;}
      // iOS Safari's native print sheet often does not provide a reliable PDF
      // download. Keep a dedicated high-resolution file/share fallback there.
      if(/iPhone|iPad|iPod/i.test(navigator.userAgent)||
         (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)){
        await exportCertificatePdf(printArea.current,`ijazah-${cert.registrationNumber||cert.certificateNumber||cert.studentName}.pdf`);
      }else{
        // Desktop PDF retains native text/heading vectors; issuer images are 600dpi.
        window.print();
      }
    }catch(e){console.error(e);if(isDraft){setDraftData(null);setPrintPermission('blocked');setPrintMessage(e instanceof Error?e.message:'تعذرت معاينة هذه المسودة');}toast.error('تعذّر فتح نافذة الطباعة');}
    finally{printArea.current?.classList.remove('certificate-export-original-paper');setExporting(false);}
  };
  const areaStyle=(area:Area):React.CSSProperties=>{const t=typography[area],scale=(t.scalePercent??100)/100,fit=autoFitApplicable&&(area==='sanad'||area==='conclusion');return {fontFamily:`'${t.font}', serif`,fontWeight:t.font==='Sakkal Kitab'?700:undefined,fontSynthesis:t.font==='Sakkal Kitab'?'none':undefined,fontSize:fit?`calc(${(area==='sanad'?9.5:+(t.size*1.1).toFixed(2))*scale}pt * var(--sanad-auto-font, 1))`:`${(area==='sanad'?9.5:+(t.size*1.1).toFixed(2))*scale}pt`,lineHeight:fit?(t.lineSpacing?`calc(${t.lineSpacing} * var(--sanad-auto-line, 1))`:area==='sanad'?`calc(${16*scale}pt * var(--sanad-auto-line, 1))`:undefined):t.lineSpacing??(area==='sanad'?`${16*scale}pt`:undefined),color:resolvedColor(t.color,borderColor,accentColor),textAlign:(isDraft||t.lastLineAlignment)?'justify':t.alignment??(area==='conclusion'?'center':undefined),textAlignLast:t.lastLineAlignment??(isDraft?(t.alignment==='center'||area==='conclusion'?'center':'right'):undefined),textIndent:t.firstLineIndent!==undefined?`${t.firstLineIndent}mm`:undefined,'--certificate-text-scale':fit?`calc(${scale} * var(--sanad-auto-font, 1))`:scale,'--certificate-paragraph-gap':t.paragraphSpacing!==undefined?`${t.paragraphSpacing}pt`:undefined,'--certificate-alignment':(isDraft||t.lastLineAlignment)?'justify':t.alignment??(area==='conclusion'?'center':undefined),'--certificate-last-alignment':t.lastLineAlignment??(isDraft?(t.alignment==='center'||area==='conclusion'?'center':'right'):undefined),'--certificate-line-height':t.lineSpacing?`${t.lineSpacing*(area==='sanad'?9.5:+(t.size*1.1).toFixed(2))*scale}pt`:undefined,'--certificate-first-indent':t.firstLineIndent!==undefined?`${t.firstLineIndent}mm`:undefined} as React.CSSProperties;};
  const printSettings=()=>{const next={...typography};for(const area of ['sanad','conclusion'] as const)next[area]={...next[area],alignment:'justify',lastLineAlignment:modernQiraat?(area==='conclusion'?'center':'right'):next[area].lastLineAlignment??(next[area].alignment==='center'||area==='conclusion'?'center':'right')};if(matnDocument){const {svgHeightPt,headingGapMm,scalePercent,...reading}=next.reading;next.reading=reading;}return {...(issuerNumber==='03'?{issuerThirdLine}:{}),borderColor,accentColor,headingOffsetMm,footerOffsetMm,signatureOffsetMm,contentScalePercent,...(reduceGaps&&sectionFitStep.current?{sectionFitStep:sectionFitStep.current}:{}),...(reduceGaps?{paragraphFitStep:paragraphFitStep.current}:{}),...(autoFitApplicable?{sanadAutoFitStep:sanadFitStep.current}:{}),typography:next,phrases:styledPhrases,...(!matnDocument?{qiraatHeading:qiraatHeading??null}:{}),...(matnDocument?{matnHeading:headingOverride===undefined?(typography.reading.svgHeightPt!==undefined||typography.reading.headingGapMm!==undefined||typography.reading.scalePercent!==undefined?resolvedHeading:null):headingOverride}:{})};};
  const saveFormat=async()=>{
    if(!isDraft||readOnly||previewPalette||savingFormat)return;
    if(measureOverflow()){toast.error('أصلح تداخل النص أو التذييل قبل حفظ التنسيق');return;}
    setSavingFormat(true);
    try{
      await certificateDraftFormatting({action:'save',certificateId:cert.id,settings:{...printSettings(),reduceGaps}});
      toast.success('حُفظ تنسيق هذه الشهادة كمسودة — دون اعتماد نهائي');
    }catch(e){toast.error(e instanceof Error?e.message:'تعذر حفظ تنسيق المسودة');}
    finally{setSavingFormat(false);}
  };
  const restoreSystemFormat=async()=>{
    if(!isDraft||readOnly||previewPalette||savingFormat)return;
    setSavingFormat(true);
    try{
      await certificateDraftFormatting({action:'reset',certificateId:cert.id});
      const fresh=await certificateDraftPreview({certificateId:cert.id});
      setDraftData(fresh);
      loadFormatting(fresh.formatting);
      toast.success('استُعيد تنسيق النظام الأصلي لهذه الشهادة');
    }catch(e){toast.error(e instanceof Error?e.message:'تعذر استعادة تنسيق النظام');}
    finally{setSavingFormat(false);}
  };
  const inspectBatch=async():Promise<BatchPreflight|null|undefined>=>{
    if(printPermission==='blocked')throw Error(printMessage||'Certificate unavailable');
    if(frame.error)throw Error('تعذر تحميل إطار الشهادة');
    if(hasNumberedArtwork&&issuerArtStatus==='error')throw Error('تعذر تجهيز رسم المجيز للطباعة');
    if(hasIssuerSignature&&signatureStatus==='error')throw new Error('تعذر تحميل توقيع المجيز');
    if(printPermission!=='allowed'||!layoutChecked||preparingIssuerArtwork||!printArea.current)return undefined;
    if(!activeSanad?.chain?.trim()||!footerName||!cert.registrationNumber)throw Error('بيانات الشهادة غير مكتملة');
    if(isDraft&&(!draftData||draftData.source!=='current'))throw Error('تعذر التحقق من المصدر الحالي');
    if(!isDraft&&(!cert.snapshotChain||!cert.snapshotFormatting))throw Error('النسخة النهائية غير متاحة');
    const page=printArea.current;
    await document.fonts.ready;
    const fonts=new Set<string>();
    for(const node of Array.from(page.querySelectorAll<HTMLElement>('*'))){
      if(!node.textContent?.trim()||node.children.length)continue;
      const style=getComputedStyle(node),family=style.fontFamily.split(',')[0].replace(/['"]/g,'').trim();
      if(['KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','DigitalKhattV2','QCF2','Hafs29','Hafs34','KFGQPC Symbols'].includes(family))fonts.add(style.fontWeight+' 12px "'+family+'"');
    }
    for(const font of fonts){const loaded=await document.fonts.load(font);if(!loaded.length||loaded.some(f=>f.status!=='loaded'))throw Error('تعذر تحميل خط الشهادة: '+font);}
    await Promise.all(Array.from(page.querySelectorAll('img')).map(img=>img.decode()));
    const masks=new Set<string>();
    for(const node of Array.from(page.querySelectorAll<HTMLElement>('.certificate-ornament,.certificate-custom-border,.certificate-header-art *'))){
      const style=getComputedStyle(node);const mask=style.maskImage||style.webkitMaskImage;
      for(const match of mask.matchAll(/url\(["']?(.*?)["']?\)/g))masks.add(match[1]);
      if(node.matches('.certificate-ornament,.certificate-custom-border,.certificate-basmalah-svg,.certificate-ijazah-svg,.certificate-reading-svg-piece')&&(!mask||mask==='none'))throw Error('رسم الشهادة غير متاح');
    }
    await Promise.all([...masks].map(src=>{const img=new Image();img.src=src;return img.decode().catch(()=>{throw Error('تعذر تحميل رسم الشهادة');});}));
    await new Promise<void>(resolve=>scheduleLayout(()=>scheduleLayout(resolve,true),true));
    if(!page.isConnected||Math.abs(page.offsetWidth-297*96/25.4)>2||Math.abs(page.offsetHeight-210*96/25.4)>2)throw Error('A4 landscape size mismatch');
    if(measureOverflow()){
      const footer=footerArea.current;
       const edge=footer?.getBoundingClientRect().bottom??0;
       const overflowNodes=footer?Array.from(footer.querySelectorAll<HTMLElement>('*')).flatMap(node=>{
         const box=node.getBoundingClientRect();
         const directText=Array.from(node.childNodes).filter(child=>child.nodeType===Node.TEXT_NODE&&child.textContent?.trim());
         const textBottom=Math.max(box.bottom,...directText.map(child=>{const range=document.createRange();range.selectNodeContents(child);return range.getBoundingClientRect().bottom;}));
         return textBottom>edge+0.5?[{tag:node.tagName,classes:node.className,boxBottom:Math.round(box.bottom-edge),textBottom:Math.round(textBottom-edge)}]:[];
       }).sort((a,b)=>b.textBottom-a.textBottom).slice(0,8):[];
       console.warn('CERTIFICATE_BATCH_OVERFLOW',overflowDiagnostic.current,JSON.stringify(overflowNodes));
      throw Error(overflowDiagnostic.current);
    }
    if(!isDraft)return null;
    const fresh=await certificateDraftPreview({certificateId:cert.id});
    const expectedPreview=await previewDigest(draftData);
    if(await previewDigest(fresh)!==expectedPreview)throw Error('تغيرت المعاينة؛ أعد الفحص');
    return {certificateId:cert.id,registrationNumber:cert.registrationNumber,expectedChain:draftData!.chain,expectedPreview,settings:printSettings()};
  };
  useImperativeHandle(batchControl,()=>({
    inspect:inspectBatch,
    preview:async()=>{
      if(!isDraft||!printArea.current||measureOverflow())throw Error('تعذرت معاينة المسودة');
      return captureDraftPage(printArea.current);
    },
    capture:async(vector=false)=>{const result=await inspectBatch();if(result===undefined)return undefined;if(!printArea.current)throw Error('Certificate not ready');return vector?vectorPage(printArea.current):captureBulkPage(printArea.current);}
  }));
  const approveFinal=async()=>{
    if(readOnly||previewPalette||!isDraft||printPermission!=='allowed'||preparingIssuerArtwork)return;
    if(measureOverflow()){toast.error('لا يمكن اعتماد الشهادة قبل معالجة تجاوز مساحة الطباعة.');return;}
    setFinalizing(true);
    try{
      if(!draftData)throw Error('راجع معاينة الشهادة أولًا');
      const result=await finalizeCertificate({certificateId:cert.id,settings:printSettings(),expectedChain:draftData.chain});
      setConfirmFinal(false);
      toast.success('اعتمدت الشهادة وأُنشئت نسختها النهائية');
      onFinalized(result);
    }catch(e){toast.error(e instanceof Error?e.message:'تعذر اعتماد الشهادة');}
    finally{setFinalizing(false);}
  };
  if(printPermission!=='allowed')return <div className="min-h-screen bg-muted p-6" dir="rtl"><Toaster/><div className="mx-auto max-w-2xl space-y-4 rounded-lg border bg-background p-6"><Button variant="outline" onClick={onClose}>رجوع</Button><h2 className="font-semibold">{isDraft?'معاينة الشهادة':'الشهادة النهائية'}</h2><p role={printPermission==='checking'?'status':'alert'} className="text-sm">{printPermission==='checking'?'جارٍ إعداد الشهادة…':printMessage}</p>{printPermission==='blocked'&&<Button variant="outline" onClick={()=>setPreviewAttempt(v=>v+1)}>إعادة المحاولة</Button>}</div></div>;
  return (
    <div className="certificate-print-screen min-h-screen bg-muted py-6"><Toaster />
      <div className="no-print container mx-auto px-4 mb-4 flex flex-wrap justify-between gap-3">
        <Button variant="outline" onClick={onClose}><ArrowRight className="h-4 w-4 me-2" /> رجوع</Button>
        <div className="flex flex-wrap items-center gap-3" dir="rtl">
          {isDraft&&<span className="text-sm font-semibold">{previewPalette?'معاينة الألوان غير المحفوظة · لا يتم اعتماد الشهادة هنا':'معاينة · مسودة'}</span>}
          {isDraft&&draftData?.source==='saved'&&<span className="text-xs text-muted-foreground">سند محفوظ سابقًا</span>}
          <label className="flex items-center gap-2 text-sm font-semibold">اللون الأساسي <input type="color" disabled={!isDraft||!!previewPalette} value={borderColor} onChange={e=>setBorderColor(e.target.value)} className="h-9 w-12 rounded border disabled:cursor-default" /></label>
          <label className="flex items-center gap-2 text-sm font-semibold">اللون الثانوي <input type="color" disabled={!isDraft||!!previewPalette} value={accentColor} onChange={e=>setAccentColor(e.target.value)} className="h-9 w-12 rounded border disabled:cursor-default" /></label>
          {frame.pending&&<span role="status">{frame.error?<><span>تعذر تحميل إطار الشهادة</span> <Button variant="outline" size="sm" onClick={frame.retry}>إعادة المحاولة</Button></>:'جارٍ تجهيز إطار الشهادة…'}</span>}
          {hasIssuerSignature&&signatureStatus!=='ready'&&<span role="status" className="text-sm">{signatureStatus==='error'?<>تعذر تحميل توقيع المجيز <Button variant="outline" size="sm" onClick={()=>setSignatureRetry(v=>v+1)}>إعادة المحاولة</Button></>:'جارٍ تجهيز توقيع المجيز...'}</span>}
          {hasNumberedArtwork&&issuerArtStatus!=='ready'&&<span role="status" className="text-sm">{issuerArtStatus==='error'?<><span>تعذر تجهيز رسم المجيز للطباعة.</span><Button variant="outline" size="sm" onClick={()=>setIssuerArtRetry(v=>v+1)}>إعادة المحاولة</Button></>:'جارٍ تجهيز رسم المجيز للطباعة…'}</span>}
          {isDraft&&<Button variant="default" disabled={preparingIssuerArtwork||exporting||overflow||!layoutChecked} onClick={()=>void savePdf()}>{exporting?'جارٍ التحضير…':'معاينة PDF متجه بدون اعتماد'}</Button>}
          {isDraft&&<Button variant="outline" disabled={preparingIssuerArtwork||exporting||overflow||!layoutChecked} onClick={()=>void savePdf(true)}>معاينة PDF مصوّر</Button>}
          {isDraft?<Button disabled={readOnly||!!previewPalette||preparingIssuerArtwork||finalizing||overflow||!layoutChecked} onClick={()=>setConfirmFinal(true)}><CheckCircle2 className="h-4 w-4 me-2"/> {readOnly||previewPalette?'معاينة للقراءة فقط':'اعتماد نهائي'}</Button>:<>
            <Button disabled={preparingIssuerArtwork||overflow||!layoutChecked} onClick={printCertificate}><Printer className="h-4 w-4 me-2"/> طباعة</Button>
            <Button variant="secondary" disabled={preparingIssuerArtwork||exporting||overflow||!layoutChecked} onClick={()=>void savePdf()}>{exporting?'جارٍ التحضير…':'حفظ PDF متجه'}</Button>
            <Button variant="outline" disabled={preparingIssuerArtwork||exporting||overflow||!layoutChecked} onClick={()=>void savePdf(true)}>PDF مصوّر بدقة عالية</Button>
          </>}
        </div>
      </div>
      {isDraft&&<details className="certificate-settings-panel no-print container mx-auto px-4 mb-4" dir="rtl">
        <summary className="cursor-pointer font-semibold">تنسيق الشهادة</summary>
        <fieldset disabled={readOnly||!!previewPalette||savingFormat} className="mt-3 space-y-4 rounded-xl border bg-background p-4">
          {isDraft&&issuerNumber==='03'&&<label className="flex flex-wrap items-center gap-2 text-sm font-medium">
            السطر الثالث للمجيز
            <select className="rounded border bg-background p-2" value={issuerThirdLine}
              onChange={event=>setIssuerThirdLine(event.target.value==='dua'?'dua':'kahf')}>
              <option value="kahf">المدرّس بجامع الكهف بمدينة الرياض</option>
              <option value="dua">الدعاء</option>
            </select>
          </label>}
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium">الحجم العام ٪
              <input aria-label="حجم النص والرسوم ٪" type="number" min={50} max={150} step={1}
                className="ms-2 w-24 rounded border bg-background p-2" value={contentScalePercent}
                onChange={e=>{
                  const value=e.target.valueAsNumber;
                  if(Number.isFinite(value))setContentScalePercent(Math.max(50,Math.min(150,value)));
                }}/>
            </label>
            <Button type="button" variant="outline" onClick={()=>setContentScalePercent(100)}>١٠٠٪</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium">الجزء
              <select aria-label="جزء الشهادة" className="ms-2 rounded border bg-background p-2"
                value={activeArea} onChange={e=>setActiveArea(e.target.value as Area)}>
                {Object.entries(labels).filter(([key])=>key!=='shaykh').map(([key,label])=>
                  <option key={key} value={key}>{key==='reading'?'العنوان':key==='conclusion'?'الخاتمة':label}</option>
                )}
              </select>
            </label>
            <span className="text-xs text-muted-foreground">معاينة مباشرة</span>
          </div>
          {activeArea==='reading'&&matnDocument&&
            <div className="w-full space-y-2">
              <p className="text-sm font-semibold">تنسيق SVG، الفواصل بين أجزاء المتن، وموضع الخاتمة</p>
              <p className="text-xs text-muted-foreground">{headingOverride===null?'التصميم الأصلي للمتن':headingOverride?'تخصيص هذه الشهادة فقط':'التصميم المعتمد من المتن، مع إمكانية تخصيصه للشهادة'}</p>
              <MatnHeadingControls name={matnDocument.bookName} artworkNumber={matnDocument.headingArtworkNumber}
                value={resolvedHeading} onChange={setHeadingOverride} onReset={()=>setHeadingOverride(null)}
                artwork={activeArtwork} base={activeArtworkBase} primary={borderColor} secondary={accentColor} showPreview={false}/>
            </div>
          }
          {activeArea==='reading'&&!matnDocument&&
           <QiraatHeadingControls value={qiraatHeading??{}} onChange={setQiraatHeading} onReset={()=>setQiraatHeading(null)}/>}
          <details className="rounded-lg border p-3 space-y-3" aria-label="مواضع عنوان الإجازة والختم">
            <summary className="cursor-pointer text-sm font-semibold"><span className="inline-flex items-center gap-2"><MoveVertical size={16}/> موضع العنوان والختم</span></summary>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-center justify-between gap-2 text-sm">العنوان (mm)
                <input aria-label="رفع أو خفض عنوان الإجازة" type="number" min={-12} max={12} step={0.5}
                  className="ms-2 w-24 rounded border bg-background p-2"
                  value={headingOffsetMm} onChange={e=>{
                    if(!Number.isFinite(e.target.valueAsNumber))return;
                    setHeadingOffsetMm(Math.max(-12,Math.min(12,e.target.valueAsNumber)));
                  }}/>
              </label>
              <label className="flex items-center justify-between gap-2 text-sm">الختم والتذييل (mm)
                <input aria-label="رفع أو خفض الختم ومعلومات المجيز" type="number" min={-15} max={4} step={0.5}
                  className="ms-2 w-24 rounded border bg-background p-2"
                  value={footerOffsetMm} onChange={e=>{
                    if(!Number.isFinite(e.target.valueAsNumber))return;
                    setFooterOffsetMm(Math.max(-15,Math.min(4,e.target.valueAsNumber)));
                  }}/>
              </label>
              {hasIssuerSignature&&<label className="flex items-center justify-between gap-2 text-sm">موضع التوقيع عموديًا (مم)<input aria-label="موضع التوقيع عموديًا" type="number" min={-2} max={0} step={0.5} className="ms-2 w-24 rounded border bg-background p-2" value={signatureOffsetMm} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber))setSignatureOffsetMm(Math.max(-2,Math.min(0,e.target.valueAsNumber)));}}/></label>}
            </div>
            <p className="text-xs text-muted-foreground">− لأعلى · + لأسفل · يُمنع الحفظ عند التداخل.</p>
          </details>
          <div className="grid gap-3 sm:grid-cols-2">
            {([{key:'scalePercent',label:'حجم الجزء ٪',min:50,max:150,step:1,value:100},
              {key:'lineSpacing',label:'تباعد الأسطر',min:1,max:3,step:0.1,value:activeArea==='sanad'?1.68:1.6},
              {key:'paragraphSpacing',label:'المسافة بين الفقرات (pt)',min:0,max:30,step:1,value:matnDocument?6:3},
              {key:'firstLineIndent',label:'إزاحة أول سطر (mm)',min:0,max:25,step:1,value:0}] as const)
              .filter(c=>activeArea!=='reading').map(c=>
                <label key={c.key} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">{c.key==='paragraphSpacing'?'بين الفقرات (pt)':c.key==='firstLineIndent'?'أول سطر (mm)':c.label}
                  <input aria-label={c.label} className="ms-2 w-20 rounded border bg-background p-2"
                    type="number" min={c.min} max={c.max} step={c.step} value={typography[activeArea][c.key]??c.value}
                    onChange={e=>{
                      if(!e.target.value||!Number.isFinite(e.target.valueAsNumber))return;
                      const value=Math.max(c.min,Math.min(c.max,e.target.valueAsNumber));
                      setTypography(prev=>({...prev,[activeArea]:{...prev[activeArea],[c.key]:value}}));
                    }}/>
                </label>
              )}
            {activeArea==='sanad'&&isDraft&&
              <label className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                <input type="checkbox" checked={reduceGaps} onChange={e=>setReduceGaps(e.target.checked)}/>
                تقليل المسافة بين الفقرات تلقائيًا عند تجاوز مساحة الطباعة
              </label>}
            {activeArea==='reading'&&!matnDocument&&
             <details className="w-full rounded-md border p-2">
              <summary className="cursor-pointer text-sm">خيارات العنوان القديمة (للتوافق مع الشهادات المحفوظة)</summary>
              <div className="mt-2 flex flex-wrap gap-3">
               <label className="text-sm">تكبير جميع الرسوم سابقًا (%)
                <input aria-label="تكبير جميع الرسوم سابقًا" type="number" min={50} max={150} step={1}
                 className="ms-2 w-20 rounded border bg-background p-2" value={typography.reading.scalePercent??100}
                 onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))setTypography(prev=>({...prev,reading:{...prev.reading,scalePercent:Math.max(50,Math.min(150,n))}}));}}/>
               </label>
               <label className="text-sm">المسافة القديمة بعد رسوم العنوان (mm)
                <input aria-label="المسافة القديمة بعد رسوم العنوان" type="number" min={0} max={20} step={0.5}
                 className="ms-2 w-20 rounded border bg-background p-2" value={typography.reading.headingGapMm??2}
                 onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))setTypography(prev=>({...prev,reading:{...prev.reading,headingGapMm:Math.max(0,Math.min(20,n))}}));}}/>
               </label>
              </div>
             </details>
            }
            {activeArea==='conclusion'&&
              <label className="text-sm">رفع أو خفض الخاتمة (mm)
                <input aria-label="رفع أو خفض الخاتمة" className="ms-2 w-20 rounded border bg-background p-2"
                  type="number" min={-15} max={15} step={0.5}
                  value={matnDocument?resolvedHeading.conclusionOffsetMm??0:typography.conclusion.offsetMm??0}
                  onChange={e=>{
                    if(!Number.isFinite(e.target.valueAsNumber))return;
                    const n=Math.max(-15,Math.min(15,e.target.valueAsNumber));
                    if(matnDocument)setHeadingOverride({...resolvedHeading,conclusionOffsetMm:n});
                    else setTypography(prev=>({...prev,conclusion:{...prev.conclusion,offsetMm:n}}));
                  }}/>
                <span className="block text-xs text-muted-foreground">السالب للرفع، والموجب للخفض.</span>
              </label>
            }
            {activeArea!=='reading'&&!modernQiraat&&
              <label className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">آخر سطر
                <select aria-label="محاذاة آخر سطر" className="ms-2 rounded border bg-background p-2"
                  value={typography[activeArea].lastLineAlignment??(typography[activeArea].alignment==='center'||activeArea==='conclusion'?'center':'right')}
                  onChange={e=>setTypography(prev=>({...prev,[activeArea]:{...prev[activeArea],alignment:'justify',lastLineAlignment:e.target.value==='center'?'center':'right'}}))}>
                  <option value="right">يمين</option><option value="center">وسط</option>
                </select>
              </label>
            }
          </div>
          <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t bg-background py-3">
            <Button type="button" disabled={savingFormat} onClick={()=>void saveFormat()}>
              {savingFormat?'جارٍ الحفظ…':'حفظ التنسيق'}
            </Button>
            <Button type="button" variant="outline" disabled={savingFormat} onClick={()=>void restoreSystemFormat()}>
              إعادة الضبط
            </Button>
            <p className="text-xs text-muted-foreground">لهذه المسودة فقط</p>
          </div>
        </fieldset>
      </details>}
      {overflow&&<div role="alert" className="certificate-settings-panel no-print container mx-auto px-4 mb-4"><div className="rounded-lg border border-destructive bg-background p-4 text-destructive" dir="rtl"><strong>تنبيه: محتوى الشهادة يتجاوز المساحة الآمنة للطباعة.</strong><p>{warningText}</p></div></div>}
      <CertificateViewport paperOnly={!!batchControl}>
        <div ref={printArea} className={`print-area mx-auto bg-white shadow-xl relative ${centerFits?'certificate-auto-center-fit':''} ${printMode==='qr'?'certificate-qr-footer':''}`} style={{ width: '297mm', height: '210mm', boxSizing: 'border-box', padding: `var(--sanad-text-top, 52.8mm) 16mm 16mm`, '--sanad-text-top':`${textTopMm}mm`, '--certificate-heading-offset':`${headingOffsetMm}mm`, '--certificate-footer-offset':`${footerOffsetMm}mm`, '--certificate-route-source-font':modernSanadEmphasis||routeEmphasis.routeSourceFont==='Sakkal Kitab'?"'Sakkal Kitab'":"'KSA Regular'", '--certificate-primary':borderColor, '--certificate-secondary':accentColor, color:'#202020' } as React.CSSProperties}>
          {frameName?(frame.src?<img alt="" data-certificate-frame={frameName} data-frame-color={borderColor} src={frame.src} style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none"}}/>:null):<CertificateBorder number={sharedHeading?resolvedHeading.borderNumber:undefined} color={borderColor} artwork={activeArtwork} base={activeArtworkBase||undefined}/>}
          <div ref={contentLayout} className={`certificate-scaled-content ${fixedContentLayout?'certificate-fixed-content':''}`} style={{'--certificate-content-scale':contentScalePercent/100,'--certificate-artwork-scale':contentScalePercent/100} as React.CSSProperties}>
          <CertificateHeading artwork={activeArtwork} artworkBase={activeArtworkBase||undefined} ref={headerArea} heading={readingLabel} primary={borderColor} secondary={accentColor} matnArtworkNumber={matnDocument?.headingArtworkNumber} matnSettings={sharedHeading?resolvedHeading:undefined} matnHeightPt={typography.reading.svgHeightPt??(isDraft&&matnDocument?15:undefined)} scalePercent={typography.reading.scalePercent} qiraatSettings={matnDocument?undefined:qiraatHeading??undefined} useMatnArtwork={modernMatnLayout} readingStyle={areaStyle('reading')} preserveHistoricalRoute={!isDraft&&!snapshotArtwork}/>
          {sakkalPrintNodes(<div className="certificate-content relative z-10 h-full flex flex-col items-center text-center certificate-text" dir="rtl">
            <div ref={bodyArea} className="certificate-body-content w-full" style={{zoom:contentScalePercent/100,width:'100%','--certificate-content-scale':autoFitApplicable?'var(--sanad-auto-font, 1)':1} as React.CSSProperties}>
            {sanadBody?.trim() ? (
              <div ref={sanadElement} data-has-conclusion={hasConclusion||undefined} onMouseUp={captureSelection} onKeyUp={captureSelection} className={`certificate-composed-sanad w-full whitespace-pre-line${modernSanadEmphasis?' certificate-draft-prophet-color':''}${modernQiraat?' certificate-qiraat-v2':''}`} dir="rtl" style={{...areaStyle('sanad'),'--conclusion-last-line':typography.conclusion.lastLineAlignment??'center','--certificate-conclusion-offset':`${typography.conclusion.offsetMm??0}mm`} as React.CSSProperties}>{matnDocument?<div style={{'--matn-primary':borderColor,'--matn-secondary':accentColor} as React.CSSProperties}><MatnPreview {...matnDocument} fitParagraphs={reduceGaps} headingSettings={sharedHeading?resolvedHeading:undefined} legacyAlignment={!isDraft&&!matnDocument.editorVersion} bare studentName={cert.studentName} teacherName={footerName} certificateFont={typography.sanad.font} phraseOverrides={styledPhrases} justifyParagraphs={isDraft||!!typography.sanad.lastLineAlignment} centerConclusion={modernMatnLayout} legacySpacing={!modernMatnLayout} bodyStyle={modernMatnLayout?{lineHeight:typography.sanad.lineSpacing,marginBlockEnd:typography.sanad.paragraphSpacing!==undefined?`${typography.sanad.paragraphSpacing}pt`:'6pt',textIndent:typography.sanad.firstLineIndent!==undefined?`${typography.sanad.firstLineIndent}mm`:undefined,textAlign:'justify',textAlignLast:typography.sanad.lastLineAlignment??(typography.sanad.alignment==='center'?'center':'right')}:undefined} conclusionStyle={modernMatnLayout?areaStyle('conclusion'):undefined}/></div>:renderSanadWithConclusion(inlineOpening(sanadBody.trim()), borderColor,accentColor,areaStyle('conclusion'), [...sharedPhrases.filter(p=>!styledPhrases.some(x=>x.text===p.text)), ...styledPhrases],modernSanadEmphasis,modernSanadEmphasis?readingLabel:'',modernQiraat)}</div>
            ) : (
              <>
                <p className="mt-6">الحمد لله الذي أنزل القرآن، والصلاة والسلام على من أُرسل بالهدى والفرقان، أمَّا بعدُ، فقد قرأ عليَّ الأخ الكريم <span className="certificate-name mx-2 font-bold" style={{color:accentColor}}>{cert.studentName}</span> القرآن الكريم كاملاً {cert.qiraahName && <>ب<span className="font-bold" style={{color:accentColor}}>{cert.qiraahName}</span></>}، وقد أتمّ ختمته بتاريخ <span className="font-bold">{arDate(cert.completionDate)}</span>، فأجزته بما قرأ عليَّ بالسند المتصل إلى رسول الله <span className="certificate-salawat" style={{color:accentColor}}>ﷺ</span>.</p>
              </>
            )}
            {cert.notes && <p className="mt-2">{cert.notes}</p>}
            </div>
            <div ref={footerArea} className={`certificate-footer mt-auto ${matnDocument&&linkedFooter?'certificate-footer-linked':''}${modernSanadEmphasis?' certificate-modern-footer':''}`} dir="rtl" style={matnDocument&&linkedFooter?{width:`${resolvedHeading.bodyWidthMm??265}mm`,maxWidth:'100%',marginInline:'auto','--footer-date-inset':`${8*(resolvedHeading.bodyWidthMm??265)/265}mm`} as React.CSSProperties:undefined}>
              <table className={marks?'certificate-footer-table certificate-guest-marks':'certificate-footer-table'} role="presentation"><colgroup><col style={{width:'33.333333%'}}/><col style={{width:'33.333334%'}}/><col style={{width:'33.333333%'}}/></colgroup>
                <tbody>
                  <tr className="certificate-footer-head" style={marks?{transform:"translateY(-6mm)"}:undefined}>
                    <td className="certificate-footer-heading certificate-footer-right certificate-footer-verification-title"></td>
                    <td className="certificate-footer-heading certificate-footer-center">المجيز</td>
                    <td className="certificate-footer-heading certificate-footer-left">توقيع المجيز</td>
                  </tr>
                  <tr className="certificate-footer-details">
                    <td className={`certificate-footer-right certificate-footer-qr-cell ${printMode==='number'?'certificate-footer-number-only':''}`}>
                      <div className="certificate-footer-verification">
                        {marks&&<img alt="الختم" src={webp(marks.stamp)} style={{display:'block',width:'54mm',maxWidth:'none',height:'34.1mm',objectFit:'contain',...(printMode==='number'?{position:'absolute',bottom:0,right:stampInset+'mm'}:{alignSelf:'flex-start',marginBottom:'1mm',transform:'translateX(-5mm)'})}}/>}
                        {printMode==='qr'&&<CertificateQR url={verificationUrl||historicalQrPlaceholderUrl} primary={borderColor} secondary={accentColor}/>}
                        {printMode!=='none'&&<span className="certificate-registration-number" dir="rtl">المسجل برقم: (<RegistrationNumber value={cert.registrationNumber||'—'}/>)</span>}
                        {printMode==='qr'&&!verificationUrl&&<span className="certificate-qr-preview-label">نموذج فقط — غير مُعتمد</span>}
                      </div>
                    </td>
                    <td className="certificate-footer-center certificate-footer-mujeez">
                      {marks?<div role="img" aria-label={footerName} style={{display:'grid',gap:'.58mm'}}>
                        {nameArt(marks.name,nameRatio,borderColor)}
                        {nameArt(marks.line,marks.long?47/510:59/510,accentColor)}
                      </div>:hasNumberedArtwork?<div className="certificate-numbered-artwork" role="img" aria-label={footerName}><PrintSafeIssuerArtwork artwork={issuerArtwork} base={activeArtworkBase} primary={borderColor} secondary={accentColor} onStatus={setIssuerArtStatus} retry={issuerArtRetry}/>
                        {!issuerArtwork.some(a=>a.line==='line-02')&&footerProfile.showScientificQualification&&footerProfile.scientificQualification?.trim()&&<div className="certificate-footer-qualification" style={footerLineStyle('qualification')}>{footerProfile.scientificQualification.trim()}</div>}
                        {!issuerArtwork.some(a=>a.line==='line-03')&&<>{(footerProfile.showTeachingRole&&footerProfile.teachingRole?.trim()||footerProfile.showMadrasaName&&footerProfile.madrasaName?.trim())&&<div className="certificate-footer-madrasa-line" style={footerLineStyle('teaching')}>{[footerProfile.showTeachingRole?footerProfile.teachingRole.trim():'',footerProfile.showMadrasaName?footerProfile.madrasaName.trim():''].filter(Boolean).join(' ')}</div>}{footerProfile.showMadrasaPlace&&footerProfile.madrasaPlace?.trim()&&<div className="certificate-footer-place" style={footerLineStyle('place')}>{footerProfile.madrasaPlace.trim()}</div>}</>}
                      </div>:zakaullahArtwork?<div className="certificate-zakaullah-artwork" role="img" aria-label={footerName}>
                        {['zakaullah.svg','zakaullah-02.svg','zakaullah-03.svg'].map((file,i)=><span key={file} aria-hidden="true" className={`certificate-zakaullah-line certificate-zakaullah-line-${i+1}`} style={{WebkitMaskImage:`url("${assetBase()}/svg/${file}")`,maskImage:`url("${assetBase()}/svg/${file}")`}}/>)}
                      </div>:<>
                      <div className="certificate-footer-name" style={footerLineStyle('name')}>{footerName}</div>
                      {footerProfile.showScientificQualification && footerProfile.scientificQualification?.trim() && <div className="certificate-footer-qualification" style={footerLineStyle('qualification')}>{footerProfile.scientificQualification.trim()}</div>}
                      {(footerProfile.showTeachingRole && footerProfile.teachingRole?.trim() || footerProfile.showMadrasaName && footerProfile.madrasaName?.trim()) && <div className="certificate-footer-madrasa-line" style={footerLineStyle('teaching')}>{[footerProfile.showTeachingRole ? footerProfile.teachingRole.trim() : '',footerProfile.showMadrasaName ? footerProfile.madrasaName.trim() : ''].filter(Boolean).join(' ')}</div>}
                      {footerProfile.showMadrasaPlace && footerProfile.madrasaPlace?.trim() && <div className="certificate-footer-place" style={footerLineStyle('place')}>{footerProfile.madrasaPlace.trim()}</div>}
                      </>}
                    </td>
                    <td className="certificate-footer-left certificate-footer-signature" style={marks?{position:"relative"}:undefined}>
                    {marks&&<img alt="توقيع المجيز" src={webp(marks.signature)} style={{position:'absolute',left:'50%',transform:marks.long?'translateX(-50%)':'translateX(-50%) rotate(36deg)',bottom:marks.long?'10mm':'6mm',width:marks.long?'29mm':'25mm',height:marks.long?'14.7mm':'22mm',objectFit:'contain',zIndex:1}}/>}
                    {hasIssuerSignature&&<div role="img" aria-label="توقيع المجيز" style={{display:'flex',justifyContent:'center',position:'relative',top:`${signatureOffsetMm-2}mm`,marginTop:'2mm'}}><PrintSafeIssuerArtwork artwork={[{path:'svg/qari-zaka.svg',line:'name',width:55.28,height:21.8}]} heightMm={7.5} base={QARI_ZAKA_SIGNATURE_BASE} onStatus={setSignatureStatus} retry={signatureRetry}/></div>}
                      <div className="certificate-footer-dates"><FooterDateRow label="التــاريــخ:" date={hijriDate} suffix="هـ"/><FooterDateRow label="الــمـوافــق:" date={gregorianDate} suffix="م"/></div></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>,false,modernSanadEmphasis||routeEmphasis.routeSourceFont==='Sakkal Kitab'?'Sakkal Kitab':'KSA Regular')}
          </div>
        </div>
      </CertificateViewport>
      <AlertDialog open={confirmFinal} onOpenChange={v=>{if(!finalizing)setConfirmFinal(v);}}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader className="text-right"><AlertDialogTitle>اعتماد الشهادة نهائيًا؟</AlertDialogTitle><AlertDialogDescription>سيُحفظ النص والألوان والتنسيق وبيانات المُجيز كما تظهر الآن، ولن تتغير مع التعديلات اللاحقة.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={finalizing}>إلغاء</AlertDialogCancel><AlertDialogAction disabled={finalizing} onClick={e=>{e.preventDefault();void approveFinal();}}>{finalizing?'جارٍ الاعتماد…':'اعتماد نهائي'}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
