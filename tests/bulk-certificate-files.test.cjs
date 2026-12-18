const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const {PDFDocument}=require('pdf-lib');
(async()=>{
 const file=path.resolve('legacy/lib/bulkCertificateFiles.ts'),swc=require('next/dist/build/swc');await swc.loadBindings();
 const {code}=await swc.transform(fs.readFileSync(file,'utf8'),{filename:file,jsc:{parser:{syntax:'typescript'}},module:{type:'commonjs'}});
 const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;mod._compile(code,file);
 const {addA4Page,makePdfZip,safePdfName,previewDigest}=mod.exports;
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p3sAAAAASUVORK5CYII=';
 const combined=await PDFDocument.create(),files=[];
 for(let i=0;i<43;i++){const pdf=await PDFDocument.create();await addA4Page(combined,png);await addA4Page(pdf,png);files.push({name:safePdfName('طالب/رواية '+i,'test-'+i,false),bytes:await pdf.save()});}
 const result=await PDFDocument.load(await combined.save());assert.equal(result.getPageCount(),43);for(const page of result.getPages()){assert.ok(Math.abs(page.getWidth()-841.89)<.01);assert.ok(Math.abs(page.getHeight()-595.28)<.01);}
 const zip=makePdfZip(files),view=new DataView(zip.buffer);assert.equal(view.getUint32(0,true),0x04034b50);assert.equal(view.getUint32(zip.length-22,true),0x06054b50);assert.equal(view.getUint16(zip.length-12,true),43);let offset=0;
 for(const f of files){assert.equal(view.getUint32(offset,true),0x04034b50);const n=view.getUint16(offset+26,true),size=view.getUint32(offset+18,true);assert.equal(new TextDecoder().decode(zip.slice(offset+30,offset+30+n)),f.name);assert.deepEqual(zip.slice(offset+30+n,offset+30+n+size),f.bytes);offset+=30+n+size;}
 assert.equal(view.getUint32(offset,true),0x02014b50);assert.throws(()=>makePdfZip([files[0],files[0]]),/Duplicate/);assert.ok(!files.some(f=>f.name.includes('/')));
 assert.equal(await previewDigest({a:1,b:{x:2,y:3}}),await previewDigest({b:{y:3,x:2},a:1}));assert.notEqual(await previewDigest({a:1}),await previewDigest({a:2}));
 console.log('BULK_EXPORT_PASS 43 A4 pages and 43 UTF-8 named PDFs in ZIP');
})().catch(e=>{console.error(e);process.exitCode=1;});
