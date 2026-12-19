/* Worlex UI pieces shared by the company pages, the staff area and the shop.
   WXUI.slide({ label, onConfirm })  - slide-to-confirm track (returns the element)
   WXUI.slideFor(button, label)      - put a slide track in front of an existing submit button
   WXUI.block({ label, size })       - pixel block that cracks with progress, breaks when done
   <div class="wxb" data-label="..."> in any HTML string becomes a block loader by itself
   WXUI.send(method, url, body, { headers, onProgress }) - XHR with upload progress
   Styles live in ui.css (theme.js adds it to every page). */
(function () {
  'use strict';
  var still = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  // ---------- slide to confirm ----------
  function slide(o) {
    o = o || {};
    var el = document.createElement('div');
    el.className = 'wxs';
    el.innerHTML = '<span class="wxs-fill"></span><span class="wxs-text"></span><button type="button" class="wxs-knob">' + ARROW + '</button>';
    var knob = el.querySelector('.wxs-knob'), fill = el.querySelector('.wxs-fill'), text = el.querySelector('.wxs-text');
    var x = 0, max = 0, start = 0, base = 0, dragging = false, state = 'idle';
    function setLabel(l) { text.textContent = l; knob.setAttribute('aria-label', 'เลื่อนเพื่อ' + l + ' (หรือกด Enter)'); }
    function place(v, anim) {
      x = Math.max(0, Math.min(max, v));
      el.classList.toggle('anim', !!anim);
      knob.style.transform = 'translateX(' + x + 'px)';
      fill.style.width = (x + knob.offsetWidth) + 'px';
      text.style.opacity = max ? String(Math.max(0, 1 - x / (max * 0.6))) : '1';
    }
    function measure() { max = Math.max(0, el.clientWidth - knob.offsetWidth - 8); }
    function confirm() {
      if (state !== 'idle') return;
      state = 'busy'; el.classList.add('busy'); measure(); place(max, true);
      knob.innerHTML = '<i class="wxs-spin"></i>';
      Promise.resolve().then(function () { return o.onConfirm && o.onConfirm(); }).then(function (r) {
        if (r === false) reset(); else if (!o.manual) done();
      }, function () { reset(true); });
    }
    function done() { state = 'done'; el.classList.remove('busy'); el.classList.add('done'); knob.innerHTML = CHECK; }
    function reset(bad) {
      state = 'idle'; el.classList.remove('busy', 'done'); knob.innerHTML = ARROW; place(0, true);
      if (bad && !still.matches && el.animate) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 320 });
    }
    knob.addEventListener('pointerdown', function (e) {
      if (state !== 'idle' || el.classList.contains('off')) return;
      dragging = true; measure(); start = e.clientX; base = x; knob.setPointerCapture(e.pointerId); el.classList.add('drag');
    });
    knob.addEventListener('pointermove', function (e) { if (dragging) place(base + e.clientX - start); });
    function release() {
      if (!dragging) return; dragging = false; el.classList.remove('drag');
      if (max && x >= max * 0.88) confirm(); else place(0, true);
    }
    knob.addEventListener('pointerup', release);
    knob.addEventListener('pointercancel', release);
    // A click without dragging nudges the knob to show it slides; the keyboard confirms on purpose.
    knob.addEventListener('click', function (e) {
      if (e.detail === 0) { confirm(); return; }
      if (state === 'idle' && x === 0 && !still.matches) { measure(); place(Math.min(36, max), true); setTimeout(function () { if (state === 'idle') place(0, true); }, 260); }
    });
    knob.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight') { e.preventDefault(); confirm(); } });
    setLabel(o.label || 'ยืนยัน');
    el.setLabel = setLabel; el.reset = reset; el.done = done;
    el.setDisabled = function (off) { el.classList.toggle('off', !!off); knob.disabled = !!off; };
    el.state = function () { return state; };
    return el;
  }
  // A slide track that stands in for a submit button: same text, same disabled state, same click.
  function slideFor(btn, label) {
    if (btn._slide) return btn._slide;
    var s = slide({ label: label || btn.textContent.trim(), manual: true, onConfirm: function () { btn.click(); } });
    btn.parentNode.insertBefore(s, btn);
    btn.hidden = true; btn._slide = s;
    var sync = function () {
      var t = btn.textContent.replace(/[\u2713\u2192]/g, '').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '').trim();
      if (s.state() === 'busy') {
        if (!btn.disabled) s.reset(); // the action ended (failed or needs another try)
        else { s.setLabel(t); return; }
      }
      s.setLabel(t); s.setDisabled(btn.disabled);
    };
    new MutationObserver(sync).observe(btn, { attributes: true, attributeFilter: ['disabled'], childList: true, characterData: true, subtree: true });
    sync();
    return s;
  }

  // ---------- block loader ----------
  var KINDS = [
    { name: 'grass', top: ['#79c94a', '#6bb83f', '#8bd65a'], body: ['#8a5a3b', '#7a4f33', '#9b6845', '#6f4630'] },
    { name: 'stone', top: null, body: ['#8a8f98', '#7b808a', '#979ca5', '#6e737d'] },
    { name: 'plank', top: null, body: ['#b98a55', '#a87a48', '#c49763', '#946a3d'] },
    { name: 'ore', top: null, body: ['#7f848d', '#737882', '#8d929b'], gem: ['#48c9d3', '#7ee3ea'] }
  ];
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
  // Crack cells in the order they appear: random walks out from near the centre.
  function crackOrder(r) {
    var seen = {}, out = [], heads = [[3 + (r() * 2 | 0), 3 + (r() * 2 | 0)]];
    while (out.length < 34 && heads.length) {
      var i = r() * heads.length | 0, h = heads[i], k = h[0] + ',' + h[1];
      if (!seen[k]) { seen[k] = 1; out.push(h); }
      var d = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]][r() * 6 | 0], n = [h[0] + d[0], h[1] + d[1]];
      if (n[0] < 0 || n[1] < 0 || n[0] > 7 || n[1] > 7) { heads.splice(i, 1); continue; }
      heads[i] = n; if (r() < 0.18 && heads.length < 4) heads.push(n.slice());
    }
    return out;
  }
  function block(o) {
    o = o || {};
    var el = document.createElement('div');
    el.className = 'wxb';
    if (o.label) el.dataset.label = o.label;
    upgrade(el, o.size);
    return el;
  }
  function upgrade(el, size) {
    if (el._wxb) return; el._wxb = true;
    var px = size || Number(el.dataset.size) || 48, cell = px / 8;
    var label = el.dataset.label || 'กำลังโหลด';
    el.setAttribute('role', 'progressbar'); el.setAttribute('aria-label', label);
    el.innerHTML = '<span class="wxb-box" style="width:' + px + 'px;height:' + px + 'px"><canvas width="' + px * 2 + '" height="' + px * 2 + '"></canvas></span><span class="wxb-label"></span>';
    var cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), cap = el.querySelector('.wxb-label'), box = el.querySelector('.wxb-box');
    ctx.scale(2, 2);
    var kind = 0, seed = 7, tex = null, cracks = null, shown = -1, fixed = null, t0 = performance.now(), raf = 0, breaking = 0;
    function fresh() {
      var r = rng(seed++ * 7919 + 1), k = KINDS[kind % KINDS.length];
      tex = []; for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
        var pal = k.top && y < 2 ? k.top : (k.top && y === 2 && r() < 0.45 ? k.top : k.body), c = pal[r() * pal.length | 0];
        if (k.gem && y > 1 && y < 7 && x > 0 && x < 7 && r() < 0.16) c = k.gem[r() * 2 | 0];
        tex.push(c);
      }
      cracks = crackOrder(r); shown = -1;
    }
    function draw(p) {
      var n = Math.round(Math.max(0, Math.min(1, p)) * cracks.length);
      if (n === shown) return; shown = n;
      for (var i = 0; i < 64; i++) { ctx.fillStyle = tex[i]; ctx.fillRect((i % 8) * cell, (i / 8 | 0) * cell, cell, cell); }
      ctx.fillStyle = 'rgba(16,14,12,.62)';
      for (var j = 0; j < n; j++) ctx.fillRect(cracks[j][0] * cell, cracks[j][1] * cell, cell, cell);
      // a 1-pixel light edge on top and left, dark on the bottom and right
      ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, 0, px, cell / 2); ctx.fillRect(0, 0, cell / 2, px);
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, px - cell / 2, px, cell / 2); ctx.fillRect(px - cell / 2, 0, cell / 2, px);
    }
    function burst() {
      if (still.matches) return;
      for (var i = 0; i < 6; i++) {
        var b = document.createElement('i'); b.className = 'wxb-bit';
        b.style.background = tex[(Math.random() * 64) | 0];
        b.style.setProperty('--dx', ((Math.random() - 0.5) * px * 1.6).toFixed(0) + 'px');
        b.style.setProperty('--dy', (-(Math.random() * px * 0.9) - 6).toFixed(0) + 'px');
        box.appendChild(b); setTimeout(b.remove.bind(b), 650);
      }
    }
    function loop(now) {
      raf = 0;
      if (!el.isConnected) return;
      if (fixed == null) {
        if (still.matches) { draw(0.35); return; }
        var p = (now - t0) / 1300;
        if (p >= 1) { burst(); kind++; fresh(); t0 = now; p = 0; box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); }
        draw(p);
      }
      raf = requestAnimationFrame(loop);
    }
    fresh(); draw(0);
    cap.textContent = label;
    el.setProgress = function (p, text) {
      if (text != null) { cap.textContent = text; el.setAttribute('aria-label', text); }
      if (p == null) { fixed = null; el.removeAttribute('aria-valuenow'); t0 = performance.now(); if (!raf) raf = requestAnimationFrame(loop); return; }
      fixed = Math.max(0, Math.min(1, p));
      el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100'); el.setAttribute('aria-valuenow', String(Math.round(fixed * 100)));
      draw(fixed);
      if (fixed >= 1 && !breaking) { breaking = 1; burst(); }
    };
    el.setLabel = function (t) { cap.textContent = t; el.setAttribute('aria-label', t); };
    raf = requestAnimationFrame(loop);
  }
  // Any .wxb written into the page as HTML starts by itself.
  function scan(root) { if (root.querySelectorAll) root.querySelectorAll('.wxb').forEach(function (e) { upgrade(e); }); }
  function watch() {
    scan(document.body);
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.classList.contains('wxb')) upgrade(n); else scan(n); } }); }); })
      .observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);

  // ---------- XHR with upload progress ----------
  function send(method, url, body, opt) {
    opt = opt || {};
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open(method, url);
      Object.keys(opt.headers || {}).forEach(function (k) { x.setRequestHeader(k, opt.headers[k]); });
      if (opt.onProgress && x.upload) x.upload.onprogress = function (e) { if (e.lengthComputable) opt.onProgress(e.loaded / e.total); };
      x.onload = function () { var data = null; try { data = JSON.parse(x.responseText); } catch (e) {} res({ status: x.status, ok: x.status >= 200 && x.status < 300, data: data }); };
      x.onerror = function () { var e = new Error('network'); e.network = true; rej(e); };
      x.send(body);
    });
  }

  window.WXUI = { slide: slide, slideFor: slideFor, block: block, send: send };
})();
