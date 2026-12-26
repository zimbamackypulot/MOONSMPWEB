import { handle } from '../server/core.js';
import { redisStore } from '../server/redis-store.js';

let store: ReturnType<typeof redisStore> | undefined;

/** Single serverless entry for every /api/* route on Vercel. */
export default async function (req: any, res: any) {
  const raw = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body && Object.keys(req.body).length ? JSON.stringify(req.body) : '';
  try {
    store ??= redisStore();
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const r = await handle({ method: req.method, url: req.url, headers: req.headers, ip: fwd || req.socket?.remoteAddress || '', body: raw }, store);
    if (!r) { res.status(404).json({ error: 'not found' }); return; }
    for (const [k, v] of Object.entries(r.headers)) res.setHeader(k, v);
    res.status(r.status).send(r.body);
  } catch (e) {
    console.error(e);
    res.status(503).json({ error: e instanceof Error ? e.message : 'Backend unavailable' });
  }
}
