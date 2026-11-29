import assert from 'node:assert/strict';
import {appendPersonalSanadBranches,composePersonalSanadBranches} from '../legacy/lib/personalSanadBranches';
import {preparedSanadGraph} from '../legacy/lib/preparedSanadGraph';
import {prepareSavedSanadPeople,preparedSanadText} from '../legacy/lib/preparedSanadPeople';

const main=[
 {id:'a',name:'الشيخ أحمد'},
 {id:'b',name:'الشيخ إبراهيم'},
 {id:'c',name:'الشيخ خالد'},
 {id:'d',name:'الشيخ يزيد'},
 {id:'e',name:'الشيخ عبد الله'}
];
const branches=[
 {originId:'a',joinId:'d',narrators:[{id:'x',name:'الشيخ صالح'}]},
 {originId:'b',joinId:'d',narrators:[{id:'y',name:'الشيخ نعيم'}]}
];
const assembled=composePersonalSanadBranches(main,branches);
assert.match(assembled.text,/\(ح\)\. وقرأ الشيخ أحمد أيضًا على الشيخ صالح/);
assert.match(assembled.text,/\(ح\)\. وقرأ الشيخ إبراهيم أيضًا على الشيخ نعيم/);
const prepared=prepareSavedSanadPeople(assembled.text,true,'end');
assert.ok(prepared,'the new sanad must reopen through the saved text parser');
assert.equal(preparedSanadText(prepared),assembled.text);
assert.equal(prepared.tokens.length,assembled.ids.length);
const graph=preparedSanadGraph(prepared,prepared.tokens.map((token,index)=>({name:token.name,personId:assembled.ids[index]})));
assert.ok(graph,'saved branches must remain a valid directed narrator graph');
assert.equal(graph.paths.length,3);
assert.deepEqual(graph.paths.sort((a,b)=>a.join().localeCompare(b.join())),[['a','b','c','d','e'],['a','b','y','d','e'],['a','x','d','e']].sort((a,b)=>a.join().localeCompare(b.join())));
const extended=appendPersonalSanadBranches(assembled.text,assembled.ids,main,[{originId:'a',joinId:'d',narrators:[{id:'z',name:'الشيخ عثمان'}]}]);
const extendedPrep=prepareSavedSanadPeople(extended.text,true,'end')!;
const extendedGraph=preparedSanadGraph(extendedPrep,extendedPrep.tokens.map((t,i)=>({name:t.name,personId:extended.ids[i]})))!;
assert.ok(extendedGraph);
assert.equal(extendedGraph.paths.length,4,'existing branches survive and a new branch is connected');
assert.equal(extended.text.split('(ح)').length-1,3,'the original two branch statements remain intact');
const one=composePersonalSanadBranches(main,branches.slice(0,1));
assert.equal(preparedSanadGraph(prepareSavedSanadPeople(one.text,true,'end')!,prepareSavedSanadPeople(one.text,true,'end')!.tokens.map((t,i)=>({name:t.name,personId:one.ids[i]})))?.paths.length,2);
assert.throws(()=>composePersonalSanadBranches(main,[{originId:'a',joinId:'b',narrators:[{id:'x',name:'الشيخ صالح'}]}]),/نقطة|اختر/);
assert.throws(()=>composePersonalSanadBranches(main,[{originId:'a',joinId:'d',narrators:[main[2]]}]),/لا تكرره/);
assert.throws(()=>composePersonalSanadBranches(main,[{originId:'a',joinId:'d',narrators:[]}]),/أضف راوياً/);
const plain=composePersonalSanadBranches(main,[]);
assert.equal(plain.text,'كما أخذته عن '+main.map(n=>n.name).join('، عن '));
console.log('PASS: multiple explicit personal-sanad furu, stable reviewed text, valid graph reconstruction, and invalid branch protection');

const decorated=main.map((n,i)=>({...n,name:i===1?'عن عن '+n.name+'،':n.name}));const decoratedBefore=JSON.stringify(decorated);const cleaned=composePersonalSanadBranches(decorated,branches);assert.equal(cleaned.text,assembled.text);assert.deepEqual(cleaned.ids,assembled.ids);assert.equal(JSON.stringify(decorated),decoratedBefore);
