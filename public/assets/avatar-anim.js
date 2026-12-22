/* Moving profile pictures, made entirely in the browser: a GIF, animated WebP/PNG or a short video goes in,
   a small square loop comes out (animated WebP, or GIF where the browser cannot write WebP, such as Safari). */
(function () {
  var SIDE = 256, SECONDS = 6, FPS = 15, GOAL = 1.5e6, LIMIT = 2.9e6;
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
  /* ---------- video: stepped through frame by frame ---------- */
  function seek(v, t) {
    return new Promise(function (ok, no) {
      var to = setTimeout(function () { done(); no(fail('อ่านวิดีโอนี้ไม่ได้ ลองไฟล์ MP4')); }, 8000);
      function done() { clearTimeout(to); v.removeEventListener('seeked', on); }
      function on() { done(); var once = setTimeout(ok, 40); requestAnimationFrame(function () { clearTimeout(once); ok(); }); }
      v.addEventListener('seeked', on); v.currentTime = t;
    });
  }
  async function* videoFrames(v, from, secs) {
    v.pause();
    for (var i = 0, n = Math.max(1, Math.floor(secs * FPS)); i < n; i++) { await seek(v, from + i / FPS + 0.001); yield { pic: v, ms: 1000 / FPS }; }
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
  async function webp(frames, side, q, alive) {
    var cv = document.createElement('canvas'); cv.width = cv.height = side; var cx = cv.getContext('2d'), out = [];
    var head = new Uint8Array(10); head[0] = 0x12; u24(head, 4, side - 1); u24(head, 7, side - 1);
    out.push(chunk('VP8X', [head]), chunk('ANIM', [new Uint8Array(6)]));
    for (var f of frames) {
      alive(); cx.putImageData(f.im, 0, 0);
      var bl = await new Promise(function (r) { cv.toBlob(r, 'image/webp', q); });
      if (!bl || bl.type !== 'image/webp') return null;
      var b = new Uint8Array(await bl.arrayBuffer()), v = new DataView(b.buffer), p = 12, keep = [];
      while (p + 8 <= b.length) { var n = v.getUint32(p + 4, true), z = p + 8 + n + (n & 1); if (/^(VP8 |VP8L|ALPH)$/.test(str(b, p, p + 4))) keep.push(b.subarray(p, z)); p = z; }
      var h = new Uint8Array(16); u24(h, 6, side - 1); u24(h, 9, side - 1); u24(h, 12, Math.round(f.ms)); h[15] = 2;
      out.push(chunk('ANMF', [h].concat(keep)));
    }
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
  async function gif(frames, side, alive) {
    var parts = [new Uint8Array([71, 73, 70, 56, 57, 97, side & 255, side >> 8, side & 255, side >> 8, 0x70, 0, 0, 0x21, 0xff, 11, 78, 69, 84, 83, 67, 65, 80, 69, 50, 46, 48, 3, 1, 0, 0, 0])];
    var N = side * side, holes = frames.some(function (f) { for (var i = 3; i < N * 4; i += 4) if (f.im.data[i] < 128) return true; return false; });
    var shown = null, debt = 0;
    for (var f of frames) {
      alive(); await rest();
      var px = f.im.data, use = new Uint8Array(N), any = false, i, k;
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
    }
    parts.push(new Uint8Array([0x3b]));
    return new Blob(parts, { type: 'image/gif' });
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
    var secs = SECONDS, src;
    if (o.kind === 'video') { secs = Math.min(SECONDS, Math.max(0.1, (o.video.duration || SECONDS) - o.from)); src = videoFrames(o.video, o.from, secs); }
    else src = o.kind === 'gif' ? gifFrames(o.file) : codecFrames(o.file, 'image/' + o.kind);
    var cv = document.createElement('canvas'); cv.width = cv.height = SIDE;
    var cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high';
    var fr = [], total = 0, min = 1000 / FPS - 8;
    for await (var f of src) {
      alive(); var last = fr[fr.length - 1];
      if (last && last.ms < min) last.ms += f.ms;
      else {
        cx.clearRect(0, 0, SIDE, SIDE); cx.drawImage(f.pic, o.crop.x, o.crop.y, o.crop.s, o.crop.s, 0, 0, SIDE, SIDE);
        fr.push({ im: cx.getImageData(0, 0, SIDE, SIDE), ms: f.ms });
      }
      total += f.ms; if (o.step) o.step(Math.min(0.7, total / (secs * 1000) * 0.7));
      if (total >= secs * 1000 - 1) break;
      await rest();
    }
    if (!fr.length) throw fail('ไฟล์นี้เสียหรืออ่านไม่ได้');
    if (o.step) o.step(0.75);
    var out = null;
    if (o.format !== 'gif') {
      out = await webp(fr, SIDE, 0.85, alive);
      if (out && out.size > GOAL) out = await webp(fr, SIDE, 0.6, alive);
      if (out && out.size > GOAL) out = await webp(thin(fr), SIDE, 0.6, alive);
    }
    if (!out) {
      out = await gif(fr, SIDE, alive);
      if (out.size > LIMIT) out = await gif(fr = thin(fr), SIDE, alive);
      if (out.size > LIMIT) out = await gif(fr = shrink(fr, SIDE, 160), 160, alive);
      if (out.size > LIMIT) out = await gif(thin(fr), 160, alive);
    }
    if (out.size > LIMIT) throw fail('ภาพนี้รายละเอียดเยอะเกินไป ลองคลิปที่สั้นลง');
    if (o.step) o.step(1);
    return out;
  }
  window.WXAnim = { kind: kind, make: make, SECONDS: SECONDS, can: function (k) { return k === 'gif' || k === 'video' || 'ImageDecoder' in window; } };
})();
