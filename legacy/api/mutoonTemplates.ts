import {z} from 'zod';
import {createEndpoint} from 'zitejs/backend';
import {zite} from 'zitejs/db';

const kind=z.enum(['introduction','conclusion','wording']);
const status=z.enum(['draft','published','archived']);
const counts=z.object({personal:z.number(),additional:z.number(),catalog:z.number(),drafts:z.number(),historical:z.number()});
export default createEndpoint({
 description:'Manage named Matn templates and inspect references visible in the current workspace',authenticated:true,
 inputSchema:z.object({action:z.enum(['list','save','usage']).default('list'),id:z.string().optional(),name:z.string().optional(),shared:z.boolean().default(false),
  library:z.boolean().optional(),expectedUsage:counts.optional(),revision:z.string().optional(),reusable:z.boolean().optional(),status:status.optional(),kind:kind.optional(),body:z.string().optional(),formatting:z.string().optional()}),
 outputSchema:z.object({savedId:z.string().optional(),usage:counts.optional(),templates:z.array(z.object({id:z.string(),shared:z.boolean(),editable:z.boolean(),reusable:z.boolean(),
  status:z.string(),revision:z.string(),name:z.string(),kind:z.string(),body:z.string(),formatting:z.string(),createdAt:z.string().optional(),modifiedAt:z.string().optional()}))}),
 execute:async({input,context})=>{
  const admin=context.account?.role==='admin'&&context.account.active;
  const ownerId=input.shared?'':context.user.id;
  const usage=async(id:string)=>{const {data,error}=await context.client.rpc('matn_template_usage',{template_id:id});if(error)throw Error(error.message);return counts.parse(data);};
  if(input.action==='usage'){if(!input.id)throw Error('اختر النموذج');return {templates:[],usage:await usage(input.id)};}
  let savedId:string|undefined;
  if(input.action==='save'){
   if(context.scope?.inspection||context.scope?.readOnly||context.account?.role==='student'||context.account?.can_issue===false&&!input.shared||input.shared&&!admin)throw Error('لا تملك صلاحية تعديل النموذج');
   const previous=input.id?await zite.mutoonTextTemplates.findOne({id:input.id}).catch(()=>null):null;
   if(input.id&&(!previous||(previous.ownerId||'')!==ownerId))throw Error('النموذج غير متاح للتعديل');
   if(previous&&input.revision!==(previous.revision??'legacy'))throw Error('تغيّر النموذج؛ أعد فتحه للمراجعة');

   const name=(input.name??previous?.name??'').trim(),body=input.body??previous?.body??'',type=input.kind??previous?.kind;
   if(!name||!body.trim()||!type||name.length>150||body.length>30000)throw Error('أكمل اسم النموذج ونوعه ونصه');
   const record={name,body,kind:type,ownerId,formatting:input.formatting??previous?.formatting??'[]',reusable:input.reusable??previous?.reusable??false,
    status:input.status??previous?.status??'published',...(previous?{expectedRevision:input.revision,expectedUsage:input.expectedUsage}:{})};
   savedId=(previous?await zite.mutoonTextTemplates.update({id:previous.id,record}):await zite.mutoonTextTemplates.create({record})).id;
  }
  const {records}=await zite.mutoonTextTemplates.findAll({limit:2000});
  const templates=records.flatMap(row=>{
   const shared=!row.ownerId,editable=shared?!!admin:row.ownerId===context.user.id;
   const publication=row.status===undefined?'published':row.status??'invalid';
   if(input.shared&&!shared||(!shared&&row.ownerId!==context.user.id&&!row.reusable))return [];
   if(publication!=='published'&&!(input.library&&editable))return [];
   return [{id:row.id,shared,editable,reusable:row.reusable===true,status:publication,revision:row.revision??'legacy',name:row.name||'',kind:row.kind||'',body:row.body||'',formatting:row.formatting||'[]',createdAt:row.createdAt,modifiedAt:row.modifiedAt}];
  });
  return {savedId,templates};
 }
});
