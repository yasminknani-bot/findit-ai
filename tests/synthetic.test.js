/* The synthetic static data (backend/lib/synthetic.js): coverage, privacy, and the matches it gives. */
const test = require('node:test');
const assert = require('node:assert/strict');
const synthetic = require('../backend/lib/synthetic.js');
const core = require('../backend/api/core.js');
const { catalog, NOW, DAY } = require('./helpers.js');

const data = synthetic.build(NOW);
const DEMO_AUTH = ['lost', 'found', 'lost2', 'office'].map((k) => ({ id: 'a-' + k, email: k + '@demo.findit' }));

test('at least 30 reports from the last month, covering every category, color and building', () => {
  assert.ok(data.reports.length >= 30);
  const ids = (list) => list.map((x) => x.id).sort();
  assert.deepEqual([...new Set(data.reports.map((r) => r.category))].sort(), ids(catalog.categories));
  assert.deepEqual([...new Set(data.reports.map((r) => r.color))].sort(), ids(catalog.colors));
  assert.deepEqual([...new Set(data.reports.map((r) => r.buildingId))].sort(), ids(catalog.buildings));
  const monthAgo = new Date(NOW - 30 * DAY).toISOString().slice(0, 10);
  const today = new Date(NOW).toISOString().slice(0, 10);
  data.reports.forEach((r) => assert.ok(r.date >= monthAgo && r.date <= today, r.id + ' ' + r.date));
  assert.ok(data.reports.some((r) => r.type === 'lost') && data.reports.some((r) => r.type === 'found'));
  assert.equal(new Set(data.reports.map((r) => r.id)).size, data.reports.length);
});

test('15 newer reports from the last week', () => {
  const weekAgo = new Date(NOW - 7 * DAY).toISOString().slice(0, 10);
  const recent = data.reports.filter((r) => Number(r.id.slice(5)) >= 36);
  assert.equal(recent.length, 15);
  recent.forEach((r) => assert.ok(r.date >= weekAgo, r.id + ' ' + r.date));
});

test('no real names or contact details', () => {
  data.users.forEach((u) => {
    assert.match(u.email, /^synthetic-\d\d@findit\.invalid$/);   /* reserved domain: can't receive mail */
    assert.match(u.displayName, /^חשבון בדיקה \d\d$/);
    assert.equal(u.demo, false);
  });
  const text = JSON.stringify(data.reports) + JSON.stringify(data.secrets);
  assert.ok(!/@|https?:|\d{3}[- ]?\d{3,4}[- ]?\d{3,4}/.test(text), 'email, link or phone-like number in the texts');
  data.reports.forEach((r) => assert.ok(data.users.some((u) => u.id === r.ownerId), r.id));
});

test('reports are valid for store.js and the catalog', () => {
  data.reports.forEach((r) => {
    assert.ok(catalog.category(r.category) && catalog.color(r.color) && catalog.building(r.buildingId), r.id);
    assert.ok(r.title && (r.type === 'found' || r.description), r.id);
  });
  data.secrets.forEach((s) => {
    const r = data.reports.find((x) => x.id === s.reportId);
    assert.ok(r && r.type === 'lost', s.reportId);
  });
});

test('after resetDemo: synthetic pairs match each other, and the demo story is untouched', () => {
  const db = Object.fromEntries(core.TABLES.map((t) => [t.name, []]));
  const out = core.run({ data: db, authUser: { id: 'a-lost', email: 'lost@demo.findit' }, now: () => NOW,
    calls: [{ action: 'resetDemo' }], demoAuthUsers: DEMO_AUTH });
  const t = core.TABLES.find((x) => x.name === 'matches');
  const col = (k) => t.cols.findIndex(([js]) => js === k);
  const matches = out.changes.matches.upsert.map((r) => ({ lost: r[col('lostId')], found: r[col('foundId')], score: r[col('score')] }));
  const syn = matches.filter((m) => m.lost.startsWith('syn-'));
  assert.ok(syn.length >= 14, 'synthetic matches: ' + syn.length);
  syn.forEach((m) => assert.ok(m.found.startsWith('syn-'), 'synthetic report matched a demo report: ' + JSON.stringify(m)));
  assert.ok(syn.every((m) => m.score >= 60));
  /* one found item with two possible owners */
  assert.equal(syn.filter((m) => m.found === 'syn-r17').length, 2);
  /* the demo story: still exactly one match, the headphones at 88% */
  const demo = matches.filter((m) => !m.lost.startsWith('syn-') || !m.found.startsWith('syn-'));
  assert.deepEqual(demo, [{ lost: 'r-headphones-lost', found: 'r-headphones-found', score: 88 }]);
});
