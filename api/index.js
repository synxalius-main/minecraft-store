import express from 'express';
import multer from 'multer';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import dotenv from 'dotenv';
import webpush from 'web-push';
import { securityHeaders, rateLimiter, searchText } from './security.js';

dotenv.config();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', false);

const SECURITY_HEADERS = securityHeaders(process.env);
app.use((req, res, next) => { res.set(SECURITY_HEADERS); next(); });
// API responses carry personal data: never let a shared cache keep them unless a route says so.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use('/api', rateLimiter());

app.use(express.json({ limit: '256kb' }));

// CORS for other sites that share the store's accounts (e.g. the company site).
// CORS_ORIGINS: comma-separated origins, e.g. "https://worlex-group.maythawin-sae.workers.dev".
// Only Bearer tokens are used (no cookies), so credentials are not allowed.
const CORS_ORIGINS = String(process.env.CORS_ORIGINS || '')
  .split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && CORS_ORIGINS.includes(origin)) {
    res.set({
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
      'Access-Control-Max-Age': '600'
    });
    res.vary('Origin');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
  }
  next();
});

// --- ENVIRONMENT CHECK ---
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ MISSING ENV VARS: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set in Vercel.');
  throw new Error('Missing Supabase credentials. Please check Vercel Environment Variables.');
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Only payment slips still go through the API (they are small images). Addon files and
// product images are uploaded straight to Supabase Storage with signed upload URLs.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 }
});

// The marketplace is single-owner. Set OWNER_USER_ID in Vercel to the
// Supabase Auth user id that owns the store. Never trust a client-provided role.
const OWNER_USER_ID = String(process.env.OWNER_USER_ID || '').trim();

// --- AUTH MIDDLEWARE ---
async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const token = authHeader.split(' ')[1];
    // A Supabase access token is a JWT (three base64url parts); refuse anything else before calling Auth.
    if (!token || token.length > 4096 || (token.includes('.') && !/^[\w-]+\.[\w-]+\.[\w-]*$/.test(token))) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }
    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ success: false, message: 'Authentication failed.' });
  }
}


async function requireOwner(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (!OWNER_USER_ID) {
      console.error('OWNER_USER_ID is not configured.');
      return res.status(503).json({ success: false, message: 'Owner access is not configured.' });
    }

    const token = authHeader.split(' ')[1];
    const { data: { user }, error } = await supabase.auth.getUser(token);
    if (error || !user) {
      return res.status(401).json({ success: false, message: 'Invalid or expired session.' });
    }
    if (String(user.id) !== OWNER_USER_ID) {
      return res.status(403).json({ success: false, message: 'Owner access required.' });
    }

    req.user = user;
    next();
  } catch (err) {
    res.status(401).json({ success: false, message: 'Authentication failed.' });
  }
}

async function optionalAuth(req, res, next) {
  req.user = null;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const { data: { user } } = await supabase.auth.getUser(token);
    req.user = user || null;
  }
  next();
}

const sanitizeFilename = (name) => String(name || 'file').replace(/[^a-zA-Z0-9.\-_]+/g, '_').replace(/\.{2,}/g, '.').slice(-120);
const randomId = () => Math.random().toString(36).slice(2, 10);

// Authenticated API responses must never be cached by the browser, a proxy or the service worker.
// Public catalog routes override this with their own Cache-Control header.
app.use('/api', (req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });

// ==========================================
// VALIDATION HELPERS
// ==========================================
const MAX_PRICE = 100000;

// Returns a non-negative price with at most 2 decimals, or null if invalid.
function parsePrice(value) {
  const s = String(value ?? '').trim();
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 && n <= MAX_PRICE ? n : null;
}

// Cart product ids: unique, non-empty, bounded.
function normalizeProductIds(raw) {
  let list = raw;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { return null; } }
  if (!Array.isArray(list)) return null;
  const ids = [...new Set(list.map(v => String(v ?? '').trim()).filter(Boolean))];
  if (!ids.length || ids.length > 50 || ids.some(id => id.length > 64)) return null;
  return ids;
}

const toSatang = (n) => Math.round(Number(n || 0) * 100);

const CATALOG_FIELDS = 'id, name, description, price, thumbnail_url, created_at, updated_at, category, '
  + 'tags, game_versions, current_version, rating_avg, rating_count, download_count';

// Tags: lowercase words (Thai allowed), max 10 per product.
function normalizeTag(raw) {
  const t = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  return /^[a-z0-9\u0E00-\u0E7F][a-z0-9\u0E00-\u0E7F _-]{0,23}$/.test(t) ? t : '';
}
function parseList(raw) {
  if (Array.isArray(raw)) return raw;
  return String(raw || '').split(',');
}
function normalizeTags(raw) {
  return [...new Set(parseList(raw).map(normalizeTag).filter(Boolean))].slice(0, 10);
}
const GAME_VERSION_RE = /^1\.\d{1,2}(\.\d{1,3})?$/;
function normalizeGameVersions(raw) {
  return [...new Set(parseList(raw).map(v => String(v).trim()).filter(v => GAME_VERSION_RE.test(v)))]
    .sort(compareVersionsDesc).slice(0, 10);
}
function compareVersionsDesc(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] || 0) - (pa[i] || 0);
    if (d) return d;
  }
  return 0;
}
// Addon release version, e.g. "1.2.0" or "v2-beta".
function normalizeReleaseVersion(raw) {
  const v = String(raw || '').trim();
  return /^[0-9A-Za-z][0-9A-Za-z._-]{0,31}$/.test(v) ? v : '';
}

// ==========================================
// DISCOUNT CODES
// ==========================================
const normalizeCode = (raw) => String(raw || '').trim().toUpperCase();

// Returns { code, amountOff (baht) } for a valid code, or throws HttpError explaining why not.
async function evaluateDiscount(rawCode, userId, paidTotal) {
  const code = normalizeCode(rawCode);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) throw new HttpError(400, 'โค้ดส่วนลดไม่ถูกต้อง');
  const { data: dc, error } = await supabase.from('discount_codes').select('*').eq('code', code).maybeSingle();
  if (error) throw error;
  if (!dc || !dc.active) throw new HttpError(400, 'ไม่พบโค้ดส่วนลดนี้');
  if (dc.expires_at && new Date(dc.expires_at) <= new Date()) throw new HttpError(400, 'โค้ดนี้หมดอายุแล้ว');
  if (dc.max_uses !== null && dc.used_count >= dc.max_uses) throw new HttpError(400, 'โค้ดนี้ถูกใช้ครบแล้ว');
  if (toSatang(paidTotal) < toSatang(dc.min_total)) throw new HttpError(400, `โค้ดนี้ใช้ได้เมื่อยอดขั้นต่ำ ฿${Number(dc.min_total).toFixed(2)}`);
  const { data: used } = await supabase.from('discount_redemptions').select('id').eq('code', code).eq('user_id', userId).maybeSingle();
  if (used) throw new HttpError(400, 'คุณใช้โค้ดนี้ไปแล้ว');

  const totalSatang = toSatang(paidTotal);
  const offSatang = dc.kind === 'percent'
    ? Math.floor(totalSatang * Number(dc.value) / 100)
    : Math.min(totalSatang, toSatang(dc.value));
  return { code, amountOff: offSatang / 100 };
}

// Spreads a discount over the paid items (in satang) so purchases.amount_paid adds up to what was paid.
function applyDiscountToItems(items, amountOff) {
  const total = items.reduce((s, p) => s + toSatang(p.price), 0);
  let left = toSatang(amountOff);
  return items.map((p, i) => {
    const price = toSatang(p.price);
    const off = i === items.length - 1 ? left : Math.min(left, Math.floor(toSatang(amountOff) * price / (total || 1)));
    left -= off;
    return { ...p, pay: (price - off) / 100 };
  });
}

// ==========================================
// SLIP VERIFICATION (SlipOK)
// ==========================================
// SLIP_RECEIVER_ACCOUNTS: comma-separated full numbers of the store's receiving accounts
//   (bank account and/or PromptPay phone / national ID / e-wallet id), e.g. "1234567890,0812345678".
// SLIP_RECEIVER_NAMES (optional): comma-separated names; if set, the receiver name must also match.
// The PromptPay id and bank account shown to buyers (PAYMENT_PROMPTPAY / PAYMENT_BANK_ACCOUNT) are accepted too.
const RECEIVER_ACCOUNTS = [...new Set(
  [process.env.SLIP_RECEIVER_ACCOUNTS, process.env.PAYMENT_PROMPTPAY, process.env.PAYMENT_BANK_ACCOUNT]
    .join(',').split(',').map(s => s.replace(/\D/g, '')).filter(s => s.length >= 4)
)];
const RECEIVER_NAMES = String(process.env.SLIP_RECEIVER_NAMES || '')
  .split(',').map(s => s.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean);

function accountVariants(full) {
  const v = [full];
  if (/^0\d{9}$/.test(full)) v.push('66' + full.slice(1));   // PromptPay phone 08x… ↔ 668x…
  if (/^66\d{9}$/.test(full)) v.push('0' + full.slice(2));
  return v;
}

// SlipOK masks numbers, e.g. "xxx-x-x5678-x" or "xxx-xxx-5678". Compare the visible digits right-aligned.
function maskedNumberMatches(masked, full) {
  const m = String(masked || '').toLowerCase().replace(/[^0-9x]/g, '');
  if (!m) return false;
  return accountVariants(full).some(f => {
    if (m.length !== f.length) return false;
    let visible = 0;
    for (let i = 0; i < m.length; i++) {
      if (m[i] === 'x') continue;
      if (m[i] !== f[i]) return false;
      visible++;
    }
    return visible >= 3;
  });
}

function receiverMatches(receiver, accounts = RECEIVER_ACCOUNTS, names = RECEIVER_NAMES) {
  if (!receiver) return false;
  const numbers = [receiver.account?.value, receiver.proxy?.value].filter(Boolean);
  const numberOk = numbers.some(n => accounts.some(acc => maskedNumberMatches(n, acc)));
  if (!numberOk) return false;
  if (!names.length) return true;
  const got = [receiver.name, receiver.displayName]
    .filter(Boolean).map(s => String(s).toLowerCase().replace(/\s+/g, ' '));
  return got.some(n => names.some(want => n.includes(want) || want.includes(n)));
}

// ==========================================
// PAYMENT DETAILS SHOWN TO BUYERS
// ==========================================
// PAYMENT_PROMPTPAY: PromptPay phone (10 digits), national id (13) or e-wallet id (15). When set, checkout shows
//   a PromptPay QR with the exact amount instead of /qrcode.jpg.
// PAYMENT_BANK_NAME / PAYMENT_BANK_ACCOUNT / PAYMENT_ACCOUNT_NAME: optional account shown for manual transfers.
const PROMPTPAY_ID = String(process.env.PAYMENT_PROMPTPAY || '').replace(/\D/g, '');

function emv(tag, value) { return tag + String(value.length).padStart(2, '0') + value; }
function crc16(str) {
  let crc = 0xffff;
  for (const ch of Buffer.from(str, 'utf8')) {
    crc ^= ch << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function promptPayPayload(id, amount) {
  let proxy;
  if (/^0\d{9}$/.test(id)) proxy = emv('01', '0066' + id.slice(1));
  else if (/^\d{13}$/.test(id)) proxy = emv('02', id);
  else if (/^\d{15}$/.test(id)) proxy = emv('03', id);
  else throw new Error('Invalid PAYMENT_PROMPTPAY');
  const parts = [
    emv('00', '01'),
    emv('01', amount ? '12' : '11'),
    emv('29', emv('00', 'A000000677010111') + proxy),
    emv('53', '764'),
    amount ? emv('54', amount.toFixed(2)) : '',
    emv('58', 'TH')
  ].join('') + '6304';
  return parts + crc16(parts);
}

function maskTail(v, keep = 4) { return v.length <= keep ? v : 'x'.repeat(v.length - keep) + v.slice(-keep); }

// --- ProxVoice (proximity voice chat, runs on Cloudflare) ---
// PROXVOICE_URL: the ProxVoice site, shown inside the store's "ไมค์" page.
// PROXVOICE_PRODUCT_ID (optional): a store product that gives Premium for life.
// PROXVOICE_MONTHLY_PRICE: price of 1 month (30 days) of Premium, paid from MC Wallet. 0 = not on sale.
const PROXVOICE_URL = String(process.env.PROXVOICE_URL || '').trim().replace(/\/+$/, '');
const PROXVOICE_PRODUCT_ID = String(process.env.PROXVOICE_PRODUCT_ID || '').trim();
const PROXVOICE_MONTHLY_PRICE = (() => {
  const v = Number(process.env.PROXVOICE_MONTHLY_PRICE ?? 49);
  return Number.isFinite(v) && v > 0 && v <= 100000 ? Math.round(v * 100) / 100 : 0;
})();
const PROXVOICE_DAYS = 30;

app.get('/api/voice/config', (req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    url: /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$)/.test(PROXVOICE_URL) ? PROXVOICE_URL : null,
    productId: PROXVOICE_PRODUCT_ID || null,
    monthlyPrice: PROXVOICE_MONTHLY_PRICE || null,
    days: PROXVOICE_DAYS
  });
});

// Who is signed in, for ProxVoice: it calls this with the user's store session.
// Premium = store owner, or bought the lifetime product, or a monthly subscription that has not run out.
app.get('/api/voice/me', requireAuth, async (req, res) => {
  const user = req.user;
  const meta = user.user_metadata || {};
  const owner = !!OWNER_USER_ID && String(user.id) === OWNER_USER_ID;
  let lifetime = false, until = null;
  const [life, sub] = await Promise.all([
    PROXVOICE_PRODUCT_ID
      ? supabase.from('purchases').select('id').eq('user_id', user.id).eq('product_id', PROXVOICE_PRODUCT_ID).limit(1)
      : Promise.resolve({ data: [] }),
    supabase.from('voice_premium').select('expires_at').eq('user_id', user.id).maybeSingle()
  ]);
  if (life.error) return res.status(500).json({ success: false, message: 'Could not check purchases.' });
  lifetime = !!life.data?.length;
  // the table may not exist yet (SQL not run): then there are just no subscriptions
  if (!sub.error && sub.data?.expires_at) until = new Date(sub.data.expires_at).toISOString();
  const monthly = !!until && Date.parse(until) > Date.now();
  res.set('Cache-Control', 'no-store');
  res.json({
    id: user.id,
    name: String(meta.username || '').slice(0, 32),
    ign: String(meta.minecraft_ign || '').slice(0, 32),
    premium: owner || lifetime || monthly,
    premiumUntil: until, // last day of the monthly subscription (may be in the past)
    lifetime,
    owner, // the store owner can see and delete every voice room
    productId: PROXVOICE_PRODUCT_ID || null,
    monthlyPrice: PROXVOICE_MONTHLY_PRICE || null
  });
});

// Buy (or extend) 1 month of ProxVoice Premium with MC Wallet.
app.post('/api/voice/subscribe', requireAuth, async (req, res) => {
  try {
    if (!PROXVOICE_MONTHLY_PRICE) return res.status(400).json({ success: false, message: 'ยังไม่เปิดขาย Premium รายเดือน' });
    const { data, error } = await supabase.rpc('voice_premium_buy', { p_user_id: req.user.id, p_price: PROXVOICE_MONTHLY_PRICE, p_days: PROXVOICE_DAYS });
    if (error) throw error;
    if (!data?.success) {
      return res.status(402).json({ success: false, message: 'ยอดเงินใน Wallet ไม่พอ — เติมเงินก่อน', balance: Number(data?.balance || 0), required: PROXVOICE_MONTHLY_PRICE });
    }
    res.json({ success: true, balance: Number(data.balance), premiumUntil: new Date(data.expiresAt).toISOString(), amount: Number(data.amount) });
  } catch (error) {
    sendError(res, error, 'สมัคร Premium ไม่สำเร็จ');
  }
});

app.get('/api/payment-info', (req, res) => {
  const account = String(process.env.PAYMENT_BANK_ACCOUNT || '').replace(/[^\d-]/g, '');
  res.set('Cache-Control', 'public, max-age=300');
  res.json({
    promptpay: PROMPTPAY_ID ? { masked: maskTail(PROMPTPAY_ID) } : null,
    provider: OMISE_ON ? 'omise' : 'slip',
    omise: OMISE_ON ? { test: OMISE_TEST, methods: OMISE_METHODS.map(id => ({ id, name: OMISE_METHOD_NAMES[id] || id })) } : null,
    bank: account ? {
      name: String(process.env.PAYMENT_BANK_NAME || '').slice(0, 60),
      account,
      holder: String(process.env.PAYMENT_ACCOUNT_NAME || '').slice(0, 80)
    } : null
  });
});

app.get('/api/promptpay-qr.svg', async (req, res) => {
  try {
    if (!PROMPTPAY_ID) return res.status(404).json({ success: false, message: 'PromptPay is not configured.' });
    const amount = Number(req.query.amount);
    if (!Number.isFinite(amount) || amount < 0.01 || amount > 100000) return res.status(400).json({ success: false, message: 'Invalid amount' });
    const { default: QRCode } = await import('qrcode');
    const svg = await QRCode.toString(promptPayPayload(PROMPTPAY_ID, Math.round(amount * 100) / 100), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.set('Content-Type', 'image/svg+xml');
    res.set('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  } catch (error) {
    sendError(res, error, 'Could not create QR.');
  }
});

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Every rejected slip is logged with the reason (Workers logs), so a failed payment can be traced. Only what
// explains the rejection: SlipOK's code and message, the slip's receiver as SlipOK masks it, amounts. No sender.
const slipReceiverOf = (r) => [r?.account?.value, r?.proxy?.value].filter(Boolean).map(v => String(v).slice(0, 40));
function slipRejected(route, why, detail = {}) {
  console.warn('Slip rejected', JSON.stringify({ route, why, ...detail }));
}
// SlipOK codes that come with the slip's data when the slip itself is readable: 1012 already sent once, 1013 amount
// differs, 1014 receiver differs from the SlipOK branch's main account. This API checks the amount, the receiver
// (the company's account is not the shop's) and reuse (payment_slips) itself, so those slips carry on to its checks.
const SLIPOK_READABLE = [1012, 1013, 1014];

// Read a slip with SlipOK. With expectedAmount, SlipOK also checks the amount. Returns SlipOK's data.
// log stays off: SlipOK would otherwise remember a slip whose first try failed one of the checks here, and answer
// "duplicate" to every retry; payment_slips already keeps a slip from being used twice.
async function readSlip(file, expectedAmount = null, route = 'slip') {
  // Trimmed: a key pasted on a phone often carries a trailing space or newline.
  const branchId = String(process.env.SLIPOK_BRANCH_ID || '').trim(), apiKey = String(process.env.SLIPOK_API_KEY || '').trim();
  if (!branchId || !apiKey) { slipRejected(route, 'not-configured'); throw new HttpError(503, 'PromptPay verification is not configured.'); }
  if (!file?.mimetype?.startsWith('image/')) throw new HttpError(400, 'Slip must be an image.');

  const formData = new FormData();
  formData.append('files', new Blob([file.buffer], { type: file.mimetype }), 'slip.jpg');
  formData.append('log', 'false');
  if (expectedAmount != null) formData.append('amount', expectedAmount.toFixed(2));

  let response, result;
  try {
    response = await fetch(`https://api.slipok.com/api/line/apikey/${branchId}`, {
      method: 'POST', headers: { 'x-authorization': apiKey }, body: formData
    });
    result = await response.json().catch(() => null);
  } catch (e) {
    slipRejected(route, 'slipok-unreachable', { message: String(e?.message || e).slice(0, 200) });
    throw new HttpError(503, 'ติดต่อระบบตรวจสลิปไม่ได้ ลองใหม่อีกครั้ง');
  }
  if (response.ok && result?.success && result.data) return result.data;
  const code = Number(result?.code) || null;
  if (SLIPOK_READABLE.includes(code) && result?.data?.transRef) {
    slipRejected(route, 'slipok-soft', { code, message: result.message, note: 'continuing with own checks' });
    return result.data;
  }
  slipRejected(route, 'slipok', { status: response.status, code, message: result?.message || null });
  if (/authorization/i.test(result?.message || '')) {
    console.error('SlipOK rejected the API key', response.status, result?.code, result?.message);
    throw new HttpError(503, 'ระบบตรวจสลิปยังตั้งค่าไม่ถูกต้อง (คีย์ SlipOK ไม่ถูกต้อง) — ร้านกำลังแก้ไข ลองใหม่ภายหลัง');
  }
  if ([1003, 1004].includes(code)) throw new HttpError(503, 'ระบบตรวจสลิปใช้งานไม่ได้ชั่วคราว (แพ็กเกจ SlipOK หมดอายุหรือครบโควตา) — ร้านกำลังแก้ไข');
  throw new HttpError(400, result?.message || 'Slip verification failed.');
}

async function verifySlip(file, expectedAmount, route = 'slip') {
  if (!RECEIVER_ACCOUNTS.length) { slipRejected(route, 'no-receiver-accounts'); throw new HttpError(503, 'Receiving account is not configured (SLIP_RECEIVER_ACCOUNTS).'); }
  const data = await readSlip(file, expectedAmount, route);
  if (toSatang(data.amount) !== toSatang(expectedAmount)) {
    slipRejected(route, 'amount', { slip: Number(data.amount), expected: expectedAmount });
    throw new HttpError(400, `ยอดในสลิปไม่ตรง (ต้องโอน ฿${expectedAmount.toFixed(2)})`);
  }
  if (!receiverMatches(data.receiver)) {
    slipRejected(route, 'receiver', { receiver: slipReceiverOf(data.receiver), configured: RECEIVER_ACCOUNTS.map(a => '…' + a.slice(-4)) });
    throw new HttpError(400, 'บัญชีผู้รับเงินในสลิปไม่ใช่บัญชีของร้าน');
  }
  const transRef = String(data.transRef || '').trim();
  if (!transRef) { slipRejected(route, 'no-trans-ref'); throw new HttpError(400, 'Could not identify the transfer reference. Please try another slip.'); }
  return { transRef, amount: Number(data.amount) };
}

// One row per slip ever accepted (cart purchase or wallet top-up). The primary key on
// trans_ref makes the claim atomic, so two concurrent requests cannot both use one slip.
async function claimSlip(transRef, userId, purpose, amount) {
  // Slips accepted before the payment_slips table existed are only recorded in purchases.
  const { data: legacy, error: legacyErr } = await supabase
    .from('purchases').select('id').eq('trans_ref', transRef).limit(1);
  if (legacyErr) throw legacyErr;
  if (legacy?.length) { slipRejected(purpose, 'already-used'); throw new HttpError(409, 'สลิปนี้ถูกใช้ไปแล้ว'); }

  const { error } = await supabase.from('payment_slips')
    .insert([{ trans_ref: transRef, user_id: userId, purpose, amount }]);
  if (!error) return;
  if (error.code === '23505') { slipRejected(purpose, 'already-used'); throw new HttpError(409, 'สลิปนี้ถูกใช้ไปแล้ว'); }
  console.error('payment_slips insert failed:', error);
  throw new HttpError(503, 'Payment ledger is unavailable. Please try again later.');
}

async function releaseSlip(transRef) {
  const { error } = await supabase.from('payment_slips').delete().eq('trans_ref', transRef);
  if (error) console.error('Failed to release slip', transRef, error);
}

// ==========================================
// CART HELPERS
// ==========================================
// Splits a cart into what the user still needs, using current DB prices.
async function quoteCart(userId, productIds, discountCode = '') {
  const { data: products, error } = await supabase
    .from('products').select('id, name, price, thumbnail_url').in('id', productIds);
  if (error) throw error;
  const found = new Map((products || []).map(p => [String(p.id), p]));
  const missing = productIds.filter(id => !found.has(id));

  const { data: owned, error: ownErr } = await supabase
    .from('purchases').select('product_id').eq('user_id', userId).in('product_id', productIds);
  if (ownErr) throw ownErr;
  const ownedSet = new Set((owned || []).map(r => String(r.product_id)));

  const toBuy = [...found.values()].filter(p => !ownedSet.has(String(p.id)));
  const free = toBuy.filter(p => toSatang(p.price) === 0);
  const paid = toBuy.filter(p => toSatang(p.price) > 0);
  const subtotal = paid.reduce((s, p) => s + toSatang(p.price), 0) / 100;
  let discount = null;
  if (discountCode && paid.length) discount = await evaluateDiscount(discountCode, userId, subtotal);
  const total = (toSatang(subtotal) - toSatang(discount?.amountOff || 0)) / 100;
  return { missing, owned: [...ownedSet], free, paid, subtotal, discount, total };
}

// Inserts purchases, skipping any row the user already owns (unique user_id+product_id).
async function grantPurchases(rows) {
  if (!rows.length) return;
  const { error } = await supabase.from('purchases').insert(rows);
  if (!error) return;
  if (error.code !== '23505') throw error;
  let inserted = 0;
  for (const row of rows) {
    const { error: rowErr } = await supabase.from('purchases').insert([row]);
    if (rowErr && rowErr.code !== '23505') {
      // Some rows may already be saved: the caller must keep the slip claimed.
      if (inserted) rowErr.partial = true;
      throw rowErr;
    }
    if (!rowErr) inserted++;
  }
}

const freePurchaseRows = (userId, items) => items.map(p => ({
  user_id: userId, product_id: p.id, trans_ref: `FREE-${userId}-${p.id}`, amount_paid: 0
}));

// ==========================================
// STORAGE HELPERS
// ==========================================
const ADDON_EXTS = ['.mcaddon', '.mcpack', '.mcworld', '.zip'];
const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_ADDON_BYTES = (Number(process.env.MAX_ADDON_MB) || 50) * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Path of an object in the public "thumbnails" bucket, from its public URL (null if it is not ours).
function thumbnailPathFromUrl(url) {
  const marker = '/storage/v1/object/public/thumbnails/';
  const s = String(url || '');
  if (!s.startsWith(supabaseUrl) || !s.includes(marker)) return null;
  return decodeURIComponent(s.split(marker)[1].split('?')[0]) || null;
}

async function removeObjects(bucket, paths) {
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return;
  const { error } = await supabase.storage.from(bucket).remove(list);
  if (error) console.error(`Storage cleanup failed (${bucket}):`, error.message, list);
}

// Returns { size, mimetype } of an uploaded object, or null if it does not exist.
async function objectInfo(bucket, objectPath) {
  const slash = objectPath.lastIndexOf('/');
  const dir = slash >= 0 ? objectPath.slice(0, slash) : '';
  const name = objectPath.slice(slash + 1);
  const { data, error } = await supabase.storage.from(bucket).list(dir, { search: name, limit: 100 });
  if (error) throw error;
  const obj = (data || []).find(o => o.name === name);
  if (!obj) return null;
  return { size: Number(obj.metadata?.size || 0), mimetype: obj.metadata?.mimetype || '' };
}

// Checks that a path returned by /api/creator/uploads belongs to this user and was really uploaded.
async function verifyUpload(kind, objectPath, userId) {
  const p = String(objectPath || '');
  if (p.includes('..')) throw new HttpError(400, 'Invalid upload path.');
  const spec = {
    addon: { bucket: 'addons', prefix: `${userId}/`, max: MAX_ADDON_BYTES },
    thumbnail: { bucket: 'thumbnails', prefix: `thumbnails/${userId}/`, max: MAX_IMAGE_BYTES, image: true },
    preview: { bucket: 'thumbnails', prefix: `previews/${userId}/`, max: MAX_IMAGE_BYTES, image: true }
  }[kind];
  if (!spec || !p.startsWith(spec.prefix)) throw new HttpError(400, 'Invalid upload path.');
  const info = await objectInfo(spec.bucket, p);
  if (!info) throw new HttpError(400, 'Uploaded file not found. Please upload again.');
  if (info.size > spec.max) {
    await removeObjects(spec.bucket, [p]);
    throw new HttpError(400, 'File is too large.');
  }
  if (spec.image && !IMAGE_TYPES[info.mimetype]) {
    await removeObjects(spec.bucket, [p]);
    throw new HttpError(400, 'File must be a JPG, PNG, WebP or GIF image.');
  }
  return p;
}

const sendError = (res, error, fallback = 'Server error.') => {
  if (error instanceof HttpError) return res.status(error.status).json({ success: false, message: error.message });
  console.error(error);
  res.status(500).json({ success: false, message: fallback });
};

// Short-lived in-memory catalog cache reduces repeated Supabase latency on warm Vercel instances.
const productApiCache = new Map();
const PRODUCT_CACHE_TTL = 5000;

// ==========================================
// ROUTES
// ==========================================

// GET STORE (Public)
// Paginated catalog endpoint. The browser only receives the fields needed for cards.
// Query params: limit=1..50, offset=0, q=search text, category=category, sort=new|priceAsc|priceDesc
app.get('/api/products', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 24, 1), 50);
    const offset = Math.max(parseInt(req.query.offset, 10) || 0, 0);
    const q = String(req.query.q || '').trim().slice(0, 80);
    const category = String(req.query.category || '').trim().slice(0, 40);
    const sort = ['new', 'priceAsc', 'priceDesc', 'popular', 'rating'].includes(req.query.sort) ? req.query.sort : 'new';
    const tag = normalizeTag(req.query.tag);
    const gameVersion = GAME_VERSION_RE.test(String(req.query.gameVersion || '')) ? String(req.query.gameVersion) : '';
    const cacheKey = JSON.stringify({ limit, offset, q, category, sort, tag, gameVersion });
    const cached = productApiCache.get(cacheKey);
    if (cached && Date.now() - cached.time < PRODUCT_CACHE_TTL) {
      res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=30');
      res.set('Vary', 'Accept-Encoding');
      return res.json(cached.payload);
    }

    let query = supabase
      .from('products')
      .select(CATALOG_FIELDS);

    // Only letters, numbers, spaces and - ' . survive, and the value is quoted, so a search
    // can never add its own PostgREST filters.
    const safe = searchText(q);
    if (safe) query = query.or(`name.ilike."%${safe}%",description.ilike."%${safe}%"`);

    if (category && category !== 'All' && category !== 'Other') {
      query = query.eq('category', category);
    } else if (category === 'Other') {
      query = query.not('category', 'in', '("Addons","Worlds","Items","Textures")');
    }

    if (tag) query = query.contains('tags', [tag]);
    if (gameVersion) query = query.contains('game_versions', [gameVersion]);

    if (sort === 'popular') {
      query = query.order('download_count', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false });
    } else if (sort === 'rating') {
      query = query.order('rating_avg', { ascending: false }).order('rating_count', { ascending: false }).order('id', { ascending: false });
    } else if (sort === 'priceAsc') {
      query = query.order('price', { ascending: true }).order('created_at', { ascending: false }).order('id', { ascending: false });
    } else if (sort === 'priceDesc') {
      query = query.order('price', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false }).order('id', { ascending: false });
    }

    const { data, error } = await query.range(offset, offset + limit);
    if (error) throw error;

    const items = (data || []).slice(0, limit);
    const hasMore = (data || []).length > limit;

    const payload = { items, nextOffset: hasMore ? offset + limit : null, hasMore };
    productApiCache.set(cacheKey, { time: Date.now(), payload });
    // Keep the in-memory cache bounded.
    if (productApiCache.size > 100) {
      const oldest = productApiCache.keys().next().value;
      productApiCache.delete(oldest);
    }
    res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=30');
    res.set('Vary', 'Accept-Encoding');
    res.json(payload);
  } catch (error) {
    sendError(res, error, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

// Tags and game versions in use, for the store filters.
let facetsCache = null;
let statsCache = null;
app.get('/api/stats', async (req, res) => {
  try {
    if (!statsCache || Date.now() - statsCache.time > 300000) {
      const { data, error } = await supabase.from('products').select('price, download_count, rating_count').limit(5000);
      if (error) throw error;
      const rows = data || [];
      statsCache = {
        time: Date.now(),
        payload: {
          addons: rows.length,
          free: rows.filter(r => Number(r.price) === 0).length,
          downloads: rows.reduce((n, r) => n + (Number(r.download_count) || 0), 0),
          reviews: rows.reduce((n, r) => n + (Number(r.rating_count) || 0), 0)
        }
      };
    }
    res.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.json(statsCache.payload);
  } catch (error) {
    sendError(res, error, 'Could not load stats.');
  }
});
app.get('/api/products/facets', async (req, res) => {
  try {
    if (!facetsCache || Date.now() - facetsCache.time > 60000) {
      const { data, error } = await supabase.from('products').select('tags, game_versions').limit(2000);
      if (error) throw error;
      const tagCount = new Map();
      const versions = new Set();
      for (const row of data || []) {
        (row.tags || []).forEach(t => tagCount.set(t, (tagCount.get(t) || 0) + 1));
        (row.game_versions || []).forEach(v => versions.add(v));
      }
      facetsCache = {
        time: Date.now(),
        payload: {
          tags: [...tagCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t]) => t),
          gameVersions: [...versions].sort(compareVersionsDesc)
        }
      };
    }
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(facetsCache.payload);
  } catch (error) {
    sendError(res, error, 'Could not load filters.');
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const { data, error } = await supabase.from('products').select(CATALOG_FIELDS).eq('id', req.params.id).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ success: false, message: 'Product not found.' });
    res.set('Cache-Control', 'public, max-age=10, stale-while-revalidate=60');
    res.json(data);
  } catch (error) {
    sendError(res, error, 'Could not load product.');
  }
});

