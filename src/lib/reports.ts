import { writable, derived, get } from 'svelte/store';
import { load, save } from './storage';
import { synced } from './sync';
import { user as authUser, type Role } from './auth';
export type { Role };

/* ---------- Types ---------- */
export type FileKind = 'pdf' | 'doc' | 'sheet' | 'db';
export type ReportStatus = 'Active' | 'Expiring Soon' | 'Archived';
export type AuditEvent = 'upload' | 'download' | 'preview' | 'delete';

export interface ReportVersion { version: number; date: string; by: string; note: string; size: number }
export interface Report {
  id: string; name: string; ext: string; kind: FileKind; size: number; version: number;
  source: string; period: string; department: string; folder: string; uploader: string;
  uploadedAt: string; retentionMonths: number; archived: boolean; tags: string[]; notes: string;
  versions: ReportVersion[];
}
export interface AuditEntry { id: string; event: AuditEvent; fileName: string; user: string; role: Role; at: string }
export interface UploadMeta { department: string; folder: string; source: string; period: string; tags: string[]; notes: string; retentionMonths: number }

/* ---------- Constants ---------- */
export const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'sql', 'json', 'bak'];
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const DEPARTMENTS = ['DIMS', 'NSRS', 'DPWH', 'Supreme Court', 'Office of the President', 'NFS'];
export const FOLDERS = ['Quarterly reports', 'Financial records', 'Court records', 'Infrastructure', 'Citizen registry', 'Database backups'];
export const RETENTION_OPTIONS = [{ label: '6 months', value: 6 }, { label: '1 year', value: 12 }, { label: '2 years', value: 24 }, { label: '5 years', value: 60 }, { label: 'Indefinite', value: 0 }];
export const USERS: Record<Role, string> = { Admin: 'DIMS Admin', Uploader: 'Dept. Uploader', Viewer: 'Guest Viewer' };
export const FILE_TYPE_FILTERS: { id: 'all' | FileKind; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'pdf', label: 'PDF' }, { id: 'doc', label: 'DOCX' }, { id: 'sheet', label: 'XLSX / CSV' }, { id: 'db', label: 'SQL / JSON / BAK' }
];

/* ---------- Permissions ---------- */
export function can(role: Role, action: 'upload' | 'delete' | 'audit' | 'download' | 'preview'): boolean {
  if (action === 'upload') return role !== 'Viewer';
  if (action === 'delete' || action === 'audit') return role === 'Admin';
  return true;
}

/* ---------- Helpers ---------- */
export function kindOf(ext: string): FileKind {
  ext = ext.toLowerCase();
  if (ext === 'pdf') return 'pdf';
  if (ext === 'doc' || ext === 'docx') return 'doc';
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') return 'sheet';
  return 'db';
}
export function extOf(name: string): string { const i = name.lastIndexOf('.'); return i < 0 ? '' : name.slice(i + 1).toLowerCase(); }
export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  return `${(b / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
export function formatDate(iso: string): string { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }); }
export function formatDateTime(iso: string): string { return new Date(iso).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: 'numeric', minute: '2-digit' }); }
export function expiryOf(r: Report): Date | null { if (!r.retentionMonths) return null; const d = new Date(r.uploadedAt); d.setMonth(d.getMonth() + r.retentionMonths); return d; }
export function statusOf(r: Report): ReportStatus {
  if (r.archived) return 'Archived';
  const exp = expiryOf(r); if (!exp) return 'Active';
  const days = (exp.getTime() - Date.now()) / 86400000;
  return days < 0 ? 'Archived' : days <= 45 ? 'Expiring Soon' : 'Active';
}
export const statusClass = (s: ReportStatus) => ({ Active: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25', 'Expiring Soon': 'bg-amber-400/10 text-amber-300 ring-amber-400/25', Archived: 'bg-slate-400/10 text-slate-300 ring-slate-400/25' })[s];
export const statusDot = (s: ReportStatus) => ({ Active: 'bg-emerald-400', 'Expiring Soon': 'bg-amber-400', Archived: 'bg-slate-400' })[s];
export const kindClass = (k: FileKind) => ({ pdf: 'bg-rose-400/10 text-rose-300 ring-rose-400/25', doc: 'bg-sky-400/10 text-sky-300 ring-sky-400/25', sheet: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25', db: 'bg-violet-400/10 text-violet-300 ring-violet-400/25' })[k];
const uid = (p: string) => `${p}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();

