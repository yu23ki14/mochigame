// シェア用の画像を src/share/ に書き出す。Playwright と Python の Pillow が要る: node scripts/share.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { draw } from './draw.mjs';
const out = await draw(() => {
  const d = window.__draw, W = 1200, H = 630, GH = 130, INK = '#6e130b', FONT = '"Dela Gothic One"', res = {};
  const make = (name, head, sub, cast, solo) => {
    const k = document.createElement('canvas'); k.width = W; k.height = H + (solo ? GH : 0);
    const g = k.getContext('2d'); d.setC(g); d.setClock(1.2);
    g.fillStyle = d.wave(); g.fillRect(0, 0, W, H);
    const s = 226, gx = W / 2 - 3 * s, gy = 440;
    d.brazier(gx, gy, 6 * s, s * .92, s, [1.2, 1.5, 1.3, 1.6, 1.4, 1.2], i => [gx + (i + .5) * s, gy + s * .46]);
    for (const [x, y, z, o] of cast) o.mess ? d.mess(g, x, y, z, { st: o.mess, scr: 0, id: x }) : d.mochi(g, x, y, z, { a: .6, b: .6, p: 0, id: .4, ...o });
    g.textAlign = 'center'; g.lineJoin = 'round';
    const text = (t, y, z, col) => { g.font = `${z}px ${FONT}`; g.lineWidth = z * .2; g.strokeStyle = g.fillStyle = INK; g.strokeText(t, W / 2, y); g.strokeText(t, W / 2, y + z * .05); g.fillStyle = col; g.fillText(t, W / 2, y); };
    let glyphs = null;
    if (solo) {
      text(sub, 66, 40, '#ffd166'); text(head, 190, 104, '#fff8ea');
      // 点数の帯。ここだけサーバーが数字を差し込むので、行の範囲 225〜355 には無地の札と背景だけを置く
      g.fillStyle = INK; d.rr(g, 290, 225, 620, GH, 34); g.fill();
      g.fillStyle = INK; g.fillRect(0, H, W, GH); g.textAlign = 'left'; g.fillStyle = '#ffd166'; g.font = `104px ${FONT}`; glyphs = {}; let x = 0;
      for (const ch of '0123456789,点') { if (ch === '点') g.font = `68px ${FONT}`; const w = Math.ceil(g.measureText(ch).width) + 2; g.fillText(ch, x + 1, H + 102); glyphs[ch] = [x, w]; x += w; }
      if (x > W) throw Error('数字が入りきらない ' + x);
    } else { text(sub, 92, 50, '#ffd166'); text(head, 290, 176, '#fff8ea'); }
    res[name] = { png: k.toDataURL('image/png').split(',')[1], glyphs };
  };
  const F = { mood: 'flat', a: .5, b: .55 }, J = { p: .62, mood: 'happy' }, B = { p: 1, mood: 'happy' }, G = { p: .75, mood: 'happy', gold: true };
  const row = (a, b, c, b2, a2) => [[110, 540, 200, a], [1090, 540, 200, a2], [320, 548, 225, b], [880, 548, 225, b2], [600, 552, 250, c]];
  const casts = [row(F, F, F, F, { mess: 'burnt' }), row(F, F, J, F, F), row(F, J, J, J, F), row(J, B, B, B, J), row(G, G, { ...G, p: 1 }, G, G)];
  d.ranks.forEach((r, i) => make('rank' + i, r[1], 'ぷくっと七輪', casts[i], true));
  make('win', '勝ち！', 'ぷくっと七輪 オンライン対戦', row(J, B, { ...G, p: 1 }, B, J));
  make('lose', '負け…', 'ぷくっと七輪 オンライン対戦', row(F, { mess: 'burnt' }, F, { mess: 'burst' }, F));
  make('draw', '引き分け', 'ぷくっと七輪 オンライン対戦', row(F, J, J, J, F));
  return res;
});
mkdirSync('.wrangler/share', { recursive: true });
writeFileSync('.wrangler/share/in.json', JSON.stringify(out));
execFileSync('python3', ['scripts/share_pack.py'], { stdio: 'inherit' });
