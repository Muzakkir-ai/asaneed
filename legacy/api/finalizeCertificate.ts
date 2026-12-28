import {guestMarks} from '../lib/guestMarks';
import {matnHeadingSchema} from '../lib/matnPresentation';
import {qiraatHeadingSchema} from '../lib/qiraatHeadingSettings';
import {footerArtwork} from '../lib/issuerFooterChoice';
import {artworkListSchema} from '../lib/artworkCatalog';
import {cdnBase} from '../lib/assets';
import {ensureCertificateRegistration} from '../lib/certificateRegistration';
import {finalizationRevision,commitPreparedSnapshots} from '../lib/trustedFinalization';
import {isAppAdmin} from '../lib/admin';
import {z} from 'zod';
import {createEndpoint} from 'zitejs/backend';
import {zite} from 'zitejs/db';
import {context as requestContext,type Context} from '../compat/context';
import {getDraftSanadForCertificate,collectSnapshotFormatting} from '../lib/certificateSnapshot';

const font=z.enum(['KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','Amiri']);
const color=z.enum(['primary','secondary','charcoal']);
const typography=z.object({font,size:z.number().min(6).max(30),color,headingGapMm:z.number().min(0).max(20).optional(),lastLineAlignment:z.enum(['right','center']).optional(),svgHeightPt:z.number().min(5).max(100).optional(),scalePercent:z.number().min(50).max(150).optional(),lineSpacing:z.number().min(1).max(3).optional(),paragraphSpacing:z.number().min(0).max(30).optional(),firstLineIndent:z.number().min(0).max(25).optional(),offsetMm:z.number().min(-15).max(15).optional(),alignment:z.enum(['right','center','justify']).optional()});
const style=z.object({issuerThirdLine:z.enum(['kahf','dua']).optional(),contentScalePercent:z.number().min(50).max(150).optional(),sectionFitStep:z.number().int().min(0).max(10).optional(),paragraphFitStep:z.number().int().min(0).max(10).optional(),sanadAutoFitStep:z.number().int().min(0).max(10).optional(),matnHeading:matnHeadingSchema.nullable().optional(),qiraatHeading:qiraatHeadingSchema.nullable().optional(),headingOffsetMm:z.number().min(-12).max(12).optional(),footerOffsetMm:z.number().min(-15).max(4).optional(),signatureOffsetMm:z.number().min(-2).max(0).optional(),borderColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),accentColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),typography:z.object({reading:typography,sanad:typography,conclusion:typography,shaykh:typography}),phrases:z.array(z.object({text:z.string().min(1).max(300),font,size:z.number().min(6).max(30),color})).max(80)});
const first=(v?:string|string[])=>Array.isArray(v)?v[0]:v;

