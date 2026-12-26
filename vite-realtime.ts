import type { Plugin, Connect } from 'vite';
import type { ServerResponse, IncomingMessage } from 'node:http';
import { promises as fs } from 'node:fs';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import dns from 'node:dns/promises';

/**
 * Tiny backend used by the portal (dev + preview server):
 *  Realtime state  GET/DELETE /api/state, PUT /api/state/:key, GET /api/events (Server-Sent Events)
 *  Accounts        POST /api/auth/register|login|logout, GET /api/auth/me,
 *                  GET /api/auth/users, PATCH|DELETE /api/auth/users/:email (Admin only)
 * Passwords are hashed with scrypt (random salt); sessions are random tokens in an HttpOnly cookie
 * (only a SHA-256 of the token is stored). Data lives in ./data/*.json.
 * NOTE: /api/state itself is not access-controlled — replace this with a real backend before production.
 */
type Role = 'Admin' | 'Uploader' | 'Viewer';
interface User { email: string; displayName: string; role: Role; salt: string; hash: string; createdAt: string }
const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const DISPOSABLE = new Set(['mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'mailnesia.com', 'mintemail.com']);
const TYPOS: Record<string, string> = { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com' };
const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
/** Returns an error message, or '' when the address looks real: valid syntax, not disposable, and its domain can receive mail (MX/A lookup). */
async function checkEmail(email: string): Promise<string> {
  if (email.length > 254 || email.includes('..') || !EMAIL_RE.test(email)) return 'Please enter a valid email address';
  const domain = email.split('@')[1];
  if (TYPOS[domain]) return `Did you mean ${email.split('@')[0]}@${TYPOS[domain]}?`;
  if (DISPOSABLE.has(domain)) return 'Disposable email addresses are not allowed';
  try { if ((await dns.resolveMx(domain)).length) return ''; } catch (e: any) { if (!['ENODATA', 'ENOTFOUND'].includes(e?.code)) return ''; /* DNS unreachable: cannot verify, allow */ }
  try { if ((await dns.resolve4(domain)).length) return ''; } catch (e: any) { if (!['ENODATA', 'ENOTFOUND'].includes(e?.code)) return ''; }
  return 'That email domain does not exist or cannot receive mail';
}
const SESSION_MS = 7 * 86400000;

export function realtime(): Plugin {
  const dir = path.resolve(process.cwd(), 'data');
  const files = { state: path.join(dir, 'state.json'), users: path.join(dir, 'users.json'), sessions: path.join(dir, 'sessions.json') };
  let state: Record<string, unknown> = {}, users: User[] = [], sessions: Record<string, { u: string; exp: number }> = {};
  const clients = new Set<ServerResponse>();
  let ready: Promise<void> | null = null; const timers: Record<string, NodeJS.Timeout> = {};
  const attempts = new Map<string, { n: number; reset: number }>();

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
  const body = (req: IncomingMessage, max = 15e6) => new Promise<string>((resolve, reject) => {
    let t = '', n = 0;
    req.on('data', (c: Buffer) => { n += c.length; if (n > max) { reject(new Error('Request too large')); req.destroy(); } else t += c; });
    req.on('end', () => resolve(t)); req.on('error', reject);
  });
  const json = (res: ServerResponse, code: number, data: unknown) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
  const pub = (u: User) => ({ email: u.email, displayName: u.displayName, role: u.role });

  const cookieToken = (req: IncomingMessage) => /(?:^|;\s*)moon_session=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
  const sessionUser = (req: IncomingMessage): User | null => {
    const t = cookieToken(req); if (!t) return null;
    const s = sessions[sha(t)]; if (!s) return null;
    if (s.exp < Date.now()) { delete sessions[sha(t)]; persist('sessions'); return null; }
    return users.find(u => u.email === s.u) ?? null;
  };
  const startSession = (res: ServerResponse, u: User) => {
    const t = crypto.randomBytes(32).toString('hex');
    sessions[sha(t)] = { u: u.email, exp: Date.now() + SESSION_MS }; persist('sessions');
    res.setHeader('Set-Cookie', `moon_session=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}`);
  };
  const endSessionsOf = (email: string) => { for (const k of Object.keys(sessions)) if (sessions[k].u === email) delete sessions[k]; persist('sessions'); };
  const hashPw = async (pw: string, salt: Buffer) => (await scrypt(pw, salt, 64)).toString('hex');
  const throttled = (key: string) => { const a = attempts.get(key); return !!a && a.reset > Date.now() && a.n >= 5; };
  const fail = (key: string) => { const a = attempts.get(key); if (a && a.reset > Date.now()) a.n++; else attempts.set(key, { n: 1, reset: Date.now() + 5 * 60000 }); };

  async function auth(req: IncomingMessage, res: ServerResponse, url: string): Promise<void> {
    const origin = req.headers.origin;
    if (origin && req.method !== 'GET') { try { if (new URL(origin).host !== req.headers.host) return json(res, 403, { error: 'Cross-origin request blocked' }); } catch { return json(res, 403, { error: 'Bad origin' }); } }
    const me = sessionUser(req);

    if (url === '/api/auth/me' && req.method === 'GET') return json(res, 200, { user: me ? pub(me) : null });
    if (url === '/api/auth/logout' && req.method === 'POST') {
      const t = cookieToken(req); if (t) { delete sessions[sha(t)]; persist('sessions'); }
      res.setHeader('Set-Cookie', 'moon_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0'); return json(res, 200, { ok: true });
    }
    if (url === '/api/auth/register' && req.method === 'POST') {
      const b = JSON.parse((await body(req, 20000)) || '{}');
      const email = String(b.email ?? '').trim().toLowerCase(), displayName = String(b.displayName ?? '').trim().slice(0, 60), password = String(b.password ?? '');
      { const bad = await checkEmail(email); if (bad) return json(res, 400, { error: bad }); }
      if (displayName.length < 2) return json(res, 400, { error: 'Please enter your name' });
      if (password.length < 8 || password.length > 128) return json(res, 400, { error: 'Password must be at least 8 characters' });
      if (users.some(u => u.email.toLowerCase() === email.toLowerCase())) return json(res, 409, { error: 'That email is already taken' });
      const salt = crypto.randomBytes(16);
      const u: User = { email, displayName, role: users.length === 0 ? 'Admin' : 'Viewer', salt: salt.toString('hex'), hash: await hashPw(password, salt), createdAt: new Date().toISOString() };
      users.push(u); persist('users'); startSession(res, u); return json(res, 201, { user: pub(u) });
    }
    if (url === '/api/auth/login' && req.method === 'POST') {
      const b = JSON.parse((await body(req, 20000)) || '{}');
      const email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
      const key = `${req.socket.remoteAddress}|${email.toLowerCase()}`;
      if (throttled(key)) return json(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
      const u = users.find(x => x.email.toLowerCase() === email.toLowerCase());
      const salt = u ? Buffer.from(u.salt, 'hex') : Buffer.alloc(16);
      const h = Buffer.from(await hashPw(password, salt), 'hex');
      if (!u || !crypto.timingSafeEqual(h, Buffer.from(u.hash, 'hex'))) { fail(key); return json(res, 401, { error: 'Invalid email or password' }); }
      attempts.delete(key); startSession(res, u); return json(res, 200, { user: pub(u) });
    }
    // Admin-only user management
    if (!me) return json(res, 401, { error: 'Please log in' });
    if (me.role !== 'Admin') return json(res, 403, { error: 'Admins only' });
    if (url === '/api/auth/users' && req.method === 'GET') return json(res, 200, { users: users.map(u => ({ ...pub(u), createdAt: u.createdAt })) });
    const m = /^\/api\/auth\/users\/([^/]+)$/.exec(url);
    if (m) {
      let want = ''; try { want = decodeURIComponent(m[1]).toLowerCase(); } catch { /* bad escape */ }
      const target = users.find(u => u.email === want); if (!target) return json(res, 404, { error: 'User not found' });
      const admins = users.filter(u => u.role === 'Admin').length;
      if (req.method === 'PATCH') {
        const role = JSON.parse((await body(req, 2000)) || '{}').role as Role;
        if (!['Admin', 'Uploader', 'Viewer'].includes(role)) return json(res, 400, { error: 'Invalid role' });
        if (target.role === 'Admin' && role !== 'Admin' && admins <= 1) return json(res, 400, { error: 'There must be at least one Admin' });
        target.role = role; persist('users'); return json(res, 200, { user: pub(target) });
      }
      if (req.method === 'DELETE') {
        if (target.email === me.email) return json(res, 400, { error: 'You cannot delete your own account' });
        users = users.filter(u => u !== target); endSessionsOf(target.email); persist('users'); return json(res, 200, { ok: true });
      }
    }
    return json(res, 404, { error: 'not found' });
  }

  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    const url = (req.url || '').split('?')[0];
    if (!url.startsWith('/api/')) return next();
    await init();
    try {
      if (url.startsWith('/api/auth/')) return await auth(req, res, url);
      if (url === '/api/events' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write('retry: 2000\n\n');
        clients.add(res); broadcast('presence', { count: clients.size });
        const ping = setInterval(() => res.write(': ping\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); clients.delete(res); broadcast('presence', { count: clients.size }); });
        return;
      }
      if (url === '/api/state' && req.method === 'GET') return json(res, 200, state);
      if (url === '/api/state' && req.method === 'DELETE') {
        if (sessionUser(req)?.role !== 'Admin') return json(res, 403, { error: 'Admins only' });
        state = {}; persist('state'); broadcast('reset', {}); return json(res, 200, { ok: true });
      }
      const m = url.match(/^\/api\/state\/([\w-]+)$/);
      if (m && req.method === 'PUT') {
        state[m[1]] = JSON.parse(await body(req)); persist('state');
        broadcast('update', { key: m[1], value: state[m[1]] });
        return json(res, 200, { ok: true });
      }
      json(res, 404, { error: 'not found' });
    } catch (e) { json(res, 400, { error: e instanceof SyntaxError ? 'Invalid JSON' : String(e instanceof Error ? e.message : e) }); }
  };

  return {
    name: 'moon-backend',
    configureServer(server) { server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(handler); }
  };
}
