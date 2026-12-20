const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),path=require('node:path'),swc=require('next/dist/build/swc');
(async()=>{
 await swc.loadBindings();let saved=null;
 const zite={asaneed:{findOne:async()=>({id:'sanad',shaykh:['owner']})},sanadPrintStyles:{findAll:async()=>({records:saved?[saved]:[]}),create:async({record})=>(saved={id:'style',...record}),update:async({record})=>Object.assign(saved,record)}};
 const load=async(file)=>{const {code}=await swc.transform(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});const mod=new Module(path.resolve(file),module);mod.paths=module.paths;mod.require=id=>id==='zitejs/backend'?{createEndpoint:x=>x}:id==='zitejs/db'?{zite}:['../lib/matnPresentation','../lib/qiraatHeadingSettings'].includes(id)?require(path.resolve('.vercel/matn-tests/legacy/lib',path.basename(id)+'.js')):id.startsWith('../')?{}:require(id);mod._compile(code,path.resolve(file));return mod.exports.default;};
 const draft=await load('legacy/api/sanadPrintStyle.ts'),final=await load('legacy/api/finalizeCertificate.ts');
 const t={font:'KSA Regular',size:9.5,color:'primary',headingGapMm:2,lastLineAlignment:'center',svgHeightPt:15,scalePercent:85,lineSpacing:1.4,paragraphSpacing:8,firstLineIndent:6,alignment:'right'};
 const settings={borderColor:'#123456',accentColor:'#654321',typography:{reading:t,sanad:t,conclusion:{...t,alignment:'center'},shaykh:t},phrases:[]};
 const input=draft.inputSchema.parse({action:'save',sanadId:'sanad',settings});
 await draft.execute({context:{user:{id:'owner'}},input});
 const reopened=draft.outputSchema.parse(await draft.execute({context:{user:{id:'owner'}},input:{action:'get',sanadId:'sanad'}}));
 assert.deepEqual(reopened.settings,settings);
 const frozen=final.inputSchema.parse({certificateId:'draft',settings:reopened.settings,printMode:'qr'});
 assert.deepEqual(frozen.settings,settings);
 assert.equal(Object.hasOwn(frozen,'printMode'),false,'legacy clients cannot choose the new snapshot presentation');
 const certificateDraft=await load('legacy/api/certificateDraftFormatting.ts');
 for(const sanadAutoFitStep of [0,1,10]){
  const fitted={...settings,sanadAutoFitStep};
  assert.equal(final.inputSchema.parse({certificateId:'draft',settings:fitted}).settings.sanadAutoFitStep,sanadAutoFitStep);
  assert.equal(certificateDraft.inputSchema.parse({certificateId:'draft',action:'save',settings:fitted}).settings.sanadAutoFitStep,sanadAutoFitStep);
 }
 for(const sanadAutoFitStep of [-1,11,0.5,NaN,Infinity]){
  const fitted={...settings,sanadAutoFitStep};
  assert.equal(final.inputSchema.safeParse({certificateId:'draft',settings:fitted}).success,false);
  assert.equal(certificateDraft.inputSchema.safeParse({certificateId:'draft',action:'save',settings:fitted}).success,false);
 }
 for(const reduceGaps of [true,false]){
  const saved=certificateDraft.inputSchema.parse({certificateId:'draft',action:'save',settings:{...settings,reduceGaps}});
  assert.equal(saved.settings.reduceGaps,reduceGaps);
 }
 for(const key of ["paragraphFitStep","sectionFitStep"])for(const step of [0,1,10,-1,11,0.5,NaN,Infinity]){
  const fitted={...settings,[key]:step};
  for(const endpoint of [final,certificateDraft]){
   const result=endpoint.inputSchema.safeParse({certificateId:'draft',action:'save',settings:fitted});
   assert.equal(result.success,[0,1,10].includes(step));
   if(result.success)assert.equal(result.data.settings[key],step);
  }
 }
 for(const contentScalePercent of [50,85,100,125,150]){
  const scaled={...settings,contentScalePercent};
  assert.equal(certificateDraft.inputSchema.parse({certificateId:'draft',action:'save',settings:scaled}).settings.contentScalePercent,contentScalePercent);
  assert.equal(final.inputSchema.parse({certificateId:'draft',settings:scaled}).settings.contentScalePercent,contentScalePercent);
 }
 for(const contentScalePercent of [0,49,151,NaN,Infinity]){
  const scaled={...settings,contentScalePercent};
  assert.equal(certificateDraft.inputSchema.safeParse({certificateId:'draft',action:'save',settings:scaled}).success,false);
  assert.equal(final.inputSchema.safeParse({certificateId:'draft',settings:scaled}).success,false);
 }
 await assert.rejects(()=>draft.execute({context:{user:{id:'other'}},input}));
 for(const patch of [{svgHeightPt:0},{scalePercent:0},{lineSpacing:10},{paragraphSpacing:-1},{firstLineIndent:100}])assert.equal(draft.inputSchema.safeParse({...input,settings:{...settings,typography:{...settings.typography,sanad:{...t,...patch}}}}).success,false);
 const heading={version:1,mainHeightPt:60,secondaryHeightPt:30,lineGapMm:4,afterGapMm:8,basmalahOffsetMm:8,introductionSizePt:13,conclusionSizePt:11};const withHeading={...settings,matnHeading:heading};assert.deepEqual(draft.inputSchema.parse({...input,settings:withHeading}).settings.matnHeading,heading);assert.deepEqual(final.inputSchema.parse({certificateId:'draft',settings:withHeading}).settings.matnHeading,heading);assert.equal(final.inputSchema.parse({certificateId:'draft',settings:{...settings,matnHeading:null}}).settings.matnHeading,null);assert.equal(draft.inputSchema.safeParse({...input,settings:{...settings,matnHeading:{...heading,mainHeightPt:1000}}}).success,false);
 console.log('PASS: actual print-style endpoint saves/reopens all layout controls, finalization preserves them, unauthorized writes and invalid values denied');
})().catch(e=>{console.error(e);process.exitCode=1});
