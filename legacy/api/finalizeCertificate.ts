import {matnReviewRevision} from '../lib/matnReviewRevision';
import {matnHeadingSchema} from '../lib/matnPresentation';
import {qiraatHeadingSchema} from '../lib/qiraatHeadingSettings';
import {artworkListSchema} from '../lib/artworkCatalog';
import {cdnBase} from '../lib/assets';
import {ensureCertificateRegistration} from '../lib/certificateRegistration';
import {isAppAdmin} from '../lib/admin';
import {z} from 'zod';
import {createEndpoint} from 'zitejs/backend';
import {zite} from 'zitejs/db';
import {context as requestContext} from '../compat/context';
import {getDraftSanadForCertificate,collectSnapshotFormatting} from '../lib/certificateSnapshot';

const font=z.enum(['KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','Amiri']);
const color=z.enum(['primary','secondary','charcoal']);
const typography=z.object({font,size:z.number().min(6).max(30),color,headingGapMm:z.number().min(0).max(20).optional(),lastLineAlignment:z.enum(['right','center']).optional(),svgHeightPt:z.number().min(5).max(100).optional(),scalePercent:z.number().min(50).max(150).optional(),lineSpacing:z.number().min(1).max(3).optional(),paragraphSpacing:z.number().min(0).max(30).optional(),firstLineIndent:z.number().min(0).max(25).optional(),offsetMm:z.number().min(-15).max(15).optional(),alignment:z.enum(['right','center','justify']).optional()});
const style=z.object({contentScalePercent:z.number().min(50).max(150).optional(),matnHeading:matnHeadingSchema.nullable().optional(),qiraatHeading:qiraatHeadingSchema.nullable().optional(),headingOffsetMm:z.number().min(-12).max(12).optional(),footerOffsetMm:z.number().min(-15).max(4).optional(),borderColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),accentColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),typography:z.object({reading:typography,sanad:typography,conclusion:typography,shaykh:typography}),phrases:z.array(z.object({text:z.string().min(1).max(300),font,size:z.number().min(6).max(30),color})).max(80)});
const first=(v?:string|string[])=>Array.isArray(v)?v[0]:v;

