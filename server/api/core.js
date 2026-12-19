/* FindIt AI — the server side of the api function, without HTTP or Postgres (so tests can run it).
   It runs the same app/js/store.js the browser used to run, for one signed-in user:
   1. load every collection (rows -> store objects),
   2. make sure the caller has a users row (first visit after signing up with Neon Auth),
   3. call the store methods named in the request, as that user,
   4. return the results, plus the rows to upsert or delete.
   Privacy is enforced by store.js itself: public reads drop ownerId and secrets, a match opens
   only for its two participants, and the campus office sees only suspended disputes. The browser
   never gets the raw collections. */
'use strict';
const catalog = require('../../app/js/data/catalog.js');
const seed = require('../../app/js/data/seed.js');
const synthetic = require('../../app/js/data/synthetic.js');
const matcher = require('../../app/js/match.js');
const { createStore } = require('../../app/js/store.js');

/* ---------- tables: store object key <-> column ---------- */
/* [jsKey, column, kind, default]. kind: text | int | bool | ts (timestamptz) | date | json */
const TABLES = [
  { name: 'users', key: 'id', cols: [
    ['id', 'id', 'text'], ['email', 'email', 'text'], ['displayName', 'display_name', 'text'],
    ['role', 'role', 'text', 'student'], ['demo', 'demo', 'bool', false], ['createdAt', 'created_at', 'ts']] },
  { name: 'reports', key: 'id', cols: [
    ['id', 'id', 'text'], ['ownerId', 'owner_id', 'text'], ['type', 'type', 'text'], ['status', 'status', 'text'],
    ['category', 'category', 'text'], ['color', 'color', 'text'], ['brand', 'brand', 'text', ''],
    ['title', 'title', 'text'], ['description', 'description', 'text', ''], ['buildingId', 'building_id', 'text'],
    ['locationDetail', 'location_detail', 'text', ''], ['date', 'date', 'date'], ['photo', 'photo', 'text'],
    ['createdAt', 'created_at', 'ts'], ['updatedAt', 'updated_at', 'ts'], ['returnedAt', 'returned_at', 'ts']] },
  { name: 'secrets', key: 'reportId', cols: [
    ['reportId', 'report_id', 'text'], ['secretMarks', 'secret_marks', 'text']] },
  { name: 'matches', key: 'id', cols: [
    ['id', 'id', 'text'], ['lostId', 'lost_id', 'text'], ['foundId', 'found_id', 'text'], ['score', 'score', 'int'],
    ['breakdown', 'breakdown', 'json'], ['status', 'status', 'text'], ['handoff', 'handoff', 'json'],
    ['confirmed', 'confirmed', 'json'], ['rejections', 'rejections', 'int', 0], ['final', 'final', 'bool', false],
    ['createdAt', 'created_at', 'ts']] },
  { name: 'claims', key: 'id', cols: [
    ['id', 'id', 'text'], ['matchId', 'match_id', 'text'], ['claimantId', 'claimant_id', 'text'],
    ['details', 'details', 'text'], ['status', 'status', 'text'], ['extra', 'extra', 'bool', false],
    ['createdAt', 'created_at', 'ts'], ['reviewedAt', 'reviewed_at', 'ts']] },
  { name: 'notifications', key: 'id', cols: [
    ['id', 'id', 'text'], ['userId', 'user_id', 'text'], ['kind', 'kind', 'text'], ['refId', 'ref_id', 'text'],
    ['text', 'text', 'text'], ['createdAt', 'created_at', 'ts'], ['readAt', 'read_at', 'ts']] }
];
const BY_NAME = Object.fromEntries(TABLES.map((t) => [t.name, t]));

function iso(v) { return v instanceof Date ? v.toISOString() : v; }

/* a database row -> the object store.js works with (null columns are left out) */
function fromRow(table, row) {
  const out = {};
  BY_NAME[table].cols.forEach(([js, col, kind]) => {
    let v = row[col];
    if (v == null) return;
    if (kind === 'ts') v = iso(v);
    if (kind === 'date') v = v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
    out[js] = v;
  });
  return out;
}
/* a store object -> column values in table order (fields store.js doesn't know are dropped) */
function toRow(table, obj) {
  return BY_NAME[table].cols.map(([js, , kind, def]) => {
    let v = obj[js];
    if (v === undefined || v === null) v = def === undefined ? null : def;
    if (kind === 'json' && v !== null) v = JSON.stringify(v);
    if (kind === 'bool') v = !!v;
    return v;
  });
}

