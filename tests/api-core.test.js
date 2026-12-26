/* The api Neon Function without HTTP or Postgres: backend/api/core.js.
   A tiny in-memory "database" keeps rows between calls, the way Postgres does, so every call goes
   through the same row <-> object mapping and diff that the function uses. */
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../backend/api/core.js');
const { NOW } = require('./helpers.js');

const AUTH = {
  lost: { id: 'a-lost', email: 'lost@demo.findit', name: 'x' },
  found: { id: 'a-found', email: 'found@demo.findit', name: 'x' },
  lost2: { id: 'a-lost2', email: 'lost2@demo.findit', name: 'x' },
  office: { id: 'a-office', email: 'office@demo.findit', name: 'x' },
  dana: { id: 'a-dana', email: 'Dana@Example.com', name: 'דנה' }
};
const DEMO_AUTH = [AUTH.lost, AUTH.found, AUTH.lost2, AUTH.office].map(({ id, email }) => ({ id, email }));

function newDb() { return Object.fromEntries(core.TABLES.map((t) => [t.name, []])); }
/* apply a diff the way writeChanges does, through column rows */
function apply(db, changes) {
  core.TABLES.forEach((t) => {
    const c = changes[t.name];
    if (!c) return;
    const keyIdx = t.cols.findIndex(([js]) => js === t.key);
    let rows = db[t.name].filter((o) => !c.delete.includes(o[t.key]));
    c.upsert.forEach((values) => {
      const row = Object.fromEntries(t.cols.map(([, col, kind], i) =>
        [col, kind === 'json' && values[i] !== null ? JSON.parse(values[i]) : values[i]]));
      rows = rows.filter((o) => o[t.key] !== values[keyIdx]).concat([core.fromRow(t.name, row)]);
    });
    db[t.name] = rows;
  });
}
function call(db, who, action, ...args) {
  const out = core.run({ data: db, authUser: who ? AUTH[who] : null, calls: [{ action, args }],
    now: () => NOW, demoAuthUsers: DEMO_AUTH });
  apply(db, out.changes);
  return out.results[0];
}
function seeded() {
  const db = newDb();
  call(db, 'lost', 'resetDemo');
  return db;
}

