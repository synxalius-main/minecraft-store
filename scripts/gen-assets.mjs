// Packs ./public into a module the Worker serves directly (no separate asset upload step).
// Run automatically by wrangler (build.command). Output: .assets.gen.js (git-ignored).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative, extname } from 'node:path';

const ROOT = new URL('../public/', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.webp': 'image/webp',
};
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const out = {};
for (const f of walk(ROOT)) {
  const buf = readFileSync(f);
  out['/' + relative(ROOT, f).split('\\').join('/')] = {
    type: TYPES[extname(f).toLowerCase()] || 'application/octet-stream',
    etag: '"' + createHash('sha1').update(buf).digest('hex').slice(0, 20) + '"',
    b64: buf.toString('base64'),
  };
}
writeFileSync(new URL('../.assets.gen.js', import.meta.url), 'export default ' + JSON.stringify(out) + ';\n');
console.log(`packed ${Object.keys(out).length} files`);
