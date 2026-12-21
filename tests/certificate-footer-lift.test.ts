import assert from 'node:assert/strict';
import {certificateFooterLift} from '../legacy/lib/certificateFooterLift';
import {matnHeadingSchema} from '../legacy/lib/matnPresentation';
import {qiraatHeadingSchema,DEFAULT_QIRAAT_HEADING} from '../legacy/lib/qiraatHeadingSettings';

const width=1123;
const layoutWidth=1123;
const pxPerMm=width/297;
const args={pageWidth:width,layoutWidth,bodyBottom:560,footerTop:560+pxPerMm*32};
const lift=certificateFooterLift(args);
assert.ok(Math.abs(lift-pxPerMm*10)<0.0001,'short ijazah lifts footer by at most 10mm');
const stable=certificateFooterLift({...args,footerTop:args.footerTop-lift,previousLift:lift});
assert.ok(Math.abs(lift-stable)<0.0001,'remeasuring the transformed footer does not drift');
const middle=certificateFooterLift({...args,footerTop:args.bodyBottom+pxPerMm*18});
assert.ok(middle>0&&middle<lift,'medium-length ijazah gets less upward movement');
const long=certificateFooterLift({...args,footerTop:args.bodyBottom+pxPerMm*12});
assert.equal(long,0,'long ijazah retains normal footer placement');
const close=certificateFooterLift({...args,footerTop:args.bodyBottom+pxPerMm*10});
assert.equal(close,0,'never lift an already close footer');

const reduced=certificateFooterLift({
 pageWidth:width/2,layoutWidth,bodyBottom:280,
 footerTop:280+(pxPerMm/2)*32,
});
assert.ok(Math.abs(reduced-lift)<.0001,'PDF layout unaffected by zoomed/mobile preview');
assert.equal(certificateFooterLift({...args,pageWidth:0}),0,'invalid paper geometry fails safely');
const manuallyRaised=certificateFooterLift({...args,
 footerTop:args.footerTop-4*pxPerMm,manualOffsetMm:-4,
});
assert.ok(Math.abs(manuallyRaised-lift)<.0001,
 'raising the footer manually does not cancel its original automatic lift');
const stableManual=certificateFooterLift({...args,
 footerTop:args.footerTop-4*pxPerMm-manuallyRaised,
 manualOffsetMm:-4,previousLift:manuallyRaised,
});
assert.ok(Math.abs(stableManual-manuallyRaised)<.0001,
 'manual movement and automatic lift do not drift after remeasurement');
const constrained=certificateFooterLift({
 ...args,footerTop:args.bodyBottom+15*pxPerMm-6*pxPerMm,manualOffsetMm:-6,
});
assert.equal(constrained,0,'manual lift reserves at least 12mm for long sanad text');
const downward=certificateFooterLift({...args,
 footerTop:args.footerTop+3*pxPerMm,manualOffsetMm:3,
});
assert.ok(Math.abs(downward-lift)<.0001,
 'lowering the footer is not neutralized by the automatic lift');


const updated=matnHeadingSchema.parse({
 version:1,mainHeightPt:42,secondaryHeightPt:24,lineGapMm:2,afterGapMm:4,
 sectionGapAfterIntroMm:3,sectionGapAfterWordingMm:5,
 sectionGapAfterSanadMm:6,conclusionOffsetMm:-7,
});
assert.equal(updated.conclusionOffsetMm,-7,'negative value raises khatima within the actual document flow');
assert.equal(updated.sectionGapAfterWordingMm,5,'matn paragraph gaps survive validation');
assert.equal(matnHeadingSchema.safeParse({...updated,conclusionOffsetMm:18}).success,false,
 'khatima offset is bounded to prevent dangerous overlap');
assert.equal(matnHeadingSchema.safeParse({...updated,sectionGapAfterSanadMm:25}).success,false,
 'section spacing must stay within printable limits');
const qiraat=qiraatHeadingSchema.parse({ijazahWidthMm:106,riwayahHeightMm:9,riwayahGapMm:4,riwayahOffsetMm:1});
assert.equal(qiraat.ijazahWidthMm,106);
assert.equal(qiraat.riwayahHeightMm,9);
assert.equal(DEFAULT_QIRAAT_HEADING.ijazahWidthMm,98.0244,'preserve unmodified historical SVG width');
assert.equal(qiraatHeadingSchema.safeParse({ijazahWidthMm:170}).success,false,
 'do not allow an SVG size large enough to overrun the certificate');
assert.equal(qiraatHeadingSchema.safeParse({riwayahOffsetMm:-11}).success,false,
 'individual SVG movement stays within a bounded adjustment');
console.log('PASS certificate footer, section spacing and qiraat SVG controls');

import {certificateOverflows} from '../legacy/lib/printOverflow';
for(const scale of [0.65,1,1.59]){
 const rect=(top:number,bottom:number)=>({left:0,right:297*scale,width:297*scale,top:top*scale,bottom:bottom*scale});
 const layout={page:rect(0,210),footer:rect(154,195),body:rect(45,161),clientHeight:100,scrollHeight:100,clientWidth:100,scrollWidth:100};
 assert.equal(certificateOverflows(layout),true);
 const measured={...layout,bodyInkBottom:158*scale,footerLimit:159.4*scale};
 assert.equal(certificateOverflows(measured),false);
 assert.equal(certificateOverflows({...measured,bodyInkBottom:159.9*scale}),true);
 assert.equal(certificateOverflows({...measured,bodyInkBottom:161*scale}),true);
 assert.equal(certificateOverflows({...measured,scrollHeight:104}),true);
 assert.equal(certificateOverflows({...measured,footer:rect(154,209)}),true);
}
