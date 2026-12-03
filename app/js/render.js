/* FindIt AI — shared HTML builders for cards, chips and the tab bar.
   Everything user-entered goes through esc(). */
(function (root) {
  var FindIt = root.FindIt = root.FindIt || {};
  var catalog = FindIt.catalog;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var STATUS = {
    lost: { label: 'אבד', cls: 'bg-error-container text-on-error-container', dot: 'bg-error' },
    found: { label: 'נמצא', cls: 'bg-secondary-container text-on-secondary-container', dot: 'bg-secondary' },
    possible_match: { label: 'התאמה אפשרית', cls: 'bg-tertiary-fixed text-on-tertiary-fixed', dot: 'bg-tertiary-container animate-pulse' },
    verifying: { label: 'בתהליך אימות', cls: 'bg-tertiary-fixed text-on-tertiary-fixed', dot: 'bg-tertiary-container animate-pulse' },
    returned: { label: 'הוחזר לבעליו', cls: 'bg-emerald-100 text-emerald-700', icon: 'check_circle' },
    suspended: { label: 'מושהה', cls: 'bg-surface-container text-on-surface-variant' },
    closed: { label: 'סגור', cls: 'bg-surface-container text-on-surface-variant' }
  };
  var MATCH_STATUS = {
    possible: STATUS.possible_match,
    claimed: { label: 'ממתין לבדיקת המוצא', cls: STATUS.verifying.cls, dot: STATUS.verifying.dot },
    more_info: { label: 'נדרשים פרטים נוספים', cls: STATUS.verifying.cls, dot: STATUS.verifying.dot },
    suspended: { label: 'מושהה, בטיפול המוקד', cls: STATUS.suspended.cls },
    approved: { label: 'אושר, ממתין להחזרה', cls: STATUS.verifying.cls, dot: STATUS.verifying.dot },
    rejected: { label: 'הפרטים לא תאמו', cls: STATUS.closed.cls },
    returned: STATUS.returned,
    closed: STATUS.closed
  };

  function chip(def) {
    if (!def) return '';
    var mark = def.icon ? '<span aria-hidden="true" class="material-symbols-outlined text-[14px]">' + def.icon + '</span>'
      : def.dot ? '<span aria-hidden="true" class="w-2 h-2 rounded-full ' + def.dot + '"></span>' : '';
    return '<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label-md text-label-md font-semibold shrink-0 ' + def.cls + '">'
      + mark + '<span>' + esc(def.label) + '</span></span>';
  }
  function statusChip(status) { return chip(STATUS[status]); }
  function matchChip(status) { return chip(MATCH_STATUS[status]); }

  function relTime(iso) {
    var diff = (Date.now() - Date.parse(iso)) / 60000;
    if (diff < 1) return 'עכשיו';
    if (diff < 60) return 'לפני ' + Math.round(diff) + ' דקות';
    if (diff < 24 * 60) { var h = Math.round(diff / 60); return h === 1 ? 'לפני שעה' : 'לפני ' + h + ' שעות'; }
    var d = Math.round(diff / (24 * 60));
    return d === 1 ? 'אתמול' : 'לפני ' + d + ' ימים';
  }
  function formatDate(day) {
    if (!day) return '';
    var p = day.split('-');
    return p[2] + '.' + p[1] + '.' + p[0];
  }
  function place(r) {
    var b = catalog.building(r.buildingId);
    return (b ? b.label : '') + (r.locationDetail ? ', ' + r.locationDetail : '');
  }
  function colorLabel(id) { var c = catalog.color(id); return c ? c.label : ''; }
  function categoryLabel(id) { var c = catalog.category(id); return c ? c.label : ''; }

  function thumb(r, size) {
    var cat = catalog.category(r.category);
    if (r.photo) return '<img alt="' + esc(r.title) + '" class="' + size + ' rounded object-cover shrink-0 bg-surface-container" src="' + esc(r.photo) + '"/>';
    return '<span aria-hidden="true" class="' + size + ' rounded shrink-0 bg-primary-fixed text-primary flex items-center justify-center">'
      + '<span class="material-symbols-outlined text-[32px]">' + (cat ? cat.icon : 'category') + '</span></span>';
  }

  /* opts.actions: HTML for the card footer */
  function reportCard(r, opts) {
    opts = opts || {};
    var typeTag = r.type === 'lost' ? 'דיווח אובדן' : 'דיווח מציאה';
    var color = catalog.color(r.color);
    var swatch = color && color.swatch ? '<span aria-hidden="true" class="w-3 h-3 rounded-full border border-outline-variant inline-block" style="background:' + color.swatch + '"></span>' : '';
    return '<article class="bg-surface-container-lowest border border-hairline rounded-md p-space-md shadow-sm flex flex-col gap-space-sm">'
      + '<div class="flex flex-wrap items-center justify-between gap-space-xs">'
      + '<div class="flex flex-wrap items-center gap-space-xs">' + statusChip(r.status)
      + '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container text-on-surface-variant font-label-sm text-label-sm">' + typeTag + '</span>'
      + (r.isMine ? '<span class="inline-flex items-center px-2 py-0.5 rounded-full bg-primary-fixed text-on-primary-fixed font-label-sm text-label-sm">שלי</span>' : '')
      + '</div><span class="font-label-sm text-label-sm text-on-surface-variant">' + relTime(r.createdAt) + '</span></div>'
      + '<div class="flex gap-space-md">' + thumb(r, 'w-[72px] h-[72px]')
      + '<div class="flex flex-col min-w-0 gap-0.5">'
      + '<h3 class="font-headline-sm text-headline-sm text-on-surface truncate">' + esc(r.title) + '</h3>'
      + '<p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1">' + swatch + '<span>' + esc(categoryLabel(r.category)) + ' · ' + esc(colorLabel(r.color)) + (r.brand ? ' · ' + esc(r.brand) : '') + '</span></p>'
      + '<p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1"><span aria-hidden="true" class="material-symbols-outlined text-[16px] text-primary">location_on</span><span class="truncate">' + esc(place(r)) + '</span></p>'
      + '<p class="font-body-sm text-body-sm text-on-surface-variant flex items-center gap-1"><span aria-hidden="true" class="material-symbols-outlined text-[16px] text-primary">calendar_today</span><span>' + (r.type === 'lost' ? 'אבד ב-' : 'נמצא ב-') + formatDate(r.date) + '</span></p>'
      + '</div></div>'
      + (r.description ? '<p class="font-body-sm text-body-sm text-on-surface line-clamp-2">' + esc(r.description) + '</p>' : '')
      + (opts.actions ? '<div class="flex flex-wrap items-center gap-space-xs pt-space-xs">' + opts.actions + '</div>' : '')
      + '</article>';
  }

  function emptyState(icon, title, text, actionHtml) {
    return '<div class="rounded-md border border-dashed border-outline-variant p-space-lg text-center flex flex-col items-center gap-space-xs">'
      + '<span aria-hidden="true" class="material-symbols-outlined text-[32px] text-on-surface-variant">' + icon + '</span>'
      + '<p class="font-label-lg text-label-lg text-on-surface">' + esc(title) + '</p>'
      + (text ? '<p class="font-body-sm text-body-sm text-on-surface-variant">' + esc(text) + '</p>' : '')
      + (actionHtml || '') + '</div>';
  }

  var BTN = {
    primary: 'inline-flex items-center justify-center gap-1 min-h-[44px] px-space-md rounded bg-primary text-on-primary font-label-lg text-label-lg shadow-sm hover:bg-primary-container',
    secondary: 'inline-flex items-center justify-center gap-1 min-h-[44px] px-space-md rounded disabled:opacity-100 disabled:bg-surface-container-high disabled:text-on-surface-variant disabled:cursor-not-allowed bg-secondary text-on-secondary font-label-lg text-label-lg shadow-sm hover:opacity-95',
    quiet: 'inline-flex items-center justify-center gap-1 min-h-[44px] px-space-md rounded bg-surface-container text-on-surface font-label-lg text-label-lg hover:bg-surface-container-high',
    danger: 'inline-flex items-center justify-center gap-1 min-h-[44px] px-space-md rounded bg-surface-container text-error font-label-lg text-label-lg hover:bg-error-container'
  };

  /* Bottom tab bar (right -> left): home, search, (+) new report, matches, my reports */
  var TABS = [
    ['home-feed', 'home', 'בית'], ['search-browse', 'search', 'חיפוש ומאגר'], ['report-item', 'add', 'דיווח חדש'],
    ['matches-notifications', 'auto_awesome', 'התאמות'], ['my-reports', 'folder_open', 'הדיווחים שלי']
  ];
  function tabbar(active) {
    return '<div class="flex items-center justify-around h-16 px-space-xs max-w-md mx-auto">' + TABS.map(function (t) {
      var on = t[0] === active;
      if (t[0] === 'report-item') {
        return '<a aria-label="' + t[2] + '" class="relative -top-3 flex items-center justify-center w-14 h-14 rounded-full bg-primary-container text-on-primary shadow-[0_8px_16px_rgba(30,64,175,0.3)] active:scale-95" data-path="report-item" href="#"><span aria-hidden="true" class="material-symbols-outlined text-[28px]">add</span></a>';
      }
      return '<a ' + (on ? 'aria-current="page" ' : '') + 'class="relative flex flex-col items-center justify-center min-w-[56px] h-14 rounded transition-colors '
        + (on ? 'text-primary font-semibold' : 'text-on-surface-variant hover:text-primary') + '" data-path="' + t[0] + '" href="#">'
        + '<span aria-hidden="true" class="material-symbols-outlined text-[22px]">' + t[1] + '</span><span class="font-label-sm text-label-sm mt-0.5">' + t[2] + '</span>'
        + (t[0] === 'matches-notifications' ? '<span aria-hidden="true" data-unread-dot class="absolute top-2 left-3 w-2 h-2 rounded-full bg-error hidden"></span>' : '')
        + '</a>';
    }).join('') + '</div>';
  }

  /* Footer for a report in public lists: open the opposite report form, prefilled.
     Matching then links the two reports, and ownership is checked in the secure flow. */
  function publicActions(r) {
    if (r.isMine) return '<a class="' + BTN.quiet + '" href="my-reports.html">לדיווחים שלי</a>';
    var q = 'category=' + encodeURIComponent(r.category) + '&color=' + encodeURIComponent(r.color) + '&building=' + encodeURIComponent(r.buildingId);
    /* another owner may still come forward on a found item; the secure flow handles the dispute */
    if (r.type === 'lost' && (r.status === 'verifying' || r.status === 'suspended')) return '<span class="font-body-sm text-body-sm text-on-surface-variant">בתהליך אימות בעלות</span>';
    return r.type === 'found'
      ? '<a class="' + BTN.primary + '" href="report-item.html?mode=lost&' + q + '">זה שלי? דווחו שאיבדתם</a>'
      : '<a class="' + BTN.secondary + '" href="report-item.html?mode=found&' + q + '">מצאתי את זה</a>';
  }

  FindIt.render = { esc: esc, publicActions: publicActions, statusChip: statusChip, matchChip: matchChip, relTime: relTime, formatDate: formatDate,
    place: place, colorLabel: colorLabel, categoryLabel: categoryLabel, thumb: thumb, reportCard: reportCard,
    emptyState: emptyState, BTN: BTN, tabbar: tabbar, STATUS: STATUS };
})(window);
