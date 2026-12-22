/* Moving profile pictures, made entirely in the browser: a GIF, animated WebP/PNG or a short video goes in,
   a small square loop comes out (animated WebP, or GIF where the browser cannot write WebP, such as Safari). */
(function () {
  var SIDE = 256, SECONDS = 10, FPS = 30, GOAL = 2.4e6, LIMIT = 2.9e6;
  var rest = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
  var str = function (b, a, z) { return String.fromCharCode.apply(null, b.subarray(a, z)); };
  function fail(m) { var e = new Error(m); e.friendly = true; return e; }

  // What the file really is, from its bytes: 'gif' | 'webp' | 'png' (moving ones only) | 'video' | 'still'
  async function kind(file) {
    var b = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
    if (/^GIF8[79]a$/.test(str(b, 0, 6))) return 'gif';
    if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WEBP') return str(b, 12, 16) === 'VP8X' && (b[20] & 2) ? 'webp' : 'still';
    if (str(b, 1, 4) === 'PNG') {
      var v = new DataView(b.buffer), p = 8;
      while (p + 8 <= b.length) { var t = str(b, p + 4, p + 8); if (t === 'acTL') return 'png'; if (t === 'IDAT') break; p += 12 + v.getUint32(p); }
      return 'still';
    }
    if (str(b, 4, 8) === 'ftyp' && !/^(avi|hei|hev|mif|msf)/.test(str(b, 8, 12))) return 'video';
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video';
    return /^video\//.test(file.type) ? 'video' : 'still';
  }

  /* ---------- reading a GIF ---------- */
  function lzwRead(src, min, total) {
    var out = new Uint8Array(total), pre = new Int16Array(4096), suf = new Uint8Array(4096), stack = new Uint8Array(4097);
    var clear = 1 << min, end = clear + 1, size = min + 1, next = end + 1, old = -1, first = 0, bits = 0, n = 0, p = 0, o = 0, sp = 0;
    for (var i = 0; i < clear; i++) suf[i] = i;
    while (o < total) {
      while (n < size) { if (p >= src.length) return out; bits |= src[p++] << n; n += 8; }
      var code = bits & ((1 << size) - 1); bits >>>= size; n -= size;
      if (code === clear) { size = min + 1; next = end + 1; old = -1; continue; }
      if (code === end) break;
      if (old < 0) { if (code >= clear) break; out[o++] = first = suf[code]; old = code; continue; }
      if (code > next) break;
      var c = code;
      if (code === next) { stack[sp++] = first; c = old; }
      while (c >= clear) { stack[sp++] = suf[c]; c = pre[c]; }
      first = suf[c]; stack[sp++] = first;
      while (sp && o < total) out[o++] = stack[--sp];
      sp = 0;
      if (next < 4096) { pre[next] = old; suf[next] = first; next++; if (next === (1 << size) && size < 12) size++; }
      old = code;
    }
    return out;
  }
  async function* gifFrames(file) {
    var b = new Uint8Array(await file.arrayBuffer()), u16 = function (i) { return b[i] | b[i + 1] << 8; };
    var W = u16(6), H = u16(8), p = 13, gct = null;
    if (!W || !H || W * H > 9e6) throw fail('GIF นี้ขนาดภาพใหญ่เกินไป');
    if (b[10] & 128) { var g = 3 << ((b[10] & 7) + 1); gct = b.subarray(p, p + g); p += g; }
    var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    var cx = cv.getContext('2d', { willReadFrequently: true }), im = new ImageData(W, H), px = im.data, wait = 100, tr = -1, disp = 0;
    while (p < b.length) {
      var t = b[p++];
      if (t === 0x3b) return;
      if (t === 0x21) {
        if (b[p] === 0xf9) { disp = b[p + 2] >> 2 & 7; wait = u16(p + 3) * 10; if (wait < 20) wait = 100; tr = b[p + 2] & 1 ? b[p + 5] : -1; }
        p++; while (p < b.length && b[p]) p += b[p] + 1; p++; continue;
      }
      if (t !== 0x2c) return;
      var X = u16(p), Y = u16(p + 2), w = u16(p + 4), h = u16(p + 6), f = b[p + 8], pal = gct; p += 9;
      if (w * h > 9e6) throw fail('GIF นี้ขนาดภาพใหญ่เกินไป');
      if (f & 128) { var l = 3 << ((f & 7) + 1); pal = b.subarray(p, p + l); p += l; }
      var min = b[p++], parts = [], len = 0;
      while (p < b.length && b[p]) { parts.push(b.subarray(p + 1, p + 1 + b[p])); len += b[p]; p += b[p] + 1; } p++;
      if (!pal || min < 1 || min > 11) throw fail('ไฟล์ GIF นี้เสียหรืออ่านไม่ได้');
      var data = new Uint8Array(len), q = 0; parts.forEach(function (s) { data.set(s, q); q += s.length; });
      var ix = lzwRead(data, min, w * h), keep = disp === 3 ? px.slice() : null, row = 0;
      var pass = f & 64 ? [[0, 8], [4, 8], [2, 4], [1, 2]] : [[0, 1]];
      pass.forEach(function (s) {
        for (var y = s[0]; y < h; y += s[1], row++) {
          if (Y + y >= H) continue;
          for (var x = 0; x < w && X + x < W; x++) {
            var c = ix[row * w + x]; if (c === tr) continue;
            var d = ((Y + y) * W + X + x) * 4; px[d] = pal[c * 3]; px[d + 1] = pal[c * 3 + 1]; px[d + 2] = pal[c * 3 + 2]; px[d + 3] = 255;
          }
        }
      });
      cx.putImageData(im, 0, 0);
      yield { pic: cv, ms: wait };
      if (disp === 2) for (var yy = Y; yy < Math.min(H, Y + h); yy++) px.fill(0, (yy * W + X) * 4, (yy * W + Math.min(W, X + w)) * 4);
      else if (keep) px.set(keep);
      wait = 100; tr = -1; disp = 0;
    }
  }
  /* ---------- animated WebP and PNG ---------- */
  async function* codecFrames(file, type) {
    var d = new ImageDecoder({ data: await file.arrayBuffer(), type: type });
    try {
      await d.tracks.ready;
      for (var i = 0, n = d.tracks.selectedTrack.frameCount; i < n; i++) {
        var im = (await d.decode({ frameIndex: i })).image;
        try { yield { pic: im, ms: (im.duration || 100000) / 1000 }; } finally { im.close(); }
      }
    } finally { d.close(); }
  }
  /* ---------- video ---------- */
  function seek(v, t) {
    return new Promise(function (ok, no) {
      var to = setTimeout(function () { done(); no(fail('อ่านวิดีโอนี้ไม่ได้ ลองไฟล์ MP4')); }, 8000);
      function done() { clearTimeout(to); v.removeEventListener('seeked', on); }
      function on() { done(); var once = setTimeout(ok, 40); requestAnimationFrame(function () { clearTimeout(once); ok(); }); }
      v.addEventListener('seeked', on); v.currentTime = t;
    });
  }
  // Jumping to each picture is slow, so the clip is played fast and pictures are taken as they go by.
  // It slows down when the device cannot keep up. grab(slot) takes the picture; returns the smallest step between pictures.
  function sweep(v, from, n, have, grab, alive) {
    return new Promise(function (ok, no) { // as fast as a 60 Hz screen can show every picture we want
      var TOP = 57 / FPS, rate = TOP, last = 0, seen = 0, lost = 0, tiny = 1, prev = null, dog, over = false;
      function end(e) { if (over) return; over = true; clearTimeout(dog); v.removeEventListener('ended', end); v.pause(); try { v.playbackRate = 1; } catch (x) {} e instanceof Error ? no(e) : ok(tiny); }
      function wake() { clearTimeout(dog); dog = setTimeout(end, 2500); } // stuck, or the tab is hidden: the rest is fetched by seeking
      function speed(r) { rate = r; try { v.playbackRate = r; } catch (x) { if (r > 2) speed(2); } }
      function on(_, m) {
        if (over) return;
        try {
          alive(); wake();
          var t = m.mediaTime - from, i = Math.round(t * FPS);
          if (prev !== null && m.mediaTime > prev) tiny = Math.min(tiny, m.mediaTime - prev);
          prev = m.mediaTime;
          if (i >= 0 && i < n && !have[i]) {
            grab(i); seen++; lost += Math.max(0, i - last - 1); last = i;
            if (seen >= 8) { if (lost > 2 && rate > 1) speed(Math.max(1, rate * 0.75)); else if (!lost && rate < TOP) speed(Math.min(TOP, rate * 1.25)); seen = lost = 0; }
          }
          if (i >= n - 1) return end();
          v.requestVideoFrameCallback(on);
        } catch (e) { end(e); }
      }
      v.addEventListener('ended', end); wake(); v.requestVideoFrameCallback(on); speed(rate);
      var pl = v.play(); if (pl) pl.catch(function () { end(); });
    });
  }
  async function videoPictures(v, from, secs, take, alive, step) {
    var n = Math.max(1, Math.floor(secs * FPS)), have = new Array(n), got = 0, tiny = 0, loop = v.loop, i, k;
    var grab = function (i) { have[i] = take(v); step(++got / n); };
    v.pause(); v.loop = false;
    try {
      await seek(v, from + 0.001); grab(0);
      if (v.requestVideoFrameCallback && n > 3) tiny = await sweep(v, from, n, have, grab, alive);
      var holes = [];
      for (i = 1; i < n; i++) if (!have[i]) {
        var a = i, z = i; while (!have[a]) a--; while (z < n && !have[z]) z++;
        if (tiny && z < n && (z - a) / FPS < tiny * 1.3) continue; // the clip itself has no picture there
        holes.push({ i: i, wide: z - a > 2 });
      }
      if (holes.length > n * 0.5) holes = holes.filter(function (h) { return h.i % 2 === 0; }); // seeking for nearly everything: half as many, or it takes too long
      else if (holes.length > n * 0.08) holes = holes.filter(function (h) { return h.wide; }); // one missing picture in a row is not seen
      for (k = 0; k < holes.length; k++) { alive(); await seek(v, from + holes[k].i / FPS + 0.001); grab(holes[k].i); }
    } finally { v.loop = loop; }
    var out = [];
    for (i = 0; i < n; i++) if (have[i]) out.push({ im: have[i], ms: 1000 / FPS }); else out[out.length - 1].ms += 1000 / FPS;
    return out;
  }

  /* ---------- writing animated WebP: the browser writes each picture, this puts them in one file ---------- */
  var u24 = function (a, o, v) { a[o] = v; a[o + 1] = v >> 8; a[o + 2] = v >> 16; };
  function chunk(id, parts) {
    var n = parts.reduce(function (s, p) { return s + p.length; }, 0), a = new Uint8Array(8 + n + (n & 1)), o = 8;
    for (var i = 0; i < 4; i++) a[i] = id.charCodeAt(i);
    new DataView(a.buffer).setUint32(4, n, true);
    parts.forEach(function (p) { a.set(p, o); o += p.length; });
    return a;
  }
  var canvas = function (side) { var c = document.createElement('canvas'); c.width = c.height = side; return c; };
  // the pictures are written several at a time; the browser does each on its own thread
  async function webpParts(frames, side, q, alive, step) {
    var out = new Array(frames.length), at = 0, done = 0, bad = false;
    await Promise.all([0, 1, 2, 3].map(async function () {
      var cv = canvas(side), cx = cv.getContext('2d');
      while (at < frames.length && !bad) {
        var i = at++; alive(); cx.putImageData(frames[i].im, 0, 0);
        var bl = await new Promise(function (r) { cv.toBlob(r, 'image/webp', q); });
        if (!bl || bl.type !== 'image/webp') { bad = true; return; }
        var b = new Uint8Array(await bl.arrayBuffer()), v = new DataView(b.buffer), p = 12, keep = [];
        while (p + 8 <= b.length) { var n = v.getUint32(p + 4, true), z = p + 8 + n + (n & 1); if (/^(VP8 |VP8L|ALPH)$/.test(str(b, p, p + 4))) keep.push(b.subarray(p, z)); p = z; }
        var h = new Uint8Array(16); u24(h, 6, side - 1); u24(h, 9, side - 1); u24(h, 12, Math.round(frames[i].ms)); h[15] = 2;
        out[i] = chunk('ANMF', [h].concat(keep)); if (step) step(++done / frames.length);
      }
    }));
    return bad ? null : out;
  }
  var weigh = function (parts) { return parts.reduce(function (s, p) { return s + p.length; }, 0); };
  async function webp(frames, side, q, alive, step) {
    var pics = await webpParts(frames, side, q, alive, step); if (!pics) return null;
    var head = new Uint8Array(10); head[0] = 0x12; u24(head, 4, side - 1); u24(head, 7, side - 1);
    var out = [chunk('VP8X', [head]), chunk('ANIM', [new Uint8Array(6)])].concat(pics);
    var body = out.reduce(function (s, p) { return s + p.length; }, 4), top = new Uint8Array(12);
    for (var i = 0; i < 4; i++) { top[i] = 'RIFF'.charCodeAt(i); top[8 + i] = 'WEBP'.charCodeAt(i); }
    new DataView(top.buffer).setUint32(4, body, true);
    return new Blob([top].concat(out), { type: 'image/webp' });
  }

  /* ---------- writing a GIF ---------- */
  function palette(px, use) { // median cut over 15-bit colours; returns the colours and a colour -> index table
    var hist = new Uint32Array(32768), cols = [], i;
    for (i = 0; i < use.length; i++) if (use[i]) { var k = i * 4; hist[(px[k] >> 3) << 10 | (px[k + 1] >> 3) << 5 | px[k + 2] >> 3]++; }
    for (i = 0; i < 32768; i++) if (hist[i]) cols.push(i);
    var ch = function (c, s) { return c >> s & 31; };
    var box = function (l) {
      var best = 0, sh = 0, n = 0;
      [10, 5, 0].forEach(function (s) { var a = 31, z = 0; l.forEach(function (c) { var v = ch(c, s); if (v < a) a = v; if (v > z) z = v; }); if (z - a > best) { best = z - a; sh = s; } });
      l.forEach(function (c) { n += hist[c]; });
      return { l: l, sh: sh, w: best * Math.sqrt(n) };
    };
    var bx = [box(cols)];
    while (bx.length < 255) {
      var m = 0; for (i = 1; i < bx.length; i++) if (bx[i].w > bx[m].w) m = i;
      var B = bx[m]; if (!B.w) break;
      B.l.sort(function (a, z) { return ch(a, B.sh) - ch(z, B.sh); });
      var half = 0, run = 0, cut = 0; B.l.forEach(function (c) { half += hist[c]; }); half /= 2;
      while (cut < B.l.length - 1 && (run += hist[B.l[cut]]) < half) cut++;
      cut = Math.max(1, Math.min(B.l.length - 1, cut));
      bx.splice(m, 1, box(B.l.slice(0, cut)), box(B.l.slice(cut)));
    }
    var pal = new Uint8Array(768), map = new Int16Array(32768).fill(-1), full = function (v) { return v << 3 | v >> 2; };
    bx.forEach(function (b, n) {
      var r = 0, g = 0, l = 0, t = 0;
      b.l.forEach(function (c) { var w = hist[c]; r += ch(c, 10) * w; g += ch(c, 5) * w; l += ch(c, 0) * w; t += w; map[c] = n; });
      if (t) { pal[n * 3] = full(Math.round(r / t)); pal[n * 3 + 1] = full(Math.round(g / t)); pal[n * 3 + 2] = full(Math.round(l / t)); }
    });
    return { pal: pal, map: map, n: bx.length };
  }
  function near(P, c) { // a dithered colour that was not in the picture itself: the closest one we have
    var r = c >> 10 << 3, g = (c >> 5 & 31) << 3, b = (c & 31) << 3, best = 1e9, at = 0;
    for (var i = 0; i < P.n; i++) { var x = P.pal[i * 3] - r, y = P.pal[i * 3 + 1] - g, z = P.pal[i * 3 + 2] - b, d = x * x + y * y + z * z; if (d < best) { best = d; at = i; } }
    return P.map[c] = at;
  }
  function lzwWrite(ix, out) {
    var dict = new Map(), size = 9, next = 258, bits = 0, n = 0, buf = [];
    var put = function (c) { bits |= c << n; n += size; while (n >= 8) { buf.push(bits & 255); bits >>>= 8; n -= 8; } };
    put(256); var cur = ix[0];
    for (var i = 1; i < ix.length; i++) {
      var k = cur << 8 | ix[i], hit = dict.get(k);
      if (hit !== undefined) { cur = hit; continue; }
      put(cur);
      if (next < 4096) { dict.set(k, next); if (next === 1 << size && size < 12) size++; next++; }
      else { put(256); dict.clear(); size = 9; next = 258; }
      cur = ix[i];
    }
    put(cur); put(257); if (n) buf.push(bits & 255);
    out.push(8); for (var p = 0; p < buf.length; p += 255) { var s = buf.slice(p, p + 255); out.push(s.length); for (var j = 0; j < s.length; j++) out.push(s[j]); }
    out.push(0);
  }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  // One run of pictures as GIF blocks. before: the picture shown just before this run, if any.
  function gifRun(frames, side, holes, before) {
    var parts = [], N = side * side, shown = before ? new Uint8ClampedArray(before) : null, debt = 0;
    frames.forEach(function (f) {
      var px = f.px, use = new Uint8Array(N), any = false, i, k;
      // only what changed is written, unless the picture has see-through parts
      for (i = 0, k = 0; i < N; i++, k += 4) {
        use[i] = px[k + 3] >= 128 && (holes || !shown || Math.abs(px[k] - shown[k]) + Math.abs(px[k + 1] - shown[k + 1]) + Math.abs(px[k + 2] - shown[k + 2]) > 14) ? 1 : 0;
        if (use[i]) any = true;
      }
      if (!shown) shown = new Uint8ClampedArray(px);
      var P = any ? palette(px, use) : { pal: new Uint8Array(768), map: new Int16Array(32768), n: 1 }, ix = new Uint8Array(N);
      for (i = 0, k = 0; i < N; i++, k += 4) {
        if (!use[i]) { ix[i] = 255; continue; }
        var d = BAYER[(i / side & 3) << 2 | i % side & 3] / 2 - 3.75, q = function (v) { v += d; return v < 0 ? 0 : v > 255 ? 31 : v >> 3; };
        var c = q(px[k]) << 10 | q(px[k + 1]) << 5 | q(px[k + 2]), m = P.map[c]; ix[i] = m < 0 ? near(P, c) : m;
        shown[k] = px[k]; shown[k + 1] = px[k + 1]; shown[k + 2] = px[k + 2];
      }
      var cs = Math.max(2, Math.round((f.ms + debt) / 10)); debt += f.ms - cs * 10;
      var o = [0x21, 0xf9, 4, (holes ? 2 : 1) << 2 | 1, cs & 255, cs >> 8, 255, 0, 0x2c, 0, 0, 0, 0, side & 255, side >> 8, side & 255, side >> 8, 0x87];
      parts.push(new Uint8Array(o), P.pal); var img = []; lzwWrite(ix, img); parts.push(new Uint8Array(img));
    });
    return parts;
  }
  if (typeof document === 'undefined') { // this same file, running as a worker
    self.onmessage = function (e) { var d = e.data; self.postMessage(gifRun(d.frames, d.side, d.holes, d.before)); };
    return;
  }
  var ME = document.currentScript && document.currentScript.src;
  function crew() {
    var n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)), w = [];
    try { while (ME && w.length < n) w.push(new Worker(ME)); } catch (e) {}
    return w;
  }
  async function gif(frames, side, alive, step) {
    var N = side * side, px = frames.map(function (f) { return { px: f.im.data, ms: f.ms }; }), out = [], at = 0, done = 0, size = 10, team = crew();
    var holes = px.some(function (f) { for (var i = 3; i < N * 4; i += 4) if (f.px[i] < 128) return true; return false; });
    async function run(w) {
      while (at < px.length) {
        alive(); var i = at; at += size;
        var job = { frames: px.slice(i, i + size), side: side, holes: holes, before: i && !holes ? px[i - 1].px : null };
        if (w) try {
          out[i] = await new Promise(function (ok, no) { w.onmessage = function (e) { ok(e.data); }; w.onerror = function (e) { e.preventDefault(); no(new Error('worker')); }; w.postMessage(job); });
        } catch (e) { w = null; }
        if (!w) { await rest(); out[i] = gifRun(job.frames, side, holes, job.before); }
        done += job.frames.length; if (step) step(done / px.length);
      }
    }
    try { await Promise.all((team.length ? team : [null]).map(run)); } finally { team.forEach(function (w) { w.terminate(); }); }
    var parts = [new Uint8Array([71, 73, 70, 56, 57, 97, side & 255, side >> 8, side & 255, side >> 8, 0x70, 0, 0, 0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0])];
    out.forEach(function (o) { parts = parts.concat(o); });
    parts.push(new Uint8Array([0x3b]));
    return new Blob(parts, { type: 'image/gif' });
  }
  // about how big the GIF would come out, from a few pictures spread over it
  function gifGuess(fr, side) {
    var n = Math.min(4, fr.length - 1), sum = 0; if (n < 1) return 0;
    for (var k = 0; k < n; k++) { var i = 1 + Math.floor((fr.length - 1) * (k + 0.5) / n); sum += weigh(gifRun([{ px: fr[i].im.data, ms: 100 }], side, false, fr[i - 1].im.data)); }
    return sum / n * fr.length;
  }
  // every other picture, each shown for as long as the pair was
  function thin(fr) { var o = []; for (var i = 0; i < fr.length; i += 2) o.push({ im: fr[i].im, ms: fr[i].ms + (fr[i + 1] ? fr[i + 1].ms : 0) }); return o; }
  function shrink(fr, from, to) {
    var a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = from; b.width = b.height = to;
    var x = a.getContext('2d'), y = b.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high';
    return fr.map(function (f) { x.putImageData(f.im, 0, 0); y.clearRect(0, 0, to, to); y.drawImage(a, 0, 0, to, to); return { im: y.getImageData(0, 0, to, to), ms: f.ms }; });
  }

  // o: { file, kind, video, from, crop: {x, y, s}, step(0..1), stopped() , format } -> Blob
  async function make(o) {
    var alive = function () { if (o.stopped && o.stopped()) throw Object.assign(new Error('stopped'), { stopped: true }); };
    var step = o.step || function () {}, secs = SECONDS, fr = [], total = 0, min = 26;
    var cv = canvas(SIDE), cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high';
    var take = function (pic) { cx.clearRect(0, 0, SIDE, SIDE); cx.drawImage(pic, o.crop.x, o.crop.y, o.crop.s, o.crop.s, 0, 0, SIDE, SIDE); return cx.getImageData(0, 0, SIDE, SIDE); };
    if (o.kind === 'video') {
      secs = Math.min(SECONDS, Math.max(0.1, (o.video.duration || SECONDS) - o.from));
      fr = await videoPictures(o.video, o.from, secs, take, alive, function (p) { step(p * 0.7); });
    } else {
      for await (var f of o.kind === 'gif' ? gifFrames(o.file) : codecFrames(o.file, 'image/' + o.kind)) {
        alive(); var last = fr[fr.length - 1];
        if (last && last.ms < min) last.ms += f.ms; else fr.push({ im: take(f.pic), ms: f.ms });
        total += f.ms; step(Math.min(0.7, total / (secs * 1000) * 0.7));
        if (total >= secs * 1000 - 1) break;
        await rest();
      }
    }
    if (!fr.length) throw fail('ไฟล์นี้เสียหรืออ่านไม่ได้');
    var late = function (p) { step(0.7 + p * 0.29); }, out = null, k, q = 0.85;
    // a few sample pictures tell how big the file will be, so it is normally written only once
    if (o.format !== 'gif') {
      var some = fr.filter(function (_, i) { return i % Math.ceil(fr.length / 8) === 0; }), t = await webpParts(some, SIDE, q, alive);
      if (t) {
        // smoothness first: the pictures get a little softer before any of them are dropped
        var qs = [0.85, 0.72, 0.58, 0.45], each = weigh(t) / some.length * fr.length;
        if (each > GOAL) for (k = 1; k < qs.length; k++) { q = qs[k]; if (weigh(await webpParts(some, SIDE, q, alive)) / some.length * fr.length <= GOAL) break; }
        out = await webp(fr, SIDE, q, alive, late);
        if (out && out.size > LIMIT) out = await webp(thin(fr), SIDE, 0.6, alive, late);
      }
    }
    if (!out) {
      var half = null, slow = function () { return half = half || thin(fr); };
      var ways = [function () { return [fr, SIDE]; }, function () { return [shrink(fr, SIDE, 192), 192]; }, function () { return [shrink(fr, SIDE, 160), 160]; },
        function () { return [slow(), SIDE]; }, function () { return [shrink(slow(), SIDE, 192), 192]; }, function () { return [shrink(slow(), SIDE, 160), 160]; }, function () { return [thin(shrink(slow(), SIDE, 160)), 160]; }];
      for (k = 0; k < ways.length; k++) {
        var w = ways[k](), end = k === ways.length - 1;
        if (!end && gifGuess(w[0], w[1]) > LIMIT * 1.05) continue;
        out = await gif(w[0], w[1], alive, late);
        if (out.size <= LIMIT) break;
      }
    }
    if (out.size > LIMIT) throw fail('ภาพนี้รายละเอียดเยอะเกินไป ลองคลิปที่สั้นลง');
    step(1);
    return out;
  }
  window.WXAnim = { kind: kind, make: make, SECONDS: SECONDS, can: function (k) { return k === 'gif' || k === 'video' || 'ImageDecoder' in window; } };
})();
