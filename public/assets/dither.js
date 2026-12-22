/* Worlex background and theme switch: the aurora behind every page (aurora.js; soft shafts of light where
   that can't run), a bundle of fine lines that leans toward the pointer, and a dithered wipe between themes.
   The colour family and motion are the visitor's choice (Settings), kept in localStorage. Written for Worlex. */
(function () {
  if (window.WXDither) return;
  var root = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)');
  function still() { return !!(reduce && reduce.matches); }

  // 8x8 ordered-dither (Bayer) thresholds, 0..1
  var B = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
    3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
  var T = new Float32Array(64); for (var i = 0; i < 64; i++) T[i] = (B[i] + 0.5) / 64;

  function hex(c, fb) {
    c = (c || '').trim();
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return fb;
    var h = m[1]; if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function tokens() {
    var s = getComputedStyle(root);
    return {
      a: hex(s.getPropertyValue('--accent'), [121, 201, 74]),
      b: hex(s.getPropertyValue('--accent-2'), [72, 201, 211]),
      light: root.dataset.theme === 'light'
    };
  }

  /* ---------- the background: soft shafts of light swaying like silk ---------- */
  // Rendered small and stretched smoothly by the browser, so the light stays soft and costs little.
  // Each palette goes from shadow to highlight, one family of colour per theme.
  var PALS = {
    pine: { th: 'สนเขียว', dark: [[12, 17, 20], [17, 33, 31], [27, 61, 54], [58, 101, 88], [143, 168, 155]],
      light: [[198, 213, 205], [222, 232, 226], [239, 244, 241], [247, 250, 248], [255, 255, 255]] },
    matcha: { th: 'มัทฉะ', dark: [[16, 19, 12], [30, 38, 22], [58, 72, 40], [104, 115, 74], [201, 207, 175]],
      light: [[212, 218, 194], [228, 233, 213], [241, 243, 232], [248, 249, 243], [255, 255, 255]] },
    fjord: { th: 'ฟยอร์ด', dark: [[10, 15, 22], [17, 29, 40], [34, 62, 82], [69, 108, 132], [163, 190, 208]],
      light: [[203, 216, 228], [223, 232, 240], [238, 243, 247], [246, 249, 251], [255, 255, 255]] },
    iris: { th: 'ไอริส', dark: [[17, 14, 22], [30, 24, 40], [62, 50, 82], [109, 91, 126], [200, 188, 214]],
      light: [[218, 210, 229], [233, 227, 240], [243, 239, 247], [249, 247, 251], [255, 255, 255]] },
    bordeaux: { th: 'บอร์โดซ์', dark: [[20, 10, 13], [38, 17, 23], [78, 35, 46], [127, 62, 70], [213, 167, 177]],
      light: [[230, 208, 213], [240, 225, 228], [247, 238, 240], [251, 246, 247], [255, 255, 255]] },
    amber: { th: 'อำพัน', dark: [[22, 14, 9], [44, 28, 14], [96, 62, 30], [166, 99, 50], [228, 190, 130]],
      light: [[236, 218, 195], [244, 232, 215], [249, 242, 231], [252, 248, 242], [255, 255, 255]] },
    sand: { th: 'ทราย', dark: [[22, 20, 17], [40, 37, 32], [82, 76, 66], [157, 140, 122], [223, 209, 191]],
      light: [[224, 217, 203], [236, 231, 221], [245, 242, 235], [250, 248, 244], [255, 255, 255]] },
    slate: { th: 'เทาเงิน', dark: [[13, 14, 16], [25, 27, 30], [56, 60, 66], [92, 96, 104], [196, 197, 193]],
      light: [[212, 214, 218], [229, 231, 233], [241, 242, 243], [248, 248, 249], [255, 255, 255]] }
  };
  var PKEY = 'wx-bg', MKEY = 'wx-motion';
  function pref(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function palName() { var n = pref(PKEY, 'pine'); return PALS[n] ? n : 'pine'; }
  function moving() { return pref(MKEY, 'on') !== 'off' && !still(); }
  // Each shaft drifts across the screen and wraps round, leaning one way then the other, brightening and fading.
  // start x, width, lean, drift speed (screens a second, + right / - left), phase
  var BEAMS = [
    [0.05, 0.055, 0.32, 0.034, 0.0], [0.30, 0.09, 0.42, 0.022, 1.7], [0.52, 0.045, 0.22, -0.028, 3.1],
    [0.70, 0.075, 0.48, 0.040, 4.4], [0.92, 0.05, 0.28, -0.019, 5.6], [1.15, 0.11, 0.36, 0.026, 2.4],
    [-0.15, 0.04, -0.30, 0.031, 0.9]];
  var bg, bctx, img, W = 0, H = 0, pal, raf = 0, last = 0, t0 = performance.now(), running = false;
  function size() {
    if (aur) { aur.size(); return; }
    W = innerWidth < 700 ? 72 : 144; H = Math.max(40, Math.round(W * innerHeight / innerWidth));
    bg.width = W; bg.height = H; img = bctx.createImageData(W, H);
  }
  function paletteNow() { var P = PALS[palName()]; return root.dataset.theme === 'light' ? P.light : P.dark; }
  function shade(v, o, d) { // v 0..1 along the palette
    v = v < 0 ? 0 : v > 0.999 ? 0.999 : v;
    var s = v * (pal.length - 1), i = s | 0, f = s - i, a = pal[i], b = pal[i + 1];
    d[o] = a[0] + (b[0] - a[0]) * f; d[o + 1] = a[1] + (b[1] - a[1]) * f; d[o + 2] = a[2] + (b[2] - a[2]) * f; d[o + 3] = 255;
  }
  var aur = null; // the aurora, when the graphics chip is available
  function auraNow() {
    var c = window.WXAura && WXAura.now(); if (!c) return null;
    return { light: root.dataset.theme === 'light', k: hex(c.k), a: hex(c.a), b: hex(c.b), h: hex(c.h) };
  }
  function frame(now) {
    if (aur) { aur.draw(now, !running); return; }
    var t = (now - t0) / 1000, d = img.data, n = BEAMS.length;
    var cx = new Float32Array(n), lean = new Float32Array(n), glow = new Float32Array(n), iw = new Float32Array(n);
    for (var k = 0; k < n; k++) {
      var bm = BEAMS[k], x = bm[0] + bm[3] * t + 0.05 * Math.sin(t * 0.55 + bm[4]);
      cx[k] = ((x + 0.35) % 1.7 + 1.7) % 1.7 - 0.35;           // wrap round, off-screen on both sides
      lean[k] = bm[2] + 0.12 * Math.sin(t * 0.37 + bm[4] * 1.3);  // the angle sways
      glow[k] = 0.35 + 0.65 * Math.pow(Math.sin(t * 0.42 + bm[4]) * 0.5 + 0.5, 1.6); // brightens and fades
      iw[k] = 1 / (bm[1] * bm[1]);
    }
    var ribbon = 0.14 + 0.06 * Math.sin(t * 0.33);
    for (var y = 0; y < H; y++) {
      var ny = y / H, fall = Math.pow(1 - ny, 0.6); // light enters from the top and thins out going down
      for (var x2 = 0; x2 < W; x2++) {
        var nx = x2 / W, light = 0;
        for (k = 0; k < n; k++) {
          var dx = nx - cx[k] - (ny - 0.15) * lean[k];
          var g = dx * dx * iw[k]; if (g < 9) light += Math.exp(-g) * glow[k];
        }
        // a silk ribbon of light rippling across the top
        var ry = ny - (ribbon + 0.09 * Math.sin(nx * 3.4 + t * 0.62) + 0.04 * Math.sin(nx * 7.1 - t * 0.9));
        var silk = Math.exp(-ry * ry * 260) * (0.5 + 0.5 * Math.sin(nx * 2.3 - t * 0.47));
        // folds in a curtain, rippling
        var fold = Math.sin(nx * 15 + Math.sin(ny * 2.2 + t * 0.6) * 2.1 + t * 0.35) * 0.5 + 0.5;
        var vx = nx - 0.5, vy = ny - 0.42, vig = 1 - (vx * vx * 1.3 + vy * vy * 1.6);
        var v = (0.08 + light * 0.8 * fall + silk * 0.28 + fold * 0.09) * vig;
        shade(v, (y * W + x2) << 2, d);
      }
    }
    bctx.putImageData(img, 0, 0);
  }
  /* ---------- fine lines: a bundle of silk threads flowing over the light ---------- */
  // Drawn sharp at screen resolution. The bundle drifts on its own, bends toward the pointer and slides a
  // little as the page scrolls.
  var ln, lctx, LW = 0, LH = 0, DPR = 1, px = 0.68, py = 0.4, tx = 0.68, ty = 0.4, scrollY0 = 0;
  function lsize() {
    DPR = Math.min(innerWidth < 700 ? 1.5 : 2, window.devicePixelRatio || 1);
    LW = innerWidth; LH = innerHeight;
    ln.width = Math.round(LW * DPR); ln.height = Math.round(LH * DPR);
    lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  function bundle(t, cx, n, gap, amp, phase, alpha, rgb, sc) {
    var c = lctx, step = LW < 700 ? 22 : 18;
    for (var i = 0; i < n; i++) {
      var k = i / (n - 1), a = alpha * Math.pow(Math.sin(Math.PI * (0.08 + k * 0.84)), 1.4);
      c.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + a.toFixed(3) + ')';
      c.beginPath();
      for (var y = -step; y <= LH + step; y += step) {
        var ny = y / LH;
        // pull toward the pointer: strongest at the pointer's height, fading away from it
        var pull = (px * LW - cx) * 0.22 * Math.exp(-Math.pow((ny - py) * 2.4, 2));
        var x = cx + (k - 0.5) * gap * n
          + amp * Math.sin(ny * 2.3 + t * 0.42 + phase + k * 0.9)
          + amp * 0.42 * Math.sin(ny * 5.3 - t * 0.31 + phase * 1.7 + k * 1.6)
          + (k - 0.5) * gap * n * 0.35 * Math.sin(ny * 3.1 + t * 0.23 + phase)
          + pull + sc;
        if (y === -step) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
  }
  function lines(now) {
    if (!ln) return;
    var t = (now - t0) / 1000, light = root.dataset.theme === 'light';
    px += (tx - px) * 0.06; py += (ty - py) * 0.06;
    lctx.clearRect(0, 0, LW, LH);
    lctx.lineWidth = 1;
    var hi = pal[4], lo = pal[0], au = aur && auraNow();
    var rgb = au ? (light ? au.a.map(function (v) { return Math.round(v * 0.62); }) : au.h) : light ? [Math.max(0, lo[0] - 70), Math.max(0, lo[1] - 70), Math.max(0, lo[2] - 70)] : hi;
    var base = au ? (light ? 0.26 : 0.15) : light ? 0.3 : 0.26, sc = (scrollY0 % 400) * 0.06;
    var n = LW < 700 ? 14 : 22, gap = LW < 700 ? 6 : 8;
    bundle(t, LW * (0.66 + 0.16 * Math.sin(t * 0.06)), n, gap, LW * 0.07, 0, base, rgb, sc);
    bundle(t, LW * (0.2 + 0.1 * Math.sin(t * 0.05 + 2)), Math.round(n * 0.6), gap * 1.2, LW * 0.05, 2.6, base * 0.6, rgb, -sc);
    // fade the threads out toward the top and bottom edges
    lctx.globalCompositeOperation = 'destination-in';
    var g = lctx.createLinearGradient(0, 0, 0, LH);
    g.addColorStop(0, 'rgba(0,0,0,0.15)'); g.addColorStop(0.25, '#000'); g.addColorStop(0.8, '#000'); g.addColorStop(1, 'rgba(0,0,0,0.1)');
    lctx.fillStyle = g; lctx.fillRect(0, 0, LW, LH);
    lctx.globalCompositeOperation = 'source-over';
  }
  function loop(now) {
    raf = 0;
    if (!running) return;
    if (now - last > 32) { last = now; frame(now); lines(now); } // about 30 frames a second
    raf = requestAnimationFrame(loop);
  }
  function still1() { var n = t0 + 6000; frame(n); lines(n); }
  function start() {
    if (!moving() || document.hidden) { running = false; still1(); return; }
    running = true; if (!raf) raf = requestAnimationFrame(loop);
  }
  function mountBg() {
    if (bg || !document.body) return;
    bg = document.createElement('canvas'); bg.className = 'wx-bg'; bg.setAttribute('aria-hidden', 'true');
    var au = window.WXAurora && auraNow(); aur = au ? WXAurora.make(bg) : null;
    if (aur) { aur.colours(au, true); bg.classList.add('gl'); }
    else { bg = document.createElement('canvas'); bg.className = 'wx-bg'; bg.setAttribute('aria-hidden', 'true'); bctx = bg.getContext('2d'); }
    ln = document.createElement('canvas'); ln.className = 'wx-lines'; ln.setAttribute('aria-hidden', 'true');
    lctx = ln.getContext('2d');
    document.body.prepend(ln); document.body.prepend(bg); root.classList.add('has-wxbg');
    col = tokens(); pal = paletteNow(); size(); lsize(); start();
    var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); lsize(); redraw(); }, 120); });
    document.addEventListener('visibilitychange', function () { document.hidden ? (running = false) : start(); });
    addEventListener('wx-theme', function () { col = tokens(); pal = paletteNow(); if (aur) aur.colours(auraNow()); redraw(); });
    addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth; ty = e.clientY / innerHeight; if (aur) aur.point(e.clientX, e.clientY); } }, { passive: true });
    addEventListener('pointerdown', function (e) {
      tx = e.clientX / innerWidth; ty = e.clientY / innerHeight;
      if (aur && running && e.target.closest && e.target.closest('a,button,label,summary,[role=button]')) aur.ring(e.clientX, e.clientY);
    }, { passive: true, capture: true });
    addEventListener('scroll', function () { scrollY0 = window.scrollY || 0; }, { passive: true, capture: true });
    addEventListener('storage', function (e) { if (e.key === PKEY || e.key === MKEY) apply(); });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', start);
  }
  function redraw() { var n = running ? performance.now() : t0 + 6000; if (!running && aur) aur.colours(auraNow(), true); frame(n); lines(n); }
  // Settings changed (here or in another tab): new colours, motion on or off.
  function apply() {
    if (window.WXAura) WXAura.paint();
    pal = paletteNow(); col = tokens();
    if (bg) { if (aur) aur.colours(auraNow()); redraw(); start(); }
    try { dispatchEvent(new Event('wx-aura')); } catch (e) {}
  }
  function setPref(k, v) { try { localStorage.setItem(k, v); } catch (e) {} apply(); }
  // A tiny picture of the light as it is now, for the next page to stand on until its own is drawn.
  function snap() {
    if (!bg || !bg.width || document.hidden) return;
    try {
      frame(running ? performance.now() : t0 + 6000); // drawn afresh: a WebGL picture can only be read right after drawing
      var c = document.createElement('canvas'), k = WXAura.now(); c.width = 72; c.height = 44;
      var x = c.getContext('2d'); x.fillStyle = k.k; x.fillRect(0, 0, 72, 44); x.imageSmoothingQuality = 'high'; x.drawImage(bg, 0, 0, 72, 44);
      sessionStorage.setItem('wx-ground', JSON.stringify({ k: k.k + k.a, d: c.toDataURL('image/jpeg', 0.85) }));
    } catch (e) {}
  }
  addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a[href]')) snap(); }, true);
  addEventListener('pageswap', snap); addEventListener('pagehide', snap);
  var col;
  /* ---------- the theme wipe ---------- */
  // The new theme's colour floods out from the switch in a dithered ring, the theme flips underneath,
  // then the cover dissolves outward from the same point, revealing the page in its new colours.
  var PAGE = { light: [243, 245, 248], dark: [27, 31, 39] };
  var busy = false;
  function wipe(next, ox, oy, apply) {
    if (busy || still() || !document.body) { apply(); return; }
    busy = true;
    var C = innerWidth < 700 ? 7 : 9, w = Math.ceil(innerWidth / C), h = Math.ceil(innerHeight / C);
    var cv = document.createElement('canvas'); cv.className = 'wx-wipe'; cv.width = w; cv.height = h; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d'), im = ctx.createImageData(w, h), d = im.data;
    var fill = PAGE[next] || PAGE.dark, edge = col ? col.a : [121, 201, 74];
    var cx = ox / C, cy = oy / C;
    var far = Math.max(Math.hypot(cx, cy), Math.hypot(w - cx, cy), Math.hypot(cx, h - cy), Math.hypot(w - cx, h - cy));
    var dist = new Float32Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) dist[y * w + x] = Math.hypot(x - cx, y - cy) / far;
    var BAND = 0.22, IN = 430, OUT = 520, t0w = performance.now(), flipped = false;
    function ease(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
    function draw(p, revealing) {
      // p goes 0 to 1. Covering: cells near the origin fill first. Revealing: cells near the origin clear first.
      var front = p * (1 + BAND);
      for (var y = 0; y < h; y++) {
        var row = (y & 7) << 3;
        for (var x = 0; x < w; x++) {
          var i = y * w + x, o = i << 2;
          var e = (front - dist[i]) / BAND; // >1 well inside the ring, <0 not reached yet
          var g = e - T[row + (x & 7)], c = null, al = 255; // g > 0: the ring has reached this cell
          if (!revealing) { if (g > 0) c = g < 0.35 ? edge : fill; }
          else if (g <= 0) c = fill;
          else if (g < 0.3) { c = edge; al = 150; } // a thin green spark trails the reveal
          if (c) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = al;
          } else d[o + 3] = 0;
        }
      }
      ctx.putImageData(im, 0, 0);
    }
    function step(now) {
      var el = now - t0w;
      if (el < IN) { draw(ease(el / IN), false); return requestAnimationFrame(step); }
      if (!flipped) { flipped = true; draw(1, false); apply(); t0w = now - IN; return requestAnimationFrame(step); }
      var q = (el - IN) / OUT;
      if (q < 1) { draw(ease(q), true); return requestAnimationFrame(step); }
      cv.remove(); busy = false;
    }
    requestAnimationFrame(step);
  }

  window.WXDither = { wipe: wipe, mount: mountBg, pause: function () { running = false; },
    snap: snap,
    ring: function (x, y) { if (aur && running) aur.ring(x, y); },
    palettes: Object.keys(PALS).map(function (k) { return { id: k, th: PALS[k].th, dark: PALS[k].dark, light: PALS[k].light }; }),
    palette: palName, setPalette: function (n) { if (PALS[n]) setPref(PKEY, n); },
    motion: function () { return pref(MKEY, 'on') !== 'off'; }, setMotion: function (on) { setPref(MKEY, on ? 'on' : 'off'); } };
  if (document.body) mountBg(); else document.addEventListener('DOMContentLoaded', mountBg);
})();
