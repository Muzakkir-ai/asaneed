(async()=>{
// Run only from the deployment environment. No public fallback or secret logging.
const t=process.env.FONTS_GITHUB_TOKEN?.trim();
if(!t)throw Error("missing production credential");
const get=async(path,raw=false)=>{
const r=await fetch("https://api.github.com/"+path,{redirect:"error",headers:{Authorization:"Bearer "+t,Accept:raw?"application/vnd.github.raw+json":"application/vnd.github+json"},signal:AbortSignal.timeout(20000)});
if(!r.ok)throw Error("GitHub HTTP "+r.status+" during "+(raw?"asset read":path==="user"?"authentication":"discovery"));
return raw?Buffer.from(await r.arrayBuffer()):r.json()};
if(!(await get("user")).id)throw Error("authentication");
console.log("FONTSCHECK authenticated");
const repo="repos/Muzakkir-ai/fonts/",sha=(await get(repo+"commits/main")).sha;
const tree=await get(repo+"git/trees/"+sha+"?recursive=1");
if(tree.truncated)throw Error("incomplete tree");
const list=tree.tree.filter(x=>x.type==="blob"&&/^(fonts\/.*\.ttf|svg\/.*\.svg|svg\/catalog\.json)$/i.test(x.path)).map(x=>[sha,x.path,x.size]);
if(list.length<100)throw Error("incomplete files");
const count=list.length;
for(const path of ["svg/ijazah.svg","svg/basmalah.svg","svg/riwayah-aimma/hamza.svg","svg/mashaykh/01/name.svg"])list.push(["4751b7c183c2d5a48facb1a739a327adb9c3691b",path]);
list.push(["eba3899bbd7ff8c377d5fbb8a14d1598e83816e5","svg/qari-zaka.svg"]);
for(let i=0;i<list.length;i+=4)await Promise.all(list.slice(i,i+4).map(async([rev,path,size])=>{
const b=await get(repo+"contents/"+path+"?ref="+rev,true);
if(!b.length||size&&size!==b.length)throw Error("asset length mismatch");
if(path.endsWith(".svg")&&!b.subarray(0,4096).toString().includes("<svg"))throw Error("invalid SVG");
if(path.endsWith(".json")){try{JSON.parse(b.toString())}catch{throw Error("invalid catalog")}}
if(/\.ttf$/i.test(path)&&b.length<10000)throw Error("invalid font");
}));
console.log("FONTSCHECK PASS current="+count+" historical=5 revision="+sha)
})().catch(e=>{console.error("FONTSCHECK FAILED "+e.message);process.exit(1)})
