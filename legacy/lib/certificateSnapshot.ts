import {personalAppearance} from './certificateAppearance';
import {readMatnSourceDocument} from './readMatnSource';
import {readMatnPresentation,DEFAULT_MATN_HEADING,resolveMatnHeading} from './matnPresentation';
import {assembleMatnCertificate,storedMatnDocument,defaultMatnWording,findMatnCertificateTemplate,matnFormats} from './matnCertificate';
import {currentRouteEmphasis} from './currentRouteEmphasis';
import {currentPreservedRouteText} from './certificateRouteChoice';
import {standardRouteSources} from './standardRouteSources';
import {extractTeacherTransmission} from './receivedTransmission';
import {arabicSearchKey} from './arabicSearch';
import {zite} from 'zitejs/db';
import {context} from '../compat/context';
import {assembleHoldingIjazah} from './assembleHoldingIjazah';
import {planPreparedRefresh} from './preparedRouteRefresh';
import {reviewedLegacySource,verifyReviewedLegacyPrepared,ReviewedLegacySourceError} from './reviewedLegacyPreparedRefresh';
import {loadBuilderLibrary} from '../../lib/sanad-library';
import {sectionPrintPhrases,parseFormatting} from './sanadFormatting';
import {readingIdentityFromHeading} from './riwayahSvgHeading';
import {canUsePersonalSanad,sanadInChain,sanadBlockMessage,reachesJunction} from './personalSanadValidation';
const one=(v?:string|string[])=>Array.isArray(v)?v[0]:v;
// A pinned scholarly correction must never silently fall back to an older certificate snapshot.
class PreparedRouteRefreshError extends Error {}
class DraftSanadUnavailableError extends Error {}
export class MatnSourceReviewError extends Error {}
const matnReviewMessage='تعذر التحقق من مصدر سند المتن؛ راجع السند المرتبط قبل المعاينة أو الاعتماد';
/** Draft-only defense in depth. Match the reviewed wrong transmission clauses
 * within their specific standard reading, never delete names from other paths.
 * Do not transform the text, custom wording, or immutable issued snapshots. */
export class ObsoleteDraftSanadError extends Error {}
export function assertCurrentDraftSanad(chain:string){
 const normalize=(v:string)=>v.replace(/[ً-ْٰـ]/gu,'').replace(/ى/g,'ي').replace(/\s+/gu,' ').trim();
 const heading=normalize(chain.match(/^【بيان القراءة:([^】]+)】/)?.[1]||'');
 const text=normalize(chain);
 const durrah=heading.includes('الدرة')&&heading.includes('التحبير');
 const shatibi=heading.includes('الشاطبية')&&heading.includes('التيسير');
 const rules:string[]=[];
 if(durrah&&heading.includes('روح')&&heading.includes('يعقوب'))rules.push(
  'محمد بن محمد الجزري، عن أبي محمد عبد الرحمن بن أحمد البغدادي،',
  'عن أبي الفضل عبد القاهر بن عبد السلام الشريف المكي، عن أبي عبد الله محمد بن الحسين الكارزيني،');
 if(durrah&&heading.includes('ابن وردان'))rules.push(
  'عن أبي حفص عمر بن الحسن الدمشقي، عن أبي الحسن علي بن أحمد المقدسي',
  'عن أبي محمد عبد الله بن علي البغدادي المعروف بـ سبط الخياط، عن أبي الفضل عبد القاهر بن عبد السلام الشريف المكي،');
 if(durrah&&heading.includes('ابن جماز'))rules.push(
  'عن أبي علي الحسن بن الفضل الشرمقاني،','سليمان بن محمد المعروف بـ ابن جماز صاحب الرواية');
 if(shatibi&&heading.includes('خلف')&&heading.includes('حمزة'))rules.push(
  'عن أبي الحسن إدريس بن عبد الكريم الحداد،');
 if(rules.some(rule=>text.includes(normalize(rule))))throw new ObsoleteDraftSanadError('السند المحفوظ يحتوي نصًا قديمًا قبل التصحيح؛ راجع السند المعتمد قبل المعاينة أو الإصدار');
 return chain;
}

