// SNSに貼る結果ページと、その画像。/s/solo-6940、/s/win、/s/lose、/s/draw と、それぞれに .png
import rank0 from './share/rank0.bin';
import rank1 from './share/rank1.bin';
import rank2 from './share/rank2.bin';
import rank3 from './share/rank3.bin';
import rank4 from './share/rank4.bin';
import win from './share/win.bin';
import lose from './share/lose.bin';
import draw from './share/draw.bin';

const RANKS = [[0, '生焼け見習い', rank0], [3000, '七輪番', rank1], [15000, '餅奉行', rank2], [50000, '餅焼き名人', rank3], [100000, '餅の神', rank4]]; // public/index.html の RANKS と同じにする
const DUEL = { win: ['オンライン対戦で勝ち！', win], lose: ['オンライン対戦で負け…', lose], draw: ['オンライン対戦で引き分け', draw] };
const W = 1200, ROWS = 130, LINE = W + 1, IMAGE_VERSION = 8; // 画像を作り直したら上げる

export async function share(url) {
  const m = url.pathname.match(/^\/s\/(?:solo-(0|[1-9]\d{0,15})|(win|lose|draw))(\.png)?$/), score = m?.[1] && +m[1];
  if (!m || (m[1] && (score > Number.MAX_SAFE_INTEGER || score % 10))) return Response.redirect(url.origin + '/', 302);
  const rank = m[1] && RANKS.findLast(r => score >= r[0]);
  if (m[3]) return new Response(rank ? await scoreImage(rank[2], score) : DUEL[m[2]][1], { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800' } });
  const title = (rank ? `${score.toLocaleString('en-US')}点・${rank[1]}` : DUEL[m[2]][0]) + '｜ドパ餅', page = url.origin + url.pathname, img = `${page}.png?v=${IMAGE_VERSION}`;
  // クローラーはここのタグを読み、人はトップへ移る。og:url をトップにすると、トップの画像が使われてしまう
  return new Response(`<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<meta name="description" content="ふくらんだら、取る！ 餅を焼いて勝負。無料ですぐ遊べます。">
<meta property="og:title" content="${title}">
<meta property="og:description" content="ふくらんだら、取る！ 餅を焼いて勝負。無料ですぐ遊べます。">
<meta property="og:type" content="website"><meta property="og:site_name" content="ドパ餅"><meta property="og:locale" content="ja_JP">
<meta property="og:url" content="${page}">
<meta property="og:image" content="${img}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${title}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace('/')</script></head>
<body style="background:#b52a1c;font:700 18px sans-serif;text-align:center;padding:40vh 20px"><a href="/" style="color:#fff8ea">ドパ餅で遊ぶ</a></body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
}

/* 点数入りのPNG。全体を圧縮し直すとCPUを使いすぎるので、上と下は圧縮ずみのものをそのまま使い、点数の帯だけ無圧縮で挟む */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? n >>> 1 ^ 0xEDB88320 : n >>> 1; return n; });
function chunk(type, data) {
  const out = new Uint8Array(data.length + 12), v = new DataView(out.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
  let c = -1; for (let i = 4; i < data.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ c >>> 8;
  v.setUint32(data.length + 8, ~c >>> 0); return out;
}
function adler(d) { let a = 1, b = 0; for (let i = 0; i < d.length;) { const e = Math.min(i + 3800, d.length); for (; i < e; i++) b += a += d[i]; a %= 65521; b %= 65521; } return (b << 16 | a) >>> 0; }
function join(x, y, len) { // 2つのadler32から、つないだデータのadler32を出す
  const M = 65521, a1 = x & 65535, a2 = y & 65535, r = len % M;
  return ((((x >>> 16) + (y >>> 16) + r * (a1 - 1 + M)) % M << 16) | (a1 + a2 - 1 + M) % M) >>> 0;
}
const inflate = async d => new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

async function scoreImage(bin, score) {
  const all = new Uint8Array(bin), n = new DataView(all.buffer, all.byteOffset).getUint32(0), meta = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + n)));
  let at = 4 + n; const [top, bottom, bandZ, sheetZ] = meta.sizes.map(z => all.subarray(at, at += z));
  const [band, sheet] = await Promise.all([inflate(bandZ), inflate(sheetZ)]), text = [...score.toLocaleString('en-US') + '点'].map(c => meta.glyphs[c]);
  const full = text.reduce((s, g) => s + g[1], 0), z = Math.min(1, 700 / full); // 札に入りきらない桁数は、文字を縮める
  let x = Math.round((W - full * z) / 2);
  for (const [from, w] of text) {
    if (z === 1) for (let y = 0; y < ROWS; y++) band.set(sheet.subarray(y * W + from, y * W + from + w), y * LINE + 1 + x);
    else for (let y = 0, h = Math.floor(ROWS * z), y0 = (ROWS - h) >> 1; y < h; y++) for (let i = 0, n = Math.floor(w * z); i < n; i++) band[(y + y0) * LINE + 1 + x + i] = sheet[Math.floor(y / z) * W + from + Math.floor(i / z)];
    x += Math.floor(w * z);
  }
  const raw = new Uint8Array(band.length + 5 * Math.ceil(band.length / 65535)); let o = 0;
  for (let i = 0; i < band.length; i += 65535) { const p = band.subarray(i, i + 65535), l = p.length; raw.set([0, l & 255, l >> 8, ~l & 255, ~l >> 8 & 255], o); raw.set(p, o + 5); o += l + 5; }
  const sum = new Uint8Array(4); new DataView(sum.buffer).setUint32(0, join(join(meta.top, adler(band), band.length), meta.bot, meta.botLen));
  return new Blob([top, chunk('IDAT', raw), bottom, chunk('IDAT', sum), chunk('IEND', new Uint8Array(0))]);
}
