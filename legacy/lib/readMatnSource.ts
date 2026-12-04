import type {SupabaseClient} from '@supabase/supabase-js';
import {defaultMatnWording,matnFormats} from './matnCertificate';
import {readMatnPresentation,resolveMatnHeading,DEFAULT_MATN_HEADING} from './matnPresentation';

export async function readMatnSourceDocument(client:SupabaseClient,issuerId:string,ref:{id:string;ownerId:string;issuerId:string;guestId:string;sourceType:string;reviewSanadId?:string;catalogId?:string}){
 const {data,error}=await client.rpc('read_matn_source',{target_issuer:issuerId,ref});
 if(error||!data?.revision||typeof data.holding?.name!=='string'||!data.holding.name.trim()||typeof data.holding?.sanadText!=='string'||!data.holding.sanadText.trim())throw Error('تعذر التحقق من مصدر السند أو نماذجه؛ راجع السند المرتبط');
 const {holding,catalog,templates,revision}=data;
 for(const raw of [holding.sanadFormatting,...templates.map((t:{formatting?:string})=>t.formatting)]){
  if(!raw)continue;
  let parsed;try{parsed=JSON.parse(raw);}catch{throw Error('تنسيق السند غير صالح؛ راجع المصدر');}
  const formats=Array.isArray(parsed)?parsed:parsed?.formats;
  if(!Array.isArray(formats)||matnFormats(raw).length!==formats.length)throw Error('تنسيق السند غير صالح؛ راجع المصدر');
 }
 const intro=templates.find((t:{id:string})=>t.id===holding.introductionId);
 const end=templates.find((t:{id:string})=>t.id===holding.conclusionId);
 const name=catalog?.title||holding.name;
 return {editorVersion:2,sourceRevision:String(revision),sourceReviewRequired:false,
  sourceMatn:{...ref,name,catalogId:holding.catalogId,label:holding.label,teacher:holding.teacher,introductionId:holding.introductionId,conclusionId:holding.conclusionId},
  bookName:name,sanad:holding.sanadText,wording:holding.wordingText?.trim()||defaultMatnWording,intro:intro?.body||'',end:end?.body||'',
  formats:matnFormats(holding.sanadFormatting),introFormats:matnFormats(intro?.formatting),endFormats:matnFormats(end?.formatting),
  headingArtworkNumber:catalog?.artwork_number||undefined,heading:resolveMatnHeading(catalog?.heading??DEFAULT_MATN_HEADING,readMatnPresentation(holding.sanadFormatting).heading??null,undefined,{})};
}
