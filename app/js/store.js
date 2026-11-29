/* FindIt AI — the data layer. Every screen reads and writes through FindIt.store only.
   Privacy rules:
   - Public reads return a projection with no ownerId and no secret identifiers.
   - A match is visible only to its two participants (lost owner, finder).
   - Ownership details in a claim are visible only to the claimant and the finder.
   In the localStorage MVP this is a convention, not real enforcement (all data is in the
   browser). Real enforcement arrives with a server adapter (docs/mvp-plan.md). */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.createStore = api.createStore;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var SCHEMA_VERSION = 2;
  var DAY = 24 * 60 * 60 * 1000;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var COLLECTIONS = ['users', 'reports', 'secrets', 'matches', 'claims', 'notifications'];
  var ACTIVE_MATCH = ['possible', 'claimed', 'approved'];
  var DONE_REPORT = ['returned', 'closed'];

  var TEXT = {
    matchLost: 'נמצא פריט שעשוי להתאים לחפץ שאיבדתם. היכנסו לאפליקציה לצפייה בפרטים ולהמשך תהליך האימות.',
    matchFound: 'דיווח "אבד" עשוי להתאים לחפץ שמצאתם. אם מי שאיבד ימסור פרטים מזהים, תתבקשו לבדוק אותם.',
    claim: 'מי שאיבד מסר פרטים מזהים עבור חפץ שמצאתם. בדקו אם הם תואמים.',
    approved: 'המוצא אישר שהפרטים המזהים תואמים. תאמו את ההחזרה באחת מנקודות ההחזרה הבטוחות בקמפוס.',
    rejected: 'המוצא סימן שהפרטים המזהים לא תואמים לחפץ הזה.',
    returned: 'החפץ סומן כ"הוחזר לבעליו". תודה שעזרתם!'
  };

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
  /* Hebrew-tolerant token match: drop one prefix letter and common plural/feminine endings */
  function stem(token) {
    var t = token;
    if (t.length > 3 && /^[הבלומשכו]/.test(t)) t = t.slice(1);
    if (t.length > 3) t = t.replace(/(ות|ים|יים|ה|ת|י)$/, '');
    return t;
  }

  /* opts: { adapter, seed, catalog, matcher, now } — now() is injectable for tests */
  function createStore(opts) {
    var db = opts.adapter;
    var seed = opts.seed;
    var catalog = opts.catalog;
    var matcher = opts.matcher;
    var now = opts.now || function () { return Date.now(); };

    function all(name) { return db.get(name, []); }
    function save(name, list) { if (!db.set(name, list)) throw new Error('storage-full'); }
    function nowIso() { return new Date(now()).toISOString(); }
    function find(name, id) { return all(name).filter(function (x) { return x.id === id; })[0] || null; }
    function update(name, id, changes) {
      save(name, all(name).map(function (x) { return x.id === id ? Object.assign({}, x, changes) : x; }));
    }
    function notify(userId, kind, refId, text) {
      var list = all('notifications');
      list.push({ id: randomId('n'), userId: userId, kind: kind, refId: refId, text: text, createdAt: nowIso(), readAt: null });
      save('notifications', list);
    }

    /* ---------- setup ---------- */
    function load(data) {
      COLLECTIONS.forEach(function (c) { save(c, data[c] || []); });
      db.set('version', SCHEMA_VERSION);
      all('reports').filter(function (r) { return r.type === 'lost'; }).forEach(function (r) { runMatching(r.id); });
    }
    function init() {
      if (db.get('version', null) !== SCHEMA_VERSION) {
        var session = db.get('session', null);
        db.clear();
        load(seed.build(now()));
        if (session && findUser(session.userId)) db.set('session', session);
      }
    }
    function resetDemo() {
      var session = db.get('session', null);
      db.clear();
      load(seed.build(now()));
      if (session && findUser(session.userId)) db.set('session', session);
    }

    /* ---------- users and auth ---------- */
    function findUser(id) { return find('users', id); }
    function publicUser(u) {
      return u && { id: u.id, email: u.email, displayName: u.displayName, role: u.role, demo: !!u.demo };
    }
    function me() {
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
    function listDemoUsers() { return all('users').filter(function (u) { return u.demo; }).map(publicUser); }
    function switchDemoUser(id) {
      var u = findUser(id);
      if (!u || !u.demo) return { ok: false };
      return { ok: true, user: startSession(u) };
    }
    function updateProfile(changes) {
      var user = me();
      if (!user) return { ok: false, errors: { form: 'צריך להתחבר.' } };
      var name = String(changes.displayName || '').trim();
      if (!name) return { ok: false, errors: { displayName: 'כתבו שם תצוגה.' } };
      update('users', user.id, { displayName: name });
      return { ok: true, user: me() };
    }

    /* ---------- reports ---------- */
    var PUBLIC_FIELDS = ['id', 'type', 'status', 'category', 'color', 'brand', 'title', 'description',
      'buildingId', 'locationDetail', 'date', 'photo', 'createdAt', 'updatedAt', 'returnedAt'];
    function project(r, user) {
      var out = {};
      PUBLIC_FIELDS.forEach(function (f) { if (r[f] !== undefined) out[f] = r[f]; });
      out.isMine = !!(user && r.ownerId === user.id);
      return out;
    }
    function newestFirst(a, b) { return a.createdAt < b.createdAt ? 1 : -1; }

    function haystack(r) {
      var c = catalog.category(r.category), col = catalog.color(r.color), b = catalog.building(r.buildingId);
      return [r.title, r.description, r.brand, r.locationDetail, c && c.label, col && col.label, b && b.label,
        r.type === 'lost' ? 'אבד' : 'נמצא'].join(' ').toLowerCase();
    }
    function matchesQuery(r, q) {
      var hay = haystack(r);
      return String(q || '').toLowerCase().split(/[\s,.]+/).filter(function (t) { return t.length > 1; })
        .every(function (t) { return hay.indexOf(t) >= 0 || hay.indexOf(stem(t)) >= 0; });
    }

    /* filter: { type, category, color, buildingId, from, to, q, includeDone } */
    function listPublic(filter) {
      var user = me();
      var f = filter || {};
      return all('reports')
        .filter(function (r) { return f.includeDone || DONE_REPORT.indexOf(r.status) < 0; })
        .filter(function (r) { return !f.type || r.type === f.type; })
        .filter(function (r) { return !f.category || r.category === f.category; })
        .filter(function (r) { return !f.color || r.color === f.color; })
        .filter(function (r) { return !f.buildingId || r.buildingId === f.buildingId; })
        .filter(function (r) { return !f.from || r.date >= f.from; })
        .filter(function (r) { return !f.to || r.date <= f.to; })
        .filter(function (r) { return !f.q || matchesQuery(r, f.q); })
        .sort(newestFirst)
        .map(function (r) { return project(r, user); });
    }
    function listMine() {
      var user = me();
      if (!user) return [];
      return all('reports').filter(function (r) { return r.ownerId === user.id; })
        .sort(newestFirst).map(function (r) { return project(r, user); });
    }
    function getReport(id) {
      var r = find('reports', id);
      return r ? project(r, me()) : null;
    }
    function getMySecret(reportId) {
      var user = me(), r = find('reports', reportId);
      if (!user || !r || r.ownerId !== user.id) return null;
      var s = all('secrets').filter(function (x) { return x.reportId === reportId; })[0];
      return s ? s.secretMarks : '';
    }

    function validateReport(input) {
      var e = {};
      var today = new Date(now()).toISOString().slice(0, 10);
      if (input.type !== 'lost' && input.type !== 'found') e.type = 'בחרו אם איבדתם או מצאתם.';
      if (!catalog.category(input.category)) e.category = 'בחרו סוג חפץ.';
      if (!String(input.title || '').trim()) e.title = 'כתבו מה החפץ (למשל: אוזניות שחורות).';
      if (!catalog.color(input.color)) e.color = 'בחרו צבע.';
      if (!catalog.building(input.buildingId)) e.buildingId = 'בחרו בניין.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date || '')) e.date = 'בחרו תאריך.';
      else if (input.date > today) e.date = 'התאריך לא יכול להיות בעתיד.';
      if (input.type === 'lost' && !String(input.description || '').trim()) e.description = 'תארו את החפץ בכמה מילים.';
      return e;
    }

    function createReport(input) {
      var user = me();
      if (!user) return { ok: false, errors: { form: 'צריך להתחבר.' } };
      var errors = validateReport(input);
      if (Object.keys(errors).length) return { ok: false, errors: errors };
      var t = nowIso();
      var report = {
        id: randomId('r'), ownerId: user.id, type: input.type, status: input.type,
        category: input.category, color: input.color, brand: String(input.brand || '').trim(),
        title: String(input.title).trim(), description: String(input.description || '').trim(),
        buildingId: input.buildingId, locationDetail: String(input.locationDetail || '').trim(),
        date: input.date, photo: input.photo || null, createdAt: t, updatedAt: t
      };
      var reports = all('reports'); reports.push(report);
      try {
        save('reports', reports);
      } catch (err) {
        return { ok: false, errors: { form: report.photo ? 'אין מספיק מקום בדפדפן לתמונה. נסו בלי תמונה.' : 'אין מספיק מקום לשמור בדפדפן.' } };
      }
      var secret = String(input.secretMarks || '').trim();
      if (secret) { var s = all('secrets'); s.push({ reportId: report.id, secretMarks: secret }); save('secrets', s); }
      var created = runMatching(report.id);
      return { ok: true, report: project(find('reports', report.id), user),
        matches: created.map(function (m) { return { id: m.id, score: m.score }; }) };
    }

    function closeReport(id) {
      var user = me(), r = find('reports', id);
      if (!user || !r || r.ownerId !== user.id) return { ok: false };
      update('reports', id, { status: 'closed', updatedAt: nowIso() });
      all('matches').forEach(function (m) {
        if ((m.lostId === id || m.foundId === id) && ACTIVE_MATCH.indexOf(m.status) >= 0) {
          update('matches', m.id, { status: 'closed' });
          refreshStatus(m.lostId === id ? m.foundId : m.lostId);
        }
      });
      return { ok: true };
    }

    /* ---------- matching ---------- */
    function refreshStatus(reportId) {
      var r = find('reports', reportId);
      if (!r || DONE_REPORT.indexOf(r.status) >= 0) return;
      var active = all('matches').filter(function (m) {
        return (m.lostId === reportId || m.foundId === reportId) && ACTIVE_MATCH.indexOf(m.status) >= 0;
      });
      var status = active.some(function (m) { return m.status !== 'possible'; }) ? 'verifying'
        : active.length ? 'possible_match' : r.type;
      if (status !== r.status) update('reports', reportId, { status: status, updatedAt: nowIso() });
    }

    function runMatching(reportId) {
      var r = find('reports', reportId);
      if (!r || DONE_REPORT.indexOf(r.status) >= 0) return [];
      var existing = all('matches');
      var created = [];
      all('reports').forEach(function (o) {
        if (o.type === r.type || o.ownerId === r.ownerId || DONE_REPORT.indexOf(o.status) >= 0) return;
        var lost = r.type === 'lost' ? r : o, found = r.type === 'found' ? r : o;
        if (existing.some(function (m) { return m.lostId === lost.id && m.foundId === found.id; })) return;
        var s = matcher.score(lost, found, catalog);
        if (!s || s.score < matcher.THRESHOLD) return;
        var m = { id: randomId('m'), lostId: lost.id, foundId: found.id, score: s.score,
          breakdown: s.breakdown, status: 'possible', createdAt: nowIso() };
        existing.push(m); created.push(m);
      });
      if (!created.length) return [];
      save('matches', existing);
      created.forEach(function (m) {
        var lost = find('reports', m.lostId), found = find('reports', m.foundId);
        refreshStatus(lost.id); refreshStatus(found.id);
        notify(lost.ownerId, 'match', m.id, TEXT.matchLost);
        notify(found.ownerId, 'match', m.id, TEXT.matchFound);
      });
      return created;
    }

    function roleIn(m, user) {
      if (!user || !m) return null;
      var lost = find('reports', m.lostId), found = find('reports', m.foundId);
      if (lost && lost.ownerId === user.id) return 'owner';
      if (found && found.ownerId === user.id) return 'finder';
      return null;
    }
    function viewMatch(m, user) {
      var role = roleIn(m, user);
      if (!role) return null;
      var claim = all('claims').filter(function (c) { return c.matchId === m.id; }).sort(newestFirst)[0];
      return {
        id: m.id, score: m.score, breakdown: m.breakdown, status: m.status, createdAt: m.createdAt, role: role,
        lost: project(find('reports', m.lostId), user), found: project(find('reports', m.foundId), user),
        /* only the two participants reach this point, so the claim details stay between them */
        claim: claim ? { status: claim.status, details: claim.details, createdAt: claim.createdAt, reviewedAt: claim.reviewedAt || null } : null
      };
    }
    function listMyMatches() {
      var user = me();
      return all('matches').filter(function (m) { return m.status !== 'closed' && roleIn(m, user); })
        .sort(function (a, b) { return b.score - a.score; })
        .map(function (m) { return viewMatch(m, user); });
    }
    function getMatch(id) { return viewMatch(find('matches', id), me()); }
    function matchesForReport(reportId) {
      return listMyMatches().filter(function (m) { return m.lost.id === reportId || m.found.id === reportId; });
    }

    /* ---------- ownership verification ---------- */
    function submitClaim(matchId, details) {
      var user = me(), m = find('matches', matchId);
      if (roleIn(m, user) !== 'owner') return { ok: false, errors: { form: 'רק מי שדיווח על האובדן יכול לבקש את החפץ.' } };
      if (m.status !== 'possible') return { ok: false, errors: { form: 'כבר נשלחה בקשה להתאמה הזו.' } };
      var text = String(details || '').trim();
      if (text.length < 3) return { ok: false, errors: { details: 'כתבו לפחות פרט מזהה אחד שלא מופיע בדיווח.' } };
      var claims = all('claims');
      claims.push({ id: randomId('c'), matchId: matchId, claimantId: user.id, details: text, status: 'pending', createdAt: nowIso() });
      save('claims', claims);
      update('matches', matchId, { status: 'claimed' });
      refreshStatus(m.lostId); refreshStatus(m.foundId);
      notify(find('reports', m.foundId).ownerId, 'claim', matchId, TEXT.claim);
      return { ok: true, match: getMatch(matchId) };
    }

    function reviewClaim(matchId, approve) {
      var user = me(), m = find('matches', matchId);
      if (roleIn(m, user) !== 'finder') return { ok: false, errors: { form: 'רק מי שמצא את החפץ בודק את הפרטים.' } };
      if (m.status !== 'claimed') return { ok: false, errors: { form: 'אין בקשה שממתינה לבדיקה.' } };
      var claim = all('claims').filter(function (c) { return c.matchId === matchId && c.status === 'pending'; })[0];
      update('claims', claim.id, { status: approve ? 'approved' : 'rejected', reviewedAt: nowIso() });
      update('matches', matchId, { status: approve ? 'approved' : 'rejected' });
      refreshStatus(m.lostId); refreshStatus(m.foundId);
      notify(claim.claimantId, approve ? 'claim_approved' : 'claim_rejected', matchId, approve ? TEXT.approved : TEXT.rejected);
      return { ok: true, match: getMatch(matchId) };
    }

    function markReturned(matchId) {
      var user = me(), m = find('matches', matchId), role = roleIn(m, user);
      if (!role) return { ok: false, errors: { form: 'אין גישה להתאמה הזו.' } };
      if (m.status !== 'approved') return { ok: false, errors: { form: 'אפשר לסמן החזרה רק אחרי שהמוצא אישר את הפרטים.' } };
      var t = nowIso();
      update('matches', matchId, { status: 'returned' });
      [m.lostId, m.foundId].forEach(function (id) { update('reports', id, { status: 'returned', returnedAt: t, updatedAt: t }); });
      /* the item is back: any other open match on either report is closed */
      all('matches').forEach(function (o) {
        if (o.id !== matchId && ACTIVE_MATCH.indexOf(o.status) >= 0 &&
            (o.lostId === m.lostId || o.foundId === m.foundId || o.lostId === m.foundId || o.foundId === m.lostId)) {
          update('matches', o.id, { status: 'closed' });
          refreshStatus(o.lostId); refreshStatus(o.foundId);
        }
      });
      var other = role === 'owner' ? find('reports', m.foundId).ownerId : find('reports', m.lostId).ownerId;
      notify(other, 'returned', matchId, TEXT.returned);
      return { ok: true, match: getMatch(matchId) };
    }

    /* ---------- notifications ---------- */
    function myNotifications() {
      var user = me();
      if (!user) return [];
      return all('notifications').filter(function (n) { return n.userId === user.id; }).sort(newestFirst);
    }
    function unreadCount() { return myNotifications().filter(function (n) { return !n.readAt; }).length; }
    function markRead(id) {
      var user = me();
      save('notifications', all('notifications').map(function (n) {
        return (id == null || n.id === id) && user && n.userId === user.id && !n.readAt ? Object.assign({}, n, { readAt: nowIso() }) : n;
      }));
    }

    return {
      init: init,
      resetDemo: resetDemo,
      auth: { register: register, login: login, logout: logout, currentUser: me,
        listDemoUsers: listDemoUsers, switchDemoUser: switchDemoUser, updateProfile: updateProfile },
      reports: { listPublic: listPublic, listMine: listMine, get: getReport, getMySecret: getMySecret,
        create: createReport, close: closeReport },
      matches: { listMine: listMyMatches, get: getMatch, forReport: matchesForReport,
        claim: submitClaim, review: reviewClaim, markReturned: markReturned },
      notifications: { listMine: myNotifications, unreadCount: unreadCount, markRead: markRead }
    };
  }

  /* Browser: one shared store instance, seeded on first run. */
  if (typeof window !== 'undefined' && root.FindIt && root.FindIt.adapters && root.FindIt.seed) {
    var picked = root.FindIt.adapters.local.browserStorage();
    root.FindIt.storagePersistent = picked.persistent;
    root.FindIt.store = createStore({ adapter: root.FindIt.adapters.local.create(picked.storage),
      seed: root.FindIt.seed, catalog: root.FindIt.catalog, matcher: root.FindIt.match });
    root.FindIt.store.init();
  }

  return { createStore: createStore, SCHEMA_VERSION: SCHEMA_VERSION, DAY: DAY };
});
