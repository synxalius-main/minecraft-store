import express from 'express';
import multer from 'multer';
import fetch, { Blob, FormData } from 'node-fetch';
import { createClient } from '@supabase/supabase-js';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();

app.use(express.json());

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

const sanitizeFilename = (name) => String(name || 'file').replace(/[^a-zA-Z0-9.\-_]+/g, '_').slice(-120);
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

// ==========================================
// SLIP VERIFICATION (SlipOK)
// ==========================================
// SLIP_RECEIVER_ACCOUNTS: comma-separated full numbers of the store's receiving accounts
//   (bank account and/or PromptPay phone / national ID / e-wallet id), e.g. "1234567890,0812345678".
// SLIP_RECEIVER_NAMES (optional): comma-separated names; if set, the receiver name must also match.
const RECEIVER_ACCOUNTS = String(process.env.SLIP_RECEIVER_ACCOUNTS || '')
  .split(',').map(s => s.replace(/\D/g, '')).filter(s => s.length >= 4);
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

function receiverMatches(receiver) {
  if (!receiver) return false;
  const numbers = [receiver.account?.value, receiver.proxy?.value].filter(Boolean);
  const numberOk = numbers.some(n => RECEIVER_ACCOUNTS.some(acc => maskedNumberMatches(n, acc)));
  if (!numberOk) return false;
  if (!RECEIVER_NAMES.length) return true;
  const names = [receiver.name, receiver.displayName]
    .filter(Boolean).map(s => String(s).toLowerCase().replace(/\s+/g, ' '));
  return names.some(n => RECEIVER_NAMES.some(want => n.includes(want) || want.includes(n)));
}

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Verifies a slip image with SlipOK and returns { transRef, amount }. Throws HttpError on any failure.
async function verifySlip(file, expectedAmount) {
  const branchId = process.env.SLIPOK_BRANCH_ID, apiKey = process.env.SLIPOK_API_KEY;
  if (!branchId || !apiKey) throw new HttpError(503, 'PromptPay verification is not configured.');
  if (!RECEIVER_ACCOUNTS.length) throw new HttpError(503, 'Receiving account is not configured (SLIP_RECEIVER_ACCOUNTS).');
  if (!file?.mimetype?.startsWith('image/')) throw new HttpError(400, 'Slip must be an image.');

  const formData = new FormData();
  formData.append('files', new Blob([file.buffer], { type: file.mimetype }), 'slip.jpg');
  formData.append('log', 'true');
  formData.append('amount', expectedAmount.toFixed(2));

  const response = await fetch(`https://api.slipok.com/api/line/apikey/${branchId}`, {
    method: 'POST', headers: { 'x-authorization': apiKey }, body: formData
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success || !result.data) {
    throw new HttpError(400, result?.message || 'Slip verification failed.');
  }

  const data = result.data;
  if (toSatang(data.amount) !== toSatang(expectedAmount)) {
    throw new HttpError(400, `ยอดในสลิปไม่ตรง (ต้องโอน ฿${expectedAmount.toFixed(2)})`);
  }
  if (!receiverMatches(data.receiver)) {
    throw new HttpError(400, 'บัญชีผู้รับเงินในสลิปไม่ใช่บัญชีของร้าน');
  }
  const transRef = String(data.transRef || '').trim();
  if (!transRef) throw new HttpError(400, 'Could not identify the transfer reference. Please try another slip.');
  return { transRef, amount: Number(data.amount) };
}

// One row per slip ever accepted (cart purchase or wallet top-up). The primary key on
// trans_ref makes the claim atomic, so two concurrent requests cannot both use one slip.
async function claimSlip(transRef, userId, purpose, amount) {
  // Slips accepted before the payment_slips table existed are only recorded in purchases.
  const { data: legacy, error: legacyErr } = await supabase
    .from('purchases').select('id').eq('trans_ref', transRef).limit(1);
  if (legacyErr) throw legacyErr;
  if (legacy?.length) throw new HttpError(409, 'สลิปนี้ถูกใช้ไปแล้ว');

  const { error } = await supabase.from('payment_slips')
    .insert([{ trans_ref: transRef, user_id: userId, purpose, amount }]);
  if (!error) return;
  if (error.code === '23505') throw new HttpError(409, 'สลิปนี้ถูกใช้ไปแล้ว');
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
async function quoteCart(userId, productIds) {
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
  const total = paid.reduce((s, p) => s + toSatang(p.price), 0) / 100;
  return { missing, owned: [...ownedSet], free, paid, total };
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
    const category = String(req.query.category || '').trim();
    const sort = ['new', 'priceAsc', 'priceDesc'].includes(req.query.sort) ? req.query.sort : 'new';
    const cacheKey = JSON.stringify({ limit, offset, q, category, sort });
    const cached = productApiCache.get(cacheKey);
    if (cached && Date.now() - cached.time < PRODUCT_CACHE_TTL) {
      res.set('Cache-Control', 'public, max-age=5, stale-while-revalidate=30');
      res.set('Vary', 'Accept-Encoding');
      return res.json(cached.payload);
    }

    let query = supabase
      .from('products')
      .select('id, name, description, price, thumbnail_url, created_at, category');

    if (q) {
      const safe = q.replace(/[%_,]/g, c => `\\${c}`);
      query = query.or(`name.ilike.%${safe}%,description.ilike.%${safe}%`);
    }

    if (category && category !== 'All' && category !== 'Other') {
      query = query.eq('category', category);
    } else if (category === 'Other') {
      query = query.not('category', 'in', '("Addons","Worlds","Items","Textures")');
    }

    if (sort === 'priceAsc') {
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
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: err.message });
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
    res.status(500).json({ success: false, message: err.message });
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
    res.status(500).json({ success: false, message: error.message });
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
    res.status(500).json({ success: false, message: error.message });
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
  return out;
}

// Step 2: create the product from the uploaded paths.
// Body: { name, description, price, category, filePath, thumbnailPath? }
app.post('/api/creator/products', requireOwner, async (req, res) => {
  try {
    const fields = readProductFields(req.body || {});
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
      file_path: filePath
    }]).select('id, name, description, price, thumbnail_url');
    if (error) throw error;
    productApiCache.clear();
    res.json({ success: true, product: data[0] });
  } catch (error) {
    sendError(res, error, 'Could not create product.');
  }
});

