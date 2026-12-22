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
