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
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>',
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
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 15v5h16v-5"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4m8-4v4"/></svg>',
    leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4m8-4v4M9.5 15h5"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c.8-3.4 3.2-5.2 6-5.2s5.2 1.8 6 5.2"/><path d="M16 4.8a3 3 0 0 1 0 6M18 14.6c1.6.7 2.6 2.4 3 5.4"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/></svg>'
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

  const who = (u) => {
    const m = u?.user_metadata || {};
    const name = m.username || m.custom_claims?.global_name || m.full_name || m.name || (u?.email || '').split('@')[0] || 'ผู้ใช้';
    const pic = m.custom_avatar || m.avatar_url || m.picture || '';
    return { name, pic: /^https?:\/\//.test(pic) ? pic : '', email: u?.email || '' };
  };
  const avatarHtml = ({ name, pic }) => pic ? `<img src="${esc(pic)}" alt="" referrerpolicy="no-referrer">` : esc(name.slice(0, 1).toUpperCase());

  // Desktop: the "บัญชีของฉัน" button becomes the signed-in person's picture and name,
  // opening a menu with the places people go most (staff area, account, shop, library, sign out).
  async function navMe() {
    const links = document.querySelector('header.nav .nav-links');
    if (!sb || !links || links.querySelector('.nav-me')) return;
    const { data } = await sb.auth.getSession();
    const u = data.session?.user; if (!u) return;
    const anchor = links.querySelector('a[data-member][href="/account"]') || links.querySelector('#logoutBtn');
    if (!anchor) return;
    const p = who(u), here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const item = (href, icon, label, attr = '') => `<a href="${href}" role="menuitem" ${attr} ${here === href ? 'aria-current="page"' : ''}>${ICONS[icon] || ''}<span>${label}</span></a>`;
    const box = document.createElement('div');
    box.className = 'nav-me'; box.setAttribute('data-member', '');
    box.innerHTML = `<button type="button" aria-haspopup="menu" aria-expanded="false" title="บัญชีของฉัน">
        <span class="avatar">${avatarHtml(p)}</span><span class="nm-name">${esc(p.name)}</span>${ICONS.chev.replace('<svg', '<svg class="nm-chev"')}</button>
      <div class="nm-menu" role="menu" aria-label="บัญชีของฉัน">
        <div class="nm-head"><span class="avatar">${avatarHtml(p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.email)}</small></span></div>
        ${item('/staff', 'brief', 'พื้นที่พนักงาน', 'data-staff')}
        ${item('/account', 'gear', 'ตั้งค่าและโปรไฟล์')}
        ${item('/shop', 'bag', 'ร้านค้า')}
        ${item('/shop#library', 'file', 'คลังแอดออนของฉัน')}
        <hr><button type="button" role="menuitem" class="danger" data-nm="out">${ICONS.logout}<span>ออกจากระบบ</span></button>
      </div>`;
    anchor.after(box); anchor.classList.add('nm-replaced');
    const btn = box.querySelector('button'), menu = box.querySelector('.nm-menu');
    const items = () => [...menu.querySelectorAll('[role=menuitem]')].filter(el => el.offsetParent !== null);
    const open = (focusFirst) => { box.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); if (focusFirst) items()[0]?.focus(); };
    const close = (refocus) => { if (!box.classList.contains('open')) return; box.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); if (refocus) btn.focus(); };
    btn.addEventListener('click', () => box.classList.contains('open') ? close() : open());
    btn.addEventListener('keydown', e => { if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(true); } });
    menu.addEventListener('keydown', e => {
      const list = items(), i = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus(); }
      else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus(); }
      else if (e.key === 'End') { e.preventDefault(); list[list.length - 1]?.focus(); }
      else if (e.key === 'Tab') close();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(true); });
    document.addEventListener('pointerdown', e => { if (!box.contains(e.target)) close(); });
    menu.querySelector('[data-nm=out]').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try { await sb.auth.signOut(); } catch (err) {}
      localStorage.removeItem('wx-staff'); location.replace('/');
    });
    // A new profile picture or name shows up here without reloading the page.
    sb.auth.onAuthStateChange((_e, s) => {
      if (!s?.user) return;
      const q = who(s.user);
      box.querySelectorAll('.avatar').forEach(a => { a.innerHTML = avatarHtml(q); });
      box.querySelectorAll('.nm-name,.nm-head b').forEach(n => { n.textContent = q.name; });
    });
  }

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
    const res = await fetch(S.STORE_URL + path, { headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: 'no-store' }).catch(() => { throw new Error('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); });
    const body = await res.json().catch(() => null);
    if (res.status >= 500) throw new Error('เซิร์ฟเวอร์ขัดข้องชั่วคราว ลองใหม่อีกครั้ง');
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
      ['/account', 'gear', 'ตั้งค่า', 'data-member'],
      ['/login', 'user', 'เข้าสู่ระบบ', 'data-guest']
    ];
    const nav = document.createElement('nav');
    nav.className = 'tabbar'; nav.setAttribute('aria-label', 'เมนูหลัก');
    nav.innerHTML = tabs.map(([href, icon, label, attr]) =>
      `<a href="${href}" ${attr || ''} ${path === href ? 'aria-current="page"' : ''}>${ICONS[icon]}<span>${label}</span></a>`).join('');
    document.body.appendChild(nav);
    document.body.classList.add('has-tabbar');
  }

  // Top bar: a glass bar that turns into a floating pill once the page scrolls (its height never
  // changes, so nothing below jumps). Desktop: "แผนผังองค์กร" and "สมัครงาน" fold into a "บริษัท"
  // mega menu. Phones: a menu button opens a full-screen menu whose lines rise one after another.
  const PROXVOICE = 'https://proxvoice.maythawin-sae.workers.dev';
  const I_MENU = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16M4 16h10"/></svg>';
  const I_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  const I_OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  function siteNav() {
    const header = document.querySelector('header.nav'), links = header?.querySelector('.nav-links');
    if (!links || header.classList.contains('nav-pro')) return;
    header.classList.add('nav-pro');
    const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const cur = (href) => here === href ? 'aria-current="page"' : '';
    const ext = (href) => /^https?:/.test(href) ? 'target="_blank" rel="noopener"' : '';

    // Scroll: pill on, pill off. One rAF per frame at most.
    let ticking = false;
    const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { header.classList.toggle('scrolled', scrollY > 24); ticking = false; }); };
    addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // Desktop mega menu
    const team = links.querySelector('a[href="/team"]'), apply = links.querySelector('a[href="/apply"]');
    if (team) {
      const items = [
        ['/team', 'tree', 'แผนผังองค์กร', 'ผู้บริหารและทุกแผนกของบริษัท'],
        ['/apply', 'brief', 'สมัครงาน', 'ดูตำแหน่งที่เปิดรับและส่งใบสมัคร'],
        ['/shop', 'bag', 'ร้านค้า', 'แอดออนมายคราฟจากครีเอเตอร์ของเรา'],
        [PROXVOICE, 'mic', 'ProxVoice', 'คุยเสียงตามระยะในเกม เปิดในเบราว์เซอร์ได้เลย']
      ];
      const mega = document.createElement('div');
      mega.className = 'mega';
      const on = here === '/team' || here === '/apply';
      mega.innerHTML = `<button type="button" class="mega-btn" aria-expanded="false" aria-controls="megaPanel" ${on ? 'data-current' : ''}>บริษัท${ICONS.chev.replace('<svg', '<svg class="mega-chev"')}</button>
        <div class="mega-panel" id="megaPanel" role="region" aria-label="บริษัท">
          <div class="mega-list">${items.map(([h, ic, t, d], i) => `<a class="mega-item" href="${h}" ${cur(h)} ${ext(h)} style="--i:${i}"><span class="mega-ic">${ICONS[ic]}</span><span><b>${t}${ext(h) ? I_OUT : ''}</b><small>${d}</small></span></a>`).join('')}</div>
          <a class="mega-feature" href="/apply" style="--i:4"><span class="mf-bg" aria-hidden="true"><i style="--x:12%;--d:0s"></i><i style="--x:30%;--d:-2.6s"></i><i style="--x:52%;--d:-5.1s"></i><i style="--x:70%;--d:-1.3s"></i><i style="--x:86%;--d:-3.8s"></i><i style="--x:42%;--d:-6.4s"></i></span><span class="mega-tag">เปิดรับสมัคร</span><span class="mf-logo" aria-hidden="true"></span><b>ร่วมงานกับ ${esc(S.COMPANY_NAME || 'WORLEX GROUP')}</b><small>เลือกแผนกที่ใช่ ส่งใบสมัครได้ในไม่กี่นาที</small><span class="mega-go">ดูตำแหน่งว่าง ${ICONS.arrow}</span></a>
        </div>`;
      team.before(mega); team.remove(); apply?.remove();
      const btn = mega.querySelector('.mega-btn');
      let t = 0;
      const set = (open) => { clearTimeout(t); mega.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
      btn.addEventListener('click', () => set(!mega.classList.contains('open')));
      const hover = matchMedia('(hover: hover) and (pointer: fine)');
      mega.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && hover.matches) { clearTimeout(t); t = setTimeout(() => set(true), 80); } });
      mega.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { clearTimeout(t); t = setTimeout(() => set(false), 220); } });
      document.addEventListener('pointerdown', (e) => { if (!mega.contains(e.target)) set(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mega.classList.contains('open')) { set(false); btn.focus(); } });
      mega.addEventListener('focusout', (e) => { if (!mega.contains(e.relatedTarget)) set(false); });
    }

    // Phone full-screen menu
    const burger = document.createElement('button');
    burger.type = 'button'; burger.className = 'nav-burger'; burger.setAttribute('aria-label', 'เปิดเมนู');
    burger.setAttribute('aria-expanded', 'false'); burger.setAttribute('aria-controls', 'navSheet');
    burger.innerHTML = I_MENU;
    links.append(burger);
    const rows = [
      ['/', 'หน้าแรก', ''],
      ['/shop', 'ร้านค้า', ''],
      ['/team', 'แผนผังองค์กร', ''],
      ['/apply', 'สมัครงาน', ''],
      [PROXVOICE, 'ProxVoice', ''],
      ['/staff', 'พื้นที่พนักงาน', 'data-staff'],
      ['/account', 'ตั้งค่า', 'data-member'],
      ['/login', 'เข้าสู่ระบบ', 'data-guest']
    ];
    const sheet = document.createElement('div');
    sheet.className = 'nav-sheet'; sheet.id = 'navSheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'เมนู');
    sheet.innerHTML = `<div class="ns-top"><a class="logo" href="/" aria-label="หน้าแรก"><img class="wordmark" src="/assets/logo-white.png" alt="Worlex Group" width="540" height="177"></a>
        <button type="button" class="ns-close" aria-label="ปิดเมนู">${I_X}</button></div>
      <nav class="ns-links" aria-label="เมนูหลัก">${rows.map(([h, t, a], i) => `<a href="${h}" ${a} ${cur(h)} ${ext(h)} style="--i:${i}"><span>${t}</span>${ext(h) ? I_OUT : ICONS.arrow}</a>`).join('')}</nav>
      <p class="ns-foot" style="--i:${rows.length}">© <span>${new Date().getFullYear()}</span> ${esc(S.COMPANY_NAME || 'WORLEX GROUP')}</p>`;
    document.body.append(sheet);
    const close = sheet.querySelector('.ns-close');
    let shut = 0;
    const openSheet = () => {
      clearTimeout(shut); sheet.hidden = false; sheet.classList.remove('closing');
      requestAnimationFrame(() => sheet.classList.add('open'));
      document.documentElement.classList.add('ns-lock'); burger.setAttribute('aria-expanded', 'true'); close.focus();
    };
    const closeSheet = (refocus = true) => {
      if (sheet.hidden) return;
      sheet.classList.remove('open'); sheet.classList.add('closing');
      document.documentElement.classList.remove('ns-lock'); burger.setAttribute('aria-expanded', 'false');
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      shut = setTimeout(() => { sheet.hidden = true; sheet.classList.remove('closing'); }, reduce ? 0 : 260);
      if (refocus) burger.focus();
    };
    burger.addEventListener('click', openSheet);
    close.addEventListener('click', () => closeSheet());
    sheet.addEventListener('click', (e) => { if (e.target.closest('.ns-links a')) closeSheet(false); });
    sheet.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
      if (e.key !== 'Tab') return;
      const f = [...sheet.querySelectorAll('a,button')].filter(el => el.offsetParent !== null);
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    // Rotating a tablet past the phone width closes it, so it never sits over the desktop bar.
    matchMedia('(min-width: 721px)').addEventListener('change', (m) => { if (m.matches) closeSheet(false); });
    // Back from a page restored out of the bfcache: no stale open menu.
    addEventListener('pageshow', () => closeSheet(false));
  }

  // A failed load, said plainly, with a way to try again. Returns HTML; the button reloads the page
  // unless the caller wires [data-retry] itself.
  function failBox(text = 'โหลดข้อมูลไม่สำเร็จ', sub = 'เซิร์ฟเวอร์ขัดข้องหรืออินเทอร์เน็ตหลุด ลองใหม่อีกครั้ง') {
    return `<div class="fail-box" role="alert"><b>${esc(text)}</b><span>${esc(sub)}</span><button type="button" class="btn btn-sm" data-retry>ลองใหม่</button></div>`;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest?.('[data-retry]'); if (b && !b.onclick && !b.dataset.wired) location.reload(); });

  // Small notices at the bottom of the screen (company pages). kind: '' | 'ok' | 'err'.
  function toast(text, kind = '') {
    let box = document.querySelector('.toasts');
    if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.setAttribute('role', 'status'); box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast' + (kind ? ' ' + kind : ''); t.textContent = text;
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, kind === 'err' ? 5200 : 3200);
  }
  // Calls to the store API that change something (POST/PUT/DELETE), with the user's token.
  async function storeSend(path, { method = 'POST', body } = {}) {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new Error('Not signed in');
    const isForm = body instanceof FormData;
    const res = await fetch(S.STORE_URL + path, { method, headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}) },
      body: body == null ? undefined : isForm ? body : JSON.stringify(body) }).catch(() => { throw new Error('เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); });
    const out = await res.json().catch(() => null);
    if (res.status >= 500) throw new Error('เซิร์ฟเวอร์ขัดข้องชั่วคราว ลองใหม่อีกครั้ง');
    if (!res.ok || out?.success === false) throw new Error(out?.message || `HTTP ${res.status}`);
    return out;
  }

  window.App = { sb, S, $, esc, ICONS, storeApi, storeSend, fillIcons, nextPath, countUp, toast, failBox };
  document.addEventListener('DOMContentLoaded', () => {
    tabbar(); siteNav(); fillIcons(); navState(); navMe(); reveal(); watchStagger(); if (document.querySelector('[data-discord-invite]')) loadSettings();
    const y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();
  });
})();
