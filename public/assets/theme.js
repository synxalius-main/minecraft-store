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
  // Changing pages never shows a black frame: the page being left keeps a tiny picture of its moving light
  // (dither.js, WXDither.snap), and the next page stands on it from its first frame until its own light is drawn.
  // The old page stays solid underneath while the new one fades in over it, so there is no dark gap between them.
  var gs = document.createElement('style'); gs.id = 'wx-ground';
  gs.textContent = 'html::before{content:"";position:fixed;inset:0;z-index:-2;pointer-events:none;background:var(--wx-ground) 0 0/100% 100% no-repeat,var(--aura-k)}html.has-wxbg body{background:transparent}@media print{html::before{display:none}}' +
    '@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}' +
    '::view-transition-old(root){animation:none;mix-blend-mode:normal}::view-transition-new(root){animation:vtIn .3s cubic-bezier(.2,.7,.2,1) both;mix-blend-mode:normal}' +
    'html:active-view-transition-type(fwd)::view-transition-new(root){animation-name:vtInR}html:active-view-transition-type(back)::view-transition-new(root){animation-name:vtInL}' +
    '@keyframes vtIn{from{opacity:0}}@keyframes vtInR{from{opacity:0;transform:translateX(28px)}}@keyframes vtInL{from{opacity:0;transform:translateX(-28px)}}}';
  document.head.appendChild(gs); root.classList.add('has-wxbg');
  // Shared UI styles (the day/night switch, slide to confirm, block loader).
  if (!document.querySelector('link[href^="/assets/ui.css"]')) {
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = '/assets/ui.css'; document.head.appendChild(css);
  }
  // The pixel light-wave background and the dithered theme wipe.
  if (!document.querySelector('script[src^="/assets/aurora.js"]')) {
    var aj = document.createElement('script'); aj.src = '/assets/aurora.js'; aj.async = false; document.head.appendChild(aj);
  }
  if (!document.querySelector('script[src^="/assets/dither.js"]')) {
    var dj = document.createElement('script'); dj.src = '/assets/dither.js'; dj.async = false; document.head.appendChild(dj);
  }
  // Background music (off unless turned on in Settings).
  if (!document.querySelector('script[src^="/assets/music.js"]')) {
    var mj = document.createElement('script'); mj.src = '/assets/music.js'; mj.defer = true; document.head.appendChild(mj);
  }
  // The music island at the left edge of every page.
  if (!document.querySelector('script[src^="/assets/tracks.js"]')) {
    var tj = document.createElement('script'); tj.src = '/assets/tracks.js'; tj.defer = true; document.head.appendChild(tj);
  }
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function current() { var s = saved(); return s === 'light' || s === 'dark' ? s : (mq && mq.matches ? 'light' : 'dark'); }
  // Each colour family gives the page its light (a, b, the bright h, over the ground k) and its accents,
  // so the background, buttons and bars always share one set of colours. acc/ink: accent and the text on it.
  var AURA = {
    pine: { dark: { k: '#04100e', a: '#12e89a', b: '#12a9cf', h: '#c4ffe6', acc: '#3deba6', acc2: '#4fd0ea' }, light: { k: '#f4f7f6', a: '#58d6a6', b: '#5cbfe0', h: '#e6f0fb', acc: '#0b7550', acc2: '#0a6c84' } },
    matcha: { dark: { k: '#090f05', a: '#8ddb25', b: '#1fc48a', h: '#efffc4', acc: '#a5e34a', acc2: '#54dca8' }, light: { k: '#f6f7f1', a: '#aad85c', b: '#5fcfa3', h: '#f4f3dc', acc: '#47700f', acc2: '#0c7554' } },
    fjord: { dark: { k: '#040a17', a: '#1f9dff', b: '#4153ff', h: '#c5e6ff', acc: '#6cbcff', acc2: '#98a4ff' }, light: { k: '#f4f6fa', a: '#69b5f7', b: '#8a94fb', h: '#eee9fb', acc: '#1b5fba', acc2: '#4d50cc' } },
    iris: { dark: { k: '#0c0616', a: '#9654ff', b: '#ff4fae', h: '#f3dcff', acc: '#c3a0ff', acc2: '#ff93cd' }, light: { k: '#f7f5fa', a: '#b490fa', b: '#fa94c8', h: '#e9e6fd', acc: '#6a3cc6', acc2: '#a92a78' } },
    bordeaux: { dark: { k: '#15050a', a: '#ff3560', b: '#ff7a35', h: '#ffd9d2', acc: '#ff8ba2', acc2: '#ffab78' }, light: { k: '#faf5f5', a: '#f98a9f', b: '#fbb183', h: '#fbe8ee', acc: '#b02448', acc2: '#a04410' } },
    amber: { dark: { k: '#140a02', a: '#ffa01f', b: '#ff5320', h: '#fff0bd', acc: '#ffbe55', acc2: '#ff9468' }, light: { k: '#faf7f2', a: '#fbc067', b: '#fa9a76', h: '#fdf0d8', acc: '#8a4f00', acc2: '#a93a12' } },
    sand: { dark: { k: '#110c08', a: '#dfb072', b: '#c27a72', h: '#fff0d9', acc: '#efcb98', acc2: '#e3a99c' }, light: { k: '#f9f7f3', a: '#e3c394', b: '#e0aaa0', h: '#f6eee2', acc: '#785425', acc2: '#934636' } },
    slate: { dark: { k: '#07090d', a: '#7f95bd', b: '#5b6cb0', h: '#e6eeff', acc: '#c0cfe8', acc2: '#a5b4e6' }, light: { k: '#f5f6f8', a: '#a9b8d2', b: '#a5b0dd', h: '#ebeef8', acc: '#43506a', acc2: '#48579b' } }
  };
  function store(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function aura() { return (AURA[store('wx-bg')] || AURA.pine)[root.dataset.theme === 'light' ? 'light' : 'dark']; }
  function paintAura() {
    var c = aura(), s = root.style, light = root.dataset.theme === 'light';
    s.setProperty('--aura-a', c.a); s.setProperty('--aura-b', c.b); s.setProperty('--aura-h', c.h); s.setProperty('--aura-k', c.k);
    s.setProperty('--accent', c.acc); s.setProperty('--accent-2', c.acc2); s.setProperty('--accent-ink', light ? '#ffffff' : '#07130f');
    root.classList.toggle('wx-still', store('wx-motion') === 'off');
    ground();
  }
  // the picture left by the last page, or, on a first visit or after a change of colours, a plain wash of the same colours
  function ground() {
    var c = aura(), g = null, light = root.dataset.theme === 'light';
    try { g = JSON.parse(sessionStorage.getItem('wx-ground') || 'null'); } catch (e) {}
    var ok = g && g.k === c.k + c.a && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(g.d);
    var m = function (x, n) { return 'color-mix(in srgb,' + x + ' ' + n + '%,' + c.k + ')'; };
    root.style.setProperty('--wx-ground', ok ? 'url("' + g.d + '")' : 'linear-gradient(8deg,' + m(c.a, light ? 70 : 42) + ',' + m(c.b, light ? 50 : 26) + ' 34%,' + c.k + ' 72%)');
  }
  window.WXAura = { all: AURA, now: aura, paint: paintAura, ground: ground };
  function apply(t) {
    root.dataset.theme = t;
    paintAura();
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
