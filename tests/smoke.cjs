const {chromium}=require('playwright');
const fs=require('fs'), path=require('node:path'), http=require('http'), assert=require('node:assert/strict');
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
 for(const [lang,width,height] of [['en',360,740],['ar',320,640],['en',412,915],['en',480,300],['ar',568,320],['en',844,390],['ar',768,1024],['en',1024,768],['ar',1366,1024]]) {
 const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'});
 fs.mkdirSync('test-results',{recursive:true});
 const errors=[];
 p.setDefaultTimeout(4500);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.fulfill({json:[]}));
 await p.addInitScript(l=>localStorage.setItem('fz_pwa_lang',JSON.stringify(l)),lang);
 await p.goto(base);
 const snap=async key=>p.screenshot({path:'test-results/mobile-'+width+'-'+key+'.png'});
 await p.locator('#timer-toggle-btn').waitFor();
 assert.equal(await p.locator('#auth-email,#welcome-signin-btn').count(),0);
 for(const tab of ['focus','pulse','courses','lounge','tasks']){
 await p.locator('[data-nav='+tab+']').click();
 await p.waitForTimeout(300);
 const info=await p.locator('main').evaluate(m=>[m.scrollWidth-m.clientWidth,m.scrollTop,m.innerText.slice(0,50)]);
 console.log(width,tab,info);
 if (tab==='focus') {
   const button=await p.locator('#timer-toggle-btn').boundingBox(), nav=await p.locator('nav').boundingBox();
   console.log('Start button clearance',Math.round(nav.y-button.y-button.height));
   assert.ok(button.y+button.height<=nav.y);
 }
 assert.equal(info[0],0);
 assert.equal(info[1],0);
 assert.doesNotMatch(await p.locator('main').innerText(), /roadmap|رود ماب|مسار التعلم/i);
 if (tab === 'lounge') {
   await p.locator('#room-create-account').click();
   await p.locator('#auth-pass-confirm').waitFor();
   await snap('signup');
   await p.locator('#auth-back').click();
   await p.locator('#timer-toggle-btn').waitFor();
   await p.locator('[data-nav=lounge]').click();
 }
 await snap(tab);
 }
 await p.locator('main button').filter({hasText:/\+/}).first().click();
 await p.locator('input[type=text]').first().fill('SQL practice 123');
 await snap('form');
 await p.locator('input[type=text]').first().press('Enter');
 await p.locator('article').first().waitFor();
 await p.locator('button[aria-pressed]').first().click();
 await p.reload();
 await p.locator('[data-nav=tasks]').click();
 assert.equal(await p.locator('article button[aria-pressed]').first().getAttribute('aria-pressed'),'true');
 await p.locator('article button').last().click();
 assert.equal(await p.locator('article').count(),0);
 await p.locator('.bottom-36 button').click();
 assert.equal(await p.locator('article').count(),1);
 await p.locator('[data-nav=focus]').click();
 await p.locator('#timer-toggle-btn').click();
 await p.locator('#immersive-focus-overlay').waitFor();
 await snap('running');
 const checkSession = async () => {
   const viewport = p.viewportSize();
   for (const id of ['immersive-timer-clock','hold-to-exit-btn']) {
     const box = await p.locator('#'+id).boundingBox();
     assert.ok(box && box.y >= 0 && box.x >= 0 && box.x+box.width <= viewport.width && box.y+box.height <= viewport.height,
       id+' clipped at '+JSON.stringify(viewport)+' '+JSON.stringify(box));
   }
 };
 await checkSession();
 await p.setViewportSize({width:height,height:width});
 await p.waitForTimeout(300);
 await checkSession();
 await snap('rotated');
 await p.reload();
 await p.locator('#immersive-focus-overlay').waitFor();
 assert.deepEqual(errors,[]);
 await p.close();
 }
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.close()}
});
