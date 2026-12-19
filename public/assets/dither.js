/* Worlex dither: a slow pixel light-wave behind every page, and a dithered wipe when the theme changes.
   Drawn at low resolution and scaled up with crisp pixels, so it stays cheap. Written for Worlex. */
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

  /* ---------- the background wave ---------- */
  var bg, bctx, img, W = 0, H = 0, CELL = 6, col, raf = 0, last = 0, t0 = performance.now(), running = false;
  function size() {
    CELL = innerWidth < 700 ? 5 : 6;
    W = Math.ceil(innerWidth / CELL); H = Math.ceil(innerHeight / CELL);
    bg.width = W; bg.height = H; img = bctx.createImageData(W, H);
  }
  function frame(now) {
    var t = (now - t0) / 1000, d = img.data, a = col.a, b = col.b;
    var alpha = col.light ? 92 : 120; // how strong a lit pixel is
    var sweep = (t * 0.045) % 1.6 - 0.3; // a soft band of light drifting across, then again
    for (var y = 0; y < H; y++) {
      var ny = y / H, row = (y & 7) << 3;
      var floor = Math.pow(ny, 2.4) * 0.55; // a glow rising from the bottom edge, like a horizon
      for (var x = 0; x < W; x++) {
        var nx = x / W;
        var wave = Math.sin(nx * 6.2 + t * 0.35 + Math.sin(ny * 3.1 - t * 0.21) * 1.4) * 0.5 + 0.5;
        var crest = 1 - Math.abs(ny - (0.72 + 0.16 * Math.sin(nx * 4.4 - t * 0.28)) ) * 5;
        var band = nx * 0.8 + ny * 0.35 - sweep; band = Math.exp(-band * band * 26);
        var v = floor + (crest > 0 ? crest * 0.5 * wave : 0) + band * 0.34 * (0.4 + wave);
        var o = (y * W + x) << 2;
        if (v > T[row + (x & 7)]) {
          var k = nx * 0.7 + ny * 0.3; // brand green to cyan, left to right
          d[o] = a[0] + (b[0] - a[0]) * k; d[o + 1] = a[1] + (b[1] - a[1]) * k; d[o + 2] = a[2] + (b[2] - a[2]) * k;
          d[o + 3] = alpha * Math.min(1, v * 1.2);
        } else d[o + 3] = 0;
      }
    }
    bctx.putImageData(img, 0, 0);
  }
  function loop(now) {
    raf = 0;
    if (!running) return;
    if (now - last > 66) { last = now; frame(now); } // about 15 frames a second is plenty for a slow drift
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (still() || document.hidden) { running = false; frame(t0 + 4000); return; }
    running = true; if (!raf) raf = requestAnimationFrame(loop);
  }
  function mountBg() {
    if (bg || !document.body) return;
    bg = document.createElement('canvas'); bg.className = 'wx-bg'; bg.setAttribute('aria-hidden', 'true');
    bctx = bg.getContext('2d');
    document.body.prepend(bg); root.classList.add('has-wxbg');
    col = tokens(); size(); start();
    var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); frame(performance.now()); }, 120); });
    document.addEventListener('visibilitychange', function () { document.hidden ? (running = false) : start(); });
    addEventListener('wx-theme', function () { col = tokens(); frame(performance.now()); });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', start);
  }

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

  window.WXDither = { wipe: wipe, mount: mountBg };
  if (document.body) mountBg(); else document.addEventListener('DOMContentLoaded', mountBg);
})();
