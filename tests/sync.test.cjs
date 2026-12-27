const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

// Use the real Supabase query builder with an in-memory HTTP transport.
const { createClient } = require('@supabase/supabase-js');
let transport;
const sb = createClient('https://example.invalid', 'test', {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (...args) => transport(...args) },
});
function compile(moduleName) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'lib', moduleName + '.ts'), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  new Function('exports', 'require', outputText)(exports, name =>
    name === './supabase' ? { getSupabaseClient: () => sb } : compile('storage'));
  return exports;
}
const api = compile('focuzzzBackend');
const storage = compile('storage');
const user = { id: crypto.randomUUID() };
const task = { id: crypto.randomUUID(), title: 'Arabic', tag: 'study', min: 25, done: false };
let online, writes;
function json(data, status = 200) {
  return Response.json(data, { status });
}
beforeEach(() => {
  const store = new Map();
  global.window = new EventTarget();
  window.localStorage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) };
  online = true;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  writes = [];
  transport = async (url, opts) => {
    if (opts.method === 'GET') return json([]);
    writes.push({ url, body: opts.body && JSON.parse(opts.body), method: opts.method });
    if (String(url).includes('mobile_record_focus')) return json(JSON.parse(opts.body).p_id);
    return json({ id: task.id });
  };
});

test('offline edits override older rows, retries keep the last version for the right account', async () => {
  online = false;
  await api.saveTaskItem(user, task, [task]);
  const edited = { ...task, title: 'Edited', done: true };
  await api.saveTaskItem(user, edited, [edited]);
  assert.equal(api.pendingCount(user.id), 1);
  assert.equal(api.pendingCount('other'), 0);
  const ok = transport;
  transport = async () => json([{ ...task, state: 'todo' }]);
  assert.equal((await api.loadTasks(user))[0].title, 'Edited');
  transport = ok;
  online = true;
  await api.flushPending(user);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].body.p_id, task.id);
  assert.equal(writes[0].body.p_task.done, true);
  assert.equal(api.pendingCount(user.id), 0);
});

test('stale poll cannot resurrect a deleted item, offline undo supersedes deletion', async () => {
  let resolve;
  const ok = transport;
  transport = () => new Promise(r => { resolve = r; });
  const load = api.loadTasks(user);
  await new Promise(r => setImmediate(r));
  transport = ok;
  await api.deleteTaskItem(user, task.id, []);
  resolve(json([task]));
  assert.deepEqual(await load, []);
  online = false;
  await api.deleteTaskItem(user, task.id, []);
  await api.saveTaskItem(user, task, [task]);
  online = true;
  await api.flushPending(user);
  assert.deepEqual(writes.map(w => w.body.p_task), [null, task]);
});

test('a late acknowledgement cannot clear a newer edit', async () => {
  let release;
  const ok = transport;
  transport = () => new Promise(r => { release = r; });
  const save = api.saveTaskItem(user, task, [task]);
  await new Promise(r => setImmediate(r));
  transport = ok;
  const edited = { ...task, title: 'More recent' };
  const second = api.saveTaskItem(user, edited, [edited]);
  release(json({}));
  await Promise.all([save, second]);
  assert.equal(writes[0].body.p_task.title, 'More recent');
  assert.equal(api.pendingCount(user.id), 0);
});

test('a session and its server echo count once, excluding breaks', async () => {
  const session = { id: crypto.randomUUID(), durationSeconds: 90, durationMin: 1,
    title: 'SQL', completedAt: new Date().toISOString(), sessionType: 'focus' };
  await api.recordStudySession(user, session);
  const payload = writes[0].body;
  assert.equal(payload.p_id, session.id);
  assert.equal(payload.p_user, user.id);
  storage.saveStore('sessions_' + user.id, [{ ...session, id: 'sess-legacy' }]);
  transport = async () => json([{ id: payload.p_id, ended_at: payload.p_ended_at, duration_seconds: payload.p_seconds }]);
  const history = await api.loadStudySessions(user);
  assert.equal(history.length, 1);
  assert.equal(api.computeFocusStats([...history, { ...session, sessionType: 'break' }]).totalSessions, 1);
});

