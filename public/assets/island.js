// Phones: the bottom tab bar becomes a floating pill ("island") that shows the current tab,
// and springs open into the full menu when tapped. Works on the company tab bar (links, built
// by app.js) and the shop tab bar (buttons with .active). Desktop is untouched: the tab bar is
// display:none there and this script only restyles it.
(function () {
  const CSS = `
.tabbar.island{--isl:color-mix(in srgb,var(--aura-a,#3ee58f) 70%,#fff);left:50%!important;right:auto!important;bottom:calc(12px + env(safe-area-inset-bottom))!important;top:auto!important;
  padding:0!important;border:1px solid rgba(255,255,255,.09)!important;border-radius:26px;background:#0b0c0d!important;color:#fff;
  -webkit-backdrop-filter:none!important;backdrop-filter:none!important;overflow:hidden;transform:translateX(-50%);z-index:90!important;
  box-shadow:0 14px 40px -10px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.25);grid-auto-flow:initial!important;grid-auto-columns:initial!important}
.tabbar.island.ready{transition:width .5s cubic-bezier(.32,1.35,.45,1),height .5s cubic-bezier(.32,1.35,.45,1),border-radius .5s cubic-bezier(.32,1.35,.45,1),box-shadow .3s}
.tabbar.island.ready:not(.open){transition-duration:.38s;transition-timing-function:cubic-bezier(.3,1.2,.5,1)}
.tabbar.island.open{border-radius:30px;box-shadow:0 22px 60px -12px rgba(0,0,0,.65),0 0 0 1px color-mix(in srgb,var(--isl) 30%,transparent)}
.tabbar.island.press{transform:translateX(-50%) scale(.96);transition:transform .12s}
.tabbar.island .isl-peek{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:none;border:0;padding:0;margin:0;color:#fff;
  font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:opacity .2s,filter .2s}
.tabbar.island .isl-peek::before{display:none!important}
.isl-peek-in{display:inline-flex;align-items:center;gap:9px;padding:0 16px 0 18px;white-space:nowrap;font-size:.86rem;font-weight:600;letter-spacing:.01em}
.isl-peek-in svg{width:20px;height:20px;color:var(--isl);flex:none}
.isl-peek-in .isl-more{display:inline-flex;gap:3px;margin-left:4px}
.isl-peek-in .isl-more i{width:4px;height:4px;border-radius:50%;background:rgba(255,255,255,.45)}
.isl-peek-in .isl-cnt{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:var(--isl);color:#07130f;font-size:.66rem;font-weight:800;display:grid;place-items:center}
.isl-peek-in .isl-live{width:7px;height:7px;border-radius:50%;background:var(--isl);box-shadow:0 0 0 0 color-mix(in srgb,var(--isl) 60%,transparent);animation:islPulse 2s infinite}
@keyframes islPulse{70%{box-shadow:0 0 0 7px transparent}100%{box-shadow:0 0 0 0 transparent}}
.tabbar.island.open .isl-peek{opacity:0;filter:blur(6px);pointer-events:none}
.tabbar.island .isl-items{position:absolute;left:0;top:0;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;padding:10px;box-sizing:border-box}
.tabbar.island:not(.open) .isl-items{pointer-events:none}
.tabbar.island .isl-items > *{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;height:60px;
  border-radius:20px;color:rgba(255,255,255,.62)!important;background:none;font-size:.7rem;font-weight:500;text-decoration:none;
  opacity:0;transform:translateY(8px) scale(.8);filter:blur(4px);transition:opacity .22s,transform .3s cubic-bezier(.3,1.4,.5,1),filter .22s,background .15s}
.tabbar.island .isl-items > [hidden]{display:none!important}
.tabbar.island .isl-items > *::before{display:none!important}
.tabbar.island .isl-items svg{width:22px;height:22px}
.tabbar.island.open .isl-items > *{opacity:1;transform:none;filter:none;transition-delay:calc(var(--k,0) * 28ms + 90ms)}
.tabbar.island .isl-items > :active{background:rgba(255,255,255,.08)}
.tabbar.island .isl-items > [aria-current],.tabbar.island .isl-items > .active{color:var(--isl)!important;background:color-mix(in srgb,var(--isl) 16%,transparent)}
.tabbar.island .tab-badge{top:6px!important;border-radius:9px!important;background:var(--isl)!important;color:#07130f!important}
.isl-scrim{position:fixed;inset:0;z-index:89;background:rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:opacity .3s;-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
.isl-scrim.on{opacity:1;pointer-events:auto}
@media (prefers-reduced-motion:reduce){.tabbar.island.ready,.tabbar.island .isl-items > *{transition-duration:.01s!important;transition-delay:0s!important}.isl-live{animation:none!important}}
`;
  const MENU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>';

  function enhance(nav) {
    if (!nav || nav.classList.contains('island')) return;
    if (!document.getElementById('isl-css')) {
      const st = document.createElement('style'); st.id = 'isl-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    const items = document.createElement('div');
    items.className = 'isl-items'; items.id = 'islItems';
    while (nav.firstChild) items.appendChild(nav.firstChild);
    const peek = document.createElement('button');
    peek.type = 'button'; peek.className = 'isl-peek';
    peek.setAttribute('aria-expanded', 'false'); peek.setAttribute('aria-controls', 'islItems');
    nav.append(peek, items); nav.classList.add('island');
    const scrim = document.createElement('div'); scrim.className = 'isl-scrim'; document.body.appendChild(scrim);

    let open = false, sizing = false, y0 = 0;
    const visible = () => [...items.children].filter(el => !el.hidden && getComputedStyle(el).display !== 'none');
    const label = el => {
      const spans = [...el.querySelectorAll('span')].filter(s => !s.classList.contains('ti') && !s.classList.contains('tab-badge') && s.textContent.trim());
      return (spans[0] || el).textContent.trim();
    };
    function renderPeek() {
      const cur = items.querySelector('[aria-current], .active');
      const badge = [...items.querySelectorAll('.tab-badge')].map(b => parseInt(b.textContent, 10) || 0).reduce((a, b) => a + b, 0);
      const live = document.body.classList.contains('in-voice') || !!document.querySelector('.voice-bar:not([hidden])');
      peek.innerHTML = `<span class="isl-peek-in">${cur?.querySelector('svg')?.outerHTML || MENU}<span>${cur ? label(cur) : 'เมนู'}</span>${badge ? `<span class="isl-cnt">${badge}</span>` : ''}${live ? '<span class="isl-live"></span>' : ''}<span class="isl-more" aria-hidden="true"><i></i><i></i><i></i></span></span>`;
      peek.setAttribute('aria-label', `เมนู: ${cur ? label(cur) : 'เปิดเมนู'}${badge ? `, ตะกร้า ${badge} ชิ้น` : ''}`);
      visible().forEach((el, k) => el.style.setProperty('--k', k));
      size();
    }
    function size() {
      if (sizing) return; sizing = true;
      const W = Math.min(innerWidth - 20, 460);
      items.style.width = W + 'px';
      const pin = peek.firstElementChild;
      const w = open ? W : Math.min(W, Math.ceil(pin ? pin.offsetWidth : 140));
      const h = open ? items.offsetHeight : 50;
      nav.style.width = w + 'px'; nav.style.height = h + 'px';
      items.style.left = ((w - W) / 2) + 'px';
      sizing = false;
    }
    function setOpen(v) {
      if (open === v) return;
      open = v; nav.classList.toggle('open', v); scrim.classList.toggle('on', v);
      peek.setAttribute('aria-expanded', String(v));
      if ('inert' in items) items.inert = !v;
      if (v) { y0 = scrollY; navigator.vibrate?.(6); }
      size();
      if (v) requestAnimationFrame(() => (items.querySelector('[aria-current], .active') || visible()[0])?.focus({ preventScroll: true }));
    }
    if ('inert' in items) items.inert = true;
    peek.addEventListener('pointerdown', () => nav.classList.add('press'));
    addEventListener('pointerup', () => nav.classList.remove('press'));
    addEventListener('pointercancel', () => nav.classList.remove('press'));
    peek.addEventListener('click', () => setOpen(true));
    items.addEventListener('click', () => setTimeout(() => setOpen(false), 60));
    scrim.addEventListener('click', () => setOpen(false));
    addEventListener('keydown', e => { if (e.key === 'Escape' && open) { setOpen(false); peek.focus(); } });
    addEventListener('scroll', () => { if (open && Math.abs(scrollY - y0) > 30) setOpen(false); }, { passive: true });
    addEventListener('resize', size);
    new MutationObserver(renderPeek).observe(items, { subtree: true, attributes: true, attributeFilter: ['class', 'aria-current', 'hidden', 'data-n'], childList: true, characterData: true });
    document.fonts?.ready.then(size);
    renderPeek();
    requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.add('ready')));
  }
  window.WXIsland = { enhance };
  const run = () => enhance(document.querySelector('nav.tabbar'));
  if (document.querySelector('nav.tabbar')) run();
  document.addEventListener('DOMContentLoaded', run);
})();
