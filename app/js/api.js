/* FindIt AI — the browser side of the backend: Neon Auth sign-in and calls to the api function.
   FindIt.store keeps the names the screens used with the localStorage store, but every method
   returns a Promise, except auth.currentUser(), which answers at once from the cached session
   (so ui.js can redirect signed-out visitors before the page paints).

   How sign-in works:
   - Neon Auth (Better Auth) keeps an HttpOnly session cookie on its own domain, so every call
     to it uses credentials: 'include'.
   - GET {authUrl}/token turns that cookie into a JWT (valid 15 minutes). The api function checks
     the JWT against Neon Auth's JWKS and runs store.js as that user.
   - We cache { user, jwt, exp } in localStorage; no password is ever stored. */
(function (root) {
  var FindIt = root.FindIt = root.FindIt || {};
  var config = FindIt.config;
  var KEY = 'findit.auth'; /* not findit.session: that key belonged to the old localStorage store */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var refreshing = null;

  function readSession() {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; }
  }
  function writeSession(s) {
    try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
  }
  function expOf(jwt) {
    try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp * 1000; } catch (e) { return 0; }
  }

  function SignedOut() { var e = new Error('signed-out'); e.code = 'signed-out'; return e; }
  function Offline() { var e = new Error('offline'); e.code = 'offline'; return e; }

  function authFetch(path, body) {
    return fetch(config.authUrl + path, {
      method: body ? 'POST' : 'GET', credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) { return { ok: res.ok, status: res.status, data: data }; });
    }, function () { throw Offline(); });
  }

  /* a JWT that is valid for at least another minute */
  function jwt(force) {
    var s = readSession();
    if (!force && s && s.jwt && s.exp - Date.now() > 60000) return Promise.resolve(s.jwt);
    if (!refreshing) {
      refreshing = authFetch('/token').then(function (r) {
        refreshing = null;
        if (!r.ok || !r.data || !r.data.token) throw SignedOut();
        var cur = readSession() || {};
        writeSession({ user: cur.user || null, jwt: r.data.token, exp: expOf(r.data.token) });
        return r.data.token;
      }, function (e) { refreshing = null; throw e; });
    }
    return refreshing;
  }

  function post(calls, token) {
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    return fetch(config.apiUrl, { method: 'POST', headers: headers, body: JSON.stringify({ calls: calls }) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) { return { status: res.status, data: data }; });
      }, function () { throw Offline(); });
  }

  /* calls: [[action, args], ...] -> Promise of results in the same order */
  function batch(calls, opts) {
    var list = calls.map(function (c) { return { action: c[0], args: c[1] || [] }; });
    var pub = opts && opts.public;
    var send = function (force) {
      return (pub ? Promise.resolve(null) : jwt(force)).then(function (t) { return post(list, t); });
    };
    return send(false).then(function (r) {
      return r.status === 401 && !pub ? send(true) : r;
    }).then(function (r) {
      if (r.status === 401) { writeSession(null); throw SignedOut(); }
      if (r.status !== 200) { var e = new Error(r.data.error || 'server-error'); e.code = r.data.error; throw e; }
      return r.data.results;
    }).catch(function (e) {
      /* clear the cached user first, or login.html would send us straight back */
      if (e.code === 'signed-out' && !pub) { writeSession(null); toLogin(); }
      throw e;
    });
  }
  function call(action) {
    var args = Array.prototype.slice.call(arguments, 1);
    return batch([[action, args]]).then(function (r) { return r[0]; });
  }

  function toLogin() {
    if (/(^|\/)login\.html$/.test(location.pathname)) return;
    var page = (location.pathname.split('/').pop() || 'home-feed.html') + location.search;
    location.replace('login.html?next=' + encodeURIComponent(page));
  }

  /* ---------- sign in / sign up / sign out ---------- */
  var AUTH_ERRORS = {
    INVALID_EMAIL_OR_PASSWORD: { form: 'הדוא"ל או הסיסמה שגויים.' },
    USER_ALREADY_EXISTS: { email: 'כבר קיים חשבון עם הדוא"ל הזה. נסו להתחבר.' },
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: { email: 'כבר קיים חשבון עם הדוא"ל הזה. נסו להתחבר.' },
    INVALID_EMAIL: { email: 'כתבו כתובת דוא"ל תקינה.' },
    PASSWORD_TOO_SHORT: { password: 'הסיסמה צריכה להכיל לפחות 8 תווים.' },
    PASSWORD_TOO_LONG: { password: 'הסיסמה ארוכה מדי.' }
  };
  function authError(r) {
    var code = r.data && r.data.code;
    if (AUTH_ERRORS[code]) return AUTH_ERRORS[code];
    if (r.status === 429) return { form: 'יותר מדי ניסיונות. נסו שוב בעוד דקה.' };
    return { form: 'ההתחברות נכשלה. נסו שוב.' };
  }
  /* after Neon Auth accepted the password: get a JWT and our users row */
  function finishSignIn() {
    writeSession(null);
    return jwt(true).then(function () { return call('auth.me'); }).then(function (user) {
      var s = readSession();
      writeSession({ user: user, jwt: s.jwt, exp: s.exp });
      return { ok: true, user: user };
    });
  }
  function offlineResult(e) {
    if (e && e.code === 'offline') return { ok: false, errors: { form: 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.' } };
    throw e;
  }
  function login(emailInput, password) {
    var email = String(emailInput || '').trim().toLowerCase();
    if (!email || !password) return Promise.resolve({ ok: false, errors: { form: 'הדוא"ל או הסיסמה שגויים.' } });
    return authFetch('/sign-in/email', { email: email, password: String(password) }).then(function (r) {
      return r.ok ? finishSignIn() : { ok: false, errors: authError(r) };
    }).catch(offlineResult);
  }
  function register(input) {
    var email = String(input.email || '').trim().toLowerCase();
    var password = String(input.password || '');
    var displayName = String(input.displayName || '').trim();
    var errors = {};
    if (!displayName) errors.displayName = 'כתבו שם תצוגה.';
    if (!EMAIL_RE.test(email)) errors.email = 'כתבו כתובת דוא"ל תקינה.';
    if (password.length < 8) errors.password = 'הסיסמה צריכה להכיל לפחות 8 תווים.';
    if (Object.keys(errors).length) return Promise.resolve({ ok: false, errors: errors });
    return authFetch('/sign-up/email', { email: email, password: password, name: displayName }).then(function (r) {
      return r.ok ? finishSignIn() : { ok: false, errors: authError(r) };
    }).catch(offlineResult);
  }
  function logout() {
    writeSession(null);
    return authFetch('/sign-out', {}).catch(function () { /* signed out locally anyway */ });
  }
  /* demo accounts share the public demo password, so switching is a normal sign-in */
  function switchDemoUser(email) {
    return logout().then(function () { return login(email, 'demo1234'); });
  }
  function updateProfile(changes) {
    return call('auth.updateProfile', changes).then(function (res) {
      if (res.ok) { var s = readSession(); if (s) { s.user = res.user; writeSession(s); } }
      return res;
    });
  }

  function bind(action) { return function () { return call.apply(null, [action].concat(Array.prototype.slice.call(arguments))); }; }

  FindIt.api = { batch: batch, call: call, jwt: jwt };
  FindIt.store = {
    batch: batch,
    resetDemo: bind('resetDemo'),
    auth: {
      currentUser: function () { var s = readSession(); return s && s.user ? s.user : null; },
      refresh: function () {
        return call('auth.me').then(function (user) { var s = readSession(); if (s) { s.user = user; writeSession(s); } return user; });
      },
      login: login, register: register, logout: logout, switchDemoUser: switchDemoUser, updateProfile: updateProfile,
      listDemoUsers: function () { return batch([['auth.listDemoUsers']], { public: true }).then(function (r) { return r[0]; }); }
    },
    reports: { listPublic: bind('reports.listPublic'), listMine: bind('reports.listMine'), get: bind('reports.get'),
      getMySecret: bind('reports.getMySecret'), create: bind('reports.create'), close: bind('reports.close') },
    matches: { listMine: bind('matches.listMine'), get: bind('matches.get'), forReport: bind('matches.forReport'),
      claim: bind('matches.claim'), review: bind('matches.review'), suspend: bind('matches.suspend'),
      proposeHandoff: bind('matches.proposeHandoff'), acceptHandoff: bind('matches.acceptHandoff'),
      markReturned: bind('matches.markReturned') },
    disputes: { list: bind('disputes.list'), resolve: bind('disputes.resolve') },
    notifications: { listMine: bind('notifications.listMine'), unreadCount: bind('notifications.unreadCount'),
      markRead: bind('notifications.markRead') }
  };

  /* For screens: a failed call shows one toast instead of an uncaught error. */
  FindIt.failed = function (e) {
    if (e && e.code === 'signed-out') return; /* already on the way to the login screen */
    if (FindIt.toast) FindIt.toast(e && e.code === 'offline' ? 'אין חיבור לשרת. בדקו את החיבור לאינטרנט ונסו שוב.' : 'משהו השתבש. נסו שוב.');
    if (root.console) console.error(e);
  };
})(window);
