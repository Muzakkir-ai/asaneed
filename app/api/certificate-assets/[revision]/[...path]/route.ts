import {gunzipSync} from 'node:zlib';
import {createClient} from '../../../../../lib/supabase/server';
import {fontFile} from '../../../../../lib/fonts-repository';
import {allowedAsset} from '../../../../../legacy/lib/assetPaths';

export async function GET(request:Request,{params}:{params:Promise<{revision:string;path:string[]}>}){
 const {revision,path}=await params;
 const file=path.join('/');
 if(!allowedAsset(revision,file))return new Response(null,{status:404});
 const client=await createClient();
 const {data,error}=await client.auth.getClaims();
 if(error||!data?.claims.sub)return new Response(null,{status:401});
 const {data:account}=await client.from('accounts').select('active').eq('auth_user_id',data.claims.sub).maybeSingle();
 if(!account?.active)return new Response(null,{status:403});
 try{
  const frame=file.startsWith('templates/borders/');
  const response=await fontFile(revision,frame?file+'.gz':file);
  if(!response.ok)return new Response(null,{status:response.status===404?404:502});
  const svg=frame?gunzipSync(await response.arrayBuffer()):null;
  // The original two-tone Ashr frame has a slightly different gold from the heading.
  const body=svg && file==='templates/borders/ashr-sd.svg'
   ?svg.toString('utf8').replace(/#c69c54/gi,'#B28C4C')
   :svg?new Uint8Array(svg):response.body;
  return new Response(body,{headers:{
   'Content-Type':file.endsWith('.svg')?'image/svg+xml':'font/ttf',
   'Cache-Control':'private, no-store',
   'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; sandbox",
   'Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff',
  }});
 }catch{return new Response(null,{status:502});}
}