export const finalizationInputSchema=z.object({certificateId:z.string(),settings:style,expectedChain:z.string().min(1).optional()});
export const finalizationOutputSchema=z.object({chain:z.string(),heading:z.string(),formatting:z.string()});
async function readSnapshot(certificateId:string){
 const {data,error}=await requestContext().client.from('certificate_snapshots').select('content').eq('certificate_id',certificateId).single();
 if(error)throw new Error(error.message);
 return finalizationOutputSchema.parse(data.content);
}
async function authorizedCertificate(id:string,context:Context){
  const cert=await zite.certificates.findOne({id}).catch(()=>null);
  if(!cert)throw new Error('الشهادة غير موجودة');
  const issuer=first(cert.shaykh);
  const admin=(await isAppAdmin(context.user.email));
  if(!issuer||(!admin&&issuer!==context.user.id))throw new Error('لا تملك صلاحية اعتماد هذه الشهادة');
  return {cert,issuer};
}
/** Preparation never writes or reserves numbers. */
export async function prepareFinalization(input:z.infer<typeof finalizationInputSchema>,context:Context,bulk=false){
  const {cert,issuer}=await authorizedCertificate(input.certificateId,context);
  if(cert.publicationStatus==='final'){if(bulk)throw Error('الشهادة معتمدة بالفعل');return {alreadyFinal:true as const,certificateId:cert.id};}
  if(cert.publicationStatus!=='draft')throw new Error('هذه الشهادة ليست مسودة');
  const {records:existing}=await zite.certificateSnapshots.findAll({filters:{certificateId:cert.id},limit:100});
  if(existing.some(s=>s.ownerId!==issuer))throw new Error('صاحب النسخة المحفوظة لا يطابق المُجيز');
  const sanadId=first(cert.sanad);
  if(!sanadId)throw new Error('لا يوجد سند لهذه الشهادة');
  const resolved=await getDraftSanadForCertificate(sanadId,issuer,cert.id);
  const chain=resolved.chain;
  if(bulk&&resolved.source!=='current')throw Error('تعذر التحقق من المصدر الحالي؛ راجع الشهادة منفردة');
  if(input.expectedChain!==undefined&&input.expectedChain!==chain)throw Error('تغير نص السند؛ افتح المعاينة الجديدة قبل الاعتماد النهائي');
  const current=JSON.parse(await collectSnapshotFormatting(sanadId,issuer,chain,'matnDocument' in resolved?resolved.matnDocument:undefined));
  const [{records:profiles},{records:extras}]=await Promise.all([zite.shaykhPrintProfiles.findAll({filters:{ownerId:cert.additionalShaykh?'guest:'+cert.additionalShaykh:issuer},limit:50}),zite.additionalShaykhs.findAll({limit:2000})]);
  const profile=profiles.find(p=>p.ownerId===(cert.additionalShaykh?'guest:'+cert.additionalShaykh:issuer));
  const guest=extras.find(x=>x.id===cert.additionalShaykh);
  if(cert.additionalShaykh&&!guest)throw new Error('بيانات المُجيز الإضافي غير موجودة');
  const footerProfile={guestMarks:guestMarks(guest?.id),
   footerLineStyles:profile?.footerLineStyles||'',scientificQualification:guest?(guest.qualification||''):(profile?.scientificQualification||''),
   showScientificQualification:guest?true:(profile?.showScientificQualification??true),printedName:guest?(guest.name||''):(profile?.printedName||''),
   teachingRole:guest?(guest.teachingRole||''):(profile?.teachingRole||''),madrasaName:guest?(guest.madrasaName||''):(profile?.madrasaName||''),madrasaPlace:guest?(guest.madrasaPlace||''):(profile?.madrasaPlace||''),
   centerStampText:guest?'':profile?.centerStampText||'',showTeachingRole:guest?true:(profile?.showTeachingRole??true),
   showMadrasaName:guest?true:(profile?.showMadrasaName??true),showMadrasaPlace:guest?true:(profile?.showMadrasaPlace??true),
  };
  const users=await zite.auth.findAllUsers({appIds:['qkvfmeznbu'],limit:2000});
  const u=users.records.find(u=>u.id===issuer);
  const issuerDisplayName=guest?.name||u?.name||[u?.firstName,u?.lastName].filter(Boolean).join(' ')||u?.email||'';
  const registrationNumber=cert.registrationNumber;
  if(!registrationNumber)throw Error('يجب تخصيص رقم للشهادة قبل الاعتماد');
  const verificationToken=cert.verificationToken||crypto.randomUUID();
  const {records:sources}=await zite.assetSources.findAll({filters:{key:'default'},limit:1});
  const source=sources[0];
  const artworkSnapshot={base:source?cdnBase(source.gitHubRepository||'',source.revision||source.branch||'main'):'',artwork:footerArtwork(artworkListSchema.catch([]).parse(source?.artwork||[]),registrationNumber.slice(2,4),input.settings.issuerThirdLine),issuerNumber:registrationNumber.slice(2,4)};
  const formatting=JSON.stringify({issuerNameVersion:2,sanadEmphasisVersion:1,...(!current.matnDocument?{qiraatFormattingVersion:2}:{}),hasConclusion:current.hasConclusion,headerPosition:'fixed',footerWidthLinked:true,matnDocument:current.matnDocument,matnHeadingArtwork:!!current.matnDocument,transmission:current.transmission,orderedSanads:current.orderedSanads,routeEmphasis:current.routeEmphasis,artworkSnapshot,phrases:current.phrases||[],settings:input.settings,footerProfile,issuerDisplayName,sanadIssuerName:guest?undefined:profile?.sanadIssuerName?.trim(),registrationNumber,verificationToken,printMode:'number'});
  const heading=chain.match(/^【بيان القراءة:([^】]+)】/)?.[1]||'';
  return {alreadyFinal:false as const,certificateId:cert.id,registrationNumber,snapshot:{chain,heading,formatting}};
}
export default createEndpoint({
 description:'Publish a drafted shahada and permanently snapshot its text and selected print settings',
 authenticated:true,inputSchema:finalizationInputSchema,outputSchema:finalizationOutputSchema,
 execute:async({input,context})=>{
  const {cert}=await authorizedCertificate(input.certificateId,context);
  if(cert.publicationStatus==='final')return readSnapshot(cert.id);
  if(cert.publicationStatus!=='draft')throw Error('هذه الشهادة ليست مسودة');
  // Number allocation precedes the revision, so it cannot invalidate its own guard.
  if(!cert.registrationNumber)await ensureCertificateRegistration(cert.id);
  const revision=await finalizationRevision([cert.id]);
  requestContext().cache?.clear();
  const prepared=await prepareFinalization(input,context);
  if(!prepared.alreadyFinal)await commitPreparedSnapshots([prepared],revision);
  return readSnapshot(prepared.certificateId);
 }
});
