import {planPreparedRefresh,type PreparedRefreshSelection} from '../lib/preparedRouteRefresh';
import {reviewedLegacySource,verifyReviewedLegacyPrepared} from '../lib/reviewedLegacyPreparedRefresh';
import {loadBuilderLibrary} from '../../lib/sanad-library';
import type {AssemblyHolding} from '../lib/assembleIjazah';
import {sanadNarratorCount} from '../lib/sanadNarratorCount';
import {isDeepStrictEqual} from 'node:util';
import {assembleOrderedSanads} from '../lib/assembleOrderedSanads';
import {selectTeachers} from '../lib/directTeachers';
import {orderedSanadIds,orderedSanadPreviewSchema,personalBranchDiagram,resolveOrderedSanads,type OrderedSanadProvenance} from '../lib/orderedSanads';
import {isAppAdmin} from '../lib/admin';
import {z} from 'zod';
import {createEndpoint} from 'zitejs/backend';
import {zite} from 'zitejs/db';
import {assembleHoldingIjazah} from '../lib/assembleHoldingIjazah';
import {QURRA} from '../lib/qurra';
import {canUsePersonalSanad,sanadBlockMessage} from '../lib/personalSanadValidation';
export default createEndpoint({
 description:'Prepare one stable, automatically assembled sanad per held ijazah, updating it instead of creating duplicates',
 authenticated:true,
 inputSchema:z.object({holdingId:z.string(),savedRefresh:z.enum(['list','one','all']).optional(),refreshScope:z.enum(['admin','personal']).optional(),refreshIssuer:z.string().max(100).optional(),preparationId:z.string().uuid().optional(),teacherChoices:z.record(z.string().uuid(),z.array(z.string().min(1).max(250)).min(1).max(32)).optional(),holdingIds:orderedSanadIds.optional(),previewOnly:z.boolean().optional(),readinessOnly:z.boolean().optional(),refreshRouteId:z.string().uuid().optional(),rawi:z.string().optional(),ownerId:z.string().optional()}),
 outputSchema:z.object({sanadId:z.string(),updated:z.boolean(),heading:z.string(),savedRefreshRows:z.array(z.object({id:z.string(),label:z.string(),rawi:z.string(),isOwn:z.boolean().optional(),issuerKey:z.string().optional(),issuerName:z.string().optional(),draftCount:z.number().optional(),state:z.enum(['pending','verified','historical','review']),message:z.string(),before:z.string().optional(),after:z.string().optional()})).optional(),ready:z.literal(true).optional(),preview:orderedSanadPreviewSchema.optional(),refreshPreview:z.object({chain:z.string(),changed:z.boolean(),beforeUpper:z.string(),afterUpper:z.string(),routeCode:z.string(),routeRevision:z.number(),parentRevision:z.number(),sectionIds:z.array(z.string()),citation:z.string(),url:z.string()}).optional()}),
 execute:async({input,context})=>{
  if(input.teacherChoices&&(!input.holdingIds||Object.keys(input.teacherChoices).some(id=>!input.holdingIds!.includes(id))))throw Error('اختر سندًا متاحًا');
  const admin=(await isAppAdmin(context.user.email));
  const uid=admin&&input.ownerId?input.ownerId:context.user.id;
  if(!admin&&uid!==context.user.id)throw new Error('غير مصرح');
  if(input.refreshScope==='admin'&&!input.savedRefresh)throw Error('غير مصرح');
  if(input.savedRefresh){
   const global=input.refreshScope==='admin';
   if(global&&(!admin||context.account?.role!=='admin'||!context.account.active||!context.scope?.system||context.scope.inspection||context.scope.readOnly||input.ownerId!==undefined))throw Error('غير مصرح');
   if(uid!==context.user.id||input.holdingIds||input.refreshRouteId||input.readinessOnly||input.previewOnly)throw Error('غير مصرح');
   const {records:all,hasMore}=await zite.preparedIjazahs.findAll({...(global?{}:{filters:{ownerId:uid}}),limit:2000});
   if(hasMore)throw Error('تجاوز عدد الأسانيد الحد المتاح؛ راجع الإدارة');
   const own=all.filter(p=>global?Boolean(p.ownerId):p.ownerId===uid);
   const issuerKey=(p:typeof own[number])=>p.ownerId?.startsWith('guest:')?p.ownerId:'user:'+(p.ownerId||'');
   const eligible=own.filter(p=>!input.refreshIssuer||input.refreshIssuer==='all'||issuerKey(p)===input.refreshIssuer);
   const selected=input.savedRefresh==='one'?eligible.filter(p=>p.id===input.preparationId):eligible;
   if(input.savedRefresh==='one'&&selected.length!==1)throw Error('السند المحضّر غير متاح');
   const names=new Map<string,string>();
   if(global){
    const [users,guests]=await Promise.all([zite.auth.findAllUsers({limit:2000}),zite.additionalShaykhs.findAll({limit:2000})]);
    for(const u of users.records)names.set('user:'+u.id,u.name||'حساب محفوظ');
    for(const g of guests.records)names.set('guest:'+g.id,g.name||'شيخ إضافي');
   }
   const {records:certs,hasMore:moreCerts}=await zite.certificates.findAll({limit:2000});
   if(moreCerts)throw Error('تجاوز عدد الشهادات الحد المتاح؛ راجع الإدارة');
   const first=(v:string|string[]|undefined)=>Array.isArray(v)?v[0]:v;
   const ownerOf=(r:{additionalShaykh?:string;shaykh?:string|string[]})=>r.additionalShaykh?'guest:'+r.additionalShaykh:first(r.shaykh);
   const rows:{id:string;label:string;rawi:string;issuerKey:string;issuerName:string;draftCount:number;state:'pending'|'verified'|'historical'|'review';message:string;before?:string;after?:string}[]=[];
   const libraries=new Map<string,ReturnType<typeof loadBuilderLibrary>>();
   const lib=(owner:string)=>{let p=libraries.get(owner);if(!p){p=loadBuilderLibrary(context.client,owner);libraries.set(owner,p);}return p;};
   for(const prep of selected){
    const uid=prep.ownerId||'';
    const rawi=prep.rawi||'';
    const linked=certs.filter(c=>first(c.sanad)===prep.sanadId&&c.publicationStatus==='draft');
    const draftCount=linked.filter(c=>ownerOf(c)===uid).length;
    const key=issuerKey(prep);
    const base={id:prep.id,isOwn:uid===context.user.id,label:prep.name||rawi||'سند محضّر',rawi,issuerKey:key,issuerName:names.get(key)||'حساب محفوظ',draftCount};
    if(input.savedRefresh==='list'){rows.push({...base,state:'pending',message:'لم يُتحقق منه بعد'});continue;}
    try{
     const h=prep.holdingId?await zite.ijazahHoldings.findOne({id:prep.holdingId}).catch(()=>null):null;
     if(!h){rows.push({...base,state:'historical',message:'إجازة أصلية غير متاحة؛ السند التاريخي محفوظ'});continue;}
     if(h.ownerId!==uid||!canUsePersonalSanad(h)||!rawi||(h.rawi&&h.rawi!==rawi)||!QURRA.find(q=>q.id===h.qariId)?.rawis.some(r=>r===rawi))throw Error('ملكية الإجازة أو حدود السند غير مطابقة');
     if(own.filter(p=>p.holdingId===h.id&&p.rawi===rawi).length!==1||own.filter(p=>p.sanadId===prep.sanadId).length!==1)throw Error('تعددت مراجع السند');
     const saved=prep.sanadId?await zite.asaneed.findOne({id:prep.sanadId}).catch(()=>null):null;
     const owner=saved?ownerOf(saved):undefined;
     if(!saved?.chain||owner!==uid||saved.orderedSanads||linked.length!==draftCount)throw Error('السند المحضّر غير متاح أو يحتاج مراجعة');
     const label=h.shortName?base.label+' — '+h.shortName:base.label;
     if(prep.routeRefresh){
      const plan=planPreparedRefresh(saved.chain,{...h,qariId:h.qariId||'',personalChain:h.personalChain||'',junction:h.junction||''},rawi,prep.routeRefresh,await lib(uid));
      if(plan.changed){rows.push({...base,label,state:'review',message:'توجد فروق تحتاج مراجعة واعتمادًا قبل الحفظ؛ لم يُغيّر النص',before:plan.beforeUpper,after:plan.afterUpper});continue;}
     }else if(reviewedLegacySource(h,prep,rawi)){
      if(!verifyReviewedLegacyPrepared(saved.chain,h,prep,rawi,await lib(uid)))throw Error('مرجع غير متاح');
     }else{rows.push({...base,label,state:'review',message:'لا يوجد مرجع تحديث معتمد؛ النص محفوظ'});continue;}
     rows.push({...base,label,state:'verified',message:'السند مطابق للمصدر المعتمد؛ لا يحتاج إلى تغيير'});
    }catch(error){rows.push({...base,state:'review',message:error instanceof Error?error.message:'تعذر التحقق؛ النص محفوظ'});}
   }
   return {sanadId:'',updated:false,heading:'الأسانيد المحضّرة',savedRefreshRows:rows};
  }
  const holding=await zite.ijazahHoldings.findOne({id:input.holdingId}).catch(()=>null);
  if(!holding||holding.ownerId!==uid)throw new Error('الإجازة غير متاحة');
  if(!canUsePersonalSanad(holding as typeof holding & {personalSanadConfirmed?:boolean}))throw new Error(sanadBlockMessage);
  const q=QURRA.find(q=>q.id===holding.qariId);
  if(!q)throw new Error('القراءة غير معروفة');
  const selectedRawi=input.rawi||holding.rawi||'';
  if(!selectedRawi)throw new Error('إصدار الشهادة برواية واحدة فقط؛ اختر إحدى الروايتين');
  if(!q.rawis.some(r=>r===selectedRawi)||(holding.rawi&&holding.rawi!==selectedRawi))throw new Error('الرواية غير متاحة في إجازتك');
  const {records:sections}=await zite.sanadSections.findAll({limit:2000});
  const visibleSections=sections.filter(s=>!s.ownerId||s.ownerId===uid).map(s=>({id:s.id,title:s.title||'',body:s.body||'',sectionType:s.sectionType||'',formatting:s.formatting||''}));
  // Existing preparations are the only place an explicit refresh selection
  // may be recorded; a matching reading alone never selects a new route.
  const {records:preparations}=await zite.preparedIjazahs.findAll({filters:{ownerId:uid},limit:2000});
  const preparation=(id:string)=>{const found=preparations.filter(p=>p.holdingId===id&&(p.rawi||'')===selectedRawi);if(found.length>1&&found.some(p=>p.routeRefresh))throw Error('تعددت مراجع التحديث لهذا السند');return found[0];};
  let libraryPromise:ReturnType<typeof loadBuilderLibrary>|undefined;
  const library=()=>libraryPromise??=(loadBuilderLibrary(context.client,uid));
  const reviewExisting=async(h:typeof holding,prep:typeof preparations[number]|undefined)=>{
   if(!prep||!reviewedLegacySource(h,prep,selectedRawi))return undefined;
   if(preparations.filter(p=>p.holdingId===h.id&&(p.rawi||'')===selectedRawi).length!==1)throw Error('تعددت مراجع التحديث لهذا السند');
   const row=prep.sanadId?await zite.asaneed.findOne({id:prep.sanadId}).catch(()=>null):null;
   const owner=Array.isArray(row?.shaykh)?row.shaykh[0]:row?.shaykh;
   if(!row?.chain||owner!==uid)throw Error('السند المحضر غير متاح');
   const evidence=verifyReviewedLegacyPrepared(row.chain,h,prep,selectedRawi,await library());
   if(!evidence)throw Error('مرجع التحديث غير متاح');
   return {row,evidence};
  };

  const refresh=async(result:Awaited<ReturnType<typeof assembleHoldingIjazah>>,h:AssemblyHolding,selection?:PreparedRefreshSelection)=>{
   if(!selection||result.missing.length)return result;
   const lib=await library(),plan=planPreparedRefresh(result.chain,h,selectedRawi,selection,lib);
   const isnad=planPreparedRefresh(result.isnad,h,selectedRawi,selection,lib).chain;
   const oldIds=new Set((lib.continuationSections||[]).filter(s=>s.id===selection.sourceId||s.title===`CHAIN:${h.qariId}:sahaba`||s.title===`CHAIN:${h.qariId}:prophet`).map(s=>s.id));
   return {...result,chain:plan.chain,isnad,sectionIds:[...new Set([...result.sectionIds.filter(id=>!oldIds.has(id)),...plan.sectionIds])]};
  };
  if(input.refreshRouteId){
   if(input.holdingIds||input.readinessOnly)throw Error('اختر سندا محضرا واحدا للمعاينة');
   const saved=preparation(holding.id);
   if(!saved?.sanadId)throw Error('السند المحضر غير متاح');
   const row=await zite.asaneed.findOne({id:saved.sanadId}).catch(()=>null);
   const owner=Array.isArray(row?.shaykh)?row.shaykh[0]:row?.shaykh;
   if(!row?.chain||owner!==uid)throw Error('السند المحضر غير متاح');
   const lib=await library(),route=lib.chains.find(r=>r.id===input.refreshRouteId),parent=lib.chains.find(p=>p.id===route?.book_chain_id);
   const sources=(lib.continuationSections||[]).filter(s=>s.title===`CHAIN:${holding.qariId}:${selectedRawi}`&&!s.continuation);
   if(!route||!parent||sources.length!==1)throw Error('مرجع التحديث غير متاح');
   const selection={routeId:route.id,routeRevision:route.revision,parentRevision:parent.revision,sourceId:sources[0].id};
   return {sanadId:row.id,updated:false,heading:'معاينة تحديث السند',refreshPreview:planPreparedRefresh(row.chain,{...holding,qariId:q.id,personalChain:holding.personalChain||''},selectedRawi,selection,lib)};
  }
  if(input.holdingIds){
   if(input.holdingIds[0]!==holding.id)throw Error('اختر السند الأساسي أولًا');
   const {records}=await zite.ijazahHoldings.findAll({filters:{ownerId:uid},limit:2000});
   const originals=resolveOrderedSanads(input.holdingIds,records,h=>h.ownerId===uid&&h.qariId===q.id&&(!h.rawi||h.rawi===selectedRawi)&&canUsePersonalSanad(h));
   for(const h of originals)await reviewExisting(h,preparation(h.id));
   const selected=originals.map(h=>{
    const choices=input.teacherChoices?.[h.id];
    return choices?selectTeachers(h,choices):h;
   });
   const assembled=await assembleOrderedSanads(selected.map((h,index)=>({
    original:originals[index],
    holding:{...h,qariId:q.id,rawi:selectedRawi,personalChain:h.personalChain||'',junction:h.junction||'ubaydi'},
    branch:{sourceId:h.id,continuationId:null,routeId:h.unifiedSanad?.routeId??null,label:h.shortName||h.sourceTeacherName||h.name||'سند محفوظ',
     ...(input.teacherChoices?.[h.id]?{directTeachers:input.teacherChoices[h.id]}:{}),
     ...personalBranchDiagram(h.unifiedSanad?.prefix??h.personalChain??'',h.unifiedSanad?.prefixPersonIds??h.personalPersonIds??[])},
   })),visibleSections,undefined,(assembled,index)=>refresh(assembled,{...selected[index],qariId:q.id,rawi:selectedRawi,personalChain:selected[index].personalChain||'',junction:selected[index].junction||'ubaydi'},preparation(selected[index].id)?.routeRefresh));
   if(input.readinessOnly)return {sanadId:'',updated:false,heading:assembled.heading,ready:true as const};
   if(input.previewOnly)return {sanadId:'',updated:false,heading:assembled.heading,preview:{chain:assembled.chain,branches:assembled.branches.map((branch,index)=>({...branch,narratorCount:sanadNarratorCount({...selected[index],qariId:q.id,rawi:selectedRawi,personalChain:selected[index].personalChain||'',junction:selected[index].junction||'ubaydi'},branch,visibleSections)}))}};
   const orderedSanads:OrderedSanadProvenance={version:1,kind:'holding',qariId:q.id,rawi:selectedRawi,branches:assembled.branches};
   const {records:previous}=await zite.asaneed.findAll({filters:{shaykh:uid},limit:2000});
   const reusable=previous.find(row=>!row.additionalShaykh&&row.chain===assembled.chain&&(row.tariqNumber||'')===(holding.tariqNumber||'')&&
    (row.tariqName||'')===(holding.tariqName||'')&&
    isDeepStrictEqual(row.orderedSanads,orderedSanads)&&
    (row.bookAuthor||'')===(holding.bookAuthor||'')&&(row.routeSource||'')===(holding.routeSource||''));
   if(reusable)return {sanadId:reusable.id,updated:false,heading:assembled.heading};
   const saved=await zite.asaneed.create({record:{generatedForDraft:true,orderedSanads,tariqNumber:holding.tariqNumber||'',tariqName:holding.tariqName||'',
    bookAuthor:holding.bookAuthor||'',routeSource:holding.routeSource||'',title:selectedRawi+' — السند المعتمد',
    chain:assembled.chain,qiraah:null,shaykh:uid,certificates:null}});
   return {sanadId:saved.id,updated:false,heading:assembled.heading};
  }
  if(input.previewOnly&&!input.readinessOnly)throw Error('اختر سندًا محفوظًا للمعاينة');
  const existing=preparation(holding.id);
  const reviewed=await reviewExisting(holding,existing);
  if(reviewed){
   const heading=reviewed.row.chain!.match(/^【بيان القراءة:([^】]+)】/)?.[1];
   if(!heading)throw Error('بيان القراءة غير متاح');
   return input.readinessOnly?{sanadId:'',updated:false,heading,ready:true as const}:{sanadId:reviewed.row.id,updated:false,heading};
  }
  const assembled=await refresh(await assembleHoldingIjazah({...holding,rawi:selectedRawi} as Parameters<typeof assembleHoldingIjazah>[0],visibleSections),{...holding,qariId:q.id,rawi:selectedRawi,personalChain:holding.personalChain||'',junction:holding.junction||'ubaydi'},existing?.routeRefresh);
  if(assembled.missing.length)throw new Error('لم تكتمل الأسانيد: '+assembled.missing.join('، '));
  if(input.readinessOnly)return {sanadId:'',updated:false,heading:assembled.heading,ready:true as const};
  const sig=JSON.stringify({chain:assembled.chain,sectionIds:assembled.sectionIds,holdingId:holding.id,rawi:selectedRawi});
  if(existing){
    const sanad=existing.sanadId?await zite.asaneed.findOne({id:existing.sanadId}).catch(()=>null):null;
    const owner=Array.isArray(sanad?.shaykh)?sanad.shaykh[0]:sanad?.shaykh;
    if(sanad&&owner===uid){
      if(sanad.chain!==assembled.chain||sanad.bookAuthor!==holding.bookAuthor||sanad.routeSource!==holding.routeSource){await zite.asaneed.update({id:sanad.id,record:{tariqNumber:holding.tariqNumber||'',tariqName:holding.tariqName||'',bookAuthor:holding.bookAuthor||'',routeSource:holding.routeSource||'',chain:assembled.chain,title:`${selectedRawi||holding.name||'إجازة'} — السند المعتمد`}});}
      await zite.preparedIjazahs.update({id:existing.id,record:{sourceSignature:sig}});
      return {sanadId:sanad.id,updated:true,heading:assembled.heading};
    }
  }
  const record=await zite.asaneed.create({record:{tariqNumber:holding.tariqNumber||'',tariqName:holding.tariqName||'',bookAuthor:holding.bookAuthor||'',routeSource:holding.routeSource||'',title:`${selectedRawi||holding.name||'إجازة'} — السند المعتمد`,chain:assembled.chain,qiraah:null,shaykh:uid,certificates:null}});
  if(existing)await zite.preparedIjazahs.update({id:existing.id,record:{sanadId:record.id,rawi:selectedRawi,sourceSignature:sig}});
  else await zite.preparedIjazahs.create({record:{name:selectedRawi||holding.name||'إجازة',ownerId:uid,holdingId:holding.id,rawi:selectedRawi,sanadId:record.id,sourceSignature:sig}});
  return {sanadId:record.id,updated:false,heading:assembled.heading};
 }
});
