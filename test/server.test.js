import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, inflateSync } from 'node:zlib';

const PORT = 8799, BASE = `http://127.0.0.1:${PORT}`, dir = mkdtempSync(join(tmpdir(), 'mochi-'));
let srv;
before(async () => {
  srv = spawn('npx', ['wrangler', 'dev', '--port', PORT, '--persist-to', dir], { detached: true, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE + '/api/scores')).ok) return; } catch {} await new Promise(r => setTimeout(r, 500)); }
  throw new Error('wrangler dev が起動しない');
});
after(() => process.kill(-srv.pid));

const tok = c => c.repeat(40), api = (method, t, body, h = {}) =>
  fetch(BASE + '/api/scores', { method, headers: { authorization: 'Bearer ' + t, ...h }, body: body && JSON.stringify(body) });
const list = async () => (await (await fetch(BASE + '/api/scores')).json()).rows;

test('ランキング: 自己ベストだけ残り、本人だけ消せる', async () => {
  const { id } = await (await api('PUT', tok('a'), { name: ' もち\u0000 ', best: 3000 })).json();
  await api('PUT', tok('b'), { name: 'B', best: 5000 });
  await api('PUT', tok('a'), { name: '餅太郎', best: 1000 });
  assert.deepEqual((await list()).map(r => [r.name, r.best]), [['B', 5000], ['餅太郎', 3000]]);
  assert.ok(!JSON.stringify(await list()).includes(tok('a')));
  await api('DELETE', tok('a'));
  assert.ok(!(await list()).some(r => r.id === id));
});
test('ランキング: 不正な記録を断る', async () => {
  for (const b of [{ name: '', best: 100 }, { name: 'x', best: 1e17 }, { name: 'x', best: 101 }, { name: 'x', best: '100' }])
    assert.equal((await api('PUT', tok('c'), b)).status, 400);
  assert.equal((await api('PUT', 'short', { name: 'x', best: 100 })).status, 401);
  assert.equal((await api('PUT', tok('c'), { name: 'x', best: 100 }, { origin: 'https://evil.example' })).status, 403);
});

