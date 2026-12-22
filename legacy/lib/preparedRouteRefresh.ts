import {withoutTashkil,uniqueVocalizedSpan} from './tashkilComparison';
import type {BuilderLibrary} from './bookBuilder';
import {explicitUpperSanadEvidence} from './upperSanadEvidence';
import {resolveSanadContinuation} from './unifiedSanad';
import {normalizedSanadName} from './sanadNameEvidence';
import {cleanAllahSpelling} from './sanadPunctuation';
import {renderSanadSequence} from './branchedSanad';
import {reachesJunction,type PersonalChainHolding} from './personalSanadValidation';

export type PreparedRefreshSelection={routeId:string;routeRevision:number;parentRevision:number;sourceId:string};
type LegacyHolding=PersonalChainHolding&{unifiedSanad?:unknown;personalChain:string;qariId:string};
const clean=(s:string)=>cleanAllahSpelling(s.trim().replace(/[،.؛\s]+$/u,''));
const block=(reason:string)=>{throw Error('تحديث السند المحضّر يحتاج مراجعة: '+reason);};
/** Preview a narrowly scoped substitution in a derived text, not a personal
 * holding conversion. Only an explicitly selected, reviewed single Durrah
 * tilawah route is eligible. All prefix and suffix bytes stay intact. */
export function planPreparedRefresh(chain:string,holding:LegacyHolding,rawi:string,selection:PreparedRefreshSelection,lib:BuilderLibrary){
 if(holding.unifiedSanad||holding.chainMode==='complete'||holding.tariqNumber||holding.junction!=='ubaydi'||!reachesJunction(holding)||!rawi||(holding.rawi&&holding.rawi!==rawi))return block('حدود السند الشخصي أو الرواية');
 const route=lib.chains.find(c=>c.id===selection.routeId),parent=lib.chains.find(c=>c.id===route?.book_chain_id);
 if(!route||!parent||!route.confirmed||route.archived||!parent.confirmed||parent.archived||route.revision!==selection.routeRevision||parent.revision!==selection.parentRevision||route.reading_scope!=='sughra'||route.qari_id!==holding.qariId||route.rawi!==rawi||route.continuation_override||!route.continuation_ids?.length)return block('هوية الطريق أو مراجع التتمة تغيرت');
 const ev=explicitUpperSanadEvidence(lib,route);
 if(!ev?.valid||ev.ref.kind!=='tilawah'||ev.ref.sourceId!==selection.sourceId||ev.completedBranches.length!==1||ev.ref.parents.length||parent.branches.length!==1||parent.branches[0].length)return block('يلزم شاهد تلاوة واحد معتمد');
 const parts=lib.continuationSections||[],old=parts.filter(s=>s.id===selection.sourceId&&s.title===`CHAIN:${holding.qariId}:${rawi}`&&!s.continuation);
 const bridges=parts.filter(s=>s.title==='من إبراهيم العُبيدي إلى ابن الجزري — فرعا السند');
 if(old.length!==1||bridges.length!==1)return block('مرجع سابق أو وصلة مشتركة غير فريدة');
 const author=lib.people.find(p=>p.id===ev.ref.authorId&&!p.archived)?.name||'';
 const previous=clean(old[0].body),bridge=clean(bridges[0].body),prefix=clean(holding.personalChain);
 if(!author||!withoutTashkil(bridge).endsWith(withoutTashkil(author))||!uniqueVocalizedSpan(chain,prefix)||!uniqueVocalizedSpan(chain,bridge)||!uniqueVocalizedSpan(chain,prefix+'، '+bridge))return block('لم تثبت حدود المقطع الشخصي والمشترك حرفيا');
 const resolution=resolveSanadContinuation(parts,holding.qariId,rawi,route.continuation_ids);
 if(resolution.missing.length||normalizedSanadName(resolution.text)!==normalizedSanadName(route.continuation))return block('التتمة الحالية غير مطابقة');
 const qariClause=clean(resolution.sections[0].body).replace(/^[،.؛\s]+/u,'');
 if(!qariClause||!withoutTashkil(previous).endsWith(withoutTashkil(qariClause))||!uniqueVocalizedSpan(previous,'صاحب الرواية'))return block('حد الرواية والقارئ غير مطابق');
 const oldSahaba=parts.filter(s=>s.title===`CHAIN:${holding.qariId}:sahaba`),oldProphet=parts.filter(s=>s.title===`CHAIN:${holding.qariId}:prophet`);
 if(oldSahaba.length!==1||oldProphet.length!==1||normalizedSanadName(oldSahaba[0].body)!==normalizedSanadName(resolution.sections[1].body)||normalizedSanadName(oldProphet[0].body)!==normalizedSanadName(resolution.sections[2].body))return block('تغيرت تتمة الصحابة أو النبي ﷺ');
 const ids=ev.completedBranches[0],people=ids.map(id=>lib.people.find(p=>p.id===id&&!p.archived)?.name||'');
 if(people.some(n=>!n)||new Set(ids).size!==ids.length)return block('هوية راو غير متاحة');
 const replacement=cleanAllahSpelling(renderSanadSequence(people)+' صاحب الرواية، '+qariClause);
 const anchor=bridge+'، ';
 const oldSpan=uniqueVocalizedSpan(chain,anchor+previous),newSpan=uniqueVocalizedSpan(chain,anchor+replacement);
 const match=newSpan??oldSpan;
 if(!match)return block('لم يوجد المقطع السابق أو الحالي مرة واحدة بعد الوصلة');
 if(oldSpan&&newSpan&&oldSpan.end!==newSpan.end)return block('المقطع ملتبس');
 const after=chain.slice(match.end);
 const expectedTail=normalizedSanadName(oldSahaba[0].body+' '+oldProphet[0].body);
 if(!normalizedSanadName(after).startsWith(expectedTail))return block('النهاية المحفوظة لا تطابق التتمة');
 const upperStart=uniqueVocalizedSpan(chain,anchor)!.end;
 const next=newSpan?chain:chain.slice(0,upperStart)+replacement+after;
 return {chain:next,changed:next!==chain,beforeUpper:previous,afterUpper:replacement,routeCode:route.route_code,routeRevision:route.revision,parentRevision:parent.revision,sectionIds:[bridges[0].id,...resolution.sectionIds],citation:ev.ref.citation,url:ev.ref.url};
}
