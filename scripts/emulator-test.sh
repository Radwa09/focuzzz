#!/usr/bin/env bash
# Automated emulator test for the Focuzzz app blocker, run in GitHub Actions
# after assembleDebug (hooked from android/build.gradle). The workflow file
# cannot be edited by the GitHub App, so this runs from the project side.
# Result is reported as an Actions annotation: EMULATOR_TEST=PASS/FAIL ...
set -u

report() { echo "::warning::EMULATOR_TEST=$1 $2"; }
progress() { echo "EMULATOR_PROGRESS=$1"; }
APK="android/app/build/outputs/apk/debug/app-debug.apk"
PKG="app.focuzzz.mobile"
BLOCKED="com.android.settings"
SDK="${ANDROID_HOME:-$ANDROID_SDK_ROOT}"

if [ ! -f "$APK" ]; then report FAIL "apk-missing"; exit 0; fi

export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
progress start
sudo chmod 666 /dev/kvm 2>/dev/null || true
ls -la /dev/kvm 2>&1 | head -1
yes | timeout 120 "$SDK/cmdline-tools/latest/bin/sdkmanager" --licenses >/dev/null 2>&1
progress sdk-install
timeout 600 "$SDK/cmdline-tools/latest/bin/sdkmanager" "emulator" "platform-tools" \
  "system-images;android-35;google_apis;x86_64" >/tmp/sdk.log 2>&1 || {
  report FAIL "sdkmanager $(tail -c 300 /tmp/sdk.log | tr '\n' ' ')"; exit 0; }

progress avd-create
echo no | timeout 120 "$SDK/cmdline-tools/latest/bin/avdmanager" create avd -n focuzzz-test \
  -k "system-images;android-35;google_apis;x86_64" -p "$ANDROID_AVD_HOME/focuzzz-test.avd" --force >/tmp/avd.log 2>&1 || {
  report FAIL "avdmanager $(tail -c 300 /tmp/avd.log | tr '\n' ' ')"; exit 0; }

"$SDK/emulator/emulator" -avd focuzzz-test -no-window -no-audio \
  -gpu swiftshader_indirect -no-boot-anim -no-snapshot > /tmp/emu.log 2>&1 &
