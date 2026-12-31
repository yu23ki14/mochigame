// OGP画像 public/ogp.png を書き出す。Playwright が要る: node scripts/ogp.mjs
import { writeFileSync } from 'node:fs';
import { draw } from './draw.mjs';
const url = await draw(() => {
  const d = window.__draw, W = 1200, H = 630, k = document.createElement('canvas'); k.width = W; k.height = H;
  const g = k.getContext('2d'); d.setC(g); d.setClock(1.2);
  Object.assign(d.L(), { W, H, s: 200 }); d.candy(W / 2, 400, 900);
  const s = 226, gx = W / 2 - 3 * s, gy = 348;
  d.brazier(gx, gy, 6 * s, s * .92, s, [1.2, 1.5, 1.3, 1.6, 1.4, 1.2], i => [gx + (i + .5) * s, gy + s * .46]);
  const m = (x, y, z, o) => d.mochi(g, x, y, z, { a: .6, b: .6, p: 0, id: .4, ...o });
  m(118, 462, 235, { p: .5, mood: 'happy', hue: d.hues[1] });
  m(1082, 462, 235, { p: .5, mood: 'happy', hue: d.hues[2] });
  m(338, 474, 262, { p: .7, mood: 'happy', hue: d.hues[0] });
  m(862, 474, 262, { p: .62, mood: 'happy', gold: true });
  m(600, 482, 345, { p: 1.0, mood: 'happy' });
  g.font = '230px "Dela Gothic One"'; g.textAlign = 'center'; g.lineJoin = 'round';
  g.lineWidth = 40; g.strokeStyle = g.fillStyle = '#6e130b'; g.strokeText('ドパ餅', W / 2, 232); g.fillText('ドパ餅', W / 2, 242); g.strokeText('ドパ餅', W / 2, 242);
  g.fillStyle = '#fff8ea'; g.fillText('ドパ餅', W / 2, 232);
  return k.toDataURL('image/png');
});
writeFileSync('public/ogp.png', Buffer.from(url.split(',')[1], 'base64'));
