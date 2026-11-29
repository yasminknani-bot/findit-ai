const test = require('node:test');
const assert = require('node:assert/strict');
const { matcher, catalog, day } = require('./helpers.js');

const lost = { category: 'electronics', color: 'black', buildingId: 'library', locationDetail: 'קומה 2', date: day(2), brand: 'Sony' };
const found = { category: 'electronics', color: 'black', buildingId: 'library', locationDetail: 'קומת הכניסה', date: day(0), brand: '' };

test('the demo story scores 88%: same building, other floor, 2 days, no brand on the find', () => {
  const r = matcher.score(lost, found, catalog);
  assert.deepEqual(r.breakdown, { category: 100, color: 100, location: 75, time: 60 });
  assert.equal(r.score, 88);
});
test('different category is never a match', () => {
  assert.equal(matcher.score(lost, { ...found, category: 'keys' }, catalog), null);
});
test('color family gives partial credit; other colors none', () => {
  assert.equal(matcher.score(lost, { ...found, color: 'gray' }, catalog).breakdown.color, 50);
  assert.equal(matcher.score(lost, { ...found, color: 'red' }, catalog).breakdown.color, 0);
});
test('location: same detail 100, other building 0, "other" 30', () => {
  assert.equal(matcher.score(lost, { ...found, locationDetail: 'קומה 2' }, catalog).breakdown.location, 100);
  assert.equal(matcher.score(lost, { ...found, buildingId: 'dorms' }, catalog).breakdown.location, 0);
  assert.equal(matcher.score(lost, { ...found, buildingId: 'other' }, catalog).breakdown.location, 30);
});
test('time: next day 100, a week 30, found long before the loss 0', () => {
  assert.equal(matcher.score(lost, { ...found, date: day(1) }, catalog).breakdown.time, 100);
  assert.equal(matcher.score({ ...lost, date: day(9) }, { ...found, date: day(3) }, catalog).breakdown.time, 30);
  assert.equal(matcher.score(lost, { ...found, date: day(5) }, catalog).breakdown.time, 0);
});
test('brand counts only when both reports name one', () => {
  const same = matcher.score(lost, { ...found, brand: 'sony ' }, catalog);
  assert.equal(same.breakdown.brand, 100);
  const diff = matcher.score(lost, { ...found, brand: 'Bose' }, catalog);
  assert.equal(diff.breakdown.brand, 0);
  assert.ok(diff.score < 88);
});
test('a perfect pair scores 100 and threshold is 60', () => {
  assert.equal(matcher.score(lost, { ...lost }, catalog).score, 100);
  assert.equal(matcher.THRESHOLD, 60);
});
