/* Worlex theme: dark / light. Loaded early in <head> to avoid a flash. */
(function () {
  var KEY = 'wx-theme', root = document.documentElement;
  // Sign-in pages go to Discord and Google, which refuse to load inside the music's frame: leave it.
  try { if (window !== window.top && window.top.WXMusic && /^\/login(\/|$)/.test(location.pathname)) { window.top.location.replace(location.href); return; } } catch (e) {}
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
  // The pixel light-wave background and the dithered theme wipe.
  if (!document.querySelector('script[src^="/assets/dither.js"]')) {
    var dj = document.createElement('script'); dj.src = '/assets/dither.js'; dj.defer = true; document.head.appendChild(dj);
  }
  // Background music (off unless turned on in Settings).
  if (!document.querySelector('script[src^="/assets/music.js"]')) {
    var mj = document.createElement('script'); mj.src = '/assets/music.js'; mj.defer = true; document.head.appendChild(mj);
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
  // From the switch: the new colours wash out from the switch itself in a dither wave.
  function toggle(e) {
    var t = root.dataset.theme === 'light' ? 'dark' : 'light';
    var el = e && e.currentTarget && e.currentTarget.getBoundingClientRect ? e.currentTarget : null;
    if (!window.WXDither) return set(t);
    var r = el ? el.getBoundingClientRect() : { left: innerWidth - 40, top: 30, width: 0, height: 0 };
    WXDither.wipe(t, r.left + r.width / 2, r.top + r.height / 2, function () { set(t); });
  }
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
