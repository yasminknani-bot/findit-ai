const test = require('node:test');
const assert = require('node:assert/strict');
const agent = require('../frontend/js/agent.js');
const { NOW, day, catalog } = require('./helpers.js');

test('the example from the product spec fills type, category, color, building', () => {
  const r = agent.parse('איבדתי ארנק שחור ליד הספרייה', NOW);
  assert.equal(r.fields.type, 'lost');
  assert.equal(r.fields.category, 'wallets');
  assert.equal(r.fields.color, 'black');
  assert.equal(r.fields.buildingId, 'library');
  assert.equal(r.fields.title, 'ארנק שחור');
  assert.deepEqual(r.questions, ['באיזה יום זה קרה?']);
});
test('found item with floor, room and relative date', () => {
  const r = agent.parse('מצאתי אוזניות לבנות בקפיטריה קומה 1 חדר 12 אתמול', NOW);
  assert.equal(r.fields.type, 'found');
  assert.equal(r.fields.category, 'electronics');
  assert.equal(r.fields.color, 'white');
  assert.equal(r.fields.title, 'אוזניות לבנות');
  assert.equal(r.fields.buildingId, 'cafeteria');
  assert.equal(r.fields.locationDetail, 'קומה 1, חדר 12');
  assert.equal(r.fields.date, day(1));
  assert.equal(r.questions.length, 0);
});
test('weekday means the most recent past one; student card beats wallet', () => {
  const r = agent.parse('שכחתי כרטיס סטודנט כחול ביום חמישי', NOW); // NOW is a Sunday
  assert.equal(r.fields.category, 'student-card');
  assert.equal(r.fields.date, day(3));
});
test('empty text asks every question', () => {
  assert.equal(agent.parse('', NOW).questions.length, 5);
});

test('the pilot building has a real name, and the agent knows it', () => {
  assert.equal(catalog.pilotBuilding().label, 'בניין מדעי החברה');
  catalog.buildings.forEach((b) => assert.ok(!/[[\]]/.test(b.label), 'placeholder label: ' + b.label));
  assert.equal(agent.parse('איבדתי ארנק שחור בבניין מדעי החברה', NOW).fields.buildingId, 'pilot');
  assert.equal(agent.parse('איבדתי ארנק שחור בבניין מדעי הרוח', NOW).fields.buildingId, 'humanities');
});
