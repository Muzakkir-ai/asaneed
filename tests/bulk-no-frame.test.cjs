const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:process.env.TEST_BROWSER||'chrome'});
 try{
  const page=await browser.newPage();
  await page.setContent('<div dir="rtl" style="width:300px;height:200px;background:#006655;color:white">شهادة</div>');
  await page.addScriptTag({path:'node_modules/html-to-image/dist/html-to-image.js'});
  const swc=require('next/dist/build/swc');await swc.loadBindings();
  const {code}=await swc.transform(fs.readFileSync('legacy/lib/bulkCertificateFiles.ts','utf8'),{jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});
  await page.addScriptTag({content:'var exports={},require=x=>x==="html-to-image"?window.htmlToImage:{};'+code});
  const result=await page.evaluate(async()=>{
   window.requestAnimationFrame=()=>{throw Error('paint frame requested')};
   const png=await exports.captureBulkPage(document.querySelector('div'));
   const img=new Image();img.src=png;await img.decode();
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
   ctx.drawImage(img,0,0);
   return [img.width,img.height,...ctx.getImageData(4,4,1,1).data];
  });
  assert.deepEqual(result,[1200,800,0,102,85,255]);
  console.log('PASS 4x PNG without a paint frame');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
