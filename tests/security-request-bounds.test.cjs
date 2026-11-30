const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),swc=require('next/dist/build/swc');
async function load(file,stubs={}){
 const {code}=await swc.transform(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});
 const mod=new Module(__filename,module);mod.paths=module.paths;mod.require=id=>Object.hasOwn(stubs,id)?stubs[id]:require(id);mod._compile(code,__filename);return mod.exports;
}
(async()=>{
 await swc.loadBindings();
 const bounded=await load('lib/bounded-json.ts');
 const origin='https://fixture.invalid',uid='00000000-0000-4000-8000-000000000001';
 let rpcCalls=0,active=true;
 const client={auth:{getClaims:async()=>({data:{claims:active?{sub:uid}:null}})},from:()=>({select:()=>({eq:()=>({single:async()=>({data:{id:uid,role:'admin',active:true}})})})}),rpc:async()=>{rpcCalls++;return {error:null};}};
 const stubs={'../../../lib/bounded-json':bounded,'../../../lib/supabase/server':{createClient:async()=>client},'../../../lib/workspace-scope':{resolveWorkspaceScope:async()=>({readOnly:false})},'../../../lib/sanad-library':{},'../../../legacy/lib/sanadConsistency':{},'../../../legacy/lib/qurra':{},'../../../legacy/lib/bookBuilder':{},'../../../legacy/lib/builderPrefix':{},'../../../legacy/lib/unifiedSanad':{},'../../../legacy/lib/upperSanadEvidence':{},'../../../lib/upper-sanad-approval':{},'../../../legacy/lib/sanadFormatting':{}};
 const cases=[['book-builder',250000],['sanad-library',250000],['student-links',5000]];
 for(const [route,max] of cases){
  const {POST}=await load('app/api/'+route+'/route.ts',stubs);
  const make=(body,headers={})=>new Request(origin+'/api/'+route,{method:'POST',headers:{origin,...headers},body,...(typeof body==='string'?{}:{duplex:'half'})});
  const stream=()=>new ReadableStream({start(c){const part=new TextEncoder().encode('ع'.repeat(Math.ceil(max/2)+1));c.enqueue(part);c.close();}});
  const result=await POST(make(stream()));assert.equal(result.status,413,route);assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal((await POST(make('{}',{'content-length':String(max+1)}))).status,413);
  assert.equal((await POST(make('{}',{origin:'https://foreign.invalid'}))).status,403);
  assert.equal((await POST(make('{'))).status,400);
  active=false;assert.notEqual((await POST(make(stream()))).status,200);active=true;
 }
 assert.equal(rpcCalls,0,'rejected input never calls mutation RPCs');
 console.log('PASS: streamed UTF-8 request limits, spoofed size header, invalid JSON, origin and authentication guards');
})().catch(error=>{console.error(error);process.exitCode=1;});
