import crypto from 'node:crypto';
import { promisify } from 'node:util';
import dns from 'node:dns/promises';

/**
 * Framework-agnostic backend shared by the Vite dev server (file store + SSE) and Vercel (Upstash Redis + polling).
 *  State     GET /api/state, GET /api/state?meta=1&cid=…, GET|PUT /api/state/:key, DELETE /api/state (Admin)
 *  Accounts  POST /api/auth/register|login|logout, GET /api/auth/me, GET /api/auth/users, PATCH|DELETE /api/auth/users/:email (Admin)
 * Passwords: scrypt + random salt. Sessions: random token in an HttpOnly cookie, only its SHA-256 is stored.
 * NOTE: /api/state is not access-controlled — replace with a real backend before handling anything sensitive.
 */
export type Role = 'Admin' | 'Uploader' | 'Viewer';
export interface User { email: string; displayName: string; role: Role; salt: string; hash: string; createdAt: string }
export interface Session { u: string; exp: number }
export interface Attempt { n: number; reset: number }

export interface Store {
  /** how clients receive changes: 'sse' (dev server) or 'poll' (serverless) */
  mode: 'sse' | 'poll';
  getUsers(): Promise<User[]>; putUsers(u: User[]): Promise<void>;
  getSession(h: string): Promise<Session | null>; putSession(h: string, s: Session, email: string): Promise<void>; delSession(h: string): Promise<void>; delSessionsOf(email: string): Promise<void>;
  getState(): Promise<Record<string, unknown>>; getKey(k: string): Promise<unknown>;
  setKey(k: string, v: unknown): Promise<number>; resetState(): Promise<void>;
  versions(): Promise<{ ver: Record<string, number>; epoch: number }>;
  getAttempt(k: string): Promise<Attempt | null>; putAttempt(k: string, a: Attempt): Promise<void>; delAttempt(k: string): Promise<void>;
  /** records that a client is online and returns the number of online clients */
  touch(cid: string, write: boolean): Promise<number>;
}
export interface Hooks { onUpdate?(key: string, value: unknown): void; onReset?(): void }
export interface Req { method: string; url: string; headers: Record<string, string | undefined>; ip: string; body: string }
export interface Res { status: number; headers: Record<string, string | string[]>; body: string }

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const DISPOSABLE = new Set(['mailinator.com', 'guerrillamail.com', 'guerrillamail.net', '10minutemail.com', 'tempmail.com', 'temp-mail.org', 'yopmail.com', 'trashmail.com', 'sharklasers.com', 'getnada.com', 'throwawaymail.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'mailnesia.com', 'mintemail.com']);
const TYPOS: Record<string, string> = { 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gnail.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com' };
const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const SESSION_MS = 7 * 86400000;

/** Returns an error message, or '' when the address looks real: valid syntax, not disposable, domain can receive mail (MX/A lookup). */
async function checkEmail(email: string): Promise<string> {
  if (email.length > 254 || email.includes('..') || !EMAIL_RE.test(email)) return 'Please enter a valid email address';
  const domain = email.split('@')[1];
  if (TYPOS[domain]) return `Did you mean ${email.split('@')[0]}@${TYPOS[domain]}?`;
  if (DISPOSABLE.has(domain)) return 'Disposable email addresses are not allowed';
  try { if ((await dns.resolveMx(domain)).length) return ''; } catch (e: any) { if (!['ENODATA', 'ENOTFOUND'].includes(e?.code)) return ''; /* DNS unreachable: cannot verify, allow */ }
  try { if ((await dns.resolve4(domain)).length) return ''; } catch (e: any) { if (!['ENODATA', 'ENOTFOUND'].includes(e?.code)) return ''; }
  return 'That email domain does not exist or cannot receive mail';
}

const pub = (u: User) => ({ email: u.email, displayName: u.displayName, role: u.role });
const hashPw = async (pw: string, salt: Buffer) => (await scrypt(pw, salt, 64)).toString('hex');

export async function handle(req: Req, store: Store, hooks: Hooks = {}): Promise<Res | null> {
  const [url, qs = ''] = req.url.split('?');
  if (!url.startsWith('/api/')) return null;
  const query = new URLSearchParams(qs);
  const out: Res = { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: '' };
  const json = (status: number, data: unknown): Res => { out.status = status; out.body = JSON.stringify(data); return out; };
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  const cookieToken = /(?:^|;\s*)moon_session=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];

  try {
    const origin = req.headers.origin;
    if (origin && req.method !== 'GET') {
      try { if (new URL(origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) return json(403, { error: 'Cross-origin request blocked' }); }
      catch { return json(403, { error: 'Bad origin' }); }
    }
    const users = await store.getUsers();
    let me: User | null = null;
    if (cookieToken) {
      const s = await store.getSession(sha(cookieToken));
      if (s && s.exp < Date.now()) await store.delSession(sha(cookieToken));
      else if (s) me = users.find(u => u.email === s.u) ?? null;
    }
    const startSession = async (u: User) => {
      const t = crypto.randomBytes(32).toString('hex');
      await store.putSession(sha(t), { u: u.email, exp: Date.now() + SESSION_MS }, u.email);
      out.headers['Set-Cookie'] = `moon_session=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}${secure}`;
    };

    // ---------- accounts ----------
    if (url.startsWith('/api/auth/')) {
      if (url === '/api/auth/me' && req.method === 'GET') return json(200, { user: me ? pub(me) : null });
      if (url === '/api/auth/logout' && req.method === 'POST') {
        if (cookieToken) await store.delSession(sha(cookieToken));
        out.headers['Set-Cookie'] = `moon_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`; return json(200, { ok: true });
      }
      if (url === '/api/auth/register' && req.method === 'POST') {
        if (req.body.length > 20000) return json(413, { error: 'Request too large' });
        const b = JSON.parse(req.body || '{}');
        const email = String(b.email ?? '').trim().toLowerCase(), displayName = String(b.displayName ?? '').trim().slice(0, 60), password = String(b.password ?? '');
        { const bad = await checkEmail(email); if (bad) return json(400, { error: bad }); }
        if (displayName.length < 2) return json(400, { error: 'Please enter your name' });
        if (password.length < 8 || password.length > 128) return json(400, { error: 'Password must be at least 8 characters' });
        if (users.some(u => u.email.toLowerCase() === email)) return json(409, { error: 'That email is already taken' });
        const salt = crypto.randomBytes(16);
        const u: User = { email, displayName, role: (process.env.ADMIN_EMAIL ? process.env.ADMIN_EMAIL.trim().toLowerCase() === email : users.length === 0) ? 'Admin' : 'Viewer', salt: salt.toString('hex'), hash: await hashPw(password, salt), createdAt: new Date().toISOString() };
        await store.putUsers([...users, u]); await startSession(u); return json(201, { user: pub(u) });
      }
      if (url === '/api/auth/login' && req.method === 'POST') {
        if (req.body.length > 20000) return json(413, { error: 'Request too large' });
        const b = JSON.parse(req.body || '{}');
        const email = String(b.email ?? '').trim().toLowerCase(), password = String(b.password ?? '');
        const key = `${req.ip}|${email}`;
        const a = await store.getAttempt(key);
        if (a && a.reset > Date.now() && a.n >= 5) return json(429, { error: 'Too many attempts. Try again in a few minutes.' });
        const u = users.find(x => x.email.toLowerCase() === email);
        const salt = u ? Buffer.from(u.salt, 'hex') : Buffer.alloc(16);
        const h = Buffer.from(await hashPw(password, salt), 'hex');
        if (!u || !crypto.timingSafeEqual(h, Buffer.from(u.hash, 'hex'))) {
          await store.putAttempt(key, a && a.reset > Date.now() ? { n: a.n + 1, reset: a.reset } : { n: 1, reset: Date.now() + 5 * 60000 });
          return json(401, { error: 'Invalid email or password' });
        }
        await store.delAttempt(key); await startSession(u); return json(200, { user: pub(u) });
      }
      if (url === '/api/auth/password' && req.method === 'POST') {
        if (!me) return json(401, { error: 'Please log in' });
        const b = JSON.parse(req.body || '{}'); const current = String(b.current ?? ''), next = String(b.next ?? '');
        const key = `pw|${me.email}`; const a = await store.getAttempt(key);
        if (a && a.reset > Date.now() && a.n >= 5) return json(429, { error: 'Too many attempts. Try again in a few minutes.' });
        const ok = crypto.timingSafeEqual(Buffer.from(await hashPw(current, Buffer.from(me.salt, 'hex')), 'hex'), Buffer.from(me.hash, 'hex'));
        if (!ok) { await store.putAttempt(key, a && a.reset > Date.now() ? { n: a.n + 1, reset: a.reset } : { n: 1, reset: Date.now() + 5 * 60000 }); return json(400, { error: 'Current password is incorrect' }); }
        if (next.length < 8 || next.length > 128) return json(400, { error: 'New password must be at least 8 characters' });
        if (next === current) return json(400, { error: 'New password must be different' });
        await store.delAttempt(key);
        const salt = crypto.randomBytes(16); me.salt = salt.toString('hex'); me.hash = await hashPw(next, salt);
        await store.putUsers(users);
        await store.delSessionsOf(me.email); await startSession(me);   // sign out other devices, keep this one
        return json(200, { ok: true });
      }
      if (!me) return json(401, { error: 'Please log in' });
      if (me.role !== 'Admin') return json(403, { error: 'Admins only' });
      if (url === '/api/auth/users' && req.method === 'GET') return json(200, { users: users.map(u => ({ ...pub(u), createdAt: u.createdAt })) });
      const m = /^\/api\/auth\/users\/([^/]+)$/.exec(url);
      if (m) {
        let want = ''; try { want = decodeURIComponent(m[1]).toLowerCase(); } catch { /* bad escape */ }
        const target = users.find(u => u.email === want); if (!target) return json(404, { error: 'User not found' });
        const admins = users.filter(u => u.role === 'Admin').length;
        if (req.method === 'PATCH') {
          const role = JSON.parse(req.body || '{}').role as Role;
          if (!['Admin', 'Uploader', 'Viewer'].includes(role)) return json(400, { error: 'Invalid role' });
          if (target.role === 'Admin' && role !== 'Admin' && admins <= 1) return json(400, { error: 'There must be at least one Admin' });
          target.role = role; await store.putUsers(users); return json(200, { user: pub(target) });
        }
        if (req.method === 'DELETE') {
          if (target.email === me.email) return json(400, { error: 'You cannot delete your own account' });
          await store.putUsers(users.filter(u => u !== target)); await store.delSessionsOf(target.email); return json(200, { ok: true });
        }
      }
      return json(404, { error: 'not found' });
    }

    // ---------- shared state ----------
    if (url === '/api/state' && req.method === 'GET') {
      if (query.get('meta')) {
        const { ver, epoch } = await store.versions();
        const presence = await store.touch(query.get('cid') || req.ip, query.get('p') === '1');
        return json(200, { mode: store.mode, ver, epoch, presence });
      }
      return json(200, await store.getState());
    }
    if (url === '/api/state' && req.method === 'DELETE') {
      if (me?.role !== 'Admin') return json(403, { error: 'Admins only' });
      await store.resetState(); hooks.onReset?.(); return json(200, { ok: true });
    }
    const m = url.match(/^\/api\/state\/([\w-]+)$/);
    if (m && req.method === 'GET') return json(200, { value: (await store.getKey(m[1])) ?? null });
    if (m && req.method === 'PUT') {
      const value = JSON.parse(req.body);
      const ver = await store.setKey(m[1], value); hooks.onUpdate?.(m[1], value);
      return json(200, { ok: true, ver });
    }
    return json(404, { error: 'not found' });
  } catch (e) { return json(400, { error: e instanceof SyntaxError ? 'Invalid JSON' : String(e instanceof Error ? e.message : e) }); }
}
