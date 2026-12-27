const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const assert = require('node:assert/strict');
const out = path.resolve('out');
const server = http.createServer((req,res) => {
  const pathname = new URL(req.url,'http://localhost').pathname;
  const file = path.resolve(out,'.'+(pathname==='/'?'/index.html':pathname));
  if (!file.startsWith(out+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.svg':'image/svg+xml'})[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',async () => {
  let browser;
  try {
    const base=process.env.TEST_MOBILE_ORIGIN || 'http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
    const context=await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
    const p=await context.newPage();
    p.setDefaultTimeout(12000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>Object.defineProperty(navigator,'share',{value:async ({url})=>{window.shared=url}}));
    await p.goto(base+'/?install=1&utm_source=private');
    const guide=p.locator('#install-guide');
    await guide.waitFor();
    await p.evaluate(async ()=> { await navigator.serviceWorker.ready });
    fs.mkdirSync('test-results',{recursive:true});
    for (const [width,height] of [[390,844],[844,390],[768,1024],[1024,768]]) {
      await p.setViewportSize({width,height});
      await p.waitForTimeout(180);
      assert.equal(await guide.evaluate(d=>d.scrollWidth-d.clientWidth),0);
      await p.screenshot({path:'test-results/guide-'+width+'.png'});
    }
    await guide.getByText('English',{exact:true}).click();
    await guide.getByText('Share install link').click();
    assert.equal(await p.evaluate(()=>window.shared),base+'/?install=1');
    await guide.getByText('Open Focuzzz now').click();
    await guide.waitFor({state:'hidden'});
    await p.locator('#timer-toggle-btn').waitFor();
    await p.waitForURL(url=>!url.searchParams.has('install'));
    await p.locator('[data-nav=pulse]').click();
    await p.locator('#open-install-guide').click();
    await p.locator('#install-settings').waitFor();
    await p.keyboard.press('Escape');
    const cached = await p.evaluate(async()=> {
      const names = await caches.keys();
      const key=names.find(k=>k.startsWith('focuzzz-pwa-'));
      return (await (await caches.open(key)).keys()).map(req=>req.url);
    });
    assert.ok(cached.some(k=>k.endsWith('.js')));
    assert.ok(cached.every(k=>k.startsWith(base+'/')&&!k.includes('?')));
    await p.addInitScript(()=>Object.defineProperty(navigator,'standalone',{value:true}));
    await context.setOffline(true);
    await p.goto(base+'/?install=1');
    await p.locator('#timer-toggle-btn').waitFor();
    assert.equal(await guide.isVisible(),false);
    for (const tab of ['courses','tasks','lounge','pulse','focus']) {
      await p.locator('[data-nav='+tab+']').click();
      assert.doesNotMatch(await p.locator('body').innerText(),/road\s*map|رود\s*ماب|خارطة الطريق|مسار التعلم/i);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS install, share, standalone, offline startup and five tabs',base,cached.length);
  } catch(e) { console.error(e); process.exitCode=1; }
  finally { await browser?.close(); server.close(); }
});
