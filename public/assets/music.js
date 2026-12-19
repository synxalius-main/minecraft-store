/* Worlex background music: an original, slow lo-fi piece played live by the browser (Web Audio, no audio
   file). Soft pads, electric-piano chords, a bell melody that wanders over a pentatonic scale, a quiet beat
   and a little vinyl crackle. Off unless the visitor turns it on in Settings; once on, it stays on across
   pages and visits until they turn it off, picking up where the last page left it. Written for Worlex. */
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
  var BPM = 74, SIXTEENTH = 60 / BPM / 4, step = 0, nextAt = 0, bar = 0, mel = 7;
  var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  // four chords, two bars each (MIDI notes): Ebmaj9, Cm9, Abmaj7(#11), Bbsus-add9
  var CHORDS = [[51, 58, 62, 65, 70], [48, 55, 58, 62, 63], [44, 51, 55, 60, 62], [46, 53, 56, 60, 65]];
  var BASS = [39, 36, 32, 34];
  var SCALE = [63, 65, 67, 70, 72, 75, 77, 79, 82]; // Eb major pentatonic, two octaves
  function vol() { var v = parseFloat(get(VKEY, '0.5')); return isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.5; }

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
    var tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 5200; // a warm, slightly dull top end
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 3;
    master.connect(tone); tone.connect(comp); comp.connect(ctx.destination);
    verb = ctx.createConvolver(); verb.buffer = impulse(3.2, 2.6);
    var wet = ctx.createGain(); wet.gain.value = 0.32; verb.connect(wet); wet.connect(master);
    bus = ctx.createGain(); bus.connect(master); bus.connect(verb);
    // the vinyl bed: quiet filtered hiss with the odd crackle
    var bed = ctx.createBufferSource(); bed.buffer = noise(); bed.loop = true;
    var bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2600; bf.Q.value = 0.6;
    var bg = ctx.createGain(); bg.gain.value = 0.012; bed.connect(bf); bf.connect(bg); bg.connect(master); bed.start();
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function pad(notes, t, len) {
    notes.forEach(function (m, i) {
      [-6, 6].forEach(function (cents) {
        var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = i ? 'triangle' : 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = cents;
        f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(1100, t + len * 0.5); f.frequency.linearRampToValueAtTime(500, t + len);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022, t + 1.4); g.gain.setValueAtTime(0.022, t + len - 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.8);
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
  function bass(m, t, len) {
    var o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = mtof(m); f.type = 'lowpass'; f.frequency.value = 260;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.11, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f); f.connect(g); g.connect(master); o.start(t); o.stop(t + len + 0.05);
  }
  function kick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    env(g, t, 0.003, 0.22, 0.3); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.35);
  }
  function hiss(t, freq, q, peak, dec, wet) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); s.playbackRate.value = 0.8 + Math.random() * 0.4;
    f.type = q ? 'bandpass' : 'highpass'; f.frequency.value = freq; if (q) f.Q.value = q;
    env(g, t, 0.002, peak, dec); s.connect(f); f.connect(g); g.connect(wet ? bus : master);
    s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  }
  function crackle(t) { if (Math.random() < 0.18) hiss(t + Math.random() * SIXTEENTH, 4000 + Math.random() * 3000, 8, 0.02 + Math.random() * 0.03, 0.01); }

  function schedule(s, t) {
    var inBar = s % 16, chord = Math.floor(bar / 2) % 4, swing = (s % 2) ? SIXTEENTH * 0.18 : 0; // a lazy swing
    t += swing;
    if (inBar === 0 && bar % 2 === 0) { pad(CHORDS[chord], t, SIXTEENTH * 32); }
    if (inBar === 0) bass(BASS[chord], t, SIXTEENTH * 7);
    if (inBar === 10) bass(BASS[chord] + (bar % 2 ? 7 : 12), t, SIXTEENTH * 5);
    if (inBar === 0 || inBar === 7 || (inBar === 10 && bar % 2)) keys(CHORDS[chord], t, inBar ? 0.6 : 1);
    // the beat comes in after two bars, so the piece opens softly
    if (bar >= 2) {
      if (inBar === 0 || inBar === 9 || (inBar === 11 && bar % 4 === 3)) kick(t);
      if (inBar === 4 || inBar === 12) hiss(t, 1800, 0.9, 0.06, 0.16, true);
      if (inBar % 2 === 0) hiss(t, 7000, 0, inBar % 4 ? 0.012 : 0.022, 0.05);
    }
    // the melody: a slow random walk over the scale, more notes on strong beats, rests in between
    if (bar >= 4 && (inBar % 4 === 0 ? Math.random() < 0.55 : inBar % 2 === 0 && Math.random() < 0.16)) {
      mel = Math.max(0, Math.min(SCALE.length - 1, mel + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
      bell(SCALE[mel], t, 0.7 + Math.random() * 0.3);
    }
    crackle(t);
  }
  // Where the piece is, so the next page carries on from the same spot instead of starting over.
  // The piece runs on the wall clock: "origin" is the moment its first sixteenth played. A new page works out
  // which sixteenth is due now and joins there, so the beat stays where it was and nothing jumps.
  var POS = 'wx-music-pos', LOOKAHEAD = 0.5;
  function origin() { return Date.now() + (nextAt - ctx.currentTime) * 1000 - step * SIXTEENTH * 1000; }
  function savePos() { if (playing && ctx && ctx.state === 'running') try { sessionStorage.setItem(POS, JSON.stringify({ origin: origin(), mel: mel, at: Date.now() })); } catch (e) {} }
  function loadPos() { try { var p = JSON.parse(sessionStorage.getItem(POS) || 'null'); if (p && p.origin && Date.now() - p.at < 120000) return p; } catch (e) {} return null; }
  function tick() {
    while (nextAt < ctx.currentTime + LOOKAHEAD) { // notes are queued half a second ahead, so a busy page can't make them late
      schedule(step, nextAt);
      nextAt += SIXTEENTH; step++;
      if (step % 16 === 0) { bar++; savePos(); }
    }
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
    var p = carryOn ? loadPos() : null;
    playing = true; mel = p ? p.mel : 7;
    if (p) {
      // the sixteenth that is due a moment from now on the piece's own clock
      var pos = (Date.now() + 60 - p.origin) / 1000 / SIXTEENTH, s0 = Math.ceil(pos);
      step = s0; bar = Math.floor(s0 / 16);
      nextAt = ctx.currentTime + 0.06 + (s0 - pos) * SIXTEENTH;
      // joining partway through a chord: its pad rings for what's left of it
      var into = step % 32;
      if (into) pad(CHORDS[Math.floor(bar / 2) % 4], nextAt, (32 - into) * SIXTEENTH);
    } else { step = 0; bar = 0; nextAt = ctx.currentTime + 0.08; }
    fade(vol() * 0.9, p ? 0.35 : 2.5);
    clearInterval(timer); timer = setInterval(tick, 40); tick();
    return true;
  }
  function stop() {
    if (!playing) return;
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
    quietBelow();
    root.classList.add('wx-shelled');
    document.body.replaceChildren(frame);
    // the page underneath keeps none of its own look (its page-change animations would fight the frame's)
    document.querySelectorAll('link[rel="stylesheet"], style').forEach(function (n) { n.remove(); });
    document.body.style.cssText = 'margin:0;overflow:hidden;background:#000';
    frame.addEventListener('load', syncUp);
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
  window.WXMusic = {
    supported: !!AC,
    isOn: function () { return get(KEY, 'off') === 'on'; },
    setOn: function (on) { put(KEY, on ? 'on' : 'off'); if (on) play(); else stop(); },
    volume: vol,
    setVolume: function (v) { put(VKEY, String(Math.max(0, Math.min(1, v)))); if (playing) fade(vol() * 0.9, 0.2); },
    playing: function () { return playing; },
    isShell: true,
    state: function () { return ctx ? ctx.state : 'idle'; },
    bar: function () { return bar; }
  };
  autostart();
})();
