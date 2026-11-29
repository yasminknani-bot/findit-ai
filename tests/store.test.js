// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const adapters = require('../app/js/adapter-local.js');
const seed = require('../app/js/data/seed.js');
const catalog = require('../app/js/data/catalog.js');
const { createStore } = require('../app/js/store.js');

const NOW = Date.parse('2026-11-29T10:00:00Z');
function freshStore() {
  const storage = adapters.memoryStorage();
  const store = createStore({ adapter: adapters.create(storage), seed, now: () => NOW });
  store.init();
  return { store, storage };
}

test('init seeds once and keeps data on the next init', async () => {
  const { store, storage } = freshStore();
  assert.equal(store.auth.listDemoUsers().length, 3);
  await store.auth.register({ email: 'new@x.io', password: 'password1', displayName: 'חדש' });
  const again = createStore({ adapter: adapters.create(storage), seed, now: () => NOW });
  again.init();
  assert.ok((await again.auth.login('new@x.io', 'password1')).ok);
});

test('demo accounts log in with demo1234 and reject a wrong password', async () => {
  const { store } = freshStore();
  for (const email of ['lost@demo.findit', 'found@demo.findit', 'office@demo.findit']) {
    assert.ok((await store.auth.login(email, seed.DEMO_PASSWORD)).ok, email);
  }
  const bad = await store.auth.login('lost@demo.findit', 'nope');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.form);
});

test('register validates input and blocks duplicate emails', async () => {
  const { store } = freshStore();
  const invalid = await store.auth.register({ email: 'x', password: '123', displayName: '' });
  assert.deepEqual(Object.keys(invalid.errors).sort(), ['displayName', 'email', 'password']);
  const dup = await store.auth.register({ email: 'LOST@demo.findit', password: 'password1', displayName: 'א' });
  assert.ok(dup.errors.email);
  const ok = await store.auth.register({ email: ' Me@Campus.ac.il ', password: 'password1', displayName: 'נ' });
  assert.ok(ok.ok);
  assert.equal(store.auth.currentUser().email, 'me@campus.ac.il');
});

test('stored users never keep the plain password', async () => {
  const { store, storage } = freshStore();
  await store.auth.register({ email: 'p@x.io', password: 'SuperSecret9', displayName: 'פ' });
  assert.ok(!storage.getItem('findit.users').includes('SuperSecret9'));
  assert.equal(store.auth.currentUser().passwordHash, undefined);
});

test('logout ends the session; demo switch works only for demo accounts', async () => {
  const { store } = freshStore();
  assert.equal(store.auth.currentUser(), null);
  assert.ok(store.auth.switchDemoUser('u-found').ok);
  assert.equal(store.auth.currentUser().id, 'u-found');
  store.auth.logout();
  assert.equal(store.auth.currentUser(), null);
  await store.auth.register({ email: 'r@x.io', password: 'password1', displayName: 'ר' });
  const realId = store.auth.currentUser().id;
  store.auth.logout();
  assert.equal(store.auth.switchDemoUser(realId).ok, false);
});

test('public report reads hide owner and secret identifiers', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-found');
  const all = store.reports.listPublic();
  assert.ok(all.length > 0);
  for (const r of all) {
    assert.equal(r.ownerId, undefined);
    assert.equal(r.secretMarks, undefined);
  }
  const text = JSON.stringify(all);
  assert.ok(!text.includes('כוכב כסוף'));
  assert.equal(store.reports.getMySecret('r-headphones-lost'), null, 'not the owner');
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.reports.getMySecret('r-headphones-lost'), 'מדבקת כוכב כסוף על הקשת');
  assert.equal(store.reports.get('r-headphones-lost').isMine, true);
});

test('my reports and notifications are per user', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.reports.listMine().length, 4);
  assert.equal(store.notifications.unreadCount(), 2);
  store.notifications.markRead('n-1');
  assert.equal(store.notifications.unreadCount(), 1);
  store.notifications.markRead('n-2'); // belongs to u-found: no effect
  store.auth.switchDemoUser('u-found');
  assert.equal(store.notifications.unreadCount(), 1);
});

test('resetDemo restores seed data and keeps a demo session', async () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  store.notifications.markRead('n-1');
  await store.auth.register({ email: 'gone@x.io', password: 'password1', displayName: 'ג' });
  store.auth.switchDemoUser('u-lost');
  store.resetDemo();
  assert.equal(store.auth.currentUser().id, 'u-lost');
  assert.equal(store.notifications.unreadCount(), 2);
  assert.equal((await store.auth.login('gone@x.io', 'password1')).ok, false);
});

test('seed reports reference catalog ids that exist', () => {
  const { reports } = seed.build(NOW);
  for (const r of reports) {
    assert.ok(catalog.category(r.category), r.id + ' category');
    assert.ok(catalog.color(r.color), r.id + ' color');
    assert.ok(catalog.building(r.buildingId), r.id + ' building');
  }
});
