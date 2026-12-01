const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{const route=path.resolve('app/sanad-review'),out=path.resolve(process.env.EDITOR_ARTIFACT_DIR||'.vercel/sanad-browser');if(fs.existsSync(route))throw Error('Fixture route already exists');
 const generated=['AGENTS.md','next-env.d.ts','app/studio/studio.css'].map(file=>({file,content:fs.readFileSync(file)}));fs.mkdirSync(route);fs.copyFileSync('tests/fixtures/sanad-library-review.tsx',path.join(route,'page.tsx'));const mobileRoute=path.join(route,'mobile');fs.mkdirSync(mobileRoute);fs.writeFileSync(path.join(mobileRoute,'page.tsx'),"'use client';\nimport AdditionalShaykhsPage from '../../../legacy/components/AdditionalShaykhsPage';\nimport '../../studio/studio.css';\nexport default function MobileInsertionReview(){return <div dir=\"rtl\" className=\"zite-app min-h-screen bg-background text-foreground\"><main className=\"mx-auto max-w-5xl p-2\"><AdditionalShaykhsPage onSaved={()=>{}}/></main></div>;}\n");fs.mkdirSync(out,{recursive:true});let server,browser;
 try{execFileSync(process.execPath,['scripts/build-studio.cjs']);server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3106'],{stdio:'pipe',windowsHide:true,detached:process.platform!=='win32'});let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);let ready=false;for(let n=0;n<120;n++){try{if((await fetch('http://127.0.0.1:3106/sanad-review',{signal:AbortSignal.timeout(3000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}if(!ready)throw Error(log);
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],writes=[];page.on('pageerror',e=>errors.push(e.message));
 const section=(kind,i)=>({id:`00000000-0000-4000-8000-00000000000${i}`,title:kind+' معتمد',body:'عن أَحْمَدُ صاحب الرواية، عن الإمام صاحب القراءة، عن الصحابي، عن النبي ﷺ.',continuation:{version:1,kind,qariId:'nafi',rawi:'قالون',variant:'',status:'approved'}});
 let admin=true;let auditRequests=0;const consistency={routes:[{id:'route-a',kind:'route',label:'طريق تجريبي',status:'review',pathsChecked:1,pathsMatched:0,issues:[{code:'name-not-found',severity:'review',message:'لم يُعثر على الاسم',personName:'راوٍ تجريبي'}]}],linked:[{id:'saved-a',kind:'holding',label:'قالون',status:'consistent',pathsChecked:1,pathsMatched:1,issues:[{code:'snapshot-revision',severity:'info',message:'نسخة محفوظة'}]}],unlinked:2};const source={id:'00000000-0000-4000-8000-000000000009',title:'CHAIN:nafi:قالون',body:'نص سابق، عن أَحْمَدُ صاحب الرواية، عن الإمام صاحب القراءة، نهاية محفوظة.'};const sections=[section('rawi',1),section('qari',2),section('prophet',3),source];
 const lib={canManage:true,people:[{id:'author',name:'صاحب الكتاب',display_name:'',archived:false}],books:[{id:'book',title:'كتاب تجريبي',author_id:'author',archived:false}],chains:[{id:'parent',book_id:'book',kind:'book',title:'سند الكتاب',archived:false,branches:[[]],continuation:''}],suggestions:[],continuations:{'nafi|قالون':sections.slice(0,3).map(s=>s.body).join(' ')},continuationSections:sections,prefixContinuations:[]};
 await page.route('**/api/sanad-library*',async r=>{if(r.request().method()==='POST'){const body=r.request().postDataJSON();writes.push(body);await r.fulfill({json:{id:'saved'}});}else {const compare=new URL(r.request().url()).searchParams.get('compare')==='1';if(compare)auditRequests++;await r.fulfill({json:{admin,sections:admin?sections:sections.slice(0,3),comparisons:[],consistency:admin&&compare?consistency:undefined}});}});await page.route('**/api/book-builder',r=>r.fulfill({json:{...lib,canManage:admin}}));await page.route('**/api/workspace/sanadSections',r=>r.fulfill({json:{sections:[{id:'wording',title:'مقدمة محفوظة',body:'نص مقدمة للعرض فقط',sectionType:'introduction',ownerId:'',sortOrder:0,parentId:'',formatting:''}]}}));await page.route('**/api/workspace/mutoonTemplates',r=>r.fulfill({json:{templates:[]}}));await page.goto('http://127.0.0.1:3106/sanad-review');await page.addStyleTag({content:'nextjs-portal{display:none}'});
 for(const name of ['تتمات الروايات','أسانيد الأئمة','الصحابة والنبي ﷺ','نصوص الإجازة'])assert.ok(await page.getByRole('button',{name:new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).isVisible());
 await page.evaluate(()=>document.documentElement.classList.add('dark'));await page.waitForFunction(()=>{const b=document.querySelector('button[aria-controls]');return Number(getComputedStyle(b).color.match(/[0-9.]+/g)[0])>180&&Number(getComputedStyle(b).backgroundColor.match(/[0-9.]+/g)[0])<80;});const contrast=await page.getByRole('button',{name:/تتمات الروايات/}).evaluate(el=>{const luminance=s=>s.match(/[0-9.]+/g).slice(0,3).map(Number).map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);const a=luminance(getComputedStyle(el).color),b=luminance(getComputedStyle(el).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert.ok(contrast>=4.5,'dark card title meets text contrast');await page.screenshot({path:path.join(out,'shared-sanad-cards-dark.png'),fullPage:true,animations:'disabled'});await page.evaluate(()=>document.documentElement.classList.remove('dark'));
 for(const width of [1280,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(out,`shared-sanad-cards-${width}.png`),fullPage:true});}
 const comparison=page.getByText('مقارنة الأسانيد ومراجعة التوحيد',{exact:true});await comparison.waitFor();await comparison.click();
 const audit=page.getByRole('region',{name:'فحص اتساق الأسانيد'});await audit.waitFor();
 await audit.getByText('طريق تجريبي · يحتاج مراجعة',{exact:true}).click();
 assert.ok(await audit.getByText('راوٍ تجريبي',{exact:true}).isVisible());
 assert.ok(await audit.locator('[data-consistency-category="names"]').isVisible());
 await audit.getByLabel('نوع الملاحظة').selectOption('snapshots');
 assert.ok(await audit.getByText('لا نتائج لهذا الاختيار.',{exact:true}).isVisible());
 await audit.getByLabel('نوع الملاحظة').selectOption('names');
 await audit.getByText('طريق تجريبي · يحتاج مراجعة',{exact:true}).click();
 assert.ok(await audit.locator('[data-consistency-code="name-not-found"]').isVisible());
 for(const width of [1280,390,320]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'audit fits '+width);await page.screenshot({path:path.join(out,'audit-'+width+'.png'),fullPage:true});}
 
 await audit.getByRole('button',{name:/النصوص المرتبطة/}).click();
 await audit.getByText('قالون · لا تعارض مكتشف',{exact:true}).click();
 assert.ok(await audit.locator('[data-consistency-code="snapshot-revision"]').isVisible());assert.ok(await audit.locator('[data-consistency-category="snapshots"]').isVisible());assert.equal(await audit.getByLabel('نوع الملاحظة').inputValue(),'all');
 const previous=auditRequests;await Promise.all([page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes('/api/sanad-library?compare=1')),audit.getByRole('button',{name:'إعادة الفحص'}).click()]);
 assert.equal(auditRequests,previous+1);assert.equal(writes.length,0,'automatic report is read-only');
 await comparison.click();
 await page.getByRole('button',{name:/تتمات الروايات/}).click();await page.getByText('المصادر الأصلية — للقراءة والمراجعة',{exact:true}).click();const original=page.getByLabel('النص الأصلي للمراجعة');assert.equal(await original.getAttribute('readonly'),'');await original.evaluate(el=>{el.focus();const a=el.value.indexOf('عن أَحْمَدُ');el.setSelectionRange(a,el.value.indexOf('، نهاية'));});await page.getByRole('button',{name:'إنشاء تتمة من الاختيار',exact:true}).click();const box=page.getByRole('textbox',{name:'نص التتمة',exact:true});await box.click();await page.keyboard.press('Control+End');await page.keyboard.insertText(' بَارَكَ اللّٰهُ');await page.getByRole('button',{name:'حفظ التتمة',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[contenteditable="true"]'));assert.equal(writes.length,1);assert.ok(writes[0].record.body.includes('بَارَكَ اللّٰهُ'));assert.equal(writes[0].record.status,'draft');assert.equal(source.body,'نص سابق، عن أَحْمَدُ صاحب الرواية، عن الإمام صاحب القراءة، نهاية محفوظة.');
 await page.getByText('مكتبة الكتب والطرق',{exact:true}).click();await page.getByLabel('اختيار كتاب').selectOption('book');await page.getByRole('button',{name:'إضافة طريق جديد',exact:true}).click();assert.ok(await page.getByText('التتمة المشتركة المعتمدة',{exact:true}).isVisible());assert.equal(await page.getByLabel('نص الاستثناء',{exact:true}).count(),0,'no normal free-text route continuation');await page.screenshot({path:path.join(out,'route-approved-continuation-mobile.png'),fullPage:true});
 admin=false;await page.reload();assert.equal(await page.getByRole('region',{name:'فحص اتساق الأسانيد'}).count(),0,'report hidden from nonadmin');await page.getByRole('button',{name:/تتمات الروايات/}).click();assert.equal(await page.getByRole('button',{name:'إضافة تتمة',exact:true}).count(),0);assert.equal(await page.getByText('المصادر الأصلية — للقراءة والمراجعة',{exact:true}).count(),0);await page.getByText('مكتبة الكتب والطرق',{exact:true}).click();assert.equal(await page.getByRole('button',{name:'إضافة كتاب جديد',exact:true}).count(),0);await page.getByRole('button',{name:'رجوع',exact:true}).click();await page.getByRole('button',{name:/نصوص الإجازة/}).click();await page.getByText('مقدمة محفوظة',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'تعديل مقدمة محفوظة',exact:true}).count(),0);assert.equal(await page.getByLabel('الرواية',{exact:true}).count(),0,'global certificate wording has no unrelated rawi selector');assert.deepEqual(errors,[]);console.log(JSON.stringify({cards:[1280,390,320],arabicTyping:true,readonlySource:true,centralContinuation:true,issuerControlsHidden:true,errors,out}));

 // Actual book/route editors: the API transport is mocked, with authoritative
 // SQL behavior exercised independently by unified-sanad-database.test.cjs.
 const noOpBook={id:'parent',book_id:'book',book_chain_id:null,kind:'book',title:'سند الكتاب',route_code:'9201',revision:7,qari_id:'',rawi:'',continuation:'',continuation_ids:null,continuation_override:false,confirmed:true,archived:false,reading_scope:'sughra',upper_route_name:'',branch_route_name:'',branches:[[]]};
 const noOpRoute={...noOpBook,id:'route-noop',book_chain_id:'parent',kind:'route',title:'طريق محفوظ',route_code:'1057',qari_id:'nafi',rawi:'قالون',continuation:'عن نص قديم محفوظ',continuation_ids:sections.slice(0,3).map(s=>s.id),branches:[[{person_id:'teacher',route_source:true,source_level:'upper'}]]};
 const noOpLib={...lib,canManage:true,people:[...lib.people,{id:'teacher',name:'راوٍ تجريبي',display_name:'',archived:false}],chains:[noOpBook,noOpRoute]};
 for(const width of [1100,390,320]){
  const context=await browser.newContext({viewport:{width,height:900}}),editorPage=await context.newPage(),requests=[],editorErrors=[];
  editorPage.on('pageerror',e=>editorErrors.push(e.message));
  try{
   await context.route('**/api/**',async r=>{
    const u=new URL(r.request().url());
    if(u.pathname==='/api/book-builder'){
     if(r.request().method()==='POST'){const body=r.request().postDataJSON();requests.push(body);await r.fulfill({json:{id:body.record.id}});return;}
     await r.fulfill({json:noOpLib});return;
    }
    if(u.pathname==='/api/sanad-library'){await r.fulfill({json:{admin:true,sections,comparisons:[],consistency}});return;}
    await r.fulfill({json:{sections:[],templates:[]}});
   });
   await editorPage.goto('http://127.0.0.1:3106/sanad-review');
   await editorPage.addStyleTag({content:'nextjs-portal{display:none}'});
   await editorPage.getByText('مكتبة الكتب والطرق',{exact:true}).click();
   await editorPage.getByLabel('اختيار كتاب').selectOption('book');
   await editorPage.getByRole('button',{name:'الكتب وأسانيدها',exact:true}).click();
   await editorPage.getByRole('button',{name:'تعديل إسناد سند الكتاب',exact:true}).click();
   await editorPage.getByRole('button',{name:'حفظ إسناد الكتاب',exact:true}).click();
   await editorPage.getByRole('button',{name:'تعديل الطريق طريق محفوظ',exact:true}).waitFor();
   assert.equal(requests.length,1);
   assert.equal(requests[0].record.unchanged,true);assert.equal(requests[0].record.revision,7);
   assert.equal(requests[0].record.continuation,'');assert.equal(requests[0].record.continuation_ids,null);
   await editorPage.getByRole('button',{name:'تعديل الطريق طريق محفوظ',exact:true}).click();
   await editorPage.getByRole('button',{name:'حفظ الطريق',exact:true}).click();
   await editorPage.getByRole('button',{name:'حفظ الطريق',exact:true}).waitFor({state:'hidden'});
   assert.equal(requests.length,2);
   assert.equal(requests[1].record.unchanged,true);assert.equal(requests[1].record.revision,7);
   assert.equal(requests[1].record.continuation,noOpRoute.continuation);
   assert.deepEqual(requests[1].record.continuation_ids,noOpRoute.continuation_ids);
   assert.equal(requests[1].record.upper_route_name,'');
   assert.deepEqual(editorErrors,[]);
   console.log('PASS editor unchanged book/route payload at '+width+'px, no automatic continuation or label rewrite');
  }finally{await context.close();}
 }
 // Actual AdditionalShaykhsPage, PersonalSanadInput, graph and picker;
 // only transport is mocked. Each mobile context starts with an independent
 // saved fixture, intercepts all API calls, and reloads from the saved response.
 const originalText='كما أخذته عن الشيخ عبد الوهاب التجريبي، عن الشيخ عبد الغفار التجريبي، عن الشيخ عبد العزيز التجريبي، عن الشيخ محمد سليم التجريبي (ح). وقرأ الشيخ عبد الوهاب التجريبي أيضًا على الشيخ بكري التجريبي، عن الشيخ محمد سليم التجريبي، عن الشيخ أحمد المرزوقي التجريبي، عن الشيخ إبراهيم التجريبي';
 const originalIds=['wa','dar','eyes','salim','bkri','salim','mar','ub'];
 const person=(id,name)=>({id,name,display_name:'',archived:false,aliases:[]});
 const seed=[person('wa','الشيخ عبد الوهاب التجريبي'),person('dar','الشيخ عبد الغفار التجريبي'),person('eyes','الشيخ عبد العزيز التجريبي'),person('salim','الشيخ محمد سليم التجريبي'),person('bkri','الشيخ بكري التجريبي'),person('mar','الشيخ أحمد المرزوقي التجريبي'),person('ub','الشيخ إبراهيم التجريبي')];
 for(const width of [320,390]){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  const mobile=await context.newPage(),mobileErrors=[],unexpected=[],saves=[],creates=[];
  mobile.on('pageerror',e=>mobileErrors.push(e.message));
  const name='الشيخ أحمد الحلواني التجريبي',newId='ahmad';
  const people=seed.map(p=>({...p}));if(width===320)people.push(person(newId,name));
  let saved={id:'saved-mobile',name:'حفص',qariId:'asim',rawi:'حفص',tariqNumber:'',tariqName:'',sanadText:originalText,personalPersonIds:[...originalIds],junction:'jazari',continuationId:null,unifiedSanad:null};
  const sheikh={id:'mobile-fixture',name:'شيخ الاختبار',email:'',qualification:'قارئ',teachingRole:'',madrasaName:'',madrasaPlace:'',personalChain:'',junction:'jazari',individualSughra:true,sharedSughraSanad:false,libraryKubra:false,kubraSanadMode:'shared',readings:[{qariId:'asim',rawi:'حفص'}],routes:[],variants:[],mutoon:[]};
  try{
   await context.route('**/*',async r=>{
    const u=new URL(r.request().url());if(u.origin!=='http://127.0.0.1:3106'){await r.abort();return;}
    if(!u.pathname.startsWith('/api/')){await r.continue();return;}
    const body=r.request().method()==='POST'?r.request().postDataJSON():{};
    if(u.pathname==='/api/book-builder'){
     if(r.request().method()==='POST'){if(body.action!=='person'||body.name!==name||width!==390){unexpected.push([u.pathname,body]);await r.fulfill({status:400,json:{error:'unexpected write'}});return;}creates.push(body);const p=person(newId,name);people.push(p);await r.fulfill({json:p});return;}
     await r.fulfill({json:{canManage:true,people,books:[],chains:[],suggestions:[],continuations:{},continuationSections:[],prefixContinuations:[],sharedBridgeGraphs:[]}});return;
    }
    if(u.pathname==='/api/workspace/additionalShaykhs'&&body.action==='list'){await r.fulfill({json:{sheikhs:[{...sheikh,savedReadings:[saved]}]}});return;}
    if(u.pathname==='/api/workspace/additionalReadingSanads'){
     if(body.action==='save'){saves.push(structuredClone(body));saved={...saved,...body,personalPersonIds:[...body.personalPersonIds]};}
     else if(body.action!=='list'){unexpected.push([u.pathname,body]);await r.fulfill({status:400,json:{error:'unexpected action'}});return;}
     await r.fulfill({json:{sanads:[saved]}});return;
    }
    if(u.pathname==='/api/workspace/contentManagement'&&body.action==='list'){await r.fulfill({json:{catalog:[]}});return;}
    if(u.pathname==='/api/workspace/mutoonTemplates'&&body.action==='list'){await r.fulfill({json:{templates:[]}});return;}
    unexpected.push([u.pathname,body]);await r.fulfill({status:400,json:{error:'unexpected API'}});
   });
   const url='http://127.0.0.1:3106/sanad-review/mobile?shaykh=mobile-fixture&qari=asim&rawi='+encodeURIComponent('حفص');
   await mobile.goto(url);await mobile.addStyleTag({content:'nextjs-portal{display:none}'});
   const editor=mobile.getByRole('region',{name:'محرر السند الشخصي بالرواة'});
   const fit=async()=>{assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no page overflow at '+width);};
   await editor.getByRole('button',{name:'تعديل السند',exact:true}).tap();
   const paths=editor.getByRole('group',{name:'عرض الأسانيد'});
   await paths.getByRole('button',{name:'المسار ١ · ٦ رواة'}).waitFor();
   await paths.getByRole('button',{name:'المسار ٢ · ٥ رواة'}).waitFor();
   await fit();
   const insert=editor.getByRole('button',{name:'إضافة راوٍ قبل الشيخ أحمد المرزوقي التجريبي',exact:true});
   await insert.tap();
   const input=editor.getByRole('combobox',{name:'اسم الراوي بصيغة الجر'});
   await input.fill(name.slice(0,14));await input.fill(name);
   assert.equal(await input.inputValue(),name,'input retained across renders');
   assert.equal(saves.length,0,'typing does not save sanad');
   if(width===320){await mobile.getByRole('option',{name:new RegExp(name)}).tap();}else{await editor.getByRole('button',{name:'إنشاء جديد',exact:true}).tap();}
   await editor.locator('[data-sanad-node="ahmad"]').waitFor();
   await fit();
   const expectedText=originalText.replace('، عن الشيخ أحمد المرزوقي التجريبي','، عن '+name+'، عن الشيخ أحمد المرزوقي التجريبي');
   const expectedIds=['wa','dar','eyes','salim','bkri','salim','ahmad','mar','ub'];
   assert.equal(await editor.locator('[data-generated-sanad="draft"]').textContent(),expectedText);
   await paths.getByRole('button',{name:'المسار ١ · ٧ رواة'}).tap();
   assert.deepEqual(await editor.locator('[data-sanad-node]').evaluateAll(es=>es.map(e=>e.dataset.sanadNode)),['wa','dar','eyes','salim','ahmad','mar','ub']);
   await paths.getByRole('button',{name:'المسار ٢ · ٦ رواة'}).tap();
   assert.deepEqual(await editor.locator('[data-sanad-node]').evaluateAll(es=>es.map(e=>e.dataset.sanadNode)),['wa','bkri','salim','ahmad','mar','ub']);
   await paths.getByRole('button',{name:'عرض الكل'}).tap();
   await mobile.screenshot({path:path.join(out,'mobile-insertion-'+width+'.png'),fullPage:true});
   await editor.getByRole('button',{name:'اعتماد وحفظ السند',exact:true}).tap();
   await editor.getByRole('button',{name:'تعديل السند',exact:true}).waitFor();
   assert.equal(saves.length,1,'exactly one save');
   assert.equal(saves[0].sanadText,expectedText);assert.deepEqual(saves[0].personalPersonIds,expectedIds);
   assert.equal(saves[0].shaykhId,'mobile-fixture');assert.equal(saves[0].rawi,'حفص');
   assert.equal(creates.length,width===390?1:0);
   await mobile.reload();await mobile.addStyleTag({content:'nextjs-portal{display:none}'});
   await editor.getByRole('button',{name:'تعديل السند',exact:true}).tap();
   await editor.locator('[data-sanad-node="ahmad"]').waitFor();
   assert.equal(await editor.locator('[data-generated-sanad="draft"]').textContent(),expectedText);
   await paths.getByRole('button',{name:'المسار ١ · ٧ رواة'}).tap();
   assert.deepEqual(await editor.locator('[data-sanad-node]').evaluateAll(es=>es.map(e=>e.dataset.sanadNode)),['wa','dar','eyes','salim','ahmad','mar','ub']);
   await paths.getByRole('button',{name:'المسار ٢ · ٦ رواة'}).tap();
   assert.deepEqual(await editor.locator('[data-sanad-node]').evaluateAll(es=>es.map(e=>e.dataset.sanadNode)),['wa','bkri','salim','ahmad','mar','ub']);
   await paths.getByRole('button',{name:'عرض الكل'}).tap();await fit();
   assert.equal(saves.length,1,'reopening is read-only');assert.deepEqual(unexpected,[]);assert.deepEqual(mobileErrors,[]);
   console.log('PASS: mobile saved branched sanad insertion, exact save and reload, both paths, '+width+'px; mocked API, '+(width===320?'reuse':'create'));
  }finally{await context.close();}
 }
 }finally{await browser?.close();if(server?.pid){if(process.platform==='win32'){try{execFileSync('taskkill',['/pid',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}}else{try{process.kill(-server.pid,'SIGTERM');}catch(error){if(error.code!=='ESRCH')throw error;}}}fs.unlinkSync(path.join(mobileRoute,'page.tsx'));fs.rmdirSync(mobileRoute);fs.unlinkSync(path.join(route,'page.tsx'));fs.rmdirSync(route);const validator='.next/dev/types/validator.ts';if(fs.existsSync(validator)&&fs.readFileSync(validator,'utf8').includes('sanad-review/page'))fs.unlinkSync(validator);for(const item of generated)fs.writeFileSync(item.file,item.content);}
})().catch(e=>{console.error(e);process.exitCode=1});
