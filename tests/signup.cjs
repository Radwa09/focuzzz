const {chromium}=require('playwright');
const fs=require('fs'), path=require('path'), http=require('http'), assert=require('node:assert/strict');
const out=path.resolve('out');
const server=http.createServer((req,res)=>{
 const file=path.resolve(out,'.'+new URL(req.url,'http://localhost').pathname);
 const target=file===out?path.join(out,'index.html'):file;
 if(!target.startsWith(out+path.sep)||!fs.existsSync(target)||!fs.statSync(target).isFile())return res.writeHead(404).end();
 res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'})[path.extname(target)]||'text/plain');
 fs.createReadStream(target).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
 const base='http://127.0.0.1:'+server.address().port;
 const p=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 const errors=[],requests=[];
 const uid=crypto.randomUUID(), room=crypto.randomUUID();
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'user@example.invalid',user_metadata:{full_name:'Tester'},app_metadata:{}};
 let outcome='reject';
 p.setDefaultTimeout(7000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.routeWebSocket('**/*',ws=>{});
 await p.route('**/*',async r=>{
   const req=r.request(), url=new URL(req.url());
   if(url.origin===base) return r.continue();
   const table=url.pathname.split('/').pop(),method=req.method();
   requests.push(method+' '+table);
   const ok=json=>r.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
   if(table==='settings') return ok({external:{google:true,email:true}});
   if(table==='signup') {
     assert.equal(url.searchParams.get('redirect_to'),'app.focuzzz.mobile://auth/callback');
     assert.equal(req.postDataJSON().email,user.email);
     if(outcome==='reject') return r.fulfill({status:422,json:{message:'Please retry signup'}});
     if(outcome==='confirm') return ok(user);
     return ok({access_token:'demo',refresh_token:'demo',expires_in:3600,token_type:'bearer',user});
   }
   if(table==='mobile_save_task') return ok(req.postDataJSON().p_id);
   if(table==='token')return ok({access_token:'demo',refresh_token:'demo',expires_in:3600,token_type:'bearer',user});
   if(table==='user')return ok(user);
   if(table==='profiles' && url.searchParams.get('id')==='eq.'+uid)return ok({id:uid,display_name:'Tester',daily_goal_minutes:180});
   if(table==='room_directory')return ok([{id:room,name:'Classroom',state:'member',members:1,capacity:50}]);
   if(table==='is_room_member')return ok(true);
   return ok([]);
 });
 try{
 const task={id:crypto.randomUUID(),title:'Guest task',tag:'study',min:25,done:false};
 await p.addInitScript(task=>{
   // Simulate the Android bridge, never navigate to an actual OAuth provider.
   window.androidBridge={};
   window.listeners={};
   const plugin=(name,methods)=>({name,methods:methods.map(name=>({name,rtype:name==='addListener'?'callback':'promise'}))});
   window.Capacitor={
     PluginHeaders:[
       plugin('App',['addListener','getLaunchUrl','removeListener']),
       plugin('AuthBrowser',['open']),
       plugin('FocusBlocker',['setLang','getStatus','setSessionActive','hideTimerNotification']),
       plugin('LocalNotifications',['checkPermissions','listChannels','createChannel','cancel','removeDeliveredNotificationsById']),
     ],
     nativeCallback:(_,method,options,cb)=>{window.listeners[options.eventName]=cb;return options.eventName;},
     nativePromise:async(name,method,options)=>{
       if(name==='AuthBrowser') window.oauthUrl=options.url;
       return {};
     },
   };
   if (!localStorage.getItem('init')) {
     localStorage.setItem('fz_pwa_guest_tasks',JSON.stringify([task]));
     localStorage.setItem('init','true');
   }
 },task);
 await p.goto(base);
 const fill=async()=>{
   await p.locator('#auth-name').fill('Tester');
   await p.locator('#auth-email').fill(user.email);
   await p.locator('#auth-pass').fill('test-account1');
   await p.locator('#auth-pass-confirm').fill('test-account1');
 };
 const submit=()=>p.locator('form button[type=submit]').click();
 await p.locator('#timer-toggle-btn').waitFor();
 await p.locator('[data-nav=lounge]').click();
 await p.locator('#room-create-account').click();
 await fill();
 await p.context().setOffline(true);
 await submit();
 await p.getByText(/offline/).waitFor();
 await p.context().setOffline(false);
 await submit();
 await p.getByText('Please retry signup').waitFor();
 assert.equal(await p.locator('#auth-email').inputValue(),user.email);
 outcome='confirm';
 await submit();
 await p.getByText(/Open the confirmation email/).waitFor();
 assert.equal(await p.locator('#auth-pass').inputValue(),'');
 assert.ok(!requests.includes('POST room_directory'));
 await p.locator('#guest-demo-btn').click();
 await p.locator('[data-nav=tasks]').click();
 await p.getByText(task.title).waitFor();
 await p.locator('[data-nav=lounge]').click();
 await p.locator('#room-create-account').click();
 await fill();
 outcome='success';
 await submit();
 await p.getByText('Classroom',{exact:true}).first().waitFor();
 assert.equal(requests.filter(r=>r==='POST mobile_save_task').length,1);
 await p.reload();
 await p.locator('[data-nav=lounge]').click();
 await p.getByText('Classroom',{exact:true}).first().waitFor();
 assert.equal(requests.filter(r=>r==='POST mobile_save_task').length,1);
 assert.deepEqual(errors,[]);
 await p.evaluate(()=>localStorage.clear());
 await p.reload();
 await p.locator('[data-nav=lounge]').click();
 await p.locator('#room-sign-in').click();
 await p.evaluate(()=>window.listeners.backButton({}));
 await p.locator('#timer-toggle-btn').waitFor();
 await p.locator('[data-nav=lounge]').click();
 await p.locator('#room-sign-in').click();
 await p.locator('#auth-google').click();
 await p.waitForFunction(()=>!!window.oauthUrl);
 const url=new URL(await p.evaluate(()=>window.oauthUrl));
 assert.equal(url.pathname,'/auth/v1/authorize');
 assert.equal(url.searchParams.get('redirect_to'),'app.focuzzz.mobile://auth/callback');
 assert.ok(url.searchParams.get('code_challenge'));
 assert.equal(p.url(),base+'/');
 await p.evaluate(()=>window.listeners.appUrlOpen({url:'app.focuzzz.mobile://auth/callback?error=access_denied'}));
 await p.locator('#auth-email').waitFor();
 await p.evaluate(()=>window.listeners.appUrlOpen({url:'app.focuzzz.mobile://auth/callback?code=test'}));
 await p.getByText('Classroom',{exact:true}).first().waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS Android back, external Google launch and callback recovery (mock bridge)');
 console.log('PASS optional signup, offline, retry, email verification, guest data, restored account and room access');
 } catch(e) { console.error(await p.locator('body').innerText(),requests,errors); throw e; }
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.close()}
});
