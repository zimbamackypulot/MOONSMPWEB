import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import crypto from 'node:crypto';
import type { Store, User, Session, Attempt } from './core.js';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

/** Store backed by Cloud Firestore. Needs FIREBASE_SERVICE_ACCOUNT = the service-account JSON (one line). */
export function firestoreStore(): Store {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('Database not connected: set FIREBASE_SERVICE_ACCOUNT in Vercel');
  let cred: any; try { cred = JSON.parse(raw); } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON'); }
  if (typeof cred.private_key === 'string') cred.private_key = cred.private_key.replace(/\\n/g, '\n');
  const app = getApps()[0] ?? initializeApp({ credential: cert(cred) });
  const db: Firestore = getFirestore(app);
  const metaUsers = db.doc('meta/users'), metaVer = db.doc('meta/versions');
  const parse = <T,>(v: unknown, d: T): T => { if (typeof v !== 'string') return d; try { return JSON.parse(v) as T; } catch { return d; } };

  return {
    mode: 'poll',
    getUsers: async () => parse<User[]>((await metaUsers.get()).data()?.list, []),
    putUsers: async u => { await metaUsers.set({ list: JSON.stringify(u) }); },
    getSession: async h => { const d = (await db.doc(`sessions/${h}`).get()).data(); return d ? ({ u: d.u, exp: d.exp } as Session) : null; },
    putSession: async (h, s, email) => { await db.doc(`sessions/${h}`).set({ ...s, email }); },
    delSession: async h => { await db.doc(`sessions/${h}`).delete(); },
    delSessionsOf: async email => { const q = await db.collection('sessions').where('email', '==', email).get(); await Promise.all(q.docs.map(d => d.ref.delete())); },
    getState: async () => { const o: Record<string, unknown> = {}; (await db.collection('state').get()).forEach(d => { o[d.id] = parse(d.data().json, null); }); return o; },
    getKey: async k => parse((await db.doc(`state/${k}`).get()).data()?.json, null),
    setKey: async (k, v) => db.runTransaction(async t => {
      const cur = (await t.get(metaVer)).data() ?? {};
      const ver = { ...(cur.ver ?? {}) } as Record<string, number>; ver[k] = (ver[k] ?? 0) + 1;
      t.set(metaVer, { ver, epoch: cur.epoch ?? 0 }); t.set(db.doc(`state/${k}`), { json: JSON.stringify(v) });
      return ver[k];
    }),
    resetState: async () => {
      const snap = await db.collection('state').get(); await Promise.all(snap.docs.map(d => d.ref.delete()));
      const cur = (await metaVer.get()).data() ?? {}; await metaVer.set({ ver: {}, epoch: (cur.epoch ?? 0) + 1 });
    },
    versions: async () => { const d = (await metaVer.get()).data() ?? {}; return { ver: (d.ver ?? {}) as Record<string, number>, epoch: Number(d.epoch ?? 0) }; },
    getAttempt: async k => { const d = (await db.doc(`attempts/${sha(k)}`).get()).data(); return d ? ({ n: d.n, reset: d.reset } as Attempt) : null; },
    putAttempt: async (k, a) => { await db.doc(`attempts/${sha(k)}`).set(a); },
    delAttempt: async k => { await db.doc(`attempts/${sha(k)}`).delete(); },
    touch: async (cid, write) => {
      const now = Date.now();
      if (write) await db.doc(`presence/${sha(cid)}`).set({ t: now });
      return (await db.collection('presence').where('t', '>', now - 45000).count().get()).data().count;
    }
  };
}
