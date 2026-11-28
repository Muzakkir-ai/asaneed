const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const swc = require('next/dist/build/swc');

async function load(file, stubs = {}) {
  const {code} = await swc.transform(fs.readFileSync(file, 'utf8'), {
    filename:file, jsc:{parser:{syntax:'typescript'}}, module:{type:'commonjs'},
  });
  const mod = new Module(__filename,module);
  mod.paths = module.paths;
  mod.require = id=>Object.hasOwn(stubs,id) ? stubs[id] : require(id);
  mod._compile(code,__filename);
  return mod.exports;
}

const origin = 'https://asaneed.example.invalid';
async function authTests() {
  const email = 'fixture@example.invalid';
  let authenticated = false;
  let setupCookie = null;
  let passwordChanges = 0;
  let recoveryRequests = 0;
  let otpCalls=0,exchangeCalls=0;
  const auth = {
    signUp:async input=>{
      assert.deepEqual(input.options.data,{display_name:'Synthetic student'});assert.equal(input.options.emailRedirectTo,origin+'/auth/callback');
      return {data:{session:null},error:null};
    },
    resetPasswordForEmail:async(address,{redirectTo})=>{
      assert.equal(address,email);
      assert.equal(redirectTo,origin+'/auth/callback?flow=recovery');
      recoveryRequests++;
      return {error:null};
    },
    exchangeCodeForSession:async code=>{exchangeCalls++;authenticated=code==='fixture-valid-code';return {error:authenticated?null:new Error('Missing browser verifier')};},
    verifyOtp:async({token_hash,type})=>{
      otpCalls++;authenticated = token_hash==='fixture-token' && ['email','recovery'].includes(type);
      return {error:authenticated ? null : new Error('Expired fixture')};
    },
    getUser:async()=>({data:{user:authenticated ? {email} : null}}),
    updateUser:async()=>{passwordChanges++;return {error:null};},
    signOut:async()=>{authenticated=false;},
  };
  const server = {createClient:async()=>({auth})};
  const authConfig = {appOrigin:origin,validEmail:value=>value===email,validPassword:value=>value.length>=8};
  const setup = {readSetupCookie:async()=>setupCookie};
  const routeStubs = {'../../../lib/account-setup':setup,'../../../lib/supabase/server':server,'../../../lib/auth':authConfig};
  const confirm = await load('app/auth/confirm/route.ts',routeStubs);
  const callback = await load('app/auth/callback/route.ts',routeStubs);
  const login = await load('app/login/actions.ts',{
    '../../lib/account-setup':setup,'../../lib/supabase/server':server,'../../lib/auth':authConfig,
    '../../lib/username-login':{loginEmail:async(_client,value)=>value==='fixture_user' ? email : null},
    'next/navigation':{redirect:location=>{throw Object.assign(new Error('Redirect'),{location});}},
  });
  const confirmAt = async query=>(await confirm.GET({nextUrl:new URL(origin+'/auth/confirm?'+query)})).headers.get('location');
  const form = values=>{const body=new FormData();for(const [key,value] of Object.entries(values))body.set(key,value);return body;};
  const password = {password:'fixture-password',confirmPassword:'fixture-password'};
  const redirectsTo = location=>error=>error.location===location;
  await assert.rejects(()=>login.register(form({name:'Synthetic student',email,...password})),redirectsTo('/login?notice=signup'));
  for(const identifier of ['unknown','fixture_user']) {
    await assert.rejects(()=>login.requestReset(form({email:identifier})),redirectsTo('/forgot-password?notice=sent'));
  }
  assert.equal(recoveryRequests,1);
  await assert.rejects(()=>login.updatePassword(form(password)),redirectsTo('/forgot-password?error=expired'));
  assert.equal(passwordChanges,0);
  assert.equal(await confirmAt('token_hash=expired&type=recovery'),origin+'/login?error=expired');
  assert.equal(await confirmAt('token_hash=fixture-token&type=recovery'),origin+'/reset-password');
  await assert.rejects(()=>login.updatePassword(form(password)),redirectsTo('/login?notice=password'));
  assert.equal(passwordChanges,1);
  assert.equal(authenticated,false);
  assert.equal(await confirmAt('token_hash=fixture-token&type=email'),origin+'/studio');
  setupCookie = {username:'fixture_user',code:'fixture-code'};
  assert.equal(await confirmAt('token_hash=fixture-token&type=email'),origin+'/activate-account');
  const confirmResult=await confirm.GET({nextUrl:new URL(origin+'/auth/confirm?token_hash=fixture-token&type=email')});
  assert.equal(confirmResult.headers.get('cache-control'),'no-store');assert.equal(confirmResult.headers.get('referrer-policy'),'no-referrer');
  const before=otpCalls;
  for(const query of ['type=email','token_hash=fixture-token&type=invalid','token_hash='+ 'a'.repeat(4096)+'&type=email'])assert.equal(await confirmAt(query),origin+'/login?error=expired');
  assert.equal(otpCalls,before);
  const wrongBrowser = await callback.GET({nextUrl:new URL(origin+'/auth/callback?code=fixture')});
  assert.equal(wrongBrowser.headers.get('location'),origin+'/login?error=expired');
  const callbackAt=async query=>callback.GET({nextUrl:new URL(origin+'/auth/callback?'+query)});
  assert.equal((await callbackAt('code=fixture-valid-code')).headers.get('location'),origin+'/activate-account');
  setupCookie=null;
  const recovery=await callbackAt('code=fixture-valid-code&flow=recovery');assert.equal(recovery.headers.get('location'),origin+'/reset-password');assert.equal(recovery.headers.get('cache-control'),'no-store');assert.equal(recovery.headers.get('referrer-policy'),'no-referrer');
  assert.equal((await callbackAt('code=fixture-valid-code')).headers.get('location'),origin+'/studio');
  const beforeExchange=exchangeCalls;assert.equal((await callbackAt('code='+ 'x'.repeat(4096))).headers.get('location'),origin+'/login?error=expired');assert.equal(exchangeCalls,beforeExchange);
}


(async()=>{await swc.loadBindings();await authTests();console.log('PASS: signup, password recovery, confirmation and PKCE routing, expired and oversized tokens, private response headers');})().catch(error=>{console.error(error);process.exitCode=1;});