test('rows and store objects convert both ways', () => {
  const report = { id: 'r-1', ownerId: 'u', type: 'lost', status: 'lost', category: 'keys', color: 'blue',
    title: 't', buildingId: 'library', date: '2026-11-20', createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z' };
  const t = core.TABLES.find((x) => x.name === 'reports');
  const values = core.toRow('reports', report);
  const row = Object.fromEntries(t.cols.map(([, col], i) => [col, values[i]]));
  row.date = new Date('2026-11-20T00:00:00Z');                 /* pg may hand back Date objects */
  row.created_at = new Date(report.createdAt);
  const back = core.fromRow('reports', row);
  assert.equal(back.date, '2026-11-20');
  assert.equal(back.createdAt, report.createdAt);
  assert.equal(back.brand, '');                                 /* NOT NULL default */
  assert.equal(back.returnedAt, undefined);                     /* null columns are left out */
});

test('requests are checked: unknown actions, sign-in, the local-only auth calls', () => {
  const db = newDb();
  assert.throws(() => call(db, 'lost', 'reports.dropAll'), { code: 'unknown-action' });
  assert.throws(() => call(db, 'lost', 'auth.login', 'a', 'b'), { code: 'unknown-action' });
  assert.throws(() => call(db, null, 'reports.listPublic'), { code: 'sign-in-required' });
  assert.throws(() => core.run({ data: db, authUser: AUTH.lost, calls: [] }), { code: 'bad-request' });
  assert.deepEqual(call(db, null, 'auth.listDemoUsers'), []);   /* public, nothing there yet */
});

test('the first call creates the users row; demo accounts get their seed role and name', () => {
  const db = newDb();
  const office = call(db, 'office', 'auth.me');
  assert.equal(office.role, 'campus_office');
  assert.equal(office.demo, true);
  assert.equal(office.displayName, 'דמו: מוקד האבידות');
  const dana = call(db, 'dana', 'auth.me');
  assert.deepEqual([dana.email, dana.displayName, dana.role, dana.demo], ['dana@example.com', 'דנה', 'student', false]);
  assert.equal(db.users.length, 2);
  call(db, 'dana', 'auth.me');
  assert.equal(db.users.length, 2);                              /* no second row */
});

test('resetDemo loads seed.js with the Neon Auth ids, and only a demo account may run it', () => {
  const db = newDb();
  call(db, 'dana', 'auth.me');
  assert.throws(() => call(db, 'dana', 'resetDemo'), { code: 'demo-accounts-only' });
  call(db, 'lost', 'resetDemo');
  const seedReports = db.reports.filter((r) => !r.id.startsWith('syn-'));  /* synthetic.js: tests/synthetic.test.js */
  assert.equal(seedReports.length, 9);
  assert.ok(seedReports.every((r) => r.ownerId.startsWith('a-')));
  assert.ok(db.notifications.every((n) => n.userId.startsWith('a-') || n.userId.startsWith('syn-u')));
  const demoMatches = db.matches.filter((m) => !m.lostId.startsWith('syn-'));
  assert.equal(demoMatches.length, 1);
  assert.equal(demoMatches[0].score, 88);
  assert.ok(db.users.some((u) => u.id === 'a-dana'));            /* registered users keep their account */
  assert.equal(call(db, null, 'auth.listDemoUsers').length, 4);
  /* a second reset rebuilds instead of piling up */
  const counts = [db.users.length, db.reports.length, db.matches.length];
  call(db, 'found', 'resetDemo');
  assert.deepEqual([db.users.length, db.reports.length, db.matches.length], counts);
});

test('resetDemo fails cleanly when a demo account is missing in Neon Auth', () => {
  const db = newDb();
  assert.throws(() => core.run({ data: db, authUser: AUTH.lost, calls: [{ action: 'resetDemo' }],
    now: () => NOW, demoAuthUsers: DEMO_AUTH.slice(0, 2) }), { code: 'demo-users-missing' });
});

test('privacy: public reads carry no owner ids and no secret marks', () => {
  const db = seeded();
  const results = core.run({ data: db, authUser: AUTH.dana, now: () => NOW,
    calls: [{ action: 'reports.listPublic', args: [{ includeDone: true }] }, { action: 'reports.get', args: ['r-headphones-lost'] },
      { action: 'reports.getMySecret', args: ['r-headphones-lost'] }, { action: 'matches.listMine' },
      { action: 'disputes.list' }, { action: 'auth.listDemoUsers' }] }).results;
  const text = JSON.stringify(results);
  assert.ok(!/ownerId|userId|claimantId|secretMarks|passwordHash/.test(text), text.slice(0, 200));
  assert.ok(!text.includes('מדבקת כוכב כסוף'));                 /* the seeded secret mark */
  assert.ok(!DEMO_AUTH.some((a) => text.includes(a.id)));       /* no Neon Auth user ids */
  assert.equal(results[2], null);
  assert.deepEqual(results[3], []);
  assert.deepEqual(results[4], []);
  /* the owner does get the secret */
  assert.equal(call(db, 'lost', 'reports.getMySecret', 'r-headphones-lost'), 'מדבקת כוכב כסוף על הקשת');
});

test('full flow over several requests: claim, approve, hand-off, both confirm', () => {
  const db = seeded();
  const [m] = call(db, 'lost', 'matches.listMine');
  assert.equal(m.score, 88);
  assert.equal(call(db, 'dana', 'matches.get', m.id), null);     /* outsiders can't open it */
  assert.ok(call(db, 'lost', 'matches.claim', m.id, 'מדבקת כוכב כסוף על הקשת').ok);
  assert.equal(call(db, 'found', 'notifications.unreadCount') > 0, true);
  const view = call(db, 'found', 'matches.get', m.id);
  assert.equal(view.claim.details, 'מדבקת כוכב כסוף על הקשת');
  assert.ok(call(db, 'found', 'matches.review', m.id, true).ok);
  const day = new Date(NOW + 2 * 86400000).toISOString().slice(0, 10);
  const spot = require('../frontend/js/data/catalog.js').handoffSpots[0].id;
  assert.ok(call(db, 'lost', 'matches.proposeHandoff', m.id, { spotId: spot, date: day, time: '12:00' }).ok);
  assert.ok(call(db, 'found', 'matches.acceptHandoff', m.id).ok);
  assert.ok(call(db, 'lost', 'matches.markReturned', m.id).ok);
  const done = call(db, 'found', 'matches.markReturned', m.id);
  assert.equal(done.match.status, 'returned');
  const stored = db.matches.find((x) => x.id === m.id);
  assert.equal(stored.handoff.status, 'agreed');                 /* jsonb survived the round trip */
  assert.deepEqual(Object.keys(stored.confirmed).sort(), ['finder', 'owner']);
  assert.equal(db.reports.find((r) => r.id === 'r-headphones-lost').status, 'returned');
});

test('a new report is matched on the server and the other side is notified', () => {
  const db = seeded();
  const before = call(db, 'found', 'notifications.unreadCount');
  const res = call(db, 'dana', 'reports.create', { type: 'lost', category: 'wallets', color: 'black', title: 'ארנק עור שחור',
    description: 'ארנק עור שחור מתקפל', buildingId: 'library', locationDetail: 'קומת הכניסה',
    date: new Date(NOW - 4 * 86400000).toISOString().slice(0, 10), secretMarks: 'כרטיס רב-קו בפנים' });
  assert.ok(res.ok);
  assert.ok(res.matches.length >= 1);
  assert.equal(res.report.isMine, true);
  assert.equal(res.report.ownerId, undefined);
  assert.equal(call(db, 'found', 'notifications.unreadCount'), before + 1);
  assert.equal(db.secrets.find((s) => s.reportId === res.report.id).secretMarks, 'כרטיס רב-קו בפנים');
});

test('only writing calls take the lock', () => {
  assert.equal(core.isReadOnly([{ action: 'reports.listPublic' }, { action: 'matches.get' }]), true);
  assert.equal(core.isReadOnly([{ action: 'reports.listPublic' }, { action: 'notifications.markRead' }]), false);
  Object.keys(core.ACTIONS).forEach((a) => {
    if (core.READ_ONLY.has(a)) assert.ok(!/create|close|claim|review|suspend|Handoff|Returned|resolve|markRead|update|reset/i.test(a), a);
  });
});
