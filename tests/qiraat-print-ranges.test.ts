import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixedQiraatRanges,qiraatConclusionStart,qiraatLiteralRanges,qiraatScopedRange,plainQiraat} from '../legacy/lib/qiraatPrintRanges.ts';

const hadith='«إِنَّ هَذَا القُرآنَ أُنْزِلَ عَلى سَبعَةِ أَحرُفٍ؛ فَاقرَؤُوا مَا تَيَسَّرَ مِنهُ»';
const chain='أما بعد، mujeez عن mujaaz من حفظه بِرِوَايَةِ قُنبُلٍ عَنِ الإِمَامِ ابنِ كَثِيرٍ مِن طَرِيقِ الشَّاطِبِيَّةِ وَالتَّيسِيرِ، ولما استكمل. '+hadith+'، عن الشيخ عبد الرحمن (ح). وَهَؤُلَاءِ الثَّلَاثَةُ: عُمَرُ بْنُ الخَطَّابِ، قَرَؤُوا عَلَى رَسُولِ الله ﷺ، الآخِذِ عَنْ جِبْرِيلَ n، عَنْ رَبِّ الْعَالَمِينَ b.\n\nهذا، وأوصيه بتقوى الله.\nوصلَّى الله وسلَّم على نبيِّنا محمَّد.';
for(const wording of [chain,chain.replaceAll('ْ',''),plainQiraat(chain)]){
 const ranges=fixedQiraatRanges(wording,'برواية قنبل عن الإمام ابن كثير من طريق الشاطبية والتيسير');
 for(const kind of ['reading','hadith','routeNarrator','prophet','personal','special']){
  assert.ok(ranges.some(r=>r.kind===kind),kind);
  for(const r of ranges.filter(r=>r.kind===kind))assert.ok(r.start>=0&&r.end>r.start&&r.end<=wording.length);
 }
 const h=ranges.find(r=>r.kind==='hadith')!;
 assert.equal(plainQiraat(wording.slice(h.start,h.end)),plainQiraat(hadith));
 assert.equal(wording.slice(qiraatConclusionStart(wording),qiraatConclusionStart(wording)+12),'هذا، وأوصيه ');
}
const original='عن أَبِي بَكْرٍ، عن فِيرُّهْ';
const corrected=original.replace('كْ','ك');
const sourcePhrase='أَبِي بَكْرٍ';
const mapped=qiraatScopedRange(corrected,original,original.indexOf(sourcePhrase),original.indexOf(sourcePhrase)+sourcePhrase.length,sourcePhrase)!;
assert.equal(corrected.slice(mapped.start,mapped.end),sourcePhrase.replace('كْ','ك'));
assert.equal(qiraatScopedRange(corrected+'، '+corrected,original,original.indexOf(sourcePhrase),original.indexOf(sourcePhrase)+sourcePhrase.length,sourcePhrase),null);
assert.equal(qiraatLiteralRanges('أحمد','محمد').length,0);
assert.equal(qiraatLiteralRanges('فيرهْ','فِيرُّهْ').length,1);
const css=readFileSync(new URL('../legacy/index.css',import.meta.url),'utf8');
assert.match(css,/\.certificate-qiraat-v2 \.certificate-sanad-paragraph\s*\{[^}]*direction:rtl !important;[^}]*text-align:justify !important;[^}]*text-align-last:right !important;/s);
assert.match(css,/\.certificate-qiraat-v2 \.certificate-conclusion\s*\{[^}]*text-align:justify !important;[^}]*text-align-last:center !important;/s);
const print=readFileSync(new URL('../legacy/components/CertificatePrint.tsx',import.meta.url),'utf8');
assert.match(print,/qiraatFormattingVersion===2/);
assert.match(print,/renderQiraatCertificateBody\(/);
const finalize=readFileSync(new URL('../legacy/api/finalizeCertificate.ts',import.meta.url),'utf8');
assert.match(finalize,/!current\.matnDocument\?\{qiraatFormattingVersion:2\}/);
console.log('PASS: corrected and historical text matching, scoped offsets, original glyph ranges, and versioned qiraat alignment');
