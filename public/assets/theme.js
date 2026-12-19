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
  // Shared UI styles (the day/night switch, slide to confirm, block loader).
  if (!document.querySelector('link[href^="/assets/ui.css"]')) {
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/assets/ui.css'; document.head.appendChild(css);
  }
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
  // The switch is a strip of sky: the sun sets and the moon rises (styles in ui.css). Built once, so it can animate.
  var SKY = '<span class="tt-sky" aria-hidden="true"><i class="tt-st s1"></i><i class="tt-st s2"></i><i class="tt-st s3"></i><i class="tt-cloud"></i><i class="tt-sun"></i><i class="tt-moon"></i><i class="tt-gr"></i></span>';
  function paint(b) {
    var light = root.dataset.theme === 'light';
    if (!b.querySelector('.tt-sky')) { b.innerHTML = SKY; b.classList.add('tt'); }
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
