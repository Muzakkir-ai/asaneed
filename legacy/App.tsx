'use client';
import {useCardTouchFeedback} from './lib/useCardTouchFeedback';
import MatnTemplateLibrary from './components/MatnTemplateLibrary';
import MatnCatalogPage,{MatnDecisionNotice} from './components/MatnCatalogPage';
import SharedContentPage from './components/SharedContentPage';
import CertificateAppearance from './components/CertificateAppearance';
import AccountUsername from './components/AccountUsername';
import SystemAdministration from './components/SystemAdministration';
import {setSessionRefresher} from './lib/sessionRecovery';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth, useSession, loginWithRedirect, logout } from 'zitejs/auth';
import { getDashboard, saveProfile, assetSource, GetDashboardOutputType } from './lib/api';
import { applyAssets } from './lib/assets';
import AssetSourcePanel from './components/AssetSourcePanel';
import SanadSectionEditor from './components/SanadSectionEditor';
import RiwayahColorsEditor from './components/RiwayahColorsEditor';
import { Input } from '@project/components/ui/input';
import { Toaster } from '@project/components/ui/sonner';
import { Button } from '@project/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { LogOut, BookOpen, Moon, Sun, Languages, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import CertificatesView from './components/CertificatesView';
import IjazahHoldingsView from './components/IjazahHoldingsView';
import CertificatePrint from './components/CertificatePrint';
import ShaykhPrintProfileForm from './components/ShaykhPrintProfileForm';
import DataBackupPanel from './components/DataBackupPanel';
import SanadExplorer from './components/SanadExplorer';
import AdditionalShaykhsPage from './components/AdditionalShaykhsPage';
import MyCertificatesPage from './components/MyCertificatesPage';
import UsersManager from './components/UsersManager';
import CertificateVerificationPage from './components/CertificateVerificationPage';
import {WorkspaceSidebar,WorkspaceAccounts,type WorkspaceDirectory,type WorkspacePerson} from './components/WorkspaceNavigation';
import {setWorkspaceSelection} from './lib/workspaceSelection';

export type Data = GetDashboardOutputType;
export type Cert = Data['certificates'][0];

export default function App(){
  const [assetsReady,setAssetsReady]=useState(false);
  useEffect(()=>{assetSource({}).then(r=>applyAssets(r.repository,r.branch,r.revision,r.artwork)).catch(()=>{}).finally(()=>setAssetsReady(true));},[]);
  if(!assetsReady)return <div className="min-h-screen grid place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  if(window.location.pathname.startsWith('/verify/'))return <CertificateVerificationPage/>;
  return <PrivateApp/>;
}

