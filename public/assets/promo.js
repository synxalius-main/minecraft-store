/* The big sliding banner at the top of the home page. Shows the banners set in the staff portal
   (Settings › แบนเนอร์หน้าแรก); while there are none, the newest products, ProxVoice and the open jobs.
   WXPromo.slide(banner) is also used by the staff portal for its preview. */
(function () {
  if (window.WXPromo) return;
  var css = '.promo{position:relative;z-index:2;padding:18px clamp(12px,2.4vw,32px) 6px;max-width:1440px;margin:0 auto;box-sizing:border-box}' +
    // opacity .999: were the banner fully opaque, Chrome would skip the moving background under it and cut away too much
    '.pm{opacity:.999;--h:clamp(360px,38vw,540px);position:relative;height:var(--h);border-radius:28px;overflow:hidden;isolation:isolate;background:#0c1216;border:1px solid color-mix(in srgb,var(--aura-a,#3ee58f) 36%,rgba(255,255,255,.12));box-shadow:0 30px 70px -38px rgba(0,0,0,.7),0 14px 60px -30px var(--aura-a,#3ee58f)}' +
    
    '.signed-in .pm{--h:clamp(260px,26vw,360px)}' +
    '.pm-track{display:flex;height:100%;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain}.pm-track::-webkit-scrollbar{display:none}' +
    '.pm-s{--o:0;position:relative;flex:0 0 100%;height:100%;box-sizing:border-box;scroll-snap-align:start;scroll-snap-stop:always;overflow:hidden;color:#fff;background:radial-gradient(70% 120% at 0% 100%,color-mix(in srgb,var(--pa) 72%,#000),transparent 70%),radial-gradient(70% 120% at 100% 0%,color-mix(in srgb,var(--pb) 66%,#000),transparent 72%),#0c1216}' +
    '.pm-bg{position:absolute;inset:0 -6%;width:112%;height:100%;max-width:none;object-fit:cover;transform:translateX(calc(var(--o)*5%))}' +
    '.pm-s.item .pm-bg{opacity:.5}' + // a tiny copy of the picture stretched over the slide: soft without a costly blur
    
    '.pm-s.text .pm-shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,9,12,.86),rgba(5,9,12,.62) 42%,transparent 78%),linear-gradient(0deg,rgba(5,9,12,.6),transparent 46%)}' +
    '.pm-pic{position:absolute;right:clamp(28px,5vw,84px);top:50%;width:min(46%,680px);aspect-ratio:16/10;transform:translate(calc(var(--o)*70px),-54%);border-radius:20px;overflow:hidden;box-shadow:0 30px 70px -20px rgba(0,0,0,.8),0 0 0 1px rgba(255,255,255,.2)}.pm-pic img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.pm-art{position:absolute;right:0;top:0;width:54%;height:100%;transform:translateX(calc(var(--o)*60px));-webkit-mask:linear-gradient(90deg,transparent,#000 40%);mask:linear-gradient(90deg,transparent,#000 40%);--ink-a:color-mix(in srgb,var(--pa) 60%,#fff)}' +
    '.pm-copy{position:absolute;left:0;bottom:0;width:min(48%,620px);box-sizing:border-box;padding:0 0 clamp(28px,4vw,56px) clamp(28px,5vw,72px);transform:translateX(calc(var(--o)*36px))}' +
    '.pm-copy h2{margin:0 0 10px;font-family:var(--display,inherit);font-size:clamp(1.7rem,3.3vw,3rem);line-height:1.2;font-weight:700;letter-spacing:-.005em;text-wrap:balance;text-shadow:0 2px 24px rgba(0,0,0,.5);overflow-wrap:anywhere}' +
    '.pm-copy p{margin:0 0 20px;font-size:clamp(.95rem,1.2vw,1.1rem);line-height:1.65;color:rgba(255,255,255,.9);text-shadow:0 1px 12px rgba(0,0,0,.6);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}' +
    '.signed-in .pm-copy h2{font-size:clamp(1.45rem,2.4vw,2.2rem)}.signed-in .pm-copy p{-webkit-line-clamp:2;margin-bottom:14px}' +
    '.pm-go{display:inline-flex;align-items:center;min-height:46px;padding:0 24px;border-radius:999px;font-weight:600;color:#0b1512;background:linear-gradient(100deg,#fff,color-mix(in srgb,var(--pa) 34%,#fff) 40%,#fff 60%,color-mix(in srgb,var(--pb) 34%,#fff) 80%,#fff) 0 0/200% 100%;animation:pmFlow 9s linear infinite;box-shadow:0 12px 34px -12px var(--pa);transition:transform .35s cubic-bezier(.3,1.6,.5,1)}@keyframes pmFlow{to{background-position:-200% 0}}' +
    '.pm-hit{position:absolute;inset:0;z-index:2;border-radius:inherit}.pm-s:hover .pm-go{transform:scale(1.04)}.pm-hit:focus-visible{outline:3px solid #fff;outline-offset:-8px}' +
    '.pm-bar{position:absolute;z-index:3;right:clamp(12px,2vw,24px);bottom:clamp(12px,2vw,22px);display:flex;align-items:center;gap:2px;padding:3px;border-radius:999px;color:#fff;background:rgba(9,13,16,.78);border:1px solid rgba(255,255,255,.2)}.pm-bar[hidden]{display:none}' +
    '.pm-bar button{display:grid;place-items:center;height:40px;min-width:40px;padding:0;border:0;border-radius:999px;background:none;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}.pm-bar button:hover{background:rgba(255,255,255,.14)}.pm-bar button:focus-visible{outline:2px solid #fff;outline-offset:-3px}' +
    '.pm-bar svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}' +
    '.pm-dots{display:flex}.pm-dots button{min-width:24px}.pm-dots i{display:block;width:8px;height:8px;border-radius:8px;overflow:hidden;background:rgba(255,255,255,.42);transition:width .45s cubic-bezier(.3,1.4,.45,1)}' +
    '.pm-dots [aria-current=true] i{width:34px}.pm-dots [aria-current=true] i::after{content:"";display:block;height:100%;width:100%;border-radius:8px;background:linear-gradient(90deg,var(--aura-a,#3ee58f),#fff);transform-origin:0 50%;transform:scaleX(var(--p,1))}' +
    '@media(max-width:760px){.promo{padding:12px 12px 4px}.pm{--h:clamp(420px,122vw,500px);border-radius:24px}.signed-in .pm{--h:clamp(330px,92vw,380px)}' +
    '.pm-copy,.signed-in .pm-copy{width:100%;padding:0 20px 70px}.pm-pic{left:16px;right:16px;top:16px;width:auto;height:44%;aspect-ratio:auto;transform:translateX(calc(var(--o)*40px))}.signed-in .pm-pic{height:38%}.pm-copy p{-webkit-line-clamp:2;margin-bottom:14px}.signed-in .pm-copy p{display:none}' +
    '.pm-s.text .pm-shade{background:linear-gradient(0deg,rgba(5,9,12,.94),rgba(5,9,12,.72) 44%,transparent 82%)}.pm-art{width:100%;height:58%;-webkit-mask:linear-gradient(#000 40%,transparent);mask:linear-gradient(#000 40%,transparent)}.pm-bar{right:50%;transform:translateX(50%)}}' +
    '.pm-pv .pm-s{height:220px;border-radius:18px}.pm-pv .pm-copy{width:62%;padding:0 0 20px 22px}.pm-pv .pm-copy h2{font-size:1.25rem;margin-bottom:4px}.pm-pv .pm-copy p{font-size:.82rem;margin-bottom:10px;-webkit-line-clamp:2;display:-webkit-box}.pm-pv .pm-go{min-height:34px;padding:0 16px;font-size:.82rem}.pm-pv .pm-hit{display:none}' +
    'html.wx-still .pm *{animation:none!important}@media(prefers-reduced-motion:reduce){.pm *{animation:none!important}}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  var COL = [['#12b98a', '#1f7fd6'], ['#7a5be0', '#d6508f'], ['#d9823a', '#b0365e'], ['#2f7fd6', '#22b3a4'], ['#c94a7a', '#5d58d0']];

  // b: { title, text, button, link, image, plain (picture only), item (a product: picture in a frame), art }
  function slide(b, i) {
    var c = COL[(i || 0) % COL.length], ext = /^https:/.test(b.link || '');
    var kind = b.item ? 'item' : b.image && b.plain ? 'plain' : 'text';
    return '<article class="pm-s ' + kind + '" style="--pa:' + c[0] + ';--pb:' + c[1] + '" role="group" aria-roledescription="สไลด์">' +
      (b.item ? '<canvas class="pm-bg" width="20" height="9" aria-hidden="true"></canvas>' : b.image ? '<img class="pm-bg" src="' + esc(b.image) + '" alt="" draggable="false"' + (i ? ' loading="lazy"' : ' fetchpriority="high"') + '>' : b.art ? '<canvas class="pm-art" data-scene="' + esc(b.art) + '" data-cell="5" data-seed="4" data-ink="ink-a" aria-hidden="true"></canvas>' : '') +
      (b.image && kind === 'text' ? '<div class="pm-shade"></div>' : '') +
      (b.item ? '<div class="pm-pic"><img src="' + esc(b.image) + '" alt="" draggable="false"></div>' : '') +
      (kind === 'plain' ? '' : '<div class="pm-copy"><h2>' + esc(b.title) + '</h2>' + (b.text ? '<p>' + esc(b.text) + '</p>' : '') + (b.link ? '<span class="pm-go">' + esc(b.button || 'ดูรายละเอียด') + '</span>' : '') + '</div>') +
      (b.link ? '<a class="pm-hit" draggable="false" href="' + esc(b.link) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + esc(b.title + (b.button ? ' · ' + b.button : '')) + '"></a>' : '') + '</article>';
  }

  function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var PAUSE = ic('M9 6v12M15 6v12'), PLAY = ic('M8 5.5v13l10-6.5z'), STAY = 6500;

  function mount(el, list) {
    el.innerHTML = '<div class="pm" role="region" aria-roledescription="carousel" aria-label="โปรโมชั่นและข่าวจาก Worlex"><div class="pm-track">' + list.map(slide).join('') + '</div>' +
      '<div class="pm-bar"' + (list.length < 2 ? ' hidden' : '') + '><button type="button" data-d="-1" aria-label="ก่อนหน้า">' + ic('M14.5 6 8.5 12l6 6') + '</button><div class="pm-dots">' +
      list.map(function (b, i) { return '<button type="button" data-i="' + i + '" aria-label="สไลด์ ' + (i + 1) + ': ' + esc(b.title) + '"><i></i></button>'; }).join('') +
      '</div><button type="button" class="pm-hold"></button><button type="button" data-d="1" aria-label="ถัดไป">' + ic('M9.5 6l6 6-6 6') + '</button></div></div>';
    var pm = el.firstChild, track = pm.firstChild, S = [].slice.call(track.children), dots = [].slice.call(pm.querySelectorAll('.pm-dots button')), hold = pm.querySelector('.pm-hold');
    if (window.WXArt) { var arts = pm.querySelectorAll('.pm-art'), draw = function () { arts.forEach(function (c) { WXArt.render(c); }); }, rt; draw(); addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(draw, 180); }); addEventListener('wx-theme', draw); }
    pm.querySelectorAll('.pm-pic img').forEach(function (im) {
      var c = im.closest('.pm-s').querySelector('.pm-bg'), put = function () { try { var g = c.getContext('2d'); g.filter = 'blur(1px)'; g.drawImage(im, -1, -1, 22, 11); } catch (e) {} };
      if (im.complete && im.naturalWidth) put(); else im.addEventListener('load', put);
    });
    var cur = -1, spent = 0, over = false, seen = true, calm = matchMedia('(prefers-reduced-motion: reduce)');
    var paused = false; try { paused = sessionStorage.getItem('wx-promo-hold') === '1'; } catch (e) {}
    function still() { return calm.matches || document.documentElement.classList.contains('wx-still'); }
    function setCur(i) {
      if (i === cur) return; cur = i; spent = 0;
      S.forEach(function (s, n) { s.inert = n !== i; });
      dots.forEach(function (d, n) { d.setAttribute('aria-current', String(n === i)); });
    }
    function go(i) { i = (i + S.length) % S.length; track.scrollTo({ left: i * track.clientWidth, behavior: still() ? 'auto' : 'smooth' }); }
    function onScroll() {
      var x = track.scrollLeft / (track.clientWidth || 1);
      if (!still()) S.forEach(function (s, n) { var o = n - x; if (o > -1.2 && o < 1.2) s.style.setProperty('--o', o.toFixed(3)); });
      setCur(Math.max(0, Math.min(S.length - 1, Math.round(x))));
    }
    var tickS = 0; track.addEventListener('scroll', function () { if (!tickS) tickS = requestAnimationFrame(function () { tickS = 0; onScroll(); }); }, { passive: true });
    function paintHold() { hold.innerHTML = paused ? PLAY : PAUSE; hold.setAttribute('aria-label', paused ? 'เลื่อนสไลด์อัตโนมัติ' : 'หยุดเลื่อนอัตโนมัติ'); hold.hidden = still(); }
    pm.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b === hold) { paused = !paused; try { sessionStorage.setItem('wx-promo-hold', paused ? '1' : '0'); } catch (x) {} paintHold(); }
      else go(b.dataset.d ? cur + +b.dataset.d : +b.dataset.i);
    });
    pm.addEventListener('keydown', function (e) { var d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); go(cur + d); } });
    pm.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') over = true; }); pm.addEventListener('pointerleave', function () { over = false; });
    track.addEventListener('touchstart', function () { spent = 0; }, { passive: true });
    // a mouse can drag it too; a drag doesn't count as a click on the banner
    var from = null, dragged = false;
    track.addEventListener('pointerdown', function (e) { dragged = false; if (e.pointerType === 'mouse' && !e.button) from = { x: e.clientX, l: track.scrollLeft, i: cur }; });
    addEventListener('pointermove', function (e) { if (!from) return; var dx = e.clientX - from.x; if (!dragged && Math.abs(dx) < 6) return; dragged = true; track.style.scrollSnapType = 'none'; track.scrollLeft = from.l - dx; });
    function up(e) { if (!from) return; var f = from; from = null; if (!dragged) return; var dx = e.clientX - f.x; go(Math.max(0, Math.min(S.length - 1, f.i + (dx < -60 ? 1 : dx > 60 ? -1 : 0)))); setTimeout(function () { track.style.scrollSnapType = ''; }, 550); }
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    track.addEventListener('click', function (e) { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true);
    addEventListener('resize', function () { track.scrollTo({ left: cur * track.clientWidth, behavior: 'auto' }); });
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { seen = es[es.length - 1].intersectionRatio > 0.4; }, { threshold: [0, 0.4, 0.6] }).observe(pm);
    paintHold(); onScroll();
    if (S.length > 1) setInterval(function () {
      var run = !paused && !over && seen && !from && !document.hidden && !still() && !pm.querySelector(':focus-visible');
      if (hold.hidden !== still()) paintHold();
      if (run) spent += 100;
      if (dots[cur]) dots[cur].style.setProperty('--p', still() || paused ? 1 : Math.min(1, spent / STAY).toFixed(3));
      if (run && spent >= STAY) { spent = 0; go(cur + 1); }
    }, 100);
  }
  var get = function (u) { return fetch(u).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
  function start() {
    var el = document.getElementById('promo'); if (!el) return;
    get('/api/site/banners').then(function (d) {
      if (d && d.banners && d.banners.length) return mount(el, d.banners);
      return get('/api/products?limit=4&sort=new').then(function (p) {
        var items = ((p && p.items) || []).filter(function (x) { return x.thumbnail_url; }).slice(0, 3).map(function (x) {
          var line = String(x.description || '').split('\n').map(function (s) { return s.replace(/^[•\-*\s]+/, '').trim(); }).filter(Boolean)[0] || x.category || '';
          return { item: true, title: x.name, text: line, image: x.thumbnail_url, link: '/shop?product=' + encodeURIComponent(x.id), button: Number(x.price) > 0 ? 'ดูสินค้า ฿' + Number(x.price).toLocaleString('th-TH') : 'โหลดฟรี' };
        });
        mount(el, items.concat([
          { title: 'คุยกับเพื่อนตามระยะในเกม', text: 'ProxVoice ยืนใกล้ได้ยินชัด เดินห่างเสียงค่อย ๆ เบาลง เปิดในเบราว์เซอร์ได้เลย', art: 'waves', link: '/shop#voice', button: 'เปิด ProxVoice' },
          { title: 'มาสร้างของเล่นใหม่กับเรา', text: 'ดูตำแหน่งที่เปิดรับและส่งใบสมัครเข้าทีม Worlex ได้ทางเว็บ', art: 'cube', link: '/apply', button: 'ดูตำแหน่งงาน' }]));
      });
    });
  }
  window.WXPromo = { slide: slide };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', start); else start();
})();