/** Resolve only an issuer-owned source. Legacy references require a unique
 * exact chain match; never persist a guessed association. */
export async function currentMatnDocument(sanad:any,uid:string,override?:any){
 const metadata=JSON.parse(sanad.matnFormatting||'{}');
 const original=metadata.document?{...metadata.document,formats:metadata.document.formats??matnFormats(metadata.formats),introFormats:metadata.document.introFormats??matnFormats(metadata.introFormats),endFormats:metadata.document.endFormats??matnFormats(metadata.endFormats)}:undefined;
 if(!storedMatnDocument.safeParse(original).success)throw new MatnSourceReviewError(matnReviewMessage);
 const ref=override??original.sourceMatn;
 const issuerId=sanad._core?.issuer_id;
 const guestId=sanad.additionalShaykh||'';
 if(issuerId&&(!ref?.id||/^\d+$/.test(ref.id))){
  if(ref?.ownerId&&ref.ownerId!==uid||ref?.guestId&&ref.guestId!==guestId)throw new MatnSourceReviewError(matnReviewMessage);
  const scope={issuerId,guestId,ownerId:uid,sourceType:guestId?'additional':'personal'};
  const {data,error}=await context().client.rpc('propose_matn_source',{target_issuer:issuerId,scope_ref:scope,doc:original});
  if(error||!data?.id)throw new MatnSourceReviewError(matnReviewMessage);
  const proposed=await readMatnSourceDocument(context().client,issuerId,{...scope,reviewSanadId:sanad.id,id:data.id,catalogId:ref?.catalogId});
  if(proposed.sanad!==original.sanad)throw new MatnSourceReviewError(matnReviewMessage);
  return {...proposed,sourceReviewRequired:true};
 }
 if(issuerId&&ref?.id&&!/^\d+$/.test(ref.id)){
  if(ref.issuerId&&ref.issuerId!==issuerId||ref.ownerId&&ref.ownerId!==uid||ref.guestId&&ref.guestId!==guestId)throw new MatnSourceReviewError(matnReviewMessage);
  return readMatnSourceDocument(context().client,issuerId,{...ref,reviewSanadId:sanad.id,issuerId,ownerId:uid,guestId,sourceType:guestId?'additional':'personal'});
 }
 if(ref?.issuerId&&sanad._core?.issuer_id!==ref.issuerId)throw new MatnSourceReviewError(matnReviewMessage);
 if(ref?.ownerId&&ref.ownerId!==uid)throw new MatnSourceReviewError(matnReviewMessage);
 let sources:any[]=[];
 if(sanad.additionalShaykh){
  if(ref?.guestId&&ref.guestId!==sanad.additionalShaykh)throw new MatnSourceReviewError(matnReviewMessage);
  const {records}=await zite.additionalShaykhExtensions.findAll({filters:{shaykhId:sanad.additionalShaykh},limit:100});
  const extensions=records.filter(r=>r.shaykhId===sanad.additionalShaykh);
  if(extensions.length!==1)throw new MatnSourceReviewError(matnReviewMessage);
  const parsed=JSON.parse(extensions[0].mutoonJson||'[]');
  if(!Array.isArray(parsed))throw new MatnSourceReviewError(matnReviewMessage);
  sources=parsed;
 }else{
  if(ref?.guestId)throw new MatnSourceReviewError(matnReviewMessage);
  const {records}=await zite.mutoonHoldings.findAll({filters:{ownerId:uid},limit:2000});
  sources=records.filter(m=>m.ownerId===uid);
 }
 const stableId=typeof ref?.id==='string'&&ref.id.length>0&&!/^\d+$/.test(ref.id);
 const candidates=stableId?sources.filter(m=>m.id===ref.id):sources.filter(m=>!m.archived&&m.sanadText===original.sanad&&(ref?.catalogId?m.catalogId===ref.catalogId:m.name===(ref?.name||original.bookName)));
 if(candidates.length!==1)throw new MatnSourceReviewError(matnReviewMessage);
 const source=candidates[0];
 if(source.archived)throw new MatnSourceReviewError("السند مؤرشف؛ راجع مصدر الشهادة");
 if(ref?.catalogId&&source.catalogId!==ref.catalogId)throw new MatnSourceReviewError(matnReviewMessage);
 if(!stableId&&(typeof source.id!=='string'||!source.id||/^\d+$/.test(source.id)||source.sanadText!==original.sanad))throw new MatnSourceReviewError(matnReviewMessage);
 if(typeof source.sanadText!=='string'||!source.sanadText.trim())throw new MatnSourceReviewError('سند المتن المرتبط غير مكتمل');
 let name=source.name,shared=original.heading??DEFAULT_MATN_HEADING,headingArtworkNumber=original.headingArtworkNumber;
 if(source.catalogId){
  const {data,error}=await context().client.from('matn_catalog').select('title,heading,artwork_number,status').eq('id',source.catalogId).maybeSingle();
  if(error)throw error;
  if(data?.status!=='published')throw new MatnSourceReviewError('المتن المشترك غير متاح للإصدار');
  name=data.title||name;shared=data.heading??DEFAULT_MATN_HEADING;headingArtworkNumber=data.artwork_number||undefined;
 }
 const {records:templates}=await zite.mutoonTextTemplates.findAll({limit:2000});
 const intro=findMatnCertificateTemplate(templates,source.introductionId,uid),end=findMatnCertificateTemplate(templates,source.conclusionId,uid);
 if(source.introductionId&&!intro||source.conclusionId&&!end)throw new MatnSourceReviewError('نموذج المقدمة أو الخاتمة غير متاح');
 return {...original,sourceReviewRequired:!stableId,editorVersion:2,sourceMatn:{issuerId:ref?.issuerId,sourceType:sanad.additionalShaykh?"additional":"personal",label:source.label,teacher:source.teacher,introductionId:source.introductionId,conclusionId:source.conclusionId,id:source.id,ownerId:uid,guestId:sanad.additionalShaykh||'',catalogId:source.catalogId,name},bookName:name,intro:intro?.body||'',wording:source.wordingText?.trim()||defaultMatnWording,sanad:source.sanadText,end:end?.body||'',formats:matnFormats(source.sanadFormatting),introFormats:matnFormats(intro?.formatting),endFormats:matnFormats(end?.formatting),headingArtworkNumber,heading:resolveMatnHeading(shared,readMatnPresentation(source.sanadFormatting).heading??null,undefined,{})};
}
function matnDocumentChain(document:any){return assembleMatnCertificate({name:document.bookName,sanadText:document.sanad,wordingText:document.wording},document.intro,document.end);}
async function resolveCurrentIssuance(sanadId:string,uid:string,{persist=true,override,certificate}:{persist?:boolean;override?:unknown;certificate?:{subjectCode?:string;issuerId?:string}}={}){
 const sanad=await zite.asaneed.findOne({id:sanadId}).catch(()=>null);
 if(!sanad||one(sanad.shaykh)!==uid)throw new DraftSanadUnavailableError('السند غير موجود لهذا الحساب');
 if(Number(certificate?.subjectCode)>=21){
  const core=(sanad as typeof sanad & {_core?:{issuer_id:string}})._core;
  if(sanad.matnCode!==certificate?.subjectCode||core?.issuer_id!==certificate?.issuerId)throw new MatnSourceReviewError(matnReviewMessage);
 }
 if(sanad.matnCode){
  try{
   const {data,error}=await context().client.from('certificate_subjects').select('kind').eq('code',sanad.matnCode).single();
   if(error||data?.kind!=='matn'||!sanad.chain?.trim())throw new MatnSourceReviewError('سند المتن غير مكتمل');
   const matnDocument=await currentMatnDocument(sanad,uid,override);
   return {chain:matnDocumentChain(matnDocument),matnDocument};
  }catch(error){if(error instanceof MatnSourceReviewError)throw error;throw new MatnSourceReviewError(matnReviewMessage);}
 }
 if(sanad.orderedSanads?.version===1&&sanad.chain)return {chain:sanad.chain};
 // Additional-shaykh drafts use the chain validated when they were created or
 // transferred. Previewing must not rewrite their preserved sanad.
 if(sanad.additionalShaykh){
  if(sanad.unifiedHolding){const {records:sections}=await zite.sanadSections.findAll({limit:2000});const assembled=await assembleHoldingIjazah(sanad.unifiedHolding,sections.map(s=>({id:s.id,title:s.title||'',body:s.body||'',sectionType:s.sectionType||'',formatting:s.formatting||''})));if(assembled.missing.length)throw Error(assembled.missing.join('، '));return {chain:assembled.chain};}
  const guest=await zite.additionalShaykhs.findOne({id:sanad.additionalShaykh});
  if(!guest||!sanad.chain||!(['ubaydi','jazari'] as const).some(junction=>reachesJunction({personalChain:sanad.chain,junction})))throw new Error(sanadBlockMessage);
  return {chain:sanad.tariqNumber&&sanad.tariqName?currentPreservedRouteText(sanad.chain,sanad.tariqName):sanad.chain};
 }
 const sourceOwner=uid;
 const {records:preps}=await zite.preparedIjazahs.findAll({filters:{ownerId:sourceOwner},limit:2000});
 const matches=preps.filter(p=>p.sanadId===sanad.id);
 const prep=matches[0];
 if(!prep)throw new Error(sanadBlockMessage);
 if(matches.length!==1&&matches.some(p=>p.routeRefresh))throw new PreparedRouteRefreshError('تعددت مراجع التحديث لهذا السند');
 let chain:string;
 try{
  const holding=await zite.ijazahHoldings.findOne({id:prep.holdingId||''}).catch(()=>null);
  if(!holding||holding.ownerId!==sourceOwner)throw new Error('الإجازة المرتبطة بهذا السند حُذفت؛ اختر إجازة محفوظة أخرى');
  if(!canUsePersonalSanad(holding as typeof holding & {personalSanadConfirmed?:boolean}))throw new Error(sanadBlockMessage);
  const {records:sections}=await zite.sanadSections.findAll({limit:2000});
  const rawi=prep.rawi||holding.rawi||'';
  if(reviewedLegacySource(holding,prep,rawi)){
   if(matches.length!==1)throw new ReviewedLegacySourceError('تعددت مراجع التحديث لهذا السند');
   try{
    const evidence=verifyReviewedLegacyPrepared(sanad.chain||'',holding,prep,rawi,await loadBuilderLibrary(context().client,sourceOwner));
    if(!evidence)throw Error('مرجع غير متاح');
    return {chain:evidence.chain};
   }catch(error){throw new ReviewedLegacySourceError(error instanceof Error?error.message:'تعذر التحقق من المصدر');}
  }
  const assemblyHolding={...holding,rawi} as Parameters<typeof assembleHoldingIjazah>[0];
  const result=await assembleHoldingIjazah(assemblyHolding,sections.map(s=>({id:s.id,title:s.title||'',body:s.body||'',sectionType:s.sectionType||'',formatting:s.formatting||''})));
  if(result.missing.length)throw Error('السند غير مكتمل: '+result.missing.join('، '));
  chain=result.chain;
  if(prep.routeRefresh){
   const lib=await loadBuilderLibrary(context().client,sourceOwner);
   chain=planPreparedRefresh(chain,{...assemblyHolding,personalChain:holding.personalChain||'',junction:holding.junction||'ubaydi'},rawi,prep.routeRefresh,lib).chain;
  }
  if(!sanadInChain(chain,holding.unifiedSanad?.prefix||holding.personalChain||''))throw new Error(sanadBlockMessage);
 }catch(error){
  if(prep.routeRefresh)throw new PreparedRouteRefreshError(error instanceof Error?error.message:'تعذر التحقق من مرجع السند المحضّر');
  throw error;
 }
 if(persist&&chain!==sanad.chain&&!context().scope?.readOnly)await zite.asaneed.update({id:sanad.id,record:{chain}});
 return {chain};
}
export async function getCurrentSanadForIssuance(sanadId:string,uid:string,options:{persist?:boolean}={}){return assertCurrentDraftSanad((await resolveCurrentIssuance(sanadId,uid,options)).chain);}