// ========== PRODUCT MEDIA (PREVIEW GALLERY) ==========

app.get('/api/products/:id/media', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('product_media')
      .select('id, media_url, media_type, sort_order')
      .eq('product_id', req.params.id)
      .order('sort_order');
    if (error) throw error;
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json(data || []);
  } catch (err) {
    sendError(res, err, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

// Body: { paths: [storage paths from /api/creator/uploads kind=preview], youtube_urls: [] }
app.post('/api/creator/products/:id/media', requireOwner, async (req, res) => {
  try {
    const productId = req.params.id;
    const { data: product } = await supabase
      .from('products').select('id, creator_id').eq('id', productId).single();
    if (!product || product.creator_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your product' });
    }

    const paths = Array.isArray(req.body.paths) ? req.body.paths.slice(0, 8) : [];
    const youtubeUrls = Array.isArray(req.body.youtube_urls) ? req.body.youtube_urls.slice(0, 8) : [];

    const { count } = await supabase
      .from('product_media')
      .select('id', { count: 'exact', head: true })
      .eq('product_id', productId);

    if ((count || 0) + paths.length + youtubeUrls.length > 8) {
      await removeObjects('thumbnails', paths.filter(p => String(p).startsWith(`previews/${req.user.id}/`)));
      return res.status(400).json({ success: false, message: 'Max 8 preview items per product' });
    }

    const inserts = [];
    let sortBase = (count || 0);
    let skipped = 0;

    for (const p of paths) {
      try {
        const objectPath = await verifyUpload('preview', p, req.user.id);
        const { data: pub } = supabase.storage.from('thumbnails').getPublicUrl(objectPath);
        inserts.push({ product_id: productId, media_url: pub.publicUrl, media_type: 'image', sort_order: sortBase++ });
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        skipped++;
      }
    }

    for (const url of youtubeUrls) {
      const videoId = extractYouTubeId(String(url || ''));
      if (!videoId) { skipped++; continue; }
      inserts.push({ product_id: productId, media_url: `https://www.youtube.com/embed/${videoId}`, media_type: 'video', sort_order: sortBase++ });
    }

    if (inserts.length > 0) {
      const { error } = await supabase.from('product_media').insert(inserts);
      if (error) throw error;
    }

    res.json({ success: true, added: inserts.length, skipped });
  } catch (err) {
    sendError(res, err, 'Failed to save previews.');
  }
});

app.delete('/api/creator/products/:id/media/:mediaId', requireOwner, async (req, res) => {
  try {
    const { data: product } = await supabase
      .from('products').select('id, creator_id').eq('id', req.params.id).single();
    if (!product || product.creator_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your product' });
    }
    const { data: media } = await supabase
      .from('product_media').select('*').eq('id', req.params.mediaId).single();
    if (!media) return res.status(404).json({ success: false, message: 'Not found' });

    if (String(media.product_id) !== String(product.id)) {
      return res.status(404).json({ success: false, message: 'Not found' });
    }

    const { error } = await supabase.from('product_media').delete().eq('id', req.params.mediaId);
    if (error) throw error;
    if (media.media_type === 'image') await removeObjects('thumbnails', [thumbnailPathFromUrl(media.media_url)]);
    res.json({ success: true });
  } catch (err) {
    sendError(res, err, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

function extractYouTubeId(url) {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/
  ];
  for (const p of patterns) { const m = url.match(p); if (m) return m[1]; }
  return null;
}

// ========== CLAIM FREE ADDON (ราคา 0) ==========
app.post('/api/claim-free', requireAuth, async (req, res) => {
  try {
    const { productId } = req.body;
    if (!productId) return res.status(400).json({ success: false, message: 'ไม่พบสินค้า' });

    const { data: product, error: pErr } = await supabase
      .from('products').select('id, price, name').eq('id', productId).single();
    if (pErr || !product) return res.status(404).json({ success: false, message: 'ไม่พบสินค้านี้' });
    if (parseFloat(product.price) !== 0) return res.status(400).json({ success: false, message: 'สินค้านี้ไม่ใช่ของฟรี' });

    const { data: owned } = await supabase.from('purchases')
      .select('id').eq('user_id', req.user.id).eq('product_id', productId).maybeSingle();
    if (owned) return res.json({ success: true, already: true });

    const { error } = await supabase.from('purchases').insert([{
      user_id: req.user.id,
      product_id: productId,
      trans_ref: `FREE-${req.user.id}-${productId}`,
      amount_paid: 0
    }]);
    if (error) {
      if (error.code === '23505') return res.json({ success: true, already: true });
      throw error;
    }
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

// ========== OWNER ==========
app.get('/api/owner/status', requireAuth, async (req, res) => {
  res.json({ success: true, isOwner: !!OWNER_USER_ID && String(req.user.id) === OWNER_USER_ID });
});

// ========== CREATOR ==========
app.get('/api/creator/products', requireOwner, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('products').select('*')
      .eq('creator_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (error) {
    sendError(res, error, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

// Step 1 of an upload: the browser asks for a signed upload URL, then sends the file
// straight to Supabase Storage (no Vercel 4.5 MB body limit).
// Body: { kind: 'addon'|'thumbnail'|'preview', filename, size, contentType }
app.post('/api/creator/uploads', requireOwner, async (req, res) => {
  try {
    const { kind, filename, contentType } = req.body || {};
    const size = Number(req.body?.size || 0);
    const uid = req.user.id;
    let bucket, objectPath;

    if (kind === 'addon') {
      const ext = path.extname(String(filename || '')).toLowerCase();
      if (!ADDON_EXTS.includes(ext)) return res.status(400).json({ success: false, message: `Invalid file type "${ext}".` });
      if (size > MAX_ADDON_BYTES) return res.status(400).json({ success: false, message: `Addon file is too large (max ${MAX_ADDON_BYTES / 1024 / 1024} MB).` });
      bucket = 'addons';
      objectPath = `${uid}/${Date.now()}-${randomId()}-${sanitizeFilename(filename)}`;
    } else if (kind === 'thumbnail' || kind === 'preview') {
      const ext = IMAGE_TYPES[contentType];
      if (!ext) return res.status(400).json({ success: false, message: 'Image must be JPG, PNG, WebP or GIF.' });
      if (size > MAX_IMAGE_BYTES) return res.status(400).json({ success: false, message: 'Image is too large (max 5 MB).' });
      bucket = 'thumbnails';
      objectPath = `${kind === 'thumbnail' ? 'thumbnails' : 'previews'}/${uid}/${Date.now()}-${randomId()}.${ext}`;
    } else {
      return res.status(400).json({ success: false, message: 'Invalid upload kind.' });
    }

    const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(objectPath);
    if (error) throw error;
    res.json({ success: true, bucket, path: data.path || objectPath, token: data.token, signedUrl: data.signedUrl });
  } catch (error) {
    sendError(res, error, 'Could not start upload.');
  }
});

function readProductFields(body, existing = null) {
  const out = {};
  if (!existing || body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name || name.length > 120) throw new HttpError(400, 'Name is required (max 120 characters).');
    out.name = name;
  }
  if (!existing || body.description !== undefined) {
    out.description = String(body.description || '').trim().slice(0, 5000);
  }
  if (!existing || body.price !== undefined) {
    const price = parsePrice(body.price);
    if (price === null) throw new HttpError(400, `Price must be between 0 and ${MAX_PRICE} with at most 2 decimals.`);
    out.price = price;
  }
  if (!existing || body.category) {
    out.category = String(body.category || 'Addons').trim().slice(0, 40) || 'Addons';
  }
  if (!existing || body.tags !== undefined) out.tags = normalizeTags(body.tags);
  if (!existing || body.gameVersions !== undefined) out.game_versions = normalizeGameVersions(body.gameVersions);
  return out;
}

// Step 2: create the product from the uploaded paths.
// Body: { name, description, price, category, tags, gameVersions, filePath, thumbnailPath?, version?, changelog? }
app.post('/api/creator/products', requireOwner, async (req, res) => {
  try {
    const fields = readProductFields(req.body || {});
    const version = req.body.version ? normalizeReleaseVersion(req.body.version) : '1.0.0';
    if (!version) return res.status(400).json({ success: false, message: 'เวอร์ชันใช้ได้แค่ A-Z, 0-9, . - _ (เช่น 1.0.0)' });
    if (!req.body?.filePath) return res.status(400).json({ success: false, message: 'Addon file is required.' });
    const filePath = await verifyUpload('addon', req.body.filePath, req.user.id);

    let thumbnailUrl = '';
    if (req.body.thumbnailPath) {
      const thumbPath = await verifyUpload('thumbnail', req.body.thumbnailPath, req.user.id);
      thumbnailUrl = supabase.storage.from('thumbnails').getPublicUrl(thumbPath).data.publicUrl;
    }

    const { data, error } = await supabase.from('products').insert([{
      creator_id: req.user.id,
      ...fields,
      thumbnail_url: thumbnailUrl,
      file_path: filePath,
      current_version: version
    }]).select('id, name, description, price, thumbnail_url');
    if (error) throw error;
    const { error: vErr } = await supabase.from('product_versions').insert([{
      product_id: data[0].id, version, file_path: filePath,
      changelog: String(req.body.changelog || '').trim().slice(0, 5000)
    }]);
    if (vErr) console.error('version row failed', vErr.message);
    productApiCache.clear(); facetsCache = null;
    res.json({ success: true, product: data[0] });
  } catch (error) {
    sendError(res, error, 'Could not create product.');
  }
});

// Body: any of { name, description, price, category, tags, gameVersions, thumbnailPath }
// plus { filePath, version, changelog } to publish a new release.
app.put('/api/creator/products/:id', requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const { data: existing, error: findErr } = await supabase
      .from('products').select('*').eq('id', id).eq('creator_id', req.user.id).single();
    if (findErr || !existing) return res.status(403).json({ success: false, message: 'Not your product.' });

    const updates = readProductFields(req.body || {}, existing);
    const oldObjects = { thumb: null };
    let newVersion = null;

    if (req.body.filePath && req.body.filePath !== existing.file_path) {
      const version = normalizeReleaseVersion(req.body.version);
      if (!version) return res.status(400).json({ success: false, message: 'ใส่เลขเวอร์ชันใหม่เมื่ออัปไฟล์ใหม่ (เช่น 1.1.0)' });
      if (version === existing.current_version) return res.status(400).json({ success: false, message: 'เวอร์ชันใหม่ต้องไม่ซ้ำกับเวอร์ชันปัจจุบัน' });
      const { data: dup } = await supabase.from('product_versions').select('id').eq('product_id', id).eq('version', version).maybeSingle();
      if (dup) return res.status(400).json({ success: false, message: 'มีเวอร์ชันนี้อยู่แล้ว' });
      updates.file_path = await verifyUpload('addon', req.body.filePath, req.user.id);
      updates.current_version = version;
      newVersion = { product_id: id, version, file_path: updates.file_path, changelog: String(req.body.changelog || '').trim().slice(0, 5000) };
    }
    updates.updated_at = new Date().toISOString();
    if (req.body.thumbnailPath) {
      const thumbPath = await verifyUpload('thumbnail', req.body.thumbnailPath, req.user.id);
      updates.thumbnail_url = supabase.storage.from('thumbnails').getPublicUrl(thumbPath).data.publicUrl;
      if (updates.thumbnail_url !== existing.thumbnail_url) oldObjects.thumb = thumbnailPathFromUrl(existing.thumbnail_url);
    }

    const { data, error } = await supabase.from('products').update(updates).eq('id', id).select('id, name, description, price, thumbnail_url');
    if (error) throw error;

    // Older addon files stay: they belong to earlier rows in product_versions.
    if (newVersion) {
      const { error: vErr } = await supabase.from('product_versions').insert([newVersion]);
      if (vErr) console.error('version row failed', vErr.message);
    }
    await removeObjects('thumbnails', [oldObjects.thumb]);
    productApiCache.clear(); facetsCache = null;
    res.json({ success: true, product: data[0] });
  } catch (error) {
    sendError(res, error, 'Could not update product.');
  }
});

app.get('/api/creator/stats', requireOwner, async (req, res) => {
  try {
    const { data: purchases, error } = await supabase
      .from('purchases')
      .select('amount_paid, created_at, product_id, products!inner(id, name, creator_id)')
      .eq('products.creator_id', req.user.id);
    if (error) throw error;

    const { count } = await supabase
      .from('products').select('id', { count: 'exact', head: true })
      .eq('creator_id', req.user.id);

    const list = purchases || [];
    const revenue = list.reduce((s, p) => s + parseFloat(p.amount_paid || 0), 0);

    const days = [...Array(7)].map((_, i) => {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i)); return d;
    });
    const series = days.map(d => {
      const next = new Date(d); next.setDate(d.getDate() + 1);
      return list.filter(p => { const t = new Date(p.created_at); return t >= d && t < next; }).length;
    });
    const revenueSeries = days.map(d => {
      const next = new Date(d); next.setDate(d.getDate() + 1);
      return list.reduce((sum, p) => { const t = new Date(p.created_at); return t >= d && t < next ? sum + parseFloat(p.amount_paid || 0) : sum; }, 0);
    });

    const productMap = new Map();
    list.forEach(p => {
      const id = p.product_id || p.products?.id;
      if (!id) return;
      const current = productMap.get(id) || { id, name: p.products?.name || 'Addon', sales: 0, revenue: 0 };
      current.sales += 1;
      current.revenue += parseFloat(p.amount_paid || 0);
      productMap.set(id, current);
    });
    const topProducts = [...productMap.values()].sort((a, b) => b.sales - a.sales || b.revenue - a.revenue).slice(0, 5);

    res.json({ revenue, downloads: list.length, active: count || 0, series, revenueSeries, topProducts });
  } catch (error) {
    sendError(res, error, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

app.delete('/api/creator/products/:id', requireOwner, async (req, res) => {
  try {
    const { data: existing } = await supabase.from('products')
      .select('id, file_path, thumbnail_url').eq('id', req.params.id).eq('creator_id', req.user.id).maybeSingle();
    if (!existing) return res.status(404).json({ success: false, message: 'Product not found.' });

    const { count: sold } = await supabase.from('purchases')
      .select('id', { count: 'exact', head: true }).eq('product_id', existing.id);
    if (sold) return res.status(409).json({ success: false, message: `สินค้านี้มีคนซื้อแล้ว ${sold} คน ลบไม่ได้ (ลูกค้าจะเสียสิทธิ์ดาวน์โหลด)` });

    const { data: media, error: mediaErr } = await supabase
      .from('product_media').select('*').eq('product_id', existing.id);
    if (mediaErr) throw mediaErr;
    const { data: versions } = await supabase
      .from('product_versions').select('file_path').eq('product_id', existing.id);

    // Delete DB rows first; files are removed only after the product row is really gone,
    // so a failed delete never leaves a live product without its files.
    if (media?.length) {
      const { error } = await supabase.from('product_media').delete().eq('product_id', existing.id);
      if (error) throw error;
    }
    const { error } = await supabase.from('products').delete().eq('id', existing.id).eq('creator_id', req.user.id);
    if (error) {
      if (media?.length) await supabase.from('product_media').insert(media.map(({ id, ...m }) => m));
      if (error.code === '23503') {
        return res.status(409).json({ success: false, message: 'สินค้านี้มีคนซื้อแล้ว ลบไม่ได้ (ลูกค้าจะเสียสิทธิ์ดาวน์โหลด)' });
      }
      throw error;
    }

    await removeObjects('addons', [existing.file_path, ...(versions || []).map(v => v.file_path)]);
    await removeObjects('thumbnails', [
      thumbnailPathFromUrl(existing.thumbnail_url),
      ...(media || []).filter(m => m.media_type === 'image').map(m => thumbnailPathFromUrl(m.media_url))
    ]);
    productApiCache.clear(); facetsCache = null;
    res.json({ success: true, message: 'Product deleted.' });
  } catch (error) {
    sendError(res, error, 'Could not delete product.');
  }
});

// ========== WALLET ==========
app.get('/api/wallet', requireAuth, async (req, res) => {
  try {
    const { data: account, error } = await supabase.from('wallet_accounts').select('balance').eq('user_id', req.user.id).maybeSingle();
    if (error) throw error;
    const { data: transactions, error: txErr } = await supabase.from('wallet_transactions').select('id, amount, type, description, created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(30);
    if (txErr) throw txErr;
    res.json({ balance: Number(account?.balance || 0), transactions: transactions || [] });
  } catch (error) { res.status(500).json({ success:false, message:error.message }); }
});

app.post('/api/wallet/topup', requireAuth, upload.single('slip'), async (req, res) => {
  let claimed = null;
  try {
    const amount = Math.round(Number(req.body.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000 || !req.file) return res.status(400).json({ success: false, message: 'Invalid top-up request.' });

    const { transRef } = await verifySlip(req.file, amount, 'wallet-topup');
    await claimSlip(transRef, req.user.id, 'topup', amount);
    claimed = transRef;

    const { data, error } = await supabase.rpc('wallet_credit_topup', { p_user_id: req.user.id, p_amount: amount, p_trans_ref: transRef });
    if (error) throw error;
    claimed = null;
    res.json({ success: true, balance: Number(data?.balance ?? data ?? 0) });
  } catch (error) {
    if (claimed) await releaseSlip(claimed);
    sendError(res, error, 'Wallet top-up failed.');
  }
});

app.post('/api/wallet/pay', requireAuth, async (req, res) => {
  try {
    const productIds = normalizeProductIds(req.body.productIds);
    if (!productIds) return res.status(400).json({ success: false, message: 'Cart is empty.' });
    // wallet_pay_for_products charges list prices inside the database, so codes are PromptPay-only for now.
    if (req.body.discountCode) return res.status(400).json({ success: false, message: 'โค้ดส่วนลดใช้ได้กับการจ่ายด้วย PromptPay เท่านั้น' });

    const quote = await quoteCart(req.user.id, productIds);
    if (quote.missing.length) return res.status(409).json({ success: false, message: 'Some items are no longer available.', missing: quote.missing });

    await grantPurchases(freePurchaseRows(req.user.id, quote.free));
    const purchasedIds = [...quote.owned, ...quote.free.map(p => String(p.id))];

    if (!quote.paid.length) return res.json({ success: true, purchasedIds });

    const { data, error } = await supabase.rpc('wallet_pay_for_products', { p_user_id: req.user.id, p_product_ids: quote.paid.map(p => p.id) });
    if (error) throw error;
    if (!data?.success) return res.status(400).json(data || { success: false, message: 'Wallet payment failed.' });
    res.json({ ...data, purchasedIds: [...purchasedIds, ...quote.paid.map(p => String(p.id))] });
  } catch (error) {
    sendError(res, error, 'Wallet payment failed.');
  }
});

// ========== PAYMENT ==========
// What the user actually has to pay for: drops owned/deleted items and uses current prices.
app.post('/api/cart/quote', requireAuth, async (req, res) => {
  try {
    const productIds = normalizeProductIds(req.body.productIds);
    if (!productIds) return res.status(400).json({ success: false, message: 'Cart is empty.' });
    const q = await quoteCart(req.user.id, productIds, req.body.discountCode);
    res.json({ success: true, missing: q.missing, owned: q.owned, free: q.free, paid: q.paid, subtotal: q.subtotal, discount: q.discount, total: q.total });
  } catch (error) {
    sendError(res, error, 'Could not price the cart.');
  }
});

app.post('/api/verify-cart-payment', requireAuth, upload.single('slip'), async (req, res) => {
  let claimed = null;
  try {
    const productIds = normalizeProductIds(req.body.productIds);
    if (!productIds) return res.status(400).json({ success: false, message: 'Missing cart.' });

    const quote = await quoteCart(req.user.id, productIds, req.body.discountCode);
    if (quote.missing.length) {
      return res.status(409).json({ success: false, message: 'Some items are no longer available. Please review your cart.', missing: quote.missing });
    }
    // The client tells us the amount it showed the buyer; refuse before touching the slip if it differs.
    if (req.body.expectedTotal !== undefined && toSatang(req.body.expectedTotal) !== toSatang(quote.total)) {
      return res.status(409).json({ success: false, message: `ยอดตะกร้าเปลี่ยนเป็น ฿${quote.total.toFixed(2)} กรุณาตรวจสอบอีกครั้ง`, total: quote.total });
    }

    await grantPurchases(freePurchaseRows(req.user.id, quote.free));
    const alreadyOwned = [...quote.owned, ...quote.free.map(p => String(p.id))];
    if (!quote.paid.length) {
      return res.json({ success: true, message: 'Nothing to pay for.', count: 0, purchasedIds: alreadyOwned });
    }
    const paidItems = applyDiscountToItems(quote.paid, quote.discount?.amountOff || 0);
    const purchasedIds = [...alreadyOwned, ...quote.paid.map(p => String(p.id))];
    const rowsFor = (transRef) => paidItems.map(item => ({
      user_id: req.user.id, product_id: item.id, trans_ref: transRef, amount_paid: item.pay
    }));

    // A code that covers the whole cart: nothing to transfer, the redemption is the payment.
    if (toSatang(quote.total) === 0) {
      const ref = `DISCOUNT-${quote.discount.code}-${req.user.id}-${Date.now()}`;
      const { data: ok, error } = await supabase.rpc('redeem_discount', { p_code: quote.discount.code, p_user_id: req.user.id, p_trans_ref: ref, p_amount_off: quote.discount.amountOff });
      if (error) throw error;
      if (!ok) return res.status(400).json({ success: false, message: 'โค้ดนี้ใช้ไม่ได้แล้ว' });
      await grantPurchases(rowsFor(ref));
      return res.json({ success: true, message: 'Redeemed!', count: quote.paid.length, purchasedIds });
    }

    if (!req.file) return res.status(400).json({ success: false, message: 'Missing slip.' });
    const { transRef } = await verifySlip(req.file, quote.total, 'cart');
    await claimSlip(transRef, req.user.id, 'cart', quote.total);
    claimed = transRef;

    await grantPurchases(rowsFor(transRef));
    claimed = null;

    if (quote.discount) {
      // The buyer already paid the discounted price, so a code that ran out in the meantime is only logged.
      const { data: ok, error } = await supabase.rpc('redeem_discount', { p_code: quote.discount.code, p_user_id: req.user.id, p_trans_ref: transRef, p_amount_off: quote.discount.amountOff });
      if (error || !ok) console.warn('Discount redemption after payment failed', quote.discount.code, transRef, error?.message);
    }

    res.json({ success: true, message: 'Payment verified!', count: quote.paid.length, purchasedIds });
  } catch (error) {
    if (claimed && !error?.partial) await releaseSlip(claimed);
    sendError(res, error, 'Server verification error.');
  }
});

// ========== OMISE (Opn Payments) ==========
// Set OMISE_SECRET_KEY (skey_test_… or skey_live_…) on the Worker to switch checkout and wallet top-up from
// slip upload to Omise: the buyer pays a QR or an app made by Omise and Omise tells us when the money is in.
// OMISE_METHODS: comma-separated payment methods enabled on the Omise account (default: promptpay).
// Webhook endpoint to register in the Omise dashboard: https://<site>/api/omise/webhook
const OMISE_SKEY = String(process.env.OMISE_SECRET_KEY || '').trim();
const OMISE_API = String(process.env.OMISE_API_URL || 'https://api.omise.co').replace(/\/+$/, '');
const OMISE_ON = /^skey_/.test(OMISE_SKEY);
const OMISE_TEST = /^skey_test_/.test(OMISE_SKEY);
const OMISE_METHOD_NAMES = {
  promptpay: 'PromptPay', truemoney_jumpapp: 'TrueMoney Wallet', mobile_banking_kbank: 'K PLUS', mobile_banking_scb: 'SCB EASY',
  mobile_banking_bay: 'KMA (กรุงศรี)', mobile_banking_bbl: 'Bualuang mBanking', mobile_banking_ktb: 'Krungthai NEXT'
};
const OMISE_METHODS = String(process.env.OMISE_METHODS || 'promptpay').split(',').map(s => s.trim()).filter(m => OMISE_METHOD_NAMES[m]);
const CHARGE_ID_RE = /^chrg_[A-Za-z0-9_]+$/;
const OMISE_MIN_SATANG = 2000; // Omise's smallest charge and transfer: ฿20

async function omise(method, path, body) {
  if (!OMISE_ON) throw new HttpError(503, 'ยังไม่ได้เปิดใช้ Omise');
  const res = await fetch(OMISE_API + path, {
    method,
    headers: { Authorization: 'Basic ' + Buffer.from(OMISE_SKEY + ':').toString('base64'), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.object === 'error') {
    console.error('Omise', method, path, res.status, data?.code, data?.message);
    if (data?.code === 'not_authorized' && /^\/(recipients|transfers)/.test(path)) {
      throw new HttpError(403, 'บัญชี Omise ยังไม่ได้เปิดสิทธิ์โอนเงินผ่าน API (Recipients/Transfers) — ติดต่อ Omise ให้เปิดก่อน หรือโอนเองแล้วบันทึกแบบไม่ติ๊ก Omise');
    }
    throw new HttpError(res.status >= 500 || !data ? 502 : 400, data?.message ? `Omise: ${data.message}` : 'ติดต่อ Omise ไม่สำเร็จ ลองใหม่อีกครั้ง');
  }
  return data;
}
const chargeOut = (row, ch) => {
  const sc = ch?.source?.scannable_code;
  return {
    chargeId: row.charge_id, purpose: row.purpose, method: row.method, amount: Number(row.amount),
    status: row.fulfilled_at ? 'successful' : row.status,
    qr: sc ? `/api/omise/charges/${row.charge_id}/qr` : null,
    authorizeUri: sc ? null : ch?.authorize_uri || null, expiresAt: ch?.expires_at || null,
    purchasedIds: row.purpose === 'cart' && row.fulfilled_at ? (row.items || []).map(i => String(i.id)) : undefined,
    failure: row.failure || null, test: OMISE_TEST
  };
};

// Gives the buyer what a successful charge paid for, exactly once.
async function settleOmiseCharge(ch) {
  const { data: row, error } = await supabase.from('omise_charges').select('*').eq('charge_id', ch.id).maybeSingle();
  if (error) throw error;
  if (!row || row.fulfilled_at) return row;
  if (ch.status !== 'successful') {
    const end = { failed: 'failed', expired: 'expired', reversed: 'failed' }[ch.status];
    if (end && row.status === 'pending') {
      const patch = { status: end, failure: ch.failure_message || ch.failure_code || null };
      await supabase.from('omise_charges').update(patch).eq('charge_id', ch.id).eq('status', 'pending');
      return { ...row, ...patch };
    }
    return row;
  }
  if (Number(ch.amount) !== toSatang(row.amount) || String(ch.currency || '').toLowerCase() !== 'thb') {
    console.error('Omise amount mismatch', ch.id, ch.amount, ch.currency, row.amount);
    await supabase.from('omise_charges').update({ status: 'mismatch', failure: 'ยอดที่ Omise แจ้งไม่ตรงกับยอดสั่งซื้อ' }).eq('charge_id', ch.id);
    return { ...row, status: 'mismatch' };
  }
  const now = new Date().toISOString();
  const { data: mine, error: claimErr } = await supabase.from('omise_charges')
    .update({ status: 'successful', paid_at: ch.paid_at || now, fulfilled_at: now }).eq('charge_id', ch.id).is('fulfilled_at', null).select('*').maybeSingle();
  if (claimErr) throw claimErr;
  if (!mine) return (await supabase.from('omise_charges').select('*').eq('charge_id', ch.id).maybeSingle()).data;
  try {
    await supabase.from('payment_slips').insert([{ trans_ref: ch.id, user_id: row.user_id, purpose: row.purpose, amount: row.amount }]).then(() => {}, () => {});
    if (row.purpose === 'topup') {
      const { error: e } = await supabase.rpc('wallet_credit_topup', { p_user_id: row.user_id, p_amount: Number(row.amount), p_trans_ref: ch.id });
      if (e && !String(e.message).includes('already used')) throw e;
    } else {
      await grantPurchases((row.items || []).map(i => ({ user_id: row.user_id, product_id: i.id, trans_ref: ch.id, amount_paid: i.pay })));
      if (row.discount?.code) {
        const { data: ok, error: e } = await supabase.rpc('redeem_discount', { p_code: row.discount.code, p_user_id: row.user_id, p_trans_ref: ch.id, p_amount_off: row.discount.amountOff });
        if (e || !ok) console.warn('Discount redemption after Omise payment failed', row.discount.code, ch.id, e?.message);
      }
    }
  } catch (e) {
    // Let the next poll or webhook retry (purchases and top-ups ignore what was already recorded).
    await supabase.from('omise_charges').update({ fulfilled_at: null, status: 'pending' }).eq('charge_id', ch.id);
    throw e;
  }
  return mine;
}

// Body: { purpose: 'cart' | 'topup', method, productIds?, discountCode?, expectedTotal?, amount? }
app.post('/api/omise/charge', requireAuth, async (req, res) => {
  try {
    if (!OMISE_ON) throw new HttpError(503, 'ยังไม่ได้เปิดใช้ Omise');
    const purpose = req.body.purpose === 'topup' ? 'topup' : 'cart';
    const method = String(req.body.method || 'promptpay');
    if (!OMISE_METHODS.includes(method)) throw new HttpError(400, 'วิธีชำระเงินนี้ยังไม่เปิดใช้');
    let amount, items = [], discount = null, description;
    if (purpose === 'topup') {
      amount = Math.round(Number(req.body.amount) * 100) / 100;
      if (!Number.isFinite(amount) || amount < 1 || amount > 100000) throw new HttpError(400, 'จำนวนเงินไม่ถูกต้อง');
      description = 'MC Wallet top-up';
    } else {
      const productIds = normalizeProductIds(req.body.productIds);
      if (!productIds) throw new HttpError(400, 'Cart is empty.');
      const quote = await quoteCart(req.user.id, productIds, req.body.discountCode);
      if (quote.missing.length) return res.status(409).json({ success: false, message: 'Some items are no longer available. Please review your cart.', missing: quote.missing });
      if (req.body.expectedTotal !== undefined && toSatang(req.body.expectedTotal) !== toSatang(quote.total)) {
        return res.status(409).json({ success: false, message: `ยอดตะกร้าเปลี่ยนเป็น ฿${quote.total.toFixed(2)} กรุณาตรวจสอบอีกครั้ง`, total: quote.total });
      }
      await grantPurchases(freePurchaseRows(req.user.id, quote.free));
      if (!quote.paid.length || toSatang(quote.total) === 0) throw new HttpError(409, 'ไม่มียอดที่ต้องจ่ายผ่าน Omise');
      items = applyDiscountToItems(quote.paid, quote.discount?.amountOff || 0).map(i => ({ id: i.id, pay: i.pay }));
      discount = quote.discount ? { code: quote.discount.code, amountOff: quote.discount.amountOff } : null;
      amount = quote.total;
      description = quote.paid.map(p => p.name).join(', ').slice(0, 250);
    }
    if (toSatang(amount) < OMISE_MIN_SATANG) throw new HttpError(400, `ยอดขั้นต่ำสำหรับการจ่ายผ่าน Omise คือ ฿${OMISE_MIN_SATANG / 100} — ยอดที่ต่ำกว่านี้ใช้ MC Wallet แทน`);
    const back = `https://${req.get("host")}/shop?omise=1`;
    const ch = await omise('POST', '/charges', {
      amount: toSatang(amount), currency: 'thb', description,
      source: { type: method }, return_uri: back,
      metadata: { user_id: req.user.id, purpose }
    });
    const row = { charge_id: ch.id, user_id: req.user.id, purpose, method, amount, items, discount, status: 'pending' };
    const { error } = await supabase.from('omise_charges').insert([row]);
    if (error) throw error;
    res.json({ success: true, charge: chargeOut({ ...row, status: 'pending' }, ch) });
  } catch (error) { sendError(res, error, 'Could not start the payment.'); }
});

// The buyer's page polls this until the charge settles; it also settles the charge if the webhook is late.
app.get('/api/omise/charges/:id', requireAuth, async (req, res) => {
  try {
    if (!CHARGE_ID_RE.test(req.params.id)) throw new HttpError(400, 'Bad charge id.');
    const { data: row, error } = await supabase.from('omise_charges').select('*').eq('charge_id', req.params.id).eq('user_id', req.user.id).maybeSingle();
    if (error) throw error;
    if (!row) throw new HttpError(404, 'ไม่พบรายการชำระเงิน');
    let out = row, ch = null;
    if (!row.fulfilled_at && row.status === 'pending') { ch = await omise('GET', `/charges/${row.charge_id}`); out = (await settleOmiseCharge(ch)) || row; }
    let balance;
    if (out.purpose === 'topup' && out.fulfilled_at) {
      const { data: w } = await supabase.from('wallet_accounts').select('balance').eq('user_id', req.user.id).maybeSingle();
      balance = Number(w?.balance || 0);
    }
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, charge: { ...chargeOut(out, ch), balance } });
  } catch (error) { sendError(res, error, 'Could not check the payment.'); }
});

// The QR image Omise made for a PromptPay charge (Omise serves it only with our key).
app.get('/api/omise/charges/:id/qr', requireAuth, async (req, res) => {
  try {
    if (!CHARGE_ID_RE.test(req.params.id)) throw new HttpError(400, 'Bad charge id.');
    const { data: row } = await supabase.from('omise_charges').select('charge_id').eq('charge_id', req.params.id).eq('user_id', req.user.id).maybeSingle();
    if (!row) throw new HttpError(404, 'ไม่พบรายการชำระเงิน');
    const ch = await omise('GET', `/charges/${row.charge_id}`);
    const uri = ch.source?.scannable_code?.image?.download_uri;
    if (!uri || !uri.startsWith(OMISE_API + '/')) throw new HttpError(404, 'ไม่มี QR สำหรับรายการนี้');
    let img = await fetch(uri, { headers: { Authorization: 'Basic ' + Buffer.from(OMISE_SKEY + ':').toString('base64') }, redirect: 'manual' });
    const loc = img.headers.get('location');
    if (img.status >= 300 && img.status < 400 && /^https:\/\//.test(loc || '')) img = await fetch(loc);
    if (!img.ok) throw new HttpError(502, 'โหลด QR ไม่สำเร็จ');
    res.set('Content-Type', img.headers.get('content-type') || 'image/svg+xml');
    res.set('Cache-Control', 'private, max-age=600');
    res.send(Buffer.from(await img.arrayBuffer()));
  } catch (error) { sendError(res, error, 'Could not load the QR.'); }
});

// Omise calls this on charge events. The body is only a hint: the charge is read back from Omise with our key.
app.post('/api/omise/webhook', async (req, res) => {
  try {
    const id = req.body?.data?.id;
    if (OMISE_ON && String(req.body?.key || '').startsWith('charge.') && CHARGE_ID_RE.test(String(id || ''))) {
      await settleOmiseCharge(await omise('GET', `/charges/${id}`));
    }
    res.json({ received: true });
  } catch (error) {
    console.error('Omise webhook failed', error?.message);
    res.status(500).json({ received: false }); // Omise retries
  }
});

// ========== LIBRARY & DOWNLOADS ==========
app.get('/api/user/library', requireAuth, async (req, res) => {
  try {
    // The store owner has every product without buying it (no purchase rows, so sales stats stay correct).
    if (OWNER_USER_ID && String(req.user.id) === OWNER_USER_ID) {
      const { data, error } = await supabase.from('products').select('id, name, thumbnail_url');
      if (error) throw error;
      return res.json(data.map(p => ({ created_at: new Date().toISOString(), products: p })));
    }
    const { data, error } = await supabase
      .from('purchases')
      .select('created_at, products(id, name, thumbnail_url)')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (error) {
    sendError(res, error, 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');
  }
});

// Body: { productId, versionId? } — versionId downloads an older release.
app.post('/api/downloads', requireAuth, async (req, res) => {
  try {
    const { productId, versionId } = req.body;
    if (!productId) return res.status(400).json({ success: false, message: 'Missing product.' });
    const isOwner = !!OWNER_USER_ID && String(req.user.id) === OWNER_USER_ID;
    if (!isOwner) {
      const { data: owned } = await supabase.from('purchases')
        .select('id').eq('user_id', req.user.id).eq('product_id', productId).maybeSingle();
      if (!owned) return res.status(403).json({ success: false, message: 'Purchase not found.' });
    }

    const { data: product } = await supabase.from('products')
      .select('file_path, name, current_version').eq('id', productId).single();
    let filePath = product?.file_path;
    let version = product?.current_version || '';
    if (versionId) {
      const { data: v } = await supabase.from('product_versions')
        .select('file_path, version').eq('id', versionId).eq('product_id', productId).maybeSingle();
      if (!v) return res.status(404).json({ success: false, message: 'Version not found.' });
      filePath = v.file_path; version = v.version;
    }
    if (!filePath) return res.status(404).json({ success: false, message: 'File missing.' });

    const { data: signed, error } = await supabase.storage
      .from('addons').createSignedUrl(filePath, 3600);
    if (error) throw error;

    // Counts each user once per product (see product_downloads trigger).
    const { error: dlErr } = await supabase.from('product_downloads')
      .insert([{ product_id: productId, user_id: req.user.id }]);
    if (dlErr && dlErr.code !== '23505') console.error('download count failed', dlErr.message);

    res.json({ success: true, name: product.name, version, url: signed.signedUrl });
  } catch (error) {
    sendError(res, error, 'Download failed.');
  }
});

// ========== VERSIONS / CHANGELOG ==========
app.get('/api/products/:id/versions', async (req, res) => {
  try {
    const { data, error } = await supabase.from('product_versions')
      .select('id, version, changelog, created_at')
      .eq('product_id', req.params.id).order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.json(data || []);
  } catch (error) {
    sendError(res, error, 'Could not load versions.');
  }
});

// ========== REVIEWS ==========
app.get('/api/products/:id/reviews', optionalAuth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('product_reviews')
      .select('id, user_id, author_name, rating, body, created_at, updated_at')
      .eq('product_id', req.params.id).order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    const reviews = (data || []).map(({ user_id, ...r }) => ({ ...r, mine: !!req.user && user_id === req.user.id }));
    res.json(reviews);
  } catch (error) {
    sendError(res, error, 'Could not load reviews.');
  }
});

// Body: { rating: 1-5, body }. Only people who own the product can review it; one review each (editable).
app.post('/api/products/:id/reviews', requireAuth, async (req, res) => {
  try {
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ success: false, message: 'ให้คะแนน 1–5 ดาว' });
    const body = String(req.body.body || '').trim().slice(0, 2000);

    const { data: owned } = await supabase.from('purchases')
      .select('id').eq('user_id', req.user.id).eq('product_id', req.params.id).maybeSingle();
    if (!owned) return res.status(403).json({ success: false, message: 'รีวิวได้เฉพาะคนที่มีสินค้านี้แล้ว' });

    const meta = req.user.user_metadata || {};
    const authorName = String(meta.username || meta.minecraft_ign || 'ผู้ใช้').slice(0, 40);
    const { error } = await supabase.from('product_reviews').upsert([{
      product_id: req.params.id, user_id: req.user.id, author_name: authorName,
      rating, body, updated_at: new Date().toISOString()
    }], { onConflict: 'product_id,user_id' });
    if (error) throw error;
    productApiCache.clear();
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'Could not save review.');
  }
});

app.delete('/api/products/:id/reviews/mine', requireAuth, async (req, res) => {
  try {
    const { error } = await supabase.from('product_reviews').delete().eq('product_id', req.params.id).eq('user_id', req.user.id);
    if (error) throw error;
    productApiCache.clear();
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'Could not delete review.');
  }
});

// ========== REPORTS ==========
const REPORT_REASONS = ['broken', 'malware', 'stolen', 'inappropriate', 'other'];

// Body: { reason, details }
app.post('/api/products/:id/report', requireAuth, async (req, res) => {
  try {
    const reason = String(req.body.reason || '');
    if (!REPORT_REASONS.includes(reason)) return res.status(400).json({ success: false, message: 'เลือกเหตุผลในการรายงาน' });
    const details = String(req.body.details || '').trim().slice(0, 1000);
    const { data: product } = await supabase.from('products').select('id').eq('id', req.params.id).maybeSingle();
    if (!product) return res.status(404).json({ success: false, message: 'Product not found.' });

    const { error } = await supabase.from('product_reports').insert([{ product_id: product.id, user_id: req.user.id, reason, details }]);
    if (error?.code === '23505') return res.json({ success: true, already: true });
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'Could not send report.');
  }
});

app.get('/api/owner/reports', requireOwner, async (req, res) => {
  try {
    const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
    const { data, error } = await supabase.from('product_reports')
      .select('id, product_id, reason, details, status, created_at, resolved_at, products(name, thumbnail_url)')
      .eq('status', status).order('created_at', { ascending: false }).limit(100);
    if (error) throw error;
    res.json(data || []);
  } catch (error) {
    sendError(res, error, 'Could not load reports.');
  }
});

// Body: { status: 'resolved' | 'dismissed' | 'open' }
app.patch('/api/owner/reports/:id', requireOwner, async (req, res) => {
  try {
    const status = String(req.body.status || '');
    if (!['open', 'resolved', 'dismissed'].includes(status)) return res.status(400).json({ success: false, message: 'Invalid status.' });
    const { error } = await supabase.from('product_reports')
      .update({ status, resolved_at: status === 'open' ? null : new Date().toISOString() }).eq('id', req.params.id);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'Could not update report.');
  }
});

// ========== DISCOUNT CODES (owner) ==========
app.get('/api/owner/discounts', requireOwner, async (req, res) => {
  try {
    const { data, error } = await supabase.from('discount_codes').select('*').order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data || []);
  } catch (error) {
    sendError(res, error, 'Could not load discount codes.');
  }
});

// Body: { code, kind: 'percent'|'fixed', value, minTotal?, maxUses?, expiresAt? }
app.post('/api/owner/discounts', requireOwner, async (req, res) => {
  try {
    const code = normalizeCode(req.body.code);
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return res.status(400).json({ success: false, message: 'โค้ดต้องเป็น A-Z, 0-9, - หรือ _ ยาว 3–32 ตัว' });
    const kind = req.body.kind === 'fixed' ? 'fixed' : 'percent';
    const value = parsePrice(req.body.value);
    if (!value || (kind === 'percent' && value > 100)) return res.status(400).json({ success: false, message: kind === 'percent' ? 'ส่วนลดต้องอยู่ระหว่าง 1–100%' : 'จำนวนเงินส่วนลดไม่ถูกต้อง' });
    const minTotal = req.body.minTotal ? parsePrice(req.body.minTotal) : 0;
    if (minTotal === null) return res.status(400).json({ success: false, message: 'ยอดขั้นต่ำไม่ถูกต้อง' });
    const maxUses = req.body.maxUses ? Number(req.body.maxUses) : null;
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return res.status(400).json({ success: false, message: 'จำนวนครั้งไม่ถูกต้อง' });
    let expiresAt = null;
    if (req.body.expiresAt) {
      const d = new Date(req.body.expiresAt);
      if (Number.isNaN(d.getTime())) return res.status(400).json({ success: false, message: 'วันหมดอายุไม่ถูกต้อง' });
      expiresAt = d.toISOString();
    }
    const { data, error } = await supabase.from('discount_codes')
      .insert([{ code, kind, value, min_total: minTotal, max_uses: maxUses, expires_at: expiresAt }]).select().single();
    if (error?.code === '23505') return res.status(409).json({ success: false, message: 'มีโค้ดนี้อยู่แล้ว' });
    if (error) throw error;
    res.json({ success: true, discount: data });
  } catch (error) {
    sendError(res, error, 'Could not create discount code.');
  }
});

// Body: { active: boolean }
app.patch('/api/owner/discounts/:code', requireOwner, async (req, res) => {
  try {
    const { error } = await supabase.from('discount_codes')
      .update({ active: !!req.body.active }).eq('code', normalizeCode(req.params.code));
    if (error) throw error;
    res.json({ success: true });
  } catch (error) {
    sendError(res, error, 'Could not update discount code.');
  }
});

// ========== SHARE PAGE (link previews) ==========
// /p/:id is rewritten to this function (vercel.json); Vercel keeps the original path. Crawlers (Discord, Facebook, LINE, X) read the
// Open Graph tags; people are sent straight on to the store with the product open.
const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

app.get(['/p/:id', '/api/share/:id'], async (req, res) => {
  const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const target = `/shop?product=${encodeURIComponent(req.params.id)}`;
  try {
    const { data: p } = await supabase.from('products')
      .select('id, name, description, price, thumbnail_url, rating_avg, rating_count').eq('id', req.params.id).maybeSingle();
    if (!p) return res.redirect(302, '/shop');

    const price = Number(p.price) > 0 ? `฿${Number(p.price).toFixed(2)}` : 'ฟรี';
    const rating = p.rating_count ? ` • ★ ${Number(p.rating_avg).toFixed(1)} (${p.rating_count})` : '';
    const desc = `${price}${rating} — ${String(p.description || '').replace(/\s+/g, ' ').slice(0, 180)}`;
    const title = `${p.name} | Worlex Group`;
    const url = `${origin}/p/${encodeURIComponent(p.id)}`;
    res.set('Cache-Control', 'public, max-age=300, s-maxage=300');
    res.type('html').send(`<!DOCTYPE html>
<html lang="th"><head><meta charset="utf-8">
<title>${escHtml(title)}</title>
<meta name="description" content="${escHtml(desc)}">
<meta property="og:type" content="product">
<meta property="og:title" content="${escHtml(p.name)}">
<meta property="og:description" content="${escHtml(desc)}">
<meta property="og:url" content="${escHtml(url)}">
${p.thumbnail_url ? `<meta property="og:image" content="${escHtml(p.thumbnail_url)}">` : ''}
<meta name="twitter:card" content="${p.thumbnail_url ? 'summary_large_image' : 'summary'}">
<meta name="twitter:title" content="${escHtml(p.name)}">
<meta name="twitter:description" content="${escHtml(desc)}">
${p.thumbnail_url ? `<meta name="twitter:image" content="${escHtml(p.thumbnail_url)}">` : ''}
<meta name="theme-color" content="#0a0a0a">
<meta http-equiv="refresh" content="0; url=${escHtml(target)}">
<link rel="canonical" href="${escHtml(url)}">
</head><body><p><a href="${escHtml(target)}">${escHtml(p.name)}</a></p>
<script>location.replace(${JSON.stringify(target)});</script></body></html>`);
  } catch (error) {
    console.error(error);
    res.redirect(302, target);
  }
});

// ==========================================
// RECEIPTS
// ==========================================
// รหัสลูกค้า = user id (UUID) ซึ่งไม่เปลี่ยนแม้ลูกค้าเปลี่ยนชื่อ
// customerCode คือรูปย่อไว้แสดง/อ่านง่าย (C-XXXXXXXX)
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RECEIPT_NO_RE = /^R-[0-9A-F]{10}$/;
const CUSTOMER_CODE_RE = /^C-[0-9A-F]{4,8}$/i;
const customerCodeOf = (id) => 'C-' + String(id).replace(/-/g, '').slice(0, 8).toUpperCase();
const isOwnerUser = (u) => !!OWNER_USER_ID && String(u?.id) === OWNER_USER_ID;

const RECEIPT_COLS = 'id, user_id, product_id, trans_ref, amount_paid, created_at, receipt_no, product_name, buyer_name, products(name)';

function paymentMethodOf(ref) {
  const r = String(ref || '');
  if (r.startsWith('FREE-')) return 'free';
  if (r.startsWith('DISCOUNT-')) return 'discount';
  return 'transfer'; // สลิปธนาคาร/พร้อมเพย์/วอลเลต (ขึ้นกับ ref ที่ระบบบันทึก)
}

// รวมแถว purchases ที่มี receipt_no เดียวกันเป็นใบเสร็จใบเดียว
function groupReceipts(rows) {
  const map = new Map();
  for (const r of rows || []) {
    const key = r.receipt_no || `R-${r.id}`;
    let rc = map.get(key);
    if (!rc) {
      rc = {
        receiptNo: key,
        customerId: r.user_id,
        customerCode: customerCodeOf(r.user_id),
        buyerName: r.buyer_name || '',
        method: paymentMethodOf(r.trans_ref),
        transRef: paymentMethodOf(r.trans_ref) === 'transfer' ? r.trans_ref : null,
        issuedAt: r.created_at,
        items: [],
        _satang: 0
      };
      map.set(key, rc);
    }
    rc.items.push({
      productId: r.product_id,
      name: r.product_name || r.products?.name || 'Addon',
      amountPaid: Number(r.amount_paid || 0)
    });
    rc._satang += toSatang(r.amount_paid);
    if (r.created_at < rc.issuedAt) rc.issuedAt = r.created_at;
  }
  return [...map.values()].map(({ _satang, ...rc }) => ({ ...rc, total: _satang / 100 }));
}

// ใบเสร็จทั้งหมดของฉัน
app.get('/api/receipts', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase.from('purchases').select(RECEIPT_COLS)
      .eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    res.json(groupReceipts(data));
  } catch (error) {
    sendError(res, error, 'Could not load receipts.');
  }
});

// ใบเสร็จใบเดียว (ลูกค้าดูได้เฉพาะของตัวเอง, เจ้าของร้านดูได้ทุกใบ)
app.get('/api/receipts/:no', requireAuth, async (req, res) => {
  try {
    const no = String(req.params.no || '').toUpperCase();
    if (!RECEIPT_NO_RE.test(no)) return res.status(400).json({ success: false, message: 'เลขที่ใบเสร็จไม่ถูกต้อง' });
    let q = supabase.from('purchases').select(RECEIPT_COLS).eq('receipt_no', no);
    if (!isOwnerUser(req.user)) q = q.eq('user_id', req.user.id);
    const { data, error } = await q;
    if (error) throw error;
    const [receipt] = groupReceipts(data);
    if (!receipt) return res.status(404).json({ success: false, message: 'ไม่พบใบเสร็จนี้' });
    res.json({
      ...receipt,
      store: { name: String(process.env.STORE_NAME || 'Minecraft Addons Store').slice(0, 80) }
    });
  } catch (error) {
    sendError(res, error, 'Could not load receipt.');
  }
});

// เจ้าของร้าน: เช็กลูกค้าจากรหัส (UUID เต็ม หรือ C-XXXXXXXX) หรือจากเลขที่ใบเสร็จ (R-XXXXXXXXXX)
app.get('/api/owner/customers/lookup', requireOwner, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    let userId = null;

    if (UUID_RE.test(q)) {
      userId = q.toLowerCase();
    } else if (CUSTOMER_CODE_RE.test(q)) {
      const { data, error } = await supabase.rpc('find_user_by_code', { p_code: q });
      if (error) throw error;
      userId = data || null;
    } else if (RECEIPT_NO_RE.test(q.toUpperCase())) {
      const { data, error } = await supabase.from('purchases').select('user_id')
        .eq('receipt_no', q.toUpperCase()).limit(1);
      if (error) throw error;
      userId = data?.[0]?.user_id || null;
    } else {
      return res.status(400).json({ success: false, message: 'ใส่รหัสลูกค้า (UUID หรือ C-XXXXXXXX) หรือเลขที่ใบเสร็จ (R-XXXXXXXXXX)' });
    }
    if (!userId) return res.status(404).json({ success: false, message: 'ไม่พบลูกค้า' });

    const { data: auth, error: authErr } = await supabase.auth.admin.getUserById(userId);
    if (authErr || !auth?.user) return res.status(404).json({ success: false, message: 'ไม่พบลูกค้า' });
    const u = auth.user, meta = u.user_metadata || {};

    const { data: rows, error } = await supabase.from('purchases').select(RECEIPT_COLS)
      .eq('user_id', userId).order('created_at', { ascending: false }).limit(500);
    if (error) throw error;
    const receipts = groupReceipts(rows);

    res.json({
      customer: {
        id: u.id,
        code: customerCodeOf(u.id),
        email: u.email || null,
        username: meta.username || '',      // ชื่อปัจจุบัน (เปลี่ยนได้)
        ign: meta.minecraft_ign || '',
        joinedAt: u.created_at
      },
      totalSpent: receipts.reduce((s, r) => s + toSatang(r.total), 0) / 100,
      receipts
    });
  } catch (error) {
    sendError(res, error, 'Could not look up customer.');
  }
});

// ==========================================
// PROFILE PICTURE: cropped in the browser (GIFs kept as they are so they stay animated), stored in a public bucket.
// One file per user: a new picture replaces the old one.
// ==========================================
const AVATAR_BUCKET = 'avatars';
const MAX_AVATAR_BYTES = 3 * 1024 * 1024;
const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const avatarUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_AVATAR_BYTES, files: 1 } });
// The file's real type from its first bytes, never the browser's word for it. Anything else (SVG, HTML...) is refused.
function sniffImage(buf) {
  if (!buf || buf.length < 12) return null;
  const head = (a, b) => buf.subarray(a, b).toString('latin1');
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { type: 'image/jpeg', ext: 'jpg' };
  if (head(0, 8) === '\x89PNG\r\n\x1a\n') return { type: 'image/png', ext: 'png' };
  if (head(0, 6) === 'GIF87a' || head(0, 6) === 'GIF89a') return { type: 'image/gif', ext: 'gif' };
  if (head(0, 4) === 'RIFF' && head(8, 12) === 'WEBP') return { type: 'image/webp', ext: 'webp' };
  return null;
}
let avatarBucketReady = false;
async function ensureAvatarBucket() {
  if (avatarBucketReady) return;
  const { data } = await supabase.storage.getBucket(AVATAR_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(AVATAR_BUCKET, { public: true, fileSizeLimit: MAX_AVATAR_BYTES, allowedMimeTypes: AVATAR_TYPES });
    if (error && !/exist/i.test(error.message || '')) throw error;
  }
  avatarBucketReady = true;
}
// Deletes the user's stored pictures, except `keep`.
async function clearAvatars(userId, keep) {
  const dir = `u/${userId}`;
  const { data, error } = await supabase.storage.from(AVATAR_BUCKET).list(dir, { limit: 100 });
  if (error) return console.error('avatar list:', error.message);
  const old = (data || []).map(f => `${dir}/${f.name}`).filter(p => p !== keep);
  if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old);
}
// Puts the picture on the account (null = back to the Discord picture) and on the staff card, if any.
async function setAvatar(user, url) {
  const { data, error } = await supabase.auth.admin.updateUserById(user.id, { user_metadata: { custom_avatar: url } });
  if (error) throw error;
  const fresh = data?.user || user;
  const { error: se } = await supabase.from('staff_members').update({ avatar_url: avatarFromUser(fresh) }).eq('user_id', user.id);
  if (se) console.error('staff avatar sync:', se.message);
  return fresh;
}

