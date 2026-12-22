import {createHash} from 'node:crypto';
import {bridgeIdentityText} from './ansariWording';
import type {BuilderLibrary,BuilderChain} from './bookBuilder';
import {correctPreparedSourceWording} from './assembleIjazah';
import {reachesJunction,type PersonalChainHolding} from './personalSanadValidation';
import {REVIEWED_LEGACY_SOURCES,type LegacySourceWitness} from './reviewedLegacySourceWitnesses';

type Holding=PersonalChainHolding&{id:string;legacyId?:string;unifiedSanad?:unknown};
type Preparation={holdingId?:string;ownerId?:string;rawi?:string;sourceSignature?:string;routeRefresh?:unknown};
type Section=NonNullable<BuilderLibrary['continuationSections']>[number]&{legacyId?:string};
export class ReviewedLegacySourceError extends Error {}
const fail=(message:string):never=>{throw new ReviewedLegacySourceError('مراجعة مصدر السند المحضّر: '+message);};
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
const field='\x1f',row='\x1e',branch='\x1d',group='\x1c';
// Normalize only reviewed orthography; retain transmission words, branch
// markers and all other letters. Never write this normalized text to storage.
const norm=(text:string)=>text.replace(/ى/g,'ي').replace(/[ً-ْٰـ\s،.]/gu,'').replace(/خلفالعاشر/g,'خلفالبزار');
const once=(text:string,part:string)=>!!part&&text.indexOf(part)>=0&&text.indexOf(part)===text.lastIndexOf(part);
export function reviewedLegacySource(holding:Holding,prep:Preparation,rawi:string,witnesses=REVIEWED_LEGACY_SOURCES){
 if(prep.routeRefresh||holding.unifiedSanad||holding.chainMode==='complete'||holding.tariqNumber||holding.tariqName||holding.junction!=='ubaydi')return undefined;
 return witnesses.find(w=>w.qari===holding.qariId&&w.rawi===rawi);
}
export function reviewedSourceFingerprint(w:LegacySourceWitness,lib:BuilderLibrary){
 const routes=lib.chains.filter(c=>c.kind==='route'&&c.confirmed&&!c.archived&&c.reading_scope==='sughra'&&c.qari_id===w.qari&&c.rawi===w.rawi);
 const route=routes[0],parent=lib.chains.find(c=>c.id===route?.book_chain_id),book=lib.books.find(b=>b.id===route?.book_id&&!b.archived);
 const author=lib.people.find(p=>p.id===book?.author_id&&!p.archived);
 if(routes.length!==1||!route||route.id!==w.route_id||route.route_code!==w.code||route.revision!==w.revision||!parent||parent.kind!=='book'||parent.book_id!==route.book_id||!parent.confirmed||parent.archived||parent.revision!==w.parent_rev||!book||!author||route.continuation_override||route.continuation_ids?.length!==w.tails)return fail('تغير الطريق أو مراجع التتمة');
 const graph=(c:BuilderChain)=>c.branches.map(b=>b.map(n=>{
  const p=lib.people.find(p=>p.id===n.person_id&&!p.archived);
  if(!p)return fail('راو غير متاح');
  return [n.person_id,p.name,n.route_source?'1':'0',n.source_level||''].join(field);
 }).join(row)).join(branch);
 const all=(lib.continuationSections||[]) as Section[];
 const unique=(title:string)=>{const found=all.filter(s=>s.title===title&&!s.continuation&&s.body?.trim());if(found.length!==1)return fail('مصدر غير فريد');return found[0];};
 const sections=[unique('من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند'),...(w.parts===5?[unique('من الإمام ابن الجزري إلى الإمام الداني — القراء السبعة')]:[]),unique('CHAIN:'+w.qari+':'+w.rawi),unique('CHAIN:'+w.qari+':sahaba'),unique('CHAIN:'+w.qari+':prophet')];
 const tails=route.continuation_ids!.map(id=>{const found=all.filter(s=>s.id===id&&s.body?.trim());if(found.length!==1)return fail('تتمة غير فريدة');return found[0];});
 if(sections.length!==w.parts||new Set(sections.map(s=>s.id)).size!==sections.length||new Set(tails.map(s=>s.id)).size!==tails.length)return fail('تعدد المصادر');
 // The first section is the Ubaydi bridge. Its reviewed teacher passage
 // has two equivalent spellings. All other section and graph bytes stay exact.
 // Restore only the reviewed historical spelling for the existing fingerprint.
 const originalSpelling=(body:string)=>body.replaceAll('فِيرُّه الشَّاطِبِيِّ','فِيرُّهْ الشَّاطِبِيِّ').replaceAll('عن أبي الدرداء h. وأخذ ابن عامر','عن أبى الدرداء h. وأخذ ابن عامر');
 const fingerprint=hash([route.id,parent.id,book.id,author.id,author.name,graph(route),graph(parent),sections.map((s,i)=>[s.id,s.legacyId||'',s.title,i===0?bridgeIdentityText(s.body):originalSpelling(s.body)].join(field)).join(row),tails.map(s=>[s.id,originalSpelling(s.body)].join(field)).join(row)].join(group));
 return {fingerprint,sections,route,parent};
}
/** A verified unchanged legacy source is a successful no-op refresh. Unlike
 * the two explicit replacement pins, these witnesses authorize no new prose.
 * A changed revision, graph, source, prefix or missing association blocks
 * automatic issuance/regeneration until reviewed, rather than rewriting it. */
export function verifyReviewedLegacyPrepared(chain:string,holding:Holding,prep:Preparation,rawi:string,lib:BuilderLibrary,witnesses=REVIEWED_LEGACY_SOURCES){
 const w=reviewedLegacySource(holding,prep,rawi,witnesses);
 if(!w)return undefined;
 if(!holding.ownerId||prep.ownerId!==holding.ownerId||prep.holdingId!==holding.id||prep.rawi!==rawi||(holding.rawi&&holding.rawi!==rawi)||!reachesJunction(holding))return fail('ملكية الإجازة أو حد السند');
 let signature:any;try{signature=JSON.parse(prep.sourceSignature||'');}catch{return fail('مرجع الإجازة غير صالح');}
 if(!signature||!Array.isArray(signature.sectionIds)||signature.sectionIds.some((id:unknown)=>typeof id!=='string')||signature.rawi!==rawi||![holding.id,holding.legacyId].filter(Boolean).includes(signature.holdingId))return fail('مرجع الإجازة غير مطابق');
 const evidence=reviewedSourceFingerprint(w,lib);
 if(evidence.fingerprint!==w.witness)return fail('تغير نص المصدر أو رسم السند');
 for(const s of evidence.sections)if(!signature.sectionIds.includes(s.id)&&!(s.legacyId&&signature.sectionIds.includes(s.legacyId)))return fail('مرجع المصدر غير محفوظ');
 const sequence=[holding.personalChain||'',...evidence.sections.map(s=>correctPreparedSourceWording(s.title,s.body))].join(' ');
 // Compare the two approved four-teacher readings without changing saved prose.
 if(!once(norm(bridgeIdentityText(chain)),norm(bridgeIdentityText(sequence))))return fail('لم يثبت نص السند كاملا بترتيبه');
 return {chain,changed:false as const,routeCode:w.code,routeRevision:evidence.route.revision,parentRevision:evidence.parent.revision,sectionIds:evidence.sections.map(s=>s.id)};
}
