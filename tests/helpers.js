const adapters = require('../backend/lib/adapter-local.js');
const catalog = require('../frontend/js/data/catalog.js');
const seed = require('../backend/lib/seed.js');
const matcher = require('../backend/lib/match.js');
const { createStore } = require('../backend/lib/store.js');

const NOW = Date.parse('2026-11-29T10:00:00Z'); // a Sunday
const DAY = 24 * 60 * 60 * 1000;
const day = (n) => new Date(NOW - n * DAY).toISOString().slice(0, 10);

function freshStore(storage = adapters.memoryStorage()) {
  const store = createStore({ adapter: adapters.create(storage), seed, catalog, matcher, now: () => NOW });
  store.init();
  return { store, storage };
}
module.exports = { adapters, catalog, seed, matcher, createStore, freshStore, NOW, DAY, day };
