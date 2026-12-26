/* FindIt AI — shared UI: auth guard, navigation, current user, unread badges, toast.
   Load after js/api.js. Pages that don't need sign-in declare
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
    'campus-office': 'campus-office.html',
    'login': 'login.html',
    'search-browse': 'search-browse.html',
    'matches-notifications': 'matches-notifications.html',
    'accessibility': 'accessibility.html'
  };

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
  /* Links: real hrefs for anchors, plus one delegated click handler so content
     rendered later (cards, lists) navigates too. */
  function wireNav() {
    document.querySelectorAll('a[data-path]').forEach(function (el) {
      var target = ROUTES[el.getAttribute('data-path')];
      if (target) el.setAttribute('href', target);
    });
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-path]');
    if (!el) return;
    var target = ROUTES[el.getAttribute('data-path')];
    if (!target) return;
    e.preventDefault();
    location.href = target;
  });

  /* <header data-app-header data-title="..." data-back> and <nav data-tabbar="active-path"> */
  function renderChrome() {
    var h = document.querySelector('[data-app-header]');
    if (h) {
      var back = h.hasAttribute('data-back');
      h.className = 'fixed top-0 inset-x-0 z-50 pt-safe bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)]';
      h.innerHTML = '<div class="h-16 px-gutter-mobile max-w-md mx-auto flex items-center justify-between gap-space-sm">'
        + '<div class="flex items-center gap-space-sm min-w-0">'
        + (back
          ? '<button aria-label="חזרה" class="w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container text-on-surface" data-back-btn type="button"><span aria-hidden="true" class="material-symbols-outlined text-[24px]">arrow_forward</span></button>'
          : '<a aria-label="FindIt AI, לדף הבית" class="flex items-center gap-space-xs min-h-[44px]" data-path="home-feed" href="#"><span aria-hidden="true" class="w-8 h-8 rounded-full bg-primary-container text-on-primary flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[20px]">travel_explore</span></span><span class="font-headline-sm text-headline-sm text-primary">FindIt AI</span></a>')
        + (back || h.dataset.title ? '<h1 class="font-headline-sm text-headline-sm text-on-surface truncate' + (back ? '' : ' sr-only') + '"></h1>' : '')
        + '</div><div class="flex items-center gap-space-xs">'
        + '<a aria-label="התראות" data-unread-label class="relative w-11 h-11 flex items-center justify-center rounded-full hover:bg-surface-container text-on-surface-variant" data-path="matches-notifications" href="#"><span aria-hidden="true" class="material-symbols-outlined text-[24px]">notifications</span><span aria-hidden="true" data-unread-count class="hidden absolute top-1.5 left-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center bg-error text-on-error font-label-sm text-label-sm font-bold rounded-full"></span></a>'
        + '<a aria-label="פרופיל והגדרות" class="w-11 h-11 flex items-center justify-center rounded-full hover:opacity-85" data-path="profile-settings" href="#"><span aria-hidden="true" class="w-9 h-9 rounded-full bg-primary-fixed text-on-primary-fixed font-label-lg text-label-lg flex items-center justify-center" data-avatar></span></a>'
        + '</div></div>';
      var title = h.querySelector('h1');
      if (title) title.textContent = h.dataset.title || '';
      var bb = h.querySelector('[data-back-btn]');
      if (bb) bb.addEventListener('click', FindIt.back);
    }
    var nav = document.querySelector('[data-tabbar]');
    if (nav && FindIt.render) {
      nav.setAttribute('aria-label', 'ניווט ראשי');
      nav.className = 'fixed bottom-0 inset-x-0 z-50 pb-safe bg-surface/95 backdrop-blur-xl shadow-[0_-2px_12px_rgba(30,64,175,0.06)]';
      nav.innerHTML = FindIt.render.tabbar(nav.getAttribute('data-tabbar'));
    }
  }

  function renderUser() {
    var me = store && store.auth.currentUser();
    if (!me) return;
    document.querySelectorAll('[data-avatar]').forEach(function (el) { el.textContent = initials(me.displayName); });
    document.querySelectorAll('[data-user-name]').forEach(function (el) { el.textContent = me.displayName; });
    document.querySelectorAll('[data-user-email]').forEach(function (el) { el.textContent = me.email; });
  }

  function renderBadges() {
    if (!store || !store.auth.currentUser()) return Promise.resolve();
    return store.notifications.unreadCount().then(showBadges, function () { /* the page itself reports errors */ });
  }
  function showBadges(n) {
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

  /* Skip link (first focusable element, shown only on keyboard focus) and an
     accessibility-statement footer after <main>. The footer sits outside <main>
     because some screens replace main.innerHTML. */
  function renderA11yLinks() {
    var main = document.querySelector('main');
    if (!main) return;
    if (!main.id) main.id = 'main-content';
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');

    var skip = document.createElement('a');
    skip.className = 'skip-link';
    skip.href = '#' + main.id;
    skip.textContent = 'דלג לתוכן הראשי';
    skip.addEventListener('click', function (e) {
      e.preventDefault();
      main.focus();
      main.scrollIntoView();
    });
    document.body.insertBefore(skip, document.body.firstChild);

    var onStatementPage = /(^|\/)accessibility\.html$/.test(location.pathname);
    var alreadyLinked = main.querySelector('a[data-path="accessibility"]');
    if (onStatementPage || alreadyLinked) return;
    var footer = document.createElement('footer');
    footer.className = 'mx-auto w-full max-w-md px-margin-mobile pb-space-xl flex justify-center';
    /* Pages with a fixed tab bar keep their bottom space on the footer instead of main. */
    if (main.classList.contains('pb-28')) {
      main.classList.remove('pb-28');
      main.classList.add('pb-space-md');
      footer.classList.remove('pb-space-xl');
      footer.classList.add('pb-28');
    }
    footer.innerHTML = '<a class="inline-flex items-center gap-1 min-h-[44px] px-space-sm rounded text-primary font-label-lg text-label-lg underline underline-offset-4" data-path="accessibility" href="accessibility.html"><span aria-hidden="true" class="material-symbols-outlined text-[20px]">accessibility_new</span><span>הצהרת נגישות</span></a>';
    main.parentNode.insertBefore(footer, main.nextSibling);
  }

  document.addEventListener('DOMContentLoaded', function () {
    renderA11yLinks();
    renderChrome();
    wireNav();
    renderUser();
    renderBadges();
    /* Neon Auth rejects pages opened from disk (their origin is "null") */
    if (location.protocol === 'file:') {
      FindIt.toast('האפליקציה צריכה לרוץ מכתובת אינטרנט (או מ-localhost) ולא מקובץ במחשב. ההוראות ב-CLAUDE.md.');
    }
  });
})(window);