const join_ = (room, role, key) => open(`/api/rooms/${room}?role=${role}&key=${key.repeat(20)}`);
function open(path) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}${path}`), q = [], w = [];
  const put = v => w.length ? w.shift()(v) : q.push(v);
  ws.onmessage = e => put(JSON.parse(e.data)); ws.onclose = e => put({ closed: e.code });
  return { ws, next: () => q.length ? Promise.resolve(q.shift()) : new Promise(r => w.push(r)) };
}
test('部屋: 中継・満員・つなぎ直し・退出', { timeout: 20000 }, async () => {
  assert.deepEqual(await join_('ZZZZZZ', 'guest', 'g').next(), { closed: 4404 });
  const h = join_('ABCDEF', 'host', 'h'); assert.deepEqual(await h.next(), { t: 'peer', on: false });
  const g = join_('ABCDEF', 'guest', 'g'); assert.deepEqual(await g.next(), { t: 'peer', on: true }); assert.deepEqual(await h.next(), { t: 'peer', on: true });
  h.ws.send('{"t":"x"}'); assert.deepEqual(await g.next(), { t: 'x' });
  g.ws.send('{"t":"y"}'); assert.deepEqual(await h.next(), { t: 'y' });
  assert.deepEqual(await join_('ABCDEF', 'guest', 'z').next(), { closed: 4409 });
  assert.deepEqual(await join_('ABCDEF', 'host', 'z').next(), { closed: 4409 });
  const h2 = join_('ABCDEF', 'host', 'h'); assert.deepEqual(await h2.next(), { t: 'peer', on: true });
  assert.deepEqual(await h.next(), { closed: 4000 }); assert.deepEqual(await g.next(), { t: 'peer', on: true });
  h2.ws.send('{"t":"z"}'); assert.deepEqual(await g.next(), { t: 'z' });
  g.ws.close(); assert.deepEqual(await h2.next(), { t: 'peer', on: false });
  h2.ws.close();
});
test('待合室: 2人ずつ組にし、抜けた人とは組まない', { timeout: 20000 }, async () => {
  const ready = c => new Promise(r => { c.ws.onopen = r; });
  const gone = open('/api/match'); await ready(gone); gone.ws.close(); await gone.next();
  const a = open('/api/match'); await ready(a);
  const b = open('/api/match'), [x, y] = await Promise.all([a.next(), b.next()]);
  assert.deepEqual([x.t, x.role, y.role], ['match', 'host', 'guest']);
  assert.equal(x.code, y.code); assert.match(x.code, /^[A-HJ-NP-Z2-9]{6}$/);
  const c = open('/api/match'), d = open('/api/match'), [z] = await Promise.all([c.next(), d.next()]);
  assert.notEqual(z.code, x.code);
});
test('待合室: 他の人とやる、を選んだ同じ2人は組まない', { timeout: 20000 }, async () => {
  const ready = c => new Promise(r => { c.ws.onopen = r; });
  const a = open('/api/match?last=ABCDEF'); await ready(a);
  const b = open('/api/match?last=ABCDEF'); await ready(b);
  const c = open('/api/match'), [x, z] = await Promise.all([a.next(), c.next()]);
  assert.equal(x.code, z.code);
  const d = open('/api/match?last=GHJKLM'), [y, w] = await Promise.all([b.next(), d.next()]);
  assert.equal(y.code, w.code);
});
test('待合室: 画面の版が違う人とは組まない', { timeout: 20000 }, async () => {
  const ready = c => new Promise(r => { c.ws.onopen = r; });
  const a = open('/api/match?v=2'); await ready(a);
  const old = open('/api/match'); await ready(old);
  const b = open('/api/match?v=2'), [x, y] = await Promise.all([a.next(), b.next()]);
  assert.equal(x.code, y.code);
  old.ws.close();
});
test('友達の部屋: 4席・配達・つなぎ直し・退席・解散', { timeout: 20000 }, async () => {
  const sit = (role, key) => open(`/api/party/PQRSTU?role=${role}&key=${key.repeat(20)}`);
  assert.deepEqual(await sit('join', 'x').next(), { closed: 4404 });
  const p = [sit('host', 'a')], on = m => m.ids.map(v => v === null ? '-' : v ? 'o' : 'x').join('');
  assert.equal(on(await p[0].next()), 'o---');
  for (const k of 'bcd') { p.push(sit('join', k)); const m = await p.at(-1).next(); assert.equal(m.me, p.length - 1); for (const q of p.slice(0, -1)) await q.next(); }
  assert.deepEqual(await sit('join', 'e').next(), { closed: 4409 });
  assert.deepEqual(await sit('host', 'e').next(), { closed: 4409 });
  p[2].ws.send('{"n":1,"i":0}');
  for (const i of [0, 1, 3]) { const m = await p[i].next(); assert.deepEqual([m.t, m.i, m.v], ['m', 2, { n: 1, i: 0 }]); }
  p[1].ws.close(); for (const i of [0, 2, 3]) assert.equal(on(await p[i].next()), 'oxoo');
  p[1] = sit('join', 'b'); assert.equal((await p[1].next()).me, 1); for (const i of [0, 2, 3]) assert.equal(on(await p[i].next()), 'oooo');
  p[3].ws.send('{"t":"bye"}'); for (const i of [0, 1, 2]) assert.equal(on(await p[i].next()), 'ooo-');
  p[0].ws.send('{"t":"bye"}'); assert.deepEqual(await p[1].next(), { closed: 4410 });
  assert.deepEqual(await sit('join', 'b').next(), { closed: 4404 });
});
function png(b) { // 壊れていないか（CRCとadler32）を確かめながら読む
  const idat = []; let i = 8, size;
  while (i < b.length) {
    const n = b.readUInt32BE(i), t = b.toString('latin1', i + 4, i + 8), d = b.subarray(i + 8, i + 8 + n);
    assert.equal(b.readUInt32BE(i + 8 + n), crc32(b.subarray(i + 4, i + 8 + n)), t);
    if (t === 'IHDR') size = [d.readUInt32BE(0), d.readUInt32BE(4)]; if (t === 'IDAT') idat.push(d); i += n + 12;
  }
  return { size, px: inflateSync(Buffer.concat(idat)) };
}
test('シェア: 結果ごとの題名と画像を返し、変なURLはトップへ', async () => {
  const get = p => fetch(BASE + p, { redirect: 'manual' });
  for (const [p, title] of [['solo-59940', '59,940点・餅焼き名人'], ['solo-0', '0点・生焼け見習い'], ['solo-288880', '288,880点・餅の神'], ['solo-7000000', '7,000,000点・餅の神'], ['solo-9000000000000000', '9,000,000,000,000,000点・餅の神'], ['win', 'オンライン対戦で勝ち！'], ['lose', '負け…'], ['draw', '引き分け']]) {
    const h = await (await get('/s/' + p)).text();
    assert.ok(h.includes('og:title" content="') && h.includes(title), p);
    assert.ok(h.includes(`/s/${p}.png?v=`) && h.includes("location.replace('/')"));
    const r = await get(`/s/${p}.png`); assert.equal(r.headers.get('content-type'), 'image/png');
    const { size, px } = png(Buffer.from(await r.arrayBuffer())); assert.deepEqual(size, [1200, 630]); assert.equal(px.length, 1201 * 630);
  }
  for (const p of ['solo-123', 'solo-99999999999999990', 'solo-010', 'x', 'win.png/x']) {
    const r = await get('/s/' + p); assert.equal(r.status, 302); assert.equal(new URL(r.headers.get('location')).pathname, '/');
  }
});
