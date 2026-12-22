// Dot-matrix artwork: a grayscale scene is drawn small, then shown as a field of
// dots (ordered dither + noise), the way the login reference looks.
(function () {
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rng(seed) { // small deterministic PRNG so the art looks the same every visit
    let s = seed >>> 0;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }

  // ---------- scenes (draw in grayscale on a w x h canvas, black background) ----------
  function column(g, r, x, w, top, bottom, opt = {}) {
    const baseH = w * .55, capH = w * 1.05, shaftTop = top + capH * .92, shaftBot = bottom - baseH;
    // base: plinth + torus moulding
    shade(g, x - w * .32, bottom - baseH * .42, w * 1.64, baseH * .42, .5, .95);
    shade(g, x - w * .2, bottom - baseH * .75, w * 1.4, baseH * .2, .45, .85);
    shade(g, x - w * .12, bottom - baseH, w * 1.24, baseH * .22, .5, .9);
    // shaft: slight taper, fluting, round shading
    const flutes = opt.flutes || 6;
    for (let y = shaftTop; y < shaftBot; y++) {
      const k = (y - shaftTop) / (shaftBot - shaftTop), ww = w * (.9 + .1 * k), x0 = x + (w - ww) / 2;
      for (let i = 0; i < ww; i++) {
        const u = i / ww, round = Math.pow(Math.sin(u * Math.PI), .6) * .8 + .2;
        const flute = .45 + .55 * Math.abs(Math.cos(u * Math.PI * flutes));
        g.fillStyle = gray(round * flute * (opt.light || 1));
        g.fillRect(x0 + i, y, 1, 1);
      }
    }
    // capital: neck ring, leafy bell, corner scrolls, abacus slab
    shade(g, x - w * .05, shaftTop - w * .08, w * 1.1, w * .1, .5, .9);
    for (let k = 0; k < 220; k++) {
      const t = r(), spread = .55 + t * .55;
      const cx = x + w / 2 + (r() - .5) * w * 2 * spread, cy = top + capH * (.2 + (1 - t) * .72);
      g.fillStyle = gray(.3 + r() * .7);
      g.beginPath(); g.arc(cx, cy, .6 + r() * w * .11, 0, 7); g.fill();
    }
    for (const side of [-1, 1]) {
      const cx = x + w / 2 + side * w * .78, cy = top + capH * .32;
      g.strokeStyle = gray(.9); g.lineWidth = Math.max(1, w * .07);
      g.beginPath(); g.arc(cx, cy, w * .17, 0, 6.3); g.stroke();
      g.fillStyle = gray(.7); g.beginPath(); g.arc(cx, cy, w * .06, 0, 7); g.fill();
    }
    shade(g, x - w * .45, top, w * 1.9, capH * .16, .55, 1);
    if (opt.broken) { // eat away the top
      g.fillStyle = '#000';
      for (let k = 0; k < 60; k++) { g.beginPath(); g.arc(x - w * .5 + r() * w * 2, top - capH * .1 + r() * capH * .45, 1 + r() * w * .16, 0, 7); g.fill(); }
    }
  }
  function shade(g, x, y, w, h, a, b) {
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, gray(a * .6)); gr.addColorStop(.35, gray(b)); gr.addColorStop(1, gray(a * .4));
    g.fillStyle = gr; g.fillRect(x, y, w, h);
  }
  function gray(v) { const c = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${c},${c},${c})`; }

  const SCENES = {
    columns(g, w, h, r) {
      const cw = Math.max(10, w * .13);
      column(g, r, w * .08, cw, -h * .01, h * 1.02, { flutes: 6 });
      column(g, r, w * .45, cw * .85, h * .2, h * 1.02, { flutes: 5, light: .85, broken: true });
      column(g, r, w * .8, cw, -h * .01, h * 1.02, { flutes: 6 });
      // rubble on the floor
      for (let k = 0; k < 70; k++) { g.fillStyle = gray(.2 + r() * .5); g.fillRect(r() * w, h * (.93 + r() * .07), 1 + r() * 4, 1 + r() * 2); }
    },
    cube(g, w, h) { // isometric block
      const s = Math.min(w, h * 1.4) * .32, cx = w / 2, cy = h / 2 + s * .1;
      const p = (pts, v) => { g.fillStyle = gray(v); g.beginPath(); pts.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); };
      p([[cx, cy - s], [cx + s, cy - s / 2], [cx, cy], [cx - s, cy - s / 2]], .95);
      p([[cx - s, cy - s / 2], [cx, cy], [cx, cy + s], [cx - s, cy + s / 2]], .55);
      p([[cx + s, cy - s / 2], [cx, cy], [cx, cy + s], [cx + s, cy + s / 2]], .3);
    },
    waves(g, w, h) { // sound waves from a point
      const cx = w * .2, cy = h / 2;
      g.fillStyle = gray(1); g.beginPath(); g.arc(cx, cy, h * .1, 0, 7); g.fill();
      g.lineWidth = Math.max(2, h * .05);
      for (let i = 1; i <= 5; i++) {
        g.strokeStyle = gray(1 - i * .15); g.beginPath(); g.arc(cx, cy, h * .1 + i * h * .16, -.9, .9); g.stroke();
      }
    },
    grid(g, w, h) { // rising bars
      const n = 9, bw = w / (n * 1.6);
      for (let i = 0; i < n; i++) { const bh = h * (.2 + .7 * Math.abs(Math.sin(i * 1.3 + 1))); g.fillStyle = gray(.4 + i / n * .6); g.fillRect(w * .1 + i * bw * 1.6, h - bh, bw, bh); }
    }
  };

  function render(canvas) {
    const scene = SCENES[canvas.dataset.scene || 'columns'];
    const cell = Number(canvas.dataset.cell || 5), seed = Number(canvas.dataset.seed || 7);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);

    const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell);
    const off = document.createElement('canvas'); off.width = cols; off.height = rows;
    const g = off.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cols, rows);
    scene(g, cols, rows, rng(seed));
    const px = g.getImageData(0, 0, cols, rows).data;

    const r = rng(seed * 31 + 5), dots = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = px[(y * cols + x) * 4] / 255;
      if (v < .04) continue;
      const t = BAYER[(y & 3) * 4 + (x & 3)] * .7 + r() * .3;
      if (v > t) dots.push([x * cell + cell / 2, y * cell + cell / 2, v]);
    }
    const draw = (progress) => {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      const ink = document.documentElement.dataset.theme === 'light' ? '17,17,17' : '255,255,255';
      // data-ink="accent" tints the dots with a CSS colour variable (follows dark/light mode)
      const tint = canvas.dataset.ink ? getComputedStyle(canvas).getPropertyValue('--' + canvas.dataset.ink).trim() : '';
      const limit = H * (1 - progress);
      for (const [x, y, v] of dots) {
        if (y < limit) continue;
        if (tint) { ctx.fillStyle = tint; ctx.globalAlpha = .35 + v * .6; } else ctx.fillStyle = `rgba(${ink},${.35 + v * .6})`;
        const s = Math.max(1, cell * (.28 + v * .26));
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    };
    if (reduce || canvas.dataset.revealed) return draw(1);
    canvas.dataset.revealed = '1';
    const t0 = performance.now(), dur = 1400;
    const step = (now) => { const p = Math.min(1, (now - t0) / dur); draw(1 - Math.pow(1 - p, 3)); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  window.WXArt = { render: render }; // for canvases added later
  function init() {
    const all = [...document.querySelectorAll('canvas[data-scene]')];
    all.forEach(render);
    let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(() => all.forEach(render), 150); });
    // A canvas inside a hidden view has no size yet: draw it the first time it gets one.
    if (window.ResizeObserver) {
      const seen = new WeakMap();
      const ro = new ResizeObserver(entries => entries.forEach(e => {
        const c = e.target, w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height), k = w + 'x' + h;
        if (w && h && seen.get(c) !== k) { const first = !seen.has(c); seen.set(c, k); if (first || !c.dataset.revealed) render(c); }
      }));
      all.forEach(c => ro.observe(c));
    }
    addEventListener('wx-theme', () => all.forEach(render));
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();
