import { writable, get, type Writable } from 'svelte/store';
import { load, save } from './storage';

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
  store.subscribe(v => {
    save(key, v);
    const json = JSON.stringify(v);
    if (json === entry.last) return;
    entry.last = json; push(key, json);
  });
  queueMicrotask(start);
  return store;
}

export async function resetShared() { try { await fetch('/api/state', { method: 'DELETE' }); } catch { /* ignore */ } }
