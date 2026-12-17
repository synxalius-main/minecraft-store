// Shared by every page: Supabase client, icons, nav state, small helpers.
(function () {
  const S = window.SITE;
  const sb = window.supabase?.createClient(S.SUPABASE_URL, S.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });

  const ICONS = {
    logo: '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><circle cx="20" cy="20" r="17" stroke="currentColor" stroke-width="3"/><g fill="currentColor"><rect x="11" y="11" width="5" height="5"/><rect x="17.5" y="17.5" width="5" height="5"/><rect x="24" y="24" width="5" height="5"/><rect x="24" y="11" width="5" height="5" opacity=".35"/><rect x="11" y="24" width="5" height="5" opacity=".35"/></g></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m3 7 9 6 9-6"/></svg>',
    key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-3 3 3 3m-6 0 2 2"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    discord: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18.2 18.2 0 0 0-5.5 0L8.6 3a19.5 19.5 0 0 0-4.9 1.4C.6 9 -.3 13.5.1 18a19.7 19.7 0 0 0 6 3l1.3-2a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12.1 0l.5.4a12.7 12.7 0 0 1-2 1l1.3 2a19.6 19.6 0 0 0 6-3c.5-5.2-.8-9.7-3.5-13.6ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z"/></svg>',
    google: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" opacity=".75"/><path d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" opacity=".55"/><path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 6 12 6Z" opacity=".9"/></svg>',
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    tree: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="3" width="6" height="5"/><rect x="3" y="16" width="6" height="5"/><rect x="15" y="16" width="6" height="5"/><path d="M12 8v4M6 16v-4h12v4"/></svg>',
    brief: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="7" width="18" height="13"/><path d="M9 7V4h6v3M3 13h18"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4V4Zm16 0h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6V4Z"/></svg>',
    wallet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h16a2 2 0 0 1 2 2v10H3V7Z"/><path d="M3 7l12-3v3M16 13h2"/></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    receipt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>'
  };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fillIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach(el => { if (!el.dataset.done) { el.insertAdjacentHTML('afterbegin', ICONS[el.dataset.icon] || ''); el.dataset.done = '1'; } });
    root.querySelectorAll('[data-brand]').forEach(el => { el.textContent = S.COMPANY_NAME; });
    root.querySelectorAll('[data-store-link]').forEach(el => { el.href = el.dataset.storeLink || '/shop'; });
    applySettings(root);
  }

  // Site settings (Discord invite...) are edited in the staff portal and served by the API.
  // The last known value is kept in localStorage so links show without waiting.
  let settings = null;
  try { settings = JSON.parse(localStorage.getItem('wx-site') || 'null'); } catch (e) {}
  function applySettings(root = document) {
    const invite = settings?.discordInvite || S.DISCORD_INVITE || '';
    root.querySelectorAll('[data-discord-invite]').forEach(el => {
      el.hidden = !invite;
      if (invite) el.href = invite;
    });
  }
  async function loadSettings() {
    try {
      const r = await fetch(S.STORE_URL + '/api/site/settings');
      if (!r.ok) return;
      settings = await r.json();
      localStorage.setItem('wx-site', JSON.stringify(settings));
      applySettings();
    } catch (e) {}
  }

  // Nav: "เข้าสู่ระบบ" becomes "บัญชีของฉัน" when signed in.
  // Shows [data-member] or [data-guest] elements. The page guesses before first paint
  // from local storage; this confirms it (an expired session turns back to guest).
  async function navState() {
    if (!sb) return;
    const { data } = await sb.auth.getSession();
    document.documentElement.classList.toggle('signed-in', !!data.session);
    if (data.session && document.querySelector('[data-staff]')) {
      try { const me = await storeApi('/api/staff/me'); document.documentElement.classList.toggle('is-staff', !!me.staff); localStorage.setItem('wx-staff', me.staff ? '1' : '0'); } catch (e) {}
    }
  }
  sb?.auth.onAuthStateChange((_e, session) => document.documentElement.classList.toggle('signed-in', !!session));

  function reveal() {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) return els.forEach(e => e.classList.add('in'));
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 });
    els.forEach(e => io.observe(e));
  }

  // Cards in a grid rise one after another: give each child its place in line (--i), also for ones added later.
  const STAGGER = '.actions-grid,.hub-stats,.prod-row,.org-level,.org-tree,.wings,.wing-depts';
  function stagger(root = document) {
    root.querySelectorAll?.(STAGGER).forEach(g => [...g.children].forEach((c, i) => c.style.setProperty('--i', Math.min(i, 12))));
  }
  function watchStagger() {
    stagger();
    new MutationObserver(ms => { for (const m of ms) if (m.addedNodes.length) { const t = m.target; if (t.matches?.(STAGGER)) stagger(t.parentNode); else stagger(t); } })
      .observe(document.body, { childList: true, subtree: true });
  }

  // Animate the first number in a label from 0 up to its value ("฿1,250.00", "3 ชิ้น").
  function countUp(el, text) {
    if (!el) return;
    const m = /\d[\d,]*(\.\d+)?/.exec(text);
    if (!m || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return; }
    const target = parseFloat(m[0].replace(/,/g, '')), dec = m[1] ? m[1].length - 1 : 0, comma = m[0].includes(',');
    const fmt = v => comma ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec);
    const pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length), t0 = performance.now(), dur = 800;
    el.classList.add('count-up');
    (function step(now) {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + fmt(target * e) + post;
      if (p < 1) requestAnimationFrame(step); else el.textContent = text;
    })(t0);
  }

  // Store API call with the signed-in user's token (store must allow this origin in CORS_ORIGINS).
  async function storeApi(path) {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('Not signed in');
    const res = await fetch(S.STORE_URL + path, { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: 'no-store' });
    const body = await res.json().catch(() => null);
    if (!res.ok || body?.success === false) throw new Error(body?.message || `HTTP ${res.status}`);
    return body;
  }

  // Where to go after signing in: ?next=/shop etc. Only paths on this site.
  function nextPath(fallback = '/account') {
    const n = new URLSearchParams(location.search).get('next') || '';
    return /^\/(?!\/)[^\s\\]*$/.test(n) ? n : fallback;
  }

  // Phones: the top links move to a tab bar at the bottom of the screen (like the shop).
  function tabbar() {
    if (!document.querySelector('header.nav') || document.querySelector('.tabbar')) return;
    const path = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const tabs = [
      ['/', 'home', 'หน้าแรก'],
      ['/shop', 'bag', 'ร้านค้า'],
      ['/team', 'tree', 'องค์กร'],
      ['/staff', 'brief', 'พนักงาน', 'data-staff'],
      ['/account', 'user', 'บัญชี', 'data-member'],
      ['/login', 'user', 'เข้าสู่ระบบ', 'data-guest']
    ];
    const nav = document.createElement('nav');
    nav.className = 'tabbar'; nav.setAttribute('aria-label', 'เมนูหลัก');
    nav.innerHTML = tabs.map(([href, icon, label, attr]) =>
      `<a href="${href}" ${attr || ''} ${path === href ? 'aria-current="page"' : ''}>${ICONS[icon]}<span>${label}</span></a>`).join('');
    document.body.appendChild(nav);
    document.body.classList.add('has-tabbar');
  }

  window.App = { sb, S, $, esc, ICONS, storeApi, fillIcons, nextPath, countUp };
  document.addEventListener('DOMContentLoaded', () => {
    tabbar(); fillIcons(); navState(); reveal(); watchStagger(); if (document.querySelector('[data-discord-invite]')) loadSettings();
    const y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();
  });
})();