app.post('/api/profile/avatar', requireAuth, (req, res, next) => avatarUpload.single('avatar')(req, res, err => {
  if (!err) return next();
  res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? `รูปใหญ่เกิน ${MAX_AVATAR_BYTES / 1048576} MB` : 'อัปโหลดรูปไม่สำเร็จ' });
}), async (req, res) => {
  try {
    const kind = sniffImage(req.file?.buffer);
    if (!kind) throw new HttpError(400, 'ใช้ได้เฉพาะรูป JPG, PNG, WebP หรือ GIF');
    await ensureAvatarBucket();
    const path = `u/${req.user.id}/${Date.now().toString(36)}-${randomId()}.${kind.ext}`;
    const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, req.file.buffer, { contentType: kind.type, cacheControl: '31536000', upsert: false });
    if (error) throw error;
    const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
    try { await setAvatar(req.user, url); }
    catch (e) { await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => {}); throw e; }
    await clearAvatars(req.user.id, path).catch(e => console.error('avatar cleanup:', e.message));
    res.json({ success: true, avatarUrl: url });
  } catch (error) { sendError(res, error, 'Could not save the profile picture.'); }
});

// Back to the picture from Discord (or initials when there is none).
app.delete('/api/profile/avatar', requireAuth, async (req, res) => {
  try {
    const fresh = await setAvatar(req.user, null);
    await clearAvatars(req.user.id, null).catch(e => console.error('avatar cleanup:', e.message));
    res.json({ success: true, avatarUrl: avatarFromUser(fresh) });
  } catch (error) { sendError(res, error, 'Could not reset the profile picture.'); }
});

// ==========================================
// STAFF: departments, positions, chat, attendance, work submissions, voice
// ==========================================
// Positions from the top. rank: smaller = higher. One person per executive seat (DB unique index).
// duty: one line under the seat on the org chart and the application form.
const POSITIONS = {
  president:         { rank: 1, th: 'ประธานกรรมการบริหาร', en: 'Chairman & CEO', duty: 'ผู้บริหารสูงสุดของ Worlex Group' },
  // Two vice presidents: one for each wing. ("vice_president" is the left one, the seat kept from before the split.)
  vice_president:    { rank: 2, th: 'รองประธานฝ่ายซ้าย', en: 'Vice President, Left Wing', duty: 'ดูแลแผนกฝ่ายซ้าย' },
  vice_president_right: { rank: 2, th: 'รองประธานฝ่ายขวา', en: 'Vice President, Right Wing', duty: 'ดูแลแผนกฝ่ายขวา' },
  head_secretary:    { rank: 3, th: 'หัวหน้าแผนกเลขานุการ', en: 'Head of Secretariat', duty: 'ผู้ดูแลงานเลขานุการและประสานงานพาร์ทเนอร์' },
  private_secretary: { rank: 3, th: 'เลขานุการส่วนตัวประธาน', en: 'Private Secretary to the Chairman', duty: 'ดูแลตารางงานและงานส่วนตัวของประธาน' },
  head_stp:          { rank: 3, th: 'หัวหน้าหน่วย STP', en: 'Head of STP Unit', duty: 'ผู้ตรวจสอบและอนุมัติการฝึกงานทั้งฝ่ายซ้ายและขวา' },
  head_hr:           { rank: 4, th: 'หัวหน้าแผนก HR', en: 'Head of HR' },
  head_story:        { rank: 4, th: 'หัวหน้าแผนกสตอรี่', en: 'Head of Story' },
  head_creative:     { rank: 4, th: 'หัวหน้าแผนก Creative Ideas', en: 'Head of Creative Ideas' },
  head_marketing:    { rank: 4, th: 'หัวหน้าแผนกการตลาดและการเงิน', en: 'Head of Marketing & Finance' },
  head_arts:         { rank: 4, th: 'หัวหน้าแผนกงานด้านศิลปะและดนตรี', en: 'Head of Art & Music' },
  head_build:        { rank: 4, th: 'หัวหน้าแผนกก่อสร้างและตกแต่ง', en: 'Head of Building & Decoration' },
  head_game_dev:     { rank: 4, th: 'หัวหน้าแผนก Dev', en: 'Head of Dev' },
  head_video:        { rank: 4, th: 'หัวหน้าแผนกตัดต่อและอัดคลิป', en: 'Head of Video Editing & Recording' },
  head_audit:        { rank: 4, th: 'หัวหน้าหน่วยตรวจสอบพนักงานและบุคลากร', en: 'Head of Staff Audit Unit' },
  staff:             { rank: 9, th: 'พนักงาน', en: 'Staff' },
  intern:            { rank: 10, th: 'เด็กฝึกงาน', en: 'Intern' }
};
// Positions many people hold at once (one per department row); every other position is a single seat.
const MULTI_POSITIONS = ['staff', 'intern'];
const isMulti = (pos) => MULTI_POSITIONS.includes(pos);
// Seats of the executive department (org chart order). Only the president or the site owner may appoint to
// any position of the executive department, and only they may accept an application for one.
const BOARD = ['vice_president', 'vice_president_right', 'head_secretary', 'private_secretary', 'head_stp'];
// Groups below the executive department, in display order.
const WINGS = { left: 'ฝ่ายซ้าย', right: 'ฝ่ายขวา', central: 'ส่วนกลาง' };
// Departments, in display order, with the positions that belong to each. The STP unit is led by the head of STP,
// who sits in the executive department; the secretariat likewise by the head secretary.
const DEPARTMENTS = {
  exec:      { th: 'แผนกบริหาร', en: 'Executive Office', wing: null, positions: ['president', ...BOARD, 'staff', 'intern'] },
  hr:        { th: 'แผนก HR', en: 'Human Resources', wing: 'left', head: 'head_hr' },
  story:     { th: 'แผนกสตอรี่', en: 'Story', wing: 'left', head: 'head_story' },
  creative:  { th: 'แผนก Creative Ideas', en: 'Creative Ideas', wing: 'left', head: 'head_creative' },
  marketing: { th: 'แผนกการตลาดและการเงิน', en: 'Marketing & Finance', wing: 'left', head: 'head_marketing' },
  arts:      { th: 'แผนกงานด้านศิลปะและดนตรี', en: 'Art & Music', wing: 'left', head: 'head_arts' },
  build:     { th: 'แผนกก่อสร้างและตกแต่ง', en: 'Building & Decoration', wing: 'right', head: 'head_build' },
  game_dev:  { th: 'แผนก Dev', en: 'Dev', wing: 'right', head: 'head_game_dev' },
  video:     { th: 'แผนกตัดต่อและอัดคลิป', en: 'Video Editing & Recording', wing: 'right', head: 'head_video' },
  secretary: { th: 'แผนกเลขานุการ', en: 'Secretariat', wing: 'central', head: 'head_secretary', headInExec: true },
  stp:       { th: 'หน่วย STP', en: 'STP Unit', wing: 'central', head: 'head_stp', headInExec: true },
  audit:     { th: 'หน่วยตรวจสอบพนักงานและบุคลากร', en: 'Staff Audit Unit', wing: 'central', head: 'head_audit' }
};
for (const d of Object.values(DEPARTMENTS)) d.positions ||= [...(d.headInExec ? [] : [d.head]), 'staff', 'intern'];
const DEPT_ORDER = Object.keys(DEPARTMENTS);
const EXEC_ORDER = ['president', ...BOARD, ...DEPT_ORDER.map(id => DEPARTMENTS[id].head).filter(h => h && !BOARD.includes(h))];
const POS_DEPT = {
  ...Object.fromEntries(['president', ...BOARD].map(p => [p, 'exec'])),
  ...Object.fromEntries(DEPT_ORDER.filter(id => DEPARTMENTS[id].head && !DEPARTMENTS[id].headInExec).map(id => [DEPARTMENTS[id].head, id]))
};
// The department a head runs (head_stp runs the STP unit while sitting in the executive department).
const HEAD_OF = Object.fromEntries(DEPT_ORDER.filter(id => DEPARTMENTS[id].head).map(id => [DEPARTMENTS[id].head, id]));
// A person's seats: their main one (staff_members) and any concurrent ones (ตำแหน่งควบ, staff_extra_positions,
// loaded into row.extras). Every seat gives its holder the rights of that position.
const seatsOf = (row) => [...(row?.position ? [{ position: row.position, department: row.department }] : []), ...(row?.extras || [])];
const bestRank = (row) => Math.min(99, ...seatsOf(row).map(s => rankOf(s.position)));
const deptsOf = (row) => [...new Set(seatsOf(row).map(deptOf).filter(Boolean))];
const holds = (row, ...positions) => seatsOf(row).some(s => positions.includes(s.position));
const isExecMember = (rank, row) => rank <= 1 || deptsOf(row).includes('exec');
// A seat of the executive department other than intern: sets timetables and writes meeting minutes.
const isExecOfficer = (rank, row) => rank <= 1 || seatsOf(row).some(s => deptOf(s) === 'exec' && s.position !== 'intern');
// The president manages everyone below them; each vice president manages the departments of their own wing plus the
// central units (secretariat, STP, audit), which both wings share; the HR head manages every department but the
// executive one; every other department head manages their own department.
const VP_WING = { vice_president: 'left', vice_president_right: 'right' };
const vpWing = (row) => seatsOf(row).map(s => VP_WING[s.position]).find(Boolean) || null;
const WING_DEPTS = Object.fromEntries(Object.values(VP_WING).map(w => [w, DEPT_ORDER.filter(id => [w, 'central'].includes(DEPARTMENTS[id].wing))]));
// What one seat lets its holder manage, at that seat's rank ('all' never includes the executive department for
// anyone below the president: assertMayAppoint keeps it for rank 1).
const seatGrant = (pos) => pos === 'president' || pos === 'head_hr' ? { rank: rankOf(pos), depts: 'all' }
  : VP_WING[pos] ? { rank: rankOf(pos), depts: WING_DEPTS[VP_WING[pos]] }
  : HEAD_OF[pos] ? { rank: rankOf(pos), depts: [HEAD_OF[pos]] } : null;
const grantsOf = (row, owner) => owner ? [{ rank: 0, depts: 'all' }] : seatsOf(row).map(s => seatGrant(s.position)).filter(Boolean);
// The departments someone manages: 'all', a list, or null (nobody).
const scopeOf = (grants) => !grants.length ? null : grants.some(g => g.depts === 'all') ? 'all' : [...new Set(grants.flatMap(g => g.depts))];
// The highest rank among the seats that reach a department (Infinity: none of them does).
const reachOf = (grants, dept) => Math.min(Infinity, ...grants.filter(g => g.depts === 'all' || g.depts.includes(dept)).map(g => g.rank));
function scopeError(grants, row) {
  const wing = vpWing(row), scope = scopeOf(grants);
  if (grants.length === 1 && wing) return new HttpError(403, `รองประธาน${WINGS[wing]}ดูแลได้เฉพาะแผนก${WINGS[wing]}และหน่วยส่วนกลาง`);
  if (grants.length === 1 || !Array.isArray(scope)) return new HttpError(403, 'จัดการได้เฉพาะพนักงานในแผนกของคุณ');
  return new HttpError(403, `จัดการได้เฉพาะ${scope.map(d => DEPARTMENTS[d].th).join(' · ')}`);
}
// Promoting interns and moving staff back to intern: seats of rank 3 and up; a vice president only in their wing.
const levelScopeOf = (row, owner) => owner ? 'all' : scopeOf(seatsOf(row).filter(s => rankOf(s.position) <= 3)
  .map(s => ({ rank: rankOf(s.position), depts: VP_WING[s.position] ? WING_DEPTS[VP_WING[s.position]] : 'all' })));
