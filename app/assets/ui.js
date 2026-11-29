/* FindIt AI — shared UI: auth guard, navigation, current user, unread badges, toast.
   Load after js/store.js. Pages that don't need sign-in declare
   <meta name="findit-public" content="true"> before this script. */
(function (root) {
  var FindIt = root.FindIt = root.FindIt || {};
  var store = FindIt.store;

  /* data-path -> file. null = screen not built yet (stage noted for the toast). */
  var ROUTES = {
    'home-feed': 'home-feed.html',
    'my-reports': 'my-reports.html',
    'report-item': 'report-item.html',
    'report-lost': 'report-item.html?mode=lost',
    'report-found': 'report-item.html?mode=found',
    'match-comparison': 'match-comparison.html',
    'profile-settings': 'profile-settings.html',
    'login': 'login.html',
    'search-browse': null,
    'matches-notifications': null
  };
  var COMING = { 'search-browse': 'חיפוש ומאגר ייבנה בשלב 3.', 'matches-notifications': 'מסך ההתאמות וההתראות ייבנה בשלב 4.' };

  function currentPage() {
    var file = location.pathname.split('/').pop() || 'home-feed.html';
    return file + location.search;
  }

  /* ---------- auth guard: runs immediately, before the page paints ---------- */
  var isPublic = !!document.querySelector('meta[name="findit-public"][content="true"]');
  if (!isPublic && store && !store.auth.currentUser()) {
    location.replace('login.html?next=' + encodeURIComponent(currentPage()));
  }

  FindIt.routes = ROUTES;
  FindIt.go = function (path) {
    var target = ROUTES[path] || path;
    location.href = target;
  };
  /* Back that also works when the page was opened directly (no history). */
  FindIt.back = function () {
    if (history.length > 1 && document.referrer) history.back();
    else location.href = ROUTES['home-feed'];
  };
  FindIt.param = function (name) { return new URLSearchParams(location.search).get(name); };

  FindIt.toast = function (message) {
    var el = document.getElementById('app-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'app-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.className = 'fixed bottom-24 inset-x-4 z-[60] mx-auto max-w-md rounded-md bg-inverse-surface text-inverse-on-surface font-body-md text-body-md px-space-md py-3 shadow-overlay text-center hidden';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.remove('hidden');
    clearTimeout(el._timer);
    el._timer = setTimeout(function () { el.classList.add('hidden'); }, 4000);
  };

  function initials(name) {
    var clean = String(name || '').replace(/^דמו:\s*/, '').trim();
    var parts = clean.split(/\s+/).filter(Boolean);
    return parts.length ? parts.slice(0, 2).map(function (p) { return p.charAt(0); }).join('') : '?';
  }
  FindIt.initials = initials;

  /* ---------- wiring after the DOM is ready ---------- */
  function wireNav() {
    document.querySelectorAll('[data-path]').forEach(function (el) {
      var path = el.getAttribute('data-path');
      if (!(path in ROUTES)) return;
      if (ROUTES[path]) {
        if (el.tagName === 'A') el.setAttribute('href', ROUTES[path]);
        else el.addEventListener('click', function () { FindIt.go(path); });
      } else {
        el.addEventListener('click', function (e) { e.preventDefault(); FindIt.toast(COMING[path]); });
      }
    });
  }

  function renderUser() {
    var me = store && store.auth.currentUser();
    if (!me) return;
    document.querySelectorAll('[data-avatar]').forEach(function (el) { el.textContent = initials(me.displayName); });
    document.querySelectorAll('[data-user-name]').forEach(function (el) { el.textContent = me.displayName; });
    document.querySelectorAll('[data-user-email]').forEach(function (el) { el.textContent = me.email; });
  }

  function renderBadges() {
    if (!store || !store.auth.currentUser()) return;
    var n = store.notifications.unreadCount();
    document.querySelectorAll('[data-unread-count]').forEach(function (el) {
      el.textContent = n > 9 ? '9+' : String(n);
      el.classList.toggle('hidden', n === 0);
    });
    document.querySelectorAll('[data-unread-dot]').forEach(function (el) { el.classList.toggle('hidden', n === 0); });
    document.querySelectorAll('[data-unread-label]').forEach(function (el) {
      el.setAttribute('aria-label', n ? 'התראות, ' + n + ' שלא נקראו' : 'התראות');
    });
  }
  FindIt.refreshBadges = renderBadges;

  function storageNotice() {
    if (FindIt.storagePersistent === false) {
      FindIt.toast('הדפדפן חוסם שמירת נתונים, לכן מה שתזינו יימחק כשתסגרו את הדף.');
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    wireNav();
    renderUser();
    renderBadges();
    storageNotice();
  });
})(window);