/* ---------- Mock data ---------- */
const mv = (v: number, days: number, by: string, note: string, size: number): ReportVersion => ({ version: v, date: ago(days), by, note, size });
const mock: Report[] = [
  { id: 'R-1001', name: 'Q4-2026-Departmental-Summary.pdf', ext: 'pdf', kind: 'pdf', size: 2_480_000, version: 3, source: 'DIMS', period: 'Q4 2026', department: 'DIMS', folder: 'Quarterly reports', uploader: 'DIMS Admin', uploadedAt: ago(3), retentionMonths: 60, archived: false, tags: ['quarterly', 'summary'], notes: 'Consolidated department performance summary.',
    versions: [mv(3, 3, 'DIMS Admin', 'Added NFS appendix', 2_480_000), mv(2, 9, 'DIMS Admin', 'Corrected DPWH figures', 2_390_000), mv(1, 15, 'Keizsha Cruz', 'Initial draft', 2_210_000)] },
  { id: 'R-1002', name: 'NFS-Budget-Ledger-FY2026.xlsx', ext: 'xlsx', kind: 'sheet', size: 884_000, version: 2, source: 'National Finance Board', period: 'FY 2026', department: 'NFS', folder: 'Financial records', uploader: 'Finance Board', uploadedAt: ago(7), retentionMonths: 60, archived: false, tags: ['budget', 'ledger'], notes: 'Department allocations and spending ledger.',
    versions: [mv(2, 7, 'Finance Board', 'December spending update', 884_000), mv(1, 40, 'Finance Board', 'Opening ledger', 801_000)] },
  { id: 'R-1003', name: 'Citizen-Registry-Export.csv', ext: 'csv', kind: 'sheet', size: 312_000, version: 1, source: 'NSRS', period: 'Dec 2026', department: 'NSRS', folder: 'Citizen registry', uploader: 'Keizsha Cruz', uploadedAt: ago(5), retentionMonths: 12, archived: false, tags: ['registry', 'export'], notes: '',
    versions: [mv(1, 5, 'Keizsha Cruz', 'Monthly export', 312_000)] },
  { id: 'R-1004', name: 'Supreme-Court-Docket-Log.docx', ext: 'docx', kind: 'doc', size: 640_000, version: 4, source: 'Supreme Court', period: 'Nov 2026', department: 'Supreme Court', folder: 'Court records', uploader: 'John Dave Valencia', uploadedAt: ago(12), retentionMonths: 60, archived: false, tags: ['docket', 'cases'], notes: 'Public docket log with filing summaries.',
    versions: [mv(4, 12, 'John Dave Valencia', 'Added SC-26-041', 640_000), mv(3, 30, 'John Dave Valencia', 'November filings', 610_000), mv(2, 52, 'Philip Pradas', 'Formatting', 590_000), mv(1, 70, 'John Dave Valencia', 'Initial', 560_000)] },
  { id: 'R-1005', name: 'DPWH-Work-Orders-Q4.pdf', ext: 'pdf', kind: 'pdf', size: 1_720_000, version: 1, source: 'DPWH', period: 'Q4 2026', department: 'DPWH', folder: 'Infrastructure', uploader: 'Christian Aquino', uploadedAt: ago(10), retentionMonths: 24, archived: false, tags: ['infrastructure', 'work-orders'], notes: '',
    versions: [mv(1, 10, 'Christian Aquino', 'Initial upload', 1_720_000)] },
  { id: 'R-1006', name: 'portal-db-backup-2026-12-20.sql', ext: 'sql', kind: 'db', size: 18_400_000, version: 1, source: 'Portal database', period: 'Dec 20, 2026', department: 'DIMS', folder: 'Database backups', uploader: 'DIMS Admin', uploadedAt: ago(3), retentionMonths: 6, archived: false, tags: ['backup', 'nightly'], notes: 'Nightly logical dump.',
    versions: [mv(1, 3, 'DIMS Admin', 'Nightly backup', 18_400_000)] },
  { id: 'R-1007', name: 'citizens-snapshot.json', ext: 'json', kind: 'db', size: 2_900_000, version: 2, source: 'NSRS', period: 'Nov 2026', department: 'NSRS', folder: 'Database backups', uploader: 'DIMS Admin', uploadedAt: ago(28), retentionMonths: 1, archived: false, tags: ['snapshot'], notes: '',
    versions: [mv(2, 28, 'DIMS Admin', 'Refreshed snapshot', 2_900_000), mv(1, 58, 'DIMS Admin', 'First snapshot', 2_750_000)] },
  { id: 'R-1008', name: 'full-system-backup-2026-09.bak', ext: 'bak', kind: 'db', size: 124_000_000, version: 1, source: 'Portal database', period: 'Sep 2026', department: 'DIMS', folder: 'Database backups', uploader: 'DIMS Admin', uploadedAt: ago(95), retentionMonths: 3, archived: false, tags: ['backup', 'full'], notes: 'Quarterly full backup.',
    versions: [mv(1, 95, 'DIMS Admin', 'Quarterly full backup', 124_000_000)] },
  { id: 'R-1009', name: 'Executive-Notice-Archive-2025.pdf', ext: 'pdf', kind: 'pdf', size: 4_100_000, version: 1, source: 'Office of the President', period: 'FY 2025', department: 'Office of the President', folder: 'Quarterly reports', uploader: 'Rojie Ablola', uploadedAt: ago(380), retentionMonths: 12, archived: true, tags: ['executive', '2025'], notes: 'Archived per retention policy.',
    versions: [mv(1, 380, 'Rojie Ablola', 'Year-end archive', 4_100_000)] },
  { id: 'R-1010', name: 'Road-Network-Audit.xlsx', ext: 'xlsx', kind: 'sheet', size: 1_050_000, version: 1, source: 'DPWH', period: 'Q3 2026', department: 'DPWH', folder: 'Infrastructure', uploader: 'Christian Aquino', uploadedAt: ago(75), retentionMonths: 3, archived: false, tags: ['audit'], notes: '',
    versions: [mv(1, 75, 'Christian Aquino', 'Initial', 1_050_000)] },
  { id: 'R-1011', name: 'Judicial-Opinions-Compilation.docx', ext: 'docx', kind: 'doc', size: 1_380_000, version: 2, source: 'Supreme Court', period: 'FY 2026', department: 'Supreme Court', folder: 'Court records', uploader: 'Kiel Apolinario', uploadedAt: ago(20), retentionMonths: 0, archived: false, tags: ['opinions'], notes: 'Retained indefinitely.',
    versions: [mv(2, 20, 'Kiel Apolinario', 'Added Q4 opinions', 1_380_000), mv(1, 120, 'Kiel Apolinario', 'Initial compilation', 1_150_000)] }
];
const mockAudit: AuditEntry[] = [
  { id: 'A-1', event: 'upload', fileName: 'Q4-2026-Departmental-Summary.pdf', user: 'DIMS Admin', role: 'Admin', at: ago(3) },
  { id: 'A-2', event: 'download', fileName: 'NFS-Budget-Ledger-FY2026.xlsx', user: 'Dept. Uploader', role: 'Uploader', at: ago(2) },
  { id: 'A-3', event: 'preview', fileName: 'Supreme-Court-Docket-Log.docx', user: 'Guest Viewer', role: 'Viewer', at: ago(2) },
  { id: 'A-4', event: 'upload', fileName: 'portal-db-backup-2026-12-20.sql', user: 'DIMS Admin', role: 'Admin', at: ago(3) },
  { id: 'A-5', event: 'delete', fileName: 'old-test-export.csv', user: 'DIMS Admin', role: 'Admin', at: ago(14) },
  { id: 'A-6', event: 'download', fileName: 'DPWH-Work-Orders-Q4.pdf', user: 'Guest Viewer', role: 'Viewer', at: ago(1) }
];

