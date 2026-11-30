import assert from 'node:assert/strict';
import {renderSanadSequence,renderBranchedSanad,sanadSubjectName} from '../legacy/lib/branchedSanad';
const names:Record<string,string>={j:'ابن الجزري',a:'أبي محمد سبط الخياط',b:'أبي المعالي ثابت',c:'الواسطي',q:'القطيعي',d:'أبي الفضل الشريف',e:'الكارزيني',m:'المطوعي',i:'إدريس',k:'خلف'};
const name=(id:string)=>names[id];const subject=(id:string)=>id==='a'?'سبط الخياط':sanadSubjectName(name(id));
const first=['j','a','b','c','q'],second=['j','a','d','e','m'];
const input=JSON.stringify([first,second]);
const text=renderBranchedSanad([first,second],name,subject,'','عن إدريس، عن خلف، عن بقية السند');
assert.equal(text,'عن ابن الجزري، عن أبي محمد سبط الخياط، عن أبي المعالي ثابت، عن الواسطي، عن القطيعي (ح). وقرأ سبط الخياط أيضًا على أبي الفضل الشريف، عن الكارزيني، عن المطوعي. وقرأ القطيعي والمطوعي على إدريس، عن خلف، عن بقية السند');
assert.equal(JSON.stringify([first,second]),input);
const structured=renderBranchedSanad([[...first,'i','k'],[...second,'i','k']],name,subject,'السند الشخصي','عن بقية السند');
assert.equal(structured.match(/السند الشخصي/g)?.length,1);
assert.equal(structured.match(/إدريس/g)?.length,1);
assert.ok(structured.endsWith('على إدريس، عن خلف، عن بقية السند'));
assert.equal(sanadSubjectName('أبي محمد'),'أبو محمد');
assert.equal(sanadSubjectName('أبي محمد عبد الله المعروف بـ سبط الخياط'),'سبط الخياط');
const complex=renderBranchedSanad([first,['j','a','d','b','m']],name,subject,'','عن إدريس');
assert.ok(complex.includes('\n\n(ح)\n\n'),'overlapping interiors retain complete branches');
const unrelated=renderBranchedSanad([['q'],['m']],name,subject,'','عن إدريس');
assert.ok(unrelated.includes('\n\n(ح)\n\n'),'no unproven common pivot');
assert.equal(renderBranchedSanad([first],name,subject,'','عن إدريس'),'عن ابن الجزري، عن أبي محمد سبط الخياط، عن أبي المعالي ثابت، عن الواسطي، عن القطيعي، عن إدريس');
assert.ok(renderBranchedSanad([first,second],name,subject,'','نص حر').includes('\n\n(ح)\n\n'));
console.log('Branch change wording, structured/textual convergence, source preservation and safe fallbacks: PASS');

const repeated=[['j','b','a','q','i'],['j','c','a','m','i']];
const repeatedText=renderBranchedSanad(repeated,name,subject,'','عن خلف');
assert.equal(repeatedText.match(/سبط الخياط/g)?.length,1);
assert.ok(repeatedText.includes('عن أبي محمد سبط الخياط'));
assert.ok(repeatedText.includes('عن القطيعي، والمطوعي، عن إدريس'));
assert.ok(!repeatedText.includes('(ح)'));
const mixed=renderBranchedSanad([['j','b','a','c','q'],['j','d','a','e','m']],name,subject,'','عن إدريس');
assert.ok(mixed.includes('عن أبي محمد سبط الخياط'));
assert.ok(mixed.includes('(ح). وقرأ سبط الخياط أيضًا على'));

const dirty=['عن الشيخ مُحَمَّد،،','عَنْ عن إبراهيم العُبيدي.','عن عبد الله والشيخة مريم؛'];
const unchanged=JSON.stringify(dirty);
assert.equal(renderSanadSequence(dirty),'عن الشيخ مُحَمَّد، عن إبراهيم العُبيدي، عن عبد الله والشيخة مريم');
assert.equal(JSON.stringify(dirty),unchanged);
assert.equal(renderSanadSequence(['عنترة بن شداد']),'عن عنترة بن شداد');
assert.throws(()=>renderSanadSequence(['عن ']),/أكمل اسم الراوي/);
assert.equal(renderBranchedSanad([['a','b']],id=>id==='a'?dirty[0]:dirty[1],id=>id,'','عن نص محفوظ؛'),'عن الشيخ مُحَمَّد، عن إبراهيم العُبيدي، عن نص محفوظ؛');

 // Direct teachers of Zakariyya share a proven single onward narrator.
 const zNames:Record<string,string>={z:'شيخ الإسلام زين الدين زكريا بن محمد الأنصاري',a:'أبي العباس أحمد بن أسد الأميوطي',q:'أبي العباس أحمد بن أبي بكر القلقيلي',n:'أبي الحسن طاهر بن محمد النويري',u:'أبي النعيم رضوان بن محمد العقبي',j:'إمام المقرئين أبي الخير محمد بن محمد الجزري',p:'الشيخ الأول',s:'الشيخ الثاني',t:'الشيخ الثالث'};
 const zName=(id:string)=>zNames[id];
 const direct=['a','q','n','u'].map(id=>['z',id,'j']);
 const directBefore=JSON.stringify(direct);
 const grouped=renderBranchedSanad(direct,zName,zName,'','عن بقية السند');
 assert.equal(grouped,'عن '+zNames.z+'، عن '+[zNames.a,zNames.q,zNames.n,zNames.u].join('، و')+'، عن '+zNames.j+'، عن بقية السند');
 assert.equal(JSON.stringify(direct),directBefore);
 assert.ok(!grouped.includes('(ح)')&&!grouped.includes('أيضًا'));
 // A real earlier tahweel shares Amyuti with one lane, but does not split Zakariyya's teachers.
 const crossing=[['p','s','a','j'],...['a','q','n','u'].map(id=>['p','t','z',id,'j'])];
 const crossingBefore=JSON.stringify(crossing);
 const crossingText=renderBranchedSanad(crossing,zName,zName,'','عن بقية السند');
 assert.equal(crossingText.match(/\(ح\)/g)?.length,1);
 assert.equal(crossingText.split(zNames.z).length-1,1);
 assert.ok(crossingText.includes('عن '+zNames.z+'، عن '+[zNames.a,zNames.q,zNames.n,zNames.u].join('، و')+'، عن '+zNames.j));
 assert.equal(JSON.stringify(crossing),crossingBefore);
 // Equal display names alone must never create a common identity.
 const distinct=renderBranchedSanad([['z','a','j'],['z','q','j2']],id=>id==='j2'?zNames.j:zName(id),zName,'','عن بقية السند');
 assert.ok(distinct.includes('(ح)'));
