// Installed web app (home screen / desktop app): ask for notification permission as soon as a
// signed-in user opens it, and keep this device's push subscription registered with the server.
// Browsers that only allow the prompt after a tap (Safari on iPhone/iPad, Firefox) get a small card
// with an "เปิด" button instead. In a normal browser tab nothing happens here; pages keep their own
// "เปิดแจ้งเตือน" buttons.
(function () {
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
  const SKEY = 'sb-czuqcewdobkobohavbwo-auth-token', LATER = 'wx-push-later';

  async function token() {
    try { const s = await window.App?.sb?.auth.getSession(); if (s?.data?.session) return s.data.session.access_token; } catch (e) {}
    try { const s = JSON.parse(localStorage.getItem(SKEY) || 'null'); if (s?.access_token && (!s.expires_at || s.expires_at * 1000 > Date.now())) return s.access_token; } catch (e) {}
    return null;
  }
  const b64u = k => { const p = '='.repeat((4 - k.length % 4) % 4); const raw = atob((k + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map(c => c.charCodeAt(0))); };

  // Subscribe this device (permission already granted) and tell the server, once per user per session.
  async function register(force) {
    const t = await token(); if (!t) return false;
    const reg = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    const mark = 'wx-push-sent:' + t.slice(-12);
    if (sub && !force && sessionStorage.getItem(mark)) return true;
    if (!sub) {
      const { publicKey } = await (await fetch('/api/push/key')).json();
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(publicKey) });
    }
    const r = await fetch('/api/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ subscription: sub.toJSON() }) });
    if (!r.ok) return false;
    try { sessionStorage.setItem(mark, '1'); } catch (e) {}
    window.dispatchEvent(new CustomEvent('wx-push', { detail: { on: true } }));
    return true;
  }
  async function ask() {
    const perm = await Notification.requestPermission();
    if (perm === 'granted') { hideCard(); await register(true); return true; }
    if (perm === 'denied') hideCard();
    return false;
  }

  // ---- fallback card (needs a tap) ----
  let card = null;
  function hideCard() { if (!card) return; card.classList.remove('on'); setTimeout(() => card?.remove(), 300); card = null; }
  function showCard() {
    if (card || document.getElementById('wxPushCard')) return;
    if (!document.getElementById('wx-push-css')) {
      const st = document.createElement('style'); st.id = 'wx-push-css';
      st.textContent = `
.wx-push{position:fixed;left:50%;bottom:calc(76px + env(safe-area-inset-bottom));z-index:95;width:min(420px,calc(100vw - 24px));display:flex;align-items:center;gap:12px;
  padding:14px 14px 14px 16px;background:#0b0c0d;color:#fff;border:1px solid rgba(255,255,255,.1);border-radius:22px;box-shadow:0 18px 50px -12px rgba(0,0,0,.6);
  transform:translate(-50%,24px) scale(.96);opacity:0;transition:transform .45s cubic-bezier(.32,1.35,.45,1),opacity .25s;font:inherit}
.wx-push.on{transform:translate(-50%,0) scale(1);opacity:1}
.wx-push .wx-bell{display:grid;place-items:center;width:40px;height:40px;border-radius:50%;background:rgba(62,229,143,.14);font-size:1.2rem;flex:none;animation:wxRing 2.4s ease-in-out infinite}
@keyframes wxRing{0%,70%,100%{transform:rotate(0)}75%{transform:rotate(14deg)}80%{transform:rotate(-12deg)}85%{transform:rotate(8deg)}90%{transform:rotate(-4deg)}}
.wx-push b{display:block;font-size:.92rem}
.wx-push small{display:block;color:rgba(255,255,255,.62);font-size:.78rem;line-height:1.4;margin-top:2px}
.wx-push .wx-txt{flex:1;min-width:0}
.wx-push button{border:0;cursor:pointer;font:inherit;font-weight:600;border-radius:999px;-webkit-tap-highlight-color:transparent}
.wx-push .wx-yes{padding:10px 16px;background:#3ee58f;color:#04150c;font-size:.86rem}
.wx-push .wx-no{padding:8px;background:none;color:rgba(255,255,255,.55);font-size:.78rem}
.wx-push button:active{transform:scale(.95)}
@media (min-width:821px){.wx-push{bottom:24px}}
@media (prefers-reduced-motion:reduce){.wx-push{transition:opacity .2s}.wx-push .wx-bell{animation:none}}`;
      document.head.appendChild(st);
    }
    card = document.createElement('div'); card.className = 'wx-push'; card.id = 'wxPushCard';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'เปิดการแจ้งเตือน');
    card.innerHTML = `<span class="wx-bell" aria-hidden="true">🔔</span><div class="wx-txt"><b>เปิดการแจ้งเตือน</b><small>รู้ทันทีเมื่อมีใบลา งาน ประชุม หรือผลการสมัคร</small></div>
      <div style="display:grid;gap:2px;justify-items:center"><button type="button" class="wx-yes">เปิด</button><button type="button" class="wx-no">ไว้ทีหลัง</button></div>`;
    document.body.appendChild(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card?.classList.add('on')));
    card.querySelector('.wx-yes').addEventListener('click', e => { e.currentTarget.disabled = true; ask().catch(() => {}).finally(() => { if (card) card.querySelector('.wx-yes').disabled = false; }); });
    card.querySelector('.wx-no').addEventListener('click', () => { try { localStorage.setItem(LATER, String(Date.now())); } catch (e) {} hideCard(); });
  }

  async function run() {
    if (!ok || !standalone || !(await token())) return;
    if (Notification.permission === 'granted') return register(false).catch(() => {});
    if (Notification.permission === 'denied') return;
    // Ask straight away; where the browser needs a tap first, the prompt doesn't appear and we show the card.
    let perm = 'default';
    try { perm = await Notification.requestPermission(); } catch (e) {}
    if (perm === 'granted') return register(true).catch(() => {});
    if (perm === 'denied') return;
    const later = Number(localStorage.getItem(LATER) || 0);
    if (Date.now() - later < 3 * 864e5) return; // "ไว้ทีหลัง": ask again in 3 days
    setTimeout(showCard, 900);
  }
  window.WXPush = { register, ask, standalone };
  if (document.readyState === 'complete') run(); else addEventListener('load', run);
})();
