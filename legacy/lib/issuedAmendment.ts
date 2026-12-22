import type {SupabaseClient} from '@supabase/supabase-js';

type IssuedRow={id:string;registration_number:string|null;status:string};
export function approvedNumber(original:string, amendment:unknown):string {
 if (!amendment || typeof amendment!=='object') return original;
 const a=amendment as Record<string,unknown>;
 const n=a.registrationNumber;
 if(a.originalNumber!==original || typeof n!=='string' || !/^\d{4}-\d{4,21}$/.test(n)) return original;
 return original.slice(0,5)===n.slice(0,5)&&original.slice(-2)===n.slice(-2)?n:original;
}

// Read only the amendment field, scoped to finalized records already visible
// to this caller. Revision RLS binds each row to its original snapshot.
export async function issuedNumbers(client:SupabaseClient, rows:IssuedRow[]) {
 const issued=rows.filter(r=>r.status==='finalized');
 const numbers=new Map<string,string>();
 for(let i=0;i<issued.length;i+=100){
  const batch=issued.slice(i,i+100);
  const {data,error}=await client.from('workspace_records').select('id,amendment:payload->issuedAmendment').eq('kind','certificateRenderRevisions').in('id',batch.map(r=>r.id)).not('payload->issuedAmendment','is',null);
  if(error)throw error;
  for(const r of data??[]){
   const source=batch.find(s=>s.id===r.id);
   if(source?.registration_number)numbers.set(r.id,approvedNumber(source.registration_number,r.amendment));
  }
 }
 return numbers;
}
