import {z} from 'zod';
import {createClient} from '@supabase/supabase-js';
import {createEndpoint} from 'zitejs/backend';
import {context as requestContext} from '../compat/context';
import {finalizationInputSchema,prepareFinalization} from './finalizeCertificate';
import certificateDraftPreview from './certificateDraftPreview';

const idsSchema=z.array(z.string().uuid()).min(1).max(60).refine(ids=>new Set(ids).size===ids.length,'Duplicate certificate');
const itemSchema=finalizationInputSchema.extend({expectedChain:z.string().min(1),expectedPreview:z.string().regex(/^[a-f0-9]{64}$/),registrationNumber:z.string().min(1)});
const revisionSchema=z.string().regex(/^[a-f0-9]{64}$/);
function canonical(value:unknown):string{
 return JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0)):v);
}
async function digest(value:unknown){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(value))))).map(v=>v.toString(16).padStart(2,'0')).join('');}
export default createEndpoint({
 description:'Read a batch revision or atomically finalize a preflighted certificate batch',
 authenticated:true,
 inputSchema:z.discriminatedUnion('action',[
  z.object({action:z.literal('revision'),certificateId:z.string().uuid(),ids:idsSchema}),
  z.object({action:z.literal('approve'),certificateId:z.string().uuid(),revision:revisionSchema,items:z.array(itemSchema).min(1).max(60)}),
 ]),
 outputSchema:z.object({revision:revisionSchema.optional(),finalized:z.array(z.string()).optional()}),
 execute:async({input,context})=>{
  const req=requestContext();
  if(!req.account.active||!req.account.can_issue||req.scope?.readOnly)throw Error('صلاحية الإصدار غير مفعّلة');
  const ids=idsSchema.parse(input.action==='revision'?input.ids:input.items.map(i=>i.certificateId));
  if(ids[0]!==input.certificateId)throw Error('Invalid batch scope');
  const revision=async()=>{const {data,error}=await req.client.rpc('certificate_batch_revision',{ids});if(error)throw Error(error.message);return revisionSchema.parse(data);};
  const before=await revision();
  if(input.action==='revision')return {revision:before};
  if(before!==input.revision)throw Error('تغيرت المصادر؛ أعد فحص الشهادات');
  const snapshots=[];
  for(const item of input.items){
   const preview=await certificateDraftPreview.invoke({certificateId:item.certificateId});
   if(preview.source!=='current'||preview.chain!==item.expectedChain||await digest(preview)!==item.expectedPreview)throw Error('تغيرت المعاينة أو تعذر التحقق من المصدر الحالي');
   const prepared=await prepareFinalization(item,context,true);
   if(prepared.alreadyFinal||prepared.registrationNumber!==item.registrationNumber)throw Error('تغير رقم الشهادة أو حالتها');
   snapshots.push({certificateId:prepared.certificateId,registrationNumber:prepared.registrationNumber,snapshot:prepared.snapshot});
  }
  // Never accept an actor ID from the request body, or expose the server key.
  const actor=req.actorAuthUserId;
  const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  if(!actor||!secret||!url)throw Error('Bulk approval server is not configured');
  const server=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await server.rpc('finalize_certificate_batch',{items:snapshots,expected_revision:before,actor});
  if(error)throw Error(error.message);
  return {finalized:z.array(z.string()).parse(data)};
 }
});
