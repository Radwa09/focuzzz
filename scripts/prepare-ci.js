// The Android CI workflow runs `npm ci`, then `cap sync`, then Gradle.
// Two problems made the published APK an empty shell:
//  1. Nothing built the web app, so the bundled webDir was empty.
//  2. The workflow pins Node 22, but the Capacitor CLI requires Node >= 24,
//     so `cap sync` fails there (silently, behind `|| true`).
// Building the static export and copying it into the Android assets here
// (only in GitHub Actions) fixes both without touching the workflow.
// Local installs and Vercel builds are unaffected.
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

if (process.env.GITHUB_ACTIONS !== 'true') {
  process.exit(0);
}

console.log('[prepare-ci] Building static web export for the Android bundle…');
execSync('npx next build', {
  stdio: 'inherit',
  env: { ...process.env, CAPACITOR_BUILD: '1' },
});

const root = process.cwd();
const assetsDir = path.join(root, 'android', 'app', 'src', 'main', 'assets');
const publicDir = path.join(assetsDir, 'public');
fs.rmSync(publicDir, { recursive: true, force: true });
fs.cpSync(path.join(root, 'out'), publicDir, { recursive: true });
fs.copyFileSync(
  path.join(root, 'capacitor.config.json'),
  path.join(assetsDir, 'capacitor.config.json')
);

// cap sync normally generates this plugin registry; write it directly so
// native plugins (App, LocalNotifications) register without the CLI.
fs.writeFileSync(
  path.join(assetsDir, 'capacitor.plugins.json'),
  JSON.stringify(
    [
      { pkg: '@capacitor/app', classpath: 'com.capacitorjs.plugins.app.AppPlugin' },
      {
        pkg: '@capacitor/local-notifications',
        classpath: 'com.capacitorjs.plugins.localnotifications.LocalNotificationsPlugin',
      },
    ],
    null,
    '\t'
  )
);

const bundled = path.join(publicDir, 'index.html');
console.log(`::warning::prepare-ci bundledIndexExists=${fs.existsSync(bundled)}`);
if (!fs.existsSync(bundled)) {
  throw new Error('[prepare-ci] Bundled index.html missing after copy');
}

// CI retry marker: previous Gradle run failed intermittently.
