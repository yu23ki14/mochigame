// 宣伝用の縦動画 promo/dopa-mochi.mp4（10秒）を書き出す。Playwright と ffmpeg が要る: NODE_PATH=$(npm root -g) node scripts/promo.mjs
// うしろに reel を付けると、Instagramリール用の promo/dopa-reel.mp4 と表紙 dopa-reel-cover.png（中身は reel.mjs）
// 下見だけなら STEP=30 を付ける（30コマおきの絵を作業場所に置いて終わる）。作業場所は WORK で変えられる
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { reel, SEC as REEL_SEC } from './reel.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const REEL = process.argv[2] === 'reel', FPS = 60, SEC = REEL ? REEL_SEC : 10, NAME = REEL ? 'dopa-reel' : 'dopa-mochi', STEP = +process.env.STEP || 1, WORKERS = 3, WORK = process.env.WORK || '.wrangler/promo';

/* kit・promo・reel は、ゲームのスクリプトの中に差しこんで動かす。G・tap・frame などは本物をそのまま使う。kit はどの動画でも使う道具 */
function kit(FPS, SEC) {
  requestAnimationFrame = () => 0; layout(); let sec = 0;
  const ease = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); }, pop = u => u <= 0 ? 0 : 1 + Math.exp(-7 * u) * Math.sin(u * 17 - 1.571);
  function hand(x, y, press, left) { // 指先が (x,y)
    c.save(); c.translate(x, y); if (left) c.scale(-1, 1); c.rotate(-.42); c.scale(1 - press * .13, 1 - press * .13); c.lineJoin = 'round';
    const body = () => { c.beginPath(); for (const [a, b, w, h, r] of [[-13, -4, 26, 74, 13], [-13, 44, 74, 52, 20], [-36, 50, 34, 26, 13]]) c.roundRect(a, b, w, h, r); };
    c.strokeStyle = c.fillStyle = '#33170f'; c.lineWidth = 9; body(); c.stroke(); rr(c, -10, 92, 72, 30, 8); c.fill();
    c.fillStyle = '#fff'; body(); c.fill(); c.fillStyle = '#ff5f8f'; rr(c, -6, 96, 64, 22, 5); c.fill();
    c.strokeStyle = '#33170f55'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); for (const q of [17, 36]) { c.moveTo(q, 50); c.lineTo(q, 66); } c.stroke(); c.restore();
  }
  function wipe(t, at) { const u = (t - at) / .17; if (Math.abs(u) < 1) PAPER.slice(0, 4).forEach((col, k) => { // 斜めの帯が左から右へ抜ける
    const w = 330, x = 270 + u * 1250 + (k - 1.5) * w; c.fillStyle = col; c.beginPath(); c.moveTo(x - w / 2 + 150, 0); c.lineTo(x + w / 2 + 152, 0); c.lineTo(x + w / 2 - 148, 960); c.lineTo(x - w / 2 - 150, 960); c.fill(); }); }
  const chord = (list, d, gap, v) => list.forEach((a, k) => { const f = 523 * 2 ** (a / 12); tone(f, f * 1.01, d, 'triangle', v, k * gap); });
  /* 1回通して押す手を決めてから、コマと音を書き出せるようにする。advance(n,show) は n コマ目へ進め、show のときだけ描く */
  function serve({ reset, advance, plan, cover }) {
    const all = Math.round(FPS * SEC), run = () => { reset(); for (let n = 0; n < all; n++) { sec = n / FPS; advance(n); } };
    run(); const log = plan(); reset(); let at = -1;
    window.__promo = {
      log,
      cover() { cover(); return cv.toDataURL('image/png').split(',')[1]; },
      shot(n) { while (at < n) { at++; advance(at, at === n); } return cv.toDataURL('image/jpeg', 1).split(',')[1]; },
      async sound() { // 本物の tone / hiss を、動画の時刻のまま音に描く
        const o = new OfflineAudioContext(2, 48000 * SEC, 48000);
        ac = { get currentTime() { return sec; }, sampleRate: 48000, destination: o.destination };
        for (const k of ['createOscillator', 'createGain', 'createBuffer', 'createStereoPanner']) ac[k] = (...a) => o[k](...a);
        ac.createBufferSource = () => { const s = o.createBufferSource(), go = s.start.bind(s), t = sec; s.start = () => go(t); return s; };
        run(); const b = await o.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), x = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { x[2 * i] = l[i]; x[2 * i + 1] = r[i]; }
        const u = new Uint8Array(x.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
      },
    };
  }
  return { ease, pop, hand, wipe, chord, serve };
}

