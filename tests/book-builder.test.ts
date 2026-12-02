import assert from 'node:assert/strict';
import {builderNameKey,builderPreview,type BuilderChain} from '../legacy/lib/bookBuilder';
const people=['المؤلف','راوٍ أول','راوٍ ثانٍ','راوٍ ثالث'].map((name,i)=>({id:String(i),name,display_name:'',archived:false}));
const book={id:'book',title:'الكتاب',author_id:'0',archived:false};
const parent={id:'parent',branches:[[{person_id:'1',route_source:false},{person_id:'0',route_source:false}]]} as BuilderChain;
const route={branches:[[{person_id:'2',route_source:true}],[{person_id:'3',route_source:true}]],continuation:'عن الراوي، عن الإمام، عن الصحابي'} as BuilderChain;
const before=JSON.stringify({parent,route});
const result=builderPreview(book,parent,route,people,'عن الإمام ابن الجزري');
assert.ok(!result.text.includes('(ح)'));
assert.ok(result.text.includes('وهما قرآ على الراوي'));
assert.equal(result.text.match(/عن المؤلف/gu)?.length,1,'shared author appears once');
assert.deepEqual(result.sources,['راوٍ ثانٍ','راوٍ ثالث']);
assert.equal(JSON.stringify({parent,route}),before,'preview never mutates saved references');
assert.equal(builderNameKey('أَبِي عَمْـرٍو'),builderNameKey('ابي عمرو'));
assert.throws(()=>builderPreview(book,parent,route,[]));
console.log('Branched preview, author deduplication, multiple roles, Arabic search and immutable input: PASS');

import {builderSaveRecord,sameBuilderSave,type BuilderSaveDraft} from '../legacy/lib/bookBuilder';
const savedBook:BuilderChain={id:'book-chain',revision:8,kind:'book',book_id:'book',book_chain_id:null,route_code:'1020',title:'كتاب المصباح',qari_id:'',rawi:'',continuation:'',continuation_ids:null,continuation_override:false,confirmed:true,archived:false,reading_scope:'kubra',upper_route_name:'',branch_route_name:'',branches:[[{person_id:'1',route_source:false}],[{person_id:'2',route_source:false}]]};
const draft=(c:BuilderChain):BuilderSaveDraft=>({id:c.id,revision:c.revision,title:c.title,qari:c.qari_id||'nafi',rawi:c.rawi||'قالون',continuation:c.continuation,continuationIds:c.continuation_ids||undefined,override:!!c.continuation_override,confirmed:c.confirmed,upper:c.upper_route_name||'',branch:c.branch_route_name||'',scope:c.reading_scope||'unspecified',branches:c.branches.map(b=>b.map(n=>({name:'اسم الراوي',source:n.route_source,sourceLevel:n.source_level})))});
const resolution={text:'نص جديد لا ينبغي توليده تلقائيا',sectionIds:['a','b','c'],missing:[]};
const savedRoute:BuilderChain={...savedBook,id:'route',kind:'route',book_chain_id:savedBook.id,route_code:'1021',qari_id:'asim',rawi:'حفص',continuation:'عن راوٍ محفوظ',continuation_ids:['x','y','z'],branches:[[{person_id:'2',route_source:true,source_level:'upper'}]]};
const snapshot=JSON.stringify({savedBook,savedRoute});
for(const chain of [savedBook,{...savedBook,reading_scope:'sughra' as const},savedRoute,{...savedRoute,reading_scope:'sughra' as const},{...savedRoute,confirmed:false,continuation:'',continuation_ids:null}, {...savedRoute,continuation_ids:null,continuation:'عن نص سابق محفوظ'}]){
 const d=draft(chain),nodes=chain.branches.map(b=>b.map(n=>({...n})));
 const record=builderSaveRecord(chain.kind,chain.book_id,chain.book_chain_id||'',d,nodes,chain,()=>resolution);
 assert.equal(record.unchanged,true,chain.kind+' '+chain.reading_scope);
 assert.ok(sameBuilderSave(record,chain));
 assert.equal(record.continuation,chain.continuation);
 assert.deepEqual(record.continuation_ids,chain.continuation_ids);
 assert.equal(record.upper_route_name,chain.upper_route_name);
 assert.equal(record.branch_route_name,chain.branch_route_name);
 assert.throws(()=>builderSaveRecord(chain.kind,chain.book_id,chain.book_chain_id||'',{...d,revision:chain.revision-1},nodes,chain,()=>resolution),/reload/);
 assert.equal(sameBuilderSave({...record,title:'تعديل'},chain),false);
 assert.equal(sameBuilderSave({...record,branches:[...record.branches,[]]},chain),false);
 assert.equal(sameBuilderSave({...record,revision:record.revision!+1},chain),false);
 const changed=builderSaveRecord(chain.kind,chain.book_id,chain.book_chain_id||'',{...d,title:'اسم آخر'},nodes,chain,()=>resolution);
 assert.equal(changed.unchanged,undefined);
 assert.equal(changed.title,'اسم آخر');
 if(chain.kind==='book'){assert.equal(changed.continuation,'');assert.equal(changed.continuation_ids,null);}
}
const newBook=builderSaveRecord('book','book','',{...draft(savedBook),id:undefined,revision:undefined},savedBook.branches,undefined,()=>resolution);
assert.equal(newBook.continuation,'');assert.equal(newBook.continuation_ids,null);assert.equal(newBook.unchanged,undefined);
assert.equal(JSON.stringify({savedBook,savedRoute}),snapshot);
console.log('PASS exact unchanged save payloads, stale snapshot rejection, no hidden Qalun continuation, explicit edit and immutable source');
