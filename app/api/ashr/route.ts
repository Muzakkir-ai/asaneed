import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {z} from 'zod';
import {ashrDocument,awardSource,type AwardSource} from '../../../lib/ashrDocument';
import {createClient} from '../../../lib/supabase/server';
import {fontFile} from '../../../lib/fonts-repository';
import {resolveWorkspaceScope} from '../../../lib/workspace-scope';
import {readBoundedJson} from '../../../lib/bounded-json';

const digest=(data:string|Buffer)=>createHash('sha256').update(data).digest('hex');
let template:string|undefined;
async function layout(){
 if(template)return template;
 const file=await fontFile('f6b7f3af49a53464d8ec9164931f4b28886f48de','templates/ashr-v1.html.gz');
 if(!file.ok)throw Error('template unavailable');
 const bytes=Buffer.from(await file.arrayBuffer());
 if(digest(bytes)!=='5648a55a25d92ec5089cd496e7941c1aad95aedce687ca694b58ccae20be6378')throw Error('template mismatch');
 template=gunzipSync(bytes).toString('utf8');
 return template;
}
const headers={'Cache-Control':'private, no-store'};
const fail=(status:number,message:string)=>Response.json({message},{status,headers});
const selection=z.object({student:z.string().uuid(),issuer:z.string().uuid()});
const command=z.discriminatedUnion('action',[
 z.object({action:z.literal('list')}),selection.extend({action:z.literal('preview')}),
 selection.extend({action:z.literal('issue'),review:z.string().length(64),confirmed:z.literal(true)})
]);

export async function POST(req:Request){
 if(req.headers.get('x-ashr')!=='1'||req.headers.get('sec-fetch-site')==='cross-site')return fail(403,'طلب غير مسموح');
 const input=command.safeParse(await readBoundedJson(req,2048).catch(()=>null));
 if(!input.success)return fail(400,'راجع بيانات الطلب');
 const x=input.data,client=await createClient();
 const {data}=await client.auth.getClaims();
 if(!data?.claims.sub)return fail(401,'سجّل الدخول');
 const {data:actor}=await client.from('accounts').select('id,auth_user_id,role,display_name,active,can_issue').eq('auth_user_id',data.claims.sub).single();
 if(!actor?.active||!['admin','shaykh'].includes(actor.role)||(!actor.can_issue&&actor.role!=='admin'))return fail(403,'لا تملك صلاحية الإصدار');
 try{
  const scope=await resolveWorkspaceScope(client,{...actor,auth_user_id:data.claims.sub},req);
  if(scope.inspection||scope.readOnly)return fail(403,'المعاينة الإدارية للقراءة فقط');
  if(x.action!=='list'&&!scope.issuerIds.includes(x.issuer))return fail(403,'المجيز غير متاح');
  let candidates=client.from('ashr_candidates').select('*'),awards=client.from('ashr_awards').select('snapshot');
  if(x.action!=='list'){
   candidates=candidates.eq('issuer_id',x.issuer).eq('student_id',x.student);
   awards=awards.eq('issuer_id',x.issuer).eq('student_id',x.student);
  }
  const [fresh,saved]=await Promise.all([candidates,awards]);
  if(fresh.error||saved.error)throw Error('database');
  const rows=new Map<string,{row:AwardSource;issued:boolean}>();
  function add(item:unknown,issued:boolean){
   const row=awardSource.parse(item);
   if(scope.issuerIds.includes(row.issuer_id))rows.set(row.issuer_id+row.student_id,{row,issued});
  }
  fresh.data.forEach(r=>add(r,false));saved.data.forEach(r=>add(r.snapshot,true));
  if(x.action==='list')return Response.json({items:[...rows.values()].map(({row:r,issued})=>({issuer:r.issuer_id,issuerCode:r.issuer_code,student:r.student_id,name:r.student_name,teacher:r.issuer_name,date:r.completion_date,issued}))},{headers});
  const entry=rows.get(x.issuer+x.student);
  if(!entry)return fail(409,'يلزم إتمام الروايات العشرين مع المجيز نفسه');
  const {row,issued}=entry,review=digest(JSON.stringify(row));
  const html=ashrDocument(await layout(),row,issued||x.action==='issue');
  if(x.action==='issue'&&!issued){
   if(review!==x.review)return fail(409,'تغيرت البيانات، أعد المعاينة');
   const {error}=await client.from('ashr_awards').insert({student_id:x.student,issuer_id:x.issuer,confirmed_eleven:true,proof_ids:row.proof_ids});
   if(error)return fail(409,'تعذّر الاعتماد، حدّث القائمة وراجع الشهادات');
  }
  return Response.json({html,review,issued:issued||x.action==='issue'},{headers});
 }catch{return fail(500,'تعذر تحميل الإجازة. راجع اتصالك وسند المجيز ثم أعد المحاولة.')}
}
