/* The music island: a small pill at the left edge of every page. It grows when a track starts to show its
   name, opens into the full player (assets/player.js) when tapped, and can be dragged up or down out of the
   way. Loaded by theme.js. */
(function () {
  if (window.WXTracks) return; window.WXTracks = true;
  var YKEY = 'wx-track-y', root = document.documentElement;
  var css = '#wxTrack{--c1:#d9825b;--c2:#1f8f86;position:fixed;left:calc(8px + env(safe-area-inset-left));top:0;z-index:88;width:44px;height:44px;box-sizing:border-box;border-radius:24px;overflow:hidden;color:#fff;background:#0b0c0d;' +
    'border:1px solid color-mix(in srgb,var(--aura-a,#3ee58f) 42%,rgba(255,255,255,.14));box-shadow:0 14px 40px -12px rgba(0,0,0,.6),0 4px 22px -8px var(--aura-a,#3ee58f);opacity:0;transform:translateX(-70px);font-size:14px;line-height:1.4}' +
    '#wxTrack.ready{opacity:1;transform:none;transition:width .55s cubic-bezier(.3,1.32,.42,1),height .55s cubic-bezier(.3,1.32,.42,1),top .55s cubic-bezier(.3,1.2,.42,1),border-radius .5s,transform .6s cubic-bezier(.3,1.4,.45,1),opacity .3s,box-shadow .3s}' +
    '#wxTrack.drag{transition:none;transform:scale(1.06)}#wxTrack.open{z-index:95;border-radius:28px;box-shadow:0 30px 80px -18px rgba(0,0,0,.75),0 10px 60px -18px var(--aura-a,#3ee58f)}' +
    // light leaking up from its foot, like the other islands
    '#wxTrack::after{content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:radial-gradient(90% 60% at 30% 112%,color-mix(in srgb,var(--c1) 70%,transparent),transparent 75%),radial-gradient(90% 60% at 75% 112%,color-mix(in srgb,var(--c2) 70%,transparent),transparent 75%);opacity:.75;transition:opacity .3s}#wxTrack.open::after{opacity:0}' +
    '#wxTrack .tk-peek{position:absolute;z-index:1;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;transition:opacity .2s,filter .2s}' +
    '#wxTrack .tk-peek:focus-visible{outline:2px solid #fff;outline-offset:-4px;border-radius:22px}' +
    '#wxTrack.open .tk-peek{opacity:0;filter:blur(6px);pointer-events:none;visibility:hidden}' +
    '.tk-disc{position:absolute;left:6px;top:6px;width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#10201c;background:radial-gradient(circle at 34% 26%,rgba(255,255,255,.9),transparent 44%),linear-gradient(140deg,color-mix(in srgb,var(--c1) 70%,#fff),color-mix(in srgb,var(--c2) 70%,#fff));transition:transform .4s cubic-bezier(.3,1.6,.5,1)}' +
    '.tk-disc svg{width:16px;height:16px;fill:currentColor}#wxTrack:not(.open):hover .tk-disc{transform:scale(1.12)}#wxTrack.on .tk-disc{animation:tkSpin 7s linear infinite}@keyframes tkSpin{to{rotate:360deg}}' +
    '.tk-bars{position:absolute;left:11px;top:46px;width:20px;height:20px;display:flex;gap:3px;justify-content:center;align-items:center;opacity:0;transition:opacity .25s,left .5s,top .5s}' +
    '.tk-bars i{width:3px;height:100%;border-radius:3px;background:linear-gradient(color-mix(in srgb,var(--c1) 55%,#fff),color-mix(in srgb,var(--c2) 60%,#fff));transform:scaleY(.25);transition:transform .12s}#wxTrack.on .tk-bars{opacity:1}' +
    '.tk-say{position:absolute;left:46px;top:0;height:42px;width:150px;display:flex;flex-direction:column;justify-content:center;text-align:left;opacity:0;filter:blur(5px);transform:translateX(-10px);transition:opacity .25s,filter .25s,transform .4s}' +
    '.tk-say b{font-size:13px;font-weight:600;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tk-say small{font-size:11px;line-height:1.3;color:rgba(255,255,255,.78)}' +
    '#wxTrack.say .tk-say{opacity:1;filter:none;transform:none;transition-delay:.12s}#wxTrack.say .tk-bars{left:202px;top:11px}' +
    '.tk-in{position:absolute;z-index:1;left:0;top:0;display:none;box-sizing:border-box;padding:6px 10px 10px;max-height:calc(100dvh - 24px);overflow:auto;overscroll-behavior:contain;opacity:0;filter:blur(8px);transform:scale(.94);transform-origin:0 50%;transition:opacity .2s,filter .25s,transform .4s cubic-bezier(.3,1.3,.45,1)}' +
    '#wxTrack.open .tk-in{opacity:1;filter:none;transform:none;transition-delay:.1s}' +
    '.tk-top{display:flex;align-items:center;justify-content:space-between;padding-left:10px;font-weight:600}.tk-top button{width:44px;height:44px;border:0;border-radius:50%;background:none;color:inherit;cursor:pointer;display:grid;place-items:center}.tk-top button:hover{background:rgba(255,255,255,.12)}.tk-top svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round}' +
    '#wxTrack .wxpl{margin-top:0;gap:8px}#wxTrack .pl-main{min-height:220px;gap:12px;padding:16px}#wxTrack .pl-list button{min-height:40px}' +
    '@media(max-width:640px){#wxTrack:not(.open){left:calc(3px + env(safe-area-inset-left))}#wxTrack .pl-main{min-height:186px}#wxTrack .pl-eq{padding:8px}#wxTrack .pl-tube{height:62px}}' +
    // the staff menu and full-screen photos have the screen to themselves
    'body:has(.ws.nav-open) #wxTrack:not(.open),body:has(dialog[open]) #wxTrack{opacity:0;pointer-events:none;visibility:hidden}' +
    'html.wx-still #wxTrack,html.wx-still #wxTrack *{transition-duration:.01s!important;animation:none!important}' +
    '@media(prefers-reduced-motion:reduce){#wxTrack,#wxTrack *{transition-duration:.01s!important;transition-delay:0s!important;animation:none!important}}@media print{#wxTrack{display:none}}';

  function start() {
    if (document.getElementById('wxTrack') || root.classList.contains('wx-shelled')) return;
    var M = window.WXMusic; if (!M || !M.supported || !M.tracks) return;
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    var el = document.createElement('div'); el.id = 'wxTrack';
    el.innerHTML = '<button type="button" class="tk-peek" aria-expanded="false" aria-controls="wxTrackIn"><span class="tk-disc"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6.2a1 1 0 0 1 .8-1l8-1.7a1 1 0 0 1 1.2 1v10.9a2.9 2.9 0 1 1-2-2.75V8.2l-6 1.3v8a2.9 2.9 0 1 1-2-2.75z"/></svg></span>' +
      '<span class="tk-bars" aria-hidden="true"><i></i><i></i><i></i></span><span class="tk-say" aria-hidden="true"><b></b><small></small></span></button>' +
      '<div class="tk-in" id="wxTrackIn" role="dialog" aria-label="เครื่องเล่นเพลง"><div class="tk-top"><span>เพลงพื้นหลัง</span><button type="button" aria-label="ปิดเครื่องเล่น"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><div class="wxpl"></div></div>';
    document.body.appendChild(el);
    var peek = el.querySelector('.tk-peek'), box = el.querySelector('.tk-in'), bars = el.querySelectorAll('.tk-bars i'), say = el.querySelector('.tk-say');
    var open = false, drawn = false, saying = 0, hide = 0, on = null, tr = -1;
    // on a wide staff page the left edge is the menu, so the pill starts in the empty space below it
    var side = !!document.querySelector('.ws-nav') && innerWidth > 860;
    if (side) YKEY += '-staff';
    var y = side ? 0.88 : 0.5; try { var v = parseFloat(localStorage.getItem(YKEY)); if (isFinite(v)) y = Math.max(0, Math.min(1, v)); } catch (e) {}
    var EDGE = 12;
    // y is the place of the closed pill's middle on the screen, 0 to 1; whatever its size, it stays on the screen
    function place() {
      var w = 44, h = on ? 76 : 44, H = innerHeight;
      if (open) {
        w = Math.min(innerWidth - 16, innerWidth > 640 ? 640 : 400);
        box.style.width = w - 2 + 'px'; h = Math.min(box.offsetHeight + 2, H - 2 * EDGE);
      } else if (saying) { w = 236; h = 44; }
      el.style.width = w + 'px'; el.style.height = h + 'px';
      el.style.top = Math.round(Math.max(EDGE, Math.min(H - h - EDGE, y * H - h / 2))) + 'px';
    }
    function hush() { clearTimeout(saying); saying = 0; el.classList.remove('say'); }
    function announce() { if (open) return; hush(); el.classList.add('say'); saying = setTimeout(function () { hush(); place(); }, 3200); place(); }
    function set(o) {
      if (o === open) return;
      if (o && !window.WXPlayer) { // the player comes on the first tap
        if (el._wait) return; el._wait = true;
        var s = document.querySelector('script[src^="/assets/player.js"]'); if (!s) { s = document.createElement('script'); s.src = '/assets/player.js'; document.head.appendChild(s); }
        var n = 0, t = setInterval(function () { if (window.WXPlayer || ++n > 100) { clearInterval(t); el._wait = false; if (window.WXPlayer) set(true); } }, 40);
        return;
      }
      open = o; hush(); clearTimeout(hide);
      if (o) { box.style.display = 'block'; if (!drawn) { drawn = true; WXPlayer.mount(box.querySelector('.wxpl'), M); } void box.offsetWidth; }
      else hide = setTimeout(function () { box.style.display = 'none'; }, 260);
      el.classList.toggle('open', o); peek.setAttribute('aria-expanded', String(o)); place();
      if (o) box.querySelector('.tk-top button').focus({ preventScroll: true });
      else if (el.contains(document.activeElement)) peek.focus({ preventScroll: true });
    }
    // drag up and down; a press that doesn't move opens it
    var from = null, moved = false;
    peek.addEventListener('pointerdown', function (e) { if (e.button) return; from = { p: e.clientY, y: y }; moved = false; try { peek.setPointerCapture(e.pointerId); } catch (x) {} });
    peek.addEventListener('pointermove', function (e) {
      if (!from || (!moved && Math.abs(e.clientY - from.p) < 7)) return;
      moved = true; el.classList.add('drag'); y = Math.max(0.05, Math.min(0.95, from.y + (e.clientY - from.p) / innerHeight)); place();
    });
    function drop() { if (from && moved) { el.classList.remove('drag'); try { localStorage.setItem(YKEY, y.toFixed(3)); } catch (x) {} } from = null; }
    peek.addEventListener('pointerup', drop); peek.addEventListener('pointercancel', drop);
    peek.addEventListener('click', function () { if (moved) { moved = false; return; } set(true); });
    box.querySelector('.tk-top button').addEventListener('click', function () { set(false); });
    addEventListener('pointerdown', function (e) { if (open && !el.contains(e.target)) set(false); }, true);
    addEventListener('keydown', function (e) { if (open && e.key === 'Escape') { e.stopPropagation(); set(false); } }, true);
    addEventListener('resize', place);
    function look() {
      var p = M.isOn(), i = M.track();
      if (p === on && i === tr) return;
      var first = on === null, t = M.tracks[i], news = p && (!on || i !== tr);
      on = p; tr = i;
      el.classList.toggle('on', p); el.style.setProperty('--c1', t.col[0]); el.style.setProperty('--c2', t.col[1]);
      say.children[0].textContent = t.th; say.children[1].textContent = 'กำลังเล่น';
      peek.setAttribute('aria-label', p ? 'เครื่องเล่นเพลง กำลังเล่น ' + t.th : 'เปิดเครื่องเล่นเพลง');
      if (news && !first) announce(); else { if (!p) hush(); place(); }
    }
    look();
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('ready'); }); });
    var calm = matchMedia('(prefers-reduced-motion: reduce)'), n = 0;
    var timer = setInterval(function () {
      if (!el.isConnected) return clearInterval(timer);
      if (document.hidden) return;
      if (++n % 4 === 0) look();
      if (!on || open) return;
      var still = calm.matches || root.classList.contains('wx-still'), L = still ? [0.4, 0.7, 0.5] : M.levels();
      for (var k = 0; k < 3; k++) bars[k].style.transform = 'scaleY(' + (0.22 + 0.78 * L[k]).toFixed(2) + ')';
    }, 90);
  }
  function boot() { var n = 0, t = setInterval(function () { if (window.WXMusic || ++n > 100) { clearInterval(t); start(); } }, 50); }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
})();
