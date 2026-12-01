const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn,execFileSync}=require('node:child_process'),{chromium}=require('playwright');
(async()=>{
 const builderLibrary={people:[['p-0','الشيخ الأول'],['p-1','الشيخ الثاني'],['meeting','الشيخ الملتقى'],['p-3','الشيخ الثالث'],['p-5','الشيخ الرابع'],['p-7','الشيخ الخامس'],['p-8','الشيخ السادس'],['p-9','الشيخ إبراهيم العُبَيدِي']].map(([id,name])=>({id,name,display_name:'',archived:false})),books:[],chains:[],suggestions:[],continuations:{},prefixContinuations:[]};
 const route=path.resolve('app/workspace-theme-review'),out=path.resolve(process.env.EDITOR_ARTIFACT_DIR||'.vercel/workspace-theme-browser');
 const studioRoute=path.resolve('app/studio-shell-review');
 if(fs.existsSync(studioRoute)||fs.existsSync(route))throw Error('Fixture route already exists');
 const generated=['AGENTS.md','next-env.d.ts','app/studio/studio.css'].map(file=>({file,content:fs.readFileSync(file)}));
 fs.mkdirSync(studioRoute);fs.copyFileSync('tests/fixtures/studio-shell-review.tsx',path.join(studioRoute,'page.tsx'));
 fs.mkdirSync(route);fs.copyFileSync('tests/fixtures/workspace-theme-review.tsx',path.join(route,'page.tsx'));fs.mkdirSync(out,{recursive:true});let server,browser;
 try{
  execFileSync(process.execPath,['scripts/build-studio.cjs']);server=spawn(process.execPath,[require.resolve('next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port','3107'],{stdio:'pipe',windowsHide:true,detached:process.platform!=='win32'});let log='';server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
  let ready=false;for(let i=0;i<120;i++){try{if((await fetch('http://127.0.0.1:3107/workspace-theme-review',{signal:AbortSignal.timeout(3000)})).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}if(!ready)throw Error(log.slice(-3000));
  browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH,headless:true}:process.platform==='win32'?{channel:'chrome',headless:true}:{headless:true});const page=await browser.newPage({viewport:{width:1280,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('/api/book-builder')?builderLibrary:{admin:true,sections:[],comparisons:[]}}));await page.goto('http://127.0.0.1:3107/workspace-theme-review');await page.addStyleTag({content:'nextjs-portal{display:none}'});await page.evaluate(()=>document.fonts.ready);
  // Shared component contract at desktop, tablet and mobile widths.
  const design=page.getByTestId('design-system');
  const luminance=async(locator)=>locator.evaluate(e=>{const s=getComputedStyle(e),l=v=>{const nums=v.match(/[\d.]+/g).slice(0,3).map(Number);return nums.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0);},ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05);return {text:ratio(l(s.color),l(s.backgroundColor)),border:ratio(l(s.borderTopColor),l(s.backgroundColor)),radius:s.borderTopLeftRadius,height:e.getBoundingClientRect().height,color:s.backgroundColor,ink:s.color,borderColor:s.borderTopColor,label:e.getAttribute('aria-label')};});
  const paperStyle=()=>page.getByTestId('paper-sample').evaluate(e=>{const s=getComputedStyle(e),p=getComputedStyle(e.querySelector('p'));return [s.backgroundColor,s.borderRadius,p.color,p.fontFamily]});
  const originalPaper=await paperStyle();
  for(const darkMode of [false,true]){
   await page.evaluate(dark=>document.documentElement.classList.toggle('dark',dark),darkMode);
   await page.waitForFunction(()=>document.getAnimations().every(a=>a.playState!=='running'||a.effect?.getTiming().iterations===Infinity));
   for(const width of [1280,768,390,320]){
    await page.setViewportSize({width,height:900});
    await page.mouse.move(0,0);
    const primary=design.getByRole('button',{name:'حفظ تجريبي'}),field=design.getByLabel('حقل تجريبي'),native=design.getByLabel('اختيار أصلي'),custom=design.getByRole('combobox',{name:'اختيار مخصص'}),textArea=design.getByLabel('نص تجريبي');
    const p=await luminance(primary);assert.equal(p.radius,'8px');assert.ok(p.height>=44);assert.ok(p.text>=4.5,'primary text contrast '+darkMode+' '+width);
    for(const control of [field,native,custom,textArea]){const m=await luminance(control);assert.equal(m.radius,'8px');assert.ok(m.text>=4.5,'field text contrast '+darkMode+' '+width+' '+JSON.stringify(m));assert.ok(m.border>=3,'field border contrast '+darkMode+' '+width+' '+JSON.stringify(m));}
    for(const control of [field,native,custom])assert.ok((await luminance(control)).height>=44,'standard field height');
    assert.equal(await design.evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'12px');
    assert.deepEqual(await paperStyle(),originalPaper,'paper ink and typography remain independent of theme');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no full page overflow '+width);
    await page.screenshot({path:path.join(out,'design-system-'+(darkMode?'dark':'light')+'-'+width+'.png'),animations:'disabled'});
   }
  }
  await page.evaluate(()=>document.documentElement.classList.remove('dark'));await page.setViewportSize({width:1280,height:1000});
  await page.getByTestId('touch-card').hover();await page.waitForTimeout(180);
  assert.equal(await page.getByTestId('touch-card').evaluate(e=>getComputedStyle(e).transform),'none','hover never moves a card');
  assert.equal(await page.getByTestId('touch-card').locator('.workspace-card-icon').evaluate(e=>getComputedStyle(e).transform),'none','hover never rotates an icon');
  await page.mouse.move(0,0);
  console.log('PASS shared 44px fields, 8/12px radii, contrast, fixed paper sample and stable card movement at 1280/768/390/320 light/dark');
  // Parent panel hover/focus must never activate sibling action-card icons.
  const panel=page.getByTestId('nested-panel'),icons=panel.locator('.workspace-card-icon');
  await page.mouse.move(0,0);const panelBorder=await panel.evaluate(e=>getComputedStyle(e).borderColor);const normalColors=await icons.evaluateAll(els=>els.map(e=>getComputedStyle(e).color));
  await panel.getByText('إدارة الكتب والطرق والأسانيد',{exact:true}).hover();await page.waitForTimeout(250);
  assert.deepEqual(await icons.evaluateAll(els=>els.map(e=>getComputedStyle(e).color)),normalColors,'panel hover leaves nested icons unchanged');assert.equal(await panel.evaluate(e=>getComputedStyle(e).borderColor),panelBorder,'layout panel does not glow on entry');
  await panel.locator('.workspace-action-card').first().hover();await page.waitForTimeout(250);
  const activeColors=await icons.evaluateAll(els=>els.map(e=>getComputedStyle(e).color));assert.equal(activeColors[0],'rgb(255, 255, 255)');assert.deepEqual(activeColors.slice(1),normalColors.slice(1),'only hovered card fills');
  await page.mouse.move(0,0);await panel.getByRole('button',{name:'إعدادات المكتبة',exact:true}).focus();await page.waitForTimeout(250);
  assert.deepEqual(await icons.evaluateAll(els=>els.map(e=>getComputedStyle(e).color)),normalColors,'panel focus leaves sibling icons unchanged');
  const sidebar=page.locator('.workspace-sidebar'),link=sidebar.getByRole('button',{name:'أسانيدي',exact:true}),view=page.getByRole('button',{name:'عرض الشهادة',exact:true});
  await link.hover();await page.waitForTimeout(250);assert.equal(await link.locator('svg').evaluate(e=>getComputedStyle(e).color),await link.evaluate(e=>getComputedStyle(e).color),'sidebar icon inherits its link colour');await page.screenshot({path:path.join(out,'workspace-theme-desktop.png'),fullPage:true,animations:'disabled'});
  await link.click();assert.equal(await link.getAttribute('aria-current'),'page');
  await view.hover();await page.waitForFunction(()=>getComputedStyle([...document.querySelectorAll('button')].find(b=>b.textContent==='عرض الشهادة').querySelector('svg')).color==='rgb(255, 255, 255)');await view.click();assert.equal(await page.getByRole('status').textContent(),'عرض');
  await page.getByRole('tab',{name:'الطلاب',exact:true}).click();assert.ok(await page.getByText('قائمة الطلاب',{exact:true}).isVisible());await page.keyboard.press('ArrowRight');await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='tab'&&document.activeElement.textContent==='الشهادات');
  const disabled=page.getByRole('button',{name:'غير متاح',exact:true});assert.ok(await disabled.isDisabled());const destructive=page.getByRole('button',{name:'حذف المسودة',exact:true});const destructiveBase=await destructive.evaluate(e=>getComputedStyle(e).backgroundColor);await destructive.hover();assert.equal(await destructive.getAttribute('data-workspace-button'),'destructive');assert.notEqual(destructiveBase,await view.evaluate(e=>getComputedStyle(e).backgroundColor));
  await view.focus();assert.ok(await view.evaluate(e=>e.matches(':focus-visible')));await page.screenshot({path:path.join(out,'workspace-theme-actions.png'),fullPage:true,animations:'disabled'});
  await page.getByRole('button',{name:'إجراءات شهادة تجريبية'}).click();const deletion=page.getByRole('menuitem',{name:'حذف المسودة'});await deletion.hover();const red=await deletion.evaluate(e=>getComputedStyle(e).color);assert.ok(Number(red.match(/[\d.]+/g)[0])>Number(red.match(/[\d.]+/g)[1]));await page.keyboard.press('Escape');
  await page.evaluate(()=>document.documentElement.classList.add('dark'));await page.mouse.move(0,0);await view.hover();await page.waitForTimeout(250);
  const contrast=await view.locator('svg').evaluate(e=>{const ctx=document.createElement('canvas').getContext('2d');const l=s=>{ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)},a=l(getComputedStyle(e).color),b=l(getComputedStyle(e.closest('button')).backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert.ok(contrast>=4.5,'filled icon contrast in dark mode');await page.screenshot({path:path.join(out,'workspace-theme-dark.png'),fullPage:true,animations:'disabled'});
  await page.emulateMedia({reducedMotion:'reduce'});await link.hover();assert.equal(await link.locator('.sidebar-icon').evaluate(e=>getComputedStyle(e).transform),'none');await page.emulateMedia({reducedMotion:'no-preference'});await page.evaluate(()=>document.documentElement.classList.remove('dark'));
  for(const width of [390,320]){await page.setViewportSize({width,height:900});const lanes=page.locator('[data-testid=parallel-mobile] .connected-chain-split');assert.equal(await lanes.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),1,'parallel narrator paths stack on mobile');assert.ok(await page.locator('[data-testid=parallel-mobile] .narrator-person-card p').evaluateAll(els=>els.every(e=>e.getBoundingClientRect().height<180)),'names stay readable instead of wrapping letter by letter');assert.ok(await page.getByTestId('prepared-branch-review').locator('[data-sanad-node]').evaluateAll(els=>els.every(e=>e.getBoundingClientRect().width>=120)),'prepared graph node width stays readable');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.getByRole('button',{name:'فتح قائمة التنقل'}).click();await page.getByRole('dialog').waitFor();await page.screenshot({path:path.join(out,`workspace-theme-mobile-${width}.png`),fullPage:true,animations:'disabled'});await page.getByRole('dialog').getByRole('button',{name:'أسانيدي',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});}
  const studio=await browser.newPage({viewport:{width:1280,height:900}});
  studio.on('pageerror',e=>errors.push(e.message));
  const certificate={id:'fixture-cert',studentName:'طالب تجريبي',shaykhName:'مجيز تجريبي',completionDate:'2026-10-01',registrationNumber:'2601-12305',certificateNumber:1,qiraahName:'برواية حفص عن عاصم',qariId:'asim',rawi:'حفص',publicationStatus:'draft'};
  const unexpectedWrites=[];
  await studio.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url());
   if(url.hostname!=='127.0.0.1')return r.abort();
   if(url.pathname==='/api/workspace-scope')return r.fulfill({json:{actorId:'fixture-issuer',isAdmin:false,accounts:[],issuers:[]}});
   if(url.pathname==='/api/book-builder')return r.fulfill({json:builderLibrary});
   if(url.pathname.startsWith('/api/')){
    const endpoint=url.pathname.split('/').at(-1),body=req.method()==='POST'?req.postDataJSON():{};
    if(['save','delete','create','ack','update'].includes(body?.action))unexpectedWrites.push(endpoint+':'+body.action);
    if(endpoint==='assetSource')return r.fulfill({json:{repository:'',branch:'main'}});
    if(endpoint==='getDashboard')return r.fulfill({json:{certificates:body?.listPage?[certificate]:[],issuers:[],asaneed:[],shaykhs:[],isAdmin:false,certificatePage:{totalCertificates:1,pages:1,page:0,years:['2026'],students:[]}}});
    if(endpoint==='accountUsername')return r.fulfill({json:{username:'',loginEnabled:false}});
    if(endpoint==='shaykhPrintProfile')return r.fulfill({json:{profile:{}}});
    return r.fulfill({json:{requests:[],actorId:'fixture-issuer'}});
   }
   return r.continue();
  });
  await studio.goto('http://127.0.0.1:3107/studio-shell-review?page=certs');
  const registration=studio.getByLabel('٢٦٠١-١٢٣٠٥').filter({visible:true});
  const noOverflow=async(width)=>assert.ok(await studio.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Studio width: '+width);
  const selected=async(name)=>{const nav=studio.locator('.workspace-sidebar');if(await nav.isVisible())assert.equal(await nav.getByRole('button',{name,exact:true}).getAttribute('aria-current'),'page');};
  const restored=async(menu)=>{await studio.waitForFunction(()=>document.activeElement?.classList.contains('mobile-nav-button'));assert.equal(await menu.getAttribute('aria-expanded'),'false');};
  const open=async(menu,drawer,keyboard=false)=>{if(keyboard){await menu.focus();await studio.keyboard.press('Enter');}else await menu.click();await drawer.waitFor();assert.equal(await menu.getAttribute('aria-expanded'),'true');assert.ok(await drawer.evaluate(el=>el.contains(document.activeElement)));};
  const arabic=studio.getByRole('button',{name:'فتح قائمة التنقل',includeHidden:true}),arDrawer=studio.getByRole('dialog',{name:'الأسانيد والإجازات'});
  for(const width of [1280,390,320]){
   await studio.setViewportSize({width,height:900});await registration.waitFor();
   assert.ok(await registration.evaluate(el=>{const parts=[...el.children].map(c=>c.getBoundingClientRect().left);return getComputedStyle(el).unicodeBidi==='isolate'&&parts.every((x,i)=>i===0||x>parts[i-1]);}));
   await noOverflow(width);
   if(width===1280){assert.equal(await arabic.isVisible(),false);await selected('الطلاب والشهادات');continue;}
   await open(arabic,arDrawer,true);
   assert.equal(await arDrawer.getAttribute('dir'),'rtl');
   assert.ok(await arDrawer.evaluate(e=>Math.abs(e.getBoundingClientRect().right-innerWidth)<=1));
   assert.ok(await arDrawer.getByRole('navigation',{name:'التنقل الرئيسي'}).isVisible());
   for(let i=0;i<20;i++){await studio.keyboard.press(i%2===0?'Tab':'Shift+Tab');assert.ok(await arDrawer.evaluate(e=>e.contains(document.activeElement)));}
   await studio.screenshot({path:path.join(out,'studio-arabic-drawer-'+width+'.png'),animations:'disabled'});
   await studio.keyboard.press('Escape');await arDrawer.waitFor({state:'hidden'});await restored(arabic);
   await open(arabic,arDrawer);await arDrawer.getByRole('button',{name:'إغلاق',exact:true}).click();await arDrawer.waitFor({state:'hidden'});await restored(arabic);
  }
  await open(arabic,arDrawer);await arDrawer.getByRole('button',{name:'الوضع الداكن'}).click();await arDrawer.getByRole('button',{name:'English'}).click();
  const enMenu=studio.getByRole('button',{name:'Open navigation',includeHidden:true}),drawer=studio.getByRole('dialog',{name:'Asaneed & Ijazat'});
  await drawer.waitFor();assert.equal(await drawer.getAttribute('dir'),'ltr');assert.ok(await drawer.evaluate(e=>Math.abs(e.getBoundingClientRect().left)<=1));
  assert.ok(await drawer.getByRole('navigation',{name:'Main navigation'}).isVisible());
  await drawer.getByRole('button',{name:'Profile & settings'}).click();await drawer.waitFor({state:'hidden'});await restored(enMenu);
  await studio.getByRole('heading',{name:'الملف الشخصي والإعدادات',exact:true}).waitFor();
  assert.equal(new URL(studio.url()).searchParams.get('page'),'profile');
  await noOverflow(320);
  await open(enMenu,drawer,true);await studio.screenshot({path:path.join(out,'studio-english-profile-dark-320.png'),animations:'disabled'});
  await drawer.getByRole('button',{name:'Students & certificates'}).click();await drawer.waitFor({state:'hidden'});await registration.waitFor();await restored(enMenu);
  await studio.goBack();await studio.getByRole('heading',{name:'الملف الشخصي والإعدادات',exact:true}).waitFor();
  assert.equal(new URL(studio.url()).searchParams.get('page'),'profile');
  await studio.goForward();await registration.waitFor();assert.equal(new URL(studio.url()).searchParams.get('page'),'certs');
  await studio.reload();await registration.waitFor();assert.deepEqual(await studio.evaluate(()=>[document.documentElement.lang,document.documentElement.dir,document.documentElement.classList.contains('dark')]),['en','ltr',true]);
  for(const width of [390,320]){
   await studio.setViewportSize({width,height:900});await noOverflow(width);await open(enMenu,drawer,true);
   assert.ok(await drawer.evaluate(e=>Math.abs(e.getBoundingClientRect().left)<=1));
   await studio.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});await restored(enMenu);
  }
  await open(enMenu,drawer);await studio.setViewportSize({width:1280,height:900});await drawer.waitFor({state:'hidden'});
  await studio.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Collapse menu');
  await selected('Students & certificates');await noOverflow(1280);
  await studio.getByRole('button',{name:'Profile & settings',exact:true}).click();await studio.getByRole('heading',{name:'الملف الشخصي والإعدادات',exact:true}).waitFor();await noOverflow(1280);
  await studio.screenshot({path:path.join(out,'studio-english-profile-dark-desktop.png'),animations:'disabled'});
  assert.deepEqual(unexpectedWrites,[]);assert.deepEqual(errors,[]);
  await studio.close();
  console.log('PASS Studio shell: Arabic/English focus trap, Escape and Close, profile reopen, resize focus, Back/Forward, reload, bidi registration, responsive 320/390/1280; sampled dark action contrast '+contrast);
  if(process.argv.includes('--studio-shell'))return;
  const review=page.getByTestId('narrator-create-review'),narratorSearch=review.getByRole('combobox');
  await narratorSearch.fill('الاختباري أَحْمَد');
  const narratorResults=page.getByRole('listbox',{name:'الرواة المحفوظون'}),narratorChoices=narratorResults.getByRole('option');
  assert.equal(await narratorChoices.count(),10,'unordered vocalized words find saved people');
  const narratorPopover=narratorResults.locator('..');
  assert.ok(await narratorPopover.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&e.scrollHeight>=e.clientHeight;}),'mobile narrator results stay within viewport');
  await page.screenshot({path:path.join(out,'narrator-review-mobile.png')});
  await narratorChoices.first().click();
  assert.ok(await review.getByText('تم اختيار راوٍ محفوظ',{exact:true}).isVisible());
  assert.ok(await review.getByRole('button',{name:'إنشاء جديد',exact:true}).isDisabled(),'saved identity cannot be created again');
  assert.equal(await narratorSearch.getAttribute('aria-expanded'),'false','selection closes the combobox immediately');
  await narratorResults.waitFor({state:'hidden',timeout:5000});
  assert.equal(await narratorResults.count(),0,'list is unmounted after the closing animation');
  const jointReview=page.getByTestId('joint-level-review');assert.deepEqual(await jointReview.locator('[data-narrator-level]').evaluateAll(els=>els.map(e=>e.dataset.narratorLevel)),['١','٢','٢','٣'],'parallel teachers have the same path position in separate lanes');await jointReview.screenshot({path:path.join(out,'joint-narrator-levels-mobile.png')});
  const graphReview=page.getByTestId('prepared-branch-review'),allView=graphReview.getByRole('button',{name:'عرض الكل'});
  assert.equal(await graphReview.locator('[data-sanad-mode]').getAttribute('data-sanad-mode'),'view');assert.equal(await graphReview.getByRole('button',{name:/تعديل الراوي/}).count(),0,'view has no narrator edit icons');assert.equal(await graphReview.getByText('بناء السند الشخصي — إضافة الرواة',{exact:true}).count(),0);await graphReview.getByRole('button',{name:'تعديل السند',exact:true}).click();assert.ok(await graphReview.getByText('بناء السند الشخصي — إضافة الرواة',{exact:true}).isVisible());
  assert.equal(await graphReview.locator('[aria-label^="إغلاق تعديل الراوي"]').count(),0,'prepared riwayah cards start compact');await graphReview.getByRole('button',{name:'تعديل الراوي 1',exact:true}).click();assert.equal(await graphReview.locator('[aria-label^="إغلاق تعديل الراوي"]').count(),1,'only the chosen card opens');await graphReview.getByRole('button',{name:'عرض السند',exact:true}).click();assert.equal(await graphReview.getByRole('combobox',{name:'اسم الراوي بصيغة الجر'}).count(),0,'view hides an already-open editor');assert.equal(await graphReview.getByRole('button',{name:/تعديل الراوي/}).count(),0);await graphReview.getByRole('button',{name:'تعديل السند',exact:true}).click();assert.equal(await graphReview.locator('[aria-label^="إغلاق تعديل الراوي"]').count(),1,'view toggle preserves the active edit');await graphReview.getByRole('button',{name:'إغلاق تعديل الراوي 1',exact:true}).click();await graphReview.getByRole('button',{name:'عرض السند',exact:true}).click();
  assert.ok(await allView.evaluate(e=>{const others=[...e.parentElement.children].filter(n=>n!==e),r=e.getBoundingClientRect();return others.every(n=>n.getBoundingClientRect().bottom<=r.top)&&r.width>=e.parentElement.getBoundingClientRect().width-1;}),'All occupies a full row beneath route buttons');
  assert.equal(await allView.getAttribute('aria-pressed'),'true');
  assert.equal(await graphReview.locator('[data-sanad-node]').count(),8);
  const meeting=graphReview.locator('[data-sanad-node="p-9"]');
  assert.equal(await meeting.locator('[data-narrator-level]').getAttribute('data-narrator-level'),'٦');
  assert.equal(await meeting.locator('[data-narrator-secondary-level]:visible').count(),0,'secondary positions hidden by default');
  const otherPositions=meeting.locator('[data-sanad-positions-toggle]');
  assert.equal(await otherPositions.getAttribute('aria-expanded'),'false');
  await otherPositions.click();
  assert.equal(await otherPositions.getAttribute('aria-expanded'),'true');
  assert.deepEqual(await meeting.locator('[data-narrator-secondary-level]:visible').allTextContents(),['٧','٨'],'all alternate saved positions available on demand');
  await otherPositions.click();
  assert.equal(await meeting.locator('[data-narrator-secondary-level]:visible').count(),0,'collapse restores highest-only view');
  assert.equal(await jointReview.locator('[data-parallel-label]').count(),0,'equal numeric positions have no alphabetical suffix');
  for(const [i,length] of [[1,6],[2,7],[3,8]]){
   await graphReview.getByRole('button',{name:new RegExp('المسار '+['١','٢','٣'][i-1])}).click();
   assert.equal(await graphReview.locator('[data-sanad-node]').count(),length);
   assert.equal(await graphReview.locator('.sanad-graph-arrow').count(),length-1);
  }
  await allView.click();
  assert.equal(await graphReview.locator('[data-sanad-node]').count(),8);
  await graphReview.screenshot({path:path.join(out,'prepared-sanad-graph-mobile.png')});
  const touchContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const mobile=await touchContext.newPage();mobile.on('pageerror',e=>errors.push(e.message));await mobile.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('/api/book-builder')?builderLibrary:{admin:true,sections:[],comparisons:[]}}));
  await mobile.goto('http://127.0.0.1:3107/workspace-theme-review');if(!await mobile.getByTestId('touch-card').count())throw Error('Mobile fixture missing: '+(await mobile.locator('body').innerText()).slice(0,1600)+' '+errors.join(';'));
  await mobile.getByTestId('prepared-branch-review').locator('[data-sanad-node]').last().waitFor();await mobile.evaluate(()=>document.fonts.ready);
  const touch=mobile.getByTestId('touch-card');await touch.scrollIntoViewIfNeeded();await mobile.waitForTimeout(120);
  const box=await touch.boundingBox(),cdp=await touchContext.newCDPSession(mobile),point={x:box.x+box.width/2,y:box.y+box.height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await mobile.waitForTimeout(260);
  assert.equal(await touch.getAttribute('data-card-touch'),'true');
  assert.equal(await touch.locator('.workspace-card-icon').evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)');
  assert.equal(await touch.evaluate(e=>getComputedStyle(e,'::before').content),'""');assert.equal(await touch.evaluate(e=>getComputedStyle(e,'::before').opacity),'1','static accent is visible on touch');
  assert.notEqual(await touch.locator('.workspace-card-icon').evaluate(e=>getComputedStyle(e).backgroundImage),'none','touch icon has a filled gradient');await mobile.screenshot({path:path.join(out,'workspace-theme-touch.png')});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  assert.equal(await mobile.getByRole('status').textContent(),' tap','one touch immediately activates once');
  await mobile.waitForTimeout(650);assert.equal(await touch.getAttribute('data-card-touch'),null,'touch highlight clears');
  assert.notEqual(await touch.locator('.workspace-card-icon').evaluate(e=>getComputedStyle(e).color),'rgb(255, 255, 255)','no sticky touch hover');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:point.x,y:point.y+30}]});
  assert.equal(await touch.getAttribute('data-card-touch'),null,'scroll gesture cancels feedback');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  assert.equal(await mobile.getByRole('status').textContent(),' tap','scroll does not activate');
  await mobile.getByTestId('disabled-card').tap({force:true});assert.equal(await mobile.getByTestId('disabled-card').getAttribute('data-card-touch'),null);
  await mobile.emulateMedia({reducedMotion:'reduce'});
  await touch.dispatchEvent('pointerdown',{pointerType:'touch',isPrimary:true,pointerId:42,clientX:point.x,clientY:point.y});
  assert.equal(await touch.evaluate(e=>getComputedStyle(e).transform),'none');
  assert.equal(await touch.locator('.workspace-card-icon').evaluate(e=>getComputedStyle(e).transform),'none');
  await touch.dispatchEvent('pointercancel',{pointerId:42});assert.equal(await touch.getAttribute('data-card-touch'),null);
  await mobile.getByRole('button',{name:'نقطة التقاء السند الشخصي اختر نقطة الالتقاء'}).click();
  const search=mobile.getByRole('combobox',{name:'ابحث عن نقطة التقاء'});await search.fill('مُحَمَّد أَحْمَد');
  const option=mobile.getByRole('option',{name:'أَحْمَد بن مُحَمَّد المقرئ من أسانيد القرآن المحفوظة'});assert.ok(await option.isVisible());assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const popup=mobile.locator('.meeting-point-popover');assert.ok(await popup.evaluate(e=>e.getBoundingClientRect().height<420),'popover does not inherit full-screen mobile dialog height');await mobile.screenshot({path:path.join(out,'workspace-meeting-popup.png'),animations:'disabled'});
  await option.tap();assert.ok(await mobile.getByRole('button',{name:'نقطة التقاء السند الشخصي أَحْمَد بن مُحَمَّد المقرئ'}).isVisible());
  await mobile.getByRole('button',{name:'نقطة التقاء السند الشخصي أَحْمَد بن مُحَمَّد المقرئ'}).click();await search.fill('ابن الجزري');await search.press('Enter');
  assert.ok(await mobile.getByRole('button',{name:'نقطة التقاء السند الشخصي الإمام ابن الجزري'}).isVisible());
  const deleted=mobile.getByRole('button',{name:'عرض الشهادة',exact:true});await deleted.hover();assert.equal(await deleted.getAttribute('data-workspace-button'),'outline');
  const accent=await mobile.evaluate(()=>{const app=document.querySelector('.zite-app'),e=document.createElement('span');e.style.background='hsl(var(--accent))';app.append(e);const value=getComputedStyle(e).backgroundColor;e.style.background='hsl(var(--primary))';const primary=getComputedStyle(e).backgroundColor;e.remove();return {value,primary};});
  assert.equal(accent.value,accent.primary,'UI accent is teal on touch');
  assert.ok(await mobile.locator('.studio-header').evaluate(e=>getComputedStyle(e).backgroundImage.includes('to right')),'teal gradient darkens physically to the right');
  await mobile.screenshot({path:path.join(out,'workspace-meeting-selector.png'),fullPage:true});
  await touchContext.close();
  assert.deepEqual(errors,[]);console.log(JSON.stringify({themedMeetingSelector:true,searchAndKeyboard:true,gradient:true,touchFeedback:true,singleTap:true,scrollCancellation:true,isolatedCardHover:true,isolatedPanelFocus:true,desktop:true,mobile:[390,320],keyboardNavigation:true,disabled:true,destructive:true,darkIconContrast:contrast,reducedMotion:true,errors}));
 }finally{await browser?.close();if(server){try{execFileSync('taskkill',['/pid',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{try{process.kill(-server.pid,'SIGTERM');}catch{}}}fs.rmSync(studioRoute,{recursive:true,force:true});fs.unlinkSync(path.join(route,'page.tsx'));fs.rmdirSync(route);const validator='.next/dev/types/validator.ts';if(fs.existsSync(validator)&&/(?:workspace-theme-review|studio-shell-review)\/page/.test(fs.readFileSync(validator,'utf8')))fs.unlinkSync(validator);for(const item of generated)fs.writeFileSync(item.file,item.content);}
})().catch(e=>{console.error(e);process.exitCode=1});