// Departments led through head seats, and the departments whose leave requests someone approves.
const headDeptsOf = (row) => [...new Set(seatsOf(row).map(s => HEAD_OF[s.position]).filter(Boolean))];
const MANAGER_POSITIONS = ['president', 'vice_president', 'vice_president_right', ...Object.keys(HEAD_OF)];
// Positions anyone may apply for: never the president or a board seat. The executive department takes no
// applications at all: its people are appointed through position management.
const APPLY_POSITIONS = Object.keys(POSITIONS).filter(p => p !== 'president' && !BOARD.includes(p));
const APPLY_DEPTS = DEPT_ORDER.filter(id => id !== 'exec');
const EXEC_CLOSED_MSG = 'ตำแหน่งผู้บริหารไม่เปิดรับสมัคร ต้องได้รับการแต่งตั้งผ่านการจัดการตำแหน่งเท่านั้น';
// Concurrent positions per person, at most.
const MAX_EXTRAS = 3;
const EXTRAS_OFF_MSG = 'ระบบตำแหน่งควบยังไม่พร้อมใช้งาน (รอเจ้าของเว็บอัปเดตฐานข้อมูล)';
const STAFF_COLS = 'user_id, position, department, display_name, avatar_url, title, created_at';
const STAFF_WEBHOOK_URL = String(process.env.STAFF_WEBHOOK_URL || '').trim();

const rankOf = (pos) => POSITIONS[pos]?.rank ?? 99;
const isOwnerId = (id) => !!OWNER_USER_ID && String(id) === OWNER_USER_ID;
const deptOf = (row) => POS_DEPT[row?.position] || (isMulti(row?.position) ? row.department || null : null);
const positionTh = (row) => isMulti(row.position) && DEPARTMENTS[deptOf(row)] ? POSITIONS[row.position].th + DEPARTMENTS[deptOf(row)].th : POSITIONS[row.position]?.th;
const nameFromUser = (u) => {
  const m = u?.user_metadata || {};
  return String(m.username || m.custom_claims?.global_name || m.full_name || m.name || (u?.email || '').split('@')[0] || 'ผู้ใช้').slice(0, 40);
};
const avatarFromUser = (u) => {
  const a = u?.user_metadata?.custom_avatar || u?.user_metadata?.avatar_url || u?.user_metadata?.picture || null;
  return a && /^https:\/\//.test(a) ? String(a).slice(0, 500) : null;
};
const extraOut = (x) => ({ id: x.id, position: x.position, positionTh: positionTh(x), department: deptOf(x), departmentTh: DEPARTMENTS[deptOf(x)]?.th || null, rank: rankOf(x.position) });
const publicMember = (m) => ({
  userId: m.user_id, position: m.position, positionTh: positionTh(m), positionEn: POSITIONS[m.position]?.en,
  positionDuty: POSITIONS[m.position]?.duty || null, department: deptOf(m), departmentTh: DEPARTMENTS[deptOf(m)]?.th || null,
  name: m.display_name, avatarUrl: m.avatar_url, title: m.title || null, since: m.created_at,
  extras: (m.extras || []).map(extraOut)
});
const sortMembers = (list) => list.sort((a, b) => rankOf(a.position) - rankOf(b.position)
  || EXEC_ORDER.indexOf(a.position) - EXEC_ORDER.indexOf(b.position)
  || DEPT_ORDER.indexOf(a.department) - DEPT_ORDER.indexOf(b.department) || a.name.localeCompare(b.name));

// Concurrent seats. Until the staff_extra_positions migration runs, the table is missing: everyone then has their
// main seat only (checked again a minute later).
const EXTRA_COLS = 'id, user_id, position, department, created_at';
let extrasMissingAt = 0;
const extrasReady = () => Date.now() - extrasMissingAt >= 60e3;
const isMissingTable = (e) => ['PGRST205', '42P01'].includes(e?.code) || /staff_extra_positions.*(schema cache|does not exist)|(schema cache|does not exist).*staff_extra_positions/i.test(String(e?.message || ''));
async function loadExtras(userId) {
  if (!extrasReady()) return [];
  let q = supabase.from('staff_extra_positions').select(EXTRA_COLS);
  if (userId) q = q.eq('user_id', userId);
  const { data, error } = await q.order('id', { ascending: true });
  if (error) {
    if (isMissingTable(error)) { extrasMissingAt = Date.now(); return []; }
    throw error;
  }
  return (data || []).filter(x => POSITIONS[x.position] && x.position !== 'president');
}
async function staffRowOf(userId) {
  const [{ data, error }, extras] = await Promise.all([
    supabase.from('staff_members').select(STAFF_COLS).eq('user_id', userId).maybeSingle(),
    loadExtras(userId)
  ]);
  if (error) throw error;
  return data && { ...data, extras };
}
async function allStaff() {
  const [{ data, error }, extras] = await Promise.all([supabase.from('staff_members').select(STAFF_COLS), loadExtras()]);
  if (error) throw error;
  const byUser = new Map();
  for (const x of extras) byUser.set(x.user_id, [...(byUser.get(x.user_id) || []), x]);
  return (data || []).map(m => ({ ...m, extras: byUser.get(m.user_id) || [] }));
}

// The caller as staff: their row (or a virtual top-rank row for the store owner, who runs the company account),
// their best rank over every seat they hold, and what those seats let them manage.
const staffCtx = (user, row) => {
  const owner = isOwnerId(user.id), staff = row || { user_id: user.id, position: null, display_name: nameFromUser(user), extras: [] };
  return { user, staff, staffRank: owner ? 0 : bestRank(staff), grants: grantsOf(staff, owner) };
};
async function requireStaff(req, res, next) {
  try {
    const row = await staffRowOf(req.user.id);
    if (!row && !isOwnerId(req.user.id)) return res.status(403).json({ success: false, message: 'เฉพาะพนักงานของบริษัทเท่านั้น' });
    const ctx = staffCtx(req.user, row);
    req.staff = ctx.staff; req.staffRank = ctx.staffRank; req.grants = ctx.grants;
    next();
  } catch (error) { sendError(res, error, 'Could not check staff access.'); }
}
const canManage = (req) => isOwnerId(req.user.id) || holds(req.staff, ...MANAGER_POSITIONS);
// The head of STP approves interns for both wings, so they review applications too (staff seats only).
const canReviewApps = (row, owner) => owner || holds(row, ...MANAGER_POSITIONS, 'head_stp');
const EXEC_ONLY_MSG = 'ตำแหน่งฝ่ายบริหารต้องได้รับการแต่งตั้งจากประธานหรือเจ้าของเว็บเท่านั้น';
// Rules for putting someone into (department, position); current = their staff row now (with concurrent seats), if
// any; moving = their main seat changes, so its department must be in reach too (false for a concurrent seat).
// President and owner: anything. Others: never the executive department or anyone holding a seat in it; only seats
// below the rank of a seat of theirs that reaches the department; never someone at or above that rank.
function appointError(req, { department, position, current, moving = true }) {
  if (req.staffRank <= 1) return null;
  if (department === 'exec' || (current && deptsOf(current).includes('exec'))) return new HttpError(403, EXEC_ONLY_MSG);
  const reach = [department, ...(current && moving ? [deptOf(current)] : [])].map(d => reachOf(req.grants, d));
  if (reach.some(r => r === Infinity)) return scopeError(req.grants, req.staff);
  if (rankOf(position) <= reach[0]) return new HttpError(403, 'แต่งตั้งได้เฉพาะตำแหน่งที่ต่ำกว่าตำแหน่งของคุณ');
  if (current && bestRank(current) <= Math.max(...reach)) return new HttpError(403, 'เปลี่ยนตำแหน่งของคนที่ตำแหน่งเท่ากันหรือสูงกว่าไม่ได้');
  return null;
}
function assertMayAppoint(req, opts) { const e = appointError(req, opts); if (e) throw e; }
// Removing someone ends every seat they hold, so every one of their departments must be in reach.
function removeError(req, current) {
  if (req.staffRank <= 1) return null;
  if (deptsOf(current).includes('exec')) return new HttpError(403, 'ปลดฝ่ายบริหารได้โดยประธานหรือเจ้าของเว็บเท่านั้น');
  const depts = deptsOf(current);
  const reach = (depts.length ? depts : [null]).map(d => reachOf(req.grants, d));
  if (reach.some(r => r === Infinity)) return scopeError(req.grants, req.staff);
  if (bestRank(current) <= Math.max(...reach)) return new HttpError(403, 'ปลดคนที่ตำแหน่งเท่ากันหรือสูงกว่าไม่ได้');
  return null;
}
function levelError(req, current, to) {
  const scope = levelScopeOf(req.staff, isOwnerId(req.user.id));
  if (!scope) return new HttpError(403, 'เลื่อนหรือลดขั้นได้เฉพาะผู้บริหารเท่านั้น');
  if (!isMulti(current.position)) return new HttpError(400, 'เลื่อน/ลดขั้นได้เฉพาะพนักงานและเด็กฝึกงาน (ตำแหน่งหัวหน้าให้ใช้การแต่งตั้ง)');
  if (current.position === to) return new HttpError(409, to === 'staff' ? 'เป็นพนักงานอยู่แล้ว' : 'เป็นเด็กฝึกงานอยู่แล้ว');
  if (req.staffRank > 1 && deptsOf(current).includes('exec')) return new HttpError(403, EXEC_ONLY_MSG);
  if (scope !== 'all' && !scope.includes(deptOf(current))) return scopeError(req.grants, req.staff);
  if (current.user_id === req.user.id) return new HttpError(403, 'เปลี่ยนขั้นของตัวเองไม่ได้');
  return null;
}
// Adding a concurrent seat: the person must not hold it (or another seat of the same department as staff or intern)
// already, and the caller must be allowed to put them into it.
function extraError(req, current, department, position) {
  if (position === 'president') return new HttpError(400, 'ตำแหน่งประธานเป็นตำแหน่งควบไม่ได้');
  const seats = seatsOf(current);
  if (seats.some(s => s.position === position && (!isMulti(position) || s.department === department))) return new HttpError(409, 'มีตำแหน่งนี้อยู่แล้ว');
  if (isMulti(position) && seats.some(s => isMulti(s.position) && s.department === department)) return new HttpError(409, `มีตำแหน่งใน${DEPARTMENTS[department]?.th || 'แผนกนี้'}อยู่แล้ว`);
  if ((current.extras || []).length >= MAX_EXTRAS) return new HttpError(400, `ควบได้สูงสุด ${MAX_EXTRAS} ตำแหน่ง`);
  return appointError(req, { department, position, current, moving: false });
}
// Department → positions the caller may put someone into (main or concurrent seat).
function appointableOf(req) {
  const top = req.staffRank <= 1, out = {};
  if (!canManage(req)) return out;
  for (const id of DEPT_ORDER) {
    if (id === 'exec' && !top) continue;
    const reach = top ? 0 : reachOf(req.grants, id);
    const ps = DEPARTMENTS[id].positions.filter(p => rankOf(p) > reach);
    if (ps.length) out[id] = ps;
  }
  return out;
}
const takenSeats = (rows) => new Set(rows.flatMap(seatsOf).filter(s => !isMulti(s.position)).map(s => s.position));
// What the caller may do to one member, for the position-management screen (the API checks again on every action).
function memberCan(req, m, pairs, taken) {
  const self = m.user_id === req.user.id, manager = canManage(req);
  return {
    move: manager && !self && pairs.some(([department, position]) => !appointError(req, { department, position, current: m })),
    remove: manager && !self && !removeError(req, m),
    level: !self && isMulti(m.position) && !levelError(req, m, m.position === 'intern' ? 'staff' : 'intern'),
    extra: manager && extrasReady() && (m.extras || []).length < MAX_EXTRAS
      && pairs.some(([department, position]) => (isMulti(position) || !taken.has(position)) && !extraError(req, m, department, position)),
    extras: Object.fromEntries((m.extras || []).map(x => [x.id, manager && !appointError(req, { department: x.department, position: x.position, current: m, moving: false })]))
  };
}
async function assertSeatFree(position, userId) {
  if (isMulti(position)) return;
  const holder = (await allStaff()).find(m => m.user_id !== userId && holds(m, position));
  if (holder) throw new HttpError(409, `ตำแหน่งนี้มีคนดำรงอยู่แล้ว (${holder.display_name}) ปลดหรือย้ายคนเดิมก่อน`);
}
// The executive department reviews work and is notified of every submission.
const isReviewer = (rank, row) => rank <= 2 || deptsOf(row).includes('exec');
// Whose submissions a caller sees: 'all', the departments they head, or null (only their own).
const submissionScope = (rank, row) => isReviewer(rank, row) ? 'all' : (headDeptsOf(row).length ? headDeptsOf(row) : null);
// Whose attendance a caller sees: executives and HR see everyone; other heads see their departments.
const attendanceScope = (rank, row) => (isReviewer(rank, row) || holds(row, 'head_hr')) ? 'all' : (headDeptsOf(row).length ? headDeptsOf(row) : null);
// How the application list is described: every department, a vice president's wing, or the departments led.
function scopeTh(scope, row) {
  if (!scope) return null;
  if (scope === 'all') return 'ทุกแผนก';
  const wing = vpWing(row);
  if (wing && scope.length === WING_DEPTS[wing].length && scope.every(d => WING_DEPTS[wing].includes(d))) return `แผนก${WINGS[wing]}และหน่วยส่วนกลาง`;
  return scope.map(d => DEPARTMENTS[d]?.th || d).join(' · ');
}

// Public: org tree. Executive seats (empty included), then each department with its head and staff.
app.get('/api/team', async (req, res) => {
  try {
    const rows = await allStaff();
    // Every seat with its holder; a concurrent seat (ตำแหน่งควบ) is marked and names the holder's main position.
    const holders = rows.flatMap(m => seatsOf(m).map((s, i) => ({ ...s, m, concurrent: i > 0 })));
    const bySeat = new Map(holders.filter(h => !isMulti(h.position)).map(h => [h.position, h]));
    const card = (h) => h && { name: h.m.display_name, avatarUrl: h.m.avatar_url, title: h.concurrent ? null : h.m.title || null,
      ...(h.concurrent ? { concurrent: true, mainTh: positionTh(h.m) } : {}) };
    const seat = (pos) => ({ position: pos, positionTh: POSITIONS[pos].th, positionEn: POSITIONS[pos].en, duty: POSITIONS[pos].duty || null, rank: POSITIONS[pos].rank, member: card(bySeat.get(pos)) });
    const listOf = (pos, id) => holders.filter(h => h.position === pos && h.department === id).map(card).sort((a, b) => a.name.localeCompare(b.name));
    res.set('Cache-Control', 'public, max-age=30, s-maxage=30');
    res.json({
      executives: ['president', ...BOARD].map(seat),
      departments: DEPT_ORDER.map(id => ({
        id, th: DEPARTMENTS[id].th, en: DEPARTMENTS[id].en,
        wing: DEPARTMENTS[id].wing, wingTh: WINGS[DEPARTMENTS[id].wing] || null,
        head: DEPARTMENTS[id].head && !DEPARTMENTS[id].headInExec ? seat(DEPARTMENTS[id].head) : null,
        ledBy: DEPARTMENTS[id].headInExec ? POSITIONS[DEPARTMENTS[id].head].th : null,
        staffTh: 'พนักงาน' + DEPARTMENTS[id].th, internTh: 'เด็กฝึกงาน' + DEPARTMENTS[id].th,
        staff: listOf('staff', id),
        interns: listOf('intern', id)
      })),
      wings: Object.entries(WINGS).map(([id, th]) => ({ id, th }))
    });
  } catch (error) { sendError(res, error, 'Could not load the team.'); }
});

// Caller's staff status (not staff → staff: null, never 403, so pages can decide what to show).
app.get('/api/staff/me', requireAuth, async (req, res) => {
  try {
    const row = await staffRowOf(req.user.id);
    const owner = isOwnerId(req.user.id);
    if (!row && !owner) return res.json({ staff: null });
    // Keep the staff card in step with the profile: a renamed account shows its new name everywhere in the portal.
    if (row) {
      const name = nameFromUser(req.user), avatar = avatarFromUser(req.user);
      if (row.display_name !== name || (avatar && row.avatar_url !== avatar)) {
        const patch = { display_name: name, ...(avatar ? { avatar_url: avatar } : {}) };
        const { error } = await supabase.from('staff_members').update(patch).eq('user_id', req.user.id);
        if (!error) Object.assign(row, patch);
      }
    }
    const ctx = staffCtx(req.user, row), rank = ctx.staffRank;
    const scope = scopeOf(ctx.grants), levelScope = levelScopeOf(row, owner), apps = canReviewApps(row, owner) ? appScopeOf(row, owner) : null;
    res.set('Cache-Control', 'no-store');
    res.json({
      staff: row ? publicMember(row) : { userId: req.user.id, position: null, positionTh: 'เจ้าของระบบ', positionEn: 'System owner', department: null, name: nameFromUser(req.user), extras: [] },
      owner, canManage: canManage(ctx),
      canReview: isReviewer(rank, row),
      canEditSite: owner || rank <= 2,
      canReviewApps: canReviewApps(row, owner),
      canAppointExec: owner || rank <= 1,
      submissionScope: submissionScope(rank, row),
      attendanceScope: attendanceScope(rank, row),
      canSchedule: owner || isExecOfficer(rank, row),
      canHostMeetings: isExecMember(rank, row),
      canManageRevenue: owner || row?.position === 'president',
      canPromote: !!levelScope,
      positions: Object.entries(POSITIONS).map(([id, p]) => ({ id, th: p.th, en: p.en, duty: p.duty || null, rank: p.rank })),
      departments: DEPT_ORDER.map(id => ({ id, th: DEPARTMENTS[id].th, en: DEPARTMENTS[id].en, wing: DEPARTMENTS[id].wing, wingTh: WINGS[DEPARTMENTS[id].wing] || null, positions: DEPARTMENTS[id].positions })),
      // What every seat held (main and concurrent) lets this person manage: a department head their department
      // (head of HR: every department); a vice president the departments of their wing and the central units.
      manageDepartment: Array.isArray(scope) && scope.length === 1 ? scope[0] : null,
      manageWing: vpWing(row), manageWingTh: WINGS[vpWing(row)] || null,
      wingDepartments: Array.isArray(levelScope) ? levelScope : null,
      manageDepartments: Array.isArray(scope) ? scope : null,
      appointable: appointableOf(ctx),
      appScopeTh: scopeTh(apps, row),
      maxExtras: MAX_EXTRAS, extrasReady: extrasReady()
    });
  } catch (error) { sendError(res, error, 'Could not load staff status.'); }
});

// Everyone on staff. For managers and executives each member also carries what the caller may do to them (can).
app.get('/api/staff/members', requireAuth, requireStaff, async (req, res) => {
  try {
    const rows = await allStaff();
    const manage = canManage(req) || !!levelScopeOf(req.staff, isOwnerId(req.user.id));
    const pairs = manage ? Object.entries(appointableOf(req)).flatMap(([d, ps]) => ps.map(p => [d, p])) : [];
    const taken = takenSeats(rows);
    res.set('Cache-Control', 'no-store');
    res.json({
      members: sortMembers(rows.map(m => ({ ...publicMember(m), ...(manage ? { can: memberCan(req, m, pairs, taken) } : {}) }))),
      extrasReady: extrasReady(), maxExtras: MAX_EXTRAS
    });
  } catch (error) { sendError(res, error, 'Could not load staff.'); }
});

async function resolveUserRef(ref) {
  const q = String(ref || '').trim();
  if (UUID_RE.test(q)) return q.toLowerCase();
  const discordId = q.match(/^<@!?(\d{15,21})>$/)?.[1] || (/^\d{15,21}$/.test(q) ? q : null);
  if (discordId) { const { data, error } = await supabase.rpc('find_user_by_discord', { p_id: discordId }); if (error) throw error; return data || null; }
  if (CUSTOMER_CODE_RE.test(q)) { const { data, error } = await supabase.rpc('find_user_by_code', { p_code: q }); if (error) throw error; return data || null; }
  if (/^\S+@\S+\.\S+$/.test(q)) { const { data, error } = await supabase.rpc('find_user_by_email', { p_email: q }); if (error) throw error; return data || null; }
  throw new HttpError(400, 'ใส่อีเมล รหัสลูกค้า (C-XXXXXXXX) Discord ID หรือ UUID ของผู้ใช้');
}

// Appoint or change a position: department first, then a position of that department.
// Managers may only touch people and seats below their own rank; the president (and the store owner) may assign any seat.
app.post('/api/staff/members', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canManage(req)) throw new HttpError(403, 'ไม่มีสิทธิ์จัดการตำแหน่ง');
    const department = String(req.body.department || '');
    if (!DEPARTMENTS[department]) throw new HttpError(400, 'เลือกแผนกก่อน');
    const position = String(req.body.position || '');
    if (!DEPARTMENTS[department].positions.includes(position)) throw new HttpError(400, 'ตำแหน่งนี้ไม่อยู่ในแผนกที่เลือก');
    const title = String(req.body.title || '').trim().slice(0, 60) || null;
    const userId = await resolveUserRef(req.body.user);
    if (!userId) throw new HttpError(404, 'ไม่พบผู้ใช้นี้ (ต้องสมัครสมาชิกก่อน ถ้าใช้ Discord ID ผู้ใช้ต้องเคยล็อกอินด้วย Discord)');
    const current = await staffRowOf(userId);
    assertMayAppoint(req, { department, position, current });
    await assertSeatFree(position, userId);
    const { data: auth, error: authErr } = await supabase.auth.admin.getUserById(userId);
    if (authErr || !auth?.user) throw new HttpError(404, 'ไม่พบผู้ใช้นี้');
    const row = {
      user_id: userId, position, department, title, display_name: nameFromUser(auth.user), avatar_url: avatarFromUser(auth.user),
      appointed_by: req.user.id, updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase.from('staff_members').upsert(row, { onConflict: 'user_id' }).select(STAFF_COLS).single();
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'ตำแหน่งนี้มีคนดำรงอยู่แล้ว');
      throw error;
    }
    // A concurrent seat that is now the main one (or another staff/intern seat of the same department) goes.
    const extras = current?.extras || [];
    const dup = extras.filter(x => x.position === position ? (!isMulti(position) || x.department === department) : isMulti(position) && isMulti(x.position) && x.department === department);
    if (dup.length) {
      const { error: e2 } = await supabase.from('staff_extra_positions').delete().in('id', dup.map(x => x.id));
      if (e2) throw e2;
    }
    res.json({ success: true, member: publicMember({ ...data, extras: extras.filter(x => !dup.includes(x)) }) });
  } catch (error) { sendError(res, error, 'Could not save the position.'); }
});

app.delete('/api/staff/members/:userId', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canManage(req)) throw new HttpError(403, 'ไม่มีสิทธิ์จัดการตำแหน่ง');
    const userId = String(req.params.userId || '');
    if (!UUID_RE.test(userId)) throw new HttpError(400, 'รหัสผู้ใช้ไม่ถูกต้อง');
    const current = await staffRowOf(userId);
    if (!current) throw new HttpError(404, 'ผู้ใช้นี้ไม่ได้เป็นพนักงาน');
    const denied = removeError(req, current);
    if (denied) throw denied;
    // Their concurrent seats go with them (foreign key, on delete cascade).
    const { error } = await supabase.from('staff_members').delete().eq('user_id', userId);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) { sendError(res, error, 'Could not remove the member.'); }
});

// Promote an intern to staff, or move staff back to intern, in the same department.
// Executives (rank 3 and up: president, VPs, the executive department's seats) and the owner; the executive
// department's own interns and staff only by the president or the owner; a vice president only inside their wing.
app.post('/api/staff/members/:userId/level', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!levelScopeOf(req.staff, isOwnerId(req.user.id))) throw new HttpError(403, 'เลื่อนหรือลดขั้นได้เฉพาะผู้บริหารเท่านั้น');
    const to = String(req.body?.to || '');
    if (!isMulti(to)) throw new HttpError(400, 'เลือกขั้น: พนักงาน หรือ เด็กฝึกงาน');
    const userId = String(req.params.userId || '');
    if (!UUID_RE.test(userId)) throw new HttpError(400, 'รหัสผู้ใช้ไม่ถูกต้อง');
    const current = await staffRowOf(userId);
    if (!current) throw new HttpError(404, 'ผู้ใช้นี้ไม่ได้เป็นพนักงาน');
    const denied = levelError(req, current, to);
    if (denied) throw denied;
    const { data, error } = await supabase.from('staff_members').update({ position: to, appointed_by: req.user.id, updated_at: new Date().toISOString() })
      .eq('user_id', userId).eq('position', current.position).select(STAFF_COLS).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(409, 'ข้อมูลเปลี่ยนไปแล้ว ลองใหม่อีกครั้ง');
    const up = to === 'staff', dept = DEPARTMENTS[current.department]?.th || '';
    const text = up ? `🎉 ${data.display_name} ได้เลื่อนขั้นจากเด็กฝึกงานเป็นพนักงาน${dept}แล้ว` : `${data.display_name} ถูกปรับเป็นเด็กฝึกงาน${dept}`;
    sendPush(userId, { title: up ? '🎉 คุณได้เลื่อนขั้นเป็นพนักงานแล้ว' : 'มีการปรับขั้นของคุณ', body: up ? `ตอนนี้คุณเป็นพนักงาน${dept} โดย ${nameFromUser(req.user)}` : `ตอนนี้คุณเป็นเด็กฝึกงาน${dept}`, url: '/staff', tag: 'staff-level' }).catch(() => {});
    res.json({ success: true, member: publicMember(data) });
  } catch (error) { sendError(res, error, 'Could not change the level.'); }
});

// Concurrent positions (ตำแหน่งควบ): extra seats besides the main one. The same rules as appointing someone into the
// seat apply; the person must already be on staff, and only people ranked below the caller (president, owner: anyone).
app.post('/api/staff/members/:userId/extras', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canManage(req)) throw new HttpError(403, 'ไม่มีสิทธิ์จัดการตำแหน่ง');
    const userId = String(req.params.userId || '');
    if (!UUID_RE.test(userId)) throw new HttpError(400, 'รหัสผู้ใช้ไม่ถูกต้อง');
    const department = String(req.body?.department || '');
    if (!DEPARTMENTS[department]) throw new HttpError(400, 'เลือกแผนกก่อน');
    const position = String(req.body?.position || '');
    if (!DEPARTMENTS[department].positions.includes(position)) throw new HttpError(400, 'ตำแหน่งนี้ไม่อยู่ในแผนกที่เลือก');
    const current = await staffRowOf(userId);
    if (!current) throw new HttpError(404, 'ผู้ใช้นี้ยังไม่เป็นพนักงาน ให้แต่งตั้งตำแหน่งหลักก่อน');
    if (!extrasReady()) throw new HttpError(503, EXTRAS_OFF_MSG);
    const denied = extraError(req, current, department, position);
    if (denied) throw denied;
    await assertSeatFree(position, userId);
    const { data, error } = await supabase.from('staff_extra_positions')
      .insert({ user_id: userId, position, department, appointed_by: req.user.id }).select(EXTRA_COLS).single();
    if (error) {
      if (isMissingTable(error)) { extrasMissingAt = Date.now(); throw new HttpError(503, EXTRAS_OFF_MSG); }
      if (error.code === '23505') throw new HttpError(409, 'ตำแหน่งนี้มีคนดำรงอยู่แล้ว');
      if (error.code === '23503') throw new HttpError(409, 'ผู้ใช้นี้ไม่ได้เป็นพนักงานแล้ว');
      throw error;
    }
    const seatTh = positionTh(data);
    sendPush(userId, { title: '📌 คุณได้รับตำแหน่งควบ', body: `${seatTh} (ควบกับ${positionTh(current)}) โดย ${nameFromUser(req.user)}`, url: '/staff', tag: 'staff-extra' }).catch(() => {});
    res.json({ success: true, member: publicMember({ ...current, extras: [...current.extras, data] }), extra: extraOut(data) });
  } catch (error) { sendError(res, error, 'Could not add the concurrent position.'); }
});

app.delete('/api/staff/members/:userId/extras/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canManage(req)) throw new HttpError(403, 'ไม่มีสิทธิ์จัดการตำแหน่ง');
    const userId = String(req.params.userId || '');
    if (!UUID_RE.test(userId)) throw new HttpError(400, 'รหัสผู้ใช้ไม่ถูกต้อง');
    const current = await staffRowOf(userId);
    const extra = current?.extras.find(x => String(x.id) === String(req.params.id));
    if (!extra) throw new HttpError(404, 'ไม่พบตำแหน่งควบนี้');
    assertMayAppoint(req, { department: extra.department, position: extra.position, current, moving: false });
    const { error } = await supabase.from('staff_extra_positions').delete().eq('id', extra.id).eq('user_id', userId);
    if (error) throw error;
    if (userId !== req.user.id) sendPush(userId, { title: 'มีการปรับตำแหน่งของคุณ', body: `ตำแหน่งควบ ${positionTh(extra)} ถูกยกเลิกแล้ว`, url: '/staff', tag: 'staff-extra' }).catch(() => {});
    res.json({ success: true, member: publicMember({ ...current, extras: current.extras.filter(x => x !== extra) }) });
  } catch (error) { sendError(res, error, 'Could not remove the concurrent position.'); }
});

// ---------- work schedules (set by the executive department) ----------
// One weekly timetable per target: the whole company ('all'), a department ('dept:<id>') or a person ('user:<uuid>').
// A person follows their own timetable, else their department's, else the company's. Times are Thailand time.
const BKK_OFFSET = 7 * 3600e3;
const DAY_TH = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
const DAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const bkkParts = (d) => { const t = new Date(new Date(d).getTime() + BKK_OFFSET); return { dow: t.getUTCDay(), min: t.getUTCHours() * 60 + t.getUTCMinutes(), date: t.toISOString().slice(0, 10) }; };
const hmMin = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : null);
const canSchedule = (req) => isOwnerId(req.user.id) || isExecOfficer(req.staffRank, req.staff);
const scheduleOut = (r) => r && ({ target: r.target, days: r.days || {}, graceMin: r.grace_min ?? 10, updatedBy: r.updated_by_name || null, updatedAt: r.updated_at || null });
function cleanDays(input) {
  if (!input || typeof input !== 'object') throw new HttpError(400, 'ตารางเวลาไม่ถูกต้อง');
  const out = {};
  for (let d = 0; d < 7; d++) {
    const v = input[d] ?? input[String(d)];
    if (!v) continue;
    const a = hmMin(v.start), b = hmMin(v.end);
    if (a == null || b == null) throw new HttpError(400, `วัน${DAY_TH[d]}: ใส่เวลาเข้าและออกงานให้ครบ (เช่น 09:00)`);
    if (b <= a) throw new HttpError(400, `วัน${DAY_TH[d]}: เวลาออกงานต้องหลังเวลาเข้างาน`);
    out[d] = { start: v.start, end: v.end };
  }
  return out;
}
async function loadSchedules() {
  const { data, error } = await supabase.from('staff_schedules').select('target, days, grace_min, updated_by_name, updated_at');
  if (error) throw error;
  return new Map((data || []).map(r => [r.target, r]));
}
// The timetable a staff row follows, and where it comes from.
function scheduleFor(map, row, userId) {
  const dept = deptOf(row);
  const hit = map.get('user:' + userId) || (dept && map.get('dept:' + dept)) || map.get('all');
  return hit ? { ...scheduleOut(hit), source: hit.target === 'all' ? 'all' : hit.target.startsWith('dept:') ? 'dept' : 'user' } : null;
}
const targetLabel = (t) => t === 'all' ? 'ทั้งบริษัท' : t.startsWith('dept:') ? (DEPARTMENTS[t.slice(5)]?.th || t) : null;

app.get('/api/staff/schedule', requireAuth, requireStaff, async (req, res) => {
  try {
    const map = await loadSchedules();
    const mine = scheduleFor(map, req.staff, req.user.id);
    const editor = canSchedule(req);
    const today = bkkParts(Date.now());
    res.set('Cache-Control', 'no-store');
    res.json({
      canEdit: editor, mine, today: { dow: today.dow, date: today.date, shift: mine?.days?.[today.dow] || null },
      days: DAY_TH, daysShort: DAY_SHORT,
      schedules: editor ? [...map.values()].map(r => ({ ...scheduleOut(r), label: targetLabel(r.target) })) : undefined
    });
  } catch (error) { sendError(res, error, 'Could not load schedules.'); }
});

