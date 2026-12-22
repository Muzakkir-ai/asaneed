import {useEffect,useState} from 'react';
import {frameUrl,toneFrame,type FrameName} from '../lib/certificateFrames';

const sources=new Map<FrameName,Promise<string>>();
function artwork(name:FrameName){
 let source=sources.get(name);
 if(!source){
  source=fetch(frameUrl(name),{signal:AbortSignal.timeout(30000)}).then(async response=>{
   if(!response.ok)throw Error('Border unavailable');
   return response.text();
  }).catch(error=>{sources.delete(name);throw error;});
  sources.set(name,source);
 }
 return source;
}

export function useCertificateFrame(name:FrameName|null,primary:string){
 const [attempt,retry]=useState(0);
 const key=name+primary+attempt;
 const [result,setResult]=useState({key:'',src:''});
 useEffect(()=>{
  if(!name)return;
  let live=true;
  artwork(name).then(async svg=>{
   if(!live)return;
   const src=await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(new Blob([toneFrame(svg,name,primary)],{type:'image/svg+xml'}));
   });
   const image=new Image();
   image.src=src;
   await image.decode();
   if(live)setResult({key,src});
  }).catch(()=>{if(live)setResult({key,src:''});});
  return ()=>{live=false;};
 },[key,name,primary]);
 const src=result.key===key?result.src:'';
 return {src,pending:!!name&&!src,error:!!name&&result.key===key&&!src,retry:()=>retry(n=>n+1)};
}