export async function collectSnapshotFormatting(sanadId:string,uid:string,chain:string,resolvedMatnDocument?:any){
 const sanad=await zite.asaneed.findOne({id:sanadId});
 if(sanad.matnCode){
  const document=resolvedMatnDocument??await currentMatnDocument(sanad,uid);
  const metadata=JSON.parse(sanad.matnFormatting||'{}');
  const phrases:{text:string;font:string;size:number;color:string}[]=[];
  for(const formats of [document?.formats??matnFormats(metadata.formats),document?.introFormats??matnFormats(metadata.introFormats),document?.endFormats??matnFormats(metadata.endFormats)]){
   if(Array.isArray(formats))for(const f of formats)if(typeof f.text==='string'&&chain.includes(f.text))phrases.push({text:f.text,font:f.bold?'Sakkal Kitab':'KSA Regular',size:9,color:f.color==='primary'||f.color==='secondary'?f.color:'charcoal'});
  }
  const {records:styles}=await zite.sanadPrintStyles.findAll({filters:{sanadId},limit:50});
  let settings:unknown=null;try{settings=JSON.parse(styles.find(s=>s.ownerId===uid)?.settings||'null');}catch{}
  const appearanceDefaults=sanad.additionalShaykh?null:await personalAppearance(context().client,uid);if(!settings&&appearanceDefaults)settings=appearanceDefaults;
  return JSON.stringify({appearanceDefaults:!!appearanceDefaults,matnDocument:document,transmission:null,routeEmphasis:{},phrases,settings,palette:null});
 }
 const sourceOwner=sanad?.additionalShaykh?'guest:'+sanad.additionalShaykh:uid;
 const [{records:sections},{records:holdings},{records:styles}]=await Promise.all([
  zite.sanadSections.findAll({limit:2000}),
  zite.ijazahHoldings.findAll({filters:{ownerId:sourceOwner},limit:2000}),
  zite.sanadPrintStyles.findAll({filters:{sanadId},limit:50}),
 ]);
 const body=chain.replace(/^【بيان القراءة:[^】]+】\s*/, '');
 const phrases:{text:string;font:string;size:number;color:string}[]=[];
 for(const item of [...sections.filter(s=>!s.ownerId),...holdings]){
  const formatting=item.formatting;
  if(!formatting)continue;
  const parsed=parseFormatting(formatting);
  const source=('body' in item?item.body:('personalChain' in item?item.personalChain:''))||'';
  const core=source.trim().replace(/[.،؛\s]+$/u,'');
  if(core.length>=20&&body.includes(core))phrases.push({text:core,font:parsed.font,size:parsed.size,color:parsed.color});
  for(const p of sectionPrintPhrases(source,parsed))if(body.includes(p.text))phrases.push(p);
 }
 const latest=styles.find(x=>x.ownerId===uid&&!!x.settings);
 const heading=chain.match(/^【بيان القراءة:([^】]+)】/)?.[1]||'';
 const reading=readingIdentityFromHeading(heading);
 let palette: {primaryColor:string;secondaryColor:string}|null=null;
 if(reading){
   const {records:colors}=await zite.riwayahPrintColors.findAll({filters:{qariId:reading.qariId},limit:50});
   const found=colors.find(c=>c.rawi===reading.rawi);
   if(found)palette={primaryColor:found.primaryColor||'#926e35',secondaryColor:found.secondaryColor||'#075f69'};
 }
 let settings:unknown=null;
 try{settings=latest?.settings?JSON.parse(latest.settings):null;}catch{}
 const {records:preps}=await zite.preparedIjazahs.findAll({filters:{ownerId:sourceOwner},limit:2000});
 const sourceHolding=holdings.find(h=>h.id===preps.find(p=>p.sanadId===sanadId)?.holdingId);
 const standardShatibi=arabicSearchKey(heading).endsWith('من طريقي الشاطبية والتيسير');
 const customSource=sourceHolding?.routeSource||sanad.routeSource||'';
 const standardRoute=!sourceHolding?.tariqNumber&&!sanad.tariqNumber;
 const routeSources=customSource?customSource.split(/[،;؛\n]+/u).map(x=>x.trim()).filter(Boolean):standardRoute&&reading?standardRouteSources(reading.qariId,reading.rawi):[];
 const routeEmphasis={routeSourceFont:'Sakkal Kitab',bookAuthor:sourceHolding?.bookAuthor||sanad.bookAuthor||(standardShatibi?'إمام القراء أبي محمد القاسم بن فيره الشاطبي':''),routeSources,routeSource:customSource||(standardShatibi?'الحافظ أبي عمرو عثمان بن سعيد الداني':'')};
 if(reading){
  const client=context().client;
  async function all(table:string){const rows:any[]=[];for(let offset=0;;offset+=1000){const {data,error}=await client.from(table).select('*').range(offset,offset+999);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<1000)return rows;}}
  const [books,chains,people,nodes]=await Promise.all([all('builder_books'),all('builder_chains'),all('builder_people'),all('builder_nodes')]);
  const current=currentRouteEmphasis({books,chains,people,nodes},{routeId:(sourceHolding as typeof sourceHolding & {builderRouteId?:string})?.builderRouteId,routeCode:sourceHolding?.tariqNumber||sanad.tariqNumber,qariId:reading.qariId,rawi:reading.rawi});
  if(current)Object.assign(routeEmphasis,current);
 }
 let transmission:unknown=null;
 try{transmission={chain:extractTeacherTransmission(chain,sourceHolding?.personalChain||'',sections.filter(s=>s.sectionType==='conclusion').map(s=>s.body||'')),qariId:reading?.qariId||'',rawi:reading?.rawi||'',tariqNumber:sourceHolding?.tariqNumber||sanad.tariqNumber||'',tariqName:sourceHolding?.tariqName||sanad.tariqName||''};}catch{}
 const appearanceDefaults=sanad.additionalShaykh?null:await personalAppearance(context().client,uid);if(!settings&&appearanceDefaults)settings=appearanceDefaults;
 return JSON.stringify({appearanceDefaults:!!appearanceDefaults,orderedSanads:sanad.orderedSanads,transmission,routeEmphasis,phrases:phrases.slice(0,180),settings,palette});
}

/** Resolve a draft afresh; old certificates with an unavailable original holding
 * still preview safely from their issuer-owned preserved text, not another sanad. */
export async function getDraftSanadForCertificate(sanadId:string,issuer:string,certificateId:string,override?:unknown,certificate?:{subjectCode?:string;issuerId?:string}){
 try{const current=await resolveCurrentIssuance(sanadId,issuer,{persist:false,override,certificate});return {...current,chain:assertCurrentDraftSanad(current.chain),source:'current' as const};}
 catch(error){
  if(error instanceof PreparedRouteRefreshError||error instanceof ReviewedLegacySourceError||error instanceof ObsoleteDraftSanadError||error instanceof MatnSourceReviewError||error instanceof DraftSanadUnavailableError)throw error;
  const {records}=await zite.certificateSnapshots.findAll({filters:{certificateId},limit:100});
  const saved=records.find(s=>s.ownerId===issuer&&!!s.chain?.trim());
  if(saved?.chain)return {chain:assertCurrentDraftSanad(saved.chain),source:'saved' as const};
  throw error;
 }
}
