const assert=require('node:assert/strict'),fs=require('node:fs');
const {Client}=require('pg');
const connection={host:'127.0.0.1',port:35439,user:'postgres',password:'fixture-only',database:'postgres',statement_timeout:15000};
const migrations='supabase/migrations/';
const read=name=>fs.readFileSync(migrations+name,'utf8');
function segment(sql,start,end){const a=sql.indexOf(start),b=sql.indexOf(end,a+start.length);assert.ok(a>=0&&b>a,'fixture source boundary changed: '+start);return sql.slice(a,b);}
const uid=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const account=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0');
const issuer=n=>'30000000-0000-4000-8000-'+String(n).padStart(12,'0');
const cert=n=>'40000000-0000-4000-8000-'+String(n).padStart(12,'0');
const student='50000000-0000-4000-8000-000000000001',sanad='60000000-0000-4000-8000-000000000001';
const originalChain='عن شيخ الاختبار، عن الشيخ السابق';
const snap=chain=>({chain,heading:'رواية حفص',formatting:JSON.stringify({settings:{borderColor:'#123456'}})});
async function main(){
 const a=new Client(connection),b=new Client(connection);await Promise.all([a.connect(),b.connect()]);
 const row=async(db,sql,args=[]) => (await db.query(sql,args)).rows[0];
 const actor=async(db,n)=>{await db.query('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid(n)]);await db.query('set role authenticated');};
 const approve=async(db,id,chain)=> (await row(db,'select public.finalize_certificate($1,$2::jsonb) n',[id,JSON.stringify(snap(chain))])).n;
 const reserve=async(db,id)=> (await row(db,'select public.reserve_certificate_number($1) n',[id])).n;
 const stored=async(db,id)=>row(db,'select c.registration_number,c.verification_token,s.content from public.certificates c join public.certificate_snapshots s on s.certificate_id=c.id where c.id=$1',[id]);
 const add=async(n,date,code='10',recipient=null)=>a.query('insert into public.certificates(id,issuer_id,student_id,sanad_id,riwayah_code,completion_date,recipient_account_id) values($1,$2,$3,$4,$5,$6,$7)',[cert(n),issuer(1),student,sanad,code,date,recipient]);
 const race=async(first,second)=>{
  const pid=(await row(b,'select pg_backend_pid() pid')).pid;
  await a.query('begin');let pending;
  try{
   const x=await first();pending=second().then(value=>({value}),error=>({error}));
   let blocked=false;
   for(let i=0;i<100&&!blocked;i++){blocked=(await row(a,'select pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[pid])).blocked;if(!blocked)await new Promise(r=>setTimeout(r,20));}
   assert.ok(blocked,'competing session must wait on the first transaction');
   await a.query('commit');const y=await pending;if(y.error)throw y.error;return [x,y.value];
  }catch(e){await a.query('rollback');if(pending)await pending;throw e;}
 };
 try{
  assert.equal((await row(a,"select current_setting('asaneed.qa_disposable',true) marker")).marker,'certificate-finalization');
  await a.query(`create schema auth;create role anon;create role authenticated;create role service_role;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  grant usage on schema auth to authenticated,anon;`);
  // Use repository DDL and exact function bodies, not a mock finalizer.
  const foundation=read('20261027195210_independent_foundation.sql').split('\n').filter(l=>!l.startsWith('insert into public.issuers(id,display_name,issuer_code,legacy_id)')).join('\n');
  await a.query(foundation);
  await a.query(read('20261027195307_atomic_finalization.sql'));
  await a.query(read('20261027201519_public_ijazah_lookup.sql'));
  await a.query("alter table public.certificates drop constraint certificates_registration_number_check;alter table public.certificates add constraint certificates_registration_number_check check(registration_number ~ '^[0-9]{4}-[0-9]{4,21}$');alter table private.ijazah_verification_index drop constraint ijazah_verification_index_registration_number_check;alter table private.ijazah_verification_index add constraint ijazah_verification_index_registration_number_check check(registration_number ~ '^[0-9]{4}-[0-9]{4,21}$');");
  await a.query(segment(read('20261101105550_annual_issuer_numbers.sql'),'create table private.annual_issuer_counters','insert into private.annual_certificate_allocations'));
  await a.query(segment(read('20261101163930_khatam_order_draft_numbers.sql'),'create or replace function private.reserve_certificate_number','do $$ declare item'));
  await a.query(`create function public.reserve_certificate_number(certificate_id uuid) returns text language sql set search_path='' as $$select private.reserve_certificate_number(certificate_id);$$;
  revoke all on function private.reserve_certificate_number(uuid),public.reserve_certificate_number(uuid) from public,anon;
  grant execute on function private.reserve_certificate_number(uuid),public.reserve_certificate_number(uuid) to authenticated;`);
  const subjects=read('20261103193314_matn_certificate_subjects.sql');
  await a.query(subjects.slice(subjects.indexOf('create table public.certificate_subjects')));
  const catalog=read('20261104125019_unified_matn_catalog.sql');
  await a.query('alter table public.accounts add column can_issue boolean not null default false;');
  await a.query(segment(catalog,'create function private.issuance_allowed()','insert into private.application_backups(purpose,snapshot)'));
  await a.query(read('20261110082014_serialize_certificate_finalization.sql'));
  const recipientPolicy=read('20261127025505_restrict_recipient_access_to_finalized_certificates.sql');
  await a.query(segment(recipientPolicy,'alter policy certificates_read','CREATE OR REPLACE FUNCTION private.workspace_access'));
  await a.query(read('20261127021802_atomic_certificate_display_numbers.sql'));
  for(let n=1;n<=5;n++){await a.query('insert into auth.users values($1)',[uid(n)]);await a.query('insert into public.accounts(id,auth_user_id,display_name,role,active,can_issue) values($1,$2,$3,$4,true,$5)',[account(n),uid(n),'Synthetic '+n,n===1?'admin':n===5?'student':'shaykh',n<4]);}
  for(let n=1;n<=2;n++)await a.query('insert into public.issuers(id,display_name,issuer_code) values($1,$2,$3)',[issuer(n),'Synthetic issuer '+n,'0'+n]);
  for(const [i,n] of [[1,2],[2,3],[1,4]])await a.query('insert into public.issuer_accounts values($1,$2)',[issuer(i),account(n)]);
  await a.query("insert into public.qiraat(id,display_name) values('fixture','Synthetic reading');insert into public.riwayat values('10','fixture','Synthetic narration'),('11','fixture','Synthetic second narration');insert into public.certificate_subjects(code,kind,display_name,name_key) values('10','riwayah','Synthetic narration','10'),('11','riwayah','Synthetic second narration','11');");
  await a.query('insert into public.students(id,display_name) values($1,$2)',[student,'Synthetic student']);
  await a.query("insert into public.sanads(id,issuer_id,qiraah_id,title,body) values($1,$2,'fixture','Synthetic sanad',$3::jsonb)",[sanad,issuer(1),JSON.stringify({chain:originalChain})]);
  for(let n=1;n<=5;n++)await add(n,'2026-01-0'+n,n===2?'11':'10',n===3?account(5):null);
  await actor(a,2);await actor(b,1);
  const distinct=await race(()=>approve(a,cert(1),'first draft'),()=>approve(b,cert(2),'second draft'));
  assert.deepEqual(distinct,['2601-0110','2601-0211']);assert.notEqual(distinct[0],distinct[1]);
  const same=await race(()=>approve(a,cert(3),'original snapshot'),()=>approve(b,cert(3),'competing replacement'));
  assert.deepEqual(same,['2601-0310','2601-0310']);
  const before=await stored(a,cert(3));assert.equal(before.content.chain,'original snapshot');
  assert.equal(JSON.parse(before.content.formatting).registrationNumber,before.registration_number);
  assert.equal(JSON.parse(before.content.formatting).verificationToken,before.verification_token);
  assert.equal(await approve(b,cert(3),'retry replacement'),same[0]);assert.deepEqual(await stored(a,cert(3)),before);
  const reserved=await race(()=>reserve(a,cert(4)),()=>approve(b,cert(5),'parallel with reservation'));
  assert.deepEqual(reserved,['2601-0410','2601-0510']);assert.equal(await reserve(a,cert(4)),reserved[0]);
  await actor(b,3);await assert.rejects(()=>approve(b,cert(4),'cross-issuer'),/Issuer access required/);await assert.rejects(()=>approve(b,cert(3),'cross-issuer retry'),/Issuer access required/);
  await actor(b,4);await assert.rejects(()=>approve(b,cert(4),'disabled capability'),/Issuing capability required/);await assert.rejects(()=>approve(b,cert(3),'disabled retry'),/Issuing capability required/);
  await actor(b,5);assert.deepEqual(await stored(b,cert(3)),before);assert.equal(await row(b,'select id from public.certificates where id=$1',[cert(4)]),undefined);
  await b.query('reset role');await b.query('set role anon');await assert.rejects(()=>approve(b,cert(4),'anonymous'),/permission denied/);
  await a.query('reset role');await b.query('reset role');
  assert.equal((await row(a,'select count(*)::int n from public.certificate_snapshots')).n,4);
  assert.equal((await row(a,'select count(*)::int n from private.ijazah_verification_index')).n,4);
  assert.equal((await row(a,'select count(distinct registration_number)::int n from public.certificates')).n,5);
  assert.equal((await row(a,'select count(distinct verification_token)::int n from public.certificates')).n,4);
  await assert.rejects(()=>a.query("update public.certificate_snapshots set content='{}' where certificate_id=$1",[cert(3)]),/immutable/);
  await assert.rejects(()=>a.query("update public.certificates set draft='{}' where id=$1",[cert(3)]),/immutable/);
  // Occupied historical slots, including deleted records, cannot be reused.
  await a.query("insert into private.annual_certificate_allocations select gen_random_uuid(),$1,2098,n from generate_series(1,99) n",[issuer(1)]);
  await add(6,'2098-01-01');await add(7,'2099-01-01');
  await actor(a,2);
  assert.equal(await approve(a,cert(6),'serial 100'),'9801-10010');assert.equal(await approve(a,cert(7),'annual reset'),'9901-0110');
  assert.equal(await approve(a,cert(6),'retry 100'),'9801-10010');
  await a.query('reset role');
  assert.deepEqual(await stored(a,cert(3)),before);
  assert.equal((await row(a,'select body from public.sanads where id=$1',[sanad])).body.chain,originalChain);
  assert.equal((await row(a,'select count(*)::int n from public.certificate_snapshots')).n,6);
  // Apply the candidate migration over the actual legacy finalizer and number
  // reservation DDL already installed above. Only unrelated guard-only tables
  // omitted by this focused fixture receive empty stand-ins.
  const batchMigration=read('20261213070000_atomic_certificate_batch.sql');
  const guardTables=[...new Set([...batchMigration.matchAll(/from ((?:public|private)\.[a-z_]+) t\)/g)].map(m=>m[1]))];
  for(const table of guardTables)if(!(await row(a,'select to_regclass($1) present',[table])).present){
    assert.ok(!['public.certificates','public.certificate_snapshots','public.sanads','public.issuers','public.accounts','private.annual_certificate_allocations','private.annual_issuer_counters'].includes(table),'required actual DDL missing: '+table);
    await a.query('create table '+table+'(id uuid primary key,payload text)');
  }
  await a.query(batchMigration);
  await a.query(read('20261220124240_certificate_finalization_capability.sql'));
  const capability='a'.repeat(64),hash=require('node:crypto').createHash('sha256').update(capability).digest('hex');
  await a.query('insert into private.certificate_finalization_capability(secret_sha256) values($1)',[hash]);
  await add(8,'2030-01-01');await add(9,'2030-01-02');await add(10,'2030-01-03');
  await actor(a,2);
  await reserve(a,cert(8));
  const numbers=await a.query('select id,registration_number from public.certificates where id=any($1::uuid[]) order by id',[[cert(8),cert(9),cert(10)]]);
  assert.equal(numbers.rows.length,3);
  const batch= numbers.rows.slice(0,2).map(r=>({certificateId:r.id,registrationNumber:r.registration_number,snapshot:{chain:originalChain,heading:'رواية حفص',formatting:JSON.stringify({sanadEmphasisVersion:1,settings:{borderColor:'#123456'}})}}));
  const ids=batch.map(r=>r.certificateId);
  const rev=(await row(a,'select public.certificate_batch_revision($1::uuid[]) revision',[ids])).revision;
  await assert.rejects(()=>approve(a,cert(8),'forged legacy snapshot'),/permission denied/);
  await assert.rejects(()=>a.query('select private.finalize_certificate($1,$2::jsonb)',[cert(8),JSON.stringify(snap('forged'))]),/permission denied/);
  await assert.rejects(()=>a.query('select public.finalize_certificate_batch($1,$2,$3)',[JSON.stringify(batch),rev,uid(2)]),/permission denied/);
  await assert.rejects(()=>a.query('select public.finalize_certificate_batch_guarded($1::jsonb,$2,$3)',[JSON.stringify(batch),rev,'b'.repeat(64)]),/Finalization capability required/);
  await actor(a,2);await actor(b,2);
  const commit=db=>row(db,'select public.finalize_certificate_batch_guarded($1::jsonb,$2,$3) result',[JSON.stringify(batch),rev,capability]);
  const winners=await Promise.allSettled([commit(a),commit(b)]);
  assert.equal(winners.filter(x=>x.status==='fulfilled').length,1,JSON.stringify(winners));
  assert.match(winners.find(x=>x.status==='rejected').reason.message,/unavailable|repeat preflight/);
  await a.query('reset role');await b.query('reset role');
  for(const item of batch){
    const saved=await stored(a,item.certificateId);assert.equal(saved.registration_number,item.registrationNumber);assert.equal(saved.content.chain,originalChain);assert.equal(JSON.parse(saved.content.formatting).sanadEmphasisVersion,1);assert.equal(JSON.parse(saved.content.formatting).verificationToken,saved.verification_token);
    assert.equal((await row(a,'select published from private.ijazah_verification_index where certificate_id=$1',[item.certificateId])).published,true);
  }
  assert.equal((await row(a,'select status from public.certificates where id=$1',[cert(10)])).status,'draft');
  assert.deepEqual(await stored(a,cert(3)),before);
  const issued=await stored(a,cert(8));
  await a.query(fs.readFileSync('database/rollback-atomic-certificate-batch.sql','utf8'));
  assert.deepEqual(await stored(a,cert(8)),issued);
  assert.deepEqual(await stored(a,cert(3)),before);
  console.log('BULK_REAL_FINALIZER_PASS exact reservation/finalizer DDL, concurrent commit, tokens and verification projection, legacy RPC denial, migration rollback');
  console.log('PASS: observed waits for distinct drafts, same draft and reserve/approve; unique annual numbers; serial 100 and annual reset; immutable first snapshot and source; recipient visibility and denied retries');
 }finally{await Promise.all([a.end(),b.end()]);}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