/* 10秒版 */
function promo(FPS, SEC, { ease, pop, hand, wipe, chord, serve }) {
  const INK = '#6e130b', CREAM = '#fff8ea', S = 143, GY = 262, END = 8.05, DOPA_AT = 2.75, realDraw = draw;
  let now, vt, taps, plan = [], next, off, shownPt, best, lit;
  const wave = L.wave;

  /* 画角。はじめは1個に寄り、引いて網の全体を見せる。左下にコンボ、右下に得点と残り時間 */
  const HUD = window.__hud = { x: 292, y: 816 };
  function camera(t) {
    const e = ease((t - .62) / .42), s = 330 * (S / 330) ** e, k = (s - S) / (330 - S), x0 = 270 - S / 2, y0 = GY + S / 2;
    const gx = x0 + (285 - x0) * k - s / 2, gy = y0 + (570 - y0) * k - s / 2;
    HUD.y = 816 + (1 - e) * 260;
    L = { W: 540, H: 960, s, cols: 2, rows: 3, gx, gy, gw: 2 * s, gh: 3 * s, px: 150 + (gx + s - 150) * k, py: gy + s * 3.8, wave, at: i => [gx + (i % 2 + .5) * s, gy + ((i / 2 | 0) + .5) * s] };
  }

  /* 台本の手。確変までは決めた時刻、ドパモードでは「取る、すぐ同じところに置く」をくり返す。はじめはゆっくり、だんだん速く */
  const SCRIPT = [[.5, 0], [1, 3], [1.27, 1], [1.53, 2], [1.8, 4], [2.12, 0], [2.4, 1], [DOPA_AT, 5]], ROUND = [0, 1, 3, 2, 4, 5];
  const hit = (i, take) => { taps.push({ t: vt, i, take }); tap(i); };
  function hands(t) {
    while (next < SCRIPT.length && t >= SCRIPT[next][0] - 1e-6) hit(SCRIPT[next++][1]);
    if (!G.dopa || t < DOPA_AT + .5 || t > END - .12 || t < off) return;
    const last = taps.at(-1), beat = t < 4.3 ? .23 : t < 6.6 ? .13 : .115, from = ROUND.indexOf(last.i);
    if (last.take) { hit(last.i); off = t + beat; return; }
    for (let k = 1; k <= 6; k++) { const i = ROUND[(from + k) % 6], s = G.slots[i]; if (s?.st === 'cook' && s.p > s.lim - .35) { hit(i, true); off = t + beat - .01; return; } }
  }
  function reset() {
    window.__seed = 9; now = 0; last = 0; vt = 0; clock = 0; taps = []; next = 0; off = 0; shownPt = 3180; best = 0; lit = -9; parts = []; pops = []; fly = [];
    G = fresh('play'); Object.assign(G, { lull: 99, t: 40, score: 3180, heap: 4, plate: 6, heat: [1, 1.3, 1, 1.6, .85, .7], goal: [1, 1.3, 1, 1.6, .85, .7] });
    // lull を長くして、爆弾は出さない。はじめの6個は、押す時刻にちょうど食べごろになるよう焼いておく
    for (const [t, i] of SCRIPT) if (!G.slots[i]) G.slots[i] = { st: 'cook', a: .56, b: .64, p: Math.max(.03, 1.03 - PUFF * G.goal[i] * 1.17 * (t + Math.max(0, t - 1.8) * .35)), lim: 1.25, flip: 0, drop: 0, id: i / 6 };
  }

  /* 上にのせるもの */
  function finger(t) {
    const at = i => { const [x, y] = L.at(i); return [x + L.s * .1, y + L.s * .1]; }, a = plan.filter(p => p.t <= t + 1e-6).at(-1), b = plan.find(p => p.t > t + 1e-6);
    for (const p of plan) { const u = (t - p.t) / .38; if (u >= 0 && u < 1) { const [x, y] = at(p.i); c.globalAlpha = 1 - u; c.strokeStyle = '#fff'; c.lineWidth = 9 * (1 - u) + 1; c.beginPath(); c.arc(x, y, 14 + L.s * .42 * Math.sqrt(u), 0, 7); c.stroke(); c.globalAlpha = 1; } }
    const from = a ? at(a.i) : at(b.i).map((v, k) => v + [50, 70][k]), to = b ? at(b.i) : from, t0 = a ? a.t + .04 : 0, span = b ? Math.min(b.t - t0, a ? .26 : .5) : 1, e = b ? ease((t - b.t + span) / span) : 0;
    const press = Math.max(0, ...[a, b].map(p => p ? 1 - Math.abs(t - p.t - .02) / .07 : 0));
    hand(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + (1 - press) * 12, press);
  }
  const HEADS = [[-1, .8, 'ふくらんだら\nタップ！', CREAM], [.8, 1.47, 'ふくらんだら、タップ！', CREAM], [3.85, 5.15, '置いた瞬間、ぷくーっ！', CREAM], [5.2, 6.55, '極上で時間がのびる！', '#fff3a8'], [6.6, 8.05, '得点3倍！とまらない！', CREAM]];
  function heading(t) { for (const [a, b, text, col] of HEADS) if (t >= a && t < b) { c.globalAlpha = clamp((b - t) * 8, 0, 1); text.includes('\n') ? text.split('\n').forEach((w, k) => big(w, 270, 190 + k * 96, 80, k ? '#ffd166' : col, 500)) : big(text, 270, 157, 46 * pop(t - a + .05), col, 500); c.globalAlpha = 1; } }
  function score() { big((Math.round(shownPt / 10) * 10).toLocaleString() + '点', HUD.x + 98, HUD.y - 13, 44 + (shownPt < G.score ? 5 : 0), '#ffd166', 226); }
  function rest(t) { // 残り時間。極上を取ると、本物と同じ大きさと色と長さで光る
    const u = clamp(1 - (t - lit) / .25, 0, 1), x = 55 - (HUD.y - 816); big('のこり', x, 308, 19, CREAM); big(String(Math.ceil(G.t)), x, 356, 38 * (1 + .35 * u), u ? '#ffd166' : CREAM);
  }
  function ending(t) {
    const u = t - END, m = (x, y, s, d, o) => { const q = pop(u - d); if (q > 0) mochi(c, x, y + Math.sin(clock * 5 + x) * 4, s * q, { a: .6, b: .6, id: .4, mood: 'happy', ...o, p: o.p * clamp((u - d) * 3, .01, 1) }); };
    candyLand(270, 500, 1100);
    m(88, 491, 165, .16, { p: .6, hue: HUES[1] }); m(452, 491, 165, .22, { p: .6, hue: HUES[2] }); m(178, 546, 190, .28, { p: .75, hue: HUES[0] }); m(362, 546, 190, .34, { p: .75, hue: HUES[3] }); m(270, 586, 250, .1, { p: 1 });
    specks(L.at, 150);
    big('ドパ餅', 270, 330, Math.max(1, 156 * pop(u - .02) * (1 + .015 * Math.sin(clock * 9))), CREAM, 500);
    if (u > .2) big('無料・ブラウザですぐ遊べる', 270, 712, 40 * pop(u - .2), CREAM, 490);
    const q = pop(u - .35); if (q > 0) { c.save(); c.translate(270, 778); c.scale(q, q); c.fillStyle = INK; rr(c, -215, -34, 430, 74, 37); c.fill(); c.fillStyle = '#ffd166'; rr(c, -215, -38, 430, 70, 35); c.fill(); c.fillStyle = INK; c.font = `38px ${POP}`; c.textAlign = 'center'; c.fillText('mochi.en-que.com', 0, 11); c.restore(); }
  }

  function advance(n, show) {
    vt = n / FPS; const over = vt >= END;
    if (n === Math.ceil(END * FPS)) { G.slots.fill(null); G.ban = null; parts = []; confetti(90); chord([0, 4, 7, 12, 16, 19, 24], .3, .05, .14); hiss(.5, .12); }
    if (n === Math.round(9.35 * FPS)) chord([0, 4, 7, 12, 16], .64, 0, .1);
    if (over) { G.fever = 9; if (vt >= 9.3) G.mode = 'end'; } // しめの画面。伴奏だけ続ける
    camera(vt); if (!over) hands(vt);
    BG.k = ''; draw = show && !over ? realDraw : () => {}; now += 1000 / FPS; frame(now);
    shownPt += (G.score - shownPt) * .3; if (G.score - shownPt < 10) shownPt = G.score;
    if (G.best > best) { best = G.best; lit = vt; }
    if (!show) return;
    if (over) ending(vt); else { finger(vt); score(); rest(vt); heading(vt); }
    wipe(vt, END);
  }
  serve({ reset, advance, plan() { plan = taps; return `押した ${plan.map(p => p.t.toFixed(2) + ':' + p.i + (p.take ? '取' : '')).join(' ')}\n最後 連続${G.streak} 得点${G.score} 極上${G.best}/${G.ok} 失敗${G.bad}`; } });
}

