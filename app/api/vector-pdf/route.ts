import {gunzipSync} from 'node:zlib';
import {chromium} from 'playwright-core';
import binary from '@sparticuz/chromium';
import {createClient} from '../../../lib/supabase/server';
import {fontFile} from '../../../lib/fonts-repository';
import {renderPaper} from '../../../lib/vectorPaper';
import {outlinePage} from '../../../lib/outlinePage';

export const runtime='nodejs';
export const maxDuration=90;
const headers={'Cache-Control':'private, no-store'};
const assets=new Map<string,Promise<Buffer>>();
function asset(rev:string,path:string){
 const key=rev+'/'+path;
 const hit=assets.get(key);
 if(hit)return hit;
 if(assets.size>=36)assets.delete(assets.keys().next().value!);
 const frame=path.startsWith('templates/borders/');
 const pending=fontFile(rev,frame?path+'.gz':path).then(async r=>{
  if(!r.ok)throw Error('Asset unavailable');
  const b=Buffer.from(await r.arrayBuffer());
  return frame?gunzipSync(b):b;
 }).catch(e=>{assets.delete(key);throw e});
 assets.set(key,pending);
 return pending;
}

export async function POST(request:Request){
 const fail=(status:number)=>new Response(null,{status,headers});
 if(request.headers.get('x-certificate-pdf')!=='1'||request.headers.get('sec-fetch-site')==='cross-site')return fail(403);
 const client=await createClient();
 const {data}=await client.auth.getClaims();
 if(!data?.claims.sub)return fail(401);
 const {data:account}=await client.from('accounts').select('active').eq('auth_user_id',data.claims.sub).maybeSingle();
 if(!account?.active)return fail(403);
 let input:unknown;
 try{
  const bytes=await request.arrayBuffer();
  if(bytes.byteLength>4400000)return fail(413);
  input=JSON.parse(gunzipSync(bytes,{maxOutputLength:32000000}).toString());
 }catch{return fail(400)}
 let browser;
 let stage='browser';
 try{
  const executablePath=process.platform==='linux'?await binary.executablePath():chromium.executablePath();
  const env:Record<string,string>={};
  for(const name of ['PATH','HOME','TMPDIR','LD_LIBRARY_PATH','FONTCONFIG_PATH','LANG'])if(process.env[name])env[name]=process.env[name]!;
  // Keep fractional Arabic advances when headless Linux paints the PDF.
  browser=await chromium.launch({executablePath,env,headless:true,args:['--font-render-hinting=none','--disable-gpu','--disable-dev-shm-usage','--no-zygote','--host-resolver-rules=MAP * ~NOTFOUND']});
  stage='layout';
  const page=await renderPaper(browser,input,asset);
  stage='outline';
  const bytes=await outlinePage(page);
  return new Response(new Uint8Array(bytes),{headers:{...headers,'Content-Type':'application/pdf','X-Content-Type-Options':'nosniff'}});
 }catch(e){
  console.error('Vector export failed',stage,e instanceof Error?e.name:'error');
  return fail(422);
 }finally{await browser?.close().catch(()=>{})}
}
