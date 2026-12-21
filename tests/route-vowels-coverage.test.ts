import assert from 'node:assert/strict';
import {overlappingWholeIds} from '../legacy/lib/holdingOverlap';
import {routeVowels,vocalizeQariTitle} from '../legacy/lib/routeVowels';
import {standardRouteSources} from '../legacy/lib/standardRouteSources';
import {sanadTitleRanges} from '../legacy/lib/sanadTitleRanges';
import {QURRA} from '../legacy/lib/qurra';

const base={ownerId:'one',junction:'ubaydi',personalChain:'كما أخذته عن الشيخ زيد بن أحمد محمد، عن شيخ آخر، عن إبراهيم العبيدي'};
const groups=QURRA.map(q=>[
 {...base,qariId:q.id,id:q.id},
 ...q.rawis.map(rawi=>({...base,qariId:q.id,rawi,id:q.id+rawi,sourceCertificateId:q.id+rawi,personalChain:base.personalChain.replace('بن أحمد','أحمد بن')}))
]);
const all=groups.flat();
const saved=structuredClone(all);
assert.equal(overlappingWholeIds(all).size,10);
assert.deepEqual(all,saved);
const [whole,a,b]=groups.find(([h])=>h.qariId==='hamza')!;
assert.deepEqual([...overlappingWholeIds([whole,a,b])],['hamza']);
assert.equal(overlappingWholeIds([whole,a]).size,0);
for(const change of [{ownerId:'other'},{tariqNumber:'1021'},{shortName:'other'},{personalChain:b.personalChain.replace('زيد','عمرو')},{personalChain:b.personalChain.replace('آخر','مختلف')},{junction:'jazari'}]){
 assert.equal(overlappingWholeIds([whole,a,{...b,...change}]).size,0);
}
const cases=[
 ['yaqub','رُويس','أَبِي بَكرٍ مُحَمَّدِ بنِ هَارُونَ التَّمَّارِ الحَنَفِيِّ','النَّخَّاسِ'],
 ['abujafar','ابن وردان','أَبِي الحَسَنِ أَحمَدَ بنِ يَزِيدَ الحُلوَانِيِّ','شَاذَانَ'],
 ['abujafar','ابن جمّاز','أَبِي إِسحَاقَ إِسمَاعِيلَ بنِ جَعفَرٍ المَدَنِيِّ','الهَاشِمِيِّ'],
 ['khalaf','إسحاق','أَبِي الحَسَنِ مُحَمَّدِ بنِ عَبدِ اللهِ الطُّوسِيِّ المَعرُوفِ بِابنِ أَبِي عُمَرَ النَّقَّاشِ','السُّوسَنْجِرْدِيِّ']
];
const bare=(s:string)=>s.replace(/[ً-ْٰ]/gu,'');
for(const [q,r,other,expected] of cases){
 const sources=standardRouteSources(q,r);
 const input='عن '+sources[0]+'، عن '+other+'، عن الإمام فلان صَاحِبِ القِرَاءَةِ';
 const output=routeVowels(input,sources);
 assert.equal(bare(input),bare(output));
 assert.ok(output.includes(expected),output);
 assert.ok(!output.includes(other));
 assert.equal(routeVowels(output,sources),output);
 assert.equal(routeVowels(input,[]),input);
 const [range]=sanadTitleRanges(output);
 assert.ok(vocalizeQariTitle(output.slice(range.start,range.end)).startsWith('الإِمَامِ '));
}
assert.equal(vocalizeQariTitle('الإمام فلان صاحب الرواية'),'الإمام فلان صاحب الرواية');
assert.equal(vocalizeQariTitle('الإِمَامُ فلان صاحب القراءة'),'الإِمَامِ فلان صاحب القراءة');
assert.equal(vocalizeQariTitle('إمام البصرة صاحب القراءة'),'إِمَامِ البَصْرَةِ صاحب القراءة');
console.log('PASS route vowels, role separation, case endings and reversible overlap grouping');
