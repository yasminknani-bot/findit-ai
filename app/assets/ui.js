/* FindIt AI — shared UI helpers (stage 0: accessible toast instead of alert()) */
(function (root) {
  var FindIt = root.FindIt = root.FindIt || {};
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
})(window);