app.put('/api/staff/schedule', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canSchedule(req)) throw new HttpError(403, 'ตั้งตารางเวลาได้เฉพาะแผนกบริหาร');
    const target = String(req.body.target || '');
    let who = null;
    if (target.startsWith('user:')) {
      who = await staffRowOf(target.slice(5)).catch(() => null);
      if (!who) throw new HttpError(404, 'ไม่พบพนักงานคนนี้');
    } else if (target !== 'all' && !(target.startsWith('dept:') && DEPARTMENTS[target.slice(5)])) throw new HttpError(400, 'เลือกว่าจะตั้งตารางให้ใคร');
    const days = cleanDays(req.body.days);
    if (!Object.keys(days).length) throw new HttpError(400, 'เลือกวันทำงานอย่างน้อย 1 วัน');
    const graceMin = Math.round(Number(req.body.graceMin ?? 10));
    if (!(graceMin >= 0 && graceMin <= 120)) throw new HttpError(400, 'เวลาผ่อนผันต้องอยู่ระหว่าง 0–120 นาที');
    const row = { target, days, grace_min: graceMin, updated_by: req.user.id, updated_by_name: req.staff.display_name || nameFromUser(req.user), updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from('staff_schedules').upsert(row, { onConflict: 'target' }).select('target, days, grace_min, updated_by_name, updated_at').single();
    if (error) throw error;
    const summary = Object.entries(days).map(([d, v]) => `${DAY_SHORT[d]} ${v.start}–${v.end}`).join(', ');
    if (who) {
      sendPush(who.user_id, { title: '🗓️ ตารางเข้างานของคุณถูกปรับ', body: summary, url: '/staff#attend', tag: 'staff-schedule' }).catch(() => {});
    } else {
      const dept = target === 'all' ? null : target.slice(5);
      allStaff().then(list => Promise.allSettled(list.filter(m => !dept || deptOf(m) === dept).map(m =>
        sendPush(m.user_id, { title: `🗓️ ตารางเข้างาน${targetLabel(target)}ใหม่`, body: `${summary} (ผ่อนผัน ${graceMin} นาที)`, url: '/staff#attend', tag: 'staff-schedule' })))).catch(() => {});
    }
    res.json({ success: true, schedule: { ...scheduleOut(data), label: targetLabel(data.target) } });
  } catch (error) { sendError(res, error, 'Could not save the schedule.'); }
});

app.delete('/api/staff/schedule', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canSchedule(req)) throw new HttpError(403, 'ตั้งตารางเวลาได้เฉพาะแผนกบริหาร');
    const target = String(req.query.target || '');
    if (!target) throw new HttpError(400, 'target required');
    const { error } = await supabase.from('staff_schedules').delete().eq('target', target);
    if (error) throw error;
    res.json({ success: true });
  } catch (error) { sendError(res, error, 'Could not remove the schedule.'); }
});

// ---------- attendance (one row per person per Thailand day; times are the server's) ----------
// segments: [['w'|'b', startISO, endISO|null], ...]. Clocking in again on the same day reopens the
// day's row; breaks are periods inside it. on_break and clock_out double as optimistic-lock guards.
const ATT_COLS = 'id, user_id, work_date, clock_in, clock_out, on_break, segments, note, sched_start, sched_end, late_minutes, early_minutes';
const ATT_MAX_SEGMENTS = 96;
const ATT_EDIT_MARK = 'แก้เวลาโดย', ATT_BACKFILL_MARK = 'ระบุเวลาออกงานย้อนหลัง';
const attDate = (r) => r.work_date || bkkParts(r.clock_in).date;
// HH:MM on a Thailand date as a Date.
const bkkAt = (date, hm) => new Date(Date.parse(`${date}T${hm}:00+07:00`));
const thDate = (date) => new Date(date + 'T12:00:00+07:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
// An open period runs to `now`; pass null to count open periods as nothing (a forgotten clock-out).
const segSeconds = (segs, kind, now) => (Array.isArray(segs) ? segs : []).reduce((t, [k, s, e]) =>
  k === kind ? t + Math.max(0, ((e ? new Date(e) : now || new Date(s)) - new Date(s)) / 1000) : t, 0);
const shiftOut = (r, names) => {
  const now = new Date();
  const segs = Array.isArray(r.segments) && r.segments.length ? r.segments : [['w', r.clock_in, r.clock_out]];
  const forgot = !r.clock_out && (r.work_date || bkkParts(r.clock_in).date) < bkkParts(now).date;
  const work = Math.round(segSeconds(segs, 'w', forgot ? null : now)), brk = Math.round(segSeconds(segs, 'b', forgot ? null : now));
  return {
    id: r.id, userId: r.user_id, name: names?.get(r.user_id)?.display_name, department: names ? deptOf(names.get(r.user_id)) : undefined,
    date: r.work_date || bkkParts(r.clock_in).date, clockIn: r.clock_in, clockOut: r.clock_out,
    status: r.clock_out ? 'off' : r.on_break ? 'break' : 'work',
    segments: segs.map(([k, s, e]) => ({ k: k === 'b' ? 'b' : 'w', s, e: e || null })),
    workSeconds: work, breakSeconds: brk, seconds: work, note: r.note || null,
    schedStart: r.sched_start || null, schedEnd: r.sched_end || null, lateMinutes: r.late_minutes ?? null, earlyMinutes: r.early_minutes ?? null,
    // Still open from an earlier Thailand day: the person forgot to clock out.
    stale: forgot,
    edited: String(r.note || '').includes(ATT_EDIT_MARK), backfilled: String(r.note || '').includes(ATT_BACKFILL_MARK)
  };
};
const closeLast = (segs, at) => segs.map((x, i) => (i === segs.length - 1 && !x[2] ? [x[0], x[1], at] : x));
const addNote = (old, note) => (note ? (old ? `${old} · ${note}` : note).slice(0, 200) : old || null);

app.get('/api/staff/attendance/me', requireAuth, requireStaff, async (req, res) => {
  try {
    const today = bkkParts(Date.now()).date, monthStart = today.slice(0, 8) + '01';
    const { data, error } = await supabase.from('staff_attendance').select(ATT_COLS)
      .eq('user_id', req.user.id).order('work_date', { ascending: false }).limit(45);
    if (error) throw error;
    const days = (data || []).map(r => shiftOut(r));
    const open = days.find(d => d.status !== 'off') || null;
    const sched = scheduleFor(await loadSchedules().catch(() => new Map()), req.staff, req.user.id);
    res.set('Cache-Control', 'no-store');
    res.json({
      open, today: open || days.find(d => d.date === today) || null,
      recent: days.slice(0, 20),
      monthSeconds: days.filter(d => d.date >= monthStart).reduce((t, d) => t + d.workSeconds, 0),
      month: (() => {
        const mine = days.filter(d => d.date >= monthStart), late = mine.filter(d => d.lateMinutes > 0);
        // Monday-first week in Thailand time.
        const dow = bkkParts(Date.now()).dow, weekStart = bkkParts(Date.now() - ((dow + 6) % 7) * 864e5).date;
        return { days: mine.length, lateDays: late.length, lateMinutes: late.reduce((t, d) => t + d.lateMinutes, 0),
          weekSeconds: days.filter(d => d.date >= weekStart).reduce((t, d) => t + d.workSeconds, 0) };
      })(),
      todaySchedule: sched?.days?.[bkkParts(Date.now()).dow] || null,
      now: new Date().toISOString()
    });
  } catch (error) { sendError(res, error, 'Could not load attendance.'); }
});

app.post('/api/staff/attendance/clock', requireAuth, requireStaff, async (req, res) => {
  try {
    const action = String(req.body.action || '');
    if (!['in', 'break', 'resume', 'out'].includes(action)) throw new HttpError(400, 'action ต้องเป็น in, break, resume หรือ out');
    const note = String(req.body.note || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200) || null;
    const now = new Date(), nowIso = now.toISOString(), at = bkkParts(now);
    const busy = () => new HttpError(409, 'สถานะเปลี่ยนไปแล้ว รีเฟรชแล้วลองใหม่');
    const save = async (row, patch, guard) => {
      let q = supabase.from('staff_attendance').update(patch).eq('id', row.id).eq('user_id', req.user.id);
      q = guard(q);
      const { data, error } = await q.select(ATT_COLS).maybeSingle();
      if (error) { if (error.code === '23505') throw new HttpError(409, 'คุณเข้างานอยู่แล้ว'); throw error; }
      if (!data) throw busy();
      return res.json({ success: true, shift: shiftOut(data) });
    };
    const { data: open, error: e1 } = await supabase.from('staff_attendance').select(ATT_COLS)
      .eq('user_id', req.user.id).is('clock_out', null).maybeSingle();
    if (e1) throw e1;
    const segsOf = (r) => (Array.isArray(r.segments) && r.segments.length ? r.segments : [['w', r.clock_in, r.clock_out]]);
    const stale = open && attDate(open) < at.date;
    if (stale && action !== 'out') throw new HttpError(409, `ยังไม่ได้ออกงานของวันที่ ${thDate(attDate(open))} ระบุเวลาที่ออกงานจริงก่อน`);

    if (action === 'in') {
      if (open) throw new HttpError(409, open.on_break ? 'คุณพักงานอยู่ กด "กลับมาทำงาน" แทน' : 'คุณเข้างานอยู่แล้ว');
      const { data: day, error: e2 } = await supabase.from('staff_attendance').select(ATT_COLS)
        .eq('user_id', req.user.id).eq('work_date', at.date).maybeSingle();
      if (e2) throw e2;
      if (day) {
        // Same day: reopen the day's row with a new working period instead of adding a row.
        const segs = segsOf(day);
        if (segs.length >= ATT_MAX_SEGMENTS) throw new HttpError(429, 'วันนี้เข้า-ออกงานหลายครั้งเกินไปแล้ว');
        return save(day, { segments: [...segs, ['w', nowIso, null]], clock_out: null, on_break: false, early_minutes: null, note: addNote(day.note, note) },
          q => q.eq('clock_out', day.clock_out));
      }
      const sched = scheduleFor(await loadSchedules().catch(() => new Map()), req.staff, req.user.id);
      const shift = sched?.days?.[at.dow];
      const row = { user_id: req.user.id, work_date: at.date, note, clock_in: nowIso, on_break: false, segments: [['w', nowIso, null]] };
      if (shift) {
        const late = at.min - hmMin(shift.start);
        Object.assign(row, { sched_start: shift.start, sched_end: shift.end, late_minutes: late > sched.graceMin ? late : 0 });
      }
      const { data, error } = await supabase.from('staff_attendance').insert([row]).select(ATT_COLS).single();
      if (error) { if (error.code === '23505') throw busy(); throw error; }
      return res.json({ success: true, shift: shiftOut(data) });
    }

    if (!open) throw new HttpError(409, 'คุณยังไม่ได้เข้างาน');
    const segs = segsOf(open);
    if (action === 'break' || action === 'resume') {
      const toBreak = action === 'break';
      if (open.on_break === toBreak) throw new HttpError(409, toBreak ? 'คุณพักงานอยู่แล้ว' : 'คุณกำลังทำงานอยู่แล้ว');
      if (segs.length >= ATT_MAX_SEGMENTS) throw new HttpError(429, 'วันนี้พักงานหลายครั้งเกินไปแล้ว');
      return save(open, { segments: [...closeLast(segs, nowIso), [toBreak ? 'b' : 'w', nowIso, null]], on_break: toBreak, note: addNote(open.note, note) },
        q => q.is('clock_out', null).eq('on_break', !toBreak));
    }
    // out
    if (stale) {
      // A shift left open on an earlier day: the person says when they really left.
      const hm = String(req.body.at || '');
      if (hmMin(hm) == null) throw new HttpError(409, `ยังไม่ได้ออกงานของวันที่ ${thDate(attDate(open))} ระบุเวลาที่ออกงานจริง`);
      const lastStart = new Date(segs[segs.length - 1][1]);
      let out = bkkAt(attDate(open), hm);
      if (out <= lastStart) out = new Date(out.getTime() + 864e5); // left after midnight
      if (out <= lastStart || out > now || out - lastStart > 864e5) throw new HttpError(400, 'เวลาออกงานต้องอยู่หลังเวลาเริ่มช่วงสุดท้าย และไม่เกินเวลาปัจจุบัน');
      const outIso = out.toISOString(), o = bkkParts(out);
      const patch = { segments: closeLast(segs, outIso), clock_out: outIso, on_break: false, note: addNote(open.note, `${ATT_BACKFILL_MARK} ${hm}${note ? ` · ${note}` : ''}`) };
      if (open.sched_end) patch.early_minutes = o.date === attDate(open) ? Math.max(0, hmMin(open.sched_end) - o.min) : 0;
      return save(open, patch, q => q.is('clock_out', null).eq('on_break', !!open.on_break));
    }
    const patch = { segments: closeLast(segs, nowIso), clock_out: nowIso, on_break: false, note: addNote(open.note, note) };
    if (open.sched_end) patch.early_minutes = attDate(open) === at.date ? Math.max(0, hmMin(open.sched_end) - at.min) : 0;
    return save(open, patch, q => q.is('clock_out', null).eq('on_break', !!open.on_break));
  } catch (error) { sendError(res, error, 'Could not record attendance.'); }
});

// Who may see (and correct) a staff row's attendance: scope 'all', or a head of one of its departments.
const attVisible = (scope, member) => !!member && (scope === 'all' || (Array.isArray(scope) && deptsOf(member).some(d => scope.includes(d))));

// Correct a day's clock-in / clock-out. Managers only, never their own day; the reason is kept on the row.
app.patch('/api/staff/attendance/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = attendanceScope(req.staffRank, req.staff);
    if (!scope) throw new HttpError(403, 'แก้เวลาเข้างานได้เฉพาะผู้บริหาร ฝ่ายบุคคล และหัวหน้าแผนก');
    if (!/^\d{1,18}$/.test(String(req.params.id || ''))) throw new HttpError(404, 'ไม่พบบันทึกนี้');
    const id = Number(req.params.id);
    const { data: row, error } = await supabase.from('staff_attendance').select(ATT_COLS).eq('id', id).maybeSingle();
    if (error) throw error;
    if (!row) throw new HttpError(404, 'ไม่พบบันทึกนี้');
    if (row.user_id === req.user.id && !isOwnerId(req.user.id)) throw new HttpError(403, 'แก้เวลาของตัวเองไม่ได้ ให้หัวหน้าหรือฝ่ายบุคคลแก้ให้');
    const members = await allStaff();
    const member = members.find(m => m.user_id === row.user_id);
    if (!attVisible(scope, member) && !isOwnerId(req.user.id)) throw new HttpError(403, 'บันทึกนี้อยู่นอกแผนกที่คุณดูแล');
    const date = attDate(row), now = new Date();
    if (!row.clock_out && date >= bkkParts(now).date) throw new HttpError(409, 'คนนี้ยังทำงานอยู่ แก้เวลาได้หลังออกงานแล้ว');
    const inHm = String(req.body.clockIn || ''), outHm = String(req.body.clockOut || '');
    const reason = String(req.body.reason || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
    if (hmMin(inHm) == null || hmMin(outHm) == null) throw new HttpError(400, 'ใส่เวลาเข้าและออกงานให้ครบ (ชั่วโมง:นาที)');
    if (reason.length < 3) throw new HttpError(400, 'ใส่เหตุผลที่แก้เวลา');
    const I = bkkAt(date, inHm);
    let O = bkkAt(date, outHm);
    if (O <= I) O = new Date(O.getTime() + 864e5); // ended after midnight
    if (O > now) throw new HttpError(400, 'เวลาออกงานต้องไม่เกินเวลาปัจจุบัน');
    if (O - I > 864e5) throw new HttpError(400, 'หนึ่งวันทำงานยาวได้ไม่เกิน 24 ชั่วโมง');
    // Keep breaks and gaps that fall inside the new span; stretch the ends to meet it.
    const src = (Array.isArray(row.segments) && row.segments.length ? row.segments : [['w', row.clock_in, row.clock_out]])
      .map(([k, s, e]) => [k, new Date(s), e ? new Date(e) : O]);
    let segs = src.map(([k, s, e]) => [k, s < I ? I : s, e > O ? O : e]).filter(([, s, e]) => s < e);
    if (!segs.length) segs = [['w', I, O]];
    if (segs[0][1] > I) segs[0][0] === 'w' ? (segs[0][1] = I) : segs.unshift(['w', I, segs[0][1]]);
    const last = segs[segs.length - 1];
    if (last[2] < O) last[0] === 'w' ? (last[2] = O) : segs.push(['w', last[2], O]);
    const iso = segs.map(([k, s, e]) => [k, s.toISOString(), e.toISOString()]);
    const patch = { clock_in: I.toISOString(), clock_out: O.toISOString(), on_break: false, segments: iso,
      note: addNote(row.note, `${ATT_EDIT_MARK} ${req.staff?.display_name || 'ผู้ดูแล'}: ${reason}`) };
    if (row.sched_start) {
      const grace = scheduleFor(await loadSchedules().catch(() => new Map()), member || {}, row.user_id)?.graceMin ?? 10;
      const late = hmMin(inHm) - hmMin(row.sched_start);
      patch.late_minutes = late > grace ? late : 0;
    }
    if (row.sched_end) { const o = bkkParts(O); patch.early_minutes = o.date === date ? Math.max(0, hmMin(row.sched_end) - o.min) : 0; }
    let q = supabase.from('staff_attendance').update(patch).eq('id', row.id);
    q = row.clock_out ? q.eq('clock_out', row.clock_out) : q.is('clock_out', null);
    const { data, error: ue } = await q.select(ATT_COLS).maybeSingle();
    if (ue) throw ue;
    if (!data) throw new HttpError(409, 'บันทึกนี้เปลี่ยนไปแล้ว รีเฟรชแล้วลองใหม่');
    const names = new Map(members.map(m => [m.user_id, m]));
    res.json({ success: true, shift: shiftOut(data, names) });
  } catch (error) { sendError(res, error, 'Could not correct attendance.'); }
});

// One month per person: days worked, hours, lateness, missed scheduled days, leave.
app.get('/api/staff/attendance/summary', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = attendanceScope(req.staffRank, req.staff);
    if (!scope) throw new HttpError(403, 'ดูสรุปเวลาทำงานได้เฉพาะผู้บริหาร ฝ่ายบุคคล และหัวหน้าแผนก');
    const today = bkkParts(Date.now()).date;
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(String(req.query.month || '')) ? String(req.query.month) : today.slice(0, 7);
    const [y, m] = month.split('-').map(Number);
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const from = `${month}-01`, to = `${month}-${String(dim).padStart(2, '0')}`;
    const [members, rows, leaves, map] = await Promise.all([
      allStaff(),
      supabase.from('staff_attendance').select(ATT_COLS).gte('work_date', from).lte('work_date', to).limit(5000),
      supabase.from('staff_leaves').select('user_id, start_date, end_date, part, status').eq('status', 'approved').lte('start_date', to).gte('end_date', from).limit(2000),
      loadSchedules().catch(() => new Map())
    ]);
    if (rows.error) throw rows.error;
    if (leaves.error) throw leaves.error;
    const visible = members.filter(mm => attVisible(scope, mm));
    const byUser = new Map(visible.map(mm => [mm.user_id, []]));
    for (const r of rows.data || []) byUser.get(r.user_id)?.push(shiftOut(r));
    const leaveDays = new Map();
    for (const l of leaves.data || []) {
      if (!byUser.has(l.user_id)) continue;
      const set = leaveDays.get(l.user_id) || new Map();
      for (let t = Date.parse(l.start_date + 'T00:00:00Z'); t <= Date.parse(l.end_date + 'T00:00:00Z'); t += 864e5) {
        const d = new Date(t).toISOString().slice(0, 10);
        if (d >= from && d <= to) set.set(d, l.part && l.part !== 'full' ? 0.5 : 1);
      }
      leaveDays.set(l.user_id, set);
    }
    const lastDay = to < today ? to : bkkParts(Date.now() - 864e5).date; // today is not over yet
    const people = visible.map(mm => {
      const days = byUser.get(mm.user_id) || [], worked = new Set(days.map(d => d.date)), leave = leaveDays.get(mm.user_id) || new Map();
      const sched = scheduleFor(map, mm, mm.user_id);
      let missed = 0;
      if (sched) for (let t = Date.parse(from + 'T00:00:00Z'); new Date(t).toISOString().slice(0, 10) <= lastDay; t += 864e5) {
        const d = new Date(t).toISOString().slice(0, 10);
        if (sched.days?.[new Date(t).getUTCDay()] && !worked.has(d) && !leave.has(d)) missed++;
      }
      const late = days.filter(d => d.lateMinutes > 0), early = days.filter(d => d.earlyMinutes > 0);
      return {
        userId: mm.user_id, name: mm.display_name, department: deptOf(mm), hasSchedule: !!sched,
        days: worked.size, workSeconds: days.reduce((t, d) => t + d.workSeconds, 0), breakSeconds: days.reduce((t, d) => t + d.breakSeconds, 0),
        lateDays: late.length, lateMinutes: late.reduce((t, d) => t + d.lateMinutes, 0), earlyDays: early.length,
        missedDays: missed, leaveDays: [...leave.values()].reduce((t, v) => t + v, 0),
        forgot: days.filter(d => d.stale || d.backfilled).length, edited: days.filter(d => d.edited).length
      };
    }).sort((a, b) => b.workSeconds - a.workSeconds || String(a.name).localeCompare(String(b.name)));
    res.set('Cache-Control', 'no-store');
    res.json({ month, from, to, scope, people });
  } catch (error) { sendError(res, error, 'Could not load the attendance summary.'); }
});

// Overview for executives, HR and department heads: who is on duty now and recent shifts.
app.get('/api/staff/attendance', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = attendanceScope(req.staffRank, req.staff);
    if (!scope) throw new HttpError(403, 'ดูเวลาเข้างานของคนอื่นได้เฉพาะผู้บริหาร ฝ่ายบุคคล และหัวหน้าแผนก');
    const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 31);
    const since = bkkParts(Date.now() - (days - 1) * 86400e3).date;
    const [staffRows, recent, open] = await Promise.all([
      allStaff(),
      supabase.from('staff_attendance').select(ATT_COLS).gte('work_date', since).order('work_date', { ascending: false }).order('clock_in', { ascending: false }).limit(400),
      supabase.from('staff_attendance').select(ATT_COLS).is('clock_out', null)
    ]);
    if (recent.error) throw recent.error;
    if (open.error) throw open.error;
    const names = new Map(staffRows.map(m => [m.user_id, m]));
    // A head sees everyone holding a seat (main or concurrent) in a department they lead.
    const visible = (r) => names.has(r.user_id) && (scope === 'all' || deptsOf(names.get(r.user_id)).some(d => scope.includes(d)));
    // Scheduled today, start time passed, no shift started today (Thailand date).
    const map = await loadSchedules().catch(() => new Map());
    const now = bkkParts(Date.now());
    const inToday = new Set([...(recent.data || []).filter(r => (r.work_date || bkkParts(r.clock_in).date) === now.date), ...(open.data || [])].map(r => r.user_id));
    const absent = staffRows.filter(m => visible(m) && !inToday.has(m.user_id)).map(m => {
      const sh = scheduleFor(map, m, m.user_id)?.days?.[now.dow];
      return sh && now.min > hmMin(sh.start) ? { userId: m.user_id, name: m.display_name, department: deptOf(m), schedStart: sh.start, schedEnd: sh.end, lateBy: now.min - hmMin(sh.start) } : null;
    }).filter(Boolean).sort((a, b) => b.lateBy - a.lateBy);
    res.set('Cache-Control', 'no-store');
    const onDuty = (open.data || []).filter(visible).map(r => shiftOut(r, names)).sort((a, b) => a.clockIn.localeCompare(b.clockIn));
    res.json({
      scope, absent, today: now.date,
      onDuty: onDuty.filter(d => d.status === 'work' && !d.stale), onBreak: onDuty.filter(d => d.status === 'break' && !d.stale),
      forgot: onDuty.filter(d => d.stale),
      records: (recent.data || []).filter(visible).map(r => shiftOut(r, names))
    });
  } catch (error) { sendError(res, error, 'Could not load attendance.'); }
});

// ---------- work submissions (the executive department is notified at once) ----------
const SUB_STATUS = { submitted: 'ส่งแล้ว', reviewed: 'รับทราบแล้ว', approved: 'อนุมัติ', revise: 'ให้แก้ไข' };
// Files attached to submissions live in a private bucket; viewers get short-lived signed links.
const STAFF_BUCKET = 'staff-files';
const MAX_STAFF_FILE_BYTES = (Number(process.env.MAX_STAFF_FILE_MB) || 50) * 1024 * 1024;
const MAX_STAFF_FILES = 10;
const BLOCKED_EXTS = ['.exe', '.msi', '.bat', '.cmd', '.com', '.scr', '.ps1', '.vbs', '.lnk', '.reg', '.hta', '.cpl'];
const fileKind = (type) => /^image\//.test(type) ? 'image' : /^video\//.test(type) ? 'video' : /^audio\//.test(type) ? 'audio' : 'file';
let staffBucketReady = false;
async function ensureStaffBucket() {
  if (staffBucketReady) return;
  const { data } = await supabase.storage.getBucket(STAFF_BUCKET);
  if (!data) {
    const { error } = await supabase.storage.createBucket(STAFF_BUCKET, { public: false });
    if (error && !/exist/i.test(error.message || '')) throw error;
  }
  staffBucketReady = true;
}
// Adds a signed link to every attachment (inline for images/video/audio, download for other files).
async function signAttachments(list) {
  const all = list.flatMap(s => s.attachments || []);
  if (!all.length) return;
  await Promise.all(all.map(async a => {
    const opts = a.kind === 'file' ? { download: a.name } : undefined;
    const { data } = await supabase.storage.from(STAFF_BUCKET).createSignedUrl(a.path, 3600, opts);
    a.url = data?.signedUrl || null;
  }));
}
const subOut = (s, me) => ({ id: s.id, userId: s.user_id, name: s.sender_name, department: s.department, departmentTh: DEPARTMENTS[s.department]?.th || null,
  title: s.title, body: s.body, link: s.link, status: s.status, statusTh: SUB_STATUS[s.status], reviewNote: s.review_note,
  reviewedAt: s.reviewed_at, at: s.created_at, mine: s.user_id === me,
  attachments: (Array.isArray(s.attachments) ? s.attachments : []).map(a => ({ path: a.path, name: a.name, size: a.size, type: a.type, kind: fileKind(a.type) })) });
const SUB_COLS = 'id, user_id, sender_name, department, title, body, link, status, review_note, reviewed_at, created_at, attachments';
const SUB_COLS_OLD = SUB_COLS.replace(', attachments', '');
// Until the attachments column exists, keep submissions working without files.
async function selectSubs(build) {
  let r = await build(SUB_COLS);
  if (r.error?.code === '42703') r = await build(SUB_COLS_OLD);
  return r;
}

async function notifyExecutives(sub, edited = false) {
  // Push to the executive department (and the owner) on every device they turned notifications on.
  try {
    const ids = new Set((await allStaff()).filter(m => isExecMember(bestRank(m), m)).map(m => m.user_id));
    if (OWNER_USER_ID) ids.add(OWNER_USER_ID);
    await Promise.allSettled([...ids].map(id => sendPush(id, { title: `📥 ส่งงานใหม่ #${sub.id}`, body: `${sub.title}\nจาก ${sub.sender_name}`, url: '/staff#submit', tag: `sub-${sub.id}` })));
  } catch (e) { console.error('notify exec push:', e.message); }
  // And to the company's Discord channel for submissions.
  await discord.submission(sub, edited);
}

// Step 1 of attaching a file: a signed upload URL, so the browser sends the file straight to storage
// (any type except programs that run on Windows; up to MAX_STAFF_FILE_MB each).
app.post('/api/staff/uploads', requireAuth, requireStaff, async (req, res) => {
  try {
    const filename = String(req.body.filename || 'file');
    const size = Number(req.body.size || 0);
    const ext = path.extname(filename).toLowerCase();
    if (BLOCKED_EXTS.includes(ext)) throw new HttpError(400, `ไม่รับไฟล์ ${ext} (ไฟล์โปรแกรม) — บีบอัดเป็น .zip ก่อน`);
    if (!size) throw new HttpError(400, 'ไฟล์ว่างเปล่า');
    if (size > MAX_STAFF_FILE_BYTES) throw new HttpError(400, `ไฟล์ใหญ่เกิน ${MAX_STAFF_FILE_BYTES / 1048576} MB — อัปโหลดไว้ที่อื่นแล้วใส่เป็นลิงก์แทน`);
    await ensureStaffBucket();
    const objectPath = `staff/${req.user.id}/${Date.now()}-${randomId()}-${sanitizeFilename(filename)}`;
    const { data, error } = await supabase.storage.from(STAFF_BUCKET).createSignedUploadUrl(objectPath);
    if (error) throw error;
    res.json({ success: true, bucket: STAFF_BUCKET, path: data.path || objectPath, token: data.token });
  } catch (error) { sendError(res, error, 'Could not start the upload.'); }
});

// ?after=<id>: only newer ones (used by executives to get notified).
app.get('/api/staff/submissions', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = submissionScope(req.staffRank, req.staff);
    const after = Number(req.query.after || 0);
    const { data, error } = await selectSubs(cols => {
      let q = supabase.from('staff_submissions').select(cols);
      if (!scope) q = q.eq('user_id', req.user.id);
      else if (scope !== 'all') q = q.in('department', scope);
      return after > 0 ? q.gt('id', after).order('id', { ascending: true }).limit(50) : q.order('id', { ascending: false }).limit(100);
    });
    if (error) throw error;
    const list = (data || []).map(s => subOut(s, req.user.id));
    await signAttachments(list);
    res.set('Cache-Control', 'no-store');
    res.json({ scope: scope || 'mine', canReview: isReviewer(req.staffRank, req.staff), maxFileMb: MAX_STAFF_FILE_BYTES / 1048576, maxFiles: MAX_STAFF_FILES, submissions: list });
  } catch (error) { sendError(res, error, 'Could not load submissions.'); }
});

app.post('/api/staff/submissions', requireAuth, requireStaff, async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const body = String(req.body.body || '').replace(/\r\n/g, '\n').trim();
    const link = String(req.body.link || '').trim();
    if (!title) throw new HttpError(400, 'ใส่หัวข้องาน');
    if (title.length > 120) throw new HttpError(400, 'หัวข้อยาวเกิน 120 ตัวอักษร');
    if (body.length > 4000) throw new HttpError(400, 'รายละเอียดยาวเกิน 4000 ตัวอักษร');
    if (link && (!/^https?:\/\/\S+$/i.test(link) || link.length > 500)) throw new HttpError(400, 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    // Files were uploaded straight to storage (POST /api/staff/uploads); check each one is the caller's and really there.
    const attachments = await cleanSubFiles(Array.isArray(req.body.attachments) ? req.body.attachments : [], req);
    if (!body && !link && !attachments.length) throw new HttpError(400, 'ใส่รายละเอียด ลิงก์ หรือแนบไฟล์อย่างน้อยหนึ่งอย่าง');
    const row = { user_id: req.user.id, sender_name: req.staff.display_name || nameFromUser(req.user), department: deptOf(req.staff), title, body, link: link || null };
    if (attachments.length) row.attachments = attachments;
    const { data, error } = await supabase.from('staff_submissions').insert([row]).select(attachments.length ? SUB_COLS : SUB_COLS_OLD).single();
    if (error) {
      if (error.code === '42703' || error.code === 'PGRST204') throw new HttpError(503, 'ระบบแนบไฟล์ยังไม่พร้อม (ฐานข้อมูลยังไม่อัปเดต) ส่งเป็นลิงก์ไปก่อน');
      throw error;
    }
    await notifyExecutives(data);
    const out = subOut(data, req.user.id);
    await signAttachments([out]);
    res.json({ success: true, submission: out });
  } catch (error) { sendError(res, error, 'Could not submit the work.'); }
});

// Attachments sent with a new or edited submission: files already on it stay, new ones must be the
// caller's own uploads and really be in storage.
async function cleanSubFiles(files, req, had = []) {
  if (!Array.isArray(files)) return had;
  if (files.length > MAX_STAFF_FILES) throw new HttpError(400, `แนบได้ไม่เกิน ${MAX_STAFF_FILES} ไฟล์`);
  const old = new Map(had.map(a => [a.path, a]));
  const out = [];
  for (const f of files) {
    const p = String(f?.path || '');
    if (old.has(p)) { if (!out.some(a => a.path === p)) out.push(old.get(p)); continue; }
    if (!p.startsWith(`staff/${req.user.id}/`) || p.includes('..')) throw new HttpError(400, 'ไฟล์แนบไม่ถูกต้อง');
    const info = await objectInfo(STAFF_BUCKET, p);
    if (!info) throw new HttpError(400, 'ไม่พบไฟล์ที่อัปโหลด ลองอัปโหลดใหม่');
    if (info.size > MAX_STAFF_FILE_BYTES) { await removeObjects(STAFF_BUCKET, [p]); throw new HttpError(400, 'ไฟล์ใหญ่เกินกำหนด'); }
    out.push({ path: p, name: String(f.name || p.split('/').pop()).slice(0, 150), size: info.size, type: info.mimetype || 'application/octet-stream' });
  }
  return out;
}
// The sender's own submission, or a 403/404.
async function ownSubmission(req) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'รหัสงานไม่ถูกต้อง');
  const { data, error } = await selectSubs(cols => supabase.from('staff_submissions').select(cols).eq('id', id).maybeSingle());
  if (error) throw error;
  if (!data) throw new HttpError(404, 'ไม่พบงานนี้');
  if (data.user_id !== req.user.id) throw new HttpError(403, 'แก้ไขหรือลบได้เฉพาะงานที่คุณส่งเอง');
  return data;
}

