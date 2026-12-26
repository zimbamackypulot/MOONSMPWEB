import { Redis } from '@upstash/redis';
import type { Store, User, Session, Attempt } from './core.js';

/** Store backed by Upstash Redis (Vercel Marketplace integration sets KV_REST_API_URL/TOKEN or UPSTASH_REDIS_REST_URL/TOKEN). */
export function redisStore(): Store {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('Database not connected: add the Upstash Redis integration to this Vercel project');
  const r = new Redis({ url, token, automaticDeserialization: false });
  const parse = <T,>(v: unknown, d: T): T => { if (v == null) return d; try { return JSON.parse(String(v)) as T; } catch { return d; } };
  return {
    mode: 'poll',
    getUsers: async () => parse<User[]>(await r.get('moon:users'), []),
    putUsers: async u => { await r.set('moon:users', JSON.stringify(u)); },
    getSession: async h => parse<Session | null>(await r.get(`moon:sess:${h}`), null),
    putSession: async (h, s, email) => { await r.set(`moon:sess:${h}`, JSON.stringify(s), { ex: 7 * 86400 }); await r.sadd(`moon:sessof:${email}`, h); await r.expire(`moon:sessof:${email}`, 7 * 86400); },
    delSession: async h => { await r.del(`moon:sess:${h}`); },
    delSessionsOf: async email => { const hs = (await r.smembers(`moon:sessof:${email}`)) as string[]; if (hs.length) await r.del(...hs.map(h => `moon:sess:${h}`)); await r.del(`moon:sessof:${email}`); },
    getState: async () => { const all = (await r.hgetall('moon:state')) as Record<string, string> | null; const o: Record<string, unknown> = {}; for (const [k, v] of Object.entries(all ?? {})) o[k] = parse(v, null); return o; },
    getKey: async k => parse(await r.hget('moon:state', k), null),
    setKey: async (k, v) => { await r.hset('moon:state', { [k]: JSON.stringify(v) }); return (await r.hincrby('moon:ver', k, 1)) as number; },
    resetState: async () => { await r.del('moon:state', 'moon:ver'); await r.incr('moon:epoch'); },
    versions: async () => {
      const [v, e] = await Promise.all([r.hgetall('moon:ver'), r.get('moon:epoch')]);
      const ver: Record<string, number> = {}; for (const [k, n] of Object.entries((v ?? {}) as Record<string, string>)) ver[k] = Number(n);
      return { ver, epoch: Number(e ?? 0) };
    },
    getAttempt: async k => parse<Attempt | null>(await r.get(`moon:att:${k}`), null),
    putAttempt: async (k, a) => { await r.set(`moon:att:${k}`, JSON.stringify(a), { ex: 300 }); },
    delAttempt: async k => { await r.del(`moon:att:${k}`); },
    touch: async (cid, write) => {
      const now = Date.now();
      if (write) await r.zadd('moon:presence', { score: now, member: cid });
      await r.zremrangebyscore('moon:presence', 0, now - 45000);
      return (await r.zcard('moon:presence')) as number;
    }
  };
}
