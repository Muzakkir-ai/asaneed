const assert=require('node:assert/strict');
const fs=require('node:fs');
const {execFileSync,spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {PDFDocument}=require('pdf-lib');

async function installFixtureFrame(page){
 await page.route('**/svg/basmalah.svg*',route=>route.fulfill({contentType:'image/svg+xml',body:fs.readFileSync('tests/fixtures/basmalah.svg')}));
 // The standalone fixture does not load the Studio artwork provider.
 await page.addStyleTag({content:`.certificate-ornament{
  mask-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 292 207'%3E%3Crect x='2' y='2' width='288' height='203' fill='none' stroke='black' stroke-width='0.7'/%3E%3C/svg%3E")
 }`});
}

async function checkPrintPdf(page,name){
 await installFixtureFrame(page);
 await page.emulateMedia({media:'print'});
 await page.evaluate(()=>window.scrollTo(0,0));
 const metrics=await page.locator('.print-area').evaluate(node=>{
  const style=getComputedStyle(node);
  return [style.paddingLeft,style.paddingRight,style.paddingBottom].map(parseFloat);
 });
 for(const inset of metrics)assert.ok(Math.abs(inset-16*96/25.4)<1,'16 mm paper inset');
 const bytes=await page.pdf({preferCSSPageSize:true,printBackground:true});
 await page.emulateMedia({media:'screen'});
 assertA4Pdf(await PDFDocument.load(bytes));
 const out=process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS;
 if(out)fs.writeFileSync(out+'/certificate-'+name+'.pdf',bytes);
}

function assertA4Pdf(pdf){
 assert.equal(pdf.getPageCount(),1);
 const {width,height}=pdf.getPage(0).getSize();
 assert.ok(Math.abs(width-841.89)<2&&Math.abs(height-595.28)<2,'A4 landscape PDF');
}

async function checkDownloadPdf(page){
 const originalUserAgent=await page.evaluate(()=>navigator.userAgent);
 await page.evaluate(()=>{Object.defineProperty(navigator,'userAgent',{configurable:true,value:'iPhone fixture'});Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});});
 try{
  const [download]=await Promise.all([
   page.waitForEvent('download'),
   page.getByRole('button',{name:'معاينة PDF بدون اعتماد'}).click(),
  ]);
  assert.match(download.suggestedFilename(),/^ijazah-.*\.pdf$/);
  assertA4Pdf(await PDFDocument.load(fs.readFileSync(await download.path())));
 }finally{
  await page.evaluate(userAgent=>{Object.defineProperty(navigator,'userAgent',{configurable:true,value:userAgent});delete navigator.canShare;},originalUserAgent);
 }
}


async function checkIPadSharePdf(page){
 // iPadOS Safari may advertise a desktop Mac user agent. Emulate the
 // device classification and Web Share API; the physical sheet still
 // requires real-device acceptance.
 await page.evaluate(()=>{
  Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'});
  Object.defineProperty(navigator,'platform',{configurable:true,value:'MacIntel'});
  Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,value:5});
  Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files?.length===1&&files[0].type==='application/pdf'});
  Object.defineProperty(navigator,'share',{configurable:true,value:async ({files})=>{
   window.__certificateSharedPdf={name:files[0].name,bytes:Array.from(new Uint8Array(await files[0].arrayBuffer()))};
  }});
 });
 try{
  await page.getByRole('button',{name:'معاينة PDF بدون اعتماد'}).click();
  await page.waitForFunction(()=>!!window.__certificateSharedPdf,{},{timeout:30000});
  const shared=await page.evaluate(()=>window.__certificateSharedPdf);
  assert.match(shared.name,/^ijazah-.*\.pdf$/);
  assertA4Pdf(await PDFDocument.load(Uint8Array.from(shared.bytes)));
  await page.getByRole('button',{name:'معاينة PDF بدون اعتماد'}).waitFor();
 }finally{
  await page.evaluate(()=>{
   for(const key of ['userAgent','platform','maxTouchPoints','canShare','share'])delete navigator[key];
   delete window.__certificateSharedPdf;
  });
 }
}

