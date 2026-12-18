// Security headers shared by the Express app (API and /p/* pages) and the Worker's static file responses.
// The pages use inline <script> blocks, so script-src keeps 'unsafe-inline'; every other kind of
// resource is limited to this site plus the few outside hosts the pages really use.

const origin = (v) => {
  try { const u = new URL(String(v || '').trim()); return /^https?:$/.test(u.protocol) ? u.origin : ''; } catch { return ''; }
};

export function securityHeaders(env = {}) {
  const supa = origin(env.SUPABASE_URL);
  const voice = origin(env.PROXVOICE_URL);
  const wss = (o) => (o ? o.replace(/^http/, 'ws') : '');
  const list = (...xs) => [...new Set(xs.filter(Boolean))].join(' ');
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    `connect-src ${list("'self'", 'https://*.supabase.co', 'wss://*.supabase.co', supa, wss(supa), voice, wss(voice))}`,
    `frame-src ${list("'self'", voice, 'https://www.youtube.com', 'https://www.youtube-nocookie.com')}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    'upgrade-insecure-requests',
  ].join('; ');
  return {
    'Content-Security-Policy': csp,
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': `camera=(), geolocation=(), payment=(), usb=(), microphone=(self${voice ? ` "${voice}"` : ''})`,
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'X-Permitted-Cross-Domain-Policies': 'none',
  };
}

// Best-effort per-IP request limiter. Memory is per Worker isolate, so this only slows down a single
// client hammering one instance; it is not a hard global limit.
export function rateLimiter({ windowMs = 60_000, limits = { read: 300, write: 90 } } = {}) {
  const hits = new Map();
  let sweep = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - sweep > windowMs) {
      for (const [k, v] of hits) if (now - v.start > windowMs) hits.delete(k);
      sweep = now;
    }
    const ip = String(req.headers['cf-connecting-ip'] || req.socket?.remoteAddress || 'unknown');
    const kind = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS' ? 'read' : 'write';
    const key = kind + '|' + ip;
    let e = hits.get(key);
    if (!e || now - e.start > windowMs) { e = { start: now, n: 0 }; hits.set(key, e); }
    e.n++;
    if (hits.size > 50_000) hits.clear();
    if (e.n > limits[kind]) {
      res.set('Retry-After', String(Math.ceil((e.start + windowMs - now) / 1000)));
      return res.status(429).json({ success: false, message: 'คำขอถี่เกินไป ลองใหม่อีกครู่' });
    }
    next();
  };
}

// Text for a PostgREST ilike filter inside .or(): keep letters, numbers, spaces and a few
// punctuation marks only, so the value can never change the filter's structure.
export function searchText(q, max = 80) {
  return String(q || '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}\p{M}\s\-'.]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}
