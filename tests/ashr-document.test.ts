import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {ashrDocument,awardSource} from '../lib/ashrDocument';

const row=awardSource.parse({
 issuer_id:randomUUID(),student_id:randomUUID(),issuer_code:'04',student_name:'<طالب>',issuer_name:'المجيز',
 completion_date:'2026-01-01',hijri_offset:0,proof_ids:Array.from({length:20},()=>randomUUID()),
 source_chain:'كما أخذته عن الشيخ الأول، عن إِمَامِ المُقرِئِينَ الجَزَرِيِّ، عن غيره'
});
for(const proof_ids of [row.proof_ids.slice(1),Array(20).fill(row.proof_ids[0])]){
 assert.equal(awardSource.safeParse({...row,proof_ids}).success,false);
}
const fixture='<style></style><img alt="" style="position:absolute;inset:0;width:100%;height:100%" src="data:image/svg+xml;base64,QUJD">{{preview}}<strong class="zaka">issuer</strong>{{student}}<span class="isnad">original<span class="imam jazari">end</span></span><div class="certificate-numbered-artwork">art</div><div style="display:flex;justify-content:center;margin-top:2mm">originalSignatureAsset</div>';
const preview=ashrDocument(fixture,row,false);
assert.match(preview,/معاينة قبل الاعتماد/);
assert.ok(preview.includes('/templates/borders/ashr-sd.svg'));
assert.match(preview,/&lt;طالب&gt;/);
assert.match(preview,/الشيخ الأول/);
assert.doesNotMatch(preview,/originalSignatureAsset|original|غيره|<طالب>/);
assert.doesNotMatch(ashrDocument(fixture,row,true),/معاينة قبل الاعتماد/);
assert.throws(()=>ashrDocument(fixture,{...row,source_chain:''},true));
assert.throws(()=>ashrDocument(fixture,{...row,issuer_code:'01'},true));
for (const issued of [false,true]) {
 assert.match(ashrDocument(fixture+'<bdo>\uf42c<wbr>\uf42d</bdo>﴾',row,issued),/\uf42c<wbr><span [^>]+>\uf42d<\/span><\/bdo>﴾/);
 assert.ok(ashrDocument(fixture+'وكلامه المبين. وقد تصدَّى',row,issued).includes('وكلامه المبين، وقد تصدَّى'));
 assert.ok(ashrDocument(fixture+'أعظمه وأسناه. والصلاة والسلام',row,issued).includes('أعظمه وأسناه، والصلاة والسلام'));
 const opening='<div id="body">الحمد لله<br>أمَّا بعدُ، فيقول<br>سطر آخر</div>';
 const gap='<span style="display:inline-block;width:2em"></span>';
 assert.ok(ashrDocument(fixture+opening,row,issued).includes('<div id="body">'+gap+'الحمد لله<br>'+gap+'أمَّا بعدُ، فيقول<br>سطر آخر</div>'));
}
for(const issued of [false,true]){
 const umar=ashrDocument(fixture,{...row,student_name:'عُمر محمّد قريشي بن محمّد سيادت قريشي'},issued);
 assert.match(umar,/"ss18" 1'>عُمَر مُحَمَّد<\/span>/);
 assert.match(umar,/"ss18" 1'>سِيَادَت<\/span>/);
 const muz=ashrDocument(fixture,{...row,student_name:'مُذَكِّر بن مناظر'},issued);
 assert.match(muz,/"ss06" 1'>كِّ<\/span>/);
 assert.match(muz,/"ss18" 1'>مناظر<\/span>/);
}
