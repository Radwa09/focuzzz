# Focuzzz mobile release checks

Based on Radwa09/focuzzz at 171d6c9eb93786df71d8fa08d24a1971dc5632cb. The Android app bundles a static Next.js export and connects directly to Supabase. It does not use the cookie-based Pathly API.

## Direct Android updates

Focuzzz Stable uses `app.focuzzz.mobile.direct` starting with build 5. The store package is separate. Older downloaded 1.1.1 and 1.1.2 builds used different, temporary debug keys. Keep the old app installed during migration. Finish the session, connect to the network and sign into the same account in both apps. Choose Stable for the sign-in link when prompted. Verify tasks and focus history in Stable. Guest preferences, unsynced data and local video progress remain in the old app. No uninstall is required.

1. Use Node 24, JDK 21 and Android platform 37. Increment Android versionCode and versionName and the mobile version constants for each update. Run `npm ci`, `npm test`, `npm run build:capacitor`, then `./gradlew -Pdirect assembleRelease` inside android. Alternatively, extract the matching GitHub Actions artifact `Focuzzz-Android-unsigned` after verifying its digest.
2. On the Windows signing computer, run the following command from the project root with the real paths for the unsigned input, previous signed APK and new output.

```powershell
./scripts/sign-direct.ps1 -Apk Focuzzz-unsigned.apk -Previous Focuzzz-Stable-1.1.3.apk -Output Focuzzz-Stable-1.1.4.apk
```

3. The first build (5) omits `-Previous`. The signer checks package, signature and increasing version. Keep the certificate SHA-256 pinned to `dfcdc342e8add15a45fe043eeea7dc930a1d2758ec9ebaaccb3a165933893dff`. Install over the existing Stable app and verify local data. Never distribute a debug build as an update. The main branch skips store publishing when store credentials are absent or the commit is marked [mobile web].
4. The signing key is in the signing user's private `.focuzzz-signing` folder. The Windows-protected password is tied to that Windows profile. Before replacing the computer or reinstalling Windows, run `./scripts/backup-signing.ps1 -Destination X:/Focuzzz-backup.p12` to an offline drive with a new password of at least 14 characters stored separately in a password manager. The script changes the password on a temporary copy, verifies the alias and preserves the original. Keep secrets outside the repository. Restore the keystore under the filename `focuzzz.p12` in a private folder with the same name on the new PC. Restore the encrypted password using `Read-Host -AsSecureString | ConvertFrom-SecureString | Set-Content "$HOME/.focuzzz-signing/release.dpapi"`. Confirm the certificate fingerprint and alias `focuzzz` before publishing.

## iPhone and iPad

Run `npm ci` and `npm run build:ios` on macOS to generate the Swift package links and bundle the app. Open `ios/App/App.xcodeproj` in Xcode. Select the App target and a signing team. Choose a registered device and enable automatic signing for local installation. The iOS workflow builds for iOS 16+ and produces a simulator archive and an unsigned device IPA. Install the extracted simulator App.app on a booted simulator with `xcrun simctl install booted App.app`. Physical devices need Apple signing. Android app blocking and the live Android notification are platform-specific. iOS schedules the session-end alert.

## Backend rollout

1. This version targets the shared web project with open/completed tasks, focus_intervals, user_preferences, room_directory and the existing Focuzzz profile/course columns. Run supabase/mobile_consistency.sql once as a transaction after testing against a copy. Do not replay the legacy setup scripts over this schema.
2. Personal focus time is imported by UUID. Retry is idempotent. Breaks remain on the device. Imported sessions do not submit competitive room scores. Offline sessions contain total active time, so the imported interval ends at completion and cannot reproduce individual pauses across midnight.
3. Account deletion uses the web ownership checks before deleting the shared Auth row. Review storage ownership and foreign keys first. A blocked delete rolls back. Use existing trusted profile IDs to administer staff roles.
4. Allow the exact URL `app.focuzzz.mobile://auth/callback` and deployed web origins with a trailing slash in Supabase Auth. Test password recovery and sign-in on the device that requested the link. Google requires an enabled provider.
5. Enable Realtime for tasks, study_sessions, profiles, courses, course_progress, room_members and friendships. Rooms use the server approval and invite procedures. Chat broadcasts only a refresh signal. Presence channels still require separate authorization before sharing confidential status.
6. On a physical Android device, allow notifications and start a session. Check the live clock while studying, after locking, pausing, resuming and switching to a break. Android may delay completion if precise alarms are disabled. The public version of the card omits the task title when Android hides sensitive content. The full card follows device privacy settings.

## Verification

- `npm test` runs Supabase client tests with a local HTTP transport.
- With Playwright installed run `node tests/smoke.cjs`, `node tests/signup.cjs` and `node tests/account.cjs` after building. Set CHROMIUM_PATH or install Chromium via Playwright. Tests intercept external calls.
- Run `node /absolute/path/to/mobile/tests/database.mjs` from the shared web repository with its integration harness and dependencies installed. This tests the migration on disposable PGlite tables and two fake accounts.
- Real production account writes, provider redirects, the Android keyboard, system back behavior, alarms, and native app blocking still require staging or device checks. Pending changes are stored on this device and retry on reconnect. Do not clear app storage before sync completes.
