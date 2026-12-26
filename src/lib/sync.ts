import { writable, get, type Writable } from 'svelte/store';
import { load, save } from './storage';

/** true while the realtime connection to the server is open */
export const live = writable(false);
/** number of browsers/tabs currently connected */
export const presence = writable(0);

const entries = new Map<string, { store: Writable<any>; last: string }>();
let started = false, es: EventSource | null = null;

async function push(key: string, json: string) {
  try { await fetch(`/api/state/${key}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json }); } catch { /* offline: stays in localStorage */ }
}
function apply(key: string, value: unknown) {
  const e = entries.get(key); if (!e) return;
  const json = JSON.stringify(value);
  if (json === e.last) return;     // already have it (our own echo)
  e.last = json; e.store.set(value);
}

async function start() {
  if (started || typeof window === 'undefined') return; started = true;
  try {
    const remote: Record<string, unknown> = await (await fetch('/api/state')).json();
    for (const [key, e] of entries) { if (key in remote) apply(key, remote[key]); else push(key, e.last); }   // seed server with local data
  } catch { started = false; setTimeout(start, 4000); return; }
  es = new EventSource('/api/events');
  es.onopen = () => live.set(true);
  es.onerror = () => live.set(false);   // EventSource retries by itself
  es.addEventListener('update', ev => { const { key, value } = JSON.parse((ev as MessageEvent).data); apply(key, value); });
  es.addEventListener('presence', ev => presence.set(JSON.parse((ev as MessageEvent).data).count));
  es.addEventListener('reset', () => { Object.keys(localStorage).filter(k => k.startsWith('moon-dims:')).forEach(k => localStorage.removeItem(k)); location.reload(); });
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
