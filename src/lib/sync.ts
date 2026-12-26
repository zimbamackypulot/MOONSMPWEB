import { writable, get, type Writable } from 'svelte/store';
import { load, save } from './storage';
import { doc, setDoc, getDocs, deleteDoc, collection, onSnapshot, query, where, getCountFromServer } from 'firebase/firestore';
import { firebaseOn, fbDb } from './firebase';
import { user } from './auth';

/** true while the realtime connection to the server is open */
export const live = writable(false);
/** number of browsers/tabs currently connected */
export const presence = writable(0);

const entries = new Map<string, { store: Writable<any>; last: string }>();
let started = false, es: EventSource | null = null;

const known: Record<string, number> = {};   // last version seen per key (polling mode)
let epoch: number | null = null;
const cid = Math.random().toString(36).slice(2) + Date.now().toString(36);

async function push(key: string, json: string) {
  if (firebaseOn) { try { await setDoc(doc(fbDb!, 'state', key), { json }); missing.delete(key); } catch { /* not allowed yet / offline: stays in localStorage */ } return; }
  try {
    const r = await fetch(`/api/state/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json });
    const d = await r.json().catch(() => null); if (d?.ver) known[key] = d.ver;
  } catch { /* offline: stays in localStorage */ }
}
function apply(key: string, value: unknown) {
  const e = entries.get(key); if (!e) return;
  const json = JSON.stringify(value);
  if (json === e.last) return;     // already have it (our own echo)
  e.last = json; e.store.set(value);
}
function wipeAndReload() { Object.keys(localStorage).filter(k => k.startsWith('moon-dims:')).forEach(k => localStorage.removeItem(k)); location.reload(); }

/** Serverless hosting cannot hold a live connection open, so ask for changed keys every couple of seconds. */
// ───────────── Firebase mode: Firestore snapshots give true realtime (no polling) ─────────────
const missing = new Set<string>();   // keys whose document does not exist yet (seeded once we are allowed to write)
const listening = new Set<string>();
function listenKey(key: string) {
  if (listening.has(key)) return; listening.add(key);
  onSnapshot(doc(fbDb!, 'state', key), snap => {
    live.set(true);
    if (snap.metadata.hasPendingWrites) return;
    if (snap.exists()) { missing.delete(key); try { apply(key, JSON.parse(snap.data().json)); } catch { /* bad doc */ } }
    else if (!snap.metadata.fromCache) { missing.add(key); const e = entries.get(key); if (e) push(key, e.last); }   // seed with local data
  }, () => live.set(false));
}
function startFirebase() {
  for (const key of entries.keys()) listenKey(key);
  user.subscribe(u => { if (u) for (const key of [...missing]) { const e = entries.get(key); if (e) push(key, e.last); } });
  let firstReset = true, lastReset = 0;
  onSnapshot(doc(fbDb!, 'meta', 'reset'), snap => {
    const t = snap.exists() ? Number(snap.data().t) : 0;
    if (firstReset) { firstReset = false; lastReset = t; return; }
    if (t !== lastReset) { lastReset = t; wipeAndReload(); }
  }, () => {});
  const beat = async () => {
    if (document.hidden) return;
    try {
      await setDoc(doc(fbDb!, 'presence', cid), { t: Date.now() });
      presence.set((await getCountFromServer(query(collection(fbDb!, 'presence'), where('t', '>', Date.now() - 70000)))).data().count);
    } catch { /* presence is best-effort */ }
  };
  beat(); setInterval(beat, 30000);
}

let ticks = 0;
async function poll() {
  try {
    if (document.hidden) return;
    const m = await (await fetch(`/api/state?meta=1&cid=${cid}${ticks++ % 5 === 0 ? '&p=1' : ''}`)).json();
    live.set(true); presence.set(m.presence ?? 0);
    if (epoch !== null && m.epoch !== epoch) { wipeAndReload(); return; }
    epoch = m.epoch;
    for (const [key, v] of Object.entries(m.ver as Record<string, number>)) {
      if (known[key] === v) continue;
      known[key] = v;
      const r = await (await fetch(`/api/state/${key}`)).json();
      if (r.value !== null) apply(key, r.value);
    }
  } catch { live.set(false); }
}

async function start() {
  if (started || typeof window === 'undefined') return; started = true;
  if (firebaseOn) { startFirebase(); return; }
  let mode = 'sse';
  try {
    const m = await (await fetch(`/api/state?meta=1&p=1&cid=${cid}`)).json();
    if (!m || typeof m.mode !== 'string') throw new Error('no backend');
    mode = m.mode; epoch = m.epoch; Object.assign(known, m.ver);
    const remote: Record<string, unknown> = await (await fetch('/api/state')).json();
    for (const [key, e] of entries) { if (key in remote) apply(key, remote[key]); else push(key, e.last); }   // seed server with local data
  } catch { started = false; live.set(false); setTimeout(start, 4000); return; }
  if (mode === 'poll') { live.set(true); setInterval(poll, 4000); document.addEventListener('visibilitychange', poll); return; }
  es = new EventSource('/api/events');
  es.onopen = () => live.set(true);
  es.onerror = () => live.set(false);   // EventSource retries by itself
  es.addEventListener('update', ev => { const { key, value } = JSON.parse((ev as MessageEvent).data); apply(key, value); });
  es.addEventListener('presence', ev => presence.set(JSON.parse((ev as MessageEvent).data).count));
  es.addEventListener('reset', wipeAndReload);
}

/** A store that persists to localStorage AND syncs live with every other connected client. */
export function synced<T>(key: string, initial: T): Writable<T> {
  const store = writable<T>(load(key, initial));
  const entry = { store, last: JSON.stringify(get(store)) };
  entries.set(key, entry);
  if (firebaseOn && started) listenKey(key);
  store.subscribe(v => {
    save(key, v);
    const json = JSON.stringify(v);
    if (json === entry.last) return;
    entry.last = json; push(key, json);
  });
  queueMicrotask(start);
  return store;
}

export async function resetShared() {
  if (firebaseOn) {
    try { const snap = await getDocs(collection(fbDb!, 'state')); await Promise.all(snap.docs.map(d => deleteDoc(d.ref))); await setDoc(doc(fbDb!, 'meta', 'reset'), { t: Date.now() }); } catch { /* ignore */ }
    return;
  }
  try { await fetch('/api/state', { method: 'DELETE' }); } catch { /* ignore */ }
}