/* ---------- Stores ---------- */
function local<T>(key: string, initial: T) { const s = writable<T>(load(key, initial)); s.subscribe(v => save(key, v)); return s; }
export const reportStore = synced<Report[]>('reports', mock);
export const auditStore = synced<AuditEntry[]>('reportAudit', mockAudit);
/** The signed-in user's role (Viewer when logged out). Comes from the account, not a switcher. */
export const roleStore = derived(authUser, u => (u?.role ?? 'Viewer') as Role);
export function who(): string { return get(authUser)?.displayName ?? USERS[get(roleStore)]; }

export function logEvent(event: AuditEvent, fileName: string) {
  const role = get(roleStore);
  auditStore.update(v => [{ id: uid('A'), event, fileName, user: who(), role, at: new Date().toISOString() }, ...v].slice(0, 300));
}

/* ---------- API layer: replace each body with a real fetch() call ---------- */
export const api = {
  /** TODO: GET /api/reports  → Report[] */
  async listReports(): Promise<Report[]> { await delay(700); return get(reportStore); },

  /** TODO: POST /api/reports (multipart/form-data). Use XMLHttpRequest/axios to report real upload progress. */
  async uploadReport(file: File, meta: UploadMeta, onProgress: (pct: number) => void): Promise<Report> {
    for (let p = 0; p < 100; p += 10 + Math.random() * 15) { onProgress(Math.min(99, Math.round(p))); await delay(110); }
    onProgress(100);
    const role = get(roleStore), user = who(), now = new Date().toISOString(), ext = extOf(file.name);
    const existing = get(reportStore).find(r => r.name.toLowerCase() === file.name.toLowerCase());
    let result: Report;
    if (existing) {
      const version = existing.version + 1;
      result = { ...existing, ...meta, tags: meta.tags.length ? meta.tags : existing.tags, size: file.size, version, uploader: user, uploadedAt: now, archived: false,
        versions: [{ version, date: now, by: user, note: meta.notes || 'New version uploaded', size: file.size }, ...existing.versions] };
      reportStore.update(v => v.map(r => (r.id === existing.id ? result : r)));
    } else {
      result = { id: uid('R'), name: file.name, ext, kind: kindOf(ext), size: file.size, version: 1, ...meta, uploader: user, uploadedAt: now, archived: false,
        versions: [{ version: 1, date: now, by: user, note: meta.notes || 'Initial upload', size: file.size }] };
      reportStore.update(v => [result, ...v]);
    }
    logEvent('upload', file.name);
    return result;
  },

  /** TODO: DELETE /api/reports/:id */
  async deleteReport(r: Report): Promise<void> { await delay(250); reportStore.update(v => v.filter(x => x.id !== r.id)); logEvent('delete', r.name); },

  /** TODO: GET /api/reports/:id/download (signed URL or blob). Placeholder generates a small text file. */
  async downloadReport(r: Report): Promise<void> {
    const text = `Placeholder download for ${r.name}\nVersion ${r.version}\nDepartment: ${r.department}\nPeriod: ${r.period}\n`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = r.name + '.placeholder.txt'; a.click(); URL.revokeObjectURL(a.href);
    logEvent('download', r.name);
  },

  /** TODO: POST /api/reports/:id/preview-event (and fetch a preview URL from the server). */
  async recordPreview(r: Report): Promise<void> { logEvent('preview', r.name); }
};