test('rejected writes do not create phantom rooms, messages, enrollments or account deletion', async () => {
  transport = async () => json({ code: '42501', message: 'denied' }, 403);
  assert.equal(await api.createStudyRoom(user, 'Study'), null);
  assert.equal(await api.persistRoomMessage(user, 'room', 'hi'), null);
  assert.equal((await api.deleteUserAccountData(user)).ok, false);
  assert.equal(await api.publishSyncedCourse(user, { id: 'course' }), false);
  await api.syncCourseProgress(user, 'course', true);
  assert.equal(api.pendingCount(user.id), 1);
});

test('guest tasks with identical titles survive transfer and are not migrated twice', async () => {
  online = false;
  storage.saveStore('guest_tasks', [task, { ...task, id: crypto.randomUUID() }]);
  const migrated = await api.migrateGuestTasksToUser(user, []);
  assert.equal(migrated.length, 2);
  assert.equal(api.pendingCount(user.id), 2);
  assert.deepEqual(await api.migrateGuestTasksToUser(user, migrated), migrated);
});

test('course enrollment stays private and guest enrollment survives refresh', async () => {
  const course = { id: 'course', isPublic: true, enrolled: true };
  api.saveCommunityCourses(user, [course, { ...course, id: 'hidden', isPublic: false }]);
  assert.deepEqual(api.loadCommunityCourses(null), [{ ...course, enrolled: false }]);
  api.saveCommunityCourses(null, [course]);
  transport = async () => json([{ id: course.id, is_public: true }]);
  assert.equal((await api.loadSyncedCourses(null))[0].enrolled, true);
});

test('session retries keep their UUID and pending goals beat stale profiles', async () => {
  const record = { id: crypto.randomUUID(), title: 'Math', durationSeconds: 90, durationMin: 1,
    completedAt: new Date().toISOString(), sessionType: 'focus' };
  online = false;
  await api.recordStudySession(user, record);
  await api.updateUserDailyGoal(user, 120);
  const ok = transport;
  transport = async () => json({ id: user.id, daily_goal_minutes: 60 });
  assert.equal((await api.loadUserProfile(user)).dailyGoalMinutes, 120);
  transport = ok;
  online = true;
  await api.flushPending(user);
  assert.equal(writes[0].body.p_id, record.id);
  assert.equal(writes[1].body.p_goal_seconds, 7200);
  assert.equal(api.pendingCount(user.id), 0);
});

test('a newer chat page is requested in descending order and rendered chronologically', async () => {
  transport = async url => {
    if (String(url).includes('profiles')) return json([]);
    assert.equal(new URL(url).searchParams.get('order'), 'created_at.desc');
    return json([{ id: 'second', body: '2' }, { id: 'first', body: '1' }]);
  };
  assert.deepEqual((await api.loadRoomMessages180d('class')).map(m => m.text), ['1','2']);
});

test('restart keeps a queued session, wrong acknowledgement does not clear it', async()=>{
  const record={id:crypto.randomUUID(),durationSeconds:600,durationMin:10,completedAt:new Date().toISOString(),title:'Offline'};
  const saved=api.persistStudySession({id:user.id,localOnly:true},record);
  assert.ok(saved);
  const restarted=compile('focuzzzBackend');
  const ok=transport;
  transport=async()=>json(crypto.randomUUID());
  await restarted.flushPending(user);
  assert.equal(restarted.pendingCount(user.id),1);
  await restarted.flushPending({id:crypto.randomUUID()});
  assert.equal(restarted.pendingCount(user.id),1);
  transport=ok;
  await Promise.all([restarted.flushPending(user),restarted.flushPending(user)]);
  assert.equal(writes.filter(w=>w.body?.p_id===record.id).length,1);
  assert.equal(restarted.pendingCount(user.id),0);
});
test('full device storage never reports a focus session as saved',()=>{
  window.localStorage.setItem=()=>{throw new Error('quota')};
  assert.equal(api.persistStudySession(user,{id:crypto.randomUUID(),durationSeconds:120}),null);
});
