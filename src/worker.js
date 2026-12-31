import { DurableObject } from 'cloudflare:workers';
import { share } from './share.js';

const ROOM_TTL = 60 * 60 * 1000;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('origin');
    if (url.pathname.startsWith('/s/')) return share(url);
    if (origin && origin !== url.origin) return json({ error: 'origin' }, 403);

    const room = url.pathname.match(/^\/api\/rooms\/([A-HJ-NP-Z2-9]{6})$/);
    if (room) {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
      if (await limited(req, env)) return json({ error: 'busy' }, 429);
      return env.ROOM.get(env.ROOM.idFromName(room[1])).fetch(req);
    }
    if (url.pathname === '/api/match') {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
      if (await limited(req, env)) return json({ error: 'busy' }, 429);
      return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(req);
    }
    if (url.pathname === '/api/scores') return scores(req, env);
    return json({ error: 'not_found' }, 404);
  },
};

const limited = async (req, env) =>
  !(await env.LIMIT.limit({ key: req.headers.get('cf-connecting-ip') || 'local' })).success;

/* ---- ランキング ---- */
async function idOf(req) {
  const token = (req.headers.get('authorization') || '').match(/^Bearer ([\w-]{32,64})$/)?.[1];
  if (!token) return null;
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return [...h.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const cleanName = v => typeof v === 'string'
  ? [...v.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join('') : '';

async function scores(req, env) {
  const board = env.RANKING.get(env.RANKING.idFromName('main'));
  if (req.method === 'GET') {
    return json({ rows: await board.top() });
  }
  if (req.method !== 'PUT' && req.method !== 'DELETE') return json({ error: 'method' }, 405);
  if (await limited(req, env)) return json({ error: 'busy' }, 429);
  const id = await idOf(req);
  if (!id) return json({ error: 'token' }, 401);
  if (req.method === 'DELETE') {
    await board.remove(id);
    return json({ id });
  }
  const body = await req.json().catch(() => null), name = cleanName(body?.name), best = body?.best;
  if (!name) return json({ error: 'name' }, 400);
  if (!Number.isSafeInteger(best) || best <= 0 || best % 10) return json({ error: 'score' }, 400);
  await board.record(id, name, best);
  return json({ id });
}

// 一桁けずる記録(id)。一度だけ効く。本人のブラウザに残った元の点数(old)が送り直されても、けずった後の点数として扱う
const CUT = ['3354ba839f7ea1e397b6362e0a391189', '806df7751f32f33742ce58b185a2cee4'];
export class Ranking extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    // id は端末ごとの秘密トークンのハッシュ
    this.sql.exec(`CREATE TABLE IF NOT EXISTS scores (id TEXT PRIMARY KEY, name TEXT NOT NULL, best INTEGER NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS scores_best ON scores (best DESC, at);
      CREATE TABLE IF NOT EXISTS cuts (id TEXT PRIMARY KEY, old INTEGER NOT NULL, best INTEGER NOT NULL)`);
    for (const id of CUT) ctx.storage.transactionSync(() => {
      if (this.sql.exec('SELECT 1 FROM cuts WHERE id = ?', id).toArray().length) return;
      this.sql.exec('INSERT INTO cuts SELECT id, best, best / 100 * 10 FROM scores WHERE id = ?', id);
      this.sql.exec('UPDATE scores SET best = best / 100 * 10 WHERE id = ?', id);
    });
  }
  top() { return this.sql.exec('SELECT id, name, best FROM scores ORDER BY best DESC, at LIMIT 100').toArray(); }
  record(id, name, best) {
    best = this.sql.exec('SELECT best FROM cuts WHERE id = ? AND old = ?', id, best).toArray()[0]?.best ?? best;
    this.sql.exec(`INSERT INTO scores (id, name, best, at) VALUES (?1, ?2, ?3, ?4)
      ON CONFLICT (id) DO UPDATE SET name = ?2, at = CASE WHEN ?3 > best THEN ?4 ELSE at END, best = MAX(best, ?3)`, id, name, best, Date.now());
  }
  remove(id) { this.sql.exec('DELETE FROM scores WHERE id = ?', id); }
}

/* ---- ランダムマッチの待合室。2人そろったら同じ部屋の番号を渡して送り出す ---- */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', STALE = 25000; // 画面側は10秒ごとに ping を送る
export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  async fetch(req) {
    // last は直前の部屋の番号。「他の人とやる」を押した2人を、すぐまた組ませないために使う
    const last = new URL(req.url).searchParams.get('last')?.match(/^[A-HJ-NP-Z2-9]{6}$/)?.[0] || '';
    const v = new URL(req.url).searchParams.get('v')?.slice(0, 8) || ''; // 画面の版。違う版どうしは盤面の計算が合わない
    const { 0: client, 1: server } = new WebSocketPair(), other = this.oldest(last, v);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ at: Date.now(), last, v });
    if (other) {
      const code = [...crypto.getRandomValues(new Uint8Array(6))].map(b => ALPHA[b % 32]).join('');
      for (const [ws, role] of [[other, 'host'], [server, 'guest']]) {
        ws.serializeAttachment({ gone: true });
        ws.send(JSON.stringify({ t: 'match', code, role }));
        ws.close(1000);
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  oldest(last, v) { // いちばん長く待っている人。返事の途絶えた人は外す
    let best = null, since = Infinity;
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (ws.readyState !== 1 || !a || a.gone) continue;
      const seen = Math.max(a.at, this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0);
      if (Date.now() - seen > STALE) { ws.serializeAttachment({ gone: true }); ws.close(4000, 'stale'); }
      else if (a.at < since && (a.v || '') === v && !(last && a.last === last)) { since = a.at; best = ws; }
    }
    return best;
  }
  webSocketMessage() {}
  webSocketClose(ws) { ws.serializeAttachment({ gone: true }); try { ws.close(1000); } catch {} }
}