/* what changed between two snapshots: { table: { upsert: [rowValues], delete: [keys] } } */
function diff(before, after) {
  const out = {};
  TABLES.forEach(({ name, key }) => {
    const old = new Map((before[name] || []).map((o) => [o[key], JSON.stringify(toRow(name, o))]));
    const seen = new Set();
    const upsert = [];
    (after[name] || []).forEach((o) => {
      seen.add(o[key]);
      const row = toRow(name, o);
      if (old.get(o[key]) !== JSON.stringify(row)) upsert.push(row);
    });
    const del = [...old.keys()].filter((k) => !seen.has(k));
    if (upsert.length || del.length) out[name] = { upsert, delete: del };
  });
  return out;
}

/* ---------- store adapter over an in-memory snapshot ---------- */
function snapshotAdapter(data, session) {
  const state = Object.assign({}, data, { session });
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  return {
    get: (k, fallback) => (state[k] === undefined || state[k] === null ? fallback : clone(state[k])),
    set: (k, v) => { state[k] = clone(v); return true; },
    remove: (k) => { delete state[k]; },
    clear: () => { Object.keys(state).forEach((k) => delete state[k]); },
    state
  };
}

/* ---------- actions ---------- */
/* Every store method the browser may call. auth.login/register/logout/switchDemoUser are not
   here: signing in is done with Neon Auth, in the browser. */
const ACTIONS = {
  'auth.me': (s) => s.auth.currentUser(),
  /* public: no user ids (the login screen picks a demo account by email) */
  'auth.listDemoUsers': (s) => s.auth.listDemoUsers().map((u) => ({ email: u.email, displayName: u.displayName, role: u.role, demo: true })),
  'auth.updateProfile': (s, a) => s.auth.updateProfile(a[0] || {}),
  'reports.listPublic': (s, a) => s.reports.listPublic(a[0] || {}),
  'reports.listMine': (s) => s.reports.listMine(),
  'reports.get': (s, a) => s.reports.get(a[0]),
  'reports.getMySecret': (s, a) => s.reports.getMySecret(a[0]),
  'reports.create': (s, a) => s.reports.create(a[0] || {}),
  'reports.close': (s, a) => s.reports.close(a[0]),
  'matches.listMine': (s) => s.matches.listMine(),
  'matches.get': (s, a) => s.matches.get(a[0]),
  'matches.forReport': (s, a) => s.matches.forReport(a[0]),
  'matches.claim': (s, a) => s.matches.claim(a[0], a[1]),
  'matches.review': (s, a) => s.matches.review(a[0], !!a[1]),
  'matches.suspend': (s, a) => s.matches.suspend(a[0]),
  'matches.proposeHandoff': (s, a) => s.matches.proposeHandoff(a[0], a[1] || {}),
  'matches.acceptHandoff': (s, a) => s.matches.acceptHandoff(a[0]),
  'matches.markReturned': (s, a) => s.matches.markReturned(a[0]),
  'disputes.list': (s) => s.disputes.list(),
  'disputes.resolve': (s, a) => s.disputes.resolve(a[0], a[1] == null ? null : a[1]),
  'notifications.listMine': (s) => s.notifications.listMine(),
  'notifications.unreadCount': (s) => s.notifications.unreadCount(),
  'notifications.markRead': (s, a) => { s.notifications.markRead(a[0] == null ? null : a[0]); return { ok: true }; },
  'resetDemo': null /* handled below */
};
/* callable without signing in (the login screen lists the demo accounts) */
const PUBLIC = new Set(['auth.listDemoUsers']);
/* calls that never write: a batch made only of these skips the write lock */
const READ_ONLY = new Set(['auth.me', 'auth.listDemoUsers', 'reports.listPublic', 'reports.listMine', 'reports.get',
  'reports.getMySecret', 'matches.listMine', 'matches.get', 'matches.forReport', 'disputes.list',
  'notifications.listMine', 'notifications.unreadCount']);

class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