export default createEndpoint({
 description:'Publish a drafted shahada and permanently snapshot its text and selected print settings',
 authenticated:true,
 inputSchema:z.object({certificateId:z.string(),settings:style,approvalReceipt:z.string().uuid().optional(),previewRevision:z.string().length(64).optional(),expectedChain:z.string().min(1).optional()}),
 outputSchema:z.object({chain:z.string(),heading:z.string(),formatting:z.string()}),
 execute:async({input,context})=>{
  const cert=await zite.certificates.findOne({id:input.certificateId}).catch(()=>null);
  if(!cert)throw new Error('الشهادة غير موجودة');
  const issuer=first(cert.shaykh);
  const admin=(await isAppAdmin(context.user.email));
  if(!issuer||(!admin&&issuer!==context.user.id))throw new Error('لا تملك صلاحية اعتماد هذه الشهادة');
  const {client}=requestContext();
  const readSnapshot=async()=>{
   const {data,error}=await client.from('certificate_snapshots').select('content').eq('certificate_id',cert.id).single();
   if(error)throw new Error(error.message);
   return {chain:data.content.chain,heading:data.content.heading,formatting:data.content.formatting};
  };
  if(cert.publicationStatus==='final')return readSnapshot();
  if(cert.publicationStatus!=='draft')throw new Error('هذه الشهادة ليست مسودة');
  const {records:existing}=await zite.certificateSnapshots.findAll({filters:{certificateId:cert.id},limit:100});
  if(existing.some(s=>s.ownerId!==issuer))throw new Error('صاحب النسخة المحفوظة لا يطابق المُجيز');
  const sanadId=first(cert.sanad);
  if(!sanadId)throw new Error('لا يوجد سند لهذه الشهادة');
  const resolved=await getDraftSanadForCertificate(sanadId,issuer,cert.id,cert.matnSource,cert);
  const chain=resolved.chain;
  if(input.expectedChain!==undefined&&input.expectedChain!==chain)throw Error('تغير نص السند؛ افتح المعاينة الجديدة قبل الاعتماد النهائي');
  const sourceFormatting=await collectSnapshotFormatting(sanadId,issuer,chain,'matnDocument' in resolved?resolved.matnDocument:undefined);
  const current=JSON.parse(sourceFormatting);
  const [{records:profiles},{records:extras}]=await Promise.all([zite.shaykhPrintProfiles.findAll({filters:{ownerId:cert.additionalShaykh?'guest:'+cert.additionalShaykh:issuer},limit:50}),zite.additionalShaykhs.findAll({limit:2000})]);
  const profile=profiles.find(p=>p.ownerId===(cert.additionalShaykh?'guest:'+cert.additionalShaykh:issuer));
  const guest=extras.find(x=>x.id===cert.additionalShaykh);
  if(cert.additionalShaykh&&!guest)throw new Error('بيانات المُجيز الإضافي غير موجودة');
  const footerProfile={
   footerLineStyles:guest?'':profile?.footerLineStyles||'',scientificQualification:guest?(guest.qualification||''):(profile?.scientificQualification||''),
   showScientificQualification:guest?true:(profile?.showScientificQualification??true),printedName:guest?(guest.name||''):(profile?.printedName||''),
   teachingRole:guest?(guest.teachingRole||''):(profile?.teachingRole||''),madrasaName:guest?(guest.madrasaName||''):(profile?.madrasaName||''),madrasaPlace:guest?(guest.madrasaPlace||''):(profile?.madrasaPlace||''),
   centerStampText:guest?'':profile?.centerStampText||'',showTeachingRole:guest?true:(profile?.showTeachingRole??true),
   showMadrasaName:guest?true:(profile?.showMadrasaName??true),showMadrasaPlace:guest?true:(profile?.showMadrasaPlace??true),
  };
  const users=await zite.auth.findAllUsers({appIds:['qkvfmeznbu'],limit:2000});
  const u=users.records.find(u=>u.id===issuer);
  const issuerDisplayName=guest?.name?.trim()||profile?.printedName?.trim()||u?.name?.trim()||[u?.firstName,u?.lastName].filter(Boolean).join(' ')||u?.email||'';

  if(current.matnDocument){
   if(current.matnDocument.sourceReviewRequired)throw Error('يجب تأكيد ارتباط السند التاريخي قبل الاعتماد');
   const {data:latest,error}=await client.from('certificates').select('draft').eq('id',cert.id).maybeSingle();
   if(error)throw Error(error.message);

   if(input.previewRevision!==matnReviewRevision(cert.id,sourceFormatting,latest?.draft?.certificatePrintStyle,cert.studentId,cert.studentName,cert.completionDate,issuerDisplayName,footerProfile))throw Error('تغير مصدر الشهادة؛ راجع المعاينة الجديدة قبل الاعتماد');
   if(!input.approvalReceipt)throw Error('راجع معاينة الشهادة قبل الاعتماد');
   const formatting=JSON.stringify({settings:input.settings,approvalReceipt:input.approvalReceipt});
   const {error:approvalError}=await client.rpc('finalize_certificate',{certificate_id:cert.id,snapshot:{formatting}});
   if(approvalError)throw Error(approvalError.message);
   return readSnapshot();
  }
  const registrationNumber=await ensureCertificateRegistration(cert.id);
  const verificationToken=cert.verificationToken||crypto.randomUUID();
  const {records:sources}=await zite.assetSources.findAll({filters:{key:'default'},limit:1});
  const source=sources[0];
  const artworkSnapshot={base:source?cdnBase(source.gitHubRepository||'',source.revision||source.branch||'main'):'',artwork:artworkListSchema.catch([]).parse(source?.artwork||[]),issuerNumber:registrationNumber.slice(2,4)};
  const formatting=JSON.stringify({headerPosition:'fixed',footerWidthLinked:true,matnDocument:current.matnDocument,matnHeadingArtwork:!!current.matnDocument,transmission:current.transmission,orderedSanads:current.orderedSanads,routeEmphasis:current.routeEmphasis,artworkSnapshot,phrases:current.phrases||[],settings:input.settings,footerProfile,issuerDisplayName,registrationNumber,verificationToken,printMode:'number'});
  const heading=chain.match(/^【بيان القراءة:([^】]+)】/)?.[1]||'';
  const {error}=await client.rpc('finalize_certificate',{certificate_id:cert.id,snapshot:{chain,heading,formatting}});
  if(error)throw new Error(error.message);
  return readSnapshot();
 }
});