// Body: any of { name, description, price, category, filePath, thumbnailPath }
app.put('/api/creator/products/:id', requireOwner, async (req, res) => {
  try {
    const { id } = req.params;
    const { data: existing, error: findErr } = await supabase
      .from('products').select('*').eq('id', id).eq('creator_id', req.user.id).single();
    if (findErr || !existing) return res.status(403).json({ success: false, message: 'Not your product.' });

    const updates = readProductFields(req.body || {}, existing);
    const oldObjects = { addon: null, thumb: null };

    if (req.body.filePath && req.body.filePath !== existing.file_path) {
      updates.file_path = await verifyUpload('addon', req.body.filePath, req.user.id);
      oldObjects.addon = existing.file_path;
    }
    if (req.body.thumbnailPath) {
      const thumbPath = await verifyUpload('thumbnail', req.body.thumbnailPath, req.user.id);
      updates.thumbnail_url = supabase.storage.from('thumbnails').getPublicUrl(thumbPath).data.publicUrl;
      if (updates.thumbnail_url !== existing.thumbnail_url) oldObjects.thumb = thumbnailPathFromUrl(existing.thumbnail_url);
    }

    const { data, error } = await supabase.from('products').update(updates).eq('id', id).select('id, name, description, price, thumbnail_url');
    if (error) throw error;

    // Only remove the old files once the row points at the new ones.
    await removeObjects('addons', [oldObjects.addon]);
    await removeObjects('thumbnails', [oldObjects.thumb]);
    productApiCache.clear();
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
    res.status(500).json({ success: false, message: error.message });
  }
});

