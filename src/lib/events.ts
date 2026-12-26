import { readable } from 'svelte/store';
import { synced } from './sync';
import { toast } from './stores';

export type EventCategory = 'Community' | 'Government' | 'Court' | 'Public works' | 'Celebration' | 'Meeting';
export type EventStatus = 'Upcoming' | 'Happening now' | 'Completed';
export interface EventTicket { name: string; price: string }
export interface EventImage { src: string; caption: string }
export interface PortalEvent {
  id: string; title: string; category: EventCategory; date: string; startTime: string; endTime: string;
  location: string; organizer: string; description: string; createdBy: string; createdAt: string;
  dressCode?: string; tickets?: EventTicket[]; images?: EventImage[];
}
export const EVENT_CATEGORIES: EventCategory[] = ['Community', 'Government', 'Court', 'Public works', 'Celebration', 'Meeting'];

const day = (offset: number) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const mk = (id: string, offset: number, title: string, category: EventCategory, startTime: string, endTime: string, location: string, organizer: string, description: string, extra: Partial<PortalEvent> = {}, date = day(offset)): PortalEvent =>
  ({ id, title, category, date, startTime, endTime, location, organizer, description, createdBy: 'DIMS Admin', createdAt: new Date().toISOString(), ...extra });

const seed: PortalEvent[] = [
  mk('EV-007', 0, 'Butterfly Spectacle — Prom 2027', 'Celebration', '19:00', '', 'Grand Ballroom', 'Office of the President',
    'An announcement of the annual prom: a night of metamorphosis, elegance and enchantment. Tickets and reservations are now open — an official Moon SMP event.',
    { dressCode: 'Formal evening attire & masked elegance',
      tickets: [{ name: 'General Admission', price: '24,000 SCU' }, { name: 'VIP Entry', price: '24,000 SCU' }, { name: 'Officer / Staff', price: 'Complimentary' }],
      images: [{ src: '/event/prom-2027-poster.jpg', caption: 'Official poster' }, { src: '/event/prom-2027-tickets.jpg', caption: 'Admission tickets (sample preview)' }] }, '2027-01-03')
];

/** Shared (realtime) list of recorded events. */
export const eventStore = synced<PortalEvent[]>('events', seed);

/** Ticks every second while something is subscribed — drives live countdowns and status changes. */
export const now = readable(Date.now(), set => { const t = setInterval(() => set(Date.now()), 1000); return () => clearInterval(t); });
export function countdown(ms: number): string {
  if (ms <= 0) return 'now'; const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h ${m}m` : h > 0 ? `${h}h ${m}m ${s % 60}s` : `${m}m ${s % 60}s`;
}

// Toast when another user records an event (ignores our own, and the initial load/sync).
export const locallyCreated = new Set<string>();
const boot = Date.now(); let seen: Set<string> | null = null;
eventStore.subscribe(list => {
  if (seen && Date.now() - boot > 4000) for (const e of list) if (!seen.has(e.id) && !locallyCreated.has(e.id)) toast(`New event: ${e.title}`);
  seen = new Set(list.map(e => e.id));
});

export const startOf = (e: PortalEvent) => new Date(`${e.date}T${e.startTime || '00:00'}`);
export const endOf = (e: PortalEvent) => (e.endTime ? new Date(`${e.date}T${e.endTime}`) : new Date(startOf(e).getTime() + 3 * 3600000)); // no end time → assume 3 h
export function statusOf(e: PortalEvent, n = Date.now()): EventStatus { return n < startOf(e).getTime() ? 'Upcoming' : n <= endOf(e).getTime() ? 'Happening now' : 'Completed'; }
export const fmtTime = (t: string) => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const fmtDate = (d: string) => new Date(`${d}T00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
