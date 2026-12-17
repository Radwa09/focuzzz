// The Android CI workflow runs `npm ci` then `cap sync`, but never builds
// the web app, so the APK would bundle an empty webDir. Building the static
// export here (only in GitHub Actions) makes `cap sync` pick up out/.
// Local installs and Vercel builds are unaffected.
const { execSync } = require('node:child_process');

if (process.env.GITHUB_ACTIONS !== 'true') {
  process.exit(0);
}

console.log('[prepare-ci] Building static web export for the Android bundle…');
execSync('npx next build', {
  stdio: 'inherit',
  env: { ...process.env, CAPACITOR_BUILD: '1' },
});

try {
  const out = execSync('npx cap sync android', { encoding: 'utf8' });
  console.log('::warning::prepare-ci cap sync ok');
} catch (e) {
  const detail = `${e.stdout || ''} ${e.stderr || ''}`.replace(/\s+/g, ' ').slice(-600);
  console.log(`::warning::prepare-ci cap sync failed: ${detail}`);
}

const fs = require('node:fs');
const path = require('node:path');
const outIndex = path.join(process.cwd(), 'out', 'index.html');
const bundled = path.join(process.cwd(), 'android', 'app', 'src', 'main', 'assets', 'public', 'index.html');
console.log(`::warning::prepare-ci cwd=${process.cwd()} outIndexExists=${fs.existsSync(outIndex)} bundledIndexExists=${fs.existsSync(bundled)}`);
