import type { Plugin, Connect } from 'vite';
import type { ServerResponse, IncomingMessage } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { handle, type Store, type User, type Session, type Attempt } from './server/core.js';

/** Dev / preview backend: JSON files in ./data, realtime through Server-Sent Events. The same handlers run on Vercel (see api/). */
export function realtime(): Plugin {
  const dir = path.resolve(process.cwd(), 'data');
  const files = { state: path.join(dir, 'state.json'), users: path.join(dir, 'users.json'), sessions: path.join(dir, 'sessions.json') };
  let state: Record<string, unknown> = {}, users: User[] = [], sessions: Record<string, Session & { email: string }> = {};
  const ver: Record<string, number> = {}; let epoch = 0;
  const attempts = new Map<string, Attempt>(); const seen = new Map<string, number>();
  const clients = new Set<ServerResponse>();
  let ready: Promise<void> | null = null; const timers: Record<string, NodeJS.Timeout> = {};

  const readJson = async <T,>(f: string, fallback: T): Promise<T> => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return fallback; } };
  const init = () => (ready ??= (async () => { state = await readJson(files.state, {}); users = await readJson(files.users, []); sessions = await readJson(files.sessions, {}); })());
  const persist = (name: 'state' | 'users' | 'sessions') => {
    clearTimeout(timers[name]);
    timers[name] = setTimeout(async () => {
      try { await fs.mkdir(dir, { recursive: true }); await fs.writeFile(files[name], JSON.stringify({ state, users, sessions }[name])); }
      catch (e) { console.error('[backend] save failed', e); }
    }, 250);
  };
  const send = (res: ServerResponse, event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const broadcast = (event: string, data: unknown) => clients.forEach(c => send(c, event, data));

  const store: Store = {
    mode: 'sse',
    getUsers: async () => users,
    putUsers: async u => { users = u; persist('users'); },
    getSession: async h => sessions[h] ?? null,
    putSession: async (h, s, email) => { sessions[h] = { ...s, email }; persist('sessions'); },
    delSession: async h => { delete sessions[h]; persist('sessions'); },
    delSessionsOf: async email => { for (const k of Object.keys(sessions)) if (sessions[k].email === email) delete sessions[k]; persist('sessions'); },
    getState: async () => state,
    getKey: async k => state[k],
    setKey: async (k, v) => { state[k] = v; persist('state'); return (ver[k] = (ver[k] ?? 0) + 1); },
    resetState: async () => { state = {}; for (const k of Object.keys(ver)) delete ver[k]; epoch++; persist('state'); },
    versions: async () => ({ ver, epoch }),
    getAttempt: async k => attempts.get(k) ?? null, putAttempt: async (k, a) => { attempts.set(k, a); }, delAttempt: async k => { attempts.delete(k); },
    touch: async cid => { seen.set(cid, Date.now()); return clients.size; }
  };

  const readBody = (req: IncomingMessage, max = 15e6) => new Promise<string>((resolve, reject) => {
    let t = '', n = 0;
    req.on('data', (c: Buffer) => { n += c.length; if (n > max) { reject(new Error('Request too large')); req.destroy(); } else t += c; });
    req.on('end', () => resolve(t)); req.on('error', reject);
  });

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = req.url || '';
    if (!url.startsWith('/api/')) return next();
    await init();
    if (url.split('?')[0] === '/api/events' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 2000\n\n');
      clients.add(res); broadcast('presence', { count: clients.size });
      const ping = setInterval(() => res.write(': ping\n\n'), 25000);
      req.on('close', () => { clearInterval(ping); clients.delete(res); broadcast('presence', { count: clients.size }); });
      return;
    }
    let body = '';
    try { body = req.method === 'GET' || req.method === 'DELETE' ? '' : await readBody(req); } catch { res.statusCode = 413; return res.end('{"error":"Request too large"}'); }
    const r = await handle({ method: req.method || 'GET', url, headers: req.headers as Record<string, string>, ip: req.socket.remoteAddress || '', body }, store, {
      onUpdate: (key, value) => broadcast('update', { key, value }),
      onReset: () => broadcast('reset', {})
    });
    if (!r) return next();
    res.writeHead(r.status, r.headers); res.end(r.body);
  };

  return {
    name: 'moon-backend',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); }
  };
}
