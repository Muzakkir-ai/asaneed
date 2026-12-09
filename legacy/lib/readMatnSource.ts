import type {SupabaseClient} from '@supabase/supabase-js';
import {storedMatnDocument} from './matnCertificate';

export async function readMatnSourceDocument(client:SupabaseClient,issuerId:string,ref:{id:string;ownerId:string;issuerId:string;guestId:string;sourceType:string;reviewSanadId?:string;catalogId?:string}){
 const {data,error}=await client.rpc('read_matn_source',{target_issuer:issuerId,ref});
 if(error?.message?.includes('النموذج غير متاح')||error?.code==='P0002')throw Error('المصدر أو النموذج المرتبط غير متاح؛ راجع السند والمقدمة والخاتمة قبل الإصدار');
 if(error||!data?.revision||data.document?.sourceRevision!==data.revision||!storedMatnDocument.safeParse(data.document).success){
  throw Error('تعذر التحقق من مصدر السند أو تنسيقه؛ راجع السند المرتبط');
 }
 return data.document;
}
