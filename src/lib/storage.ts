export function load<T>(key: string, fallback: T): T { try { const raw = localStorage.getItem(`moon-dims:${key}`); return raw ? JSON.parse(raw) as T : fallback; } catch { return fallback; } }
export function save<T>(key: string, value: T): void { try { localStorage.setItem(`moon-dims:${key}`, JSON.stringify(value)); } catch { /* Storage can be unavailable in private contexts. */ } }
export function reset(): void { try { Object.keys(localStorage).filter(k => k.startsWith('moon-dims:')).forEach(k => localStorage.removeItem(k)); } catch { /* Storage can be unavailable. */ } }
