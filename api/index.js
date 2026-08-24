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

const sanitizeFilename = (name) => name.replace(/[^a-zA-Z0-9.\-_]+/g, '_');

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

app.post('/api/creator/products/:id/media', requireOwner, upload.array('previews', 5), async (req, res) => {
  try {
    const productId = req.params.id;
    const { data: product } = await supabase
      .from('products').select('id, creator_id').eq('id', productId).single();
    if (!product || product.creator_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your product' });
    }

    const files = req.files || [];
    const youtubeUrls = req.body.youtube_urls
      ? (typeof req.body.youtube_urls === 'string' ? JSON.parse(req.body.youtube_urls) : req.body.youtube_urls)
      : [];

    const totalBytes = files.reduce((s, f) => s + f.size, 0);
    if (totalBytes > 4 * 1024 * 1024) {
      return res.status(400).json({ success: false, message: 'Images too large. Keep total under 4MB.' });
    }

    const { count } = await supabase
      .from('product_media')
      .select('id', { count: 'exact', head: true })
      .eq('product_id', productId);

    const totalNew = files.length + youtubeUrls.length;
    if ((count || 0) + totalNew > 8) {
      return res.status(400).json({ success: false, message: 'Max 8 preview items per product' });
    }

    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const skipped = files.filter(f => !allowed.includes(f.mimetype)).length;

    const inserts = [];
    let sortBase = (count || 0);

    for (const file of files) {
      if (!allowed.includes(file.mimetype)) continue;
      const ext = file.originalname.split('.').pop().toLowerCase();
      const fileName = `previews/${productId}/${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('thumbnails')
        .upload(fileName, file.buffer, { contentType: file.mimetype });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('thumbnails').getPublicUrl(fileName);
      inserts.push({ product_id: productId, media_url: pub.publicUrl, media_type: 'image', sort_order: sortBase++ });
    }

    for (const url of youtubeUrls) {
      const videoId = extractYouTubeId(url);
      if (!videoId) continue;
      inserts.push({ product_id: productId, media_url: `https://www.youtube.com/embed/${videoId}`, media_type: 'video', sort_order: sortBase++ });
    }

    if (inserts.length > 0) {
      const { error } = await supabase.from('product_media').insert(inserts);
      if (error) throw error;
    }

    res.json({ success: true, added: inserts.length, skipped });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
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

    if (media.media_type === 'image' && media.media_url.includes('/previews/')) {
      const p = media.media_url.split('/thumbnails/')[1];
      if (p) await supabase.storage.from('thumbnails').remove([decodeURIComponent(p)]);
    }

    const { error } = await supabase.from('product_media').delete().eq('id', req.params.mediaId);
    if (error) throw error;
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

app.post('/api/creator/products', requireOwner, upload.fields([
  { name: 'productFile', maxCount: 1 },
  { name: 'thumbnail', maxCount: 1 }
]), async (req, res) => {
  try {
    const { name, description, price } = req.body;
    const productFile = req.files?.productFile?.[0];
    const thumbnailFile = req.files?.thumbnail?.[0];

    if (!name || price === undefined || price === '') {
      return res.status(400).json({ success: false, message: 'Name and price are required.' });
    }
    if (!productFile) {
      return res.status(400).json({ success: false, message: 'Addon file is required.' });
    }

    const allowed = ['.mcaddon', '.mcpack', '.mcworld', '.zip'];
    const ext = path.extname(productFile.originalname || '').toLowerCase();
    if (!allowed.includes(ext)) {
      return res.status(400).json({ success: false, message: `Invalid file type "${ext}".` });
    }

    if (thumbnailFile && !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(thumbnailFile.mimetype)) {
      return res.status(400).json({ success: false, message: 'Thumbnail must be an image.' });
    }

    const addonFileName = `${req.user.id}/${Date.now()}-${sanitizeFilename(productFile.originalname)}`;
    const { error: fileErr } = await supabase.storage
      .from('addons')
      .upload(addonFileName, productFile.buffer, { contentType: productFile.mimetype || 'application/octet-stream' });
    if (fileErr) throw new Error('Failed to upload addon: ' + fileErr.message);

    let thumbnailUrl = '';
    if (thumbnailFile) {
      const thumbName = `thumbnails/${Date.now()}-${sanitizeFilename(thumbnailFile.originalname)}`;
      const { error: thumbErr } = await supabase.storage
        .from('thumbnails')
        .upload(thumbName, thumbnailFile.buffer, { contentType: thumbnailFile.mimetype });
      if (!thumbErr) {
        thumbnailUrl = supabase.storage.from('thumbnails').getPublicUrl(thumbName).data.publicUrl;
      }
    }

    const { data, error } = await supabase.from('products').insert([{
      creator_id: req.user.id,
      name: name.trim(),
      description: (description || '').trim(),
      price: parseFloat(price),
      category: (req.body.category || 'Addons').trim(),
      thumbnail_url: thumbnailUrl,
      file_path: addonFileName
    }]).select('id, name, description, price, thumbnail_url');
    if (error) throw error;
    res.json({ success: true, product: data[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'Server error.' });
  }
});

app.put('/api/creator/products/:id', requireOwner, upload.fields([
  { name: 'productFile', maxCount: 1 },
  { name: 'thumbnail', maxCount: 1 }
]), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description, price } = req.body;
    const productFile = req.files?.productFile?.[0];
    const thumbnailFile = req.files?.thumbnail?.[0];

    const { data: existing, error: findErr } = await supabase
      .from('products').select('*').eq('id', id).eq('creator_id', req.user.id).single();
    if (findErr || !existing) return res.status(403).json({ success: false, message: 'Not your product.' });

    const updates = {
      name: name ? name.trim() : existing.name,
      description: description !== undefined ? description.trim() : existing.description,
      price: price !== undefined ? parseFloat(price) : existing.price,
      category: req.body.category ? req.body.category.trim() : existing.category
    };

    if (productFile) {
      const allowed = ['.mcaddon', '.mcpack', '.mcworld', '.zip'];
      const ext = path.extname(productFile.originalname || '').toLowerCase();
      if (!allowed.includes(ext)) return res.status(400).json({ success: false, message: 'Invalid file type' });
      if (existing.file_path) await supabase.storage.from('addons').remove([existing.file_path]);
      const addonFileName = `${req.user.id}/${Date.now()}-${sanitizeFilename(productFile.originalname)}`;
      const { error } = await supabase.storage.from('addons').upload(addonFileName, productFile.buffer, { contentType: productFile.mimetype });
      if (error) throw error;
      updates.file_path = addonFileName;
    }

    if (thumbnailFile) {
      const thumbName = `thumbnails/${Date.now()}-${sanitizeFilename(thumbnailFile.originalname)}`;
      await supabase.storage.from('thumbnails').upload(thumbName, thumbnailFile.buffer, { contentType: thumbnailFile.mimetype });
      updates.thumbnail_url = supabase.storage.from('thumbnails').getPublicUrl(thumbName).data.publicUrl;
    }

    const { data, error } = await supabase.from('products').update(updates).eq('id', id).select('id, name, description, price, thumbnail_url');
    if (error) throw error;
    res.json({ success: true, product: data[0] });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
    const { data: existing } = await supabase.from('products').select('file_path').eq('id', req.params.id).eq('creator_id', req.user.id).single();
    if (existing?.file_path) await supabase.storage.from('addons').remove([existing.file_path]);
    const { error } = await supabase.from('products').delete().eq('id', req.params.id).eq('creator_id', req.user.id);
    if (error) throw error;
    res.json({ success: true, message: 'Product deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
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
  try {
    const amount = Math.round(Number(req.body.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount < 1 || amount > 100000 || !req.file) return res.status(400).json({success:false,message:'Invalid top-up request.'});
    if (!req.file.mimetype?.startsWith('image/')) return res.status(400).json({success:false,message:'Top-up slip must be an image.'});
    if (req.file.size > 8 * 1024 * 1024) return res.status(413).json({success:false,message:'Slip image is too large (8 MB maximum).'});
    const branchId=process.env.SLIPOK_BRANCH_ID, apiKey=process.env.SLIPOK_API_KEY;
    if (!branchId || !apiKey) return res.status(503).json({success:false,message:'PromptPay verification is not configured.'});
    const formData=new FormData(); formData.append('files',new Blob([req.file.buffer],{type:req.file.mimetype}),'wallet-topup.jpg'); formData.append('log','true'); formData.append('amount',amount.toFixed(2));
    const response=await fetch(`https://api.slipok.com/api/line/apikey/${branchId}`,{method:'POST',headers:{'x-authorization':apiKey},body:formData});
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.success||!result.data) return res.status(400).json({success:false,message:result?.message||'Slip verification failed.'});
    const detected=Number(result.data.amount); if(Math.abs(detected-amount)>0.01) return res.status(400).json({success:false,message:'Top-up amount mismatch.'});
    const transRef=String(result.data.transRef||'').trim();
    if (!transRef) return res.status(400).json({success:false,message:'Could not identify the transfer reference. Please try another slip.'});
    const { data, error } = await supabase.rpc('wallet_credit_topup',{p_user_id:req.user.id,p_amount:amount,p_trans_ref:transRef});
    if(error) throw error;
    res.json({success:true,balance:Number(data?.balance ?? data ?? 0)});
  } catch(error) { res.status(500).json({success:false,message:error.message||'Wallet top-up failed.'}); }
});

app.post('/api/wallet/pay', requireAuth, async (req,res)=>{
  try {
    const productIds=Array.isArray(req.body.productIds)?req.body.productIds:[]; if(!productIds.length) return res.status(400).json({success:false,message:'Cart is empty.'});
    const { data, error }=await supabase.rpc('wallet_pay_for_products',{p_user_id:req.user.id,p_product_ids:productIds});
    if(error) throw error;
    if(!data?.success) return res.status(400).json(data||{success:false,message:'Wallet payment failed.'});
    res.json({ ...data, purchasedIds: productIds });
  } catch(error) { res.status(500).json({success:false,message:error.message||'Wallet payment failed.'}); }
});

// ========== PAYMENT ==========
app.post('/api/verify-cart-payment', requireAuth, upload.single('slip'), async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ success: false, message: 'Login required to checkout.' });

    const productIds = JSON.parse(req.body.productIds || '[]');
    if (!productIds.length || !req.file) return res.status(400).json({ success: false, message: 'Missing cart or slip.' });

    const { data: cartItems, error: dbErr } = await supabase.from('products').select('*').in('id', productIds);
    if (dbErr || !cartItems.length) return res.status(400).json({ success: false, message: 'Invalid cart items.' });

    const totalPrice = cartItems.reduce((sum, item) => sum + parseFloat(item.price), 0);
    const branchId = process.env.SLIPOK_BRANCH_ID;
    const apiKey = process.env.SLIPOK_API_KEY;

    const formData = new FormData();
    formData.append('files', new Blob([req.file.buffer], { type: req.file.mimetype }), 'slip.jpg');
    formData.append('log', 'true');
    formData.append('amount', totalPrice.toFixed(2));

    const response = await fetch(`https://api.slipok.com/api/line/apikey/${branchId}`, {
      method: 'POST', headers: { 'x-authorization': apiKey }, body: formData
    });
    const result = await response.json().catch(() => null);

    if (!response.ok || !result?.success || !result.data) {
      return res.status(400).json({ success: false, message: result?.message || 'Slip verification failed.' });
    }

    const detectedAmount = parseFloat(result.data.amount);
    if (Math.abs(detectedAmount - totalPrice) > 0.01) {
      return res.status(400).json({ success: false, message: 'Payment amount mismatch.' });
    }

    const purchases = cartItems.map(item => ({
      user_id: req.user.id,
      product_id: item.id,
      trans_ref: result.data.transRef,
      amount_paid: item.price
    }));

    const { error: insErr } = await supabase.from('purchases').insert(purchases);
    if (insErr) throw new Error('Database error saving purchase: ' + insErr.message);

    res.json({ success: true, message: 'Payment verified!', count: cartItems.length });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server verification error.' });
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
      return res.status(400).json({ success: false, message: 'File too large (max 4MB for Vercel)' });
    }
    return res.status(400).json({ success: false, message: err.message });
  }
  if (err) return res.status(400).json({ success: false, message: err.message });
  next();
});

export default app;
