/* FindIt AI — the data layer. Every screen reads and writes through FindIt.store only.
   Privacy rule: public reads return a projection with no ownerId and no secret identifiers.
   Note: in the localStorage MVP this is a convention, not real enforcement (all data is in
   the browser). Real enforcement arrives with the server adapter (docs/mvp-plan.md). */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.createStore = api.createStore;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var SCHEMA_VERSION = 1;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var COLLECTIONS = ['users', 'reports', 'secrets', 'matches', 'claims', 'notifications', 'handoffs', 'feedback'];

  function hex(buffer) {
    return Array.prototype.map.call(new Uint8Array(buffer), function (b) {
      return ('0' + b.toString(16)).slice(-2);
    }).join('');
  }
  function sha256(text) {
    var subtle = root.crypto && root.crypto.subtle;
    if (!subtle) return Promise.reject(new Error('no-webcrypto'));
    return subtle.digest('SHA-256', new TextEncoder().encode(text)).then(hex);
  }
  function randomId(prefix) {
    var rnd = root.crypto && root.crypto.getRandomValues
      ? hex(root.crypto.getRandomValues(new Uint8Array(6)))
      : Math.random().toString(16).slice(2, 14);
    return prefix + '-' + rnd;
  }

  /* opts: { adapter, seed, now } — now() is injectable for tests */
  function createStore(opts) {
    var db = opts.adapter;
    var seed = opts.seed;
    var now = opts.now || function () { return Date.now(); };

    function all(name) { return db.get(name, []); }
    function save(name, list) {
      if (!db.set(name, list)) throw new Error('storage-full');
    }
    function nowIso() { return new Date(now()).toISOString(); }

    /* ---------- setup ---------- */
    function load(data) {
      COLLECTIONS.forEach(function (c) { save(c, data[c] || []); });
      db.set('version', SCHEMA_VERSION);
    }
    function init() {
      if (db.get('version', null) !== SCHEMA_VERSION) load(seed.build(now()));
    }
    function resetDemo() {
      var session = db.get('session', null);
      db.clear();
      load(seed.build(now()));
      /* keep the person signed in if their account still exists (demo accounts always do) */
      if (session && findUser(session.userId)) db.set('session', session);
    }

    /* ---------- users and auth ---------- */
    function findUser(id) { return all('users').filter(function (u) { return u.id === id; })[0] || null; }
    function publicUser(u) {
      return u && { id: u.id, email: u.email, displayName: u.displayName, role: u.role, demo: !!u.demo };
    }
    function currentUser() {
      var s = db.get('session', null);
      return s ? publicUser(findUser(s.userId)) : null;
    }
    function startSession(user) {
      db.set('session', { userId: user.id, since: nowIso() });
      return publicUser(user);
    }

    function register(input) {
      var email = String(input.email || '').trim().toLowerCase();
      var password = String(input.password || '');
      var displayName = String(input.displayName || '').trim();
      var errors = {};
      if (!displayName) errors.displayName = 'כתבו שם תצוגה.';
      if (!EMAIL_RE.test(email)) errors.email = 'כתבו כתובת דוא"ל תקינה.';
      if (password.length < 8) errors.password = 'הסיסמה צריכה להכיל לפחות 8 תווים.';
      if (!errors.email && all('users').some(function (u) { return u.email === email; })) {
        errors.email = 'כבר קיים חשבון עם הדוא"ל הזה. נסו להתחבר.';
      }
      if (Object.keys(errors).length) return Promise.resolve({ ok: false, errors: errors });
      var salt = randomId('s');
      return sha256(salt + ':' + password).then(function (hash) {
        var user = { id: randomId('u'), email: email, displayName: displayName, role: 'student',
          salt: salt, passwordHash: hash, createdAt: nowIso() };
        var users = all('users'); users.push(user); save('users', users);
        return { ok: true, user: startSession(user) };
      });
    }

    function login(emailInput, password) {
      var email = String(emailInput || '').trim().toLowerCase();
      var fail = { ok: false, errors: { form: 'הדוא"ל או הסיסמה שגויים.' } };
      var user = all('users').filter(function (u) { return u.email === email; })[0];
      if (!user || !password) return Promise.resolve(fail);
      return sha256(user.salt + ':' + password).then(function (hash) {
        return hash === user.passwordHash ? { ok: true, user: startSession(user) } : fail;
      });
    }

    function logout() { db.remove('session'); }

    /* Demo only: switch between the seeded accounts without typing a password. */
    function listDemoUsers() { return all('users').filter(function (u) { return u.demo; }).map(publicUser); }
    function switchDemoUser(id) {
      var u = findUser(id);
      if (!u || !u.demo) return { ok: false };
      return { ok: true, user: startSession(u) };
    }

    function updateProfile(changes) {
      var me = currentUser();
      if (!me) return { ok: false, errors: { form: 'צריך להתחבר.' } };
      var name = String(changes.displayName || '').trim();
      if (!name) return { ok: false, errors: { displayName: 'כתבו שם תצוגה.' } };
      var users = all('users').map(function (u) {
        return u.id === me.id ? Object.assign({}, u, { displayName: name }) : u;
      });
      save('users', users);
      return { ok: true, user: currentUser() };
    }

    /* ---------- reports (read side; writing arrives in stage 2) ---------- */
    var PUBLIC_FIELDS = ['id', 'type', 'status', 'category', 'color', 'brand', 'title', 'description',
      'buildingId', 'locationDetail', 'date', 'photo', 'createdAt', 'updatedAt', 'returnedAt', 'archivedAt'];
    function project(r, me) {
      var out = {};
      PUBLIC_FIELDS.forEach(function (f) { if (r[f] !== undefined) out[f] = r[f]; });
      out.isMine = !!(me && r.ownerId === me.id);
      return out;
    }
    function newestFirst(a, b) { return a.createdAt < b.createdAt ? 1 : -1; }

    function listPublicReports(filter) {
      var me = currentUser();
      filter = filter || {};
      return all('reports')
        .filter(function (r) { return !r.archivedAt; })
        .filter(function (r) { return !filter.type || r.type === filter.type; })
        .sort(newestFirst)
        .map(function (r) { return project(r, me); });
    }
    function listMyReports() {
      var me = currentUser();
      if (!me) return [];
      return all('reports').filter(function (r) { return r.ownerId === me.id; })
        .sort(newestFirst).map(function (r) { return project(r, me); });
    }
    function getReport(id) {
      var r = all('reports').filter(function (x) { return x.id === id; })[0];
      return r ? project(r, currentUser()) : null;
    }
    /* Only the owner of the report gets its secret identifiers. */
    function getMySecret(reportId) {
      var me = currentUser();
      var r = all('reports').filter(function (x) { return x.id === reportId; })[0];
      if (!me || !r || r.ownerId !== me.id) return null;
      var s = all('secrets').filter(function (x) { return x.reportId === reportId; })[0];
      return s ? s.secretMarks : '';
    }

    /* ---------- notifications ---------- */
    function myNotifications() {
      var me = currentUser();
      if (!me) return [];
      return all('notifications').filter(function (n) { return n.userId === me.id; }).sort(newestFirst);
    }
    function unreadCount() {
      return myNotifications().filter(function (n) { return !n.readAt; }).length;
    }
    function markRead(id) {
      var me = currentUser();
      save('notifications', all('notifications').map(function (n) {
        return n.id === id && me && n.userId === me.id && !n.readAt ? Object.assign({}, n, { readAt: nowIso() }) : n;
      }));
    }

    return {
      init: init,
      resetDemo: resetDemo,
      auth: { register: register, login: login, logout: logout, currentUser: currentUser,
        listDemoUsers: listDemoUsers, switchDemoUser: switchDemoUser, updateProfile: updateProfile },
      reports: { listPublic: listPublicReports, listMine: listMyReports, get: getReport, getMySecret: getMySecret },
      notifications: { listMine: myNotifications, unreadCount: unreadCount, markRead: markRead }
    };
  }

  /* Browser: one shared store instance, seeded on first run. */
  if (typeof window !== 'undefined' && root.FindIt && root.FindIt.adapters && root.FindIt.seed) {
    var picked = root.FindIt.adapters.local.browserStorage();
    root.FindIt.storagePersistent = picked.persistent;
    root.FindIt.store = createStore({ adapter: root.FindIt.adapters.local.create(picked.storage), seed: root.FindIt.seed });
    root.FindIt.store.init();
  }

  return { createStore: createStore, SCHEMA_VERSION: SCHEMA_VERSION };
});
