// Hand-drawn isometric block scenes for the home hero ("island") and the shop banner ("crate").
// Each scene is built from a small voxel map and drawn as inline SVG: inked outlines with a slight wobble,
// flat shaded faces, and a few blocks still left as blueprint linework (the world is being built).
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const A = 24; // half the width of a block on screen
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // [top, left (+y, faces the viewer's left), right (+x, darker)]
  const MAT = {
    grass: ['#62dc92', '#9a6a45', '#7e5536'], dirt: ['#a8754d', '#93633f', '#7a5234'],
    stone: ['#a5afba', '#8d98a4', '#737e8a'], ore: ['#a5afba', '#8d98a4', '#737e8a'],
    plank: ['#dba66a', '#c28c53', '#a07041'], log: ['#c99a64', '#8f5d37', '#744a2b'],
    leaf: ['#43c980', '#33a96a', '#278a55'], water: ['#5fc2ff', '#3d9fe8', '#2f85c9'],
    gem: ['#8ff3ff', '#47d3ea', '#25a9c4'], hollow: ['#7a5232', '#6a4629', '#5a3b22']
  };

  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  // Same screen point -> same wobble, so faces that share an edge still meet.
  function wob(x, y) {
    const k = Math.round(x * 4) * 73856093 ^ Math.round(y * 4) * 19349663;
    const r = rng(k);
    return [x + (r() - .5) * 1.1, y + (r() - .5) * 1.1];
  }
  let box = null; // drawing bounds, collected while a scene is drawn
