// ゲーム本体の描画関数を使って画像を描くための土台。fn はブラウザの中で動く
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function draw(fn) {
  const b = await chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
    const html = readFileSync('public/index.html', 'utf8').replace('initBadges();uid=', 'window.__draw={brazier,mochi,mess,rr,ranks:RANKS,hues:HUES,candy:candyLand,L:()=>L,wave:()=>L.wave,setC:v=>{c=v},setClock:v=>{clock=v}};initBadges();uid=');
    await p.route('http://ogp.test/**', r => r.request().url().endsWith('/') ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' })
      : r.request().url().endsWith('qr.js') ? r.fulfill({ body: '', contentType: 'text/javascript' }) : r.fulfill({ status: 404 }));
    await p.goto('http://ogp.test/');
    await p.evaluate(() => document.fonts.load('100px "Dela Gothic One"', 'ドパモード七輪生焼け見習い番餅奉行名人の神勝ち負引分オンライン対戦0123456789,点！…'));
    return await p.evaluate(fn);
  } finally { await b.close(); }
}