const swap = (s, a, b) => { if (!s.includes(a)) throw Error('index.html が変わり、差しこみ先が見つからない: ' + a); return s.replace(a, () => b); };
let html = readFileSync('public/index.html', 'utf8');
html = swap(html, "initBadges();uid=load('mochi-uid');refresh().then(resend);status();boot();", `(${REEL ? reel : promo})(${FPS},${SEC},(${kit})(${FPS},${SEC}));`);
html = swap(html, 'const x=14,y=14,w=', 'const{x,y}=window.__hud,w=');            // 目盛りを、SNSのボタンに隠れない右下へ
html = swap(html, 'clamp(s*.155*p.big,14,34)', 's*.155*p.big');                      // 寄ったときは文字も大きく
html = swap(html, '</head>', '<style>header,#panel,#hits{display:none!important}#stage{position:fixed!important;inset:0}</style></head>');

rmSync(WORK, { recursive: true, force: true }); mkdirSync(WORK, { recursive: true });
const b = await chromium.launch();
const open = async () => {
  const p = await b.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  p.on('pageerror', e => { console.error(e); process.exitCode = 1; });
  await p.addInitScript(() => { // 乱数は種つきにして、毎回・どのページでも同じ絵にする。読み上げは使わない
    Object.defineProperty(window, 'speechSynthesis', { value: undefined }); window.__seed = 1;
    Math.random = () => { let t = window.__seed = window.__seed + 0x6d2b79f5 | 0; t = Math.imul(t ^ t >>> 15, 1 | t); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  });
  await p.route('http://promo.test/**', r => r.request().url().endsWith('/') ? r.fulfill({ body: html, contentType: 'text/html; charset=utf-8' }) : r.fulfill({ status: 404 }));
  await p.goto('http://promo.test/');
  const n = await p.evaluate(async () => (await document.fonts.load('100px "Dela Gothic One"', [...new Set([...document.scripts].map(s => s.textContent).join(''))].join(''))).length); // 中に出る字をすべて読みこむ
  if (!n) throw Error('書体が読めない');
  return p;
};
try {
  const list = Array.from({ length: Math.ceil(FPS * SEC / STEP) }, (_, k) => k * STEP), size = Math.ceil(list.length / WORKERS);
  await Promise.all(Array.from({ length: WORKERS }, async (_, w) => {
    const p = await open();
    if (!w) { console.log(await p.evaluate(() => window.__promo.log)); const q = await open(); writeFileSync(WORK + '/sound.f32', Buffer.from(await q.evaluate(() => window.__promo.sound()), 'base64')); if (REEL) { mkdirSync('promo', { recursive: true }); writeFileSync(`promo/${NAME}-cover.png`, Buffer.from(await q.evaluate(() => window.__promo.cover()), 'base64')); } await q.close(); }
    for (const n of list.slice(w * size, (w + 1) * size)) writeFileSync(`${WORK}/${String(n).padStart(4, '0')}.jpg`, Buffer.from(await p.evaluate(n => window.__promo.shot(n), n), 'base64'));
  }));
} finally { await b.close(); }
if (STEP === 1) {
  mkdirSync('promo', { recursive: true });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', FPS, '-i', WORK + '/%04d.jpg', '-f', 'f32le', '-ar', 48000, '-ac', 2, '-i', WORK + '/sound.f32',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:v', 'libx264', '-preset', 'medium', '-crf', 19, '-maxrate', '14M', '-bufsize', '14M', '-profile:v', 'high',
    '-af', REEL ? 'volume=6dB,alimiter=limit=0.5:attack=1:release=60:level=false' : 'volume=6dB,alimiter=limit=0.75:level=false', '-c:a', 'aac', '-b:a', '192k', '-t', SEC, '-movflags', '+faststart', `promo/${NAME}.mp4`].map(String), { stdio: 'inherit' });
}
