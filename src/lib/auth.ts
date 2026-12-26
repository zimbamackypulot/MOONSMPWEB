import { writable, get } from 'svelte/store';
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider, updateProfile } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, query, where, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { firebaseOn, fbAuth, fbDb, ADMIN_EMAIL } from './firebase';
import { checkEmail } from './emailCheck';

export type Role = 'Admin' | 'Uploader' | 'Viewer';
export interface AuthUser { email: string; displayName: string; role: Role }
export interface AccountRow extends AuthUser { createdAt: string }

/** The signed-in user (null = visitor) and whether the first session check has finished. */
export const user = writable<AuthUser | null>(null);
export const authReady = writable(false);

// ───────────────────────── Node/Vercel backend (cookie sessions) ─────────────────────────
async function call<T>(method: string, url: string, payload?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(url, { method, headers: payload ? { 'Content-Type': 'application/json' } : undefined, body: payload ? JSON.stringify(payload) : undefined, credentials: 'same-origin' }); }
  catch { throw new Error('Account server unreachable. Make sure the site is running with npm run dev.'); }
  let data: any = {}; try { data = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

// ───────────────────────── Firebase (Auth + Firestore) ─────────────────────────
let registering = false, unProfile: Unsubscribe | null = null;
const fbMsg = (e: any): string => {
  switch (e?.code) {
    case 'auth/invalid-credential': case 'auth/wrong-password': case 'auth/user-not-found': case 'auth/invalid-login-credentials': return 'Invalid email or password';
    case 'auth/email-already-in-use': return 'That email is already taken';
    case 'auth/weak-password': return 'Password must be at least 8 characters';
    case 'auth/too-many-requests': return 'Too many attempts. Try again in a few minutes.';
    case 'auth/network-request-failed': return 'Network problem. Check your connection.';
    case 'auth/operation-not-allowed': return 'Email/password sign-in is not enabled in Firebase (Authentication → Sign-in method).';
    case 'permission-denied': return 'Not allowed. Check the Firestore rules are published.';
    default: return e?.message ? String(e.message).replace(/^Firebase: /, '') : 'Request failed';
  }
};
const toUser = (d: any): AuthUser => ({ email: d.email, displayName: d.displayName, role: d.role });

function watchProfile(uid: string) {
  unProfile?.(); unProfile = null;
  unProfile = onSnapshot(doc(fbDb!, 'users', uid), snap => {
    if (registering) return;
    if (!snap.exists()) { user.set(null); signOut(fbAuth!); return; }   // account removed by an admin
    user.set(toUser(snap.data()));
  }, () => { /* offline / denied: keep last known */ });
}

export async function loadSession() {
  if (!firebaseOn) {
    try { user.set((await call<{ user: AuthUser | null }>('GET', '/api/auth/me')).user); } catch { user.set(null); }
    authReady.set(true); return;
  }
  await new Promise<void>(resolve => {
    let first = true;
    onAuthStateChanged(fbAuth!, async fu => {
      if (registering) return;
      if (!fu) { unProfile?.(); unProfile = null; user.set(null); }
      else {
        try {
          const snap = await getDoc(doc(fbDb!, 'users', fu.uid));
          if (!snap.exists()) { await signOut(fbAuth!); user.set(null); }
          else { user.set(toUser(snap.data())); watchProfile(fu.uid); }
        } catch { user.set(null); }
      }
      if (first) { first = false; authReady.set(true); resolve(); }
    });
  });
}

export async function login(email: string, password: string) {
  if (!firebaseOn) { const r = await call<{ user: AuthUser }>('POST', '/api/auth/login', { email, password }); user.set(r.user); return r.user; }
  try {
    const cred = await signInWithEmailAndPassword(fbAuth!, email.trim().toLowerCase(), password);
    const snap = await getDoc(doc(fbDb!, 'users', cred.user.uid));
    if (!snap.exists()) { await signOut(fbAuth!); throw new Error('This account has been removed.'); }
    user.set(toUser(snap.data())); watchProfile(cred.user.uid); return get(user)!;
  } catch (e) { throw new Error(e instanceof Error && !(e as any).code ? e.message : fbMsg(e)); }
}

export async function register(displayName: string, email: string, password: string) {
  if (!firebaseOn) { const r = await call<{ user: AuthUser }>('POST', '/api/auth/register', { displayName, email, password }); user.set(r.user); return r.user; }
  email = email.trim().toLowerCase(); displayName = displayName.trim().slice(0, 60);
  const bad = await checkEmail(email); if (bad) throw new Error(bad);
  if (displayName.length < 2) throw new Error('Please enter your name');
  if (password.length < 8 || password.length > 128) throw new Error('Password must be at least 8 characters');
  registering = true;
  try {
    const cred = await createUserWithEmailAndPassword(fbAuth!, email, password);
    const profile = { email, displayName, role: email === ADMIN_EMAIL ? 'Admin' : 'Viewer', createdAt: new Date().toISOString() };
    try { await setDoc(doc(fbDb!, 'users', cred.user.uid), profile); }
    catch (e) { await cred.user.delete().catch(() => {}); throw e; }
    updateProfile(cred.user, { displayName }).catch(() => {});
    user.set(toUser(profile)); registering = false; watchProfile(cred.user.uid); return get(user)!;
  } catch (e) { throw new Error(e instanceof Error && !(e as any).code ? e.message : fbMsg(e)); }
  finally { registering = false; }
}

export async function logout() {
  if (!firebaseOn) { try { await call('POST', '/api/auth/logout'); } finally { user.set(null); } return; }
  unProfile?.(); unProfile = null;
  try { await signOut(fbAuth!); } finally { user.set(null); }
}

export async function changePassword(current: string, next: string) {
  if (!firebaseOn) return call('POST', '/api/auth/password', { current, next });
  const fu = fbAuth!.currentUser; if (!fu?.email) throw new Error('Please log in');
  if (next.length < 8 || next.length > 128) throw new Error('New password must be at least 8 characters');
  if (next === current) throw new Error('New password must be different');
  try { await reauthenticateWithCredential(fu, EmailAuthProvider.credential(fu.email, current)); }
  catch (e: any) { throw new Error(e?.code === 'auth/too-many-requests' ? fbMsg(e) : 'Current password is incorrect'); }
  try { await updatePassword(fu, next); } catch (e) { throw new Error(fbMsg(e)); }
}

export async function listUsers(): Promise<AccountRow[]> {
  if (!firebaseOn) return (await call<{ users: AccountRow[] }>('GET', '/api/auth/users')).users;
  try { return (await getDocs(collection(fbDb!, 'users'))).docs.map(d => ({ ...toUser(d.data()), createdAt: d.data().createdAt as string })).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
  catch (e) { throw new Error(fbMsg(e)); }
}
async function profileRef(email: string) {
  const q = await getDocs(query(collection(fbDb!, 'users'), where('email', '==', email.toLowerCase())));
  if (q.empty) throw new Error('User not found'); return q.docs[0];
}
export async function setUserRole(email: string, role: Role) {
  if (!firebaseOn) return call('PATCH', `/api/auth/users/${encodeURIComponent(email)}`, { role });
  if (!['Admin', 'Uploader', 'Viewer'].includes(role)) throw new Error('Invalid role');
  try {
    const target = await profileRef(email);
    if (target.data().role === 'Admin' && role !== 'Admin') {
      const admins = (await getDocs(query(collection(fbDb!, 'users'), where('role', '==', 'Admin')))).size;
      if (admins <= 1) throw new Error('There must be at least one Admin');
    }
    await updateDoc(target.ref, { role });
  } catch (e) { throw new Error(e instanceof Error && !(e as any).code ? e.message : fbMsg(e)); }
}
export async function deleteUser(email: string) {
  if (!firebaseOn) return call('DELETE', `/api/auth/users/${encodeURIComponent(email)}`);
  try {
    if (email.toLowerCase() === get(user)?.email) throw new Error('You cannot delete your own account');
    await deleteDoc((await profileRef(email)).ref);
  } catch (e) { throw new Error(e instanceof Error && !(e as any).code ? e.message : fbMsg(e)); }
}
