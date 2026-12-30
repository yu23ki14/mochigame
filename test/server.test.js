import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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
  for (const b of [{ name: '', best: 100 }, { name: 'x', best: 999990 }, { name: 'x', best: 101 }, { name: 'x', best: '100' }])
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
