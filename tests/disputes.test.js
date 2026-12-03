const test = require('node:test');
const assert = require('node:assert/strict');
const { freshStore, day } = require('./helpers.js');

/* two people with a lost report that matches the same found headphones */
function disputedHeadphones() {
  const { store } = freshStore();
  const as = (id) => store.auth.switchDemoUser(id);
  as('u-lost');
  const a = store.matches.listMine()[0].id;
  as('u-lost2');
  const b = store.reports.create({ type: 'lost', category: 'electronics', title: 'אוזניות שלי', color: 'black',
    buildingId: 'library', date: day(1), description: 'אוזניות שחורות' }).matches[0].id;
  return { store, as, a, b };
}

test('an earlier approval is taken back, and everyone must add details', () => {
  const { store, as, a, b } = disputedHeadphones();
  as('u-lost'); store.matches.claim(a, 'מדבקת כוכב');
  as('u-found'); assert.ok(store.matches.review(a, true).ok);
  as('u-lost2'); assert.ok(store.matches.claim(b, 'שריטה בצד').ok);
  assert.equal(store.matches.get(b).status, 'more_info');
  as('u-lost');
  assert.equal(store.matches.get(a).status, 'more_info');
  assert.equal(store.matches.markReturned(a).ok, false);
  assert.ok(store.notifications.listMine().some((n) => n.kind === 'more_info' && n.refId === a));
  assert.ok(store.matches.claim(a, 'שם המכשיר').ok);
  as('u-found');
  assert.equal(store.matches.review(a, true).ok, false, 'the other claimant has not answered yet');
  as('u-lost2'); assert.ok(store.matches.claim(b, 'כבל אדום').ok);
  as('u-found');
  assert.deepEqual(store.matches.get(a).rivalIds, [b]);
  assert.ok(store.matches.review(a, true).ok);
  assert.equal(store.matches.get(b).status, 'rejected');
  assert.equal(store.matches.review(b, true).ok, false, 'never two approvals');
  as('u-lost');
  assert.equal(store.matches.get(b), null, 'claimants never see each other');
});

test('a claimant who does not answer can be turned down', () => {
  const { store, as, a, b } = disputedHeadphones();
  as('u-lost'); store.matches.claim(a, 'מדבקת כוכב');
  as('u-lost2'); store.matches.claim(b, 'שריטה בצד');
  as('u-lost'); store.matches.claim(a, 'שם המכשיר');
  as('u-found');
  assert.ok(store.matches.review(b, false).ok);
  assert.ok(store.matches.review(a, true).ok);
});

test('suspended cases go to the campus office, which decides without identities', () => {
  const { store, as, a, b } = disputedHeadphones();
  as('u-lost'); store.matches.claim(a, 'מדבקת כוכב');
  as('u-found'); assert.equal(store.matches.suspend(a).ok, false, 'one claimant is not a dispute');
  as('u-lost2'); store.matches.claim(b, 'שריטה בצד');
  assert.equal(store.matches.suspend(b).ok, false, 'only the finder');
  as('u-found');
  assert.ok(store.matches.suspend(a).ok);
  assert.equal(store.reports.get('r-headphones-found').status, 'suspended');
  assert.equal(store.reports.close('r-headphones-found').ok, false);
  assert.equal(store.matches.review(a, true).ok, false);
  assert.deepEqual(store.disputes.list(), []);
  assert.equal(store.disputes.resolve('r-headphones-found', a).ok, false);
  as('u-office');
  assert.ok(store.notifications.listMine().some((n) => n.kind === 'dispute'));
  const [c] = store.disputes.list();
  assert.equal(c.claimants.length, 2);
  assert.ok(!/ownerId|u-lost|demo\.findit/.test(JSON.stringify(c)));
  assert.equal(store.disputes.resolve('r-headphones-found', 'm-nope').ok, false);
  assert.ok(store.disputes.resolve('r-headphones-found', a).ok);
  assert.deepEqual(store.disputes.list(), []);
  as('u-lost'); assert.equal(store.matches.get(a).status, 'approved');
  as('u-lost2'); assert.equal(store.matches.get(b).status, 'rejected');
});

test('a late claim joins the case; the office can reject everyone', () => {
  const { store, as, a, b } = disputedHeadphones();
  as('u-lost'); store.matches.claim(a, 'מדבקת כוכב');
  as('u-lost2'); store.matches.claim(b, 'שריטה בצד');
  as('u-found'); store.matches.suspend(b);
  as('u-lost');
  const late = store.reports.create({ type: 'lost', category: 'electronics', title: 'אוזניות', color: 'black',
    buildingId: 'library', date: day(1), description: 'אוזניות' }).matches[0].id;
  store.matches.claim(late, 'מדבקה');
  assert.equal(store.matches.get(late).status, 'suspended');
  as('u-office');
  assert.equal(store.disputes.list()[0].claimants.length, 3);
  assert.ok(store.disputes.resolve('r-headphones-found', null).ok);
  assert.equal(store.reports.get('r-headphones-found').status, 'found');
});


test('a new claimant cancels an agreed hand-off, but not one already being confirmed', () => {
  const when = { spotId: 'security-gate', date: day(-2), time: '12:00' };
  for (const confirmed of [false, true]) {
    const { store, as, a, b } = disputedHeadphones();
    as('u-lost'); store.matches.claim(a, 'מדבקת כוכב');
    as('u-found'); store.matches.review(a, true); store.matches.proposeHandoff(a, when);
    as('u-lost'); store.matches.acceptHandoff(a);
    if (confirmed) store.matches.markReturned(a);
    as('u-lost2');
    assert.equal(store.matches.claim(b, 'שריטה').ok, !confirmed);
    as('u-lost');
    assert.equal(store.matches.get(a).status, confirmed ? 'approved' : 'more_info');
    if (!confirmed) assert.equal(store.matches.get(a).handoff, null);
  }
});
