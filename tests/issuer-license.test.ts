import assert from 'node:assert/strict';
import {issuingName,issuerLicense,sharedIssuerPunctuation} from '../legacy/lib/issuerLicense';
const base='أما بعد! فيقول راجي عفو ربّه الكريم mujeez: لما فتح الله على mujaaz، واستجازني، فَأَجَزتُهُ بَعدَ مَا رَأَيتُهُ أَهلًا لِذَلِكَ بِأَن يَقرَأَ وَيُقرِئَ فِي أَيِّ مَكَانٍ شَاءَ -بِالشُّرُوطِ المُعتَبَرَةِ عِندَ عُلَمَاءِ الأَثَرِ-، كما أخذته عن شيخي';
for(const code of ['03','04']){
 const personal=issuerLicense(base,code);
 assert.ok(personal.includes('العبد الفقير'));
 assert.equal(personal.match(/أَجَبتُهُ/gu)?.length,1);
 assert.equal(issuerLicense(personal,code),personal);
 for(const other of ['01','02','05','06'])assert.equal(issuerLicense(personal,other),base);
}
assert.equal(issuerLicense(base,''),base);
assert.equal(issuerLicense('إجازة في المقدمة الجزرية','04'),'إجازة في المقدمة الجزرية');


for(const spelling of ['راجي','راجى']){
 const expected=base.replace('راجي',spelling);
 const old=expected.replace('mujeez:', 'mujeez');
 assert.equal(sharedIssuerPunctuation(old),expected);
 assert.equal(sharedIssuerPunctuation(expected),expected);
 assert.equal(issuerLicense(old,'01'),expected);
 assert.equal(issuerLicense(old.split('، واستجازني')[0],'02'),expected.split('، واستجازني')[0]);
}
const unrelated='عن mujeez عن mujaaz، فيقول الراوي mujeez -غفر الله ذنوبه-:';
assert.equal(sharedIssuerPunctuation(unrelated),unrelated);

for(const teacher of ['ذكاء الله بن راغب محمد سليمان','ذَكَاءُ الله رَاغِب بن مُحَمَّد سُلَيمَان']){
 const old='عن الشيخ '+teacher+'، عن الشيخ المقرئ أحمد الله الكريم القاسمي بن معارف الله الكريم';
 const current='عن الشيخ المقرئ '+teacher+'، عن الشيخ المقرئ أحمد الله الكريم بن معارف الله الكريم القاسمي';
 assert.equal(issuerLicense(old,'05'),current);
 assert.equal(issuerLicense(current,'05'),current);
}
assert.equal(issuingName('محمد شرف بن محمد غوث'),'مُحَمَّدْ شَرَفْ بن مُحَمَّدْ غَوْثْ');
assert.equal(issuingName('مُحَمَّدُ شَرَفٍ بْنُ مُحَمَّدِ غَوْثٍ'),'مُحَمَّدْ شَرَفْ بن مُحَمَّدْ غَوْثْ');
assert.equal(issuingName('محمد شرف بن محمد غوث','05',true),'مُحَمَّدُ شَرَفٍ بْنُ مُحَمَّدِ غَوْثٍ');

const shortUmar='عُمَر مُحَمَّد قُرَيشِي';
const fullUmar=shortUmar+' بن مُحَمَّد سِيَادَت قُرَيشِي';
assert.equal(issuingName(shortUmar,'04'),fullUmar);
assert.equal(issuingName(fullUmar,'04'),fullUmar);
assert.equal(issuingName(shortUmar,'01'),shortUmar);
