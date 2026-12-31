// Instagramリール用の「ドパモード」の中身。書き出しは promo.mjs reel。画面の上250・下450・左60・右120pxはアプリに隠れるので、大事なものは x30〜480 y125〜735（540×960で）に置く
export const SEC = 12.6;
export function reel(FPS, SEC, { ease, pop, hand, wipe, chord, serve }) {
  const INK = '#6e130b', CREAM = '#fff8ea', GOLD = '#ffd166', S = 130, GX = 70, GY = 245, realDraw = draw, sky = candyLand, wave = L.wave;
  const TWO = 4.35, SECOND = 5.4, END = 9.85, LOOP = SEC - .4, STOPS_AT = [{ t: .85, h: 'R', i: 3, d: .42 }, { t: 6.75, h: 'L', i: 2, d: .5 }]; // 両手になる時刻、2つ目の爆弾を置きはじめる時刻、しめ、くり返しの準備、指がぴたっと止まるところ
  let now, vt, taps, plan = [], off, prev, stops, shownPt, best, lit, bombAt, boomAt;
  const HUD = window.__hud = { x: 285, y: 702 };

  /* 画角。はじめは見出しを大きく出すため少し下げ、得点は隠しておく。dy はくり返しのつなぎで下からせり上がるぶん */
  function camera(t, dy = 0) {
    const k = 1 - ease((t - 1.72) / .35), gy = GY + 48 * k + dy, s = S;
    HUD.y = 702 + 280 * k + dy;
    L = { W: 540, H: 960, s, cols: 2, rows: 3, gx: GX, gy, gw: 2 * s, gh: 3 * s, px: 424, py: gy + 345, wave, at: i => [GX + (i % 2 + .5) * s, gy + ((i / 2 | 0) + .5) * s] };
  }

  /* 手。「取る、すぐ同じところに置く」をくり返す。途中から両手で、左手は左の列、右手は右の列。爆弾がいつ出るかだけ仕込み、出てよい条件・無事な時間・消えるまでは本物のまま */
  const ROUND = { one: [4, 2, 0, 1, 3, 5], L: [0, 2, 4], R: [5, 3, 1] }, ev = (h, i, o) => { const e = { t: vt, h, i, ...o }; taps.push(e); prev[h] = e; return e; };
  function place(i, black) { // 餅を置くときの3つ目の乱数が、爆弾になるかどうか
    if (black && bombRate() <= 0) throw Error('いまは爆弾が出ない決まり');
    const r = Math.random; let k = 0; Math.random = () => ++k === 3 ? black ? 0 : .99 : r(); try { tap(i); } finally { Math.random = r; }
    if (!!G.slots[i]?.bomb !== black) throw Error('乱数の使い方が変わった。place() を直す');
  }
  function hands(t) {
    if (!G.dopa) return;
    for (const h of t < TWO ? ['R'] : ['R', 'L']) {
      if (t < off[h] - 1e-6) continue;
      const p = prev[h], beat = t < TWO ? .15 : .2, st = stops[0];
      if (p?.take && !G.slots[p.i]) { const black = p.i === 2 && t >= SECOND && !bombAt; ev(h, p.i); place(p.i, black); if (black) bombAt = t; off[h] = t + beat; continue; }
      if (bombAt && h === 'L' && G.slots[2]?.age >= 2) { ev(h, 2, { boom: true }); boomAt = t; tap(2); return; }
      if (st && st.h === h && t >= st.t && G.slots[st.i]?.bomb) { ev(h, st.i, { d: st.d }); stops.shift(); off[h] = t + st.d + beat; continue; }
      const list = ROUND[t < TWO ? 'one' : h], from = list.indexOf(p?.i);
      for (let k = 1; k <= list.length; k++) { const i = list[(from + k) % list.length], s = G.slots[i]; if (!s) { ev(h, i); place(i, false); off[h] = t + beat; break; } if (s.st === 'cook' && s.p > s.lim - .35) { ev(h, i, { take: true }); tap(i); off[h] = t + beat; break; } }
    }
  }
  /* はじまり：ドパモードのまっ最中。右のまん中に、出たばかりの爆弾がある */
  function first() {
    const g = fresh('play'); Object.assign(g, { t: 34, score: 8240, streak: 5, run: 5, fever: 9.4, dopa: true, dopas: 1, ext: 5, told: true, plate: 9, best: 8, ok: 8, heat: [1, 1.3, 1, 1.6, .85, .7], goal: [1, 1.3, 1, 1.6, .85, .7] });
    g.slots = [3, 0, 4, 2, 1, 3].map((h, i) => i === 3 ? { ...bomb(), age: .3, p: BEST, drop: 0, id: .5 } : { ...puffed(0), p: BEST, drop: 0, id: i / 6, hue: HUES[h] }); return g;
  }
  function reset() {
    window.__seed = 9; now = 0; last = 0; vt = 0; clock = 0; taps = []; prev = {}; off = { R: .1, L: TWO }; stops = [...STOPS_AT]; shownPt = 8240; lit = -9; bombAt = boomAt = 0; parts = []; pops = []; fly = []; G = first(); best = G.best;
  }

  /* 上にのせるもの */
  const spot = (i, left) => { const [x, y] = L.at(i); return [x + L.s * .1 * (left ? -1 : 1), y + L.s * .1]; };
  function finger(t, h) {
    const left = h === 'L', mine = plan.filter(p => p.h === h), a = mine.filter(p => p.t <= t + 1e-6).at(-1), b = mine.find(p => p.t > t + 1e-6); if (!a && (!b || t < b.t - .45 && left)) return;
    for (const p of mine) { const u = (t - p.t) / .38; if (u >= 0 && u < 1 && !p.d) { const [x, y] = spot(p.i, left); c.globalAlpha = 1 - u; c.strokeStyle = '#fff'; c.lineWidth = 9 * (1 - u) + 1; c.beginPath(); c.arc(x, y, 14 + L.s * .42 * Math.sqrt(u), 0, 7); c.stroke(); c.globalAlpha = 1; } }
    const from = a ? spot(a.i, left) : spot(b.i, left).map((v, k) => v + (left ? [-150, 260] : [16, 8])[k]), to = b ? spot(b.i, left) : from, t0 = a ? a.t + (a.d || .04) : 0, span = b ? Math.min(b.t - t0, a ? .24 : .45) : 1, e = b ? ease((t - b.t + span) / span) : 0;
    const press = Math.max(0, ...[a, b].map(p => p && !p.d ? 1 - Math.abs(t - p.t - .02) / .07 : 0)), held = a?.d && t < t0; let x = from[0] + (to[0] - from[0]) * e, y = from[1] + (to[1] - from[1]) * e + (1 - press) * 12;
    if (held) x += Math.sin(t * 75) * 3.5; // 爆弾の上でぴたっと止まって震える
    if (boomAt && t > boomAt) { const u = t - boomAt, d = left ? -1 : 1; x += d * 34 * ease(u / .12) + Math.sin(t * 60) * 5 * Math.max(0, 1 - u / .9); y += 46 * ease(u / .12) + 640 * ease((u - .75) / .6); }
    hand(x, y, press, left);
    if (held) big('ピタッ！', left ? 150 : 268, L.at(a.i)[1] + 82, 46 * pop(t - a.t + .05), CREAM, 200);
  }
  const HEADS = [[-1, 1.85, '黒い餅だけは、\n押すな。'], [2.3, 4.15, 'ほかは、連打！'], [4.2, 5.75, 'ぜんぶ極上！得点3倍！'], [5.8, 7.83, '押すなよ、押すなよ…'], [8.62, 9.83, '…押しちゃった。']];
  function heading(t) {
    for (const [a, b, text] of HEADS) if (t >= a && t < b) { const q = pop(t - a + .05); c.globalAlpha = clamp((b - t) * 8, 0, 1);
      if (text.includes('\n')) text.split('\n').forEach((w, k) => big(w, 255, 185 + k * 69, 62, k ? '#ff6a4a' : CREAM, 440)); else big(text, 255, 165, 50 * q, CREAM, 440 * Math.min(1, q)); c.globalAlpha = 1; }
  }
  function numbers(t) {
    big((Math.round(shownPt / 10) * 10).toLocaleString() + '点', 152, HUD.y + 26, 40 + (shownPt < G.score ? 4 : 0), GOLD, 236);
    const u = clamp(1 - (t - lit) / .25, 0, 1), y = L.gy; big('のこり', 426, y + 36, 20, CREAM); big(String(Math.ceil(G.t)), 426, y + 86, 40 * (1 + .35 * u), u ? GOLD : CREAM);
  }

  /* しめ。最後の0.4秒で、はじめの1コマと同じ絵にもどす。背景は1600秒でほぼひと回りするので、時計をそこに合わせる */
  const bob = (x, y, s, q, o) => { if (q > 0) { const m = { a: .6, b: .6, id: .4, mood: 'happy', ...o }, Y = y + Math.sin(clock * 5 + x) * 4; mochi(c, x, Y, s * q, m); if (m.bomb) fuse(x, Y - s * q * .03, s * q, m); } };
  const black = o => ({ ...bomb(), age: .6, p: BEST, drop: 0, ...o });
  function crew(y, z, at) { // 色つきの餅のまん中に、爆弾が1つまじっている。赤い光で顔が隠れないよう、光は先に敷く
    glow(255, y + 26 * z, 300 * z * at(.08), black());
    [[-172, -52, 150, 1, .16], [172, -52, 150, 2, .2], [-100, 0, 172, 0, .24], [100, 0, 172, 3, .28]].forEach(([x, dy, s, h, d]) => bob(255 + x * z, y + dy * z, s * z, at(d), { p: .9, hue: HUES[h] })); bob(255, y + 26 * z, 215 * z, at(.08), black());
  }
  function ending(t) {
    const u = t - END, out = 1 - ease((t - LOOP) / .16), at = d => pop(u - d) * out; clock = 1600 - (SEC - t);
    const v = 1 - ease((t - LOOP - .08) / (SEC - LOOP - .08)); candyLand = () => sky(200 + 55 * v, 488 - 18 * v, 1150); candyLand(); specks(L.at, 150); crew(418, .95, at);
    const word = (text, y, z, col, d) => { const q = at(d); if (q > .02) big(text, 255, y, z * q, col, 440 * Math.min(1, q)); };
    word('ドパ餅', 262, 138, CREAM, .02); word('無料・ブラウザですぐ遊べる', 552, 36, CREAM, .2);
    const q = Math.min(1.03, at(.34)); if (q > .02) { c.save(); c.translate(255, 612); c.scale(q, q); c.fillStyle = INK; rr(c, -220, -35, 440, 78, 39); c.fill(); c.fillStyle = GOLD; rr(c, -220, -39, 440, 74, 37); c.fill(); c.fillStyle = INK; c.font = `41px ${POP}`; c.textAlign = 'center'; c.fillText('mochi.en-que.com', 0, 13); c.restore(); }
    word('プロフィールのリンクから', 694, 32, GOLD, .46);
    if (t > LOOP + .08) { const keep = [G, best, shownPt, parts]; G = first(); shownPt = G.score; parts = []; best = 0; lit = -9; const b0 = boomAt; boomAt = 0; camera(0, v * 760);
      realDraw(); candyLand = sky; finger(0, 'R'); numbers(0); c.save(); c.translate(0, -v * 330); heading(0); c.restore(); [G, best, shownPt, parts] = keep; boomAt = b0; }
  }

  function advance(n, show) {
    vt = n / FPS; const over = vt >= END;
    if (n === Math.ceil(END * FPS)) { G = first(); G.slots.fill(null); G.ban = null; pops = []; fly = []; parts = []; confetti(90); chord([0, 4, 7, 12, 16, 19, 24], .3, .05, .14); hiss(.5, .12); }
    if (over) { G.fever = 9; G.quake = G.flash = 0; } // しめの画面でも伴奏だけ続け、はじめに切れ目なくつなぐ
    camera(vt); if (!over) hands(vt);
    BG.k = ''; draw = show && !over ? realDraw : () => {}; now += 1000 / FPS; frame(now);
    shownPt += (G.score - shownPt) * .3; if (G.score - shownPt < 10) shownPt = G.score;
    if (G.best > best) { best = G.best; lit = vt; }
    if (!show) return;
    if (over) ending(vt); else { finger(vt, 'L'); finger(vt, 'R'); numbers(vt); heading(vt); }
    wipe(vt, END);
  }
  /* 表紙。一覧ではまん中の y120〜840 だけが見える */
  function cover() {
    reset(); camera(9); clock = .35; candyLand(270, 500, 1100); c.save(); c.translate(15, 0);
    big('黒い餅だけは、', 255, 200, 62, CREAM, 440); big('押すな。', 255, 296, 96, '#ff6a4a', 440); crew(520, 1.08, () => 1); big('ドパ餅', 255, 738, 96, CREAM, 440); c.restore();
  }
  let score = 0; serve({ reset, advance: (n, show) => { advance(n, show); if (vt < END) score = `連続${G.run} 得点${G.score} 極上${G.best}/${G.ok} 残り${G.t.toFixed(1)}`; }, cover, plan() { plan = taps; return `押した ${plan.map(p => p.t.toFixed(2) + p.h + p.i + (p.take ? '取' : p.d ? '止' : p.boom ? '爆' : '')).join(' ')}\n2つ目の爆弾 ${bombAt.toFixed(2)} ドカーン ${boomAt.toFixed(2)} ${score}`; } });
}
