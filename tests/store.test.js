const test = require('node:test');
const assert = require('node:assert/strict');
const { adapters, catalog, seed, freshStore, createStore, matcher, NOW, day } = require('./helpers.js');

test('seed: init runs matching and finds exactly the 88% headphones match', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  const mine = store.matches.listMine();
  assert.equal(mine.length, 1);
  assert.equal(mine[0].score, 88);
  assert.equal(mine[0].role, 'owner');
  assert.equal(store.reports.get('r-headphones-lost').status, 'possible_match');
  assert.equal(store.notifications.unreadCount(), 2); // the match + the system notice
  store.auth.switchDemoUser('u-found');
  assert.equal(store.matches.listMine()[0].role, 'finder');
  assert.equal(store.notifications.unreadCount(), 1);
});

test('init keeps data across reloads', async () => {
  const { store, storage } = freshStore();
  await store.auth.register({ email: 'new@x.io', password: 'password1', displayName: 'חדש' });
  const again = createStore({ adapter: adapters.create(storage), seed, catalog, matcher, now: () => NOW });
  again.init();
  assert.ok((await again.auth.login('new@x.io', 'password1')).ok);
});

test('auth: demo login, wrong password, validation, no plain passwords', async () => {
  const { store, storage } = freshStore();
  assert.ok((await store.auth.login('lost@demo.findit', seed.DEMO_PASSWORD)).ok);
  assert.equal((await store.auth.login('lost@demo.findit', 'nope')).ok, false);
  const invalid = await store.auth.register({ email: 'x', password: '123', displayName: '' });
  assert.deepEqual(Object.keys(invalid.errors).sort(), ['displayName', 'email', 'password']);
  assert.ok((await store.auth.register({ email: 'LOST@demo.findit', password: 'password1', displayName: 'א' })).errors.email);
  await store.auth.register({ email: 'p@x.io', password: 'SuperSecret9', displayName: 'פ' });
  assert.ok(!storage.getItem('findit.users').includes('SuperSecret9'));
  store.auth.logout();
  assert.equal(store.auth.currentUser(), null);
});

test('create report validates required fields', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-found');
  const bad = store.reports.create({ type: 'lost', date: day(-1) });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['buildingId', 'category', 'color', 'date', 'description', 'title']);
  assert.match(bad.errors.date, /עתיד/);
});

test('full flow: found report -> match -> claim -> approve -> returned', () => {
  const { store } = freshStore();
  // someone loses a wallet in the library
  store.auth.switchDemoUser('u-lost');
  const lost = store.reports.create({ type: 'lost', category: 'wallets', title: 'ארנק שחור', color: 'black',
    buildingId: 'library', locationDetail: 'קומת הכניסה', date: day(4), description: 'ארנק עור מתקפל', secretMarks: 'שני כרטיסי רב-קו' });
  assert.ok(lost.ok);
  // the seeded found wallet (library, entrance floor, 4 days ago) matches at 100%
  assert.equal(lost.matches.length, 1);
  assert.equal(lost.matches[0].score, 100);
  const matchId = lost.matches[0].id;

  // privacy: public reads never carry owner or secrets
  store.auth.switchDemoUser('u-office');
  const pub = JSON.stringify(store.reports.listPublic());
  assert.ok(!pub.includes('רב-קו') && !pub.includes('ownerId'));
  assert.equal(store.matches.get(matchId), null, 'non-participants cannot open the match');

  // the finder can't claim; the owner claims with identifying details
  store.auth.switchDemoUser('u-found');
  assert.equal(store.matches.claim(matchId, 'x').ok, false);
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.matches.claim(matchId, '').ok, false);
  assert.ok(store.matches.claim(matchId, 'שני כרטיסי רב-קו בתא הפנימי').ok);
  assert.equal(store.reports.get(lost.report.id).status, 'verifying');
  assert.equal(store.matches.markReturned(matchId).ok, false, 'cannot return before approval');

  // the finder sees the details and approves
  store.auth.switchDemoUser('u-found');
  const seen = store.matches.get(matchId);
  assert.equal(seen.claim.details, 'שני כרטיסי רב-קו בתא הפנימי');
  assert.ok(store.notifications.listMine().some((n) => n.kind === 'claim' && n.refId === matchId));
  assert.ok(store.matches.review(matchId, true).ok);

  store.auth.switchDemoUser('u-lost');
  assert.ok(store.notifications.listMine().some((n) => n.kind === 'claim_approved'));
  // both sides agree on a spot and time, then both confirm
  const when = { spotId: 'security-library', date: day(-2), time: '12:00' };
  assert.equal(store.matches.markReturned(matchId).ok, false, 'nothing was scheduled yet');
  assert.deepEqual(Object.keys(store.matches.proposeHandoff(matchId, {}).errors).sort(), ['spotId', 'when']);
  assert.ok(store.matches.proposeHandoff(matchId, { ...when, date: day(2) }).errors.when, 'past date');
  assert.ok(store.matches.proposeHandoff(matchId, when).ok);
  assert.equal(store.matches.acceptHandoff(matchId).ok, false, 'cannot accept your own proposal');
  store.auth.switchDemoUser('u-office');
  assert.equal(store.matches.proposeHandoff(matchId, when).ok, false);
  store.auth.switchDemoUser('u-found');
  assert.ok(store.matches.acceptHandoff(matchId).ok);
  assert.ok(store.matches.markReturned(matchId).ok);
  assert.equal(store.matches.markReturned(matchId).ok, false, 'one side cannot confirm twice');
  assert.equal(store.reports.get('r-wallet-found').status, 'verifying');
  // a new proposal clears a confirmation the other side disagrees with
  store.auth.switchDemoUser('u-lost');
  assert.ok(store.matches.proposeHandoff(matchId, { ...when, time: '14:00' }).ok);
  assert.deepEqual(store.matches.get(matchId).confirmed, []);
  store.auth.switchDemoUser('u-found');
  store.matches.acceptHandoff(matchId);
  assert.ok(store.matches.markReturned(matchId).ok);
  store.auth.switchDemoUser('u-lost');
  assert.ok(store.matches.markReturned(matchId).ok);
  assert.equal(store.reports.get(lost.report.id).status, 'returned');
  assert.equal(store.reports.get('r-wallet-found').status, 'returned');
  assert.ok(!store.reports.listPublic().some((r) => r.id === lost.report.id), 'returned items leave search');
});