const P = (x, y, z) => {
    const p = [(x - y) * A, (x + y) * A / 2 - z * A];
    if (box) { box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]); }
    return p;
  };
  const pts = (list, w = true) => list.map(([x, y]) => (w ? wob(x, y) : [x, y]).map(n => n.toFixed(1)).join(',')).join(' ');
  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // Corner points of the three visible faces of a cube at (x,y,z) with size s.
  function faces(x, y, z, s = 1) {
    const q = (a, b, c) => P(x + a * s, y + b * s, z + c * s);
    return {
      top: [q(0, 0, 1), q(1, 0, 1), q(1, 1, 1), q(0, 1, 1)],
      left: [q(0, 1, 1), q(1, 1, 1), q(1, 1, 0), q(0, 1, 0)],
      right: [q(1, 0, 1), q(1, 1, 1), q(1, 1, 0), q(1, 0, 0)]
    };
  }
  const lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];

  // A solid block. show = which faces are not hidden by neighbours.
  function block(g, x, y, z, mat, show = { top: 1, left: 1, right: 1 }, s = 1, r = Math.random) {
    const f = faces(x, y, z, s), [ct, cl, cr] = MAT[mat];
    const grp = el('g', { class: 'vx-b' }, g);
    const face = (name, fill) => show[name] && el('polygon', { points: pts(f[name]), fill, class: 'vx-f' }, grp);
    face('top', ct); face('left', cl); face('right', cr);
    // details drawn inside the faces
    for (const side of ['left', 'right']) {
      if (!show[side]) continue;
      const [a, b, c, d] = f[side];
      if (mat === 'grass') { // grass lip hanging over the dirt
        const t = .3, wave = [a, b, lerp(b, c, t * .9), lerp(lerp(a, b, .66), lerp(d, c, .66), t * 1.25), lerp(lerp(a, b, .33), lerp(d, c, .33), t * .8), lerp(a, d, t * 1.1)];
        el('polygon', { points: pts(wave), fill: side === 'left' ? '#4fc47e' : '#3fa86a', class: 'vx-lip' }, grp);
      }
      if (mat === 'plank') el('polyline', { points: pts([lerp(a, d, .5), lerp(b, c, .5)]), class: 'vx-line' }, grp);
      if (mat === 'log') el('polyline', { points: pts([lerp(a, b, .35), lerp(d, c, .35)], false), class: 'vx-line soft' }, grp);
    }
    // specks: dirt/stone grain, ore crystals, leaf clumps, water ripples
    const speck = (face, n, fill, size) => {
      const [a, b, , d] = f[face];
      for (let i = 0; i < n; i++) {
        const u = .18 + r() * .64, v = .2 + r() * .62, o = [a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v];
        const z2 = size * s;
        el('polygon', { points: pts([[o[0], o[1] - z2 / 2], [o[0] + z2, o[1]], [o[0], o[1] + z2 / 2], [o[0] - z2, o[1]]], false), fill }, grp);
      }
    };
    if (mat === 'grass' && show.top) speck('top', 3, '#3fb873', 2.6);
    if ((mat === 'dirt' || mat === 'grass') && show.left) speck('left', 2, '#7d5334', 2);
    if (mat === 'stone') { show.left && speck('left', 2, '#7a8591', 2.4); show.right && speck('right', 1, '#626c77', 2.4); }
    if (mat === 'ore') { show.left && speck('left', 3, '#6ff0ff', 3); show.right && speck('right', 2, '#3fc6de', 3); }
    if (mat === 'leaf') { show.top && speck('top', 3, '#2f9e60', 3); show.left && speck('left', 2, '#257f4c', 2.6); }
    if (mat === 'log' && show.top) { const c = lerp(f.top[0], f.top[2], .5); el('ellipse', { cx: c[0], cy: c[1], rx: A * .45 * s, ry: A * .22 * s, class: 'vx-ring' }, grp); }
    if (mat === 'water' && show.top) { const [a, b, c, d] = f.top; el('polyline', { points: pts([lerp(a, d, .4), lerp(b, c, .4)], false), class: 'vx-ripple' }, grp); }
    return grp;
  }
  // A blueprint block: dashed outline with a pale fill, every edge drawn (back ones fainter).
  function ghost(g, x, y, z, s = 1, cls = '') {
    const q = (a, b, c) => P(x + a * s, y + b * s, z + c * s);
    const grp = el('g', { class: 'vx-ghost ' + cls }, g);
    el('polyline', { points: pts([q(0, 0, 0), q(0, 0, 1)], false) + ' ' + pts([q(0, 0, 0), q(1, 0, 0)], false), class: 'vx-gb' }, grp);
    el('polyline', { points: pts([q(0, 1, 0), q(0, 0, 0)], false), class: 'vx-gb' }, grp);
    const f = faces(x, y, z, s);
    for (const k of ['top', 'left', 'right']) el('polygon', { points: pts(f[k], false), class: 'vx-gf' }, grp);
    return grp;
  }

  // ---------- scenes ----------
  function island() {
    const r = rng(7), V = new Map(), ghosts = [];
    const key = (x, y, z) => x + ',' + y + ',' + z;
    const put = (x, y, z, m) => V.set(key(x, y, z), { x, y, z, m });
    const top = ['..####...', '.#######.', '#########', '#########', '#########', '.########', '.#######.', '..WW###..'];
    const has = (layer, x, y) => layer[y] && layer[y][x] && layer[y][x] !== '.';
    let layer = top;
    top.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') put(x, y, 4, 'grass'); if (c === 'W') put(x, y, 4, 'water'); }));
    top.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') put(x, y, 3, 'dirt'); }));
    // each layer below keeps the cells whose neighbours are all above it (plus a little randomness)
    for (const [z, mat] of [[2, 'dirt'], [1, 'stone'], [0, 'stone'], [-1, 'stone'], [-2, 'stone']]) {
      layer = layer.map((row, y) => [...row].map((c, x) => has(layer, x, y) && has(layer, x - 1, y) && has(layer, x + 1, y) && has(layer, x, y - 1) && has(layer, x, y + 1) || (has(layer, x, y) && z > 0 && r() < .35) ? '#' : '.').join(''));
      layer.forEach((row, y) => [...row].forEach((c, x) => { if (c === '#') put(x, y, z, mat === 'stone' && r() < .14 ? 'ore' : mat); }));
    }
    // tree
    for (let z = 5; z <= 6; z++) put(2, 2, z, 'log');
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!(dx === 1 && dy === 1)) put(2 + dx, 2 + dy, 7, 'leaf');
      if (!(dx && dy)) put(2 + dx, 2 + dy, 8, 'leaf');
    }
    // the house being built: 3x3 walls of planks, the door left open; upper course and roof still blueprint
    for (let x = 5; x <= 7; x++) for (let y = 2; y <= 4; y++) {
      const wall = x === 5 || x === 7 || y === 2 || y === 4;
      if (wall && !(x === 6 && y === 4)) put(x, y, 5, 'plank');
      if (wall && (y === 2 || x === 5)) put(x, y, 6, 'plank');
      else if (wall && !(x === 6 && y === 4)) ghosts.push([x, y, 6]);
      ghosts.push([x, y, 7]);
    }
    return { V, ghosts, key, extra: 'island' };
  }
  function crate() {
    const V = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
    // 4x4 crate, two blocks tall: log posts at the corners, plank walls, hollow inside
    for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 2; z++) {
      const edge = x === 0 || x === 3 || y === 0 || y === 3, corner = (x === 0 || x === 3) && (y === 0 || y === 3);
      if (z === 1 && !edge) continue;
      V.set(key(x, y, z), { x, y, z, m: corner ? 'log' : edge ? 'plank' : 'hollow' });
    }
    return { V, ghosts: [], key, extra: 'crate' };
  }

  function render(host) {
    const kind = host.dataset.voxel;
    const scene = kind === 'crate' ? crate() : island();
    box = [Infinity, Infinity, -Infinity, -Infinity];
    const { V, key } = scene;
    const svg = el('svg', { class: 'vx vx-' + kind, role: 'img', 'aria-hidden': 'true', preserveAspectRatio: 'xMidYMid meet' });
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'vxgrid-' + kind, width: A * 2, height: A, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: `M0 ${A / 2} L${A} 0 L${A * 2} ${A / 2} L${A} ${A} Z`, class: 'vx-grid' }, pat);
    const rg = el('radialGradient', { id: 'vxfade-' + kind }, defs);
    el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '1' }, rg); el('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '0' }, rg);
    const mask = el('mask', { id: 'vxmask-' + kind }, defs);
    const bg = el('rect', {}, svg), bgMask = el('ellipse', { fill: `url(#vxfade-${kind})` }, mask);
    bg.setAttribute('fill', `url(#vxgrid-${kind})`); bg.setAttribute('mask', `url(#vxmask-${kind})`);
    const world = el('g', { class: 'vx-world' }, svg);
    const shadow = el('ellipse', { class: 'vx-shadow' }, world);
    const body = el('g', { class: 'vx-body' }, world);

    const list = [...V.values()].sort((a, b) => (a.x + a.y + a.z) - (b.x + b.y + b.z) || a.z - b.z);
    const r = rng(kind === 'crate' ? 11 : 3);
    const minZ = Math.min(...list.map(v => v.z));
    for (const v of list) {
      const show = { top: !V.has(key(v.x, v.y, v.z + 1)), left: !V.has(key(v.x, v.y + 1, v.z)), right: !V.has(key(v.x + 1, v.y, v.z)) };
      if (!show.top && !show.left && !show.right) continue;
      const gEl = block(body, v.x, v.y, v.z, v.m, show, 1, r);
      gEl.style.setProperty('--d', ((v.z - minZ) * 70 + (v.x + v.y) * 12) + 'ms');
    }
    // the parts still to be built
    const gl = el('g', { class: 'vx-plan' }, world);
    scene.ghosts.forEach(([x, y, z], i) => ghost(gl, x, y, z).style.setProperty('--d', (900 + i * 30) + 'ms'));

    if (kind === 'island') {
      // waterfall off the front edge of the pond, falling past the island
      const fall = el('g', { class: 'vx-fall' }, world);
      const a = P(2.15, 8, 4.85), b = P(3.85, 8, 4.85), c = P(3.85, 8, -2.6), d = P(2.15, 8, -2.6);
      const fg = el('linearGradient', { id: 'vxfall', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
      el('stop', { offset: '0', 'stop-color': '#5fc2ff', 'stop-opacity': '.95' }, fg); el('stop', { offset: '.75', 'stop-color': '#5fc2ff', 'stop-opacity': '.7' }, fg); el('stop', { offset: '1', 'stop-color': '#5fc2ff', 'stop-opacity': '0' }, fg);
      el('polygon', { points: pts([a, b, c, d], false), class: 'vx-fall-body', fill: 'url(#vxfall)' }, fall);
      const sp = lerp(d, c, .5);
      for (const [dx, dy, rr] of [[-14, -2, 5], [10, 2, 4], [0, 6, 3]]) el('circle', { cx: sp[0] + dx, cy: sp[1] + dy - 8, r: rr, class: 'vx-mist' }, fall);
      for (const t of [.25, .5, .75]) el('line', { x1: lerp(a, b, t)[0], y1: lerp(a, b, t)[1], x2: lerp(d, c, t)[0], y2: lerp(d, c, t)[1], class: 'vx-fall-line', style: `animation-delay:${-t * 1.6}s` }, fall);
      // the next block, hovering over its spot with a drop line
      const hover = el('g', { class: 'vx-hover' }, world);
      const s0 = P(7.5, 4.5, 8), s1 = P(7.5, 4.5, 10.2);
      el('line', { x1: s0[0], y1: s0[1], x2: s1[0], y2: s1[1], class: 'vx-drop' }, world);
      block(hover, 7, 4, 10.4, 'plank').style.setProperty('--d', '1500ms');
      for (const [dx, dy, sz] of [[-30, -6, 3], [34, 10, 2.4], [-14, 26, 2]]) {
        const c0 = P(7.5, 4.5, 11.2);
        el('path', { d: `M${c0[0] + dx} ${c0[1] + dy - sz * 2}l${sz * .6} ${sz * 1.4} ${sz * 1.4} ${sz * .6} -${sz * 1.4} ${sz * .6} -${sz * .6} ${sz * 1.4} -${sz * .6} -${sz * 1.4} -${sz * 1.4} -${sz * .6} ${sz * 1.4} -${sz * .6}z`, class: 'vx-spark' }, hover);
      }
    } else {
      // add-ons rising out of the crate
      const items = el('g', { class: 'vx-items' }, world);
      const it = (cls, delay) => { const g = el('g', { class: 'vx-item ' + cls }, items); g.style.animationDelay = delay; return g; };
      block(it('i1', '0s'), 1.5, 1.5, 2.5, 'grass', undefined, 1, rng(4));
      const gem = it('i2', '-1.2s'), gc = P(3.6, .6, 4.6), h = A * 1.35;
      el('polygon', { points: pts([[gc[0], gc[1] - h], [gc[0] + h * .6, gc[1]], [gc[0], gc[1] + h * .9], [gc[0] - h * .6, gc[1]]]), fill: MAT.gem[1], class: 'vx-f' }, gem);
      el('polygon', { points: pts([[gc[0], gc[1] - h], [gc[0] + h * .6, gc[1]], [gc[0], gc[1] + h * .9]]), fill: MAT.gem[2], class: 'vx-f' }, gem);
      el('polyline', { points: pts([[gc[0] - h * .6, gc[1]], [gc[0], gc[1] + h * .25], [gc[0] + h * .6, gc[1]]], false), class: 'vx-line soft' }, gem);
      const scroll = it('i3', '-2.4s'), sc = P(.2, 3.8, 3.6);
      el('rect', { x: sc[0] - 26, y: sc[1] - 15, width: 52, height: 30, rx: 3, fill: '#f3e2bf', class: 'vx-f', transform: `rotate(-14 ${sc[0]} ${sc[1]})` }, scroll);
      for (const dy of [-7, 0, 7]) el('line', { x1: sc[0] - 16, y1: sc[1] + dy, x2: sc[0] + (dy > 3 ? 4 : 16), y2: sc[1] + dy, class: 'vx-line soft', transform: `rotate(-14 ${sc[0]} ${sc[1]})` }, scroll);
      ghost(it('i4', '-3.1s'), .7, .7, 4.8, .75, 'small');
      for (const [x, y, z, sz] of [[.6, .4, 5, 3.2], [4, 3, 3.2, 2.6], [1.6, 3.6, 5.6, 2.2]]) {
        const c0 = P(x, y, z);
        el('path', { d: `M${c0[0]} ${c0[1] - sz * 2}l${sz * .6} ${sz * 1.4} ${sz * 1.4} ${sz * .6} -${sz * 1.4} ${sz * .6} -${sz * .6} ${sz * 1.4} -${sz * .6} -${sz * 1.4} -${sz * 1.4} -${sz * .6} ${sz * 1.4} -${sz * .6}z`, class: 'vx-spark' }, items);
      }
    }
    host.replaceChildren(svg);
    // fit the drawing, then size the background grid and the shadow to it
        const bb = { x: box[0], y: box[1], width: box[2] - box[0], height: box[3] - box[1] }; box = null;
    const small = host.clientHeight > 0 && host.clientHeight < 300, pad = A * (small ? .6 : kind === 'crate' ? 1.4 : 2);
    const vb = [bb.x - pad, bb.y - pad, bb.width + pad * 2, bb.height + pad * 2];
    svg.setAttribute('viewBox', vb.join(' '));
    for (const [k, v] of Object.entries({ x: vb[0] - vb[2], y: vb[1] - vb[3], width: vb[2] * 3, height: vb[3] * 3 })) bg.setAttribute(k, v);
    for (const [k, v] of Object.entries({ cx: bb.x + bb.width / 2, cy: bb.y + bb.height / 2, rx: vb[2] * .62, ry: vb[3] * .62 })) bgMask.setAttribute(k, v);
    const base = kind === 'crate' ? P(2, 2, 0) : P(4.5, 4.5, -2);
    shadow.setAttribute('cx', base[0]); shadow.setAttribute('cy', base[1] + A * (kind === 'crate' ? .9 : 1.8));
    shadow.setAttribute('rx', A * (kind === 'crate' ? 4.4 : 5)); shadow.setAttribute('ry', A * (kind === 'crate' ? 1.4 : 1.2));
    if (!reduce) requestAnimationFrame(() => svg.classList.add('vx-in'));
    else svg.classList.add('vx-in', 'vx-still');
  }

  const css = `
.vx{position:absolute;inset:0;width:100%;height:100%;overflow:visible;--vx-ink:#0a1a12;--vx-plan:var(--accent-2,#38bdf8)}
html[data-theme="light"] .vx{--vx-ink:#1d2b24}
.vx .vx-f,.vx .vx-lip{stroke:var(--vx-ink);stroke-width:1.6;stroke-linejoin:round}
.vx .vx-lip{stroke-width:0}
.vx .vx-line{fill:none;stroke:var(--vx-ink);stroke-width:1.2;stroke-linecap:round;opacity:.55}
.vx .vx-line.soft{opacity:.3}
.vx .vx-ring{fill:none;stroke:#8f5d37;stroke-width:1.3}
.vx .vx-ripple{fill:none;stroke:#d6f1ff;stroke-width:1.6;stroke-linecap:round;opacity:.8}
.vx .vx-grid{fill:none;stroke:var(--vx-plan);stroke-width:.7;opacity:.16}
html[data-theme="light"] .vx .vx-grid{opacity:.2}
.vx .vx-shadow{fill:var(--vx-plan);opacity:.12;filter:blur(14px)}
.vx .vx-gf{fill:color-mix(in srgb,var(--vx-plan) 9%,transparent);stroke:var(--vx-plan);stroke-width:1.4;stroke-dasharray:5 4;stroke-linejoin:round}
.vx .vx-gb{fill:none;stroke:var(--vx-plan);stroke-width:1;stroke-dasharray:3 4;opacity:.45}
.vx .vx-drop{stroke:var(--vx-plan);stroke-width:1.4;stroke-dasharray:2 5;stroke-linecap:round;opacity:.8}
.vx .vx-spark{fill:var(--accent,#3ee58f)}
.vx .vx-fall-body{stroke:none}
.vx .vx-mist{fill:#d6f1ff;opacity:.35}
.vx .vx-fall-line{stroke:#e6f7ff;stroke-width:1.6;stroke-linecap:round;stroke-dasharray:22 46;opacity:.55}
/* one entrance: blocks drop in layer by layer, then the blueprint draws itself */
.vx .vx-b,.vx .vx-ghost{opacity:0}
.vx.vx-in .vx-b{animation:vxDrop .55s cubic-bezier(.2,.8,.25,1.15) var(--d,0ms) both}
.vx.vx-in .vx-ghost{animation:vxFade .5s ease var(--d,0ms) both}
.vx.vx-in .vx-gf{animation:vxDash 1.4s linear infinite}
.vx.vx-in .vx-body,.vx.vx-in .vx-plan,.vx.vx-in .vx-fall{animation:vxBob 7s ease-in-out 1.6s infinite}
.vx.vx-in .vx-hover{animation:vxHover 3.2s ease-in-out infinite}
.vx.vx-in .vx-fall-line{animation:vxFall 1.6s linear infinite}
.vx.vx-in .vx-spark{animation:vxTwinkle 2.4s ease-in-out infinite}
.vx.vx-in .vx-spark:nth-of-type(2n){animation-delay:-1.1s}
.vx.vx-in .vx-item{animation:vxHover 3.6s ease-in-out infinite}
.vx.vx-in .vx-item .vx-b,.vx.vx-in .vx-item .vx-ghost{animation:vxFade .6s ease .9s both}
@keyframes vxDrop{from{opacity:0;transform:translateY(-22px)}to{opacity:1;transform:none}}
@keyframes vxFade{from{opacity:0}to{opacity:1}}
@keyframes vxDash{to{stroke-dashoffset:-18}}
@keyframes vxBob{0%,100%{transform:none}50%{transform:translateY(-6px)}}
@keyframes vxHover{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes vxFall{from{stroke-dashoffset:68}to{stroke-dashoffset:0}}
@keyframes vxTwinkle{0%,100%{opacity:.25;transform-box:fill-box;transform-origin:center;transform:scale(.7)}50%{opacity:1;transform-box:fill-box;transform-origin:center;transform:scale(1)}}
.vx.vx-still .vx-b,.vx.vx-still .vx-ghost{opacity:1;animation:none!important}
.vx.vx-still *{animation:none!important}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const run = () => document.querySelectorAll('[data-voxel]').forEach(h => { try { render(h); } catch (e) { console.error('voxel art:', e); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