function PrivateApp() {
  useCardTouchFeedback();
  const { user, isLoading } = useAuth();
  const session=useSession();
  const [sessionExpired,setSessionExpired]=useState(false);
  const [loadError,setLoadError]=useState('');
  const [refreshing,setRefreshing]=useState(false);
  useEffect(()=>{
   setSessionRefresher(async()=>session.refetch({query:{disableCookieCache:true}}));
   const expire=()=>setSessionExpired(true);
   window.addEventListener('asaneed-session-expired',expire);
   return()=>{setSessionRefresher(undefined);window.removeEventListener('asaneed-session-expired',expire);};
  },[session.refetch]);
  const activeUserId=useRef<string | undefined>(user?.id);
  activeUserId.current=user?.id;
  const [data, setData] = useState<Data | null>(null);
  const [directory,setDirectory]=useState<WorkspaceDirectory|null>(null);
  const [directoryError,setDirectoryError]=useState('');
  const [target,setTarget]=useState(''),[editInspection,setEditInspection]=useState(false);
  const [active,setActivePage]=useState(()=>{
    const fallback=user?.role==='student'?'mycerts':'certs';
    const page=new URLSearchParams(window.location.search).get('page')||'';
    const allowed=['profile','mycerts','asaneed','narrators',...((user?.canIssue ?? user?.role!=='student')?['qurra-diagrams','sanad-explorer']:[]),...(user?.role==='student'?[]:['certs','available-mutoon','mutun-templates','appearance']),...(user?.role==='admin'?['shaykh-sanads','shared-mutoon','content-requests','shared-texts','shared-sanads','extra-sheikhs','users']:[])];
    return allowed.includes(page)?page:fallback;
  });
  const navigationAllowed=()=>window.dispatchEvent(new Event('asaneed-before-navigation',{cancelable:true}));
  const activeUrl=useRef(window.location.href);
  const setActive=(page:string)=>{
    if(page===active||!navigationAllowed())return;
    activeUrl.current=window.location.href;
    const url=new URL(window.location.href);
    for(const key of ['shaykh','qari','rawi','tariq','variant','settings','view'])url.searchParams.delete(key);
    url.searchParams.set('page',page);
    window.history.pushState(window.history.state,'',url);
    activeUrl.current=url.href;setActivePage(page);
  };
  useEffect(()=>{const restore=()=>{const page=new URLSearchParams(window.location.search).get('page')||'';if(page!==active&&!navigationAllowed()){window.history.pushState(window.history.state,'',activeUrl.current);return;}activeUrl.current=window.location.href;const allowed=['profile','mycerts','asaneed','narrators',...((user?.canIssue??user?.role!=='student')?['qurra-diagrams','sanad-explorer']:[]),...(user?.role==='student'?[]:['certs','available-mutoon','mutun-templates','appearance']),...(user?.role==='admin'?['shaykh-sanads','shared-mutoon','content-requests','shared-texts','shared-sanads','extra-sheikhs','users']:[])];setActivePage(allowed.includes(page)?page:user?.role==='student'?'mycerts':'certs');};window.addEventListener('popstate',restore);return()=>window.removeEventListener('popstate',restore);},[user?.role,user?.canIssue,active]);
  const [collapsed,setCollapsed]=useState(()=>localStorage.getItem('asaneed-sidebar')==='collapsed');
  const scopeVersion=useRef(0);
  const person=directory?.accounts.find(a=>a.id===(target||directory.actorId));
  const inspecting=!!directory&&!!target&&target!==directory.actorId;
  const refreshDirectory=async()=>{try{const r=await fetch('/api/workspace-scope');if(!r.ok)throw Error('تعذر تحديث دليل الحسابات');setDirectory(await r.json());}catch(e){toast.error(e instanceof Error?e.message:'تعذر التحديث');}};
  const changeScope=(accountId:string,edit=false)=>{scopeVersion.current++;setWorkspaceSelection({accountId,edit});setData(null);setPrinting(null);setTarget(accountId);setEditInspection(edit);};
  useEffect(()=>{if(!user)return;let current=true;fetch('/api/workspace-scope').then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);return d as WorkspaceDirectory;}).then(d=>{if(!current)return;changeScope(d.actorId);setDirectory(d);}).catch(e=>{if(current)setDirectoryError(e.message);});return()=>{current=false;};},[user?.id]);
  const [printing, setPrinting] = useState<Cert | null>(null);
  const [profileName, setProfileName] = useState('');
  const [editingName,setEditingName]=useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [dark,setDark]=useState(()=>typeof localStorage!=='undefined'&&localStorage.getItem('asaneed-theme')==='dark');
  const [language,setLanguage]=useState<'ar'|'en'>(()=>localStorage.getItem('asaneed-language')==='en'?'en':'ar');
  const tx=(ar:string,en:string)=>language==='ar'?ar:en;
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);localStorage.setItem('asaneed-theme',dark?'dark':'light');},[dark]);
  // Never retain a previous account's certificates or print selection in client state.
  useEffect(()=>{setData(null);setPrinting(null);setDisplayName(null);},[user?.id]);

  useEffect(() => {
    document.documentElement.dir = language==='ar'?'rtl':'ltr';
    document.documentElement.lang = language;
    localStorage.setItem('asaneed-language',language);
  }, [language]);
  useEffect(() => {
    if (!isLoading && !user) loginWithRedirect();
  }, [isLoading, user]);

  const load = useCallback(async () => {
    const requestedUser=user?.id;
    if(!requestedUser||!directory)return;
    const version=scopeVersion.current;
    setLoadError('');setRefreshing(true);
    try {
      const dashboard=await getDashboard({metadataOnly:true});
      if(activeUserId.current===requestedUser&&version===scopeVersion.current)setData(dashboard);
    } catch(e) {
      if(activeUserId.current===requestedUser&&version===scopeVersion.current)setLoadError(e instanceof Error?e.message:'تعذّر تحميل البيانات');
    }finally{if(activeUserId.current===requestedUser&&version===scopeVersion.current)setRefreshing(false);}
  }, [user?.id,directory,target,editInspection]);
  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const isAdmin = !!directory?.isAdmin;


  if(sessionExpired)return <div className="min-h-screen grid place-items-center p-6" dir="rtl"><div role="alert" className="max-w-lg space-y-4 rounded-xl border p-6"><h1 className="text-xl font-bold">انتهت جلسة الدخول</h1><p>سجّل الدخول مرة أخرى للمتابعة. لم تُلغَ صلاحياتك ولم تُحذف بياناتك.</p><Button onClick={()=>loginWithRedirect()}>تسجيل الدخول والمتابعة</Button></div></div>;
  if (isLoading || !user) return <div className="min-h-screen grid place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  if(directoryError)return <div role="alert" className="p-6">{directoryError}<Button onClick={()=>window.location.reload()}>إعادة المحاولة</Button></div>;
  if(!directory)return <div role="status" className="p-6">جارٍ تحميل مساحتك…</div>;

  const shaykhName = displayName || user.name || `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || user.email;

  const isStaff=user.canIssue??user.role!=='student';
  const changeName = async () => {
    if (profileName.trim().length < 2) return toast.error('أدخل اسماً صحيحاً');
    setSavingProfile(true);
    try { await saveProfile({ name: profileName.trim() }); setDisplayName(profileName.trim());setEditingName(false);void refreshDirectory();void load(); toast.success('تم تحديث الاسم'); }
    catch { toast.error('تعذر تحديث الاسم'); }
    finally { setSavingProfile(false); }
  };

  if (printing && data) {
    const linkedSanad = data.asaneed.find((s) => s.id === printing.sanadId);
    const sanad = printing.snapshotChain ? {...(linkedSanad||{id:printing.sanadId,title:'',qiraahName:'',shaykhId:printing.shaykhId}),chain:printing.snapshotChain} : linkedSanad;
    // An administrator previewing someone else's certificate must never become
    // the fallback mujeez merely because the issuer's profile is still loading.
    const issuerFallback=printing.shaykhName||(printing.shaykhId===user.id?shaykhName:'');
    return <CertificatePrint readOnly={inspecting&&!editInspection} cert={printing} sanad={sanad} shaykhName={issuerFallback} onClose={() => setPrinting(null)} onFinalized={result=>{
      setPrinting(current=>current?.id===printing.id?{...current,publicationStatus:'final',snapshotChain:result.chain,snapshotHeading:result.heading,snapshotFormatting:result.formatting}:current);
      void load();
    }} />;
  }

  return (
    <div className={'min-h-screen workspace-shell '+(collapsed?'sidebar-collapsed':'')}>
      <Toaster />
      <WorkspaceSidebar active={active} onSelect={setActive} admin={isAdmin&&!inspecting} staff={isStaff} collapsed={collapsed} onCollapse={()=>setCollapsed(v=>{localStorage.setItem('asaneed-sidebar',v?'expanded':'collapsed');return !v;})} onLogout={()=>{if(navigationAllowed())logout();}} english={language==='en'} dark={dark} onTheme={()=>setDark(v=>!v)} onLanguage={()=>setLanguage(v=>v==='ar'?'en':'ar')}/>
      <header className="studio-header bg-primary text-primary-foreground">
        <div className="container mx-auto px-4 py-3 sm:py-5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="studio-header-brand flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 sm:h-11 sm:w-11 shrink-0 rounded-full bg-accent grid place-items-center"><BookOpen className="h-5 w-5" /></div>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold leading-tight">{tx('منصة الأسانيد والإجازات','Asaneed and Ijazah platform')}</h1>
              <p className="text-xs sm:text-sm opacity-80 truncate">{person?.name||shaykhName}</p>
            </div>
          </div>
          <div className="studio-header-actions flex gap-2 items-center">
          <Button size="sm" variant="outline" className="gap-2 bg-transparent text-white border-white/60 hover:bg-white/15 hover:text-white focus-visible:ring-white" onClick={()=>setDark(v=>!v)}>{dark?<Sun className="h-4 w-4" aria-hidden="true"/>:<Moon className="h-4 w-4" aria-hidden="true"/>}<span>{dark?tx('فاتح','Light'):tx('داكن','Dark')}</span></Button>
          <Button size="sm" variant="outline" className="gap-2 bg-transparent text-white border-white/60 hover:bg-white/15 hover:text-white focus-visible:ring-white" onClick={()=>setLanguage(v=>v==='ar'?'en':'ar')}><Languages className="h-4 w-4" aria-hidden="true"/><span>{language==='ar'?'English':'العربية'}</span></Button>
          <Button variant="ghost" className="shrink-0 px-2 sm:px-4 text-primary-foreground hover:bg-white/10 hover:text-primary-foreground" onClick={() => {if(navigationAllowed())logout();}}>
            <LogOut className="h-4 w-4 sm:me-2" /> <span className="hidden sm:inline">{tx('خروج','Sign out')}</span>
          </Button></div>
        </div>
        <div className="h-1 bg-accent" />
      </header>
      <main className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        {inspecting&&<section className="inspection-banner" role="status"><strong>عرض مساحة المستخدم: {person?.name}</strong><span>{editInspection?'وضع التعديل الإداري مفعّل':'للقراءة فقط'}</span><Button variant="outline" onClick={()=>{if(navigationAllowed())changeScope(target,!editInspection);}}>{editInspection?'العودة للقراءة فقط':'تفعيل التعديل الإداري'}</Button><Button onClick={()=>{if(navigationAllowed()){changeScope(directory.actorId);setActive('certs');}}}>العودة إلى مساحتي</Button></section>}
        {isStaff&&<MatnDecisionNotice/>}
        <Tabs value={active} onValueChange={setActive} dir={language==='ar'?'rtl':'ltr'} key={target+':'+editInspection}>
          <TabsContent value="certs">
            <CertificatesView scopeKey={directory.actorId+':'+target} administrativeView={inspecting} readOnly={inspecting&&!editInspection} loading={refreshing} error={loadError} onRetry={load} data={data} currentUserId={user.id} onChange={load} onPrint={setPrinting} />
          </TabsContent>
          {isStaff&&<TabsContent value="mutun-templates"><MatnTemplateLibrary locale={language} readOnly={inspecting||user.canIssue===false}/></TabsContent>}
          {isStaff&&<TabsContent value="available-mutoon"><MatnCatalogPage/></TabsContent>}
          {isStaff&&<TabsContent value="appearance"><CertificateAppearance onMatn={()=>setActive('available-mutoon')}/></TabsContent>}
          {isAdmin&&!inspecting&&<TabsContent value="shared-mutoon"><MatnCatalogPage admin/></TabsContent>}
          {isAdmin&&!inspecting&&<TabsContent value="content-requests"><MatnCatalogPage admin requestsOnly/></TabsContent>}
          {isAdmin&&!inspecting&&<TabsContent value="shared-texts"><SharedContentPage/></TabsContent>}
          <TabsContent value="asaneed"><IjazahHoldingsView key={user.id+':'+String(inspecting)} adminRefresh={isAdmin&&!inspecting}/></TabsContent>
          <TabsContent value="mycerts"><MyCertificatesPage locale={language} key={user.id} onPrint={setPrinting} onImported={()=>void load()}/></TabsContent>
          <TabsContent value="narrators"><SanadExplorer initialView="narrators" canViewQurra={isStaff} canViewShaykhs={isAdmin&&!inspecting}/></TabsContent>
          {isStaff&&<TabsContent value="sanad-explorer"><SanadExplorer canViewShaykhs={isAdmin&&!inspecting}/></TabsContent>}
          {isAdmin&&!inspecting&&<TabsContent value="shaykh-sanads"><SanadExplorer initialView="sheikhs" canViewShaykhs/></TabsContent>}
          {isStaff&&<TabsContent value="qurra-diagrams"><SanadExplorer initialView="qurra" canViewShaykhs={isAdmin&&!inspecting}/></TabsContent>}
          {isAdmin&&<TabsContent value="shared-sanads"><div className="space-y-5"><RiwayahColorsEditor/><SanadSectionEditor/></div></TabsContent>}
          {isAdmin&&<TabsContent value="extra-sheikhs"><AdditionalShaykhsPage issuers={directory.issuers} onSaved={()=>{void refreshDirectory();void load();}}/></TabsContent>}
          {isAdmin&&!inspecting&&<TabsContent value="users"><SystemAdministration directory={directory} onUpdated={()=>{void refreshDirectory();void load();}} onInspect={(p:WorkspacePerson)=>{changeScope(p.id);setActive('certs');}}/></TabsContent>}
          <TabsContent value="profile"><div className="max-w-3xl space-y-5" dir="rtl">
            <div><h1 className="text-2xl font-bold">الملف الشخصي والإعدادات</h1><p className="mt-1 text-sm text-muted-foreground">إدارة حسابك وأمانه وبيانات ظهورك في الشهادات.</p></div>
            <section aria-labelledby="account-settings-title" className="space-y-3 rounded-lg border p-5"><h2 id="account-settings-title" className="text-lg font-bold">بيانات الحساب</h2><div className="flex items-center justify-between gap-3"><p className="text-sm">الاسم الظاهر: <strong>{shaykhName}</strong></p>{!editingName&&<Button variant="outline" size="icon" aria-label="تعديل الاسم الظاهر" onClick={()=>{setProfileName(shaykhName);setEditingName(true);}}><Pencil className="h-4 w-4"/></Button>}</div><p className="text-sm text-muted-foreground">البريد الإلكتروني: <span dir="ltr">{user.email}</span></p>{editingName&&<div className="space-y-3"><label className="block space-y-1"><span className="text-sm font-medium">الاسم الظاهر</span><Input autoFocus value={profileName} onChange={e=>setProfileName(e.target.value)} /></label><div className="flex gap-2"><Button disabled={savingProfile} onClick={changeName}>حفظ الاسم</Button><Button variant="outline" disabled={savingProfile} onClick={()=>setEditingName(false)}>إلغاء</Button></div></div>}</section>
            {!inspecting&&<AccountUsername key={user.id}/>}
            <section aria-labelledby="security-settings-title" className="space-y-3 rounded-lg border p-5"><h2 id="security-settings-title" className="text-lg font-bold">كلمة المرور والأمان</h2><p className="text-sm text-muted-foreground">عيّن كلمة مرور لحساب الأسانيد أو غيّرها. يمكنك الاستمرار في الدخول باستخدام Google أيضًا. كلمة المرور لا تغيّر كلمة مرور بريدك الإلكتروني.</p><Button asChild><a href="/reset-password">تعيين / إعادة تعيين كلمة المرور</a></Button><p className="text-xs text-muted-foreground">٨ أحرف على الأقل. بعد الحفظ، سجّل الدخول بكلمة المرور الجديدة.</p></section>
            <section aria-labelledby="certificate-settings-title" className="space-y-3"><h2 id="certificate-settings-title" className="text-lg font-bold">ظهورك في الشهادات</h2><ShaykhPrintProfileForm displayName={shaykhName} issuerNumber={directory.accounts.find(a=>a.id===directory.actorId)?.personalIssuerCode} key={user.id} onSaved={()=>{void refreshDirectory();void load();}}/></section>
            {isAdmin&&<details className="rounded-lg border p-5"><summary className="cursor-pointer font-bold">أدوات المشرف</summary><p className="mt-2 text-sm text-muted-foreground">ملفات الخطوط والصور والنسخ الاحتياطي للمنصة.</p><div className="mt-4 space-y-4"><AssetSourcePanel/><DataBackupPanel/></div></details>}
          </div></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
