import {matnReviewRevision} from '../lib/matnReviewRevision';
import {readMatnSourceDocument} from '../lib/readMatnSource';
import {z} from 'zod';
import {createEndpoint} from 'zitejs/backend';
import {zite} from 'zitejs/db';
import {isAppAdmin} from '../lib/admin';
import {assembleMatnCertificate,storedMatnDocument,type MatnSource} from '../lib/matnCertificate';
import {ensureCertificateRegistration} from '../lib/certificateRegistration';
import {context as requestContext} from '../compat/context';
const option=z.object({label:z.string().optional(),id:z.string(),name:z.string(),category:z.string(),sanadText:z.string(),wordingText:z.string()});
export default createEndpoint({
 description:'Create matn ijazah certificates from an explicitly selected issuer-owned matn',authenticated:true,
 inputSchema:z.object({action:z.enum(['options','save','review','confirm']),issuerKey:z.string().regex(/^(?:user|guest):[^:]+$/),matnId:z.string().optional(),reviewRevision:z.string().optional(),recoverUnavailable:z.boolean().optional(),recoveryReason:z.string().trim().max(2000).optional(),id:z.string().optional(),studentName:z.string().trim().min(2).max(300).optional(),studentId:z.string().uuid().optional(),createStudent:z.boolean().optional(),completionDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),hijriDayOffset:z.number().int().min(-2).max(2).default(0),notes:z.string().max(10000).default('')}),
 outputSchema:z.object({options:z.array(option),review:z.object({status:z.enum(['verified','review','ambiguous','missing','exception']),before:z.string(),after:z.string().optional(),revision:z.string().optional(),holdingId:z.string().optional()}).optional(),certificateId:z.string().optional()}),
 execute:async({input,context})=>{
  const admin=await isAppAdmin(context.user.email);
  const guestId=input.issuerKey.startsWith('guest:')?input.issuerKey.slice(6):'';
  const uid=input.issuerKey.startsWith('user:')?input.issuerKey.slice(5):context.user.id;
  if(!guestId&&uid!==context.user.id)throw Error('المُجيز خارج المساحة المحددة');
  if(guestId&&!admin)throw Error('إصدار شهادة لشيخ إضافي متاح للإدارة');
  let sources:(MatnSource & {id:string;category:string;label?:string;teacher?:string;archived?:boolean})[]=[];
  if(guestId){
   const guest=await zite.additionalShaykhs.findOne({id:guestId}).catch(()=>null);
   if(!guest)throw Error('الشيخ غير متاح');
   const {records}=await zite.additionalShaykhExtensions.findAll({filters:{shaykhId:guestId},limit:100});
   const extensions=records.filter(r=>r.shaykhId===guestId);
   if(extensions.length>1)throw Error('تعذر تحديد سجل الشيخ');
   const parsed=z.array(z.object({label:z.string().trim().max(120).optional(),teacher:z.string().trim().max(240).optional(),archived:z.boolean().optional(),sortOrder:z.number().int().optional(),id:z.string().uuid().optional(),catalogId:z.string().uuid().optional(),name:z.string(),category:z.string().default(''),sanadText:z.string(),wordingText:z.string().default(''),introductionId:z.string().default(''),conclusionId:z.string().default(''),sanadFormatting:z.string().default('')})).parse(JSON.parse(extensions[0]?.mutoonJson||'[]'));
   sources=parsed.flatMap(m=>m.id?[{...m,id:m.id}]:[]);
  }else{
   const {records}=await zite.mutoonHoldings.findAll({filters:{ownerId:uid},limit:2000});
   sources=records.filter(m=>m.ownerId===uid).map(m=>({...m,name:m.name||'',category:m.category||'',sanadText:m.sanadText||''}));
  }
  if(new Set(sources.map(m=>m.id)).size!==sources.length)throw Error('معرف السند مكرر');
  sources=sources.filter(m=>!m.archived);
  const options=sources.filter(m=>m.name.trim()&&m.sanadText.trim()).map(m=>({id:m.id,label:m.label,name:m.name,category:m.category,sanadText:m.sanadText,wordingText:m.wordingText||''}));
  if(input.action==='options')return {options};
  if(input.action==='review'||input.action==='confirm'){
   if(!input.id)throw Error('اختر المسودة');
   const cert=await zite.certificates.findOne({id:input.id});
   if(!cert||cert.publicationStatus!=='draft'||(guestId?cert.additionalShaykh!==guestId:!!cert.additionalShaykh||[cert.shaykh].flat()[0]!==uid))throw Error('المسودة غير متاحة');
   const sid=[cert.sanad].flat()[0];
   const sanad=sid?await zite.asaneed.findOne({id:sid}):null;
   if(!sanad?.matnCode||sanad.additionalShaykh!==cert.additionalShaykh)throw Error('سند المسودة غير متاح');
   const beforeRaw=sanad.matnFormatting||'';
   let original;try{original=JSON.parse(beforeRaw).document;}catch{}
   const before=JSON.stringify(original??null,null,2);
   if(!storedMatnDocument.safeParse(original).success)return {options,review:{status:'exception' as const,before:'null'}};
   const ref=cert.matnSource??original.sourceMatn;
   if(ref?.ownerId&&ref.ownerId!==uid||ref?.guestId&&ref.guestId!==guestId)throw Error('المصدر خارج نطاق المُجيز');
   if(input.recoverUnavailable){
    if(!input.matnId||context.scope?.readOnly)throw Error('اختر السند البديل في مساحة التعديل');
    if(input.action==='confirm'&&(!input.reviewRevision||!input.recoveryReason||input.recoveryReason.length<12))throw Error('راجع السند التاريخي واكتب سبب الاستبدال');
    const {data,error}=await requestContext().client.rpc('recover_unavailable_matn_source',{
     target:cert.id,replacement_id:input.matnId,expected_revision:input.action==='confirm'?input.reviewRevision:null,
     reason:input.action==='confirm'?input.recoveryReason:null});
    if(error||!data)throw Error(error?.message||'تعذرت مراجعة المصدر التاريخي');
    return {options,review:{status:'review' as const,before:JSON.stringify(data.before,null,2),after:JSON.stringify(data.after,null,2),revision:data.revision,holdingId:data.holdingId}};
   }
   const stable=typeof ref?.id==='string'&&!!ref.id&&!/^\d+$/.test(ref.id);
   const {client}=requestContext();
   const {data:record,error}=await client.from('certificates').select('issuer_id').eq('id',cert.id).single();
   if(error)throw Error(error.message);
   let candidateId=input.matnId||ref?.id;
   if(!stable){
    const {data:match,error}=await client.rpc('propose_matn_source',{target_issuer:record.issuer_id,scope_ref:{guestId,ownerId:uid,sourceType:guestId?'additional':'personal'},doc:original});
    if(error)throw Error(error.message);
    if(!match?.id)return {options,review:{status:match?.status==='ambiguous'?'ambiguous' as const:'missing' as const,before}};
    candidateId=match.id;
    if(input.matnId&&input.matnId!==candidateId)throw Error('المصدر المحدد لا يطابق السند التاريخي');
   }
   const holding=sources.find(m=>m.id===candidateId);
   if(!holding)return {options,review:{status:'missing' as const,before}};
   if(stable&&holding.id!==ref.id&&!ref.catalogId&&holding.name!==(ref.name||original.bookName)||ref?.catalogId&&ref.catalogId!==holding.catalogId)throw Error('اختر سندًا من المتن نفسه');
   const proposed=await readMatnSourceDocument(client,record.issuer_id,{issuerId:record.issuer_id,sourceType:guestId?'additional':'personal',guestId,ownerId:uid,id:holding.id,catalogId:holding.catalogId});
   if(!stable&&proposed.sanad!==original.sanad)throw Error('تغير نص السند؛ أعد المراجعة');
   const after=JSON.stringify(proposed,null,2);
   let reviewedBefore=before;
   let previousRevision=stable?proposed.sourceRevision:null;
   if(stable&&ref.id!==holding.id){
    const previous=sources.find(m=>m.id===ref.id);
    if(previous){
     const current=await readMatnSourceDocument(client,record.issuer_id,{...proposed.sourceMatn,id:previous.id,catalogId:previous.catalogId});
     previousRevision=current.sourceRevision;
     reviewedBefore=JSON.stringify(current,null,2);
    }
   }
   const revision=matnReviewRevision(cert.id,beforeRaw,reviewedBefore,cert.matnSource,proposed);
   if(input.action==='confirm'){
    if(input.reviewRevision!==revision)throw Error('تغير السند؛ أعد المراجعة');
    const result=await client.rpc('confirm_matn_source',{target:cert.id,expected_binding:cert.matnSource??null,expected_metadata:beforeRaw,proposed:proposed.sourceMatn,revision:proposed.sourceRevision,previous_revision:previousRevision});
    if(result.error)throw Error(result.error.message);
   }
   return {options,review:{status:stable&&ref.id===holding.id?'verified' as const:'review' as const,before:reviewedBefore,after,revision,holdingId:holding.id}};
  }
  if(!input.studentName||!input.completionDate)throw Error('اختر الطالب وتاريخ الإتمام');
  if(!Number.isFinite(Date.parse(input.completionDate))||new Date(input.completionDate).toISOString().slice(0,10)!==input.completionDate)throw Error('تاريخ الإتمام غير صحيح');
  if(input.id){
   const existing=await zite.certificates.findOne({id:input.id}).catch(()=>null);
   if(!existing||existing.publicationStatus!=='draft')throw Error('المسودة غير متاحة');
   const owner=Array.isArray(existing.shaykh)?existing.shaykh[0]:existing.shaykh;
   if(guestId?existing.additionalShaykh!==guestId:!!existing.additionalShaykh||owner!==uid)throw Error('لا يمكن تغيير المُجيز');
   const sid=Array.isArray(existing.sanad)?existing.sanad[0]:existing.sanad;
   const sanad=await zite.asaneed.findOne({id:sid||''});
   if(!sanad?.matnCode)throw Error('هذه ليست شهادة متن');
   await zite.certificates.update({id:existing.id,record:{studentName:input.studentName,studentId:input.studentId,createStudent:input.createStudent,completionDate:input.completionDate,hijriDayOffset:input.hijriDayOffset,notes:input.notes}});
   await ensureCertificateRegistration(existing.id);
   return {options,certificateId:existing.id};
  }
  const source=sources.find(m=>m.id===input.matnId);
  if(!source||!source.sanadText.trim())throw Error('اختر متنًا محفوظًا بسند كامل لهذا المُجيز');
  const client=requestContext().client;
  let issuerId=guestId;
  if(!issuerId){
   const {data,error}=await client.from('issuers').select('id,print_profile');if(error)throw error;
   issuerId=(data||[]).find((i:any)=>i.print_profile?.personalAccount===requestContext().scope?.accountId)?.id||'';
   if(!issuerId)throw Error('أكمل ملف المُجيز الشخصي أولًا');
  }
  const document=await readMatnSourceDocument(client,issuerId,{id:source.id,ownerId:uid,guestId,sourceType:guestId?'additional':'personal',issuerId,catalogId:source.catalogId});
  const chain=assembleMatnCertificate({name:document.bookName,sanadText:document.sanad,wordingText:document.wording},document.intro,document.end);
  const {data:certificateId,error}=await client.rpc('create_matn_draft',{target_issuer:issuerId,metadata:{document},assembled_chain:chain,
   student_key:input.studentId??null,student_name:input.studentName,new_student:input.createStudent??false,completed:input.completionDate,
   editor:{notes:input.notes,hijriDayOffset:input.hijriDayOffset}});
  if(error)throw Error(error.message);
  return {options,certificateId:String(certificateId)};
 }
});