// The sender edits their work. An edit goes back to "waiting for review" and the reviewers are told again.
app.patch('/api/staff/submissions/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    const cur = await ownSubmission(req);
    const title = String(req.body.title ?? cur.title).trim();
    const body = String(req.body.body ?? cur.body ?? '').replace(/\r\n/g, '\n').trim();
    const link = String(req.body.link ?? cur.link ?? '').trim();
    if (!title) throw new HttpError(400, 'ใส่หัวข้องาน');
    if (title.length > 120) throw new HttpError(400, 'หัวข้อยาวเกิน 120 ตัวอักษร');
    if (body.length > 4000) throw new HttpError(400, 'รายละเอียดยาวเกิน 4000 ตัวอักษร');
    if (link && (!/^https?:\/\/\S+$/i.test(link) || link.length > 500)) throw new HttpError(400, 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://');
    const hasCol = 'attachments' in cur;
    const had = Array.isArray(cur.attachments) ? cur.attachments : [];
    const attachments = hasCol ? await cleanSubFiles(req.body.attachments, req, had) : [];
    if (!hasCol && Array.isArray(req.body.attachments) && req.body.attachments.length) throw new HttpError(503, 'ระบบแนบไฟล์ยังไม่พร้อม (ฐานข้อมูลยังไม่อัปเดต) ส่งเป็นลิงก์ไปก่อน');
    if (!body && !link && !attachments.length) throw new HttpError(400, 'ใส่รายละเอียด ลิงก์ หรือแนบไฟล์อย่างน้อยหนึ่งอย่าง');
    const upd = { title, body, link: link || null, status: 'submitted', review_note: null, reviewed_by: null, reviewed_at: null };
    if (hasCol) upd.attachments = attachments;
    const { data, error } = await selectSubs(cols => supabase.from('staff_submissions').update(upd).eq('id', cur.id).eq('user_id', req.user.id).select(cols).maybeSingle());
    if (error) throw error;
    if (!data) throw new HttpError(404, 'ไม่พบงานนี้');
    const kept = new Set(attachments.map(a => a.path));
    removeObjects(STAFF_BUCKET, had.map(a => a.path).filter(p => !kept.has(p))).catch(() => {});
    await notifyExecutives({ ...data, title: `${data.title} (แก้ไข)` }, true).catch(() => {});
    const out = subOut(data, req.user.id);
    await signAttachments([out]);
    res.json({ success: true, submission: out });
  } catch (error) { sendError(res, error, 'Could not edit the work.'); }
});

// The sender removes their work, and its files go with it.
app.delete('/api/staff/submissions/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    const cur = await ownSubmission(req);
    const { error } = await supabase.from('staff_submissions').delete().eq('id', cur.id).eq('user_id', req.user.id);
    if (error) throw error;
    removeObjects(STAFF_BUCKET, (Array.isArray(cur.attachments) ? cur.attachments : []).map(a => a.path)).catch(() => {});
    res.json({ success: true, id: cur.id });
  } catch (error) { sendError(res, error, 'Could not delete the work.'); }
});

app.post('/api/staff/submissions/:id/review', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!isReviewer(req.staffRank, req.staff)) throw new HttpError(403, 'ตรวจงานได้เฉพาะแผนกบริหาร');
    const id = Number(req.params.id);
    const status = String(req.body.status || '');
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'รหัสงานไม่ถูกต้อง');
    if (!['reviewed', 'approved', 'revise'].includes(status)) throw new HttpError(400, 'สถานะไม่ถูกต้อง');
    const note = String(req.body.note || '').trim().slice(0, 1000) || null;
    const { data, error } = await selectSubs(cols => supabase.from('staff_submissions')
      .update({ status, review_note: note, reviewed_by: req.user.id, reviewed_at: new Date().toISOString() })
      .eq('id', id).select(cols).maybeSingle());
    if (error) throw error;
    if (!data) throw new HttpError(404, 'ไม่พบงานนี้');
    const out = subOut(data, req.user.id);
    await signAttachments([out]);
    res.json({ success: true, submission: out });
  } catch (error) { sendError(res, error, 'Could not review the work.'); }
});

// ---------- leave requests ----------
const LEAVE_KINDS = { sick: 'ลาป่วย', personal: 'ลากิจ', vacation: 'ลาพักร้อน', other: 'ลาอื่นๆ' };
const LEAVE_PART = { full: 'ทั้งวัน', am: 'ครึ่งวันเช้า', pm: 'ครึ่งวันบ่าย' };
const LEAVE_STATUS = { pending: 'รออนุมัติ', approved: 'อนุมัติแล้ว', rejected: 'ไม่อนุมัติ', cancelled: 'ยกเลิกแล้ว' };
const LEAVE_COLS = 'id, user_id, name, department, kind, start_date, end_date, part, days, reason, status, reviewer_id, reviewer_name, review_note, created_at, reviewed_at';
const bkkToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().slice(0, 10) === d;
// Who approves a request: owner, president and the head of HR (everyone); a vice president (their wing and the
// central units); the head of the requester's department. Nobody approves their own.
const leaveAllApprover = (req) => isOwnerId(req.user.id) || req.staffRank <= 1 || holds(req.staff, 'head_hr');
const leaveDeptsOf = (row) => [...new Set(seatsOf(row).flatMap(s => VP_WING[s.position] ? WING_DEPTS[VP_WING[s.position]] : HEAD_OF[s.position] ? [HEAD_OF[s.position]] : []))];
const mayApproveLeave = (req, l) => l.user_id !== req.user.id && (leaveAllApprover(req) || (!!l.department && leaveDeptsOf(req.staff).includes(l.department)));
const leaveOut = (l, req) => ({
  id: l.id, userId: l.user_id, name: l.name, department: l.department, departmentTh: DEPARTMENTS[l.department]?.th || null,
  kind: l.kind, kindTh: LEAVE_KINDS[l.kind] || l.kind, start: l.start_date, end: l.end_date, part: l.part, partTh: LEAVE_PART[l.part] || '',
  days: Number(l.days), reason: l.reason, status: l.status, statusTh: LEAVE_STATUS[l.status] || l.status,
  reviewer: l.reviewer_name || null, reviewNote: l.review_note || null, at: l.created_at, reviewedAt: l.reviewed_at || null,
  mine: l.user_id === req.user.id,
  canReview: l.status === 'pending' && mayApproveLeave(req, l),
  canCancel: l.user_id === req.user.id && (l.status === 'pending' || (l.status === 'approved' && l.start_date > bkkToday()))
});
async function leaveApprovers(l) {
  const ids = new Set((await allStaff()).filter(m => m.user_id !== l.user_id &&
    (bestRank(m) <= 1 || holds(m, 'head_hr') || (l.department && leaveDeptsOf(m).includes(l.department)))).map(m => m.user_id));
  if (OWNER_USER_ID && OWNER_USER_ID !== l.user_id) ids.add(OWNER_USER_ID);
  return [...ids];
}
const leaveRange = (l) => l.start_date === l.end_date ? fmtDay(l.start_date) + (l.part !== 'full' ? ` (${LEAVE_PART[l.part]})` : '') : `${fmtDay(l.start_date)} – ${fmtDay(l.end_date)}`;
const fmtDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: '2-digit' });

// My requests, plus the ones I may approve (all, my wing's or my department's), newest first.
app.get('/api/staff/leaves', requireAuth, requireStaff, async (req, res) => {
  try {
    const since = addDays(bkkToday(), -180);
    const all = leaveAllApprover(req), depts = leaveDeptsOf(req.staff);
    const [mine, others] = await Promise.all([
      supabase.from('staff_leaves').select(LEAVE_COLS).eq('user_id', req.user.id).gte('end_date', since).order('start_date', { ascending: false }).limit(100),
      all ? supabase.from('staff_leaves').select(LEAVE_COLS).gte('end_date', since).order('start_date', { ascending: false }).limit(300)
        : depts.length ? supabase.from('staff_leaves').select(LEAVE_COLS).in('department', depts).gte('end_date', since).order('start_date', { ascending: false }).limit(300)
        : { data: [], error: null }
    ]);
    if (mine.error) throw mine.error;
    if (others.error) throw others.error;
    const today = bkkToday();
    const team = (others.data || []).filter(l => l.user_id !== req.user.id);
    res.set('Cache-Control', 'no-store');
    res.json({
      today,
      kinds: Object.entries(LEAVE_KINDS).map(([id, th]) => ({ id, th })),
      canApprove: all || depts.length > 0,
      mine: (mine.data || []).map(l => leaveOut(l, req)),
      team: team.map(l => leaveOut(l, req)),
      onLeaveToday: team.filter(l => l.status === 'approved' && l.start_date <= today && l.end_date >= today).map(l => leaveOut(l, req))
    });
  } catch (error) { sendError(res, error, 'Could not load leave requests.'); }
});

app.post('/api/staff/leaves', requireAuth, requireStaff, async (req, res) => {
  try {
    const kind = String(req.body.kind || ''), start = String(req.body.start || ''), end = String(req.body.end || req.body.start || '');
    const part = String(req.body.part || 'full'), reason = String(req.body.reason || '').replace(/\r\n/g, '\n').trim();
    if (!LEAVE_KINDS[kind]) throw new HttpError(400, 'เลือกประเภทการลา');
    if (!isDate(start) || !isDate(end)) throw new HttpError(400, 'เลือกวันที่ลาให้ถูกต้อง');
    if (end < start) throw new HttpError(400, 'วันสิ้นสุดต้องไม่ก่อนวันเริ่ม');
    if (!LEAVE_PART[part]) throw new HttpError(400, 'ช่วงเวลาไม่ถูกต้อง');
    if (part !== 'full' && start !== end) throw new HttpError(400, 'ลาครึ่งวันได้เฉพาะวันเดียว');
    const today = bkkToday();
    if (start < addDays(today, -30)) throw new HttpError(400, 'ยื่นลาย้อนหลังได้ไม่เกิน 30 วัน');
    if (start > addDays(today, 365)) throw new HttpError(400, 'ยื่นลาล่วงหน้าได้ไม่เกิน 1 ปี');
    const span = Math.round((Date.parse(end) - Date.parse(start)) / 864e5) + 1;
    if (span > 60) throw new HttpError(400, 'ลาได้ครั้งละไม่เกิน 60 วัน');
    if (!reason) throw new HttpError(400, 'ใส่เหตุผลการลา');
    if (reason.length > 1000) throw new HttpError(400, 'เหตุผลยาวเกิน 1000 ตัวอักษร');
    const { data: clash, error: ce } = await supabase.from('staff_leaves').select('id, start_date, end_date, part')
      .eq('user_id', req.user.id).in('status', ['pending', 'approved']).lte('start_date', end).gte('end_date', start);
    if (ce) throw ce;
    // Two half days of the same date (morning + afternoon) don't clash.
    if ((clash || []).some(c => !(part !== 'full' && c.part !== 'full' && c.part !== part)))
      throw new HttpError(409, 'มีใบลาช่วงวันนี้อยู่แล้ว');
    const row = { user_id: req.user.id, name: req.staff.display_name || nameFromUser(req.user), department: deptOf(req.staff),
      kind, start_date: start, end_date: end, part, days: part === 'full' ? span : 0.5, reason, status: 'pending' };
    const { data, error } = await supabase.from('staff_leaves').insert([row]).select(LEAVE_COLS).single();
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') throw new HttpError(503, 'ระบบลางานยังไม่พร้อม (ฐานข้อมูลยังไม่อัปเดต)');
      throw error;
    }
    await Promise.allSettled([
      leaveApprovers(data).then(ids => Promise.allSettled(ids.map(id => sendPush(id, {
        title: `📝 ใบลาใหม่: ${data.name}`, body: `${LEAVE_KINDS[kind]} ${leaveRange(data)} · ${data.days} วัน`, url: '/staff#leave', tag: `leave-${data.id}` })))),
      discord.leave(data, 'new')
    ]);
    res.json({ success: true, leave: leaveOut(data, req) });
  } catch (error) { sendError(res, error, 'Could not send the leave request.'); }
});

app.post('/api/staff/leaves/:id/:action', requireAuth, requireStaff, async (req, res) => {
  try {
    const id = Number(req.params.id), action = String(req.params.action);
    if (!['approve', 'reject', 'cancel'].includes(action)) throw new HttpError(404, 'ไม่พบคำสั่งนี้');
    const { data: l, error } = await supabase.from('staff_leaves').select(LEAVE_COLS).eq('id', id).maybeSingle();
    if (error) throw error;
    if (!l) throw new HttpError(404, 'ไม่พบใบลานี้');
    const note = String(req.body.note || '').trim();
    if (note.length > 500) throw new HttpError(400, 'หมายเหตุยาวเกิน 500 ตัวอักษร');
    const now = new Date().toISOString();
    let patch, from;
    if (action === 'cancel') {
      const out = leaveOut(l, req);
      if (!out.mine) throw new HttpError(403, 'ยกเลิกได้เฉพาะใบลาของตัวเอง');
      if (!out.canCancel) throw new HttpError(409, 'ใบลานี้ยกเลิกไม่ได้แล้ว');
      patch = { status: 'cancelled' }; from = l.status;
    } else {
      if (!mayApproveLeave(req, l)) throw new HttpError(403, l.user_id === req.user.id ? 'อนุมัติใบลาของตัวเองไม่ได้' : 'คุณไม่มีสิทธิ์อนุมัติใบลานี้');
      if (l.status !== 'pending') throw new HttpError(409, 'ใบลานี้ได้รับการพิจารณาแล้ว');
      if (action === 'reject' && !note) throw new HttpError(400, 'ใส่เหตุผลที่ไม่อนุมัติ');
      patch = { status: action === 'approve' ? 'approved' : 'rejected', reviewer_id: req.user.id,
        reviewer_name: req.staff.display_name || nameFromUser(req.user), review_note: note || null, reviewed_at: now };
      from = 'pending';
    }
    const { data, error: ue } = await supabase.from('staff_leaves').update(patch).eq('id', id).eq('status', from).select(LEAVE_COLS).maybeSingle();
    if (ue) throw ue;
    if (!data) throw new HttpError(409, 'ข้อมูลเปลี่ยนไปแล้ว ลองใหม่อีกครั้ง');
    if (action !== 'cancel') {
      sendPush(l.user_id, { title: action === 'approve' ? '✅ อนุมัติใบลาแล้ว' : '❌ ใบลาไม่ได้รับอนุมัติ',
        body: `${LEAVE_KINDS[l.kind]} ${leaveRange(l)}${note ? `\n${note}` : ''}`, url: '/staff#leave', tag: `leave-${l.id}` }).catch(() => {});
    }
    // A request nobody has looked at yet that is withdrawn isn't news; one already approved is.
    if (action !== 'cancel' || from === 'approved') await discord.leave(data, action, data.reviewer_name, note);
    res.json({ success: true, leave: leaveOut(data, req) });
  } catch (error) { sendError(res, error, 'Could not update the leave request.'); }
});

// ---------- meetings (opened by the executive department; everyone is told in #general and by push) ----------
const MEETING_COLS = 'id, title, agenda, starts_at, status, created_by, creator_name, created_at, started_at, ended_at, remind_notified, start_notified, kind, join_url';
// Two kinds: a staff meeting (staff only) and a server meeting, open to staff and players, shown on the home page.
const MEETING_KIND = { staff: 'ประชุมพนักงาน', server: 'ประชุมเซิร์ฟ' };
const meetKind = (m) => m?.kind === 'server' ? 'server' : 'staff';
const JOIN_URL_RE = /^https:\/\/[^\s<>"']{4,490}$/;
const MEETING_MAX_HOURS = 6; // a live meeting nobody ended closes itself after this long
const MEETING_TH = { scheduled: 'นัดไว้', live: 'กำลังประชุม', ended: 'จบแล้ว', cancelled: 'ยกเลิก' };
const meetingOut = (m) => ({
  id: m.id, title: m.title, agenda: m.agenda, startsAt: m.starts_at, status: m.status, statusTh: MEETING_TH[m.status],
  host: m.creator_name, hostId: m.created_by, createdAt: m.created_at, startedAt: m.started_at, endedAt: m.ended_at,
  kind: meetKind(m), kindTh: MEETING_KIND[meetKind(m)], joinUrl: m.join_url || null
});
// What anyone may see of a server meeting (no ids of people).
const publicMeetingOut = (m) => ({ id: m.id, title: m.title, agenda: m.agenda, startsAt: m.starts_at, startedAt: m.started_at, status: m.status,
  statusTh: MEETING_TH[m.status], host: m.creator_name, joinUrl: m.join_url || null });
const fmtThai = (iso) => new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' });
// One live meeting of each kind at a time: a staff meeting and a server meeting may run together.
let liveCache = { at: 0, value: [] };
async function liveMeeting(fresh = false, kind = 'staff') {
  if (fresh || Date.now() - liveCache.at >= 5000) {
    const { data, error } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('status', 'live').order('started_at', { ascending: false }).limit(10);
    if (error) throw error;
    liveCache = { at: Date.now(), value: data || [] };
  }
  return liveCache.value.find(m => meetKind(m) === kind) || null;
}
// Everyone who should hear about a meeting: all staff and the owner.
async function meetingAudience() {
  const ids = new Set((await allStaff()).map(m => m.user_id));
  if (OWNER_USER_ID) ids.add(OWNER_USER_ID);
  return [...ids];
}
async function announceMeeting(m, kind) {
  const when = fmtThai(m.starts_at);
  if (kind === 'ended') return;
  const srv = meetKind(m) === 'server' ? 'ประชุมเซิร์ฟ' : 'ประชุม';
  const push = {
    scheduled: { title: `📅 นัด${srv}ใหม่`, body: `${m.title}\n${when}` },
    reminder: { title: `⏰ ใกล้ถึงเวลา${srv}`, body: `${m.title} เริ่ม ${when}` },
    live: { title: `🔴 เริ่ม${srv}แล้ว`, body: `${m.title}\nแตะเพื่อดูรายละเอียด` },
    cancelled: { title: `ยกเลิก${srv}`, body: m.title }
  }[kind];
  const ids = await meetingAudience();
  await Promise.allSettled([...ids.map(id => sendPush(id, { ...push, url: '/staff#meetings', tag: `meeting-${m.id}` })), discord.meeting(m, kind)]);
}
async function goLive(m, now = new Date().toISOString()) {
  const { data, error } = await supabase.from('staff_meetings').update({ status: 'live', started_at: now, start_notified: true, remind_notified: true })
    .eq('id', m.id).eq('status', 'scheduled').eq('start_notified', false).select(MEETING_COLS).maybeSingle();
  if (error) throw error;
  liveCache.at = 0;
  if (data) await announceMeeting(data, 'live');
  return data;
}
// Run every minute by the Worker's cron (and on reads, so nothing waits on the cron): reminders, starts, auto-end.
export async function meetingTick() {
  const now = Date.now();
  const { data, error } = await supabase.from('staff_meetings').select(MEETING_COLS).in('status', ['scheduled', 'live']).limit(50);
  if (error) throw error;
  for (const m of data || []) {
    const t = Date.parse(m.starts_at);
    if (m.status === 'scheduled' && t <= now) await goLive(m);
    else if (m.status === 'scheduled' && !m.remind_notified && t - now <= 10 * 60e3) {
      const { data: r } = await supabase.from('staff_meetings').update({ remind_notified: true }).eq('id', m.id).eq('remind_notified', false).select('id').maybeSingle();
      if (r) await announceMeeting(m, 'reminder');
    } else if (m.status === 'live' && now - Date.parse(m.started_at || m.starts_at) > MEETING_MAX_HOURS * 3600e3) {
      await supabase.from('staff_meetings').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', m.id).eq('status', 'live');
      liveCache.at = 0;
    }
  }
}
// The usual meeting rooms (for example two Discord voice channels), set once in the staff portal's settings.
// A new meeting without a link of its own uses the room of its kind.
const ROOMS_PATH = '_site/meeting-rooms.json';
let roomsCache = null;
async function meetingRooms(fresh = false) {
  if (!fresh && roomsCache && Date.now() - roomsCache.at < 30_000) return roomsCache.value;
  const saved = await readJson(ROOMS_PATH).catch(() => null) || {};
  const value = { staff: JOIN_URL_RE.test(saved.staff || '') ? saved.staff : '', server: JOIN_URL_RE.test(saved.server || '') ? saved.server : '' };
  roomsCache = { at: Date.now(), value };
  return value;
}
app.get('/api/staff/meeting-rooms', requireAuth, requireStaff, async (req, res) => {
  try {
    requireHost(req);
    res.set('Cache-Control', 'no-store');
    res.json(await meetingRooms(true));
  } catch (error) { sendError(res, error, 'Could not load the meeting rooms.'); }
});
app.put('/api/staff/meeting-rooms', requireAuth, requireStaff, async (req, res) => {
  try {
    requireHost(req);
    const value = { ...(await meetingRooms(true)) };
    for (const k of ['staff', 'server']) {
      if (typeof req.body?.[k] !== 'string') continue;
      const u = req.body[k].trim();
      if (u && !JOIN_URL_RE.test(u)) throw new HttpError(400, `ลิงก์ห้อง${MEETING_KIND[k]}ต้องขึ้นต้นด้วย https:// เช่น https://discord.com/channels/…`);
      value[k] = u;
    }
    await writeJson(ROOMS_PATH, { ...value, updatedBy: req.user.id, updatedAt: new Date().toISOString() });
    roomsCache = { at: Date.now(), value };
    res.json({ success: true, ...value });
  } catch (error) { sendError(res, error, 'Could not save the meeting rooms.'); }
});

function requireHost(req) {
  if (!isExecMember(req.staffRank, req.staff)) throw new HttpError(403, 'เปิดหรือจัดการประชุมได้เฉพาะแผนกบริหาร');
}
async function meetingById(id) {
  const { data, error } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('id', Number(id)).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'ไม่พบการประชุมนี้');
  return data;
}

// Server meetings anyone can see (the home page): live ones and the next ones in the coming 60 days.
app.get('/api/meetings/server', async (req, res) => {
  try {
    const until = new Date(Date.now() + 60 * 86400e3).toISOString();
    const { data, error } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('kind', 'server').in('status', ['scheduled', 'live'])
      .lte('starts_at', until).order('starts_at', { ascending: true }).limit(6);
    if (error) throw error;
    res.set('Cache-Control', 'public, max-age=20, stale-while-revalidate=40');
    res.json({ now: new Date().toISOString(), meetings: (data || []).map(publicMeetingOut) });
  } catch (error) { sendError(res, error, 'Could not load meetings.'); }
});

app.get('/api/staff/meetings', requireAuth, requireStaff, async (req, res) => {
  try {
    await meetingTick().catch(e => console.error('meeting tick:', e.message));
    const [open, past] = await Promise.all([
      supabase.from('staff_meetings').select(MEETING_COLS).in('status', ['scheduled', 'live']).order('starts_at', { ascending: true }).limit(50),
      supabase.from('staff_meetings').select(MEETING_COLS).in('status', ['ended', 'cancelled']).order('starts_at', { ascending: false }).limit(15)
    ]);
    if (open.error) throw open.error;
    if (past.error) throw past.error;
    res.set('Cache-Control', 'no-store');
    const canHost = isExecMember(req.staffRank, req.staff);
    res.json({ meetings: (open.data || []).map(meetingOut), past: (past.data || []).map(meetingOut), canHost, rooms: canHost ? await meetingRooms() : undefined, now: new Date().toISOString() });
  } catch (error) { sendError(res, error, 'Could not load meetings.'); }
});

app.post('/api/staff/meetings', requireAuth, requireStaff, async (req, res) => {
  try {
    requireHost(req);
    const title = cleanText(req.body.title, 120);
    const agenda = cleanText(req.body.agenda, 4000);
    if (title.length < 2) throw new HttpError(400, 'ใส่หัวข้อการประชุม');
    if (agenda.length < 5) throw new HttpError(400, 'ใส่เนื้อหาหรือวาระการประชุมอย่างน้อย 5 ตัวอักษร');
    const startNow = req.body.startNow === true;
    let startsAt = new Date();
    if (!startNow) {
      const t = Date.parse(req.body.startsAt);
      if (Number.isNaN(t)) throw new HttpError(400, 'เลือกวันและเวลาประชุม');
      if (t < Date.now() + 60e3) throw new HttpError(400, 'เวลานัดต้องอยู่ในอนาคต หรือเลือกเริ่มทันที');
      if (t > Date.now() + 90 * 86400e3) throw new HttpError(400, 'นัดล่วงหน้าได้ไม่เกิน 90 วัน');
      startsAt = new Date(t);
    }
    const kind = req.body.kind === 'server' ? 'server' : 'staff';
    const joinUrl = String(req.body.joinUrl || '').trim() || (await meetingRooms())[kind];
    if (joinUrl && !JOIN_URL_RE.test(joinUrl)) throw new HttpError(400, 'ลิงก์ห้องประชุมต้องขึ้นต้นด้วย https:// เช่น ลิงก์ห้องเสียงใน Discord');
    if (kind === 'server' && !joinUrl) throw new HttpError(400, 'ประชุมเซิร์ฟต้องมีลิงก์ห้องประชุม ให้ผู้เล่นกดเข้าร่วมได้ — ใส่ลิงก์ในช่องนี้ หรือตั้งห้องประชุมเซิร์ฟไว้ที่ ตั้งค่า › ห้องประชุม');
    if (startNow && await liveMeeting(true, kind)) throw new HttpError(409, `มี${MEETING_KIND[kind]}ที่กำลังดำเนินอยู่ จบการประชุมนั้นก่อน`);
    const row = { title, agenda, starts_at: startsAt.toISOString(), status: 'scheduled', created_by: req.user.id, creator_name: req.staff.display_name || nameFromUser(req.user),
      remind_notified: !startNow && startsAt.getTime() - Date.now() <= 10 * 60e3, kind, join_url: joinUrl || null };
    const { data, error } = await supabase.from('staff_meetings').insert([row]).select(MEETING_COLS).single();
    if (error) throw error;
    const out = startNow ? await goLive(data, startsAt.toISOString()) : (await announceMeeting(data, 'scheduled'), data);
    res.json({ success: true, meeting: meetingOut(out || data) });
  } catch (error) { sendError(res, error, 'Could not create the meeting.'); }
});

app.post('/api/staff/meetings/:id/:action', requireAuth, requireStaff, async (req, res) => {
  try {
    requireHost(req);
    const action = String(req.params.action);
    if (!['start', 'end', 'cancel'].includes(action)) throw new HttpError(404, 'ไม่พบคำสั่งนี้');
    const m = await meetingById(req.params.id);
    const now = new Date().toISOString();
    let out;
    if (action === 'start') {
      if (m.status !== 'scheduled') throw new HttpError(409, 'การประชุมนี้เริ่มหรือปิดไปแล้ว');
      if (await liveMeeting(true, meetKind(m))) throw new HttpError(409, `มี${MEETING_KIND[meetKind(m)]}ที่กำลังดำเนินอยู่ จบการประชุมนั้นก่อน`);
      out = await goLive(m, now);
      if (!out) throw new HttpError(409, 'การประชุมนี้เริ่มไปแล้ว');
    } else if (action === 'end') {
      if (m.status !== 'live') throw new HttpError(409, 'การประชุมนี้ไม่ได้กำลังดำเนินอยู่');
      const { data, error } = await supabase.from('staff_meetings').update({ status: 'ended', ended_at: now }).eq('id', m.id).eq('status', 'live').select(MEETING_COLS).single();
      if (error) throw error;
      out = data; liveCache.at = 0;
      await announceMeeting(out, 'ended');
    } else {
      if (m.status !== 'scheduled') throw new HttpError(409, 'ยกเลิกได้เฉพาะการประชุมที่ยังไม่เริ่ม');
      const { data, error } = await supabase.from('staff_meetings').update({ status: 'cancelled', ended_at: now }).eq('id', m.id).eq('status', 'scheduled').select(MEETING_COLS).single();
      if (error) throw error;
      out = data;
      await announceMeeting(out, 'cancelled');
    }
    res.json({ success: true, meeting: meetingOut(out) });
  } catch (error) { sendError(res, error, 'Could not update the meeting.'); }
});

// ---------- meeting minutes (one per meeting; executive department writes, all staff read) ----------
const MINUTES_COLS = 'id, meeting_id, summary, decisions, attendees, actions, author_id, author_name, updated_by_name, created_at, updated_at, attachments';
const MINUTES_COLS_OLD = MINUTES_COLS.replace(', attachments', '');
// Until the attachments column exists, minutes keep working without files. build(cols, legacy) runs the query.
async function minutesQ(build, files = 0) {
  let r = await build(MINUTES_COLS, false);
  if (r.error?.code === '42703') {
    if (files) throw new HttpError(503, 'ยังแนบไฟล์ในสรุปประชุมไม่ได้ (ฐานข้อมูลยังไม่อัปเดต) — ลบไฟล์แนบออกแล้วบันทึกก่อน');
    r = await build(MINUTES_COLS_OLD, true);
  }
  return r;
}
const noFiles = (row, legacy) => { if (!legacy) return row; const { attachments, ...rest } = row; return rest; };
// Files of a minutes record: ones already on it are kept as saved; new ones must be the caller's own uploads (POST /api/staff/uploads).
async function cleanMinuteFiles(body, req, existing = []) {
  const files = Array.isArray(body.attachments) ? body.attachments : [];
  if (files.length > MAX_STAFF_FILES) throw new HttpError(400, `แนบได้ไม่เกิน ${MAX_STAFF_FILES} ไฟล์`);
  const old = new Map(existing.map(a => [a.path, a]));
  const out = [], seen = new Set();
  for (const f of files) {
    const p = String(f?.path || '');
    if (seen.has(p)) continue;
    seen.add(p);
    if (old.has(p)) { out.push(old.get(p)); continue; }
    if (!p.startsWith(`staff/${req.user.id}/`) || p.includes('..')) throw new HttpError(400, 'ไฟล์แนบไม่ถูกต้อง');
    const info = await objectInfo(STAFF_BUCKET, p);
    if (!info) throw new HttpError(400, 'ไม่พบไฟล์ที่อัปโหลด ลองอัปโหลดใหม่');
    if (info.size > MAX_STAFF_FILE_BYTES) { await removeObjects(STAFF_BUCKET, [p]); throw new HttpError(400, 'ไฟล์ใหญ่เกินกำหนด'); }
    out.push({ path: p, name: String(f.name || p.split('/').pop()).slice(0, 150), size: info.size, type: info.mimetype || 'application/octet-stream' });
  }
  return out;
}
const canWriteMinutes = (req) => isExecOfficer(req.staffRank, req.staff);
const minutesOut = (r, m, req) => ({
  id: r.id, meetingId: r.meeting_id, meeting: m ? meetingOut(m) : null,
  summary: r.summary, decisions: r.decisions || '',
  attendees: Array.isArray(r.attendees) ? r.attendees : [], actions: (Array.isArray(r.actions) ? r.actions : []).map((a, i) => ({ ...a, index: i,
    canToggle: canWriteMinutes(req) || (!!a.ownerId && a.ownerId === req.user.id) })),
  attachments: (Array.isArray(r.attachments) ? r.attachments : []).map(a => ({ path: a.path, name: a.name, size: a.size, type: a.type, kind: fileKind(a.type) })),
  author: r.author_name, authorId: r.author_id, updatedBy: r.updated_by_name || null, createdAt: r.created_at, updatedAt: r.updated_at,
  canEdit: canWriteMinutes(req)
});
// Meetings that have happened (ended, live, or past their start time) can get minutes; cancelled ones can't.
async function minutesMeeting(id) {
  const { data, error } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, 'ไม่พบการประชุมนี้ในประวัติ');
  if (data.status === 'cancelled') throw new HttpError(400, 'การประชุมนี้ถูกยกเลิกไปแล้ว');
  if (data.status === 'scheduled' && new Date(data.starts_at) > new Date()) throw new HttpError(400, 'การประชุมนี้ยังไม่ถึงเวลา');
  return data;
}
// Validate the editable fields; attendees and action owners must be current staff (or the owner).
async function cleanMinutes(body) {
  const summary = String(body.summary || '').replace(/\r\n/g, '\n').trim();
  const decisions = String(body.decisions || '').replace(/\r\n/g, '\n').trim();
  if (!summary) throw new HttpError(400, 'ใส่สรุปการประชุม');
  if (summary.length > 8000) throw new HttpError(400, 'สรุปยาวเกิน 8000 ตัวอักษร');
  if (decisions.length > 4000) throw new HttpError(400, 'มติยาวเกิน 4000 ตัวอักษร');
  const staff = await allStaff();
  const people = new Map(staff.map(m => [m.user_id, m.display_name || 'พนักงาน']));
  if (OWNER_USER_ID && !people.has(OWNER_USER_ID)) people.set(OWNER_USER_ID, 'เจ้าของระบบ');
  const ids = [...new Set((Array.isArray(body.attendees) ? body.attendees : []).map(String))];
  if (ids.length > 200) throw new HttpError(400, 'รายชื่อผู้เข้าร่วมมากเกินไป');
  const attendees = ids.filter(id => people.has(id)).map(id => ({ id, name: people.get(id) }));
  const raw = Array.isArray(body.actions) ? body.actions : [];
  if (raw.length > 30) throw new HttpError(400, 'งานที่ต้องทำได้ไม่เกิน 30 รายการ');
  const actions = [];
  for (const a of raw) {
    const text = String(a?.text || '').trim();
    if (!text) continue;
    if (text.length > 200) throw new HttpError(400, 'งานแต่ละรายการยาวไม่เกิน 200 ตัวอักษร');
    const ownerId = a?.ownerId ? String(a.ownerId) : null;
    if (ownerId && !people.has(ownerId)) throw new HttpError(400, 'ผู้รับผิดชอบต้องเป็นพนักงานของบริษัท');
    const due = a?.due ? String(a.due) : null;
    if (due && !isDate(due)) throw new HttpError(400, 'กำหนดส่งไม่ถูกต้อง');
    actions.push({ text, ownerId, ownerName: ownerId ? people.get(ownerId) : null, due, done: !!a?.done });
  }
  return { summary, decisions, attendees, actions };
}
async function notifyMinutes(row, meeting, kind, prevOwners = new Set()) {
  try {
    const owners = new Set(row.actions.filter(a => a.ownerId && !a.done).map(a => a.ownerId));
    const fresh = [...owners].filter(id => !prevOwners.has(id));
    const jobs = fresh.map(id => sendPush(id, { title: '📌 คุณได้รับมอบหมายงานจากการประชุม', body: `${meeting.title}\n${row.actions.filter(a => a.ownerId === id).map(a => '• ' + a.text).join('\n')}`.slice(0, 300), url: '/staff#minutes/' + row.id, tag: `minutes-${row.id}-${id}` }));
    if (kind === 'new') {
      const all = (await meetingAudience()).filter(id => id !== row.author_id && !fresh.includes(id));
      jobs.push(...all.map(id => sendPush(id, { title: '📝 สรุปประชุมใหม่', body: `${meeting.title} · ${fmtThai(meeting.starts_at)}`, url: '/staff#minutes/' + row.id, tag: `minutes-${row.id}` })));
    }
    await Promise.allSettled(jobs);
  } catch (e) { console.error('minutes push:', e.message); }
}

