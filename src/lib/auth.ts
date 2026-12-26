import { writable } from 'svelte/store';

export type Role = 'Admin' | 'Uploader' | 'Viewer';
export interface AuthUser { email: string; displayName: string; role: Role }
export interface AccountRow extends AuthUser { createdAt: string }

/** The signed-in user (null = visitor) and whether the first session check has finished. */
export const user = writable<AuthUser | null>(null);
export const authReady = writable(false);

async function call<T>(method: string, url: string, payload?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { method, headers: payload ? { 'Content-Type': 'application/json' } : undefined, body: payload ? JSON.stringify(payload) : undefined, credentials: 'same-origin' }); }
  catch { throw new Error('Account server unreachable. Make sure the site is running with npm run dev.'); }
  let data: any = {}; try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export async function loadSession() {
  try { user.set((await call<{ user: AuthUser | null }>('GET', '/api/auth/me')).user); } catch { user.set(null); }
  authReady.set(true);
}
export async function login(email: string, password: string) { const r = await call<{ user: AuthUser }>('POST', '/api/auth/login', { email, password }); user.set(r.user); return r.user; }
export async function register(displayName: string, email: string, password: string) { const r = await call<{ user: AuthUser }>('POST', '/api/auth/register', { displayName, email, password }); user.set(r.user); return r.user; }
export async function logout() { try { await call('POST', '/api/auth/logout'); } finally { user.set(null); } }
export const changePassword = (current: string, next: string) => call('POST', '/api/auth/password', { current, next });
export const listUsers = async () => (await call<{ users: AccountRow[] }>('GET', '/api/auth/users')).users;
export const setUserRole = (email: string, role: Role) => call('PATCH', `/api/auth/users/${encodeURIComponent(email)}`, { role });
export const deleteUser = (email: string) => call('DELETE', `/api/auth/users/${encodeURIComponent(email)}`);
