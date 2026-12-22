/* Worlex music player: the track, its controls, a four-band equaliser you can drag, the list and the volume.
   WXPlayer.mount(element, WXMusic) draws it; assets/music.js makes the sound. */
(function () {
  if (window.WXPlayer) return;
  var css = '.wxpl{--c1:#d9825b;--c2:#1f8f86;--c3:#241722;display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:10px;margin-top:10px}' +
    '@property --c1{syntax:"<color>";inherits:true;initial-value:#d9825b}@property --c2{syntax:"<color>";inherits:true;initial-value:#1f8f86}@property --c3{syntax:"<color>";inherits:true;initial-value:#241722}' +
    '.wxpl{transition:--c1 .9s,--c2 .9s,--c3 .9s}' +
    // this is the record sleeve: it keeps its own deep colours in light mode too, so the text on it is always white
    '.wxpl>div{border-radius:18px;color:#fff;border:1px solid color-mix(in srgb,var(--c2) 45%,rgba(255,255,255,.22));background:color-mix(in srgb,var(--c3) 86%,#000);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 14px 34px -22px var(--c2);min-width:0}' +
    '.wxpl .pl-main{grid-row:span 2;position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:26px 18px 18px;min-height:268px;background:radial-gradient(75% 85% at 8% 30%,color-mix(in srgb,var(--c1) 82%,#000),transparent 72%),radial-gradient(70% 90% at 92% 55%,color-mix(in srgb,var(--c2) 80%,#000),transparent 72%),var(--c3);background-size:140% 120%;animation:plDrift 14s ease-in-out infinite alternate}' +
    '@keyframes plDrift{from{background-position:0 0,100% 0,0 0}to{background-position:60% 80%,30% 100%,0 0}}' +
    '.pl-main::before{content:"";position:absolute;inset:0;background:linear-gradient(118deg,rgba(255,255,255,.13),transparent 46%);pointer-events:none}' +
    '.pl-main>*{position:relative}' +
    '.pl-name{text-align:center;text-shadow:0 1px 12px rgba(0,0,0,.45)}.pl-name b{display:block;font-size:20px;line-height:1.35;font-weight:700}.pl-name small{display:block;font-size:13px;color:rgba(255,255,255,.88)}' +
    '.pl-name.in{animation:plIn .5s cubic-bezier(.2,.9,.3,1.1)}@keyframes plIn{from{opacity:0;transform:translateY(14px);filter:blur(5px)}}' +
    '.wxpl button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '.wxpl :focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '.pl-ctl{display:flex;align-items:center;gap:14px}.pl-ctl button{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;padding:0;transition:background .2s,transform .3s cubic-bezier(.3,1.6,.5,1)}' +
    '.pl-ctl button:hover{background:rgba(255,255,255,.16)}.pl-ctl button:active{transform:scale(.88)}.wxpl svg{width:20px;height:20px;fill:currentColor;display:block}' +
    '.pl-ctl .pl-play{width:64px;height:64px;color:#2a1c26;background:radial-gradient(circle at 34% 26%,#fff,#e6d9e2 52%,#bfaebb);box-shadow:0 0 0 5px rgba(255,255,255,.12),0 10px 30px -8px var(--c1);position:relative}' +
    '.pl-ctl .pl-play:hover{background:radial-gradient(circle at 34% 26%,#fff,#efe5ec 60%,#cdbdc9)}.pl-play svg{width:26px;height:26px}' +
    '.wxpl.on .pl-play::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:1px solid rgba(255,255,255,.6);animation:plRing 2.8s ease-out infinite;pointer-events:none}@keyframes plRing{to{transform:scale(1.45);opacity:0}}' +
    '.pl-time{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;width:100%;font-size:12px;font-variant-numeric:tabular-nums}' +
    '.wxpl input[type=range]{-webkit-appearance:none;appearance:none;width:100%;min-width:0;height:28px;margin:0;padding:0;background:none;border:0;cursor:pointer;--p:0%}' +
    '.wxpl input::-webkit-slider-runnable-track{height:4px;border-radius:4px;background:linear-gradient(90deg,var(--l1),var(--l2)) 0/var(--p) 100% no-repeat,rgba(255,255,255,.26)}' +
    '.wxpl input::-moz-range-track{height:4px;border-radius:4px;background:linear-gradient(90deg,var(--l1),var(--l2)) 0/var(--p) 100% no-repeat,rgba(255,255,255,.26)}' +
    '.wxpl input::-webkit-slider-thumb{-webkit-appearance:none;width:15px;height:15px;margin-top:-5.5px;border-radius:50%;background:#fff;border:0;box-shadow:0 0 0 5px color-mix(in srgb,var(--l2) 30%,transparent),0 0 14px var(--l2)}' +
    '.wxpl input::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:#fff;border:0;box-shadow:0 0 0 5px color-mix(in srgb,var(--l2) 30%,transparent),0 0 14px var(--l2)}' +
    '.wxpl{--l1:color-mix(in srgb,var(--c2) 55%,#fff);--l2:color-mix(in srgb,var(--c1) 60%,#fff)}' +
    '.pl-eq{display:flex;justify-content:center;gap:12px;padding:12px}' +
    '.pl-t{display:flex;flex-direction:column;align-items:center;gap:5px;font-size:11px;color:rgba(255,255,255,.85);flex:0 1 44px}' +
    '.pl-tube{position:relative;width:100%;max-width:34px;height:84px;border-radius:12px;overflow:hidden;background:linear-gradient(90deg,rgba(255,255,255,.14),rgba(0,0,0,.35) 35%,rgba(255,255,255,.08));border:1px solid rgba(255,255,255,.28);cursor:ns-resize;touch-action:none}' +
    '.pl-tube i{position:absolute;left:0;right:0;bottom:0;height:calc(6% + var(--v)*88%);background:linear-gradient(180deg,color-mix(in srgb,var(--q) 55%,#fff),var(--q) 30%,color-mix(in srgb,var(--q) 60%,#000));box-shadow:0 0 18px var(--q);transform:translateY(calc(var(--b,0)*-7px));transition:height .18s;border-radius:7px 7px 0 0}.pl-tube i::after{content:"";position:absolute;left:0;right:0;top:100%;height:8px;background:inherit}' +
    '.pl-list{padding:6px;display:flex;flex-direction:column;gap:2px;justify-content:center}' +
    '.pl-list button{display:flex;align-items:center;gap:8px;width:100%;min-height:44px;padding:4px 12px;border-radius:12px;text-align:left;font-size:14px;color:rgba(255,255,255,.86);border:1px solid transparent;transition:background .25s,border-color .25s}' +
    '.pl-list button:hover{background:rgba(255,255,255,.09)}.pl-list button[aria-current=true]{color:#fff;font-weight:600;background:linear-gradient(90deg,color-mix(in srgb,var(--c1) 46%,transparent),color-mix(in srgb,var(--c2) 40%,transparent));border-color:rgba(255,255,255,.26)}' +
    '.pl-list span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pl-list svg{width:12px;height:12px;opacity:.75}' +
    '.pl-bars{display:none;gap:2px;align-items:center;height:14px}.pl-bars i{width:2px;height:100%;background:#fff;border-radius:2px;transform:scaleY(.3)}[aria-current=true] .pl-bars{display:flex}[aria-current=true] svg{display:none}' +
    '.wxpl.on .pl-bars i{animation:plBar .7s ease-in-out infinite alternate}.pl-bars i:nth-child(2){animation-delay:-.35s!important}.pl-bars i:nth-child(3){animation-delay:-.55s!important}@keyframes plBar{to{transform:scaleY(1)}}' +
    '.wxpl>.pl-foot{grid-column:1/-1;display:flex;align-items:center;gap:8px;padding:6px 16px 6px 8px;border-radius:999px}.pl-foot button{height:44px;padding:0 14px;border-radius:999px;display:flex;align-items:center;gap:8px;font-size:13px;white-space:nowrap}' +
    '.pl-foot button:hover{background:rgba(255,255,255,.1)}.pl-foot button[aria-pressed=true]{background:color-mix(in srgb,var(--c2) 48%,transparent);box-shadow:inset 0 -8px 14px -8px var(--c1)}.pl-foot label{display:flex;align-items:center;gap:10px;flex:1;min-width:0;margin:0 0 0 6px}.pl-foot label svg{flex:none}' +
    '@media(max-width:640px){.wxpl{grid-template-columns:minmax(0,1fr)}.wxpl .pl-main{grid-row:auto;min-height:240px}.pl-eq{gap:20px}.pl-foot button span{display:none}.pl-foot button{width:44px;padding:0;justify-content:center;flex:none}}' +
    'html.wx-still .wxpl *,html.wx-still .wxpl *::after{animation:none!important}@media(prefers-reduced-motion:reduce){.wxpl *,.wxpl *::after{animation:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var PLAY = 'M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z', PAUSE = 'M7 5h3.2v14H7zM13.8 5H17v14h-3.2z',
    PREV = 'M5 5h2.4v14H5zM19 6v12a1 1 0 0 1-1.6.8l-8-6a1 1 0 0 1 0-1.6l8-6A1 1 0 0 1 19 6z', NEXT = 'M16.6 5H19v14h-2.4zM5 6v12a1 1 0 0 0 1.6.8l8-6a1 1 0 0 0 0-1.6l-8-6A1 1 0 0 0 5 6z',
    LOOP = 'M7 7h9v3l5-4-5-4v3H5v7h2zM17 17H8v-3l-5 4 5 4v-3h11v-7h-2z', SHUF = 'M16 3h5v5l-1.8-1.8-4.4 4.4-1.4-1.4 4.4-4.4zM4.4 4 10 9.6 8.6 11 3 5.4zM21 16v5h-5l1.8-1.8-4.4-4.4 1.4-1.4 4.4 4.4zM3 18.6 16 5.6 17.4 7l-13 13z',
    VOL = 'M4 9v6h4l5 4V5L8 9zM16 8.5v7a4.5 4.5 0 0 0 0-7zM16 4v2.1a6.5 6.5 0 0 1 0 11.8V20a8.5 8.5 0 0 0 0-16z';
  function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  var BAND = [['เบส', '#d9774f'], ['อุ่น', '#cdb296'], ['กลาง', '#8a5fd0'], ['แหลม', '#4f86dd']];

  function mount(el, M) {
    var $ = function (q) { return el.querySelector(q); };
    el.innerHTML = '<div class="pl-main"><div class="pl-name"><b></b><small></small></div>' +
      '<div class="pl-ctl"><button type="button" data-a="prev" aria-label="เพลงก่อนหน้า">' + ic(PREV) + '</button><button type="button" class="pl-play" data-a="play"></button><button type="button" data-a="next" aria-label="เพลงถัดไป">' + ic(NEXT) + '</button></div>' +
      '<div class="pl-time"><span class="pl-now">0:00</span><input type="range" class="pl-seek" min="0" step="1" value="0" aria-label="ตำแหน่งในเพลง"><span class="pl-end"></span></div></div>' +
      '<div class="pl-eq" role="group" aria-label="ปรับเสียงสูงต่ำ">' + BAND.map(function (b, i) { return '<div class="pl-t"><div class="pl-tube" role="slider" tabindex="0" data-b="' + i + '" aria-label="' + b[0] + '" aria-orientation="vertical" aria-valuemin="-12" aria-valuemax="12" style="--q:' + b[1] + '"><i></i></div>' + b[0] + '</div>'; }).join('') + '</div>' +
      '<div class="pl-list">' + M.tracks.map(function (t, i) { return '<button type="button" data-t="' + i + '"><span>' + t.th + '</span>' + ic(PLAY) + '<em class="pl-bars" aria-hidden="true"><i></i><i></i><i></i></em></button>'; }).join('') + '</div>' +
      '<div class="pl-foot"><button type="button" data-m="shuffle" aria-label="สุ่มเพลง">' + ic(SHUF) + '<span>สุ่ม</span></button><button type="button" data-m="one" aria-label="เล่นเพลงเดิมซ้ำ">' + ic(LOOP) + '<span>ซ้ำเพลงนี้</span></button>' +
      '<label>' + ic(VOL) + '<input type="range" class="pl-vol" min="0" max="100" step="1" aria-label="ความดัง"></label></div>';
    var seek = $('.pl-seek'), vol = $('.pl-vol'), tubes = [].slice.call(el.querySelectorAll('.pl-tube')), dragging = false, shown = -1, on = null, sec = -1;
    function eqPaint() { M.eq().forEach(function (v, i) { tubes[i].firstChild.style.setProperty('--v', v); var db = Math.round((v - 0.5) * 24); tubes[i].setAttribute('aria-valuenow', db); tubes[i].setAttribute('aria-valuetext', (db > 0 ? '+' : '') + db + ' เดซิเบล'); }); }
    function paint() {
      var i = M.track(), t = M.tracks[i], p = M.isOn();
      if (i !== shown) {
        var name = $('.pl-name'), first = shown < 0; shown = i; sec = -1;
        name.children[0].textContent = t.th; name.children[1].textContent = t.sub;
        if (!first) { name.classList.remove('in'); void name.offsetWidth; name.classList.add('in'); }
        ['--c1', '--c2', '--c3'].forEach(function (k, n) { el.style.setProperty(k, t.col[n]); });
        seek.max = Math.floor(t.sec); $('.pl-end').textContent = mmss(t.sec);
        el.querySelectorAll('[data-t]').forEach(function (b, n) { b.setAttribute('aria-current', String(n === i)); });
      }
      if (p !== on) { on = p; el.classList.toggle('on', p); var b = $('.pl-play'); b.innerHTML = ic(p ? PAUSE : PLAY); b.setAttribute('aria-label', p ? 'หยุดเพลง' : 'เล่นเพลง'); }
      var s = Math.floor(M.position());
      if (!dragging && s !== sec) { sec = s; seek.value = s; seek.style.setProperty('--p', s / seek.max * 100 + '%'); $('.pl-now').textContent = mmss(s); seek.setAttribute('aria-valuetext', mmss(s) + ' จาก ' + mmss(t.sec)); }
    }
    function modes() { el.querySelectorAll('[data-m]').forEach(function (b) { b.setAttribute('aria-pressed', String(M.mode() === b.dataset.m)); }); }
    function volPaint() { vol.value = Math.round(M.volume() * 100); vol.style.setProperty('--p', vol.value + '%'); }
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.a === 'play') M.setOn(!M.isOn());
      else if (b.dataset.a) M[b.dataset.a]();
      else if (b.dataset.t) { if (+b.dataset.t === M.track()) M.setOn(!M.isOn()); else M.select(+b.dataset.t); }
      else if (b.dataset.m) { M.setMode(M.mode() === b.dataset.m ? 'all' : b.dataset.m); modes(); }
      paint();
    });
    seek.addEventListener('input', function () { dragging = true; $('.pl-now').textContent = mmss(seek.value); seek.style.setProperty('--p', seek.value / seek.max * 100 + '%'); });
    seek.addEventListener('change', function () { dragging = false; sec = -1; M.seek(+seek.value); paint(); });
    vol.addEventListener('input', function () { M.setVolume(vol.value / 100); vol.style.setProperty('--p', vol.value + '%'); });
    tubes.forEach(function (tb, i) {
      function at(e) { var r = tb.getBoundingClientRect(); M.setEq(i, 1 - (e.clientY - r.top) / r.height); eqPaint(); }
      tb.addEventListener('pointerdown', function (e) { e.preventDefault(); tb.focus({ preventScroll: true }); try { tb.setPointerCapture(e.pointerId); } catch (x) {} at(e); });
      tb.addEventListener('pointermove', function (e) { if (tb.hasPointerCapture(e.pointerId)) at(e); });
      tb.addEventListener('dblclick', function () { M.setEq(i, 0.5); eqPaint(); });
      tb.addEventListener('keydown', function (e) {
        var d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
        e.preventDefault(); M.setEq(i, M.eq()[i] + d / 24); eqPaint();
      });
    });
    eqPaint(); modes(); volPaint(); paint();
    // the liquid bobs with the music; twenty times a second is plenty
    var calm = matchMedia('(prefers-reduced-motion: reduce)'), n = 0, flat = false, kept = '';
    var timer = setInterval(function () {
      if (!el.isConnected) return clearInterval(timer);
      if (document.hidden || !el.offsetParent) return;
      if (++n % 5 === 0) { paint(); var k = M.mode() + M.volume() + M.eq(); if (k !== kept) { kept = k; if (document.activeElement !== vol) volPaint(); eqPaint(); modes(); } } // changed in the other player on this page
      var move = on && !calm.matches && !document.documentElement.classList.contains('wx-still');
      if (!move && flat) return;
      flat = !move;
      (move ? M.levels() : [0, 0, 0, 0]).forEach(function (v, i) { tubes[i].firstChild.style.setProperty('--b', v.toFixed(2)); });
    }, 50);
  }
  window.WXPlayer = { mount: mount };
})();
