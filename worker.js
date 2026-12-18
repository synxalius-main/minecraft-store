// Cloudflare Worker entry.
// Static pages/files from ./public are packed into the bundle (scripts/gen-assets.mjs) and served here
// with Vercel-style clean URLs; everything else (/api/*, /p/*) runs the same Express app through
// Cloudflare's Node HTTP server support.
import { httpServerHandler } from 'cloudflare:node';
import app, { meetingTick } from './api/index.js';
import ASSETS from './.assets.gen.js';
import { securityHeaders } from './api/security.js';

app.listen(8080);
const node = httpServerHandler({ port: 8080 });

const files = new Map();
const bytes = (path) => {
  if (!files.has(path)) files.set(path, Uint8Array.from(atob(ASSETS[path].b64), (c) => c.charCodeAt(0)));
  return files.get(path);
};

function lookup(pathname) {
  if (pathname.endsWith('/')) pathname += 'index';
  if (ASSETS[pathname]) return pathname;
  if (ASSETS[pathname + '.html']) return pathname + '.html';
  return null;
}

let SEC = null;

function serveStatic(request) {
  const url = new URL(request.url);
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { return null; }
  // Clean URLs: /apply.html -> /apply, /index -> /
  if (pathname.endsWith('.html') || pathname.endsWith('/index')) {
    const clean = pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
    if (lookup(clean)) return Response.redirect(new URL(clean + url.search, url).toString(), 308);
  }
  const key = lookup(pathname);
  if (!key) return null;
  const a = ASSETS[key];
  const headers = {
    ...SEC,
    'Content-Type': a.type,
    ETag: a.etag,
    'Cache-Control': 'public, max-age=0, must-revalidate',
  };
  if (key === '/sw.js') headers['Service-Worker-Allowed'] = '/';
  if ((request.headers.get('If-None-Match') || '').split(/\s*,\s*/).includes(a.etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(request.method === 'HEAD' ? null : bytes(key), { headers });
}

export default {
  async fetch(request, env, ctx) {
    SEC ||= securityHeaders({ SUPABASE_URL: env.SUPABASE_URL || process.env.SUPABASE_URL, PROXVOICE_URL: env.PROXVOICE_URL || process.env.PROXVOICE_URL });
    const { pathname } = new URL(request.url);
    if ((request.method === 'GET' || request.method === 'HEAD') && !pathname.startsWith('/api/') && !pathname.startsWith('/p/')) {
      const res = serveStatic(request);
      if (res) return res;
    }
    return node.fetch(request, env, ctx);
  },
  // Every minute: meeting reminders (10 min before), automatic start at the set time, auto-end of forgotten meetings.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(meetingTick().catch(e => console.error('meeting tick:', e.message)));
  },
};