app.get('/api/staff/minutes', requireAuth, requireStaff, async (req, res) => {
  try {
    const { data: rows, error } = await minutesQ(cols => supabase.from('staff_meeting_minutes').select(cols).order('created_at', { ascending: false }).limit(200));
    if (error) throw error;
    const ids = (rows || []).map(r => r.meeting_id);
    const since = new Date(Date.now() - 365 * 864e5).toISOString();
    const [linked, hist] = await Promise.all([
      ids.length ? supabase.from('staff_meetings').select(MEETING_COLS).in('id', ids) : { data: [], error: null },
      supabase.from('staff_meetings').select(MEETING_COLS).in('status', ['ended', 'live', 'scheduled']).lte('starts_at', new Date().toISOString())
        .gte('starts_at', since).order('starts_at', { ascending: false }).limit(150)
    ]);
    if (linked.error) throw linked.error;
    if (hist.error) throw hist.error;
    const byId = new Map((linked.data || []).map(m => [m.id, m]));
    const taken = new Set(ids);
    const minutes = (rows || []).map(r => minutesOut(r, byId.get(r.meeting_id), req)).sort((a, b) => (b.meeting?.startsAt || '').localeCompare(a.meeting?.startsAt || ''));
    await signAttachments(minutes);
    res.set('Cache-Control', 'no-store');
    res.json({
      canWrite: canWriteMinutes(req), maxFileMb: MAX_STAFF_FILE_BYTES / 1048576, maxFiles: MAX_STAFF_FILES,
      minutes,
      meetings: (hist.data || []).map(m => ({ ...meetingOut(m), hasMinutes: taken.has(m.id) }))
    });
  } catch (error) { sendError(res, error, 'Could not load meeting minutes.'); }
});

app.post('/api/staff/minutes', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canWriteMinutes(req)) throw new HttpError(403, 'เขียนสรุปประชุมได้เฉพาะแผนกบริหาร');
    const meeting = await minutesMeeting(Number(req.body.meetingId));
    const fields = await cleanMinutes(req.body);
    const attachments = await cleanMinuteFiles(req.body, req);
    const name = req.staff.display_name || nameFromUser(req.user);
    const row = { meeting_id: meeting.id, ...fields, attachments, author_id: req.user.id, author_name: name };
    const { data, error } = await minutesQ((cols, legacy) => supabase.from('staff_meeting_minutes').insert([noFiles(row, legacy)]).select(cols).single(), attachments.length);
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'การประชุมนี้มีสรุปแล้ว แก้ไขจากสรุปเดิมได้เลย');
      if (error.code === '42P01' || error.code === 'PGRST205') throw new HttpError(503, 'ระบบสรุปประชุมยังไม่พร้อม (ฐานข้อมูลยังไม่อัปเดต)');
      throw error;
    }
    await Promise.allSettled([notifyMinutes(data, meeting, 'new'), discord.minutes(data, meeting, false)]);
    const out = minutesOut(data, meeting, req);
    await signAttachments([out]);
    res.json({ success: true, minutes: out });
  } catch (error) { sendError(res, error, 'Could not save the minutes.'); }
});

async function minutesById(id) {
  const { data, error } = await minutesQ(cols => supabase.from('staff_meeting_minutes').select(cols).eq('id', id).maybeSingle());
  if (error) throw error;
  if (!data) throw new HttpError(404, 'ไม่พบสรุปประชุมนี้');
  return data;
}

app.put('/api/staff/minutes/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canWriteMinutes(req)) throw new HttpError(403, 'แก้ไขสรุปประชุมได้เฉพาะแผนกบริหาร');
    const cur = await minutesById(Number(req.params.id));
    const fields = await cleanMinutes(req.body);
    // "Done" ticks belong to the checkbox endpoint: keep the saved state of items that are still there.
    const before = Array.isArray(cur.actions) ? cur.actions : [];
    fields.actions = fields.actions.map(a => ({ ...a, done: !!before.find(p => p.text === a.text && (p.ownerId || null) === a.ownerId)?.done }));
    const had = Array.isArray(cur.attachments) ? cur.attachments : [];
    // Without "attachments" in the body (older pages), the saved files stay as they are.
    const attachments = Array.isArray(req.body.attachments) ? await cleanMinuteFiles(req.body, req, had) : had;
    const upd = { ...fields, attachments, updated_by_name: req.staff.display_name || nameFromUser(req.user), updated_at: new Date().toISOString() };
    const { data, error } = await minutesQ((cols, legacy) => supabase.from('staff_meeting_minutes')
      .update(noFiles(upd, legacy)).eq('id', cur.id).select(cols).maybeSingle(), attachments.length);
    if (error) throw error;
    const kept = new Set(attachments.map(a => a.path));
    removeObjects(STAFF_BUCKET, had.map(a => a.path).filter(p => !kept.has(p))).catch(() => {});
    const { data: meeting } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('id', cur.meeting_id).maybeSingle();
    const mt = meeting || { title: 'การประชุม', starts_at: cur.created_at };
    await Promise.allSettled([notifyMinutes(data, mt, 'edit', new Set((cur.actions || []).map(a => a.ownerId).filter(Boolean))), discord.minutes(data, mt, true)]);
    const out = minutesOut(data, meeting, req);
    await signAttachments([out]);
    res.json({ success: true, minutes: out });
  } catch (error) { sendError(res, error, 'Could not update the minutes.'); }
});

// Tick an action item done / not done: the person it's assigned to, or the executive department.
app.post('/api/staff/minutes/:id/actions/:index', requireAuth, requireStaff, async (req, res) => {
  try {
    const cur = await minutesById(Number(req.params.id));
    const i = Number(req.params.index), list = Array.isArray(cur.actions) ? [...cur.actions] : [];
    if (!Number.isInteger(i) || !list[i]) throw new HttpError(404, 'ไม่พบงานนี้');
    if (!canWriteMinutes(req) && list[i].ownerId !== req.user.id) throw new HttpError(403, 'ติ๊กได้เฉพาะงานของคุณ');
    list[i] = { ...list[i], done: !!req.body.done };
    const { data, error } = await minutesQ(cols => supabase.from('staff_meeting_minutes').update({ actions: list }).eq('id', cur.id).select(cols).maybeSingle());
    if (error) throw error;
    const { data: meeting } = await supabase.from('staff_meetings').select(MEETING_COLS).eq('id', cur.meeting_id).maybeSingle();
    const out = minutesOut(data, meeting, req);
    await signAttachments([out]);
    res.json({ success: true, minutes: out });
  } catch (error) { sendError(res, error, 'Could not update the action item.'); }
});

app.delete('/api/staff/minutes/:id', requireAuth, requireStaff, async (req, res) => {
  try {
    const cur = await minutesById(Number(req.params.id));
    if (!(req.staffRank <= 2 || cur.author_id === req.user.id)) throw new HttpError(403, 'ลบได้เฉพาะผู้เขียน ประธาน หรือรองประธาน');
    const { error } = await supabase.from('staff_meeting_minutes').delete().eq('id', cur.id);
    if (error) throw error;
    const files = (Array.isArray(cur.attachments) ? cur.attachments : []).map(a => a.path);
    if (files.length) removeObjects(STAFF_BUCKET, files).catch(() => {});
    res.json({ success: true });
  } catch (error) { sendError(res, error, 'Could not delete the minutes.'); }
});

// ---------- Revenue share ----------
// Every paid sale is split by a DB trigger: owner_share_pct (default 70%) to the add-on's owner (the website owner who
// listed it, products.creator_id), the rest to the company.
// Each share sits in its own wallet ("holder": a user id, or 'company') with its own payout bank account.
// The owner and the president run it (set shares, bank accounts, record payouts).
const ownerOfProduct = (p) => p.revenue_owner_id || p.creator_id || null;
const COMPANY_HOLDER = 'company';
const BANK_NO_RE = /^[0-9-]{6,20}$/;
const money = (n) => Math.round(Number(n || 0) * 100) / 100;
async function isRevenueAdmin(userId) {
  if (isOwnerId(userId)) return true;
  return (await staffRowOf(userId))?.position === 'president';
}
async function requireRevenueAdmin(req, res, next) {
  try {
    if (!(await isRevenueAdmin(req.user.id))) return res.status(403).json({ success: false, message: 'เฉพาะเจ้าของเว็บและประธานเท่านั้น' });
    next();
  } catch (error) { sendError(res, error, 'Could not check access.'); }
}
async function userNames(ids) {
  const out = new Map();
  await Promise.all([...new Set(ids)].filter(id => id && id !== COMPANY_HOLDER).map(async id => {
    try { const { data } = await supabase.auth.admin.getUserById(id); out.set(id, data?.user ? nameFromUser(data.user) : 'ผู้ใช้ที่ถูกลบ'); } catch (e) { out.set(id, 'ผู้ใช้'); }
  }));
  return out;
}
const holderName = (h, names) => h === COMPANY_HOLDER ? 'บริษัท Worlex Group' : (names.get(h) || 'ผู้ใช้');
const maskAcc = (no) => no ? no.replace(/\d(?=[\d-]{4})/g, '•') : '';
const accountOut = (a, full) => a ? { bank: a.bank, accountNo: full ? a.account_no : maskAcc(a.account_no), accountName: a.account_name, updatedAt: a.updated_at } : null;
const ledgerOut = (l) => ({ id: l.id, at: l.created_at, product: l.product_name, buyer: l.buyer_name, sale: money(l.sale_amount), pct: Number(l.pct), amount: money(l.amount), kind: l.kind, holder: l.holder });
const payoutOut = (p) => ({ id: p.id, at: p.created_at, holder: p.holder, kind: p.kind || 'manual', amount: money(p.amount), bank: p.bank, accountNo: p.account_no, accountName: p.account_name, reference: p.reference, note: p.note, by: p.paid_by_name });
async function balanceOf(holder) {
  const { data, error } = await supabase.rpc('revenue_balances');
  if (error) throw error;
  const b = (data || []).find(r => r.holder === holder);
  return { earned: money(b?.earned), paid: money(b?.paid), balance: money(b?.balance), sales: Number(b?.sales || 0) };
}

// The caller's own wallet (anyone signed in; empty until they own an add-on).
app.get('/api/revenue/me', requireAuth, async (req, res) => {
  try {
    const me = req.user.id;
    const [bal, acc, led, pay, prods, admin] = await Promise.all([
      balanceOf(me),
      supabase.from('payout_accounts').select('*').eq('holder', me).maybeSingle(),
      supabase.from('revenue_ledger').select('*').eq('holder', me).order('created_at', { ascending: false }).limit(50),
      supabase.from('revenue_payouts').select('*').eq('holder', me).order('created_at', { ascending: false }).limit(30),
      supabase.from('products').select('id, name, price, owner_share_pct, revenue_owner_id, creator_id'),
      isRevenueAdmin(me)
    ]);
    for (const r of [acc, led, pay, prods]) if (r.error) throw r.error;
    res.set('Cache-Control', 'no-store');
    res.json({
      ...bal, admin, account: accountOut(acc.data, true),
      products: (prods.data || []).filter(p => ownerOfProduct(p) === me).map(p => ({ id: p.id, name: p.name, price: money(p.price), pct: Number(p.owner_share_pct) })),
      ledger: (led.data || []).map(ledgerOut), payouts: (pay.data || []).map(payoutOut)
    });
  } catch (error) { sendError(res, error, 'Could not load your earnings.'); }
});

// Set the bank account a wallet is paid to. Your own any time; the company's or someone else's only as owner/president.
app.put('/api/revenue/account', requireAuth, async (req, res) => {
  try {
    const holder = String(req.body?.holder || req.user.id);
    if (holder !== req.user.id && !(await isRevenueAdmin(req.user.id))) throw new HttpError(403, 'เฉพาะเจ้าของเว็บและประธานเท่านั้น');
    if (holder !== COMPANY_HOLDER && !UUID_RE.test(holder)) throw new HttpError(400, 'กระเป๋าไม่ถูกต้อง');
    const bank = String(req.body?.bank || '').trim().slice(0, 60);
    const accountNo = String(req.body?.accountNo || '').replace(/\s/g, '');
    const accountName = String(req.body?.accountName || '').trim().slice(0, 100);
    if (!bank) throw new HttpError(400, 'เลือกธนาคาร');
    if (!BANK_NO_RE.test(accountNo)) throw new HttpError(400, 'เลขบัญชีต้องเป็นตัวเลข 6–20 หลัก');
    if (!accountName) throw new HttpError(400, 'ใส่ชื่อบัญชี');
    const { data, error } = await supabase.from('payout_accounts')
      .upsert({ holder, bank, account_no: accountNo, account_name: accountName, omise_recipient_id: null, updated_by: req.user.id, updated_at: new Date().toISOString() }, { onConflict: 'holder' })
      .select('*').single();
    if (error) throw error;
    res.json({ success: true, account: accountOut(data, true) });
  } catch (error) { sendError(res, error, 'Could not save the bank account.'); }
});

// Everything for the owner/president: wallets, products and their split, recent sales and payouts.
app.get('/api/revenue/admin', requireAuth, requireRevenueAdmin, async (req, res) => {
  try {
    const [bals, accs, prods, led, pay] = await Promise.all([
      supabase.rpc('revenue_balances'),
      supabase.from('payout_accounts').select('*'),
      supabase.from('products').select('id, name, price, revenue_owner_id, creator_id, owner_share_pct').order('name'),
      supabase.from('revenue_ledger').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('revenue_payouts').select('*').order('created_at', { ascending: false }).limit(50)
    ]);
    for (const r of [bals, accs, prods, led, pay]) if (r.error) throw r.error;
    const accMap = new Map((accs.data || []).map(a => [a.holder, a]));
    const holders = new Set([COMPANY_HOLDER, ...(bals.data || []).map(b => b.holder), ...(prods.data || []).map(ownerOfProduct).filter(Boolean)]);
    const names = await userNames([...holders]);
    const balMap = new Map((bals.data || []).map(b => [b.holder, b]));
    const wallets = [...holders].map(h => {
      const b = balMap.get(h);
      return { holder: h, name: holderName(h, names), company: h === COMPANY_HOLDER, earned: money(b?.earned), paid: money(b?.paid), balance: money(b?.balance), sales: Number(b?.sales || 0), account: accountOut(accMap.get(h), true) };
    }).sort((a, b) => (b.company - a.company) || (b.balance - a.balance));
    const totals = wallets.reduce((t, w) => ({ earned: money(t.earned + w.earned), paid: money(t.paid + w.paid), balance: money(t.balance + w.balance) }), { earned: 0, paid: 0, balance: 0 });
    res.set('Cache-Control', 'no-store');
    res.json({
      wallets, totals, omise: OMISE_ON ? { test: OMISE_TEST } : null,
      products: (prods.data || []).map(p => { const o = ownerOfProduct(p); return { id: p.id, name: p.name, price: money(p.price), ownerId: o, ownerName: o ? names.get(o) : null, pct: Number(p.owner_share_pct) }; }),
      ledger: (led.data || []).map(l => ({ ...ledgerOut(l), holderName: holderName(l.holder, names) })),
      payouts: (pay.data || []).map(p => ({ ...payoutOut(p), holderName: holderName(p.holder, names) }))
    });
  } catch (error) { sendError(res, error, 'Could not load revenue.'); }
});

// Set an add-on's share for its owner (the website owner); the company gets the rest. New sales only.
app.patch('/api/revenue/products/:id', requireAuth, requireRevenueAdmin, async (req, res) => {
  try {
    const pct = Number(req.body?.pct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) throw new HttpError(400, 'ส่วนแบ่งต้องอยู่ระหว่าง 0–100%');
    const { data, error } = await supabase.from('products').update({ owner_share_pct: Math.round(pct * 100) / 100 }).eq('id', req.params.id)
      .select('id, name, revenue_owner_id, creator_id, owner_share_pct').maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'ไม่พบสินค้านี้');
    const o = ownerOfProduct(data), names = await userNames([o]);
    res.json({ success: true, product: { id: data.id, name: data.name, ownerId: o, ownerName: o ? names.get(o) : null, pct: Number(data.owner_share_pct) } });
  } catch (error) { sendError(res, error, 'Could not update the product share.'); }
});

// Record a bank transfer out of a wallet (after the owner/president has actually transferred the money).
// Omise bank codes for the banks offered in the payout-account form.
const OMISE_BANKS = [['KBank', 'kbank'], ['SCB', 'scb'], ['BBL', 'bbl'], ['KTB', 'ktb'], ['BAY', 'bay'], ['ttb', 'ttb'], ['GSB', 'gsb'],
  ['BAAC', 'baac'], ['CIMB', 'cimb'], ['UOB', 'uob'], ['KKP', 'kk'], ['LH Bank', 'lhb']];
const omiseBank = (bank) => OMISE_BANKS.find(([k]) => String(bank).includes(`(${k})`))?.[1] || null;
// The Omise recipient for a wallet's payout account, created on first use. Omise must activate a new
// recipient before money can be sent to it (immediate in test mode).
async function omiseRecipientFor(holder) {
  if (!OMISE_ON) throw new HttpError(503, 'ยังไม่ได้เปิดใช้ Omise');
  const { data: acc, error } = await supabase.from('payout_accounts').select('*').eq('holder', holder).maybeSingle();
  if (error) throw error;
  if (!acc) throw new HttpError(409, 'กระเป๋านี้ยังไม่มีเลขบัญชีรับเงิน');
  let id = acc.omise_recipient_id;
  if (!id) {
    const brand = omiseBank(acc.bank);
    if (!brand) throw new HttpError(400, 'โอนผ่าน Omise ได้เฉพาะบัญชีธนาคาร (ไม่รองรับพร้อมเพย์) — แก้บัญชีรับเงินเป็นเลขบัญชีธนาคาร');
    const r = await omise('POST', '/recipients', {
      name: acc.account_name, type: 'individual', description: holder === COMPANY_HOLDER ? 'Worlex Group company wallet' : `Revenue share ${holder}`,
      bank_account: { brand, number: acc.account_no.replace(/\D/g, ''), name: acc.account_name }
    });
    id = r.id;
    await supabase.from('payout_accounts').update({ omise_recipient_id: id }).eq('holder', holder);
    if (r.active === false) throw new HttpError(409, 'ส่งบัญชีนี้ให้ Omise ตรวจสอบแล้ว รอ Omise อนุมัติบัญชีผู้รับก่อน แล้วค่อยโอนอีกครั้ง');
  } else {
    const r = await omise('GET', `/recipients/${id}`);
    if (r.active === false) throw new HttpError(409, 'Omise ยังไม่อนุมัติบัญชีผู้รับนี้ ลองใหม่ภายหลัง');
  }
  return id;
}

app.post('/api/revenue/payouts', requireAuth, requireRevenueAdmin, async (req, res) => {
  try {
    const holder = String(req.body?.holder || '');
    if (holder !== COMPANY_HOLDER && !UUID_RE.test(holder)) throw new HttpError(400, 'เลือกกระเป๋า');
    const amount = money(req.body?.amount);
    if (!(amount > 0)) throw new HttpError(400, 'ใส่จำนวนเงิน');
    let reference = String(req.body?.reference || '').trim().slice(0, 100);
    const note = String(req.body?.note || '').trim().slice(0, 300);
    const viaOmise = req.body?.via === 'omise';
    if (holder === COMPANY_HOLDER && !viaOmise) throw new HttpError(400, 'ส่วนแบ่งบริษัทต้องยืนยันด้วยสลิปการโอนเข้าบัญชีบริษัท');
    let recipient = null;
    if (viaOmise && toSatang(amount) < OMISE_MIN_SATANG) throw new HttpError(400, `โอนผ่าน Omise ได้ขั้นต่ำ ฿${OMISE_MIN_SATANG / 100}`);
    if (viaOmise) recipient = await omiseRecipientFor(holder);
    const data = await settleWallet(holder, amount, viaOmise ? 'omise' : 'manual', reference, note, req.user);
    if (viaOmise) {
      // The payout row reserves the money first; it is removed again if Omise refuses the transfer.
      try {
        const tr = await omise('POST', '/transfers', { amount: toSatang(amount), recipient, metadata: { holder, payout_id: data.id } });
        reference = tr.id;
        await supabase.from('revenue_payouts').update({ reference: tr.id, note: note || 'โอนผ่าน Omise' }).eq('id', data.id);
      } catch (e) {
        await supabase.from('revenue_payouts').delete().eq('id', data.id);
        throw e;
      }
    }
    if (holder !== COMPANY_HOLDER) {
      sendPush(holder, { title: 'โอนส่วนแบ่งรายได้แล้ว', body: `฿${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} เข้าบัญชีของคุณแล้ว`, url: '/account#earnings', tag: 'revenue-payout' }).catch(() => {});
    }
    res.json({ success: true, ...data, reference: reference || null, via: viaOmise ? 'omise' : 'manual' });
  } catch (error) { sendError(res, error, 'Could not record the payout.'); }
});

// Take money out of a wallet's balance (one row in revenue_payouts). kind: manual | omise | confirm | slip.
async function settleWallet(holder, amount, kind, reference, note, user) {
  const { data, error } = await supabase.rpc('revenue_settle', {
    p_holder: holder, p_amount: amount, p_kind: kind, p_reference: reference || '', p_note: note || '', p_paid_by: user.id, p_paid_by_name: nameFromUser(user)
  });
  if (error) {
    const m = String(error.message || '');
    if (m.includes('INSUFFICIENT')) throw new HttpError(409, 'ยอดในกระเป๋าไม่พอ');
    if (m.includes('NO_ACCOUNT')) throw new HttpError(409, 'กระเป๋านี้ยังไม่มีเลขบัญชีรับเงิน');
    if (m.includes('BAD_AMOUNT')) throw new HttpError(400, 'จำนวนเงินไม่ถูกต้อง');
    throw error;
  }
  return data;
}

// An add-on owner's share: sale money already lands in the shop owner's own account, so the owner of the wallet
// (or the owner/president for them) only confirms they have it. No transfer, no bank account needed.
app.post('/api/revenue/confirm', requireAuth, async (req, res) => {
  try {
    const holder = String(req.body?.holder || req.user.id);
    if (holder === COMPANY_HOLDER) throw new HttpError(400, 'ส่วนแบ่งบริษัทต้องยืนยันด้วยสลิปการโอนเข้าบัญชีบริษัท');
    if (!UUID_RE.test(holder)) throw new HttpError(400, 'กระเป๋าไม่ถูกต้อง');
    if (holder !== req.user.id && !(await isRevenueAdmin(req.user.id))) throw new HttpError(403, 'ยืนยันได้เฉพาะกระเป๋าของตัวเอง');
    const bal = await balanceOf(holder);
    const amount = req.body?.amount == null || req.body.amount === '' ? bal.balance : money(req.body.amount);
    if (!(amount > 0)) throw new HttpError(409, 'ไม่มียอดค้างให้ยืนยัน');
    const note = String(req.body?.note || '').trim().slice(0, 300) || 'ยืนยันว่าได้รับเงินแล้ว';
    const data = await settleWallet(holder, amount, 'confirm', '', note, req.user);
    res.json({ success: true, ...data, amount });
  } catch (error) { sendError(res, error, 'Could not confirm the payment.'); }
});

// The company's share: the add-on owner transfers it to the company account, then the company side uploads the
// slip. SlipOK reads it; the receiver must be the company's payout account (or COMPANY_SLIP_ACCOUNTS), and the
// amount comes off the company wallet. A slip can be used only once.
const COMPANY_SLIP_ACCOUNTS = String(process.env.COMPANY_SLIP_ACCOUNTS || '').split(',').map(x => x.replace(/\D/g, '')).filter(x => x.length >= 4);
async function companyReceiverAccounts() {
  const { data, error } = await supabase.from('payout_accounts').select('account_no, account_name').eq('holder', COMPANY_HOLDER).maybeSingle();
  if (error) throw error;
  const nums = [...COMPANY_SLIP_ACCOUNTS];
  const own = String(data?.account_no || '').replace(/\D/g, '');
  if (own.length >= 4) nums.push(own);
  return [...new Set(nums.flatMap(accountVariants))];
}
app.post('/api/revenue/company-slip', requireAuth, requireRevenueAdmin, upload.single('slip'), async (req, res) => {
  try {
    if (!req.file) throw new HttpError(400, 'แนบรูปสลิปการโอน');
    const accounts = await companyReceiverAccounts();
    if (!accounts.length) { slipRejected('company-slip', 'no-company-account'); throw new HttpError(409, 'ใส่เลขบัญชีรับเงินของบริษัทก่อน (กระเป๋าบริษัท → ใส่เลขบัญชี)'); }
    const slip = await readSlip(req.file, null, 'company-slip');
    if (!receiverMatches(slip.receiver, accounts, [])) {
      const seen = slipReceiverOf(slip.receiver), want = [...new Set(accounts.map(a => a.slice(-4)))];
      slipRejected('company-slip', 'receiver', { receiver: seen, configured: want.map(a => '…' + a) });
      throw new HttpError(400, `บัญชีผู้รับในสลิป${seen.length ? ` (${seen.join(' / ')})` : ''} ไม่ตรงกับบัญชีบริษัทที่ตั้งไว้ (ลงท้าย ${want.join(', ')}) — ถ้าโอนเข้าบัญชีบริษัทจริง ให้แก้เลขบัญชีในกระเป๋าบริษัทให้ตรงกับบัญชีที่รับเงิน`);
    }
    const transRef = String(slip.transRef || '').trim();
    if (!transRef) { slipRejected('company-slip', 'no-trans-ref'); throw new HttpError(400, 'อ่านเลขอ้างอิงในสลิปไม่ได้ ลองรูปอื่น'); }
    const amount = money(slip.amount);
    if (!(amount > 0)) { slipRejected('company-slip', 'no-amount'); throw new HttpError(400, 'อ่านยอดเงินในสลิปไม่ได้'); }
    const bal = await balanceOf(COMPANY_HOLDER);
    if (amount > bal.balance) {
      slipRejected('company-slip', 'over-balance', { slip: amount, balance: bal.balance });
      throw new HttpError(409, `ยอดในสลิป ฿${amount.toFixed(2)} มากกว่ายอดที่บริษัทรอรับ ฿${bal.balance.toFixed(2)}`);
    }
    await claimSlip(transRef, req.user.id, 'company_share', amount);
    const sender = String(slip.sender?.displayName || slip.sender?.name || '').slice(0, 80);
    const note = [sender && `โอนโดย ${sender}`, String(req.body?.note || '').trim().slice(0, 200)].filter(Boolean).join(' · ') || 'ยืนยันด้วยสลิป';
    let data;
    try { data = await settleWallet(COMPANY_HOLDER, amount, 'slip', transRef, note, req.user); }
    catch (e) { await releaseSlip(transRef); throw e; }
    if (OWNER_USER_ID && OWNER_USER_ID !== req.user.id) {
      sendPush(OWNER_USER_ID, { title: 'บริษัทยืนยันรับส่วนแบ่งแล้ว', body: `฿${amount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ตรวจสลิปผ่านแล้ว`, url: '/staff#revenue', tag: 'revenue-company' }).catch(() => {});
    }
    res.json({ success: true, ...data, amount, reference: transRef, sender: sender || null });
  } catch (error) { sendError(res, error, 'Could not verify the slip.'); }
});

// ---------- Site settings (edited from the staff portal, no database table needed) ----------
// Stored as a small JSON file in the private staff bucket; read through the API and cached briefly.
const SITE_SETTINGS_PATH = '_site/settings.json';
const SITE_DEFAULTS = { discordInvite: '' };
const DISCORD_INVITE_RE = /^https:\/\/(discord\.gg|(www\.)?discord\.com\/invite)\/[A-Za-z0-9-]{2,32}\/?$/;
let siteSettingsCache = null;
async function readSiteSettings(fresh = false) {
  if (!fresh && siteSettingsCache && Date.now() - siteSettingsCache.at < 30_000) return siteSettingsCache.value;
  let value = { ...SITE_DEFAULTS };
  try {
    const { data, error } = await supabase.storage.from(STAFF_BUCKET).download(SITE_SETTINGS_PATH);
    if (!error && data) {
      const saved = JSON.parse(await data.text());
      if (typeof saved.discordInvite === 'string' && (saved.discordInvite === '' || DISCORD_INVITE_RE.test(saved.discordInvite))) value.discordInvite = saved.discordInvite;
    }
  } catch (e) { /* missing or unreadable: defaults */ }
  siteSettingsCache = { at: Date.now(), value };
  return value;
}
// President and vice president (and the system owner) may edit site settings.
const canEditSite = (req) => isOwnerId(req.user.id) || req.staffRank <= 2;

app.get('/api/site/settings', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json(await readSiteSettings());
  } catch (error) { sendError(res, error, 'Could not load site settings.'); }
});

app.get('/api/staff/site-settings', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canEditSite(req)) throw new HttpError(403, 'เฉพาะประธานและรองประธานเท่านั้น');
    res.set('Cache-Control', 'no-store');
    res.json(await readSiteSettings(true));
  } catch (error) { sendError(res, error, 'Could not load site settings.'); }
});

app.put('/api/staff/site-settings', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canEditSite(req)) throw new HttpError(403, 'เฉพาะประธานและรองประธานเท่านั้น');
    const discordInvite = String(req.body?.discordInvite ?? '').trim().replace(/^(?:https?:\/\/)?(discord\.gg|(?:www\.)?discord\.com\/invite)\//i, 'https://$1/');
    if (discordInvite && !DISCORD_INVITE_RE.test(discordInvite)) throw new HttpError(400, 'ลิงก์ต้องเป็นลิงก์เชิญ Discord เช่น https://discord.gg/abc123');
    const value = { ...(await readSiteSettings(true)), discordInvite };
    await ensureStaffBucket();
    const body = Buffer.from(JSON.stringify({ ...value, updatedBy: req.user.id, updatedAt: new Date().toISOString() }));
    const { error } = await supabase.storage.from(STAFF_BUCKET).upload(SITE_SETTINGS_PATH, body, { contentType: 'application/json', upsert: true });
    if (error) throw error;
    siteSettingsCache = { at: Date.now(), value };
    res.json({ success: true, ...value });
  } catch (error) { sendError(res, error, 'Could not save site settings.'); }
});