/* ---- 対戦の部屋。2人の間でメッセージをそのまま渡すだけ。
   WebRTCのシグナリングと、直接つながるまで（つながらないとき）の試合データの中継を兼ねる ---- */
export class Room extends DurableObject {
  async fetch(req) {
    const q = new URL(req.url).searchParams, role = q.get('role') === 'host' ? 'host' : 'guest', key = q.get('key') || '';
    const { 0: client, 1: server } = new WebSocketPair();
    const refuse = (code, why) => { server.accept(); server.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    if (!/^[\w-]{16,64}$/.test(key)) return refuse(4400, 'key');

    const owner = await this.ctx.storage.get('host');
    if (role === 'host') {
      if (owner && owner !== key) return refuse(4409, 'taken');
      if (!owner) { await this.ctx.storage.put('host', key); await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL); }
    } else if (!owner) return refuse(4404, 'no room');

    // 同じ人のつなぎ直しは古いほうを置き換える。別の人が入っていれば満員
    const old = this.live(role);
    if (old.some(ws => ws.deserializeAttachment().key !== key)) return refuse(4409, 'full');
    for (const ws of old) { ws.serializeAttachment({ role, key, gone: true }); ws.close(4000, 'replaced'); }

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role, key });
    this.tellPeers();
    return new Response(null, { status: 101, webSocket: client });
  }
  live(role) {
    return this.ctx.getWebSockets().filter(ws => {
      const a = ws.deserializeAttachment();
      return ws.readyState === 1 && a && !a.gone && (!role || a.role === role);
    });
  }
  tellPeers() {
    for (const ws of this.live()) {
      const other = ws.deserializeAttachment().role === 'host' ? 'guest' : 'host';
      ws.send(JSON.stringify({ t: 'peer', on: this.live(other).length > 0 }));
    }
  }
  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 20000) return ws.close(1009, 'too big');
    const a = ws.deserializeAttachment();
    if (a.gone) return;
    for (const o of this.live(a.role === 'host' ? 'guest' : 'host')) o.send(msg);
  }
  webSocketClose(ws) { this.leave(ws); }
  webSocketError(ws) { this.leave(ws); }
  leave(ws) {
    const a = ws.deserializeAttachment();
    if (a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    try { ws.close(1000); } catch {}
    this.tellPeers();
  }
  async alarm() { // 使われている間は延長し、空になったら片付ける
    if (this.live().length === 2) return this.ctx.storage.setAlarm(Date.now() + ROOM_TTL);
    for (const ws of this.live()) ws.close(4404, 'expired');
    await this.ctx.storage.deleteAll();
  }
}
