import {ahmadName,issuingName,sanadNarrators} from '../legacy/lib/issuerLicense';
import {currentLicenseText} from '../legacy/lib/ijazahWordingRanges';
import {zakaNisba} from '../legacy/lib/zakaNisba';
import {certificatePersonalName,styledName} from '../legacy/lib/sakkalName';
import {sakkalInitialBa} from '../legacy/lib/sakkalInitialBa';
import {frameUrl} from '../legacy/lib/certificateFrames';
import {certificateDate} from '../legacy/lib/certificateDates';
import {z} from 'zod';

export const awardSource=z.object({
 issuer_id:z.string().uuid(),student_id:z.string().uuid(),issuer_code:z.string().regex(/^\d{2,}$/),
 student_name:z.string().trim().min(1),issuer_name:z.string().trim().min(1),
 completion_date:z.string().date(),hijri_offset:z.number().int(),source_chain:z.string(),
 proof_ids:z.array(z.string().uuid()).length(20).refine(ids=>new Set(ids).size===20)
});
export type AwardSource=z.infer<typeof awardSource>;
const escapeText=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
function printName(name:string){
 const marked=certificatePersonalName(name);
 return styledName(sakkalInitialBa(escapeText(marked)),(word,features)=>
  `<span style='font-feature-settings:${features}'>${word}</span>`).join('');
}
/** The approved shortened chain and signature belong only to issuer 01.
 * Other issuers use the frozen Qalun certificate, reviewed before issuance. */
