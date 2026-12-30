// Claude Code のクラウド環境からデプロイするためのもの。手元のPCでは `npm run deploy` を使う。
// 環境のプロキシが Authorization を書き換えるため、静的アセットのアップロード（一時トークンを使う）だけが通らない。
// そこで public/ の中身を Worker に同梱して送る。次に `npm run deploy` すれば、普通の静的アセット配信に戻る。
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
const files = {};
for (const f of readdirSync('public')) {
  if (!TYPES[extname(f)]) throw new Error('Content-Type が未定義: ' + f);
  files[f === 'index.html' ? '/' : '/' + f] = [TYPES[extname(f)], readFileSync('public/' + f, 'base64')];
}
mkdirSync('.wrangler/cloud', { recursive: true });
writeFileSync('.wrangler/cloud/entry.js', `import app from '../../src/worker.js';
export * from '../../src/worker.js';
const FILES = ${JSON.stringify(files)};
export default { fetch(req, env, ctx) {
  const path = new URL(req.url).pathname, f = Object.hasOwn(FILES, path) && FILES[path];
  if (!f) return path.startsWith('/api/') || path.startsWith('/s/') ? app.fetch(req, env, ctx) : new Response('Not Found', { status: 404 });
  return new Response(Uint8Array.from(atob(f[1]), c => c.charCodeAt(0)), { headers: { 'content-type': f[0], 'cache-control': 'public, max-age=' + (path === '/' ? 0 : 3600) } });
} };
`);
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'));
delete config.assets; delete config.$schema;
config.main = 'entry.js';
writeFileSync('.wrangler/cloud/wrangler.json', JSON.stringify(config));
execFileSync('npx', ['wrangler', 'deploy', '--config', '.wrangler/cloud/wrangler.json', ...process.argv.slice(2)],
  { stdio: 'inherit', env: { CLOUDFLARE_API_TOKEN: 'proxy-injected', ...process.env } });
