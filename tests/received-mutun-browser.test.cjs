const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawn,execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const temp='app/received-mutun-fixture',url='http://127.0.0.1:3127/received-mutun-fixture';
const chair='شيخ المثال',title='متن تجريبي في التجويد',original='عن شيخ سابق، عن صاحب المتن',suggested='كما أخذته عن الشيخ '+chair+'، '+original;
const rows=['مقدمة الدرس','خاتمة الإجازة'].map((name,i)=>({id:'template-'+i,name,kind:i?'conclusion':'introduction',body:i?'وأوصي {{اسم الطالب}} بمراجعة هذا المتن.':'الحمد لله، قرأ {{اسم الطالب}} على {{اسم الشيخ}} متن {{اسم المتن}}.',formatting:'[]',editable:!i,reusable:!!i,shared:false,status:'published',revision:'legacy'}));
const certificate={isMatn:true,id:'00000000-0000-4000-8000-000000000041',registrationNumber:'2601-0121',completionDate:'2026-12-01',studentName:'طالب المثال',shaykhName:chair,snapshotHeading:'إجازة في '+title,snapshotChain:original,qiraahName:title,rawi:'',qariId:''};
(async()=>{
 let server,browser;fs.mkdirSync(temp);try{
  fs.copyFileSync('tests/fixtures/received-mutun-review.tsx',temp+'/page.tsx');execFileSync(process.execPath,['scripts/build-studio.cjs']);
  server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port','3127'],{detached:true,stdio:'ignore',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}});
  let ready=false;for(let i=0;i<90&&!ready;i++){try{ready=(await fetch(url)).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,400));}assert.ok(ready);
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
  for(const width of [320,390,1280]){
   const page=await browser.newPage({viewport:{width,height:width===1280?850:844}});let saves=0;const templates=structuredClone(rows);
   await page.route('**/api/workspace/*',async route=>{
    const name=route.request().url().split('/').pop(),input=route.request().postDataJSON();
    if(name==='mutoonTemplates'){
     if(input.action==='usage')return route.fulfill({json:{templates:[],usage:{personal:1,additional:0,catalog:0,drafts:1,historical:0}}});
     if(input.action==='save'){
      const record=templates.find(r=>r.id===input.id);assert.ok(record);assert.equal(input.revision,record.revision);assert.equal(input.expectedUsage.personal,1);
      Object.assign(record,input,{revision:'next-revision'});
     }
     return route.fulfill({json:{templates}});
    }
    if(name==='myCertificates')return route.fulfill({json:{certificates:[certificate],canBuildSanad:true,importedCertificateIds:[]}});
    assert.equal(name,'receivedSanad');assert.equal(input.kind,'matn');
    if(input.action==='save'){assert.equal(input.personalChain,suggested+' بعد المراجعة');assert.equal(input.snapshotHash,'a'.repeat(64));assert.equal(input.confirmed,true);saves++;}
    return route.fulfill({json:{status:'ready',original,personalChain:suggested,teacherName:chair,registrationNumber:certificate.registrationNumber,heading:title,label:'عن '+chair,catalogTitle:title,snapshotHash:'a'.repeat(64),reviewRevision:'b'.repeat(64),holdingId:'',created:!!saves}});
   });
   const capture=async(name)=>{
    await page.addStyleTag({content:'nextjs-portal{display:none}'});await page.evaluate(()=>document.fonts.ready);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow at '+width);
    if(process.env.MUTUN_SCREENSHOTS){fs.mkdirSync(process.env.MUTUN_SCREENSHOTS,{recursive:true});await page.screenshot({animations:'disabled',path:process.env.MUTUN_SCREENSHOTS+'/'+name+'-'+width+'.png'});}
   };
   const theme=()=>page.evaluate(dark=>{document.documentElement.classList.toggle('dark',dark);document.documentElement.setAttribute('data-theme',dark?'dark':'light');},width===390);
   await page.goto(url);await theme();await page.getByText(rows[1].name,{exact:true}).waitFor();await capture('templates');
   await page.getByLabel('نوع النموذج').selectOption('conclusion');assert.equal(await page.getByText(rows[0].name,{exact:true}).count(),0);
   await page.getByRole('button',{name:'معاينة واستخدام'}).click();await page.getByText('المسودات',{exact:true}).waitFor();
   if(width===1280){
    await page.getByLabel('نوع النموذج').selectOption('introduction');await page.getByRole('button',{name:'تعديل',exact:true}).click();
    await page.getByLabel('اسم النموذج').fill('مقدمة معدّلة');await page.getByLabel('الحالة',{exact:true}).selectOption('archived');
    await page.getByRole('button',{name:'حفظ النموذج',exact:true}).click();await page.getByText('مقدمة معدّلة',{exact:true}).waitFor();
    assert.equal(templates[0].status,'archived');assert.equal(templates[0].id,rows[0].id);
   }
   await page.goto(url+'?received');await theme();await page.getByRole('button',{name:'إضافة إلى أسانيدي'}).click();
   const chain=page.getByRole('textbox',{name:'السند المنقول',exact:true});await chain.waitFor();assert.equal(await chain.inputValue(),suggested);assert.equal(saves,0);
   await capture('import');await chain.fill(suggested+' بعد المراجعة');await page.getByRole('button',{name:'تأكيد وحفظ في أسانيدي'}).click();await page.getByText('مضافة إلى أسانيدي',{exact:true}).waitFor();assert.equal(saves,1);await page.close();
  }
  console.log('PASS actual received review and template library at 320, 390 and 1280 px, RTL and dark mode');
 }finally{if(browser)await browser.close();if(server?.pid)try{process.kill(-server.pid,'SIGTERM');}catch{}fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