export function ashrDocument(template:string,row:AwardSource,issued:boolean){
 const date=row.completion_date;
 const parts=[...certificateDate(date,'islamic-umalqura',row.hijri_offset).split(' / '),...certificateDate(date,'gregory').split(' / ')];
 const tab='<span style="display:inline-block;width:2em"></span>';
 // Replace only the first image in the pinned template (the frame).
 let html=currentLicenseText(template).replace(/#c79c55/gi,'#B38C4D').replace('رَاغِبُ بنُ','رَاغِبُ بن').replace('وأن يرويه عنِّي، بشرط','وأن يرويه عنِّي بشرط').replace(/(<img alt="" style="position:absolute;inset:0;width:100%;height:100%" src=")data:image\/svg\+xml;base64,[^"]+"/,(_,prefix)=>prefix+frameUrl('ashr-sd')+'"')
   .replace('وجه الله تعالى،','وجه الله&nbsp;<span class="certificate-symbol">f</span>،')
   .replace('النعمة العلية','النعمة العَلِيَّة')
   .replaceAll('{{part}}',()=>parts.shift()!)
   .replace('«تَحبِيرِ التَّيسِيرِ»','<span class="ashr-book-title" style="font-weight:700;color:var(--certificate-primary)">$&</span>')
   .replace('<div id="body">الحمد', '<div id="body">'+tab+'الحمد')
   // QCF4 H34 embeds the pause sign above عبادنا in the same glyph.
   .replace('\uf42d</bdo>', '<span style="display:inline-block;height:0;line-height:0;clip-path:inset(-.42em -1em -1em)">\uf42d</span></bdo>')
   .replace('وأسناه. والصلاة', 'وأسناه، والصلاة')
   .replace('وكلامه المبين. وقد', 'وكلامه المبين، وقد')
   .replace('هذا وأوصيه','هذا، وأوصيه')
   .replace('<br>أمَّا بعدُ', '<br>'+tab+'أمَّا بعدُ')
   .replace('</strong>–،', '–</strong>،')
   .replace('</strong>.<br>وإنَّ الأخَ', '</strong>.'+tab+'وإنَّ الأخَ')
   .replace('.<br><span class="companions">', '.'+tab+'<span class="companions">')
   .replace(/(<span class="companions">[^<]*?الكِرَامِ؛ )[^<]+(?=&nbsp;<span class="certificate-symbol">j<\/span>)/u,
    '$1أَبِي حَفصٍ عُمَرَ بنِ الخَطَّابِ، وَأَبِي عَبدِ اللهِ عُثمَانَ بنِ عَفَّانَ، وَأَبِي الحَسَنِ عَلِيِّ بنِ أَبِي طَالِبٍ، وَأَبِي عَبدِ الرَّحمَنِ عَبدِ اللهِ بنِ مَسعُودٍ، وَأَبِي المُنذِرِ أُبَيِّ بنِ كَعبٍ، وَأَبِي مُوسَى عَبدِ اللهِ بنِ قَيسٍ الأَشعَرِيِّ، وَأَبِي الدَّردَاءِ عُوَيمِرِ بنِ زَيدٍ الأَنصَارِيِّ، وَأَبِي سَعِيدٍ زَيدِ بنِ ثَابِتٍ الأَنصَارِيِّ')
   .replace('{{preview}}',issued?'':'<div id="draft">معاينة قبل الاعتماد</div>');
 if(row.issuer_code==='01'){
  html=sanadNarrators(html).replace('سُلَيمَانَ</span></strong>', 'سُلَيمَانَ</span> القَاسِمِيّ</strong>');
  if(!sanadNarrators(row.source_chain).includes(ahmadName)||!row.source_chain.includes('إبراهيم بن سعد المصري'))throw Error('راجع سند المجيز');
 }else{
  const prefix=row.source_chain.match(/(?:كما أخذته عن |فأخبرته أني قرأت على )([\s\S]*?الجَزَرِيِّ)/u)?.[1];
  if(!prefix||/[【】]/.test(prefix))throw Error('راجع سند المجيز إلى ابن الجزري');
  const chain=escapeText(zakaNisba(sanadNarrators('عن '+prefix))).replace(/(عن\s+)([^،؛\n.]{2,180}?)\s*\(ح\)/gu,'$1<span class="certificate-route-narrator">$2&nbsp;<span class="certificate-route-switch">(ح)</span></span>')
   .replace(/إِمَامِ المُقرِئِينَ .*?الجَزَرِيِّ$/u,'<span class="imam jazari">$&</span>');
  const name=printName(row.issuer_name);
  html=html.replace(/<strong class="zaka">.*?<\/strong>/u,()=>'<strong>'+printName(issuingName(row.issuer_name,row.issuer_code))+'</strong>')
   .replace(/<span class="isnad">[\s\S]*?<span class="imam jazari">.*?<\/span>/u,()=>'<span class="isnad">'+chain)
   .replace(/<div class="certificate-numbered-artwork">.*?<\/div>/u,()=>'<div style="text-align:center;font:700 15pt Sakkal Kitab;color:#78521A">'+name+'</div>')
   .replace(/<div style="display:flex;justify-content:center;margin-top:2mm">.*?<\/div>/u,'<div style="height:9.5mm"></div>');
  if(html.includes('class="zaka"')||html.includes('class="certificate-numbered-artwork"')||html.includes('class="isnad">عن الشيخ المقرئ أحمد الله')&&!chain.startsWith('عن الشيخ المقرئ أحمد الله')||!html.includes('<span class="isnad">'+chain)||html.includes('class="certificate-footer-left certificate-footer-signature"><div style="display:flex'))throw Error('راجع بيانات المجيز');
 }
 return html.replace('{{student}}',()=>printName(row.student_name))
   .replace('</style>','#head{top:8.8mm}#body{top:48.2mm;left:14.5mm;right:14.5mm;text-align:justify;text-align-last:right}#paper #dua{text-align:justify!important;text-align-last:center!important}#head>span:first-child{position:relative;top:1.7mm}#head>span:last-child{position:relative;top:-1.6mm}.certificate-footer-signature>div:first-child[style*="display:flex"]{position:relative;top:-3.4mm}@page{size:A4 landscape;margin:0}html,body{print-color-adjust:exact;-webkit-print-color-adjust:exact}'+(issued?'@media print{body>#paper{display:block!important}#paper,#paper *{visibility:visible!important}}':'@media print{#paper{display:none!important}}')+'</style>');
}
