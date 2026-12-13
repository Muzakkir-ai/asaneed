import {createClient} from '@supabase/supabase-js';
import {context} from '../compat/context';

export type PreparedSnapshot={certificateId:string;registrationNumber:string;snapshot:{chain:string;heading:string;formatting:string}};

export async function finalizationRevision(ids:string[]){
 const {data,error}=await context().client.rpc('certificate_batch_revision',{ids});
 if(error)throw Error(error.message);
 if(typeof data!=='string'||!/^[a-f0-9]{64}$/.test(data))throw Error('Invalid finalization revision');
 return data;
}
export async function commitPreparedSnapshots(items:PreparedSnapshot[],revision:string){
 const req=context();
 const actor=req.actorAuthUserId;
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!req.account.active||!req.account.can_issue||req.scope?.readOnly||!actor)throw Error('Issuing capability required');
 if(!secret||!url)throw Error('Finalization server is not configured');
 const server=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await server.rpc('finalize_certificate_batch',{items,expected_revision:revision,actor});
 if(error)throw Error(error.message);
 if(!Array.isArray(data)||data.length!==items.length||items.some(item=>!data.includes(item.certificateId)))throw Error('Unable to confirm finalization; reload before retrying');
 return data as string[];
}
