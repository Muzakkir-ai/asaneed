import assert from 'node:assert/strict';
import {issuerWording,bridgeIdentityText} from '../legacy/lib/ansariWording';
import {sharedBridgePaths,matchesSharedBridgeSuffix} from '../legacy/lib/sharedBridge';
import {refreshRevisionVowels} from '../legacy/lib/routeVowels';
for(const phrase of ['فقد قرأ عليَّ','فقد جاء إليّ وقرأ']){
 const source='mujaaz '+phrase+' القرآن الكريم، فقد قرأ غيره';
 const fixed='mujaaz قرأ عليَّ القرآن الكريم، فقد قرأ غيره';
 assert.equal(issuerWording(source,'05'),fixed);
 assert.equal(issuerWording(fixed,'05'),fixed);
 assert.equal(issuerWording(source,'02'),source.replace('mujaaz فقد ','mujaaz '));
 assert.equal(issuerWording(source,'01'),source);
 assert.equal(issuerWording(source),source);
}
const old='عن شيخ الإسلام زين الدين زكريا بن محمد الأَنصَارِيِّ، عن مشايخ؛ منهم أبو العباس أحمد بن أبي بكر القَلقِيلِيُّ، وأبو الحسن طاھر بن محمد النُّوَيرِيُّ، وأبو النَّعِيم رضوان بن محمد العُقبِيُّ، وأبو العباس أحمد بن أسد الأُميُوطِيُّ، وهم على إِمَامِ المُقرِئِينَ';
const expected='عن شيخ الإسلام زكريا بن محمد الأَنصَارِيِّ، عن أَبِي العَبَّاسِ أَحْمَدَ بْنِ أَبِي بَكْرٍ القَلْقِيلِيِّ، وَأَبِي الحَسَنِ طَاهِرِ بْنِ مُحَمَّدٍ النُّوَيْرِيِّ، وَأَبِي النَّعِيمِ رِضْوَانَ بْنِ مُحَمَّدٍ العُقْبِيِّ، وَأَبِي العَبَّاسِ أَحْمَدَ بْنِ أَسَدٍ الأُمِيُوطِيِّ، وهم قرأوا على إِمَامِ المُقرِئِينَ';
assert.equal(issuerWording(old,'01'),expected);
assert.equal(issuerWording(expected,'01'),expected);
assert.equal(issuerWording(old,'02'),expected);
assert.equal(issuerWording(old),expected);
assert.equal(issuerWording(old.replace('رضوان','آخر')),old.replace('رضوان','آخر'));
assert.equal(bridgeIdentityText(expected),old);
const branch='عن أحمد، عن خالد (ح). وقرأ أحمد أيضًا على محمد، ';
assert.equal(sharedBridgePaths(branch+expected)?.length,5);
assert.deepEqual(sharedBridgePaths(branch+expected),sharedBridgePaths(branch+old));
assert(matchesSharedBridgeSuffix(branch+old,expected));
assert(!matchesSharedBridgeSuffix(branch+old,expected.replace('طَاهِرِ','آخر')));
for(const [name,title] of [
 ['أبي معبد عبد الله بن كثير المكي','إِمَامِ مَكَّةَ – زَادَهَا اللهُ مَهَابَةً –'],
 ['أبي جعفر يزيد بن القعقاع المدني','إِمَامِ المَدِينَةِ – زَادَهَا اللهُ شَرَفًا –'],
 ['أبي محمد خلف بن هشام البزار','الإِمَامِ المُقْرِئِ']
]){
 const text='عن الإمام '+name+' صاحب القراءة';
 const rendered=refreshRevisionVowels(text);
 assert.equal(rendered,'عن '+title+' '+name+' صاحب القراءة');
 assert.equal(refreshRevisionVowels(rendered),rendered);
 assert.equal(refreshRevisionVowels(text.replace('القراءة','الرواية')),text.replace('القراءة','الرواية'));
}
console.log('PASS exact saved wording, parallel chains, issuer isolation and titles');
import {approvedBridgePrefix} from '../legacy/lib/ansariWording';
const bridge='عن أبي زيد، '+old+' ابن الجزري';
const prefix='عن الشيخ إبراهيم العُبَيدِي';
assert.deepEqual(approvedBridgePrefix(prefix+'، '+issuerWording(bridge,'01'),bridge),{prefix,junction:'ubaydi'});
assert.equal(approvedBridgePrefix(bridge,bridge),undefined);
assert.equal(approvedBridgePrefix(prefix+'، '+bridge,bridge),undefined);
for(const name of ['نافع','نَافِعِ','أَبِي عَبدِ الرَّحمَنِ نَافِعِ']){
 const rendered=refreshRevisionVowels('عن إمام المدينة -زادها اللّٰه شرفًا- '+name+' بن عبد الرحمن المدني صاحب القراءة');
 assert.ok(rendered.includes('إِمَامِ المَدِينَةِ – زَادَهَا اللهُ شَرَفًا – أَبِي عَبدِ الرَّحمَنِ نَافِعِ بنِ عَبدِ الرَّحمَنِ المَدَنِيِّ صاحب القراءة'));
 assert.equal(refreshRevisionVowels(rendered),rendered);
}
