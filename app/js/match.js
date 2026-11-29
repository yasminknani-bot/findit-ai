/* FindIt AI — match scoring (pure: no DOM, no storage). Rules from docs/mvp-plan.md.
   score(lost, found, catalog) -> { score 0-100, breakdown } or null when the category differs. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.match = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var WEIGHTS = { category: 30, color: 25, location: 20, time: 15, brand: 10 };
  var THRESHOLD = 60;
  var DAY = 24 * 60 * 60 * 1000;

  function norm(s) { return String(s || '').trim().toLowerCase().replace(/[\s"'׳״.,-]+/g, ' ').trim(); }

  function colorScore(a, b, catalog) {
    if (!a || !b) return 0;
    if (a === b) return 100;
    var ca = catalog.color(a), cb = catalog.color(b);
    if (ca && cb && ca.family === cb.family && ca.family !== 'other') return 50;
    return 0;
  }

  function locationScore(lost, found, catalog) {
    var a = catalog.building(lost.buildingId), b = catalog.building(found.buildingId);
    if (!a || !b) return 0;
    if (a.id === b.id) {
      var da = norm(lost.locationDetail), db = norm(found.locationDetail);
      return da && da === db ? 100 : 75;
    }
    if (a.other || b.other) return 30;
    return 0;
  }

  /* days from the loss to the find; a find more than a day before the loss can't be it */
  function timeScore(lost, found) {
    var dl = Date.parse(lost.date), df = Date.parse(found.date);
    if (isNaN(dl) || isNaN(df)) return 0;
    var days = Math.round((df - dl) / DAY);
    if (days < -1) return 0;
    if (days <= 1) return 100;
    if (days <= 3) return 60;
    if (days <= 7) return 30;
    return 0;
  }

  function score(lost, found, catalog) {
    if (!lost || !found || lost.category !== found.category) return null;
    var b = {
      category: 100,
      color: colorScore(lost.color, found.color, catalog),
      location: locationScore(lost, found, catalog),
      time: timeScore(lost, found)
    };
    /* brand counts only when both reports name one; otherwise its weight is left out */
    if (norm(lost.brand) && norm(found.brand)) b.brand = norm(lost.brand) === norm(found.brand) ? 100 : 0;
    var sum = 0, weights = 0;
    Object.keys(b).forEach(function (k) { sum += WEIGHTS[k] * b[k]; weights += WEIGHTS[k]; });
    return { score: Math.round(sum / weights), breakdown: b };
  }

  return { score: score, WEIGHTS: WEIGHTS, THRESHOLD: THRESHOLD };
});