test('rejected claim puts the reports back; more details are allowed, up to three rejections', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  const m = store.matches.listMine()[0];
  store.matches.claim(m.id, 'מדבקת כוכב');
  store.auth.switchDemoUser('u-found');
  assert.ok(store.matches.review(m.id, false).ok);
  assert.equal(store.reports.get('r-headphones-found').status, 'found');
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.reports.get('r-headphones-lost').status, 'lost');
  assert.equal(store.matches.get(m.id).attemptsLeft, 2);
  for (const details of ['ניסיון שני', 'ניסיון שלישי']) {
    store.auth.switchDemoUser('u-lost');
    assert.ok(store.matches.claim(m.id, details).ok);
    assert.equal(store.matches.claim(m.id, 'כפול').ok, false, 'one pending claim at a time');
    store.auth.switchDemoUser('u-found');
    assert.ok(store.matches.review(m.id, false).ok);
  }
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.matches.get(m.id).canRetry, false);
  assert.equal(store.matches.claim(m.id, 'רביעי').ok, false);
});

test('a retry after rejection can be approved; a closed report blocks it', () => {
  const { store } = freshStore();
  const as = (id) => store.auth.switchDemoUser(id);
  as('u-lost');
  const id = store.matches.listMine()[0].id;
  store.matches.claim(id, 'לא מדויק');
  as('u-found'); store.matches.review(id, false);
  as('u-lost'); store.matches.claim(id, 'מדבקת כוכב');
  as('u-found');
  assert.deepEqual(store.matches.get(id).claimDetails, ['לא מדויק', 'מדבקת כוכב']);
  store.matches.review(id, false);
  store.reports.close('r-headphones-found');
  as('u-lost');
  assert.equal(store.matches.claim(id, 'שוב').ok, false);
});

test('closing a report closes its matches; own reports never match each other', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-found');
  assert.ok(store.reports.close('r-headphones-found').ok);
  store.auth.switchDemoUser('u-lost');
  assert.equal(store.matches.listMine().length, 0);
  assert.equal(store.reports.get('r-headphones-lost').status, 'lost');
  assert.equal(store.reports.close('r-wallet-found').ok, false, 'only the owner can close');
  const mine = store.reports.create({ type: 'found', category: 'electronics', title: 'אוזניות סוני', color: 'black',
    buildingId: 'library', locationDetail: 'קומה 2', date: day(2), brand: 'Sony' });
  assert.equal(mine.matches.length, 0);
});

test('search: filters and Hebrew-tolerant text query', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  const ids = (f) => store.reports.listPublic(f).map((r) => r.id).sort();
  assert.deepEqual(ids({ q: 'אוזניות שחורות בספרייה' }), ['r-headphones-found', 'r-headphones-lost']);
  assert.deepEqual(ids({ type: 'found', category: 'wallets' }), ['r-wallet-found']);
  assert.deepEqual(ids({ color: 'blue', type: 'lost' }), ['r-hoodie-lost', 'r-keys-lost']);
  assert.deepEqual(ids({ buildingId: 'cafeteria' }), ['r-earbuds-found']);
  assert.ok(!ids({}).includes('r-card-lost'), 'returned reports are hidden by default');
  assert.ok(ids({ from: day(1) }).every((id) => !['r-wallet-found', 'r-keys-lost'].includes(id)));
});

test('resetDemo restores the seed and keeps a demo session', () => {
  const { store } = freshStore();
  store.auth.switchDemoUser('u-lost');
  store.notifications.markRead();
  assert.equal(store.notifications.unreadCount(), 0);
  store.resetDemo();
  assert.equal(store.auth.currentUser().id, 'u-lost');
  assert.equal(store.notifications.unreadCount(), 2);
});

test('seed reports reference catalog ids that exist', () => {
  for (const r of seed.build(NOW).reports) {
    assert.ok(catalog.category(r.category) && catalog.color(r.color) && catalog.building(r.buildingId), r.id);
  }
});
