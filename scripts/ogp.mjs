// OGP画像を、ゲーム本体の描画を使って public/ogp.png に書き出す。Playwright が要る: node scripts/ogp.mjs
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1200, height: 800 } });
const html = readFileSync('public/index.html', 'utf8').replace('initBadges();uid=', 'window.__draw=f=>f({brazier,mochi,wave:()=>L.wave,setC:v=>{c=v},setClock:v=>{clock=v}});initBadges();uid=');
await p.route('http://ogp.test/**', r => r.request().url().endsWith('/') ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
  : r.request().url().endsWith('qr.js') ? r.fulfill({ body: '', contentType: 'text/javascript' }) : r.fulfill({ status: 404 }));
await p.goto('http://ogp.test/');
const url = await p.evaluate(async () => {
  await document.fonts.load('100px "Dela Gothic One"', 'ぷくっと七輪');
  return window.__draw(d => {
    const W = 1200, H = 630, k = document.createElement('canvas'); k.width = W; k.height = H;
    const g = k.getContext('2d'); d.setC(g); d.setClock(1.2);
    g.fillStyle = d.wave(); g.fillRect(0, 0, W, H);
    const s = 226, gx = W / 2 - 3 * s, gy = 348;
    d.brazier(gx, gy, 6 * s, s * .92, s, [1.2, 1.5, 1.3, 1.6, 1.4, 1.2], i => [gx + (i + .5) * s, gy + s * .46]);
    const m = (x, y, z, o) => d.mochi(g, x, y, z, { a: .6, b: .6, p: 0, id: .4, ...o });
    m(118, 462, 235, { mood: 'flat', a: .5, b: .55 });
    m(1082, 462, 235, { mood: 'flat', a: .5, b: .55 });
    m(338, 474, 262, { p: .62, mood: 'happy' });
    m(862, 474, 262, { p: .62, mood: 'happy', gold: true });
    m(600, 482, 345, { p: 1.0, mood: 'happy' });
    g.font = '158px "Dela Gothic One"'; g.textAlign = 'center'; g.lineJoin = 'round';
    g.lineWidth = 30; g.strokeStyle = g.fillStyle = '#6e130b'; g.strokeText('ぷくっと七輪', W / 2, 190); g.fillText('ぷくっと七輪', W / 2, 198); g.strokeText('ぷくっと七輪', W / 2, 198);
    g.fillStyle = '#fff8ea'; g.fillText('ぷくっと七輪', W / 2, 190);
    return k.toDataURL('image/png');
  });
});
writeFileSync('public/ogp.png', Buffer.from(url.split(',')[1], 'base64'));
await b.close();
