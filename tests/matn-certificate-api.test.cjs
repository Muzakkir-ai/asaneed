const assert=require('node:assert/strict');
const fs=require('node:fs');
const swc=require('next/dist/build/swc');
const Module=require('node:module');
// Run the actual endpoint with issuer-scoped in-memory entities; no production writes.
const created=[],certificates=[],sources=[{id:'held',ownerId:'teacher',name:'الجزرية',category:'تجويد',sanadText:'عن شيخي عن الأول',wordingText:'أجزت {{mujaaz}} في {{kitab_name}}'}];
const ctx={user:{id:'teacher',email:'teacher@example.test'},account:{role:'shaykh'},scope:{accountId:'account'},client:{from:()=>({select:async()=>({data:[{id:'issuer',print_profile:{personalAccount:'account'}}],error:null})}),rpc:async(name,args)=>{assert.equal(name,'create_matn_draft');created.push(args);return {data:'certificate',error:null};}}};
const templates=[];
const zite={mutoonHoldings:{findAll:async()=>({records:sources})},mutoonTextTemplates:{findAll:async()=>({records:templates})},asaneed:{create:async({record})=>{const r={...record,id:'sanad'};created.push(r);return r},delete:async()=>{}},certificates:{create:async({record})=>{const r={...record,id:'certificate'};certificates.push(r);return r},delete:async()=>{}}};
const helperPath=require('node:path').resolve('.vercel/matn-tests/legacy/lib/matnCertificate.js');
const stubs={'../lib/readMatnSource':{readMatnSourceDocument:async(client,issuer,ref)=>{const source=sources.find(s=>s.id===ref.id);if(templates.some(t=>t.status==='draft'))throw Error('غير متاح');return {bookName:source.name,sanad:source.sanadText,wording:source.wordingText,intro:'',end:'',sourceMatn:ref};}},'../lib/matnReviewRevision':{matnReviewRevision:()=> 'fixture-revision'},'../lib/matnPresentation':require(require('node:path').resolve('.vercel/matn-tests/legacy/lib/matnPresentation.js')),'./MatnHeading':{},'./MatnHeadingControls':{},'zitejs/backend':{createEndpoint:x=>x},'zitejs/db':{zite},'../lib/admin':{isAppAdmin:async()=>false},'../lib/matnCertificate':require(helperPath),'../lib/certificateRegistration':{ensureCertificateRegistration:async()=>{}},'../lib/shahadaSequence':{nextShahadaNumber:async()=>1},'../compat/context':{context:()=>ctx}};
async function main(){
await swc.loadBindings();
const {code}=await swc.transform(fs.readFileSync('legacy/api/matnCertificates.ts','utf8'),{filename:'matnCertificates.ts',jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});
const mod=new Module(__filename,module);mod.filename=__filename;mod.paths=module.paths;mod.require=id=>id in stubs?stubs[id]:require(id);mod._compile(code,__filename);const endpoint=mod.exports.default;
const call=value=>endpoint.execute({input:endpoint.inputSchema.parse(value),context:ctx});

 const list=await call({action:'options',issuerKey:'user:teacher'});assert.equal(list.options.length,1);
 await assert.rejects(()=>call({action:'options',issuerKey:'user:other'}),/خارج/);
 await assert.rejects(()=>call({action:'options',issuerKey:'guest:someone'}),/إضافي/);
 await assert.rejects(()=>call({action:'save',issuerKey:'user:teacher',matnId:'other',studentName:'الطالب',completionDate:'2026-11-03'}),/اختر متن/);
 await assert.rejects(()=>call({action:'save',issuerKey:'user:teacher',matnId:'held',studentName:'الطالب',completionDate:'2026-02-30'}),/التاريخ|تاريخ/);
 sources[0].introductionId='intro';
 templates.push({id:'intro',body:'مقدمة تجريبية',status:'draft'});
 await assert.rejects(()=>call({action:'save',issuerKey:'user:teacher',matnId:'held',studentName:'الطالب',completionDate:'2026-11-03'}),/غير متاح/);
 assert.equal(created.length,0);
 templates[0].status='published';
 const r=await call({action:'save',issuerKey:'user:teacher',matnId:'held',studentName:'الطالب',completionDate:'2026-11-03'});
 assert.equal(r.certificateId,'certificate');assert.equal(created[0].metadata.document.sourceMatn.id,'held');assert.ok(created[0].assembled_chain.includes('أجزت mujaaz في الجزرية'));
 console.log('PASS: actual matn endpoint options, ownership, unknown holding/date rejection, token assembly and draft linkage');
}
async function backupRegression(){
 const archive={_recovery:{version:2,next:{route:10,artwork:20,display:30,templateJournal:40}},workspace_records:[{kind:'certificateSnapshots',id:'same',payload:{historical:true}},{kind:'asaneed',id:'same',payload:{text:'unchanged'}}],builder_nodes:[{chain_id:'chain',branch:0,position:1},{chain_id:'chain',branch:0,position:2}],matn_template_link_changes:[],matn_source_recovery_history:[]};
 let admin=true;const rpcCalls=[];
 const backupCtx={user:{id:'admin',email:'admin@example.invalid'},client:{rpc:async(name,args)=>{rpcCalls.push({name,args});if(name==='full_application_backup')return {data:archive,error:null};assert.equal(name,'restore_application_backup');assert.deepEqual(args,{data:archive,overwrite:false});return {data:{backupVersion:2},error:null}}}};
 const {code}=await swc.transform(fs.readFileSync('legacy/api/adminBackup.ts','utf8'),{filename:'adminBackup.ts',jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});
 const mod=new Module(__filename,module);mod.filename=__filename;mod.paths=module.paths;
 const backupStubs={'../compat/context':{context:()=>backupCtx},'../lib/backupManifest':{BACKUP_TABLES:[],BACKUP_READ_ONLY:{}},'zitejs/backend':{createEndpoint:x=>x,ZiteError:Error},'zitejs/db':{zite:{auth:{findAllUsers:async()=>({records:[],hasMore:false})}}},'../lib/admin':{isAppAdmin:async()=>admin}};
 mod.require=id=>id in backupStubs?backupStubs[id]:require(id);mod._compile(code,__filename);
 const endpoint=mod.exports.default;
 const call=input=>endpoint.execute({input,context:backupCtx});
 const exported=await call({action:'export'});
 assert.deepEqual(exported.backup.tables._supabase,[{id:'complete-database',...archive}]);
 const backup=exported.backup;
 const preview=await call({action:'preview',backup});
 assert.equal(preview.stats.some(s=>s.table==='_recovery'),false);
 assert.equal(preview.stats.find(s=>s.table==='workspace_records').identical,2);
 assert.equal(preview.stats.find(s=>s.table==='builder_nodes').identical,2);
 const restored=await call({action:'restore',backup,mode:'addMissing'});
 assert.equal(restored.result.updated,0);
 const count=()=>rpcCalls.filter(c=>c.name==='restore_application_backup').length;
 assert.equal(count(),1);
 await assert.rejects(()=>call({action:'restore',backup,mode:'restore',confirmOverwrite:true}),/operator recovery/);
 await assert.rejects(()=>call({action:'restore',backup:{...backup,tables:{}}}),/preview-only/);
 await assert.rejects(()=>call({action:'restore',backup:{...backup,tables:{_supabase:[{id:'wrong',...archive}]}}}),/envelope/);
 await assert.rejects(()=>call({action:'restore',backup:{...backup,app:'wrong'}}),/Unsupported/);
 admin=false;
 await assert.rejects(()=>call({action:'restore',backup}));
 assert.equal(count(),1);
 console.log('PASS: actual backup endpoint v2 round trip, legacy draft snapshots, compound keys, operator boundary and fail-closed legacy restore');
}
main().then(backupRegression).catch(e=>{console.error(e);process.exitCode=1});