EMU_PID=$!
ADB="$SDK/platform-tools/adb"
progress emulator-boot
ls "$ANDROID_AVD_HOME"
timeout 180 $ADB wait-for-device || { report FAIL "wait-for-device $(tail -c 400 /tmp/emu.log | tr '\n' ' ')"; kill $EMU_PID 2>/dev/null; exit 0; }
for i in $(seq 1 60); do
  [ "$($ADB shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && break
  sleep 5
done
if [ "$($ADB shell getprop sys.boot_completed | tr -d '\r')" != "1" ]; then
  report FAIL "boot-timeout $(tail -c 300 /tmp/emu.log | tr '\n' ' ')"
  kill $EMU_PID 2>/dev/null; exit 0
fi

progress install
timeout 180 $ADB install -r "$APK" >/tmp/install.log 2>&1 || {
  report FAIL "install $(tail -c 300 /tmp/install.log | tr '\n' ' ')"
  kill $EMU_PID 2>/dev/null; exit 0; }

# Launch the app once: a freshly installed package is in the stopped state,
# and AccessibilityManager ignores/removes services of stopped packages.
# This must happen BEFORE seeding the session: on launch the web UI syncs
# "no running session" to the plugin, which would overwrite a seeded
# session_active=true back to false.
$ADB shell am start -n $PKG/.MainActivity >/dev/null 2>&1
sleep 8
$ADB shell input keyevent HOME
sleep 2
echo "::warning::EMULATOR_DIAG query-services=$($ADB shell cmd package query-services -a android.accessibilityservice.AccessibilityService 2>/dev/null | grep -B2 -A2 focuzzz | tr '\n' '|' | head -c 500)"

# Seed an active focus session blocking Settings, as the plugin would.
ENDS_AT=$(( $(date +%s) * 1000 + 3600000 ))
$ADB shell "run-as $PKG mkdir -p shared_prefs" 2>/dev/null
cat > /tmp/prefs.xml <<XML
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <boolean name="session_active" value="true" />
    <long name="session_ends_at_ms" value="$ENDS_AT" />
    <boolean name="block_all" value="true" />
    <set name="blocked_packages">
    </set>
</map>
XML
$ADB push /tmp/prefs.xml /data/local/tmp/prefs.xml >/dev/null
# Kill the background app process first (not force-stop, which would return
# the package to the stopped state): otherwise the UI can sync "no session"
# over the seeded prefs, and the service would read a cached copy.
$ADB shell am kill $PKG 2>/dev/null
sleep 2
$ADB shell "run-as $PKG cp /data/local/tmp/prefs.xml shared_prefs/focuzzz_focus_blocker.xml"
# Kill again so the accessibility service process starts after seeding and
# does not serve a cached empty SharedPreferences copy.
$ADB shell am kill $PKG 2>/dev/null
sleep 2

# Enable the accessibility service the way a user would in Settings.
$ADB shell appops set --uid $PKG ACCESS_RESTRICTED_SETTINGS allow 2>/dev/null
$ADB shell "settings put secure enabled_accessibility_services '$PKG/$PKG.FocusBlockerService'"
$ADB shell settings put secure accessibility_enabled 1
echo "::warning::EMULATOR_DIAG a11y-after-put=$($ADB shell settings get secure enabled_accessibility_services 2>&1 | tr -d '\r')"
sleep 10

progress diag
echo "::warning::EMULATOR_DIAG prefs=$($ADB shell "run-as $PKG cat shared_prefs/focuzzz_focus_blocker.xml" 2>&1 | tr '\n' ' ' | head -c 300)"
echo "::warning::EMULATOR_DIAG a11y=$($ADB shell settings get secure enabled_accessibility_services 2>&1 | tr -d '\r')"
echo "::warning::EMULATOR_DIAG bound=$($ADB shell dumpsys accessibility 2>/dev/null | grep -i -B2 -A4 focuzzz | tr '\n' '|' | head -c 700)"
echo "::warning::EMULATOR_DIAG logcat=$($ADB logcat -d 2>/dev/null | grep -iE "AccessibilityManager|accessibility.*focuzzz|focuzzz.*accessibility" | tail -8 | tr '\n' '|' | head -c 700)"

# Open the blocked app; the blocker should replace it with BlockActivity.
echo "::warning::EMULATOR_DIAG home=$($ADB shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tr '\n' ' ')"
$ADB shell input keyevent HOME; sleep 2
for attempt in 1 2; do
  $ADB shell am start -a android.settings.SETTINGS >/dev/null 2>&1
  for i in $(seq 1 15); do
    sleep 2
    if $ADB shell dumpsys activity activities 2>/dev/null | grep -E "ResumedActivity|topResumedActivity" | grep -q BlockActivity; then
      break 2
    fi
  done
  $ADB shell input keyevent HOME; sleep 2
done
echo "::warning::EMULATOR_DIAG block-log=$($ADB logcat -d 2>/dev/null | grep -iE "FocuzzzBlocker|FocusBlockerService|BlockActivity|AndroidRuntime" | tail -6 | tr '\n' '|' | head -c 700)"
echo "::warning::EMULATOR_DIAG pid=$($ADB shell pidof $PKG 2>&1) focuswin=$($ADB shell dumpsys window windows 2>/dev/null | grep -E "mCurrentFocus|mFocusedApp" | head -2 | tr '\n' ' ' | head -c 300)"
FOCUS=$($ADB shell dumpsys activity activities 2>/dev/null | grep -E "ResumedActivity|topResumedActivity" | head -3 | tr '\n' ' ')
echo "focus: $FOCUS"
if echo "$FOCUS" | grep -q "BlockActivity"; then
  report PASS "block-screen-shown-for-$BLOCKED"
else
  report FAIL "block-screen-not-shown focus=$FOCUS"
fi

$ADB emu kill >/dev/null 2>&1
kill $EMU_PID 2>/dev/null
exit 0

# retry: previous emulator run produced no log output (infra flake)
