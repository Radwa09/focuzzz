const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = fs.readFileSync(require.resolve('../lib/focusEngine.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const state = { run: true, startTime: Date.now(), pausedElapsedMs: 90000,
  mode: 25, targetDurationMs: 1500000, sessionType: 'focus' };
function setup(permission = 'granted', platform = 'android') {
  const shown = [], scheduled = [], cancelled = [];
  let hidden = 0;
  const modules = {
    '@capacitor/core': { Capacitor: { isNativePlatform: () => true, getPlatform: () => platform } },
    '@capacitor/local-notifications': { LocalNotifications: {
      checkPermissions: async () => ({ display: permission }),
      areEnabled: async () => ({ value: true }),
      checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }),
      createChannel: async () => {}, listChannels: async () => ({ channels: [] }),
      schedule: async ({notifications}) => scheduled.push(...notifications),
      cancel: async ({notifications}) => cancelled.push(...notifications),
      removeDeliveredNotificationsById: async () => {},
    } },
    '@/lib/focusBlocker': {
      showNativeTimerNotification: async card => { shown.push(card); return true; },
      hideNativeTimerNotification: async () => { hidden++; },
    },
  };
  const api = {};
  new Function('exports', 'require', 'window', outputText)(api, name => modules[name], {});
  return { api, shown, scheduled, cancelled, hidden: () => hidden };
}
test('study card keeps elapsed time, excludes task from public text, schedules once across background transitions', async () => {
  const {api, shown, scheduled, hidden} = setup();
  for (const away of [false, true, false]) await api.syncTimerNotifications(state, 'ar', 'Algebra', away);
  assert.equal(shown.at(-1).baseMs, state.startTime + 1410000);
  assert.match(shown[0].body, /Algebra/);
  assert.doesNotMatch(shown[0].publicBody, /Algebra/);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].schedule.at.getTime(), shown[0].baseMs);
  await api.completeTimerNotification(state, 'ar');
  assert.equal(hidden(), 1);
  assert.equal(scheduled.length, 1);
});
test('break, pause, resume, count-up and rapid cancel do not leave an old alarm', async () => {
  const {api, shown, scheduled, cancelled, hidden} = setup();
  await api.syncTimerNotifications({...state, sessionType:'break'}, 'ar', 'Algebra', false);
  assert.match(shown[0].title, /استراحة/);
  assert.doesNotMatch(shown[0].body, /Algebra/);
  await api.syncTimerNotifications(null, 'ar', '', false);
  assert.equal(hidden(), 1);
  assert.ok(cancelled.some(c => c.id === scheduled[0].id));
  await api.syncTimerNotifications({...state,mode:'up'}, 'en', '', true);
  assert.equal(shown.at(-1).baseMs, state.startTime - 90000);
  assert.equal(shown.at(-1).countDown, false);
  await Promise.all([api.syncTimerNotifications(state, 'ar', '', false),
    api.syncTimerNotifications(null, 'ar', '', false)]);
  assert.equal(scheduled.length, 1);
});
test('no card or alarm without notification permission', async () => {
  const {api, shown, scheduled} = setup('denied');
  await api.syncTimerNotifications(state, 'ar', '', false);
  assert.equal(shown.length + scheduled.length, 0);
});

test('iOS only schedules a single completion alert and cancels it on pause', async () => {
  const {api, shown, scheduled, cancelled} = setup('granted', 'ios');
  for (const away of [false,true,false]) await api.syncTimerNotifications(state, 'en', 'Algebra', away);
  assert.equal(shown.length, 0);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].schedule.at.getTime(), state.startTime + 1410000);
  await api.syncTimerNotifications(null, 'en', '', false);
  assert.ok(cancelled.some(c => c.id === scheduled[0].id));
});
