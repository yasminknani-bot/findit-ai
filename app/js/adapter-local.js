/* FindIt AI — storage adapter over localStorage.
   store.js only talks to this interface: get(key, fallback), set(key, value), remove(key), clear().
   To move to a real server, write adapter-api.js with the same shape and swap it in store.js. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.adapters = root.FindIt.adapters || {};
  root.FindIt.adapters.local = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  var PREFIX = 'findit.';

  /* In-memory stand-in, used by tests and when the browser blocks localStorage
     (private mode, blocked site data). Data then lasts only until the page closes. */
  function memoryStorage() {
    var data = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[k] = String(v); },
      removeItem: function (k) { delete data[k]; },
      key: function (i) { return Object.keys(data)[i] || null; },
      get length() { return Object.keys(data).length; }
    };
  }

  function browserStorage() {
    try {
      var s = window.localStorage, probe = PREFIX + 'probe';
      s.setItem(probe, '1'); s.removeItem(probe);
      return { storage: s, persistent: true };
    } catch (e) {
      return { storage: memoryStorage(), persistent: false };
    }
  }

  function create(storage) {
    return {
      get: function (key, fallback) {
        try {
          var raw = storage.getItem(PREFIX + key);
          return raw == null ? fallback : JSON.parse(raw);
        } catch (e) { return fallback; }
      },
      set: function (key, value) {
        try { storage.setItem(PREFIX + key, JSON.stringify(value)); return true; }
        catch (e) { return false; } /* quota exceeded: caller decides what to tell the user */
      },
      remove: function (key) { try { storage.removeItem(PREFIX + key); } catch (e) { /* ignore */ } },
      clear: function () {
        var keys = [];
        for (var i = 0; i < storage.length; i++) {
          var k = storage.key(i);
          if (k && k.indexOf(PREFIX) === 0) keys.push(k);
        }
        keys.forEach(function (k) { try { storage.removeItem(k); } catch (e) { /* ignore */ } });
      }
    };
  }

  return { create: create, memoryStorage: memoryStorage, browserStorage: browserStorage };
});
