# Focuzzz mobile release checks

Based on Radwa09/focuzzz at 171d6c9eb93786df71d8fa08d24a1971dc5632cb. The Android app bundles a static Next.js export and connects directly to Supabase. It does not use the cookie-based Pathly API.

## Build

Use Node 24, JDK 21 and Android platform 37. From the root of this standalone project, run `npm ci`, `npm test` and `npm run build:capacitor`. In the android directory run `./gradlew assembleDebug` or `gradlew.bat assembleDebug` on Windows. Do not publish the debug key as a production signing key.

The Android workflow now builds once and fails if Capacitor sync or plugin registration fails. The existing main-branch workflow publishes releases, so verify on a staging project first.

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