/* calls: [{ action, args }]. Throws ApiError for bad requests. */
function checkCalls(calls, signedIn) {
  if (!Array.isArray(calls) || !calls.length || calls.length > 50) throw new ApiError(400, 'bad-request');
  calls.forEach((c) => {
    if (!c || typeof c.action !== 'string' || !Object.prototype.hasOwnProperty.call(ACTIONS, c.action)) {
      throw new ApiError(400, 'unknown-action');
    }
    if (c.args !== undefined && !Array.isArray(c.args)) throw new ApiError(400, 'bad-request');
    if (!signedIn && !PUBLIC.has(c.action)) throw new ApiError(401, 'sign-in-required');
  });
}
function isReadOnly(calls) { return calls.every((c) => READ_ONLY.has(c.action)); }

/* The demo accounts from seed.js, by email: role and display name come from there. */
function demoProfile(email) {
  return seed.build(Date.now()).users.find((u) => u.email === email) || null;
}

/* the caller's users row: created on the first call after signing up with Neon Auth */
function provision(data, authUser, nowIso) {
  if (!authUser) return;
  const users = data.users;
  if (users.some((u) => u.id === authUser.id)) return;
  const email = String(authUser.email || '').toLowerCase();
  if (users.some((u) => u.email === email)) {
    /* same email under an older auth id (the auth user was recreated): take the row over */
    throw new ApiError(409, 'email-in-use');
  }
  const demo = demoProfile(email);
  users.push({ id: authUser.id, email, displayName: demo ? demo.displayName : (authUser.name || email.split('@')[0]),
    role: demo ? demo.role : 'student', demo: !!demo, createdAt: nowIso });
}

/* Reset: the seed data from seed.js with its user ids (u-lost, ...) replaced by the Neon Auth ids
   of the demo accounts, plus the synthetic reports from synthetic.js and their synthetic owners.
   Registered (non-demo) users keep their accounts; everything else is rebuilt, like "reset demo
   data" did in the browser. demoAuthUsers: [{ id, email }]. */
function seedFor(demoAuthUsers, keepUsers) {
  return {
    build(now) {
      const data = seed.build(now);
      const extra = synthetic.build(now);
      const idOf = {};
      data.users.forEach((u) => {
        const a = demoAuthUsers.find((x) => String(x.email).toLowerCase() === u.email);
        if (!a) throw new ApiError(500, 'demo-users-missing');
        idOf[u.id] = String(a.id);
      });
      const map = (id) => idOf[id] || id;
      data.users = data.users.map((u) => ({ id: map(u.id), email: u.email, displayName: u.displayName,
        role: u.role, demo: true, createdAt: u.createdAt }))
        .concat(extra.users);
      const taken = new Set(data.users.map((u) => u.id));
      const takenEmail = new Set(data.users.map((u) => u.email));
      data.users = data.users.concat(keepUsers.filter((u) => !u.demo && !taken.has(u.id) && !takenEmail.has(u.email)));
      data.reports.forEach((r) => { r.ownerId = map(r.ownerId); });
      data.reports = data.reports.concat(extra.reports);
      data.secrets = data.secrets.concat(extra.secrets);
      data.notifications.forEach((n) => { n.userId = map(n.userId); });
      return data;
    }
  };
}

/* data: { users, reports, secrets, matches, claims, notifications } as store objects.
   authUser: { id, email, name } from the verified JWT, or null.
   Returns { results, changes } where changes is the diff to write. */
function run({ data, authUser, calls, now, demoAuthUsers }) {
  const clock = now || (() => Date.now());
  checkCalls(calls, !!authUser);
  const before = JSON.parse(JSON.stringify(data));
  const working = JSON.parse(JSON.stringify(data));
  TABLES.forEach(({ name }) => { working[name] = working[name] || []; });
  provision(working, authUser, new Date(clock()).toISOString());

  const adapter = snapshotAdapter(working, authUser ? { userId: authUser.id } : null);
  const make = (seedApi) => createStore({ adapter, seed: seedApi, catalog, matcher, now: clock });
  const store = make(seed);

  const results = calls.map(({ action, args }) => {
    if (action !== 'resetDemo') return ACTIONS[action](store, args || []);
    const me = store.auth.currentUser();
    if (!me || !me.demo) throw new ApiError(403, 'demo-accounts-only');
    make(seedFor(demoAuthUsers || [], adapter.get('users', []))).resetDemo();
    return { ok: true };
  });

  const after = {};
  TABLES.forEach(({ name }) => { after[name] = adapter.get(name, []); });
  return { results, changes: diff(before, after) };
}

module.exports = { TABLES, fromRow, toRow, diff, run, checkCalls, isReadOnly, ApiError, ACTIONS, PUBLIC, READ_ONLY };
