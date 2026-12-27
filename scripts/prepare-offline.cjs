// Finalize the service worker only in the exported application.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const out = path.resolve('out');
const template = fs.readFileSync('public/sw.js', 'utf8');
const assets = fs.readdirSync(path.join(out, '_next/static'), { recursive: true })
  .filter(file => /\.(js|css|woff2?)$/.test(file))
  .map(file => '/_next/static/' + file.replaceAll('\\', '/')).sort();
if (!assets.length) throw new Error('Missing static assets');
const hash = crypto.createHash('sha256').update(template).update(fs.readFileSync(path.join(out, 'index.html')));
for (const asset of assets) hash.update(asset);
const version = hash.digest('hex').slice(0, 16);
fs.writeFileSync(path.join(out, 'sw.js'), template
  .replace('focuzzz-pwa-v10', 'focuzzz-pwa-' + version)
  .replace('const PRECACHE_URLS = [', 'const PRECACHE_URLS = [' + JSON.stringify(assets).slice(1, -1) + ','));
