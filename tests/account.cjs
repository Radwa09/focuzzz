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
 const uid=crypto.randomUUID(), room=crypto.randomUUID(),host=crypto.randomUUID();
 const user={id:uid,aud:'authenticated',role:'authenticated',email:'user@example.invalid',user_metadata:{full_name:'Tester'},app_metadata:{}};
 let deny=true;
 p.setDefaultTimeout(7000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.routeWebSocket('**/*',ws=>{});
 await p.route('**/*',async r=>{
   const req=r.request(), url=new URL(req.url());
   if(url.origin===base) return r.continue();
   const table=url.pathname.split('/').pop(),method=req.method();
   requests.push(method+' '+table);
   const ok=json=>r.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}});
   if(table==='token')return ok({access_token:'demo',refresh_token:'demo',expires_in:3600,token_type:'bearer',user});
   if(table==='user')return ok(user);
   if(table==='profiles' && url.searchParams.get('id')==='eq.'+uid)return ok({id:uid,display_name:'Tester',daily_goal_minutes:180});
   if(table==='room_directory')return ok([{id:room,name:'Classroom',state:'member',members:1,capacity:50}]);
   if(table==='is_room_member')return ok(true);
   if(table==='post_room_message' && method==='POST'){
     if(deny)return r.fulfill({status:403,json:{code:'42501',message:'denied'}});
     return ok({id:crypto.randomUUID()});
   }
   return ok([]);
 });
 try{
 await p.goto(base);
 await p.locator('#timer-toggle-btn').waitFor();
 await p.locator('[data-nav=lounge]').click();
 await p.locator('#room-sign-in').click();
 await p.locator('#auth-email').fill(user.email);
 await p.locator('#auth-pass').fill('test-account1');
 await p.locator('form button[type=submit]').click();
 await p.locator('[data-nav=lounge]').click();
 await p.getByText('Classroom',{exact:true}).first().waitFor();
 assert.ok(!requests.includes('POST room_members'));
 await p.getByRole('button',{name:'Join',exact:true}).first().click();
 await p.getByRole('button',{name:/chat/i}).first().click();
 const input=p.locator('main form input').first();
 await input.fill('Draft survives failure');
 await input.press('Enter');
 await p.getByText(/Message not sent/).waitFor();
 assert.equal(await input.inputValue(),'Draft survives failure');
 deny=false;
 await input.press('Enter');
 await p.getByText('Draft survives failure',{exact:true}).waitFor();
 assert.equal(await input.inputValue(),'');
 assert.ok(!requests.some(req=>/tracks|skill_progress|skills/.test(req)));
 assert.deepEqual(errors,[]);
 console.log('PASS sign-in, no auto-join, confirmed membership, failed/successful chat',requests);
 } catch(e) { console.error(await p.locator('body').innerText(),requests,errors); throw e; }
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.close()}
});
