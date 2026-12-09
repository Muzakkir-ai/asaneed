import {context as requestContext} from '../compat/context';
import {z} from 'zod';
import {createEndpoint,ZiteError} from 'zitejs/backend';
import {zite} from 'zitejs/db';
const item=z.object({id:z.string(),label:z.string().trim().max(120).optional(),teacher:z.string().trim().max(240).optional(),archived:z.boolean().optional(),sortOrder:z.number().int().optional(),catalogId:z.string().optional(),name:z.string(),category:z.string(),sanadText:z.string(),wordingText:z.string(),introductionId:z.string(),conclusionId:z.string(),sanadFormatting:z.string()});
export default createEndpoint({
 description:'Manage personal scholarly-matn isnads with reusable certificate wording tokens',
 authenticated:true,
 inputSchema:z.object({copyFromHoldingId:z.string().uuid().optional(),action:z.enum(['list','save','delete']).default('list'),id:z.string().optional(),label:z.string().trim().max(120).optional(),teacher:z.string().trim().max(240).optional(),archived:z.boolean().optional(),sortOrder:z.number().int().optional(),catalogId:z.string().uuid().optional(),name:z.string().optional(),category:z.string().optional(),sanadText:z.string().optional(),wordingText:z.string().optional(),introductionId:z.string().optional(),conclusionId:z.string().optional(),sanadFormatting:z.string().optional()}),
 outputSchema:z.object({savedId:z.string().optional(),holdings:z.array(item)}),
 execute:async({input,context})=>{
  let savedId:string|undefined;
  const ownerId=context.user.id;
  if(input.action!=='list'){
   const existing=input.id?await zite.mutoonHoldings.findOne({id:input.id}).catch(()=>null):null;
   if(input.id&&(!existing||existing.ownerId!==ownerId))throw new ZiteError({code:'NOT_FOUND',message:'Matn not found'});
   if(input.action==='delete'){if(!existing)throw new Error('Not found');await zite.mutoonHoldings.delete({id:existing.id});}
   if(input.action==='save'){
    const name=(input.name??existing?.name??'').trim(), category=(input.category??existing?.category??'').trim();
    const sanadText=(input.sanadText??existing?.sanadText??''),wordingText=(input.wordingText??existing?.wordingText??'');
    if(!name||!category||!sanadText.trim())throw new Error('Matn name, category and complete sanad are required');
    if(name.length>200||category.length>120||sanadText.length>60000||wordingText.length>30000)throw new Error('Text too long');
    const catalogId=input.catalogId??(existing as typeof existing & {catalogId?:string})?.catalogId;
    if(existing?.catalogId&&input.catalogId&&existing.catalogId!==input.catalogId)throw Error('لا يمكن تغيير متن السند المحفوظ');
    if(!existing&&!catalogId)throw Error('اختر متنًا منشورًا');
    const original=input.copyFromHoldingId?await zite.mutoonHoldings.findOne({id:input.copyFromHoldingId}):existing;
    const imported=original?.ownerId===ownerId&&!!original?.receivedMatnOrigin&&original.catalogId===catalogId;
    if(catalogId&&!imported){const {data:matn,error}=await requestContext().client.from('matn_catalog').select('id,title,category,status').eq('id',catalogId).single();if(error||!matn||matn.status!=='published')throw Error('اختر متنًا منشورًا');if(name!==matn.title||category!==matn.category)throw Error('اسم المتن وتصنيفه يأتيان من الفهرس المشترك');}
    const record={...(!existing&&input.copyFromHoldingId?{copyFromHoldingId:input.copyFromHoldingId}:{}),label:input.label??existing?.label,teacher:input.teacher??existing?.teacher,archived:input.archived??existing?.archived,sortOrder:input.sortOrder??existing?.sortOrder,modifiedAt:new Date().toISOString(),...(catalogId?{catalogId}:{}),name,category,sanadText,wordingText,introductionId:input.introductionId??existing?.introductionId??'',conclusionId:input.conclusionId??existing?.conclusionId??'',sanadFormatting:input.sanadFormatting??existing?.sanadFormatting??'',ownerId,createdAtText:existing?.createdAtText||new Date().toISOString()};
    const saved=existing?await zite.mutoonHoldings.update({id:existing.id,record}):await zite.mutoonHoldings.create({record});
    savedId=saved.id;
   }
  }
  const {records}=await zite.mutoonHoldings.findAll({filters:{ownerId},limit:2000});
  return {savedId,holdings:records.filter(r=>r.ownerId===ownerId).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0)||a.id.localeCompare(b.id)).map(r=>({id:r.id,label:r.label,teacher:r.teacher,archived:r.archived,sortOrder:r.sortOrder,catalogId:(r as typeof r & {catalogId?:string}).catalogId,name:r.name||'',category:r.category||'',sanadText:r.sanadText||'',wordingText:r.wordingText||'',introductionId:r.introductionId||'',conclusionId:r.conclusionId||'',sanadFormatting:r.sanadFormatting||''}))};
 }
});
