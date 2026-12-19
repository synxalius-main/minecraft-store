/* Worlex background and theme switch: soft shafts of light that sway behind every page, and a dithered
   pixel wipe when the theme changes. Written for Worlex. */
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
  // Palettes go from shadow to highlight, in one family of Worlex greens per theme.
  var PAL = {
    dark: [[12, 17, 20], [17, 33, 31], [27, 61, 54], [58, 101, 88], [143, 168, 155]],
    light: [[198, 213, 205], [222, 232, 226], [239, 244, 241], [247, 250, 248], [255, 255, 255]]
  };
  var BEAMS = [ // where a shaft sits, how wide, how slanted, how fast it sways
    [0.16, 0.06, 0.22, 0.11, 0.0], [0.38, 0.10, 0.30, 0.08, 1.7], [0.55, 0.05, 0.18, 0.13, 3.1],
    [0.71, 0.085, 0.34, 0.07, 4.4], [0.90, 0.06, 0.26, 0.10, 5.6]];
  var bg, bctx, img, W = 0, H = 0, pal, raf = 0, last = 0, t0 = performance.now(), running = false;
  function size() {
    W = innerWidth < 700 ? 72 : 144; H = Math.max(40, Math.round(W * innerHeight / innerWidth));
    bg.width = W; bg.height = H; img = bctx.createImageData(W, H);
  }
  function paletteNow() { return root.dataset.theme === 'light' ? PAL.light : PAL.dark; }
  function shade(v, o, d) { // v 0..1 along the palette
    v = v < 0 ? 0 : v > 0.999 ? 0.999 : v;
    var s = v * (pal.length - 1), i = s | 0, f = s - i, a = pal[i], b = pal[i + 1];
    d[o] = a[0] + (b[0] - a[0]) * f; d[o + 1] = a[1] + (b[1] - a[1]) * f; d[o + 2] = a[2] + (b[2] - a[2]) * f; d[o + 3] = 255;
  }
  function frame(now) {
    var t = (now - t0) / 1000, d = img.data, n = BEAMS.length;
    var cx = new Float32Array(n);
    for (var k = 0; k < n; k++) cx[k] = BEAMS[k][0] + 0.06 * Math.sin(t * BEAMS[k][3] + BEAMS[k][4]);
    for (var y = 0; y < H; y++) {
      var ny = y / H, fall = Math.pow(1 - ny, 0.7); // light enters from the top and thins out going down
      for (var x = 0; x < W; x++) {
        var nx = x / W, light = 0;
        for (k = 0; k < n; k++) {
          var bm = BEAMS[k], dx = nx - cx[k] - (ny - 0.2) * bm[2]; // slanted shafts
          light += Math.exp(-dx * dx / (bm[1] * bm[1])) * (0.55 + 0.45 * Math.sin(t * 0.23 + k * 1.3));
        }
        // folds in a curtain, rippling slowly
        var fold = Math.sin(nx * 15 + Math.sin(ny * 2.2 + t * 0.31) * 2.1 + t * 0.12) * 0.5 + 0.5;
        var vx = nx - 0.5, vy = ny - 0.42, vig = 1 - (vx * vx * 1.3 + vy * vy * 1.6);
        var v = (0.08 + light * 0.88 * fall + fold * 0.1) * vig;
        shade(v, (y * W + x) << 2, d);
      }
    }
    bctx.putImageData(img, 0, 0);
  }
  function loop(now) {
    raf = 0;
    if (!running) return;
    if (now - last > 40) { last = now; frame(now); } // about 25 frames a second; the sway is slow
    raf = requestAnimationFrame(loop);
  }
  function start() {
    if (still() || document.hidden) { running = false; frame(t0 + 6000); return; }
    running = true; if (!raf) raf = requestAnimationFrame(loop);
  }
  function mountBg() {
    if (bg || !document.body) return;
    bg = document.createElement('canvas'); bg.className = 'wx-bg'; bg.setAttribute('aria-hidden', 'true');
    bctx = bg.getContext('2d');
    document.body.prepend(bg); root.classList.add('has-wxbg');
    col = tokens(); pal = paletteNow(); size(); start();
    var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); frame(performance.now()); }, 120); });
    document.addEventListener('visibilitychange', function () { document.hidden ? (running = false) : start(); });
    addEventListener('wx-theme', function () { col = tokens(); pal = paletteNow(); frame(performance.now()); });
    if (reduce && reduce.addEventListener) reduce.addEventListener('change', start);
  }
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

  window.WXDither = { wipe: wipe, mount: mountBg };
  if (document.body) mountBg(); else document.addEventListener('DOMContentLoaded', mountBg);
})();