(async()=>{
 const temp=fs.mkdtempSync('app/certificate-layout-review-');
 const slug=temp.slice(4),url='http://127.0.0.1:3112/'+slug;
 const qiraatDir=temp+'-qiraat';
 const qiraatUrl=url+'-qiraat';
 let server,browser;
 try{
  fs.copyFileSync('tests/fixtures/certificate-layout-review.tsx',temp+'/page.tsx');
  fs.mkdirSync(qiraatDir,{recursive:true});
  fs.copyFileSync('tests/fixtures/certificate-qiraat-layout-review.tsx',qiraatDir+'/page.tsx');
  execFileSync(process.execPath,['scripts/build-studio.cjs']);
  server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--webpack','--hostname','127.0.0.1','--port','3112'],
   {detached:process.platform!=='win32',stdio:'inherit'});
  let html='';
  for(let i=0;i<90&&!html;i++){
   if(server.exitCode!==null)break;
   try{const res=await fetch(url);if(res.ok)html=await res.text();}catch{}
   if(!html)await new Promise(resolve=>setTimeout(resolve,300));
  }
  assert.ok(html,'synthetic certificate fixture served');
  const source=html.match(/<script[^>]*id="certificate-review-data"[^>]*>(.*?)<\/script>/)?.[1];
  assert.ok(source,'certificate fixture preview JSON rendered');
  const mock=JSON.parse(source);
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{});
  const page=await browser.newPage({viewport:{width:1440,height:980}});
  const changes=[];
  let settings=null,denseMatn=false;
  await page.route('**/api/workspace/certificateDraftPreview',request=>{
   let formatted=JSON.parse(mock.formatting);
   formatted.draftPrintMode='none'; // A draft saved before the number-only change.
   if(settings)formatted.settings=settings;
   if(denseMatn)formatted.matnDocument.sanad=Array(120).fill(formatted.matnDocument.sanad).join(' ');
   request.fulfill({json:{...mock,formatting:JSON.stringify(formatted)}});
  });
  await page.route('**/api/workspace/certificateDraftFormatting',async request=>{
   const input=request.request().postDataJSON();
   changes.push(input);
   if(input.action==='save')settings=input.settings;
   if(input.action==='reset')settings=null;
   await request.fulfill({json:{saved:input.action==='save'}});
  });
  await page.route('**/svg/qari-zaka.svg',r=>r.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:'<svg xmlns="http://www.w3.org/2000/svg" width="55" height="22"><rect width="55" height="22" fill="#154864"/></svg>'}));
  const savedFooter=mock.footerProfile;
  mock.footerProfile={...savedFooter,footerLineStyles:JSON.stringify({signature:'qari-zaka-v1'})};
  await page.goto(url);
  const signature=page.locator('.certificate-footer-signature div[role="img"] img[data-issuer-artwork="name"]');
  await signature.waitFor();
  const signatureBox=await signature.boundingBox(),labelBox=await page.locator('.certificate-footer-heading.certificate-footer-left').boundingBox(),dateBox=await page.locator('.certificate-footer-dates').boundingBox();
  assert.ok(signatureBox&&labelBox&&dateBox&&signatureBox.y>=labelBox.y+labelBox.height&&signatureBox.y+signatureBox.height<=dateBox.y+1&&signatureBox.x>=labelBox.x&&signatureBox.x+signatureBox.width<=labelBox.x+labelBox.width,'signature between label and dates in left footer');
  assert.deepEqual(await signature.evaluate(img=>{const c=document.createElement('canvas');c.width=1;c.height=1;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data);}),[21,72,100,255],'signature keeps SVG color');
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(500);
  assert.equal(await page.locator('[role="alert"].certificate-settings-panel').count(),0,'signature should not overflow');
  assert.equal(await signature.evaluate(img=>img.style.height),'7.5mm','signature size');
  const signaturePanel=page.locator('.certificate-settings-panel').first();
  await signaturePanel.locator('summary').first().click();
  await signaturePanel.getByText('موضع العنوان والختم',{exact:true}).click();
  const signatureControl=page.getByRole('spinbutton',{name:'موضع التوقيع عموديًا',exact:true});
  assert.equal(await signatureControl.inputValue(),'-1','draft signature starts slightly higher');
  await signatureControl.fill('0');await signatureControl.blur();
  const signatureDown=await signature.boundingBox(),dateDown=await page.locator('.certificate-footer-dates').boundingBox();
  await signatureControl.fill('-2');await signatureControl.blur();
  const signatureUp=await signature.boundingBox(),dateUp=await page.locator('.certificate-footer-dates').boundingBox();
  assert.ok(signatureDown&&signatureUp&&signatureDown.y-signatureUp.y>5&&dateDown&&dateUp&&Math.abs(dateDown.y-dateUp.y)<1,'signature moves independently of dates');
  await signaturePanel.getByRole('button',{name:'حفظ التنسيق'}).click();
  assert.equal(changes.at(-1).settings.signatureOffsetMm,-2,'signature offset is saved');
  await page.goto(url);await page.locator('.certificate-settings-panel').first().locator('summary').first().click();
  await page.getByText('موضع العنوان والختم',{exact:true}).click();
  assert.equal(await page.getByRole('spinbutton',{name:'موضع التوقيع عموديًا',exact:true}).inputValue(),'-2','signature offset survives reload');
  settings=null;changes.length=0;
  mock.footerProfile=savedFooter;
  await page.goto(url);
  await installFixtureFrame(page);
  await page.locator('.print-area .certificate-footer').waitFor();
  assert.equal(await page.getByLabel('طريقة عرض رقم الشهادة').count(),0);
  assert.equal(await page.locator('.certificate-qr-code').count(),0);
  await page.locator('.certificate-registration-number').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const panel=page.locator('.certificate-settings-panel').first();
  await panel.locator('summary').first().click();
  const title=page.locator('.certificate-header-art');
  const footer=page.locator('.print-area .certificate-footer');
  const titleBefore=await title.boundingBox();
  const footerBefore=await footer.boundingBox();
  await panel.getByText('موضع العنوان والختم',{exact:true}).click();
  const titleOffset=page.getByRole('spinbutton',{name:'رفع أو خفض عنوان الإجازة',exact:true});
  const footerOffset=page.getByRole('spinbutton',{name:'رفع أو خفض الختم ومعلومات المجيز',exact:true});
  await titleOffset.fill('3');
  await titleOffset.blur();
  const titleAfter=await title.boundingBox();
  assert.ok(titleBefore&&titleAfter&&titleAfter.y>titleBefore.y+3,
   'title, basmalah and reading SVG move downward as one group');
  await footerOffset.fill('-4');
  await footerOffset.blur();
  const footerAfter=await footer.boundingBox();
  assert.ok(footerBefore&&footerAfter&&footerBefore.y-footerAfter.y>3,
   'issuer footer, stamp, signature, date and registration move upward together');
  await page.getByLabel('جزء الشهادة').selectOption('reading');
  const advancedMatn=panel.locator('[data-testid="matn-heading-advanced"]');
  assert.equal(await advancedMatn.evaluate(node=>node.open),false,'matn complex options start collapsed');
  if(process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS)
   await panel.screenshot({path:process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS+'/certificate-matn-basic-controls.png'});
  await advancedMatn.locator('summary').first().click();
  const headingControl=page.getByRole('spinbutton',{name:'المسافة بعد السند',exact:true});
  await headingControl.fill('6');
  await headingControl.blur();
  const headingValue=await headingControl.inputValue();
  assert.equal(Number(headingValue),6,'Matn spacing control works in certificate viewer');
  await page.getByLabel('جزء الشهادة').selectOption('conclusion');
  const offsetControl=page.getByRole('spinbutton',{name:'رفع أو خفض الخاتمة',exact:true});
  const before=await page.locator('[data-matn-section="conclusion"]').boundingBox();
  await offsetControl.fill('5');
  await offsetControl.blur();
  const after=await page.locator('[data-matn-section="conclusion"]').boundingBox();
  assert.ok(before&&after&&after.y>before.y+10,'khatima moves down in document flow');
  await page.getByRole('button',{name:'حفظ التنسيق'}).click();
  assert.equal(changes.at(-1)?.action,'save','draft Save sends only print settings');
  assert.equal(Object.hasOwn(changes.at(-1),'printMode'),false);
  assert.equal(changes.at(-1)?.settings?.matnHeading?.sectionGapAfterSanadMm,6,
   'new section gap persists in certificate-specific settings');
  assert.equal(changes.at(-1)?.settings?.matnHeading?.conclusionOffsetMm,5,
   'khatima offset persists in certificate-specific settings');
  assert.equal(changes.at(-1)?.settings?.headingOffsetMm,3,
   'qiraat and matn heading vertical position is saved on this certificate');
  assert.equal(changes.at(-1)?.settings?.footerOffsetMm,-4,
   'mujaaz issuer/footer vertical position is saved on this certificate');
  assert.ok(!changes.some(change=>change.action==='finalize'),'saving never triggers final approval');

  if(process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS){
   const out=process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS;
   await page.locator('.print-area').screenshot({path:out+'/certificate-print-desktop.png'});
   await panel.screenshot({path:out+'/certificate-tanseeq-controls.png'});
  }

  await page.reload();
  await page.locator('.certificate-settings-panel').first().locator('summary').first().click();
  if(!await page.getByRole('spinbutton',{name:'رفع أو خفض عنوان الإجازة',exact:true}).isVisible())await panel.getByText('موضع العنوان والختم',{exact:true}).click();
  assert.equal(Number(await page.getByRole('spinbutton',{name:'رفع أو خفض عنوان الإجازة',exact:true}).inputValue()),3,
   'saved title shift survives a browser refresh');
  assert.equal(Number(await page.getByRole('spinbutton',{name:'رفع أو خفض الختم ومعلومات المجيز',exact:true}).inputValue()),-4,
   'saved stamp/footer shift survives a browser refresh');
  await page.getByRole('button',{name:'إعادة الضبط'}).click();
  assert.equal(changes.at(-1)?.action,'reset','restore uses separate non-final action');
  await page.waitForFunction(()=>
   document.querySelector('input[aria-label="رفع أو خفض عنوان الإجازة"]')?.value==='0'
   && document.querySelector('input[aria-label="رفع أو خفض الختم ومعلومات المجيز"]')?.value==='0',
   {timeout:10000});

  assert.equal(Number(await page.getByRole('spinbutton',{name:'رفع أو خفض عنوان الإجازة',exact:true}).inputValue()),0,
   'restoring system design resets title height to default');
  assert.equal(Number(await page.getByRole('spinbutton',{name:'رفع أو خفض الختم ومعلومات المجيز',exact:true}).inputValue()),0,
   'restoring system design resets mujeez position to automatic baseline');
  await page.getByLabel('جزء الشهادة').selectOption('conclusion');
  assert.equal(Number(await page.getByRole('spinbutton',{name:'رفع أو خفض الخاتمة',exact:true}).inputValue()),0,
   'system restore clears this certificate-specific khatima adjustment');
  await checkPrintPdf(page,'matn');
  await checkDownloadPdf(page);
  await checkIPadSharePdf(page);
  await page.setViewportSize({width:390,height:844});
  if(process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS){
   await page.locator('.print-area').screenshot({
    path:process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS+'/certificate-print-mobile.png'
   });
  }
  denseMatn=true;
  await page.reload();
  await page.locator('.certificate-settings-panel[role="alert"]').waitFor();
  assert.equal(await page.getByRole('button',{name:'معاينة PDF بدون اعتماد'}).isDisabled(),true);
  assert.equal(await page.locator('.certificate-qr-code').count(),0);
  // Exercise the ACTUAL qira'at title artwork (basmalah, ijazah.svg and
  // riwayah SVG glyphs). The earlier fixture covers only a matn heading.
  const qHtml=await (await fetch(qiraatUrl)).text();
  const qData=qHtml.match(new RegExp('<script[^>]*id="certificate-review-data"[^>]*>(.*?)</script>'))?.[1];
  assert.ok(qData,'qiraat fixture provides source-bound draft preview');
  const qMock=JSON.parse(qData);
  const prayer='وصلى الله وسلم على نبينا محمد وعلى آله وصحبه أجمعين.';
  const splitClosing=rawi=>['مقدمة الاختبار','',...Array(15).fill('عن الشيخ بالسند المتصل برواية '+rawi+'.'),'','هذا، وأوصيه بتقوى الله.',prayer].join('\n');
  const qPage=await browser.newPage({viewport:{width:1440,height:900}});
  try{
   let qSaved=null,denseQiraat=false;
   const qChanges=[];
   await qPage.route('**/api/workspace/certificateDraftPreview',request=>{
    const formatting=JSON.parse(qMock.formatting);
    if(qSaved)formatting.settings=qSaved;
    formatting.hasConclusion=qMock.chain.endsWith(prayer);
    if(qMock.chain.startsWith('مقدمة الاختبار'))formatting.phrases=[{text:'مقدمة الاختبار',scope:'مقدمة الاختبار',start:0,end:14,font:'KSA Regular',size:9,color:'charcoal',rich:[]}];
    const chain=denseQiraat?qMock.chain+'\n'+Array(120).fill('عَنِ الشَّيْخِ الاختباريِّ بِالسَّنَدِ المُتَّصِلِ.').join(' '):qMock.chain;
    request.fulfill({json:{...qMock,chain,formatting:JSON.stringify(formatting)}});
   });
   await qPage.route('**/api/workspace/certificateDraftFormatting',request=>{
    const input=request.request().postDataJSON();
    qChanges.push(input);
    qSaved=input.action==='reset'?null:input.settings;
    request.fulfill({json:{saved:input.action==='save'}});
   });
   const qiraatDraftReady=qPage.waitForResponse(response=>
    response.url().includes('/api/workspace/certificateDraftPreview')&&response.status()===200);
   await qPage.goto(qiraatUrl);
   await installFixtureFrame(qPage);
   await qiraatDraftReady;
   await qPage.evaluate(()=>document.fonts.ready);
   await qPage.waitForTimeout(200); // settle ResizeObserver-driven print geometry
   await qPage.locator('.certificate-registration-number').waitFor();
   assert.equal(await qPage.locator('.certificate-qr-code').count(),0);
   await qPage.emulateMedia({media:'print'});
   await qPage.locator('.certificate-registration-number').waitFor();
   assert.equal(await qPage.locator('.certificate-qr-code').count(),0);
   await qPage.emulateMedia({media:'screen'});
   const artwork=qPage.locator('.certificate-header-art');
   await artwork.locator('.certificate-ijazah-svg').waitFor();
   await artwork.locator('.certificate-basmalah-svg').waitFor();
   await artwork.locator('.certificate-reading-svg-line').waitFor();
   // Always measure positions RELATIVE TO THE PAPER. Clicking a control
   // scrolls the viewport, invalidating raw boundingBox().y comparisons.
   const relativeY=selector=>qPage.evaluate(selector=>{
    const paper=document.querySelector('.print-area')?.getBoundingClientRect();
    const target=document.querySelector(selector)?.getBoundingClientRect();
    return paper&&target?target.top-paper.top:null;
   },selector);
   const h0=await relativeY('.certificate-header-art');
   const b0=await relativeY('.certificate-body-content');
   const f0=await relativeY('.certificate-footer');
   assert.ok([h0,b0,f0].every(Number.isFinite),'all qiraat page rectangles exist');
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   await qPage.getByLabel('جزء الشهادة').selectOption('reading');
   const qSvg=qPage.locator('[data-testid="qiraat-svg-controls"]');
   assert.equal(await qSvg.count(),1,'qiraat SVG editor is available');
   const ijazahGraphic=qPage.locator('.certificate-ijazah-svg');
   const readingGraphic=qPage.locator('.certificate-reading-svg-line');
   const widthBefore=(await ijazahGraphic.boundingBox()).width;
   const heightBefore=(await readingGraphic.boundingBox()).height;
   await qPage.getByRole('spinbutton',{name:'عرض رسم إجازة',exact:true}).fill('106');
   await qPage.getByRole('spinbutton',{name:'ارتفاع سطر الرواية',exact:true}).fill('9');
   await qPage.getByRole('spinbutton',{name:'المسافة بين الرسم وسطر الرواية',exact:true}).fill('4');
   await qPage.getByRole('spinbutton',{name:'رفع أو خفض رسم إجازة',exact:true}).fill('1');
   await qPage.getByRole('spinbutton',{name:'رفع أو خفض سطر الرواية',exact:true}).fill('1');
   await qPage.waitForFunction(()=>Number.parseFloat(getComputedStyle(document.querySelector('.certificate-ijazah-svg')).width)>400);
   const widthAfter=(await ijazahGraphic.boundingBox()).width;
   const heightAfter=(await readingGraphic.boundingBox()).height;
   assert.ok(widthAfter>widthBefore*1.04,'ijazah SVG enlarges without stretching the reading glyphs');
   assert.ok(heightAfter>heightBefore*1.02,'riwayah SVG line scales separately without changing ijazah sizing');
   if(process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS)
    await qSvg.screenshot({path:process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS+'/certificate-qiraat-svg-controls.png'});
   await qPage.getByText('موضع العنوان والختم',{exact:true}).click();
   const qHeading=qPage.getByRole('spinbutton',{name:'رفع أو خفض عنوان الإجازة',exact:true});
   const qFooter=qPage.getByRole('spinbutton',{name:'رفع أو خفض الختم ومعلومات المجيز',exact:true});
   await qHeading.fill('3');await qHeading.blur();
   await qPage.waitForFunction(y=>{
    const p=document.querySelector('.print-area')?.getBoundingClientRect();
    const r=document.querySelector('.certificate-header-art')?.getBoundingClientRect();
    return p&&r&&r.top-p.top>y+3;
   },h0);
   const h1=await relativeY('.certificate-header-art');
   const b1=await relativeY('.certificate-body-content');
   assert.ok(h1>h0+3&&b1>b0+3,
    'qiraat basmalah/title/riwayah move together; sanad body follows');
   const fAfterTitle=await relativeY('.certificate-footer');
   assert.ok(Math.abs(fAfterTitle-f0)<2,
    'moving the title does not pull the pinned mujeez footer with it');
   await qFooter.fill('-3');await qFooter.blur();
   const debug=await qPage.evaluate(()=>({
    titleOffset:getComputedStyle(document.querySelector('.print-area')).getPropertyValue('--certificate-heading-offset'),
    footerOffset:getComputedStyle(document.querySelector('.print-area')).getPropertyValue('--certificate-footer-offset'),
    footerLift:getComputedStyle(document.querySelector('.print-area')).getPropertyValue('--certificate-footer-lift'),
    footerTransform:getComputedStyle(document.querySelector('.certificate-footer')).transform,
    footerTop:document.querySelector('.certificate-footer').getBoundingClientRect().top,
   }));
   console.log('QIRAAT_POSITION_DEBUG',JSON.stringify({f0,fAfterTitle,debug}));
   await qPage.waitForFunction(y=>{
    const p=document.querySelector('.print-area')?.getBoundingClientRect();
    const r=document.querySelector('.certificate-footer')?.getBoundingClientRect();
    return p&&r&&r.top-p.top<y-3;
   },fAfterTitle);
   const f1=await relativeY('.certificate-footer');
   assert.ok(fAfterTitle-f1>3,'qiraat mujeez stamp/date/signature lift independently');
   const layout=await qPage.evaluate(()=>{
    const rect=selector=>{
     const r=document.querySelector(selector)?.getBoundingClientRect();
     return r?{top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width}:null;
    };
    const paper=document.querySelector('.print-area');
    return {paper:rect('.print-area'),header:rect('.certificate-header-art'),
     body:rect('.certificate-body-content'),footer:rect('.certificate-footer'),
     scrollHeight:paper?.scrollHeight,clientHeight:paper?.clientHeight,
     alerts:[...document.querySelectorAll('[role="alert"]')].map(n=>n.textContent)};
   });
   console.log('QIRAAT_FINAL_LAYOUT',JSON.stringify(layout));
   if(process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS)
    await qPage.locator('.print-area').screenshot({
     path:process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS+'/certificate-qiraat-heading-footer.png'
    });
   assert.equal(await qPage.locator('.certificate-settings-panel[role="alert"]').count(),0,
    'reasonable title/footer offsets remain inside the ornamental safety zone');
   await qPage.getByRole('button',{name:'حفظ التنسيق'}).click();
   assert.equal(qChanges.at(-1)?.action,'save','SVG positions are saved without final approval');
   assert.equal(qChanges.at(-1)?.settings?.qiraatHeading?.ijazahWidthMm,106);
   assert.equal(qChanges.at(-1)?.settings?.qiraatHeading?.riwayahHeightMm,9);
   assert.equal(qChanges.at(-1)?.settings?.qiraatHeading?.riwayahGapMm,4);
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   await qPage.getByLabel('جزء الشهادة').selectOption('reading');
   assert.equal(Number(await qPage.getByRole('spinbutton',{name:'عرض رسم إجازة',exact:true}).inputValue()),106,
    'per-certificate SVG sizing persists through reload');
   await qPage.getByRole('button',{name:'إعادة الضبط'}).click();
   await qPage.waitForFunction(()=>document.querySelector('input[aria-label="عرض رسم إجازة"]')?.value==='98.0244');
   assert.equal(Number(await qPage.getByRole('spinbutton',{name:'ارتفاع سطر الرواية',exact:true}).inputValue()),8.445,
    'restore resets individual riwayah SVG height without changing shared templates');
   await checkPrintPdf(qPage,'qiraat');
   await checkDownloadPdf(qPage);
   await qPage.getByLabel('جزء الشهادة').selectOption('sanad');
   const compact=qPage.getByRole('checkbox',{name:/تقليل المسافة بين الفقرات/});
   const warning=qPage.locator('.certificate-settings-panel[role="alert"]');
   const metrics=()=>qPage.locator('.certificate-sanad-paragraph').first().evaluate(el=>{
    const style=getComputedStyle(el);
    return {gap:parseFloat(style.marginBlockEnd),line:style.lineHeight,font:style.fontSize,text:el.parentElement.textContent};
   });
   const short=await metrics();
   assert.equal(await compact.isChecked(),true,'reset enables automatic fitting');
   await compact.uncheck();
   await Promise.all([qPage.waitForResponse(r=>r.url().includes('certificateDraftFormatting')),qPage.getByRole('button',{name:'حفظ التنسيق'}).click()]);
   assert.equal(qSaved.reduceGaps,false);
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   await qPage.waitForFunction(()=>document.querySelector('.certificate-body-content')?.dataset.sanadAutofitStep>0);
   assert.equal(await compact.isChecked(),false,'explicit draft opt-out survives reload');
   delete qSaved.reduceGaps; // simulate an older saved draft without a preference
   await qPage.waitForTimeout(150);
   assert.deepEqual(await metrics(),short);
   const originalChain=qMock.chain;
   // Rich text uses empty lines at the two section boundaries, with no explicit margins.
   qMock.chain=splitClosing('ابن جماز');
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   const sectionMetrics=()=>qPage.locator('[data-section-gap]').evaluateAll(nodes=>nodes.map(node=>{
    const prev=node.previousElementSibling,next=node.nextElementSibling;
    const mm=node.closest('.print-area').getBoundingClientRect().width/297;
    return {gap:(next.getBoundingClientRect().top-prev.getBoundingClientRect().bottom)/mm,
     type:[prev,next].map(n=>[n.textContent,getComputedStyle(n).fontSize,getComputedStyle(n).lineHeight])};
   }));
   await qPage.locator('[data-section-gap]').first().waitFor({state:'attached'});
   await qPage.evaluate(()=>document.fonts.ready);
   await qPage.waitForTimeout(250);
   assert.equal(await compact.isChecked(),true,'older saved drafts default to fitting');
   const automaticSections=await sectionMetrics();
   await compact.uncheck();
   await warning.waitFor({timeout:3000});
   console.log('SECTION_BASE',(await sectionMetrics()).map(s=>s.gap));
   await warning.waitFor({timeout:3000});
   const beforeSections=await sectionMetrics();
   assert.equal(beforeSections.length,2);
   assert.ok(automaticSections.every((s,i)=>s.gap<beforeSections[i].gap));
   await compact.check();
   await warning.waitFor({state:'hidden',timeout:3000});
   for(const media of ['screen','print']){
    await qPage.emulateMedia({media});
    const closing=await qPage.locator('.certificate-composed-sanad > :last-child').evaluate(el=>{
     const range=document.createRange();range.selectNodeContents(el);
     const text=range.getBoundingClientRect(),box=el.getBoundingClientRect();
     return {text:el.textContent,offset:Math.abs(text.left+text.right-box.left-box.right)/2};
    });
    assert.equal(closing.text,prayer);
    assert.ok(closing.offset<2,'Ibn Jammaz prayer is centered in '+media+' offset '+closing.offset);
    const sections=await sectionMetrics();
    for(const [i,section] of sections.entries()){
     assert.ok(section.gap>=0&&section.gap<beforeSections[i].gap);
     assert.deepEqual(section.type,beforeSections[i].type);
    }
    console.log('SECTION_FIT_PASS',media,sections.map(s=>s.gap));
   }
   await checkPrintPdf(qPage,'section-gaps');
   await Promise.all([qPage.waitForResponse(r=>r.url().includes('certificateDraftFormatting')),qPage.getByRole('button',{name:'حفظ التنسيق'}).click()]);
   assert.ok(qSaved.sectionFitStep>0&&qSaved.sectionFitStep<=10);
   assert.equal(qSaved.sanadAutoFitStep,0);
   assert.equal(qSaved.paragraphFitStep,0);
   qSaved=null;
   await checkDownloadPdf(qPage);
   qMock.chain=Array(15).fill('قرأ الطالب على الشيخ بالسند المتصل.').join('\n\n');
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   assert.equal(await compact.isChecked(),true);
   await compact.uncheck();
   await qPage.getByLabel('المسافة بين الفقرات (pt)').fill('12');
   await warning.waitFor();
   const long=await metrics();
   assert.equal(long.gap,16);
   await compact.check();
   await warning.waitFor({state:'hidden'});
   const fitted=await metrics();
   assert.ok(fitted.gap>0&&fitted.gap<long.gap);
   assert.deepEqual(fitted,{...long,gap:fitted.gap});
   await qPage.emulateMedia({media:'print'});
   assert.deepEqual(await metrics(),fitted);
   await checkPrintPdf(qPage,'compact');
   await checkDownloadPdf(qPage);
   await Promise.all([qPage.waitForResponse(r=>r.url().includes('certificateDraftFormatting')),qPage.getByRole('button',{name:'حفظ التنسيق'}).click()]);
   assert.ok(qSaved.paragraphFitStep>0&&qSaved.paragraphFitStep<=10);
   assert.equal(qSaved.typography.sanad.paragraphSpacing,12);
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel').first().locator('summary').first().click();
   await qPage.waitForFunction(gap=>parseFloat(getComputedStyle(document.querySelector('.certificate-sanad-paragraph')).marginBlockEnd)===gap,fitted.gap);
   assert.equal(await compact.isChecked(),true);
   assert.deepEqual(await metrics(),fitted);
   await compact.uncheck();
   await warning.waitFor();
   assert.deepEqual(await metrics(),long);
   await compact.check();
   await warning.waitFor({state:'hidden'});
   await qPage.route('**/api/workspace/certificatePrintAuthorization',request=>
    request.fulfill({json:{allowed:true,message:''}}));
   await qPage.route('**/api/workspace/finalizeCertificate',request=>{
    const {settings,expectedChain}=request.request().postDataJSON();
    assert.equal(settings.paragraphFitStep,qSaved.paragraphFitStep);
    request.fulfill({json:{chain:expectedChain,heading:qMock.heading,formatting:JSON.stringify({
     headerPosition:'fixed',settings,phrases:[],footerProfile:qMock.footerProfile,issuerDisplayName:qMock.issuerName,printMode:'number'
    })}});
   });
   await qPage.getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
   await qPage.getByRole('alertdialog').getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
   await qPage.getByRole('button',{name:'طباعة',exact:true}).waitFor();
   await qPage.waitForFunction(gap=>parseFloat(getComputedStyle(document.querySelector('.certificate-sanad-paragraph')).marginBlockEnd)===gap,fitted.gap);
   assert.deepEqual(await metrics(),fitted,'new snapshot retains the approved reduction');
   assert.equal(await compact.count(),0);
   console.log('PARAGRAPH_FIT_PASS',long.gap,fitted.gap);
   qMock.chain=originalChain;
   denseQiraat=true;
   await qPage.reload();
   await qPage.locator('.certificate-settings-panel[role="alert"]').waitFor();
   assert.equal(await qPage.getByRole('button',{name:'معاينة PDF بدون اعتماد'}).isDisabled(),true);
   assert.equal(await qPage.locator('.certificate-body-content').evaluate(el=>Number(el.dataset.sanadAutofitStep)),0,'dense sanad is never enlarged or shrunk');
   assert.equal(await qPage.locator('.certificate-qr-code').count(),0);
   assert.equal((await metrics()).gap,0,'unrecoverable overflow remains blocked at zero spacing');
   for(const mode of ['legacy','qr','none','number']){
    await qPage.getByRole('button',{name:mode,exact:true}).click();
    await qPage.locator('.print-area .certificate-footer').waitFor();
    const qr=qPage.locator('.certificate-qr-code');
    const number=qPage.locator('.certificate-registration-number');
    assert.equal(await qr.count(),mode==='legacy'||mode==='qr'?1:0,mode);
    assert.equal(await number.count(),mode==='none'?0:1,mode);
    assert.equal(await qPage.getByRole('button',{name:'حفظ التنسيق'}).count(),0);
   }
   // Exercise the actual finalized-certificate print button, not only page.pdf().
   // Stub the native print dialog so CI remains deterministic and check the page stays alive.
   await qPage.evaluate(()=>{
    window.__asaneedPrintInvocations=0;
    window.print=()=>{window.__asaneedPrintInvocations+=1;};
   });
   const printButton=qPage.getByRole('button',{name:'طباعة',exact:true});
   await printButton.waitFor({state:'visible'});
   await printButton.waitFor({state:'attached'});
   assert.equal(await printButton.isDisabled(),false,'finalized print button must be enabled');
   await printButton.click();
   assert.equal(await qPage.evaluate(()=>window.__asaneedPrintInvocations),1,
    'finalized print button must invoke native printing exactly once');
   assert.equal(qPage.isClosed(),false,'print action must leave certificate page open');
  }finally{await qPage.close();}

  // Exercise the exact reported Ibn Kathir continuation, in both ordinary
  // and rich-flow rendering, with non-default certificate palette colors.
  const prophetPage=await browser.newPage({viewport:{width:1440,height:900}});
  try{
   const passage="وَهَؤُلَاءِ الثَّلَاثَةُ: عُمَرُ بْنُ الْخَطَّابِ، وَأُبَيُّ بْنُ كَعْبٍ، وَزَيْدُ بْنُ ثَابِتٍ j قَرَأُوا عَلَى رَسُولِ الله مُحَمَّدِ بْنِ عَبْدِ الله ﷺ، الآخِذِ عَنْ جِبْرِيلَ n، عَنْ رَبِّ الْعَالَمِينَ b.";
   const readingHeading="برواية قُنبل عن الإمام ابن كثير المكي مِن طَرِيقَيِ الشَّاطِبِيَّةِ وَالتَّيسِيرِ";
   const readingClause="بِرِوَايَةِ قُنْبُلٍ عَنِ الإِمَامِ ابْنِ كَثِيرٍ المَكِّيِّ مِن طَرِيقَيِ الشَّاطِبِيَّةِ وَالتَّيسِيرِ";
   const before='القرآن الكريم كاملاً من حفظه '+readingClause+'، ولما استكمل. عَنِ الشَّيْخِ الاختباريِّ. ';
   const after=' هذا، وأوصيه بتقوى الله.';
   let rich=false,primary='#926e35',lastPreview=null;
   let finalizationRequests=0;
   const secondary='#075f69';
   await prophetPage.route('**/api/workspace/certificateDraftPreview',request=>{
    const formatting=JSON.parse(qMock.formatting);
    formatting.palette={primaryColor:primary,secondaryColor:secondary};
    formatting.appearanceDefaults=false;
    formatting.phrases=rich?[{text:passage,scope:passage,start:0,end:passage.length,font:'KSA Regular',size:9,color:'charcoal',rich:[{text:'عُمَرُ',start:passage.indexOf('عُمَرُ'),end:passage.indexOf('عُمَرُ')+'عُمَرُ'.length,bold:false,color:'default',center:false,indent:0}]}]:[];
    if(rich)formatting.phrases.push({text:before,scope:before,start:0,end:before.length,font:'KSA Regular',size:9,color:'charcoal',rich:[{text:readingClause,start:before.indexOf(readingClause),end:before.indexOf(readingClause)+readingClause.length,bold:false,color:'primary',center:false,indent:0}]});
    const chain='【بيان القراءة:'+readingHeading+'】\n'+before+passage+after;
    lastPreview={...qMock,chain,formatting:JSON.stringify(formatting)};
    request.fulfill({json:lastPreview});
   });
   await prophetPage.route('**/api/workspace/certificatePrintAuthorization',request=>request.fulfill({json:{allowed:true,message:''}}));
   await prophetPage.route('**/api/workspace/finalizeCertificate',request=>{
    finalizationRequests++;
    const input=request.request().postDataJSON();
    assert.equal(input.expectedChain,lastPreview.chain);
    const current=JSON.parse(lastPreview.formatting);
    request.fulfill({json:{chain:lastPreview.chain,heading:readingHeading,formatting:JSON.stringify({sanadEmphasisVersion:1,qiraatFormattingVersion:2,headerPosition:'fixed',footerWidthLinked:true,settings:input.settings,phrases:current.phrases,footerProfile:qMock.footerProfile,issuerDisplayName:qMock.issuerName,printMode:'number'})}});
   });
   const rgb=hex=>'rgb('+[1,3,5].map(n=>parseInt(hex.slice(n,n+2),16)).join(', ')+')';
   for(const useRich of [false,true]){
    rich=useRich;primary=rich?'#783a5a':'#926e35';
    const ready=prophetPage.waitForResponse(r=>r.url().includes('/api/workspace/certificateDraftPreview')&&r.status()===200);
    await prophetPage.goto(qiraatUrl);
    await installFixtureFrame(prophetPage);
    await ready;
    await prophetPage.evaluate(()=>document.fonts.ready);
    await prophetPage.waitForFunction(expected=>{
     const nodes=[...document.querySelectorAll('.certificate-draft-prophet-color .certificate-prophet-chain')];
     return nodes.length>0&&nodes.every(n=>getComputedStyle(n).color===expected);
    },rgb(primary));
    for(const media of ['screen','print']){
     await prophetPage.emulateMedia({media});
     const result=await prophetPage.evaluate(()=>{
      const roots=[...document.querySelectorAll('.certificate-draft-prophet-color .certificate-prophet-chain')];
      const text=[],ordinary=[],symbols=[];
      for(const root of roots){
       const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
       while(walker.nextNode()){
        const node=walker.currentNode,element=node.parentElement;
        text.push(node.textContent);
        if(!node.textContent.trim())continue;
        const style=getComputedStyle(element);
        const item={text:node.textContent,color:style.color,weight:style.fontWeight,font:style.fontFamily};
        (element.closest('.certificate-symbol,.certificate-salawat')?symbols:ordinary).push(item);
       }
      }
      return {text:text.join(''),ordinary,symbols};
     });
     assert.ok(result.text.startsWith('وَهَؤُلَاءِ الثَّلَاثَةُ'),JSON.stringify(result));
     assert.ok(result.text.includes('عَنْ رَبِّ الْعَالَمِينَ'),JSON.stringify(result));
     assert.ok(!result.text.includes('الاختباري')&&!result.text.includes('وأوصيه'),'adjacent text is outside the prophet continuation');
     assert.ok(result.ordinary.length>0&&result.ordinary.every(n=>n.color===rgb(primary)&&n.weight==='700'&&n.font.includes('Sakkal Kitab')),JSON.stringify(result));
     assert.ok(result.symbols.length>=4&&result.symbols.every(n=>n.color===rgb(secondary)),JSON.stringify(result));
     const clause=await prophetPage.evaluate(()=>{const roots=[...document.querySelectorAll('.certificate-reading-clause')];const runs=roots.flatMap(root=>[root,...root.querySelectorAll('span')]).filter(n=>n.textContent.trim()).map(n=>{const style=getComputedStyle(n);return {color:style.color,weight:style.fontWeight,font:style.fontFamily}});return {text:roots.map(n=>n.textContent).join(''),runs}});
     const shapedText=t=>t.normalize('NFKC').replace(/ـ/gu,'');assert.equal(shapedText(clause.text),shapedText(readingClause));assert.ok(clause.runs.length&&clause.runs.every(n=>n.color===rgb(secondary)&&n.weight==='700'&&n.font.includes('Sakkal Kitab')),JSON.stringify(clause));
     console.log('READING_CLAUSE_BROWSER_PASS',JSON.stringify({rich,media,secondary,runs:clause.runs.length}));
     console.log('PROPHET_COLOR_PASS',JSON.stringify({rich,media,primary,secondary,ordinaryRuns:result.ordinary.length,symbolRuns:result.symbols.length}));
    }
    await prophetPage.emulateMedia({media:'screen'});
    const out=process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS;
    if(out)await prophetPage.locator('.print-area').screenshot({path:out+'/certificate-prophet-'+(rich?'rich':'plain')+'.png'});
    const colors=()=>prophetPage.evaluate(()=>{
     const inspect=selector=>[...document.querySelectorAll(selector)].map(n=>{
      const style=getComputedStyle(n);return {text:n.textContent,color:style.color,weight:style.fontWeight,font:style.fontFamily};
     });
     return {reading:inspect('.certificate-reading-clause'),prophet:inspect('.certificate-draft-prophet-color .certificate-prophet-chain')};
    });
    const draftColors=await colors();
    const fitMetrics=()=>prophetPage.evaluate(()=>{const body=document.querySelector('.certificate-body-content'),sanad=document.querySelector('.certificate-composed-sanad'),footer=document.querySelector('.certificate-footer'),p=document.querySelector('.print-area');return {step:Number(body.dataset.sanadAutofitStep),font:parseFloat(getComputedStyle(sanad).fontSize),line:parseFloat(getComputedStyle(sanad).lineHeight),gap:(footer.getBoundingClientRect().top-body.getBoundingClientRect().bottom)/(p.getBoundingClientRect().width/297),text:sanad.textContent,footerY:(footer.getBoundingClientRect().bottom-p.getBoundingClientRect().top)/(p.getBoundingClientRect().width/297)};});
    await prophetPage.waitForFunction(()=>Number(document.querySelector('.certificate-body-content')?.dataset.sanadAutofitStep)>0);
    const draftFit=await fitMetrics();
    const baseGap=await prophetPage.evaluate(()=>{const b=document.querySelector('.certificate-body-content'),f=document.querySelector('.certificate-footer'),p=document.querySelector('.print-area'),font=b.style.getPropertyValue('--sanad-auto-font'),line=b.style.getPropertyValue('--sanad-auto-line');b.style.setProperty('--sanad-auto-font','1');b.style.setProperty('--sanad-auto-line','1');const gap=(f.getBoundingClientRect().top-b.getBoundingClientRect().bottom)/(p.getBoundingClientRect().width/297);b.style.setProperty('--sanad-auto-font',font);b.style.setProperty('--sanad-auto-line',line);return gap;});
    assert.ok(draftFit.gap<baseGap,'auto-fit reduces whitespace without moving the footer');
    assert.ok(draftFit.step>0&&draftFit.step<=10&&draftFit.gap>=5,'short sanad enlarges within safety gap');
    assert.ok(draftFit.font>9.5*96/72&&draftFit.line>16*96/72,'short sanad increases both font and line spacing');
    assert.equal(await prophetPage.locator('.certificate-fixed-content .certificate-modern-footer').count(),1,'draft enables safe footer layout');
    const approve=prophetPage.getByRole('button',{name:'اعتماد نهائي',exact:true});
    await approve.waitFor();
    await prophetPage.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='اعتماد نهائي'&&!b.disabled));
    await approve.click();
    await prophetPage.getByRole('alertdialog').getByRole('button',{name:'اعتماد نهائي',exact:true}).click();
    await prophetPage.getByRole('button',{name:'طباعة',exact:true}).waitFor();
    await prophetPage.waitForFunction(expected=>{
     const nodes=[...document.querySelectorAll('.certificate-draft-prophet-color .certificate-prophet-chain')];return nodes.length>0&&nodes.every(n=>getComputedStyle(n).color===expected);
    },rgb(primary));
    assert.deepEqual(await colors(),draftColors,'final approval retains exact reading/Prophet text and styles');
    await prophetPage.waitForFunction(step=>Number(document.querySelector('.certificate-body-content')?.dataset.sanadAutofitStep)===step,draftFit.step);
    const finalFit=await fitMetrics();
    for(const key of ['step','font','line','text'])assert.equal(finalFit[key],draftFit[key],'final snapshot freezes '+key);
    assert.ok(Math.abs(finalFit.footerY-draftFit.footerY)<1,'issuer footer remains pinned');
    console.log('SANAD_AUTO_FIT_PASS',JSON.stringify({step:finalFit.step,font:finalFit.font,line:finalFit.line,gap:finalFit.gap}));
    assert.equal(await prophetPage.locator('.certificate-fixed-content .certificate-modern-footer').count(),1,'new final snapshot retains safe footer layout');
    assert.equal(finalizationRequests,useRich?2:1);
    console.log('FINAL_EMPHASIS_PASS',JSON.stringify({rich,primary,secondary}));
    await prophetPage.getByRole('button',{name:'legacy',exact:true}).click();
    await prophetPage.locator('.print-area').waitFor();
    assert.equal(await prophetPage.locator('.certificate-reading-clause').count(),0,'older snapshots do not opt into new reading rule');
    assert.equal(await prophetPage.locator('.certificate-draft-prophet-color').count(),0,'older snapshots do not opt into new Prophet override');
    await prophetPage.getByRole('button',{name:'legacy-fixed',exact:true}).click();
    const historicalFooter=prophetPage.locator('.certificate-fixed-content .certificate-footer');
    await historicalFooter.waitFor();
    assert.equal(await historicalFooter.evaluate(el=>el.classList.contains('certificate-modern-footer')),false,'older fixed-layout snapshots retain original footer');
    assert.ok(Math.abs(await historicalFooter.evaluate(el=>el.offsetHeight)-32*96/25.4)<1,'older fixed-layout footer stays 32mm');
    assert.equal(await prophetPage.locator('.certificate-body-content').evaluate(el=>Number(el.dataset.sanadAutofitStep||0)),0,'historical snapshot remains unscaled');
    console.log('HISTORICAL_FOOTER_PASS');
    await prophetPage.getByRole('button',{name:'corrected',exact:true}).click();
    await prophetPage.locator('.certificate-qiraat-v2').waitFor();
    await prophetPage.waitForFunction(()=>Number(document.querySelector('.certificate-body-content')?.dataset.sanadAutofitStep)>0);
    assert.equal(await prophetPage.locator('.certificate-sanad-paragraph').first().evaluate(el=>getComputedStyle(el).textAlignLast),'right');
    assert.equal(await prophetPage.getByRole('button',{name:'اعتماد نهائي',exact:true}).count(),0,'corrected issued render is not a draft');
    console.log('CORRECTED_ISSUED_RENDER_PASS');
   }
  }finally{await prophetPage.close();}

  // Actual bulk UI and certificate renderer; all endpoint responses are synthetic.
  const batchPage=await browser.newPage({viewport:{width:1024,height:768}});
  try{
   const ids=['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3'];
   const readings=['برواية حفص عن الإمام عاصم من طريق الشاطبية والتيسير','برواية قنبل عن الإمام ابن كثير المكي من طريق الشاطبية والتيسير','برواية حفص عن الإمام عاصم من طريق المصباح'];
   const records=ids.map((id,i)=>({id,studentId:'student-'+(i%2),studentName:i%2?'عمر الاختباري':'محمد الاختباري',completionDate:'2026-11-09',hijriDayOffset:0,sanadId:'synthetic-'+i,qiraahName:readings[i],notes:'',certificateNumber:i+1,registrationNumber:'2609-0'+(i+1)+'10',issuerKey:'user:synthetic',qariId:i===1?'ibnkathir':'asim',rawi:i===1?'قنبل':'حفص',publicationStatus:'draft',shaykhId:'synthetic',shaykhName:'الشيخ الاختباري',additionalShaykh:'',snapshotChain:'',snapshotHeading:'',snapshotFormatting:''}));
   let unsafeBatch=true;
   const makePreview=id=>{const i=ids.indexOf(id);assert.ok(i>=0);const preview={...qMock,heading:readings[i],chain:'【بيان القراءة:'+readings[i]+'】\nالحمد لله رب العالمين، فقد قرأ عليَّ '+records[i].studentName+' القرآن الكريم كاملاً '+readings[i]+'، فأجزته بالسند المتصل. وَهَذَانِ قرآ عَلَى رَسُولِ اللهِ ﷺ عَنْ جِبْرِيلَ عَنْ رَبِّ الْعَالَمِينَ b.'};
    // First prove that a genuinely oversized footer and a long sanad both
    // remain blocked; then use the original three valid synthetic records.
    if(unsafeBatch&&i===0)preview.footerProfile={...preview.footerProfile,scientificQualification:Array(180).fill('معلومات المجيز الاختبارية').join(' ')};
    if(unsafeBatch&&i===1)preview.chain+='\n'+Array(120).fill('عَنِ الشَّيْخِ الاختباريِّ بِالسَّنَدِ المُتَّصِلِ.').join(' ');
    if(i===2){
     preview.chain=splitClosing('قالون');
     preview.formatting=JSON.stringify({...JSON.parse(preview.formatting),hasConclusion:true,phrases:[{text:'مقدمة الاختبار',scope:'مقدمة الاختبار',start:0,end:14,font:'KSA Regular',size:9,color:'charcoal',rich:[]}]});
    }
    return preview;
   };
   let approvals=0,listed=0;
   let revision='a'.repeat(64);
   const reads=[0,0,0];
   let changePreview=false;
   await batchPage.route('**/api/workspace/**',async route=>{
    const endpoint=route.request().url().split('/').at(-1);const input=route.request().postDataJSON();
    if(endpoint==='getDashboard'){listed++;const page=input.listPage.page;return route.fulfill({json:{certificates:page===0?records.slice(0,2):records.slice(2),certificatePage:{page,pages:2,totalCertificates:3,years:[],students:[]},asaneed:[],isAdmin:false,shaykhs:[],issuers:[]}});}
    if(endpoint==='certificateDraftPreview'){
     const i=ids.indexOf(input.certificateId);
     if(i<0)return route.fulfill({json:qMock});
     const preview=makePreview(input.certificateId);
     reads[i]++;
     if(changePreview&&i===1&&reads[i]%2===0)preview.issuerName+=' (تعديل)';
     return route.fulfill({json:preview});
    }
    if(endpoint==='certificatePrintAuthorization')return route.fulfill({json:{allowed:true,message:''}});
    if(endpoint==='certificateBatch'){
     if(input.action==='revision')return route.fulfill({json:{revision}});
     approvals++;assert.deepEqual(input.items.map(item=>item.certificateId),ids);assert.equal(input.revision,revision);assert.equal(input.items.length,3);
     for(const item of input.items){const r=records.find(c=>c.id===item.certificateId);const preview=makePreview(r.id);assert.equal(item.expectedChain,preview.chain);assert.match(item.expectedPreview,/^[0-9a-f]{64}$/);assert.equal(item.settings.paragraphFitStep,0);
      if(r.id===ids[2]){
       assert.ok(item.settings.sectionFitStep>0,'bulk draft automatically reduces section gaps');
       assert.equal(item.settings.sanadAutoFitStep,0);
      }else assert.ok(item.settings.sanadAutoFitStep>0&&item.settings.sanadAutoFitStep<=10,'batch freezes auto-fit');r.publicationStatus='final';r.snapshotChain=preview.chain;r.snapshotHeading=preview.heading;r.snapshotFormatting=JSON.stringify({sanadEmphasisVersion:1,headerPosition:'fixed',footerWidthLinked:true,settings:item.settings,hasConclusion:JSON.parse(preview.formatting).hasConclusion,phrases:JSON.parse(preview.formatting).phrases,footerProfile:preview.footerProfile,issuerDisplayName:preview.issuerName,printMode:'number'});}
     return route.fulfill({json:{finalized:ids}});
    }
    throw Error('Unexpected fixture endpoint '+endpoint);
   });
   const mask='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><rect x="2" y="2" width="96" height="36" fill="none" stroke="black" stroke-width="2"/><path d="M10 20H90" stroke="black"/></svg>';
   await batchPage.route('**/svg/**',route=>route.fulfill({contentType:'image/svg+xml',body:mask}));
   const fontRoot=require('node:path').join(require('node:path').dirname(require.resolve('@fontsource/amiri/package.json')),'files');
   await batchPage.route('**/bulk-test-font-*',route=>{const weight=route.request().url().endsWith('700')?700:400;return route.fulfill({contentType:'font/woff2',body:fs.readFileSync(require('node:path').join(fontRoot,'amiri-arabic-'+weight+'-normal.woff2'))});});
   await batchPage.goto(qiraatUrl);
   const fontCss=['KSA Regular','Sakkal Kitab','Majalla','Bahij Muna','DigitalKhattV2','QCF2','KFGQPC Symbols'].flatMap(f=>[400,700].map(w=>'@font-face{font-family:"'+f+'";font-weight:'+w+';src:url("/bulk-test-font-'+w+'") format("woff2")}')).join('');
   await batchPage.addStyleTag({content:fontCss+'.certificate-ornament,.certificate-basmalah-svg,.certificate-ijazah-svg,.certificate-reading-svg-piece{mask-image:url("/svg/bulk-fixture.svg") !important;-webkit-mask-image:url("/svg/bulk-fixture.svg") !important}'});
   await batchPage.getByRole('button',{name:'bulk fixture'}).click();
   await batchPage.getByRole('button',{name:'اختيار جميع النتائج الظاهرة'}).click();
   const checkedRow=batchPage.locator('input.bulk-check:checked').first();
   assert.match(await checkedRow.evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/);
   const preflight=batchPage.getByRole('button',{name:/فحص جاهزية الطباعة|إعادة فحص الشهادات/});
   const approval=batchPage.getByRole('button',{name:'اعتماد نهائي جماعي',exact:true});
   await preflight.click();
   await batchPage.waitForFunction(()=>document.querySelector('section[dir="rtl"] > [role="alert"]')&&[...document.querySelectorAll('button')].some(b=>b.textContent.includes('إعادة فحص الشهادات')&&!b.disabled),{},{timeout:150000});
   assert.equal(await approval.count(),0,'an unsafe footer or sanad must prevent batch approval');
   assert.equal(approvals,0);
   assert.equal(await batchPage.getByText('محتوى الشهادة يتجاوز المساحة الآمنة للطباعة',{exact:true}).count(),2,
     'oversized footer and dense sanad independently rejected');
   assert.equal(await batchPage.getByText('جاهزة للطباعة',{exact:true}).count(),1);
   console.log('BULK_OVERFLOW_GUARD_PASS oversized footer and dense sanad rejected');
   unsafeBatch=false;
   const passedReads=reads[2];
   changePreview=true;reads[1]=0;
   await preflight.click();
   await batchPage.getByText('تغيرت المعاينة؛ أعد الفحص',{exact:true}).waitFor();
   assert.equal(reads[2],passedReads,'successful draft was not fetched again');
   assert.equal(await approval.count(),0);
   const firstReads=reads[0];
   revision='b'.repeat(64);
   await preflight.click();
   await batchPage.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.includes('إعادة فحص الشهادات')&&!b.disabled));
   assert.ok(reads[0]>firstReads&&reads[2]>passedReads,'new revision invalidates cached results');
   assert.equal(await approval.count(),0);
   changePreview=false;
   // A minimized browser stops animation callbacks while timers still run.
   await batchPage.evaluate(()=>{
    window.savedRAF=window.requestAnimationFrame;
    window.requestAnimationFrame=()=>0;
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
   });
   const previous=[...reads];
   await preflight.evaluate(el=>el.click());
   await batchPage.locator('.bulk-progress-track').waitFor({state:'attached'});
   const bar=await batchPage.locator('.bulk-progress-track').evaluate(el=>[el.getAttribute('aria-valuemax'),getComputedStyle(el.firstElementChild).backgroundImage]);
   assert.equal(bar[0],'3');assert.match(bar[1],/linear-gradient/);
   await batchPage.waitForFunction(()=>document.querySelector('section[dir="rtl"] > [role="alert"]')||[...document.querySelectorAll('button')].some(b=>b.textContent==='اعتماد نهائي جماعي'),{},{polling:100,timeout:30000});
   assert.equal(await approval.count(),1,'Batch preflight: '+await batchPage.locator('section[dir="rtl"]').first().innerText());
   await batchPage.evaluate(()=>{window.requestAnimationFrame=window.savedRAF;delete document.hidden;});
   assert.equal(reads[0],previous[0]);assert.equal(reads[2],previous[2]);
   assert.ok(reads[1]>=previous[1]+2,'only the failed draft is mounted and compared again');
   console.log('BULK_RETRY_PASS preserved successful checks, blocked changed preview and invalidated stale revision');
   const review=batchPage.locator('.bulk-pages img');
   await review.waitFor();
   assert.ok(await review.evaluate(async el=>{await el.decode();return el.naturalWidth>2000;}));
   const firstPage=await review.getAttribute('src');
   await batchPage.getByRole('button',{name:'التالي',exact:true}).click();
   assert.ok(firstPage!==await review.getAttribute('src'));
   await batchPage.getByLabel('صفحة المعاينة').selectOption('2');
   assert.equal(await review.getAttribute('alt'),'معاينة المسودة 3 من 3');
   assert.equal(await batchPage.getByRole('button',{name:'التالي',exact:true}).isDisabled(),true);
   assert.match(await batchPage.getByText('فتح المعاينة في تبويب جديد').getAttribute('href'),/^blob:/);
   const [draftDownload]=await Promise.all([batchPage.waitForEvent('download'),batchPage.getByText('تنزيل معاينة PDF').click()]);
   const draftPdf=await PDFDocument.load(fs.readFileSync(await draftDownload.path()));
   assert.equal(draftPdf.getPageCount(),3);
   for(const page of draftPdf.getPages())assert.ok(Math.abs(page.getWidth()-841.89)<1&&Math.abs(page.getHeight()-595.28)<1);
   assert.equal((await batchPage.locator('.bulk-confirm input').boundingBox()).width,18);
   assert.ok(await approval.isDisabled());assert.equal(approvals,0);
   await batchPage.getByText('أؤكد اعتماد 3 شهادة نهائيًا').click();
   await approval.click();
   await batchPage.getByRole('button',{name:'PDF موحد',exact:true}).waitFor();
   await batchPage.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent==='PDF موحد'&&!b.disabled),{},{timeout:30000});
   assert.equal(approvals,1);assert.ok(listed>=4);
   await batchPage.evaluate(prayer=>{
    window.closingObserver=new MutationObserver(()=>{
     const el=document.querySelector('.certificate-composed-sanad > :last-child');
     if(el?.textContent===prayer&&el.offsetWidth)window.bulkPrayerAlignment=getComputedStyle(el).textAlignLast;
    });
    window.closingObserver.observe(document.body,{subtree:true,childList:true,attributes:true});
   },prayer);
   await batchPage.getByRole('button',{name:'PDF موحد',exact:true}).click();
   const downloadButton=batchPage.getByRole('button',{name:'تنزيل الملف',exact:true});
   await batchPage.waitForFunction(()=>document.querySelector('section[dir="rtl"] > [role="alert"]')||[...document.querySelectorAll('button')].some(b=>b.textContent==='تنزيل الملف'),{},{timeout:150000});
   assert.equal(await downloadButton.count(),1,'Batch export: '+await batchPage.locator('section[dir="rtl"]').first().innerText());
   const [download]=await Promise.all([batchPage.waitForEvent('download'),downloadButton.click()]);
   assert.equal(await batchPage.evaluate(()=>{window.closingObserver.disconnect();return window.bulkPrayerAlignment;}),'center','Qalun closing prayer centered during bulk PDF capture');
   const combinedBytes=fs.readFileSync(await download.path());const combined=await PDFDocument.load(combinedBytes);
   assert.equal(combined.getPageCount(),3);for(const page of combined.getPages()){assert.ok(Math.abs(page.getWidth()-841.89)<2&&Math.abs(page.getHeight()-595.28)<2);}
   assert.ok(combinedBytes.length>50000,'actual rendered content, not placeholder pixel packaging');
   await batchPage.evaluate(()=>{Object.defineProperty(navigator,'userAgent',{configurable:true,value:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'});Object.defineProperty(navigator,'platform',{configurable:true,value:'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{configurable:true,value:5});Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files.length===1});Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{window.__bulkShared={name:files[0].name,size:files[0].size};}});});
   await batchPage.getByRole('button',{name:'حفظ أو مشاركة الملف'}).click();
   await batchPage.waitForFunction(()=>window.__bulkShared?.name==='asaneed-certificates.pdf');
   assert.equal(await batchPage.evaluate(()=>window.__bulkShared.size),combinedBytes.length);
   await batchPage.getByRole('button',{name:'ملفات PDF منفصلة (ZIP)'}).click();
   await downloadButton.waitFor({timeout:180000});
   const [zipDownload]=await Promise.all([batchPage.waitForEvent('download'),downloadButton.click()]);
   const zip=fs.readFileSync(await zipDownload.path());assert.equal(zip.readUInt32LE(0),0x04034b50);assert.equal(zip.readUInt16LE(zip.length-12),3);
   const out=process.env.ASANEED_CERTIFICATE_REVIEW_SCREENSHOTS;if(out)fs.writeFileSync(out+'/certificate-bulk-actual-render.pdf',combinedBytes);
   console.log('BULK_BROWSER_PASS actual 3 certificate render/approval UI, A4 PDF/ZIP and emulated iPad save/share');
  }finally{await batchPage.close();}
  console.log('PASS PDF viewer matn and qiraat SVG title, mujeez footer, draft save/reset and responsive print');
 }finally{
  if(browser)await browser.close().catch(()=>{});
  if(server?.pid)try{if(process.platform==='win32')server.kill();else process.kill(-server.pid,'SIGTERM');}catch{}
  fs.rmSync(temp,{recursive:true,force:true});
  fs.rmSync(qiraatDir,{recursive:true,force:true});
 }
})().catch(err=>{console.error(err);process.exitCode=1;});