// ---------- Home page banners (edited in the staff portal, no database table needed) ----------
// The list is a small JSON file next to the site settings; pictures go in the public pictures bucket under site/.
const BANNERS_PATH = '_site/banners.json', BANNER_DIR = 'site/banners', MAX_BANNERS = 8;
let bannersCache = null;
const bannerImageBase = () => supabase.storage.from(AVATAR_BUCKET).getPublicUrl(`${BANNER_DIR}/`).data.publicUrl;
async function readBanners(fresh = false) {
  if (!fresh && bannersCache && Date.now() - bannersCache.at < 30_000) return bannersCache.value;
  const { data } = await supabase.storage.from(STAFF_BUCKET).download(BANNERS_PATH);
  let value = [];
  if (data) value = JSON.parse(await data.text()).banners || [];
  else {
    // Only "there is no file yet" counts as empty: a failed read must never lead to saving over the list.
    const { data: found, error } = await supabase.storage.from(STAFF_BUCKET).list('_site', { search: 'banners.json' });
    if (error || (found || []).some(f => f.name === 'banners.json')) throw new HttpError(503, 'โหลดแบนเนอร์ไม่สำเร็จ ลองใหม่อีกครั้ง');
  }
  bannersCache = { at: Date.now(), value };
  return value;
}
function cleanBanner(b) {
  const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const title = line(b?.title, 80);
  if (!title) throw new HttpError(400, 'ใส่หัวข้อแบนเนอร์');
  const link = String(b?.link ?? '').trim();
  let ok = !link || /^\/(?![\/\\])[^\s\\]*$/.test(link);
  if (!ok) { try { ok = /^https:\/\//i.test(link) && !!new URL(link).hostname; } catch { ok = false; } }
  if (!ok || link.length > 500) throw new HttpError(400, 'ลิงก์ต้องขึ้นต้นด้วย https:// หรือเป็นหน้าในเว็บ เช่น /shop');
  const image = String(b?.image ?? '').trim();
  if (image && !(image.startsWith(bannerImageBase()) && /^[\w.-]+$/.test(image.slice(bannerImageBase().length)))) throw new HttpError(400, 'อัปโหลดรูปใหม่อีกครั้ง');
  const until = /^\d{4}-\d{2}-\d{2}$/.test(b?.until || '') && !Number.isNaN(Date.parse(b.until)) ? b.until : '';
  return { title, text: line(b?.text, 200), button: line(b?.button, 30), link, image, plain: !!(b?.plain && image), active: b?.active !== false, until };
}
const bannerShows = (b) => b.active && (!b.until || Date.now() < Date.parse(b.until + 'T23:59:59+07:00'));
const requireSiteEditor = (req, res, next) => canEditSite(req) ? next() : res.status(403).json({ success: false, message: 'เฉพาะประธานและรองประธานเท่านั้น' });

app.get('/api/site/banners', async (req, res) => {
  try {
    const banners = (await readBanners()).filter(bannerShows).map(({ title, text, button, link, image, plain }) => ({ title, text, button, link, image, plain }));
    res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({ banners });
  } catch (error) { sendError(res, error, 'Could not load the banners.'); }
});

app.get('/api/staff/banners', requireAuth, requireStaff, requireSiteEditor, async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ banners: await readBanners(true), max: MAX_BANNERS });
  } catch (error) { sendError(res, error, 'Could not load the banners.'); }
});

app.put('/api/staff/banners', requireAuth, requireStaff, requireSiteEditor, async (req, res) => {
  try {
    if (!Array.isArray(req.body?.banners)) throw new HttpError(400, 'ข้อมูลไม่ถูกต้อง');
    if (req.body.banners.length > MAX_BANNERS) throw new HttpError(400, `ใส่ได้ไม่เกิน ${MAX_BANNERS} แบนเนอร์`);
    const banners = req.body.banners.map(cleanBanner), before = await readBanners(true);
    await ensureStaffBucket();
    const { error } = await supabase.storage.from(STAFF_BUCKET).upload(BANNERS_PATH, Buffer.from(JSON.stringify({ banners, updatedBy: req.user.id, updatedAt: new Date().toISOString() })), { contentType: 'application/json', upsert: true });
    if (error) throw error;
    bannersCache = { at: Date.now(), value: banners };
    // pictures no banner uses any more
    const kept = new Set(banners.map(b => b.image)), base = bannerImageBase();
    const old = before.map(b => b.image).filter(u => u && u.startsWith(base) && !kept.has(u)).map(u => `${BANNER_DIR}/${u.slice(base.length)}`);
    if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old).catch(e => console.error('banner cleanup:', e.message));
    res.json({ success: true, banners });
  } catch (error) { sendError(res, error, 'Could not save the banners.'); }
});

app.post('/api/staff/banners/image', requireAuth, requireStaff, requireSiteEditor, (req, res, next) => avatarUpload.single('image')(req, res, err => {
  if (!err) return next();
  res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? `รูปใหญ่เกิน ${MAX_AVATAR_BYTES / 1048576} MB` : 'อัปโหลดรูปไม่สำเร็จ' });
}), async (req, res) => {
  try {
    const kind = sniffImage(req.file?.buffer);
    if (!kind) throw new HttpError(400, 'ใช้ได้เฉพาะรูป JPG, PNG, WebP หรือ GIF');
    await ensureAvatarBucket();
    const path = `${BANNER_DIR}/${Date.now().toString(36)}-${randomId()}.${kind.ext}`;
    const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, req.file.buffer, { contentType: kind.type, cacheControl: '31536000', upsert: false });
    if (error) throw error;
    res.json({ success: true, url: supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl });
  } catch (error) { sendError(res, error, 'Could not upload the picture.'); }
});

// ---------- Discord: the company's notices, posted to the channels the president sets ----------
// One webhook per kind of notice (submissions, leave, meetings, minutes); a kind without one uses STAFF_WEBHOOK_URL.
// The addresses are kept in the private staff bucket and are never sent back to a browser in full.
const DISCORD_PATH = '_site/discord.json';
const DISCORD_KINDS = { submissions: 'การส่งงาน', leaves: 'การขอลา', meetings: 'ประชุมพนักงาน', serverMeetings: 'ประชุมเซิร์ฟ', minutes: 'สรุปการประชุม' };
const DISCORD_HOOK_RE = /^https:\/\/(?:(?:ptb|canary)\.)?(?:discord\.com|discordapp\.com)\/api\/webhooks\/\d{15,21}\/[A-Za-z0-9_-]{30,100}$/;
const DISCORD_COLOR = { submissions: 0x3f8f4e, leaves: 0xd99a2b, meetings: 0x3b7fd4, serverMeetings: 0x23a38f, minutes: 0x8a5cd6, ok: 0x2fa36b, no: 0xd2493f, off: 0x7d8590 };
const SITE_ORIGIN = 'https://worlex-group.maythawin-sae.workers.dev';
let discordCache = null;
async function readDiscord(fresh = false) {
  if (!fresh && discordCache && Date.now() - discordCache.at < 30_000) return discordCache.value;
  const saved = await readJson(DISCORD_PATH).catch(() => null) || {};
  const value = { hooks: {}, mentionMeetings: saved.mentionMeetings === true };
  for (const k of Object.keys(DISCORD_KINDS)) if (DISCORD_HOOK_RE.test(saved.hooks?.[k] || '')) value.hooks[k] = saved.hooks[k];
  discordCache = { at: Date.now(), value };
  return value;
}
const fallbackHook = () => DISCORD_HOOK_RE.test(STAFF_WEBHOOK_URL) || /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(STAFF_WEBHOOK_URL) ? STAFF_WEBHOOK_URL : '';
const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
// Posts one card. Never throws and never holds a request for more than a few seconds.
async function discordPost(kind, embed, { mention = false, url: forced } = {}) {
  try {
    const cfg = await readDiscord();
    // Server meetings without a channel of their own go to the meetings channel.
    const url = forced || cfg.hooks[kind] || (kind === 'serverMeetings' && cfg.hooks.meetings) || fallbackHook();
    if (!url) return { ok: false, reason: 'none' };
    const ping = mention && (kind === 'meetings' || kind === 'serverMeetings') && cfg.mentionMeetings;
    const body = {
      username: 'Worlex Group', avatar_url: SITE_ORIGIN + '/icon-192.png',
      content: ping ? '@everyone' : undefined,
      allowed_mentions: { parse: ping ? ['everyone'] : [] },
      embeds: [{ color: DISCORD_COLOR[kind], timestamp: new Date().toISOString(), footer: { text: `Worlex Group · ${DISCORD_KINDS[kind] || 'แจ้งเตือน'}` }, ...embed,
        title: clip(embed.title, 250), description: embed.description ? clip(embed.description, 1500) : undefined,
        fields: (embed.fields || []).filter(f => f && f.value).slice(0, 10).map(f => ({ name: clip(f.name, 250), value: clip(f.value, 1000), inline: f.inline !== false })) }]
    };
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) });
    if (!r.ok) { console.error('discord', kind, r.status); return { ok: false, reason: r.status === 404 || r.status === 401 ? 'gone' : 'http', status: r.status }; }
    return { ok: true };
  } catch (e) { console.error('discord', kind, e.message); return { ok: false, reason: 'net' }; }
}
const deptTh = (d) => DEPARTMENTS[d]?.th || '';
const discord = {
  submission(s, edited) {
    const files = Array.isArray(s.attachments) ? s.attachments.length : 0;
    return discordPost('submissions', {
      title: `${edited ? '✏️ แก้ไขงาน' : '📥 ส่งงานใหม่'} #${s.id}: ${s.title}`, url: `${SITE_ORIGIN}/staff#submit`,
      description: clip(s.body, 300) || undefined,
      fields: [{ name: 'ผู้ส่ง', value: s.sender_name }, { name: 'แผนก', value: deptTh(s.department) }, { name: 'ไฟล์แนบ', value: files ? `${files} ไฟล์` : '' },
        { name: 'ลิงก์', value: s.link || '', inline: false }]
    });
  },
  leave(l, what, by, note) {
    const head = { new: '📝 ใบลาใหม่ รออนุมัติ', approve: '✅ อนุมัติใบลาแล้ว', reject: '❌ ใบลาไม่ได้รับอนุมัติ', cancel: '↩️ ยกเลิกใบลา' }[what];
    // The reason stays on the site: only the approvers read it there.
    return discordPost('leaves', {
      title: `${head}: ${l.name}`, url: `${SITE_ORIGIN}/staff#leave`,
      color: what === 'approve' ? DISCORD_COLOR.ok : what === 'reject' ? DISCORD_COLOR.no : what === 'cancel' ? DISCORD_COLOR.off : undefined,
      fields: [{ name: 'ประเภท', value: LEAVE_KINDS[l.kind] || l.kind }, { name: 'วันที่', value: leaveRange(l) }, { name: 'จำนวน', value: `${Number(l.days)} วัน` },
        { name: 'แผนก', value: deptTh(l.department) }, { name: what === 'cancel' ? '' : 'ผู้พิจารณา', value: what === 'new' || what === 'cancel' ? '' : by || '' },
        { name: 'หมายเหตุ', value: what === 'reject' || what === 'approve' ? note || '' : '', inline: false }]
    });
  },
  meeting(m, kind) {
    const when = fmtThai(m.starts_at);
    const srv = meetKind(m) === 'server', w = srv ? 'ประชุมเซิร์ฟ' : 'ประชุม';
    const head = { scheduled: `📅 นัด${w}ใหม่`, reminder: `⏰ อีกไม่ถึง 10 นาทีจะเริ่ม${w}`, live: `🔴 เริ่ม${w}แล้ว`, cancelled: `🚫 ยกเลิก${w}` }[kind];
    if (!head) return null;
    return discordPost(srv ? 'serverMeetings' : 'meetings', {
      // A server meeting's card opens the home page, where players see it; a staff meeting's opens the staff portal.
      title: `${head}: ${m.title}`, url: srv ? `${SITE_ORIGIN}/#server-meeting` : `${SITE_ORIGIN}/staff#meetings`,
      color: kind === 'cancelled' ? DISCORD_COLOR.off : kind === 'live' ? DISCORD_COLOR.no : undefined,
      description: kind === 'scheduled' ? clip(m.agenda, 600) : undefined,
      fields: [{ name: 'เวลา', value: when }, { name: 'ผู้นัด', value: m.creator_name || '' },
        { name: srv ? 'เข้าร่วม (ทุกคน)' : 'เข้าร่วม', value: kind !== 'cancelled' && m.join_url ? m.join_url : '', inline: false }]
    }, { mention: kind !== 'cancelled' });
  },
  minutes(row, meeting, edited) {
    const acts = (Array.isArray(row.actions) ? row.actions : []).filter(a => !a.done);
    const list = acts.slice(0, 8).map(a => `• ${clip(a.text, 120)}${a.ownerName ? ` — ${a.ownerName}` : ''}${a.due ? ` (ส่ง ${fmtDay(a.due)})` : ''}`).join('\n') + (acts.length > 8 ? `\nและอีก ${acts.length - 8} งาน` : '');
    const decisions = Array.isArray(row.decisions) ? row.decisions : String(row.decisions || '').split('\n');
    return discordPost('minutes', {
      title: `${edited ? '✏️ แก้ไขสรุปประชุม' : '📝 สรุปการประชุม'}: ${meeting.title}`, url: `${SITE_ORIGIN}/staff#minutes/${row.id}`,
      description: clip(row.summary, 700),
      fields: [{ name: 'ประชุมเมื่อ', value: meeting.starts_at ? fmtThai(meeting.starts_at) : '' }, { name: 'ผู้บันทึก', value: edited ? row.updated_by_name || row.author_name : row.author_name },
        { name: 'มติที่ประชุม', value: decisions.map(d => String(d || '').trim()).filter(Boolean).slice(0, 6).map(d => '• ' + clip(d, 150)).join('\n'), inline: false },
        { name: 'งานที่มอบหมาย', value: list, inline: false }]
    });
  }
};
const maskHook = (u) => u ? { set: true, hint: '…' + u.slice(-4) } : { set: false };

app.get('/api/staff/discord-settings', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canEditSite(req)) throw new HttpError(403, 'เฉพาะประธานและรองประธานเท่านั้น');
    const cfg = await readDiscord(true);
    res.set('Cache-Control', 'no-store');
    res.json({ kinds: Object.entries(DISCORD_KINDS).map(([id, th]) => ({ id, th, ...maskHook(cfg.hooks[id]) })), mentionMeetings: cfg.mentionMeetings, fallback: !!fallbackHook() });
  } catch (error) { sendError(res, error, 'Could not load the Discord settings.'); }
});

// hooks: { kind: "https://discord.com/api/webhooks/…" to set, "" to clear }; a kind left out stays as it is.
app.put('/api/staff/discord-settings', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canEditSite(req)) throw new HttpError(403, 'เฉพาะประธานและรองประธานเท่านั้น');
    const cur = await readDiscord(true);
    const hooks = { ...cur.hooks };
    const given = req.body?.hooks && typeof req.body.hooks === 'object' ? req.body.hooks : {};
    for (const [k, v] of Object.entries(given)) {
      if (!DISCORD_KINDS[k] || typeof v !== 'string') continue;
      const u = v.trim().replace(/\?.*$/, '');
      if (!u) { delete hooks[k]; continue; }
      if (!DISCORD_HOOK_RE.test(u)) throw new HttpError(400, `ลิงก์ Webhook ของ "${DISCORD_KINDS[k]}" ไม่ถูกต้อง — คัดลอกจาก Discord: ตั้งค่าช่อง › การเชื่อมต่อ › Webhooks › คัดลอก URL ของ Webhook`);
      hooks[k] = u;
    }
    const value = { hooks, mentionMeetings: typeof req.body?.mentionMeetings === 'boolean' ? req.body.mentionMeetings : cur.mentionMeetings };
    await writeJson(DISCORD_PATH, { ...value, updatedBy: req.user.id, updatedAt: new Date().toISOString() });
    discordCache = { at: Date.now(), value };
    res.json({ success: true, kinds: Object.entries(DISCORD_KINDS).map(([id, th]) => ({ id, th, ...maskHook(hooks[id]) })), mentionMeetings: value.mentionMeetings, fallback: !!fallbackHook() });
  } catch (error) { sendError(res, error, 'Could not save the Discord settings.'); }
});

// A sample card to the channel of one kind, so the president sees it arrive.
app.post('/api/staff/discord-settings/test', requireAuth, requireStaff, async (req, res) => {
  try {
    if (!canEditSite(req)) throw new HttpError(403, 'เฉพาะประธานและรองประธานเท่านั้น');
    const kind = String(req.body?.kind || '');
    if (!DISCORD_KINDS[kind]) throw new HttpError(400, 'ไม่รู้จักหมวดนี้');
    const r = await discordPost(kind, { title: `🔔 ทดสอบการแจ้งเตือน: ${DISCORD_KINDS[kind]}`, url: `${SITE_ORIGIN}/staff#settings`,
      description: `ช่องนี้จะได้รับแจ้งเตือน${DISCORD_KINDS[kind]}จากเว็บบริษัท`, fields: [{ name: 'ทดสอบโดย', value: req.staff.display_name || nameFromUser(req.user) }] });
    if (!r.ok) throw new HttpError(r.reason === 'none' ? 400 : 502, r.reason === 'none' ? 'ยังไม่ได้ใส่ Webhook ของหมวดนี้'
      : r.reason === 'gone' ? 'Discord ไม่รู้จัก Webhook นี้แล้ว (อาจถูกลบ) — สร้างใหม่แล้ววางอีกครั้ง' : 'ส่งไป Discord ไม่สำเร็จ ลองใหม่อีกครั้ง');
    res.json({ success: true });
  } catch (error) { sendError(res, error, 'Could not send the test.'); }
});

// ---------- push notifications (Web Push) ----------
// VAPID keys are generated once and kept in the private staff bucket (or VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY env).
// Each user's browser subscriptions live in _push/<userId>.json. A send never blocks or fails the request that caused it.
const VAPID_PATH = '_site/vapid.json';
const PUSH_SUBJECT = 'https://worlex-group.maythawin-sae.workers.dev';
let vapidKeys = null;
async function readJson(objectPath) {
  const { data, error } = await supabase.storage.from(STAFF_BUCKET).download(objectPath);
  if (error || !data) return null;
  try { return JSON.parse(await data.text()); } catch (e) { return null; }
}
async function writeJson(objectPath, value) {
  await ensureStaffBucket();
  const { error } = await supabase.storage.from(STAFF_BUCKET).upload(objectPath, Buffer.from(JSON.stringify(value)), { contentType: 'application/json', upsert: true });
  if (error) throw error;
}
async function getVapid() {
  if (vapidKeys) return vapidKeys;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    vapidKeys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else {
    await ensureStaffBucket();
    vapidKeys = await readJson(VAPID_PATH);
    if (!vapidKeys?.publicKey || !vapidKeys?.privateKey) {
      vapidKeys = webpush.generateVAPIDKeys();
      await writeJson(VAPID_PATH, vapidKeys);
      // Another instance may have written first: always use what is stored.
      vapidKeys = (await readJson(VAPID_PATH)) || vapidKeys;
    }
  }
  webpush.setVapidDetails(PUSH_SUBJECT, vapidKeys.publicKey, vapidKeys.privateKey);
  return vapidKeys;
}
const pushPath = (userId) => `_push/${userId}.json`;
const PUSH_ENDPOINT_RE = /^https:\/\/[a-z0-9.-]+(:\d+)?\//i;

async function sendPush(userId, payload) {
  try {
    const subs = (await readJson(pushPath(userId))) || [];
    if (!subs.length) return 0;
    await getVapid();
    const body = JSON.stringify(payload);
    const keep = [];
    let sent = 0;
    await Promise.all(subs.map(async sub => {
      try { await webpush.sendNotification(sub, body, { TTL: 86400, urgency: 'high' }); sent++; keep.push(sub); }
      catch (e) { if (e.statusCode !== 404 && e.statusCode !== 410) keep.push(sub); else console.log('push: dropped expired subscription'); }
    }));
    if (keep.length !== subs.length) await writeJson(pushPath(userId), keep);
    return sent;
  } catch (e) { console.error('push:', e.message); return 0; }
}

app.get('/api/push/key', async (req, res) => {
  try { res.set('Cache-Control', 'public, max-age=300'); res.json({ publicKey: (await getVapid()).publicKey }); }
  catch (error) { sendError(res, error, 'Push is not available.'); }
});

app.post('/api/push/subscribe', requireAuth, async (req, res) => {
  try {
    const sub = req.body?.subscription;
    const endpoint = String(sub?.endpoint || '');
    if (!PUSH_ENDPOINT_RE.test(endpoint) || endpoint.length > 1000 || typeof sub?.keys?.p256dh !== 'string' || typeof sub?.keys?.auth !== 'string')
      throw new HttpError(400, 'ข้อมูลการแจ้งเตือนไม่ถูกต้อง');
    const clean = { endpoint, keys: { p256dh: sub.keys.p256dh.slice(0, 200), auth: sub.keys.auth.slice(0, 100) }, at: new Date().toISOString() };
    const subs = ((await readJson(pushPath(req.user.id))) || []).filter(s => s.endpoint !== endpoint);
    subs.unshift(clean);
    await writeJson(pushPath(req.user.id), subs.slice(0, 5)); // up to 5 devices per person
    res.json({ success: true, devices: Math.min(subs.length, 5) });
  } catch (error) { sendError(res, error, 'Could not turn on notifications.'); }
});

app.post('/api/push/unsubscribe', requireAuth, async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '');
    const subs = ((await readJson(pushPath(req.user.id))) || []).filter(s => s.endpoint !== endpoint);
    await writeJson(pushPath(req.user.id), subs);
    res.json({ success: true });
  } catch (error) { sendError(res, error, 'Could not turn off notifications.'); }
});

// ---------- staff applications ----------
// Anyone signed in applies to a department (as staff); managers review: the president, the heads of HR and STP
// see every application, a vice president their wing's and the central units', a department head their department's.
const APP_STATUS = { pending: 'รอพิจารณา', interview: 'นัดสัมภาษณ์', accepted: 'รับเข้าทำงาน', rejected: 'ไม่ผ่าน', withdrawn: 'ถอนใบสมัคร' };
const APP_COLS = 'id, user_id, department, position, display_name, full_name, age, discord, xbox, experience, motivation, availability, links, status, review_note, reviewer_name, reviewed_at, created_at';
const cleanText = (v, max) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
const appPositionTh = (a) => positionTh({ position: a.position || 'staff', department: a.department }) || a.position;
const publicApp = (a, full = true) => ({
  id: a.id, department: a.department, departmentTh: DEPARTMENTS[a.department]?.th || a.department,
  position: a.position || 'staff', positionTh: appPositionTh(a), execOnly: a.department === 'exec',
  status: a.status, statusTh: APP_STATUS[a.status] || a.status, note: a.review_note || null, reviewer: a.reviewer_name || null,
  reviewedAt: a.reviewed_at, createdAt: a.created_at,
  ...(full ? { userId: a.user_id, name: a.display_name, fullName: a.full_name, age: a.age, discord: a.discord, xbox: a.xbox,
    experience: a.experience, motivation: a.motivation, availability: a.availability, links: a.links } : {})
});
// 'all', a list of departments, or null (no access).
const appScopeOf = (row, owner) => {
  if (!canReviewApps(row, owner)) return null;
  if (owner || holds(row, 'head_stp')) return 'all';
  return scopeOf(grantsOf(row, false)) || 'all';
};
const appScope = (req) => appScopeOf(req.staff, isOwnerId(req.user.id));
const inAppScope = (scope, dept) => scope === 'all' || (Array.isArray(scope) && scope.includes(dept));
// Open positions per department for the application form (taken seats are listed but closed). The executive
// department is not listed: its seats are filled by appointment only.
async function openPositions() {
  const taken = takenSeats(await allStaff());
  return APPLY_DEPTS.map(id => ({
    id, th: DEPARTMENTS[id].th, en: DEPARTMENTS[id].en, execOnly: id === 'exec', wing: DEPARTMENTS[id].wing, wingTh: WINGS[DEPARTMENTS[id].wing] || 'ผู้บริหาร',
    positions: DEPARTMENTS[id].positions.filter(p => APPLY_POSITIONS.includes(p)).map(p => ({
      id: p, th: positionTh({ position: p, department: id }), en: POSITIONS[p].en, duty: POSITIONS[p].duty || null, open: isMulti(p) || !taken.has(p)
    }))
  }));
}

async function notifyHr(text, department) {
  // Push to everyone who reviews applications of this department (HR, executives, its head), and the owner.
  try {
    const ids = new Set((await allStaff()).filter(m => inAppScope(appScopeOf(m, false), department)).map(m => m.user_id));
    if (OWNER_USER_ID) ids.add(OWNER_USER_ID);
    const [title, ...rest] = String(text).split('\n');
    await Promise.allSettled([...ids].map(id => sendPush(id, { title: title.slice(0, 120), body: rest.join('\n').slice(0, 300), url: '/staff#apps', tag: 'staff-apps' })));
  } catch (e) { console.error('notify hr push:', e.message); }
}

app.get('/api/applications/me', requireAuth, async (req, res) => {
  try {
    const [{ data, error }, staff] = await Promise.all([
      supabase.from('staff_applications').select(APP_COLS).eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(10),
      staffRowOf(req.user.id)
    ]);
    if (error) throw error;
    res.set('Cache-Control', 'no-store');
    res.json({
      applications: (data || []).map(a => publicApp(a, false)),
      staff: staff ? publicMember(staff) : null,
      departments: await openPositions(),
      name: nameFromUser(req.user), xbox: cleanText(req.user.user_metadata?.minecraft_ign, 40) || null
    });
  } catch (error) { sendError(res, error, 'Could not load your applications.'); }
});

app.post('/api/applications', requireAuth, async (req, res) => {
  try {
    if (await staffRowOf(req.user.id)) throw new HttpError(400, 'คุณเป็นพนักงานอยู่แล้ว');
    const b = req.body || {};
    const department = String(b.department || '');
    if (!DEPARTMENTS[department]) throw new HttpError(400, 'เลือกแผนกที่ต้องการสมัคร');
    if (!APPLY_DEPTS.includes(department)) throw new HttpError(403, EXEC_CLOSED_MSG);
    const position = String(b.position || 'staff');
    if (!APPLY_POSITIONS.includes(position) || !DEPARTMENTS[department].positions.includes(position)) throw new HttpError(400, 'เลือกตำแหน่งที่ต้องการสมัคร');
    if (!isMulti(position) && takenSeats(await allStaff()).has(position)) throw new HttpError(409, 'ตำแหน่งนี้มีคนดำรงอยู่แล้ว');
    const fullName = cleanText(b.fullName, 60);
    if (fullName.length < 2) throw new HttpError(400, 'กรอกชื่อ-นามสกุล หรือชื่อเล่น');
    const age = b.age === '' || b.age == null ? null : Number(b.age);
    if (age !== null && !(Number.isInteger(age) && age >= 10 && age <= 99)) throw new HttpError(400, 'อายุไม่ถูกต้อง');
    const motivation = cleanText(b.motivation, 2000);
    if (motivation.length < 10) throw new HttpError(400, 'เล่าเหตุผลที่อยากร่วมงานอย่างน้อย 10 ตัวอักษร');
    const row = {
      user_id: req.user.id, department, position, display_name: nameFromUser(req.user), full_name: fullName, age,
      discord: cleanText(b.discord, 40) || null, xbox: cleanText(b.xbox, 40) || null,
      experience: cleanText(b.experience, 2000), motivation, availability: cleanText(b.availability, 300), links: cleanText(b.links, 500)
    };
    const { data, error } = await supabase.from('staff_applications').insert([row]).select(APP_COLS).single();
    if (error) {
      if (error.code === '23505') throw new HttpError(409, 'คุณมีใบสมัครที่รอพิจารณาอยู่แล้ว');
      throw error;
    }
    await notifyHr(`📝 ใบสมัครใหม่ #${data.id}: ${fullName} (${row.display_name})\nสมัครตำแหน่ง ${appPositionTh(data)} · ${DEPARTMENTS[department].th}`
      + (department === 'exec' ? '\n(ตำแหน่งฝ่ายบริหาร ประธานหรือเจ้าของเว็บเป็นผู้พิจารณารับเข้า)' : ''), department);
    res.json({ success: true, application: publicApp(data, false) });
  } catch (error) { sendError(res, error, 'Could not send the application.'); }
});

app.post('/api/applications/:id/withdraw', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { data, error } = await supabase.from('staff_applications').update({ status: 'withdrawn' })
      .eq('id', id).eq('user_id', req.user.id).in('status', ['pending', 'interview']).select(APP_COLS).maybeSingle();
    if (error) throw error;
    if (!data) throw new HttpError(404, 'ไม่พบใบสมัครที่ถอนได้');
    res.json({ success: true, application: publicApp(data, false) });
  } catch (error) { sendError(res, error, 'Could not withdraw the application.'); }
});

app.get('/api/staff/applications', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = appScope(req);
    if (!scope) throw new HttpError(403, 'ไม่มีสิทธิ์ดูใบสมัคร');
    let q = supabase.from('staff_applications').select(APP_COLS).order('created_at', { ascending: false }).limit(200);
    if (scope !== 'all') q = q.in('department', scope);
    const { data, error } = await q;
    if (error) throw error;
    res.set('Cache-Control', 'no-store');
    res.json({ applications: (data || []).map(a => publicApp(a)), scope });
  } catch (error) { sendError(res, error, 'Could not load applications.'); }
});

// Review: interview / accepted (appoints the applicant as staff of the department) / rejected.
app.post('/api/staff/applications/:id/review', requireAuth, requireStaff, async (req, res) => {
  try {
    const scope = appScope(req);
    if (!scope) throw new HttpError(403, 'ไม่มีสิทธิ์พิจารณาใบสมัคร');
    const status = String(req.body.status || '');
    if (!['interview', 'accepted', 'rejected'].includes(status)) throw new HttpError(400, 'สถานะไม่ถูกต้อง');
    const note = cleanText(req.body.note, 500) || null;
    const { data: app0, error: e0 } = await supabase.from('staff_applications').select(APP_COLS).eq('id', Number(req.params.id)).maybeSingle();
    if (e0) throw e0;
    if (!app0 || !inAppScope(scope, app0.department)) throw new HttpError(404, 'ไม่พบใบสมัคร');
    if (!['pending', 'interview'].includes(app0.status)) throw new HttpError(409, 'ใบสมัครนี้พิจารณาไปแล้ว');

    const position = app0.position || 'staff';
    if (status === 'accepted') {
      const current = await staffRowOf(app0.user_id);
      if (current) throw new HttpError(409, `ผู้สมัครเป็นพนักงานอยู่แล้ว (${positionTh(current)})`);
      if (req.staffRank > 1 && app0.department === 'exec') throw new HttpError(403, EXEC_ONLY_MSG);
      if (req.staffRank > 1 && !canManage(req) && !isMulti(position)) throw new HttpError(403, 'รับเข้าได้เฉพาะตำแหน่งพนักงานหรือเด็กฝึกงาน');
      assertMayAppoint(req, { department: app0.department, position, current: null });
      await assertSeatFree(position, app0.user_id);
      const { data: auth, error: authErr } = await supabase.auth.admin.getUserById(app0.user_id);
      if (authErr || !auth?.user) throw new HttpError(404, 'ไม่พบบัญชีผู้สมัคร');
      const { error } = await supabase.from('staff_members').upsert({
        user_id: app0.user_id, position, department: app0.department, title: null,
        display_name: nameFromUser(auth.user), avatar_url: avatarFromUser(auth.user),
        appointed_by: req.user.id, updated_at: new Date().toISOString()
      }, { onConflict: 'user_id' });
      if (error) throw error;
    }
    const reviewer = req.staff?.display_name || nameFromUser(req.user);
    const { data, error } = await supabase.from('staff_applications').update({
      status, review_note: note, reviewed_by: req.user.id, reviewer_name: reviewer, reviewed_at: new Date().toISOString()
    }).eq('id', app0.id).select(APP_COLS).single();
    if (error) throw error;
    if (status === 'accepted') await notifyHr(`✅ รับ ${app0.full_name} (${app0.display_name}) เป็น${appPositionTh(app0)} แล้ว โดย ${reviewer}`, app0.department);
    const dept = appPositionTh(app0);
    await sendPush(app0.user_id, {
      title: { accepted: '🎉 ยินดีด้วย! คุณผ่านการคัดเลือก', interview: '📅 นัดสัมภาษณ์งาน', rejected: 'ผลการสมัครงาน' }[status],
      body: (status === 'accepted' ? `คุณได้รับตำแหน่ง${dept}แล้ว` : status === 'interview' ? `ใบสมัครตำแหน่ง${dept}ของคุณได้รับนัดสัมภาษณ์` : `ใบสมัครตำแหน่ง${dept}ของคุณไม่ผ่านการพิจารณา`)
        + (note ? `
${note}` : ''),
      url: status === 'accepted' ? '/staff' : '/apply',
      tag: 'application-' + app0.id
    });
    res.json({ success: true, application: publicApp(data) });
  } catch (error) { sendError(res, error, 'Could not review the application.'); }
});

// Unknown API routes: answer in JSON so the page shows a real message instead of "Failed".
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `API route not found: ${req.method} ${req.path}` });
});

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'Slip image is too large (max 4 MB).' });
    }
    return res.status(400).json({ success: false, message: 'อัปโหลดไฟล์ไม่สำเร็จ' });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ success: false, message: 'ข้อมูลใหญ่เกินไป' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ success: false, message: 'ข้อมูลที่ส่งมาไม่ถูกต้อง' });
  if (err) { console.error(err); return res.status(err.status >= 400 && err.status < 500 ? err.status : 500).json({ success: false, message: 'เกิดข้อผิดพลาด' }); }
  next();
});

export default app;
