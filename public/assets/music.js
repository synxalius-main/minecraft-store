/* Worlex background music: original pieces played live by the browser (Web Audio, no audio files). Each track
   is a short score below: chords, bass, a scale the melody wanders over, and a beat. The wandering is worked
   out from the track itself, so a track sounds the same every time and can be sought. Off unless the visitor
   turns it on; once on, it stays on across pages and visits until they stop it, picking up where the last
   page left it. The player (assets/player.js) is drawn in Settings. Written for Worlex. */
(function () {
  if (window.WXMusic) return;
  // Inside the music's frame (see "one page stays open" below): the page above plays the music, so this page
  // only borrows its controls. Links to other sites leave the frame, since most refuse to load inside one.
  var host = null;
  try { if (window !== window.top && window.top.WXMusic && window.top.WXMusic.isShell) host = window.top.WXMusic; } catch (e) {}
  if (host) {
    window.WXMusic = host;
    addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || a.target) return;
      try { if (new URL(a.href, location.href).origin !== location.origin) a.target = '_top'; } catch (x) {}
    }, true);
    return;
  }
  var KEY = 'wx-music', VKEY = 'wx-music-vol';
  function get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, verb = null, bus = null, timer = 0, playing = false;
  var step = 0, nextAt = 0, SIXTEENTH = 0.2;
  var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  // spb: sixteenths in a bar, cb: bars per chord, notes are MIDI numbers. col: the player's colours for the track.
  var TRACKS = [
    { id: 'pine', th: 'เช้าในป่าสน', sub: 'โลไฟช้าๆ เปียโนไฟฟ้า', bpm: 74, spb: 16, cb: 2, bars: 60, tone: 5200, swing: 0.18, bed: 1,
      ch: [[51, 58, 62, 65, 70], [48, 55, 58, 62, 63], [44, 51, 55, 60, 62], [46, 53, 56, 60, 65]], bass: [39, 36, 32, 34], turn: 12,
      sc: [63, 65, 67, 70, 72, 75, 77, 79, 82], keys: [0, 7], lead: 'bell', dens: [0.55, 0.16], drum: { k: [0, 9], s: [4, 12], h: 2, v: 1 }, col: ['#d9825b', '#1f8f86', '#241722'] },
    { id: 'rain', th: 'ไฟเมืองหลังฝน', sub: 'ซินธ์นุ่มกับจังหวะเดินเล่น', bpm: 84, spb: 16, cb: 2, bars: 68, tone: 6800, swing: 0.1, bed: 0.6,
      ch: [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [50, 57, 60, 64, 65], [48, 55, 59, 62, 64]], bass: [41, 40, 38, 36], turn: 7,
      sc: [69, 72, 74, 76, 79, 81, 84], keys: [0], arp: 2, lead: 'bell', dens: [0.4, 0.1], drum: { k: [0, 8, 10], s: [4, 12], h: 2, v: 0.95 }, col: ['#8f6be0', '#2f7fd6', '#17142b'] },
    { id: 'lake', th: 'หมอกเหนือทะเลสาบ', sub: 'ลอยช้าๆ ไม่มีจังหวะกลอง', bpm: 58, spb: 16, cb: 2, bars: 48, tone: 4200, swing: 0, bed: 0.3,
      ch: [[50, 57, 61, 64, 66], [47, 54, 57, 62, 66], [43, 50, 54, 59, 62], [45, 52, 57, 59, 64]], bass: [38, 35, 31, 33], turn: 0,
      sc: [66, 69, 71, 74, 76, 78, 81], keys: [], pad: 1.5, lead: 'flute', dens: [0.42, 0], col: ['#5fb7c9', '#3a6f9e', '#0f1c28'] },
    { id: 'block', th: 'บล็อกลอยฟ้า', sub: 'กล่องดนตรีแปดบิต สดใส', bpm: 96, spb: 16, cb: 1, bars: 76, vol: 1.7, tone: 6000, swing: 0, bed: 0,
      ch: [[48, 55, 60, 64, 67], [47, 55, 59, 62, 67], [45, 52, 60, 64, 67], [41, 53, 57, 60, 64]], bass: [36, 35, 33, 41], turn: 0,
      sc: [67, 69, 72, 74, 76, 79, 81, 84], keys: [], arp: 2, pad: 0.7, lead: 'chip', dens: [0.6, 0.3], drum: { k: [0, 6, 8], s: [4, 12], h: 4, v: 0.7 }, col: ['#e6b04a', '#4fae5c', '#22200f'] },
    { id: 'waltz', th: 'วอลซ์ใต้แสงดาว', sub: 'สามจังหวะ กล่องดนตรีกับเปียโน', bpm: 88, spb: 12, cb: 2, bars: 96, vol: 1.2, tone: 5600, swing: 0, bed: 0.5,
      ch: [[52, 55, 59, 62, 66], [48, 55, 59, 62, 64], [43, 50, 55, 59, 66], [50, 54, 57, 62, 64]], bass: [40, 36, 31, 38], turn: 0,
      sc: [71, 74, 76, 78, 79, 81, 83, 86], keys: [4, 8], keyv: 0.55, lead: 'bell', dens: [0.6, 0.14], drum: { k: [0], s: [], h: 4, v: 0.55 }, col: ['#d6708f', '#6a5bc4', '#1f1426'] }
  ];
  var TKEY = 'wx-track', MKEY = 'wx-music-mode', EKEY = 'wx-music-eq';
  var cur = Math.max(0, TRACKS.findIndex(function (t) { return t.id === get(TKEY, 'pine'); })), T = TRACKS[cur];
  function sixteenth(t) { return 60 / t.bpm / 4; }
  function total(t) { return t.bars * t.spb; }
  SIXTEENTH = sixteenth(T);
  // the same number every time for the same track, step and purpose
  function rnd(s, k) { var x = Math.imul(s + 1, 374761393) ^ Math.imul(k + 7, 668265263) ^ Math.imul(T.bpm, 2246822519); x = Math.imul(x ^ (x >>> 13), 1274126177); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; }
  // the melody, written out for the whole track: a slow walk over the scale, more notes on strong beats, rests in between
  function write(t) {
    if (t.mel) return;
    var m = t.sc.length >> 1, out = {}, n = total(t);
    for (var s = t.spb * 4; s < n - t.spb * 2; s++) {
      var ib = s % t.spb, d = ib % 4 === 0 ? t.dens[0] : ib % 2 === 0 ? t.dens[1] : 0;
      if (Math.floor(s / t.spb) % 16 > 13) d *= 0.35; // it breathes at the end of a passage
      if (rnd(s, 1) >= d) continue;
      m = Math.max(0, Math.min(t.sc.length - 1, m + [-2, -1, -1, 0, 1, 1, 2][Math.floor(rnd(s, 2) * 7)]));
      out[s] = t.sc[m];
    }
    t.mel = out;
  }
  var MODES = ['all', 'one', 'shuffle'];
  function mode() { var m = get(MKEY, 'all'); return MODES.indexOf(m) < 0 ? 'all' : m; }
  var BANDS = [['lowshelf', 160], ['peaking', 480], ['peaking', 1700], ['highshelf', 3600]], eqs = [], ears = [];
  function eq() { var v = []; try { v = JSON.parse(get(EKEY, '[]')); } catch (e) {} return BANDS.map(function (b, i) { var x = Number(v && v[i]); return v && v[i] != null && isFinite(x) ? Math.max(0, Math.min(1, x)) : 0.5; }); }
  function vol() { var v = parseFloat(get(VKEY, '0.5')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5; }

  var dry = null, deck = null, tone = null, hush = null;
  function impulse(sec, decay) {
    var n = Math.round(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (var c = 0; c < 2; c++) { var d = b.getChannelData(c); for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  var noiseBuf = null;
  function noise() {
    if (noiseBuf) return noiseBuf;
    var n = ctx.sampleRate, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return (noiseBuf = b);
  }
  function setup() {
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0;
    // the visitor's four bands, each with an ear on it for the moving levels in the player
    var last = master, set = eq();
    eqs = BANDS.map(function (b, i) { var f = ctx.createBiquadFilter(); f.type = b[0]; f.frequency.value = b[1]; f.Q.value = 0.8; f.gain.value = (set[i] - 0.5) * 24; last.connect(f); last = f; return f; });
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    last.connect(comp); comp.connect(ctx.destination);
    ears = [90, 320, 900, 3000].map(function (hz, i) {
      var f = ctx.createBiquadFilter(), a = ctx.createAnalyser(); f.type = i === 3 ? 'highpass' : 'bandpass'; f.frequency.value = hz; f.Q.value = 0.9; a.fftSize = 512;
      last.connect(f); f.connect(a); return a;
    });
    verb = ctx.createConvolver(); verb.buffer = impulse(3.2, 2.6);
    var wet = ctx.createGain(); wet.gain.value = 0.32; var damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 5200; verb.connect(wet); wet.connect(damp); damp.connect(master);
    // the vinyl bed: quiet filtered hiss with the odd crackle
    var bed = ctx.createBufferSource(); bed.buffer = noise(); bed.loop = true;
    var bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2600; bf.Q.value = 0.6;
    var bg = ctx.createGain(); bg.gain.value = 0; hush = bg.gain; bed.connect(bf); bf.connect(bg); bg.connect(master); bed.start();
    newDeck();
  }
  function even(t) { [dry, bus].forEach(function (g) { g.gain.setTargetAtTime(T.vol || 1, t, 0.01); }); } // tracks come out equally loud
  // Every track (and every jump within one) plays on its own deck. Changing over fades the old deck out,
  // together with the notes already queued on it.
  function newDeck() {
    var now = ctx.currentTime, old = deck;
    if (old) {
      old.out.gain.cancelScheduledValues(now); old.out.gain.setValueAtTime(old.out.gain.value, now); old.out.gain.linearRampToValueAtTime(0, now + 0.35);
      old.send.gain.setValueAtTime(1, now); old.send.gain.linearRampToValueAtTime(0, now + 0.35);
      setTimeout(function () { old.out.disconnect(); old.send.disconnect(); }, 900);
    }
    tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = T.tone; // a warm, slightly dull top end
    var out = ctx.createGain(), send = ctx.createGain();
    if (old) { out.gain.setValueAtTime(0, now); out.gain.linearRampToValueAtTime(1, now + 0.2); }
    dry = ctx.createGain(); bus = ctx.createGain(); even(now);
    dry.connect(tone); bus.connect(tone); tone.connect(out); out.connect(master); bus.connect(send); send.connect(verb);
    deck = { out: out, send: send };
    hush.setTargetAtTime(0.012 * T.bed, now, 0.3);
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function pad(notes, t, len) {
    var pk = 0.022 * (T.pad || 1);
    notes.forEach(function (m, i) {
      [-6, 6].forEach(function (cents) {
        var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = cents;
        f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1100, t + len * 0.5); f.frequency.linearRampToValueAtTime(500, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + Math.min(1.4, len * 0.4)); g.gain.setValueAtTime(pk, t + Math.max(len * 0.5, len - 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.8);
        o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 2);
      });
    });
  }
  function keys(notes, t, v) { // electric piano: sine with a soft second partial and a slow wobble
    var trem = ctx.createOscillator(), tg = ctx.createGain(); trem.frequency.value = 4.2; tg.gain.value = 0.25;
    var out = ctx.createGain(); out.gain.value = 1; trem.connect(tg); tg.connect(out.gain); out.connect(bus);
    notes.slice(1).forEach(function (m) {
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
      o.type = 'sine'; o.frequency.value = mtof(m + 12); o2.type = 'sine'; o2.frequency.value = mtof(m + 24) * 1.002;
      env(g, t, 0.01, 0.05 * v, 1.6); env(g2, t, 0.005, 0.012 * v, 0.4);
      o.connect(g); o2.connect(g2); g.connect(out); g2.connect(out);
      o.start(t); o2.start(t); o.stop(t + 1.8); o2.stop(t + 0.5);
    });
    trem.start(t); trem.stop(t + 1.8);
  }
  function bell(m, t, v) {
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain();
    o.type = 'sine'; o.frequency.value = mtof(m); o2.type = 'sine'; o2.frequency.value = mtof(m) * 3.01;
    env(g, t, 0.005, 0.07 * v, 1.9); env(g2, t, 0.002, 0.018 * v, 0.35);
    o.connect(g); o2.connect(g2); g.connect(bus); g2.connect(bus);
    o.start(t); o2.start(t); o.stop(t + 2); o2.stop(t + 0.4);
  }
  function flute(m, t, v) { // a breathy tone that swells and leans into its note
    var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), lf = ctx.createOscillator(), lg = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(mtof(m) * 0.985, t); o.frequency.linearRampToValueAtTime(mtof(m), t + 0.18); o2.type = 'triangle'; o2.frequency.value = mtof(m - 12);
    lf.frequency.value = 4.6; lg.gain.value = 5; lf.connect(lg); lg.connect(o.detune);
    env(g, t, 0.35, 0.075 * v, 2.6); env(g2, t, 0.5, 0.02 * v, 2.2); o.connect(g); o2.connect(g2); g.connect(bus); g2.connect(bus);
    [o, o2, lf].forEach(function (x) { x.start(t); x.stop(t + 3.2); });
  }
  function chip(m, t, v) { // a soft square, like an old handheld
    var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 2400;
    env(g, t, 0.004, 0.036 * v, 0.42); o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.5);
  }
  function pluck(m, t, v) {
    var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.3);
    env(g, t, 0.004, 0.05 * v, 0.45); o.connect(f); f.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.55);
  }
  function bass(m, t, len) {
    var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 260;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f); f.connect(g); g.connect(dry); o.start(t); o.stop(t + len + 0.05);
  }
  function kick(t, v) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    env(g, t, 0.003, 0.22 * v, 0.3); o.connect(g); g.connect(dry); o.start(t); o.stop(t + 0.35);
  }
  function hiss(t, freq, q, peak, dec, wet) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = q ? 'bandpass' : 'highpass'; f.frequency.value = freq; if (q) f.Q.value = q;
    env(g, t, 0.002, peak, dec); s.connect(f); f.connect(g); g.connect(wet ? bus : dry);
    s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  }
  function crackle(t) { if (Math.random() < 0.18) hiss(t + Math.random() * SIXTEENTH, 4000 + Math.random() * 3000, 8, 0.02 + Math.random() * 0.03, 0.01); }

  function schedule(s, t) {
    var bar = Math.floor(s / T.spb), inBar = s % T.spb, left = T.bars - bar, chord = Math.floor(bar / T.cb) % T.ch.length, C = T.ch[chord], B = T.bass[chord], D = T.drum;
    t += (s % 2) ? SIXTEENTH * T.swing : 0; // a lazy swing
    if (inBar === 0 && bar % T.cb === 0) pad(C, t, SIXTEENTH * T.spb * T.cb);
    if (inBar === 0) bass(B, t, SIXTEENTH * (T.spb === 12 ? 9 : 7));
    if (T.turn && inBar === 10 && left > 2) bass(B + (bar % 2 ? 7 : T.turn), t, SIXTEENTH * 5);
    if (T.keys.indexOf(inBar) >= 0 || (T.turn === 12 && inBar === 10 && bar % 2)) keys(C, t, (T.keyv || 1) * (inBar && !T.keyv ? 0.6 : 1));
    // the arpeggio climbs the chord and comes back
    if (T.arp && bar >= 2 && left > 1 && inBar % T.arp === 0) { var i = (inBar / T.arp) % 8; pluck(C[i < 5 ? i : 8 - i] + 12, t, 0.55 + 0.25 * (inBar % 8 === 0)); }
    // the beat comes in after two bars, rests for four in the middle and leaves before the end
    var mid = bar - (T.bars >> 1);
    if (D && bar >= 2 && left > 3 && !(mid >= 0 && mid < 4)) {
      if (D.k.indexOf(inBar) >= 0 || (T.spb === 16 && inBar === 11 && bar % 4 === 3)) kick(t, D.v);
      if (D.s.indexOf(inBar) >= 0) hiss(t, 1800, 0.9, 0.06 * D.v, 0.16, true);
      if (inBar % D.h === 0) hiss(t, 7000, 0, (inBar % 4 ? 0.012 : 0.022) * D.v, 0.05);
    }
    if (T.mel[s]) (T.lead === 'flute' ? flute : T.lead === 'chip' ? chip : bell)(T.mel[s], t, 0.7 + rnd(s, 3) * 0.3);
    if (T.bed) crackle(t);
  }
  // Where the piece is, so the next page carries on from the same spot instead of starting over.
  // The piece runs on the wall clock: "origin" is the moment its first sixteenth played. A new page works out
  // which sixteenth is due now and joins there, so the beat stays where it was and nothing jumps.
  var POS = 'wx-music-pos', LOOKAHEAD = 0.5;
  function origin() { return Date.now() + (nextAt - ctx.currentTime) * 1000 - step * SIXTEENTH * 1000; }
  function savePos() { if (playing && ctx && ctx.state === 'running') try { sessionStorage.setItem(POS, JSON.stringify({ track: T.id, origin: origin(), at: Date.now() })); } catch (e) {} }
  function loadPos() { try { var p = JSON.parse(sessionStorage.getItem(POS) || 'null'); if (p && p.origin && p.track === T.id && Date.now() - p.at < 120000) return p; } catch (e) {} return null; }
  function tick() {
    while (nextAt < ctx.currentTime + LOOKAHEAD) { // notes are queued half a second ahead, so a busy page can't make them late
      if (step >= total(T)) { // on to the next one, right on the beat; the last chord rings into it
        var n = after(); if (n !== cur) { load(n); even(nextAt); tone.frequency.setTargetAtTime(T.tone, nextAt, 0.4); hush.setTargetAtTime(0.012 * T.bed, nextAt, 0.6); }
        step = 0; nextAt += 1.2;
      }
      schedule(step, nextAt);
      nextAt += SIXTEENTH; step++;
      if (step % T.spb === 0) savePos();
    }
  }
  function load(i) { cur = (i + TRACKS.length) % TRACKS.length; T = TRACKS[cur]; SIXTEENTH = sixteenth(T); write(T); put(TKEY, T.id); }
  function other() { var n = Math.floor(Math.random() * (TRACKS.length - 1)); return n >= cur ? n + 1 : n; }
  function after() { var m = mode(); return m === 'one' ? cur : m === 'shuffle' ? other() : (cur + 1) % TRACKS.length; }
  // the sixteenth being heard now, with its fraction
  function heard() { return playing && ctx ? Math.max(0, Math.min(total(T), step - (nextAt - ctx.currentTime) / SIXTEENTH)) : step; }
  // join the track at a sixteenth; partway through a chord, its pad rings for what's left of it
  function joinAt(s, t) {
    step = Math.max(0, Math.min(total(T) - 1, s)); nextAt = t;
    var len = T.spb * T.cb, into = step % len;
    if (into) pad(T.ch[Math.floor(step / len) % T.ch.length], nextAt, (len - into) * SIXTEENTH);
  }
  function jump(s) { if (playing && ctx) { newDeck(); joinAt(s, ctx.currentTime + 0.08); tick(); savePos(); } else step = Math.max(0, Math.min(total(T) - 1, s)); }
  function select(i) { load(i); if (playing) jump(0); else { step = 0; api.setOn(true); } }
  function skip(d) {
    if (d < 0 && heard() * SIXTEENTH > 4) return jump(0); // back: first to the start of this one, as players do
    var on = playing; load(mode() === 'shuffle' ? other() : cur + d); if (on) jump(0); else step = 0;
  }
  function fade(to, sec) {
    var g = master.gain, now = ctx.currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(to, now + sec);
  }
  function play(carryOn) {
    if (!AC) return false;
    if (!ctx) setup();
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    if (playing) return true;
    var p = carryOn ? loadPos() : null, from = step;
    playing = true; write(T);
    if (deck.used) newDeck();
    deck.used = true; hush.setTargetAtTime(0.012 * T.bed, ctx.currentTime, 0.3); tone.frequency.value = T.tone; even(ctx.currentTime);
    if (p) {
      // the sixteenth that is due a moment from now on the piece's own clock
      var pos = (Date.now() + 60 - p.origin) / 1000 / SIXTEENTH, s0 = Math.max(0, Math.ceil(pos));
      if (s0 >= total(T)) joinAt(0, ctx.currentTime + 0.08); // it ended between the pages: from the top
      else joinAt(s0, ctx.currentTime + 0.06 + (s0 - pos) * SIXTEENTH);
    } else joinAt(from, ctx.currentTime + 0.08);
    fade(vol() * 0.9, p ? 0.35 : from ? 0.6 : 2);
    clearInterval(timer); timer = setInterval(tick, 40); tick();
    return true;
  }
  function stop() {
    if (!playing) return;
    step = Math.min(total(T) - 1, Math.floor(heard())); // carry on from here when it's played again
    playing = false; clearInterval(timer);
    try { sessionStorage.removeItem(POS); } catch (e) {}
    fade(0, 0.8);
    setTimeout(function () { if (!playing && ctx) ctx.suspend(); }, 900);
  }
  // On every page: start straight away. Where the browser holds sound back until the visitor does
  // something, the music is already queued and comes in on the first tap, click or key press.
  var GESTURES = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'];
  function unlock() {
    if (get(KEY, 'off') !== 'on') return done();
    if (!playing) play(true);
    if (ctx) ctx.resume().then(function () { if (ctx.state === 'running') done(); }).catch(function () {});
  }
  function done() { GESTURES.forEach(function (e) { removeEventListener(e, unlock, true); }); }
  function autostart() {
    if (get(KEY, 'off') !== 'on' || !AC) return;
    play(true);
    if (ctx.state !== 'running') GESTURES.forEach(function (e) { addEventListener(e, unlock, true); });
  }
  // Leaving the page: a short fade instead of a hard cut, so there's no click between pages.
  function bow() { if (!playing || !ctx || ctx.state !== 'running') return; savePos(); var g = master.gain, now = ctx.currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.setTargetAtTime(0, now, 0.05); }
  function rise() { if (playing && ctx && !document.hidden) fade(vol() * 0.9, 0.25); }
  addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || (u.pathname === location.pathname && u.search === location.search)) return;
    bow(); setTimeout(function () { if (document.visibilityState === 'visible') rise(); }, 1500); // the link didn't leave after all
  });
  // ---------- one page stays open, so the music never stops ----------
  // A browser stops a page's sound when it leaves the page, and iPhones won't start it again on the next
  // page until it is tapped. So while the music is on, the first page stays and every other page opens
  // inside it, filling the screen. The address bar, title and back button follow along.
  var frame = null;
  var NOFRAME = /^\/(login)(\/|$)|^\/api\//; // sign-in goes to Discord and Google, which won't load inside a frame
  function quietBelow() {
    try { if (window.WXDither && WXDither.pause) WXDither.pause(); } catch (e) {}
    try { if (window.App && App.sb && App.sb.removeAllChannels) App.sb.removeAllChannels(); } catch (e) {}
    // the page underneath is gone: stop its timers and animations, keeping only the music's own
    var last = setTimeout(function () {}, 0);
    for (var id = last; id > 0; id--) { if (id !== timer) { clearTimeout(id); clearInterval(id); } }
    var r = requestAnimationFrame(function () {}); for (; r > 0; r--) cancelAnimationFrame(r);
  }
  function syncUp() {
    var w; try { w = frame.contentWindow; if (!w || w.location.href === 'about:blank') return; } catch (e) { return; }
    try {
      if (w.location.href !== location.href) history.replaceState({ wxShell: 1 }, '', w.location.href);
      if (document.title !== w.document.title) document.title = w.document.title;
      var m = w.document.querySelector('meta[name="theme-color"]'), tm = document.querySelector('meta[name="theme-color"]');
      if (m && tm && tm.content !== m.content) tm.content = m.content;
      var th = w.document.documentElement.dataset.theme; if (th && root.dataset.theme !== th) root.dataset.theme = th;
    } catch (e) {}
  }
  var root = document.documentElement;
  function openInFrame(url) {
    if (frame) { frame.contentWindow.location.href = url; return; }
    frame = document.createElement('iframe');
    frame.id = 'wx-frame'; frame.title = 'Worlex Group';
    frame.setAttribute('allow', 'camera; microphone; clipboard-read; clipboard-write; autoplay; fullscreen; display-capture; web-share');
    frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;display:block;z-index:2147483600;background:transparent';
    history.pushState({ wxShell: 1 }, '', url);
    try { WXDither.snap(); } catch (e) {}
    quietBelow();
    root.classList.add('wx-shelled');
    document.body.replaceChildren(frame);
    // the page underneath keeps none of its own look (its page-change animations would fight the frame's)
    document.querySelectorAll('link[rel="stylesheet"], style:not(#wx-ground)').forEach(function (n) { n.remove(); });
    document.body.style.cssText = 'margin:0;overflow:hidden;background:transparent';
    // between two pages the frame is empty for a moment: the last page's light shows there, not black
    var stand = function () { try { WXAura.ground(); } catch (e) {} };
    stand();
    frame.addEventListener('load', function () { syncUp(); try { frame.contentWindow.addEventListener('pagehide', stand); } catch (e) {} });
    frame.src = url;
    setInterval(syncUp, 700); // hash routes and titles inside the page
  }
  // Back past the first page that opened in the frame: show the page we started on, in the frame.
  addEventListener('popstate', function (e) {
    if (!frame || (e.state && e.state.wxShell)) return;
    try { frame.contentWindow.location.replace(location.href); } catch (x) { location.reload(); }
  });
  addEventListener('click', function (e) {
    if (frame || get(KEY, 'off') !== 'on' || !AC) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (x) { return; }
    if (u.origin !== location.origin || NOFRAME.test(u.pathname) || /\.[a-z0-9]{2,5}$/i.test(u.pathname)) return;
    if (u.pathname === location.pathname && u.search === location.search) return; // a jump within this page
    e.preventDefault();
    if (!playing) play(true);
    if (ctx && ctx.state !== 'running') ctx.resume().catch(function () {});
    openInFrame(u.href);
  }, true);
  addEventListener('pageswap', bow);
  addEventListener('pagehide', bow);
  addEventListener('pageshow', function (e) { if (e.persisted && get(KEY, 'off') === 'on') { if (ctx) { ctx.resume().catch(function () {}); rise(); } else autostart(); } });
  document.addEventListener('visibilitychange', function () {
    if (!ctx || get(KEY, 'off') !== 'on') return;
    if (document.hidden) { savePos(); clearInterval(timer); ctx.suspend(); }
    else if (playing) { ctx.resume().catch(function () {}); nextAt = Math.max(nextAt, ctx.currentTime + 0.05); clearInterval(timer); timer = setInterval(tick, 40); }
  });
  addEventListener('storage', function (e) {
    if (e.key === KEY) { if (e.newValue === 'on') { if (!document.hidden) autostart(); } else stop(); }
    if (e.key === VKEY && playing) fade(vol() * 0.9, 0.3);
  });
  var hear = new Uint8Array(512);
  var api = window.WXMusic = {
    supported: !!AC,
    isOn: function () { return get(KEY, 'off') === 'on'; },
    setOn: function (on) { put(KEY, on ? 'on' : 'off'); if (on) play(); else stop(); },
    volume: vol,
    setVolume: function (v) { put(VKEY, String(Math.max(0, Math.min(1, v)))); if (playing) fade(vol() * 0.9, 0.2); },
    playing: function () { return playing; },
    isShell: true,
    state: function () { return ctx ? ctx.state : 'idle'; },
    bar: function () { return Math.floor(step / T.spb); },
    tracks: TRACKS.map(function (t) { return { id: t.id, th: t.th, sub: t.sub, col: t.col, sec: total(t) * sixteenth(t) }; }),
    track: function () { return cur; },
    select: select,
    next: function () { skip(1); },
    prev: function () { skip(-1); },
    position: function () { return heard() * SIXTEENTH; },
    seek: function (sec) { jump(Math.round(sec / SIXTEENTH)); },
    mode: mode,
    setMode: function (m) { put(MKEY, m); },
    eq: eq,
    setEq: function (i, v) { var a = eq(); a[i] = Math.max(0, Math.min(1, v)); put(EKEY, JSON.stringify(a)); if (eqs[i]) eqs[i].gain.setTargetAtTime((a[i] - 0.5) * 24, ctx.currentTime, 0.04); },
    // how loud each band is right now, 0 to 1
    levels: function () {
      return BANDS.map(function (b, i) {
        if (!playing || !ears[i]) return 0;
        ears[i].getByteTimeDomainData(hear); var m = 0; for (var k = 0; k < 512; k++) m = Math.max(m, Math.abs(hear[k] - 128)); return Math.min(1, m / 34);
      });
    }
  };
  autostart();
})();
