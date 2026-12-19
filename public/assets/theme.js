/* Worlex theme: dark / light. Loaded early in <head> to avoid a flash. */
(function () {
  var KEY = 'wx-theme', root = document.documentElement;
  if (window.matchMedia && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('fx-wait');
    setTimeout(function () { root.classList.remove('fx-wait'); }, 1500);
  }
  // Page to page: slide forward on a new page, backward on the browser's back (CSS in style.css).
  window.addEventListener('pagereveal', function (e) {
    if (!e.viewTransition) return;
    var a = window.navigation && navigation.activation;
    var back = a && a.navigationType === 'traverse' && a.from && a.entry && a.entry.index < a.from.index;
    try { e.viewTransition.types.add(back ? 'back' : 'fwd'); } catch (x) {}
    var no = function () {}; e.viewTransition.ready.catch(no); e.viewTransition.finished.catch(no);
  });
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { var s = saved(); return s === 'light' || s === 'dark' ? s : (mq && mq.matches ? 'light' : 'dark'); }
  function apply(t) {
    root.dataset.theme = t;
    var bg = t === 'light' ? '#f5f5f3' : '#0a0a0a';
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.setAttribute('content', bg); });
    document.querySelectorAll('.theme-toggle').forEach(paint);
    try { window.dispatchEvent(new CustomEvent('wx-theme', { detail: t })); } catch (e) {}
  }
  var SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function paint(b) {
    var light = root.dataset.theme === 'light';
    b.innerHTML = light ? MOON : SUN;
    var label = light ? 'เปลี่ยนเป็นโหมดมืด' : 'เปลี่ยนเป็นโหมดสว่าง';
    b.setAttribute('aria-label', label); b.title = label;
  }
  function set(t) {
    root.classList.add('theme-anim');
    try { localStorage.setItem(KEY, t); } catch (e) {}
    apply(t);
    clearTimeout(set._t); set._t = setTimeout(function () { root.classList.remove('theme-anim'); }, 350);
  }
  function toggle() { set(root.dataset.theme === 'light' ? 'dark' : 'light'); }
  function button() {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'theme-toggle';
    b.addEventListener('click', toggle); paint(b); return b;
  }
  function mount() {
    var spots = [['.nav-links', 'prepend'], ['.ws-top-r', 'prepend'], ['.header-right', 'prepend'], ['.auth-form', 'append'], ['[data-theme-slot]', 'append']];
    spots.forEach(function (s) {
      document.querySelectorAll(s[0]).forEach(function (el) {
        if (el.querySelector(':scope > .theme-toggle')) return;
        var b = button();
        if (s[0] === '.auth-form') b.classList.add('theme-float');
        el[s[1]](b);
      });
    });
  }
  apply(current());
  if (mq) {
    var onChange = function () { if (!saved()) apply(current()); };
    mq.addEventListener ? mq.addEventListener('change', onChange) : mq.addListener(onChange);
  }
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(current()); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.WXTheme = { get: function () { return root.dataset.theme; }, set: set, toggle: toggle, mount: mount };
})();
