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
 const capability=process.env.CERTIFICATE_FINALIZATION_CAPABILITY;
 if(!req.account.active||!req.account.can_issue||req.scope?.readOnly||!actor)throw Error('Issuing capability required');
 if(!capability||!/^[a-f0-9]{64}$/.test(capability))throw Error('Finalization server is not configured');
 // The JWT remains the original authenticated actor even in a selected workspace.
 // No service-role key or caller-supplied actor is needed.
 const {data,error}=await req.client.rpc('finalize_certificate_batch_guarded',{items,expected_revision:revision,capability});
 if(error)throw Error(error.message);
 if(!Array.isArray(data)||data.length!==items.length||items.some(item=>!data.includes(item.certificateId)))throw Error('Unable to confirm finalization; reload before retrying');
 return data as string[];
}
