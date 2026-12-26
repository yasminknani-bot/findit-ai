/* FindIt AI — the data layer. Every screen reads and writes through FindIt.store only.
   Privacy rules:
   - Public reads return a projection with no ownerId and no secret identifiers.
   - A match is visible only to its two participants (lost owner, finder).
   - Ownership details in a claim are visible only to the claimant and the finder, and to the
     campus office only after the finder passes a dispute to it (no names, emails or owner ids).
   In the localStorage MVP this is a convention, not real enforcement (all data is in the
   browser). Real enforcement arrives with a server adapter (docs/mvp-plan.md). */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FindIt = root.FindIt || {};
  root.FindIt.createStore = api.createStore;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  var SCHEMA_VERSION = 3;
  var DAY = 24 * 60 * 60 * 1000;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var COLLECTIONS = ['users', 'reports', 'secrets', 'matches', 'claims', 'notifications'];
  /* a match with a claim on it; more than one claimant on the same found item is a dispute */
  var LIVE_CLAIM = ['claimed', 'more_info', 'approved', 'suspended'];
  var ACTIVE_MATCH = ['possible'].concat(LIVE_CLAIM);
  var MAX_REJECTIONS = 3; /* limits guessing of identifying details */
  var DONE_REPORT = ['returned', 'closed'];

  var TEXT = {
    matchLost: 'נמצא פריט שעשוי להתאים לחפץ שאיבדתם. היכנסו לאפליקציה לצפייה בפרטים ולהמשך תהליך האימות.',
    matchFound: 'דיווח "אבד" עשוי להתאים לחפץ שמצאתם. אם מי שאיבד ימסור פרטים מזהים, תתבקשו לבדוק אותם.',
    claim: 'מי שאיבד מסר פרטים מזהים עבור חפץ שמצאתם. בדקו אם הם תואמים.',
    approved: 'המוצא אישר שהפרטים המזהים תואמים. תאמו את ההחזרה באחת מנקודות ההחזרה הבטוחות בקמפוס.',
    rejected: 'המוצא סימן שהפרטים המזהים לא תואמים לחפץ הזה. אם נשארו ניסיונות, אפשר למסור פרטים אחרים.',
    moreInfo: 'יותר מאדם אחד ביקש את החפץ. כדי להמשיך, מסרו פרטים מזהים נוספים.',
    disputeFinder: 'כמה אנשים טוענים לבעלות על חפץ שמצאתם. ביקשנו מהם פרטים נוספים. אל תמסרו את החפץ עד סיום הבדיקה.',
    suspended: 'תהליך ההחזרה הושהה, והטיפול עבר למוקד האבידות והמציאות בקמפוס.',
    dispute: 'מקרה חדש: כמה אנשים טוענים לבעלות על אותו חפץ, והמוצא לא הצליח להכריע.',
    officeApproved: 'מוקד האבידות בדק את הפרטים ואישר את הבקשה. אפשר לתאם החזרה.',
    officeRejected: 'מוקד האבידות בדק את הפרטים ולא אישר את הבקשה. לבירור אפשר לפנות למוקד.',
    otherApproved: 'אחרי בדיקת הפרטים אושרה בקשה אחרת לחפץ הזה. לבירור אפשר לפנות למוקד האבידות בקמפוס.',
    handoffProposed: 'הצד השני הציע מקום ומועד להחזרת החפץ. אשרו או הציעו מועד אחר.',
    handoffAgreed: 'מקום ומועד ההחזרה אושרו.',
    confirmReturn: 'הצד השני סימן שהחפץ הוחזר. אשרו גם אתם כדי לסיים את התהליך.',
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
      if (!user || !r || r.ownerId !== user.id || r.status === 'suspended') return { ok: false };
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
      var status = active.some(function (m) { return m.status === 'suspended'; }) ? 'suspended'
        : active.some(function (m) { return m.status !== 'possible'; }) ? 'verifying'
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
      var claims = claimsOf(m.id), claim = claims[claims.length - 1];
      return {
        id: m.id, score: m.score, breakdown: m.breakdown, status: m.status, createdAt: m.createdAt, role: role,
        lost: project(find('reports', m.lostId), user), found: project(find('reports', m.foundId), user),
        /* only the two participants reach this point, so the claim details stay between them */
        claim: claim ? { status: claim.status, details: claim.details, createdAt: claim.createdAt, reviewedAt: claim.reviewedAt || null } : null,
        handoff: m.handoff || null, confirmed: Object.keys(m.confirmed || {}),
        canRetry: canRetry(m), attemptsLeft: attemptsLeft(m),
        claimDetails: claims.map(function (c) { return c.details; }),
        contested: LIVE_CLAIM.indexOf(m.status) >= 0 && isContested(m.foundId),
        /* for the finder: every claimant answered, so the claims can be compared */
        canApprove: m.status === 'claimed' && !waitingFor(m).length,
        rivalIds: role === 'finder' ? rivals(m).map(function (o) { return o.id; }) : []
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
    function claimsOf(matchId) { return all('claims').filter(function (c) { return c.matchId === matchId; }); }
    function lostOwner(m) { return find('reports', m.lostId).ownerId; }
    function finderOf(m) { return find('reports', m.foundId).ownerId; }
    function liveOn(foundId) {
      return all('matches').filter(function (m) { return m.foundId === foundId && LIVE_CLAIM.indexOf(m.status) >= 0; });
    }
    /* live claims on the same found item by someone else */
    function rivals(m) {
      return liveOn(m.foundId).filter(function (o) { return lostOwner(o) !== lostOwner(m); });
    }
    function isContested(foundId) {
      var live = liveOn(foundId);
      return live.some(function (m) { return lostOwner(m) !== lostOwner(live[0]); });
    }
    function attemptsLeft(m) {
      return m.final ? 0 : Math.max(0, MAX_REJECTIONS - (m.rejections || (m.status === 'rejected' ? 1 : 0)));
    }
    /* after a rejection: more details are welcome while attempts remain, the reports are open
       and nobody else was approved for the item */
    function canRetry(m) {
      return m.status === 'rejected' && attemptsLeft(m) > 0
        && DONE_REPORT.indexOf(find('reports', m.lostId).status) < 0
        && DONE_REPORT.indexOf(find('reports', m.foundId).status) < 0
        && !rivals(m).some(function (o) { return o.status === 'approved'; });
    }
    function waitingFor(m) { return rivals(m).filter(function (o) { return o.status !== 'claimed'; }); }
    function hasExtra(m) { return claimsOf(m.id).some(function (c) { return c.extra; }); }
    function setMatch(m, changes) {
      update('matches', m.id, changes);
      refreshStatus(m.lostId); refreshStatus(m.foundId);
    }
    function settleClaims(matchId, status) {
      claimsOf(matchId).forEach(function (c) {
        if (c.status === 'pending') update('claims', c.id, { status: status, reviewedAt: nowIso() });
      });
    }
    function rejectFinal(m, text) {
      settleClaims(m.id, 'rejected');
      setMatch(m, { status: 'rejected', final: true });
      notify(lostOwner(m), 'claim_rejected', m.id, text);
    }
    function notifyOffice(foundId) {
      all('users').filter(function (u) { return u.role === 'campus_office'; })
        .forEach(function (u) { notify(u.id, 'dispute', foundId, TEXT.dispute); });
    }
    /* Several claimants: nobody is approved until each one gave additional details.
       An approval that was already given is taken back. */
    function openDispute(foundId) {
      var changed = false;
      liveOn(foundId).forEach(function (m) {
        var next = hasExtra(m) ? 'claimed' : 'more_info';
        if (m.status === next) return;
        changed = true;
        setMatch(m, { status: next, handoff: null, confirmed: null });
        if (next === 'more_info') notify(lostOwner(m), 'more_info', m.id, TEXT.moreInfo);
      });
      return changed;
    }

    function submitClaim(matchId, details) {
      var user = me(), m = find('matches', matchId);
      if (roleIn(m, user) !== 'owner') return { ok: false, errors: { form: 'רק מי שדיווח על האובדן יכול לבקש את החפץ.' } };
      if (m.status === 'rejected' && !canRetry(m)) return { ok: false, errors: { form: 'אי אפשר למסור פרטים נוספים להתאמה הזו. לבירור אפשר לפנות למוקד האבידות בקמפוס.' } };
      if (['possible', 'more_info', 'rejected'].indexOf(m.status) < 0) return { ok: false, errors: { form: 'כבר נשלחה בקשה להתאמה הזו.' } };
      if (rivals(m).some(function (o) { return o.confirmed; })) {
        return { ok: false, errors: { form: 'החזרת החפץ כבר בשלב האישור הסופי. לבירור אפשר לפנות למוקד האבידות בקמפוס.' } };
      }
      var text = String(details || '').trim();
      if (text.length < 3) return { ok: false, errors: { details: 'כתבו לפחות פרט מזהה אחד שלא מופיע בדיווח.' } };
      var claims = all('claims');
      claims.push({ id: randomId('c'), matchId: matchId, claimantId: user.id, details: text, status: 'pending',
        extra: m.status === 'more_info', createdAt: nowIso() });
      save('claims', claims);
      if (liveOn(m.foundId).some(function (o) { return o.status === 'suspended'; })) {
        /* the campus office already handles this item: the new claim joins its case */
        setMatch(m, { status: 'suspended' });
        notifyOffice(m.foundId);
        notify(user.id, 'suspended', matchId, TEXT.suspended);
        return { ok: true, match: getMatch(matchId) };
      }
      setMatch(m, { status: 'claimed' });
      var disputed = isContested(m.foundId) && openDispute(m.foundId);
      notify(finderOf(m), 'claim', matchId, disputed ? TEXT.disputeFinder : TEXT.claim);
      return { ok: true, match: getMatch(matchId) };
    }

    function reviewClaim(matchId, approve) {
      var user = me(), m = find('matches', matchId);
      if (roleIn(m, user) !== 'finder') return { ok: false, errors: { form: 'רק מי שמצא את החפץ בודק את הפרטים.' } };
      /* a claimant who never answers the request for more details can still be turned down */
      if (m.status !== 'claimed' && (approve || m.status !== 'more_info')) return { ok: false, errors: { form: 'אין בקשה שממתינה לבדיקה.' } };
      if (approve && waitingFor(m).length) {
        return { ok: false, errors: { form: 'כמה אנשים טוענים לבעלות. אפשר לאשר רק אחרי שכולם מסרו פרטים נוספים.' } };
      }
      var others = approve ? rivals(m) : [];
      settleClaims(matchId, approve ? 'approved' : 'rejected');
      setMatch(m, approve ? { status: 'approved' } : { status: 'rejected', rejections: (m.rejections || 0) + 1 });
      others.forEach(function (o) { rejectFinal(o, TEXT.otherApproved); });
      notify(lostOwner(m), approve ? 'claim_approved' : 'claim_rejected', matchId, approve ? TEXT.approved : TEXT.rejected);
      return { ok: true, match: getMatch(matchId) };
    }

    /* The finder can't decide between claimants: pause everything and pass it to the campus office. */
    function suspendDispute(matchId) {
      var user = me(), m = find('matches', matchId);
      if (roleIn(m, user) !== 'finder') return { ok: false, errors: { form: 'רק מי שמצא את החפץ יכול להעביר את הטיפול למוקד.' } };
      if (m.status === 'suspended' || LIVE_CLAIM.indexOf(m.status) < 0 || !isContested(m.foundId)) {
        return { ok: false, errors: { form: 'אפשר להעביר למוקד רק כשכמה אנשים טוענים לבעלות.' } };
      }
      liveOn(m.foundId).forEach(function (o) {
        setMatch(o, { status: 'suspended' });
        notify(lostOwner(o), 'suspended', o.id, TEXT.suspended);
      });
      notifyOffice(m.foundId);
      return { ok: true, match: getMatch(matchId) };
    }

    /* ---------- campus office: suspended cases only, without names or owner ids ---------- */
    function isOffice(user) { return !!user && user.role === 'campus_office'; }
    function suspendedOn(foundId) {
      return liveOn(foundId).filter(function (m) { return m.status === 'suspended'; });
    }
    /* office staff don't decide a case they are a side of */
    function inCase(user, list) { return list.some(function (m) { return roleIn(m, user); }); }
    function listDisputes() {
      var user = me();
      if (!isOffice(user)) return [];
      var ids = [];
      all('matches').forEach(function (m) {
        if (m.status === 'suspended' && ids.indexOf(m.foundId) < 0) ids.push(m.foundId);
      });
      return ids.filter(function (id) { return !inCase(user, suspendedOn(id)); }).map(function (id) {
        return { found: project(find('reports', id), user), claimants: suspendedOn(id).map(function (m) {
          return { matchId: m.id, score: m.score, lost: project(find('reports', m.lostId), user),
            details: claimsOf(m.id).map(function (c) { return c.details; }) };
        }) };
      });
    }
    /* matchId = the claim the office accepts, or null when none could be verified */
    function resolveDispute(foundId, matchId) {
      var user = me(), list = suspendedOn(foundId);
      if (!isOffice(user) || !list.length || inCase(user, list)) return { ok: false, errors: { form: 'אין גישה למקרה הזה.' } };
      var chosen = list.filter(function (m) { return m.id === matchId; })[0];
      if (matchId != null && !chosen) return { ok: false, errors: { form: 'הבקשה לא נמצאה.' } };
      list.forEach(function (m) { if (m !== chosen) rejectFinal(m, TEXT.officeRejected); });
      if (chosen) {
        settleClaims(chosen.id, 'approved');
        setMatch(chosen, { status: 'approved' });
        notify(lostOwner(chosen), 'claim_approved', chosen.id, TEXT.officeApproved);
      }
      var any = chosen || list[0];
      notify(finderOf(any), chosen ? 'claim_approved' : 'claim_rejected', any.id, chosen ? TEXT.officeApproved : TEXT.officeRejected);
      return { ok: true };
    }

    /* ---------- return: agree on a safe spot and time, then both sides confirm ---------- */
    function otherSide(m, role) { return role === 'owner' ? finderOf(m) : lostOwner(m); }
    /* input: { spotId, date: YYYY-MM-DD, time: HH:MM }. A new proposal replaces the previous one. */
    function proposeHandoff(matchId, input) {
      var m = find('matches', matchId), role = roleIn(m, me());
      if (!role || m.status !== 'approved') return { ok: false, errors: { form: 'אפשר לתאם החזרה רק אחרי שהפרטים אושרו.' } };
      var e = {};
      var at = /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') && /^\d{2}:\d{2}$/.test(input.time || '')
        ? Date.parse(input.date + 'T' + input.time) : NaN;
      if (!catalog.handoffSpot(input.spotId)) e.spotId = 'בחרו נקודת החזרה.';
      if (isNaN(at)) e.when = 'בחרו תאריך ושעה.';
      else if (at <= now()) e.when = 'בחרו מועד עתידי.';
      if (Object.keys(e).length) return { ok: false, errors: e };
      update('matches', matchId, { confirmed: null,
        handoff: { spotId: input.spotId, date: input.date, time: input.time, by: role, status: 'proposed' } });
      notify(otherSide(m, role), 'handoff', matchId, TEXT.handoffProposed);
      return { ok: true, match: getMatch(matchId) };
    }
    function acceptHandoff(matchId) {
      var m = find('matches', matchId), role = roleIn(m, me());
      if (!role || m.status !== 'approved' || !m.handoff || m.handoff.status !== 'proposed' || m.handoff.by === role) {
        return { ok: false, errors: { form: 'אין הצעה שממתינה לאישור שלכם.' } };
      }
      update('matches', matchId, { handoff: Object.assign({}, m.handoff, { status: 'agreed', agreedAt: nowIso() }) });
      notify(otherSide(m, role), 'handoff', matchId, TEXT.handoffAgreed);
      return { ok: true, match: getMatch(matchId) };
    }

    /* The first confirmation waits for the other side; the second one closes the case. */
    function markReturned(matchId) {
      var user = me(), m = find('matches', matchId), role = roleIn(m, user);
      if (!role) return { ok: false, errors: { form: 'אין גישה להתאמה הזו.' } };
      if (m.status !== 'approved') return { ok: false, errors: { form: 'אפשר לסמן החזרה רק אחרי שהמוצא אישר את הפרטים.' } };
      if (!m.handoff || m.handoff.status !== 'agreed') return { ok: false, errors: { form: 'קודם תאמו מקום ומועד להחזרה.' } };
      var confirmed = Object.assign({}, m.confirmed);
      if (confirmed[role]) return { ok: false, errors: { form: 'כבר אישרתם. ממתינים לאישור הצד השני.' } };
      var t = nowIso();
      confirmed[role] = t;
      if (!confirmed.owner || !confirmed.finder) {
        update('matches', matchId, { confirmed: confirmed });
        notify(otherSide(m, role), 'handoff', matchId, TEXT.confirmReturn);
        return { ok: true, match: getMatch(matchId) };
      }
      update('matches', matchId, { status: 'returned', confirmed: confirmed });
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
        claim: submitClaim, review: reviewClaim, suspend: suspendDispute,
        proposeHandoff: proposeHandoff, acceptHandoff: acceptHandoff, markReturned: markReturned },
      disputes: { list: listDisputes, resolve: resolveDispute },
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
