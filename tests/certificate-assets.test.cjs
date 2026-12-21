const assert=require('node:assert/strict');
const fs=require('node:fs');
const swc=require('next/dist/build/swc');
(async()=>{
 await swc.loadBindings();
 function load(path,imports){
  const mod={exports:{}};
  const out=swc.transformSync(fs.readFileSync(path,'utf8'),{jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}}).code;
  new Function('exports','require',out)(mod.exports,key=>{if(!(key in imports))throw Error(key);return imports[key]});
  return mod.exports;
 }
 const src=load('lib/fonts-repository.ts',{'server-only':{}});
 const paths=load('legacy/lib/assetPaths.ts',{'./artworkCatalog':{numberedArtworkPath:()=>null}});
 let signedIn=false,active=false,requests=0;
 const client={auth:{getClaims:async()=>({data:signedIn?{claims:{sub:'fixture'}}:null})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{active}})})})})};
 const route=load('app/api/certificate-assets/[revision]/[...path]/route.ts',{
  '../../../../../lib/supabase/server':{createClient:async()=>client},
  '../../../../../lib/fonts-repository':src,'../../../../../legacy/lib/assetPaths':paths});
 const get=(path='svg/ijazah.svg')=>route.GET(null,{params:Promise.resolve({revision:'a'.repeat(40),path:path.split('/')})});
 process.env.FONTS_GITHUB_TOKEN='test-only';
 assert.equal(src.repositoryHeaders('different/repo').Authorization,undefined);
 global.fetch=async(url,opts)=>{
  requests++;
  assert.ok(url.startsWith('https://api.github.com/repos/Muzakkir-ai/fonts/contents/svg/ijazah.svg?ref='));
  assert.equal(opts.headers.Authorization,'Bearer test-only');
  assert.equal(opts.redirect,'error');
  return new Response('<svg/>');
 };
 assert.equal((await get('private.json')).status,404);
 assert.equal((await get()).status,401);
 signedIn=true;
 assert.equal((await get()).status,403);
 assert.equal(requests,0);
 active=true;
 const res=await get();
 assert.equal(res.status,200);assert.equal(requests,1);
 assert.equal(res.headers.get('authorization'),null);
 assert.equal(res.headers.get('cache-control'),'private, no-store');
 assert.equal(await res.text(),'<svg/>');
 console.log('PASS private asset route, restricted repository headers and authentication');
})().catch(e=>{console.error(e);process.exitCode=1});
