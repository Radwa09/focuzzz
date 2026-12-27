// Exercise cold start, countdown completion while offline, retry after a lost acknowledgement.
const {chromium}=require('playwright');
const fs=require('node:fs'), http=require('node:http'), path=require('node:path'), assert=require('node:assert/strict');
const out=path.resolve('out');
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(out,url.pathname==='/'?'index.html':'.'+url.pathname);
  if(!file.startsWith(out+path.sep)||!fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type',({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png'})[path.extname(file)]||'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try {
  const base=process.env.TEST_MOBILE_ORIGIN || 'http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const uid=crypto.randomUUID(), id=crypto.randomUUID(), writes=[], errors=[];
  const user={id:uid,aud:'authenticated',role:'authenticated',email:'tester@example.invalid',user_metadata:{},app_metadata:{}};
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.routeWebSocket('**/*',()=>{});
  await p.route('**/*',async r=>{
    const req=r.request(), url=new URL(req.url());
    if(url.origin===base) return r.continue();
    const table=url.pathname.split('/').pop();
    if(table==='mobile_record_focus'){
      writes.push(req.postDataJSON());
      if(writes.length===1) return r.fulfill({status:503,json:{message:'lost reply'}});
      return r.fulfill({json:id});
    }
    if(table==='user')return r.fulfill({json:user});
    if(table==='token')return r.fulfill({json:{user,access_token:'fake',refresh_token:'demo',token_type:'bearer',expires_in:3600}});
    if(table==='profiles')return r.fulfill({json:{id:uid,display_name:'Tester'}});
    return r.fulfill({json:[]});
  });
  await p.addInitScript(({uid,id,user})=>{
    Object.defineProperty(navigator,'onLine',{configurable:true,get:()=>!!window.connected});
    if(localStorage.getItem('init'))return;
    localStorage.setItem('init','1');
    localStorage.setItem('sb-jmlywnencedbherpyayr-auth-token',JSON.stringify({access_token:'fake',refresh_token:'demo',token_type:'bearer',expires_at:Math.floor(Date.now()/1000)+3600,user}));
    localStorage.setItem('focuzzz_active_timer_v2', JSON.stringify({sessionId:id,ownerId:uid,mode:25,run:true,startTime:Date.now()-1520000,pausedElapsedMs:0,targetDurationMs:1500000,sessionType:'focus'}));
  },{uid,id,user});
  await p.goto(base);
  const queued=()=>p.evaluate(uid=>JSON.parse(localStorage.getItem('fz_pwa_outbox_'+uid)||'[]'),uid);
  await p.waitForFunction(uid=>JSON.parse(localStorage.getItem('fz_pwa_outbox_'+uid)||'[]').length===1,uid);
  const [row]=await queued();
  assert.equal(row.id,id);
  assert.equal(row.record.durationSeconds,1500);
  assert.equal(writes.length,0);
  await p.reload();
  await p.locator('#timer-toggle-btn').waitFor();
  assert.equal((await queued()).length,1);
  await p.evaluate(()=>{window.connected=true;window.dispatchEvent(new Event('online'));});
  await p.waitForFunction(uid=>JSON.parse(localStorage.getItem('fz_pwa_outbox_'+uid)||'[]').length===0,uid);
  assert.equal(writes.length,2);
  assert.ok(writes.every(w=>w.p_id===id&&w.p_user===uid&&w.p_seconds===1500));
  assert.equal(await p.evaluate(uid=>JSON.parse(localStorage.getItem('fz_pwa_sessions_'+uid)).length,uid),1);
  assert.deepEqual(errors,[]);
  console.log('PASS 25m offline completion, restart, transient failure, automatic retry, stable id, one history entry');
 } catch(e){console.error(String(e).slice(0,340),e.stack?.split('\n').slice(-2));process.exitCode=1}
 finally{await browser?.close();server.close()}
});