app.delete('/api/creator/products/:id', requireOwner, async (req, res) => {
  try {
    const { data: existing } = await supabase.from('products')
      .select('id, file_path, thumbnail_url').eq('id', req.params.id).eq('creator_id', req.user.id).maybeSingle();
    if (!existing) return res.status(404).json({ success: false, message: 'Product not found.' });

    const { data: media, error: mediaErr } = await supabase
      .from('product_media').select('*').eq('product_id', existing.id);
    if (mediaErr) throw mediaErr;

    // Delete DB rows first; files are removed only after the product row is really gone,
    // so a failed delete never leaves a live product without its files.
    if (media?.length) {
      const { error } = await supabase.from('product_media').delete().eq('product_id', existing.id);
      if (error) throw error;
    }
    const { error } = await supabase.from('products').delete().eq('id', existing.id).eq('creator_id', req.user.id);
    if (error) {
      if (media?.length) await supabase.from('product_media').insert(media);
      throw error;
    }

    await removeObjects('addons', [existing.file_path]);
    await removeObjects('thumbnails', [
      thumbnailPathFromUrl(existing.thumbnail_url),
      ...(media || []).filter(m => m.media_type === 'image').map(m => thumbnailPathFromUrl(m.media_url))
    ]);
    productApiCache.clear();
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

    const { transRef } = await verifySlip(req.file, amount);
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
    const q = await quoteCart(req.user.id, productIds);
    res.json({ success: true, missing: q.missing, owned: q.owned, free: q.free, paid: q.paid, total: q.total });
  } catch (error) {
    sendError(res, error, 'Could not price the cart.');
  }
});

app.post('/api/verify-cart-payment', requireAuth, upload.single('slip'), async (req, res) => {
  let claimed = null;
  try {
    const productIds = normalizeProductIds(req.body.productIds);
    if (!productIds) return res.status(400).json({ success: false, message: 'Missing cart.' });

    const quote = await quoteCart(req.user.id, productIds);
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
    if (!req.file) return res.status(400).json({ success: false, message: 'Missing slip.' });

    const { transRef } = await verifySlip(req.file, quote.total);
    await claimSlip(transRef, req.user.id, 'cart', quote.total);
    claimed = transRef;

    await grantPurchases(quote.paid.map(item => ({
      user_id: req.user.id,
      product_id: item.id,
      trans_ref: transRef,
      amount_paid: item.price
    })));
    claimed = null;

    res.json({ success: true, message: 'Payment verified!', count: quote.paid.length, purchasedIds: [...alreadyOwned, ...quote.paid.map(p => String(p.id))] });
  } catch (error) {
    if (claimed && !error?.partial) await releaseSlip(claimed);
    sendError(res, error, 'Server verification error.');
  }
});

// ========== LIBRARY & DOWNLOADS ==========
app.get('/api/user/library', requireAuth, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('purchases')
      .select('created_at, products(id, name, thumbnail_url)')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    res.json(data);
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

app.post('/api/downloads', requireAuth, async (req, res) => {
  try {
    const { productId } = req.body;
    const { data: owned } = await supabase.from('purchases')
      .select('id').eq('user_id', req.user.id).eq('product_id', productId).maybeSingle();
    if (!owned) return res.status(403).json({ success: false, message: 'Purchase not found.' });

    const { data: product } = await supabase.from('products')
      .select('file_path, name').eq('id', productId).single();
    if (!product?.file_path) return res.status(404).json({ success: false, message: 'File missing.' });

    const { data: signed, error } = await supabase.storage
      .from('addons').createSignedUrl(product.file_path, 3600);
    if (error) throw error;

    res.json({ success: true, name: product.name, url: signed.signedUrl });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Error handler
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'Slip image is too large (max 4 MB).' });
    }
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err) return res.status(400).json({ success: false, message: err.message });
  next();
});

export default app;
