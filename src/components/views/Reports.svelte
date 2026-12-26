<script lang="ts">
  import { onMount } from 'svelte';
  import { Search, Upload, FileText, FileSpreadsheet, Database, FileType2, Folder, FolderOpen, Download, Eye, History, Trash2, LayoutGrid, List, X, ScrollText, ShieldCheck, FilterX, Archive, Lock } from 'lucide-svelte';
  import Modal from '../ui/Modal.svelte';
  import ReportUploadModal from '../ui/ReportUploadModal.svelte';
  import ReportDrawer from '../ui/ReportDrawer.svelte';
  import { toast } from '../../lib/stores';
  import { reportStore, auditStore, roleStore, api, can, statusOf, statusClass, statusDot, kindClass, formatBytes, formatDate, formatDateTime, FOLDERS, DEPARTMENTS, FILE_TYPE_FILTERS, USERS, type Report, type ReportStatus, type FileKind, type Role, type AuditEvent } from '../../lib/reports';

  const STATUSES: ReportStatus[] = ['Active', 'Expiring Soon', 'Archived'];
  const ROLES: Role[] = ['Admin', 'Uploader', 'Viewer'];
  const kindIcon = { pdf: FileText, doc: FileType2, sheet: FileSpreadsheet, db: Database };
  const eventStyle: Record<AuditEvent, string> = { upload: 'bg-emerald-400/10 text-emerald-300', download: 'bg-sky-400/10 text-sky-300', preview: 'bg-violet-400/10 text-violet-300', delete: 'bg-rose-400/10 text-rose-300' };

  let loading = true, tab: 'files' | 'audit' = 'files', view: 'table' | 'grid' = 'table';
  let search = '', fType: 'all' | FileKind = 'all', dateFrom = '', dateTo = '', dept = '', status: '' | ReportStatus = '', uploaderF = '', folder = '';
  let auditFilter: '' | AuditEvent = '';
  let showUpload = false, selected: Report | null = null, focus: '' | 'history' = '', toDelete: Report | null = null, deleting = false;

  onMount(async () => { await api.listReports(); loading = false; });

  $: role = $roleStore;
  $: reports = $reportStore;
  $: withStatus = reports.map(r => ({ r, s: statusOf(r) }));
  $: uploaders = [...new Set(reports.map(r => r.uploader))].sort();
  $: stats = { total: reports.length, pdf: reports.filter(r => r.kind === 'pdf').length, docs: reports.filter(r => r.kind === 'doc' || r.kind === 'sheet').length, db: reports.filter(r => r.kind === 'db').length };
  $: statCards = [{ label: 'Total files', n: stats.total, Icon: FileText, color: 'text-[#F48FB1]' }, { label: 'PDFs', n: stats.pdf, Icon: FileText, color: 'text-rose-300' }, { label: 'Docs / Excel', n: stats.docs, Icon: FileSpreadsheet, color: 'text-emerald-300' }, { label: 'DB exports', n: stats.db, Icon: Database, color: 'text-violet-300' }];
  $: folderCount = (f: string) => reports.filter(r => r.folder === f).length;
  $: statusCount = (s: ReportStatus) => withStatus.filter(x => x.s === s).length;
  $: filtered = withStatus.filter(({ r, s }) => {
    const q = search.trim().toLowerCase();
    if (q && !`${r.name} ${r.tags.join(' ')} ${r.uploader} ${r.source} ${r.period} ${r.id}`.toLowerCase().includes(q)) return false;
    if (fType !== 'all' && r.kind !== fType) return false;
    if (folder && r.folder !== folder) return false;
    if (dept && r.department !== dept) return false;
    if (status && s !== status) return false;
    if (uploaderF && r.uploader !== uploaderF) return false;
    if (dateFrom && r.uploadedAt.slice(0, 10) < dateFrom) return false;
    if (dateTo && r.uploadedAt.slice(0, 10) > dateTo) return false;
    return true;
  });
  $: activeFilters = [search, fType !== 'all', folder, dept, status, uploaderF, dateFrom, dateTo].filter(Boolean).length;
  $: audit = $auditStore.filter(a => !auditFilter || a.event === auditFilter);
  $: if (tab === 'audit' && !can(role, 'audit')) tab = 'files';

  function clearFilters() { search = ''; fType = 'all'; folder = ''; dept = ''; status = ''; uploaderF = ''; dateFrom = ''; dateTo = ''; }
  function open(r: Report, f: '' | 'history' = '') { selected = r; focus = f; api.recordPreview(r); }
  async function download(r: Report) { if (!can(role, 'download')) return; await api.downloadReport(r); toast(`Downloading ${r.name}`); }
  async function confirmDelete() {
    if (!toDelete) return; deleting = true;
    const r = toDelete; await api.deleteReport(r); deleting = false; toDelete = null;
    if (selected?.id === r.id) selected = null; toast(`${r.name} deleted`);
  }
  $: if (selected) { const fresh = $reportStore.find(r => r.id === selected!.id); if (fresh && fresh !== selected) selected = fresh; }
</script>

<div class="mx-auto max-w-[1280px] pb-6">
  <!-- Top bar -->
  <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
    <div>
      <div class="eyebrow">DIMS · RECORDS ARCHIVE</div>
      <h1 class="heading mb-1 mt-2 text-3xl font-semibold">Reports repository</h1>
      <p class="text-xs text-[#B8A8D4]">Departmental reports, spreadsheets and database exports with retention tracking.</p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <span class="flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-[#B8A8D4]"><ShieldCheck size={14} class="text-[#F48FB1]" />Signed in as <b class="text-white">{role}</b></span>
      <button class="btn btn-primary text-xs disabled:cursor-not-allowed disabled:opacity-40" disabled={!can(role, 'upload')} title={can(role, 'upload') ? 'Upload a report' : 'Viewers cannot upload'} on:click={() => (showUpload = true)}>
        {#if can(role, 'upload')}<Upload size={15} />{:else}<Lock size={15} />{/if} Upload report</button>
    </div>
  </div>

  <!-- Quick stats -->
  <div class="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
    {#each statCards as { label, n, Icon, color }}
      <div class="panel flex items-center justify-between p-4">
        <div><div class="eyebrow">{label}</div><b class="heading mt-1 block text-2xl">{loading ? '–' : n}</b></div>
        <span class="grid h-10 w-10 place-items-center rounded-xl bg-white/5 {color}"><svelte:component this={Icon} size={19} /></span>
      </div>
    {/each}
  </div>

  <!-- Tabs -->
  <div class="mb-4 flex gap-1 border-b border-white/10 text-xs font-semibold" role="tablist">
    <button role="tab" aria-selected={tab === 'files'} class="-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2.5 {tab === 'files' ? 'border-[#F48FB1] text-white' : 'border-transparent text-[#B8A8D4] hover:text-white'}" on:click={() => (tab = 'files')}><Folder size={14} /> Files</button>
    <button role="tab" aria-selected={tab === 'audit'} class="-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2.5 {tab === 'audit' ? 'border-[#F48FB1] text-white' : 'border-transparent text-[#B8A8D4] hover:text-white'}" on:click={() => (tab = 'audit')}>
      <ScrollText size={14} /> Activity log {#if !can(role, 'audit')}<Lock size={11} />{/if}</button>
  </div>

  {#if tab === 'audit'}
    <section class="panel p-4">
      <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div><h2 class="heading text-lg font-semibold">Activity log</h2><p class="text-xs text-[#B8A8D4]">Every upload, download, preview and delete is recorded.</p></div>
        <select class="field !w-auto text-xs" bind:value={auditFilter} aria-label="Filter events"><option value="">All events</option><option value="upload">Uploads</option><option value="download">Downloads</option><option value="preview">Previews</option><option value="delete">Deletes</option></select>
      </div>
      <div class="scrollbar overflow-x-auto">
        <table class="tbl">
          <thead><tr><th>Event</th><th>File</th><th>User</th><th>Role</th><th>When</th></tr></thead>
          <tbody>{#each audit as a (a.id)}<tr><td><span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase {eventStyle[a.event]}">{a.event}</span></td><td class="max-w-[22rem] truncate">{a.fileName}</td><td>{a.user}</td><td class="text-[#B8A8D4]">{a.role}</td><td class="whitespace-nowrap text-[#B8A8D4]">{formatDateTime(a.at)}</td></tr>{/each}</tbody>
        </table>
        {#if !audit.length}<p class="py-10 text-center text-sm text-[#B8A8D4]">No matching activity.</p>{/if}
      </div>
    </section>
  {:else}
    <div class="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <!-- Sidebar: folders + retention -->
      <aside class="panel h-fit p-3">
        <div class="eyebrow mb-2 px-2">Folders</div>
        <button class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs {folder === '' ? 'bg-[#F48FB1]/15 text-white' : 'text-[#C9BCDE] hover:bg-white/5'}" on:click={() => (folder = '')}><FolderOpen size={15} /><span class="flex-1">All reports</span><span class="text-[#8f7fa6]">{reports.length}</span></button>
        {#each FOLDERS as f}
          <button class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs {folder === f ? 'bg-[#F48FB1]/15 text-white' : 'text-[#C9BCDE] hover:bg-white/5'}" on:click={() => (folder = folder === f ? '' : f)}><Folder size={15} /><span class="flex-1">{f}</span><span class="text-[#8f7fa6]">{folderCount(f)}</span></button>
        {/each}
        <div class="eyebrow mb-2 mt-4 px-2">Retention status</div>
        {#each STATUSES as s}
          <button class="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs {status === s ? 'bg-[#F48FB1]/15 text-white' : 'text-[#C9BCDE] hover:bg-white/5'}" on:click={() => (status = status === s ? '' : s)}>
            <span class="h-2 w-2 rounded-full {statusDot(s)}"></span><span class="flex-1">{s}</span><span class="text-[#8f7fa6]">{statusCount(s)}</span></button>
        {/each}
        <p class="mt-3 flex gap-1.5 px-2 text-[10px] leading-relaxed text-[#8f7fa6]"><Archive size={12} class="mt-0.5 shrink-0" />Files expiring within 45 days are flagged; past retention they are archived.</p>
      </aside>

      <div class="min-w-0">
        <!-- Search + filters -->
        <div class="panel mb-3 p-3">
          <div class="flex flex-wrap items-center gap-2">
            <label class="flex min-w-[12rem] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-[#21143b] px-3 text-[#B8A8D4] focus-within:border-[#F48FB1]"><Search size={15} />
              <input class="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-[#83739f]" placeholder="Search files, tags, uploader…" bind:value={search} aria-label="Search reports" />
              {#if search}<button aria-label="Clear search" on:click={() => (search = '')}><X size={14} /></button>{/if}</label>
            <div class="flex overflow-hidden rounded-lg border border-white/10" role="group" aria-label="Layout">
              <button class="p-2.5 {view === 'table' ? 'bg-[#F48FB1]/20 text-white' : 'text-[#B8A8D4]'}" aria-label="Table view" aria-pressed={view === 'table'} on:click={() => (view = 'table')}><List size={16} /></button>
              <button class="p-2.5 {view === 'grid' ? 'bg-[#F48FB1]/20 text-white' : 'text-[#B8A8D4]'}" aria-label="Card view" aria-pressed={view === 'grid'} on:click={() => (view = 'grid')}><LayoutGrid size={16} /></button>
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="File type">
            {#each FILE_TYPE_FILTERS as t}<button class="rounded-full px-3 py-1 text-[11px] font-semibold ring-1 {fType === t.id ? 'bg-[#F48FB1] text-[#26143c] ring-[#F48FB1]' : 'text-[#C9BCDE] ring-white/15 hover:ring-[#F48FB1]/50'}" on:click={() => (fType = t.id)}>{t.label}</button>{/each}
          </div>
          <div class="mt-3 grid grid-cols-2 gap-2 text-[11px] text-[#B8A8D4] md:grid-cols-3 xl:grid-cols-6">
            <label class="grid gap-1">From<input type="date" class="field !py-2 text-xs" bind:value={dateFrom} max={dateTo || undefined} /></label>
            <label class="grid gap-1">To<input type="date" class="field !py-2 text-xs" bind:value={dateTo} min={dateFrom || undefined} /></label>
            <label class="grid gap-1">Department<select class="field !py-2 text-xs" bind:value={dept}><option value="">All</option>{#each DEPARTMENTS as d}<option>{d}</option>{/each}</select></label>
            <label class="grid gap-1">Status<select class="field !py-2 text-xs" bind:value={status}><option value="">All</option>{#each STATUSES as s}<option>{s}</option>{/each}</select></label>
            <label class="grid gap-1">Uploader<select class="field !py-2 text-xs" bind:value={uploaderF}><option value="">All</option>{#each uploaders as u}<option>{u}</option>{/each}</select></label>
            <div class="flex items-end"><button class="btn w-full !min-h-[38px] text-xs disabled:opacity-40" disabled={!activeFilters} on:click={clearFilters}><FilterX size={14} /> Clear{activeFilters ? ` (${activeFilters})` : ''}</button></div>
          </div>
        </div>

        {#if loading}
          <div class="panel divide-y divide-white/5" aria-busy="true" aria-label="Loading reports">
            {#each Array(6) as _}
              <div class="flex animate-pulse items-center gap-4 p-4"><div class="h-9 w-9 rounded-lg bg-white/10"></div><div class="flex-1 space-y-2"><div class="h-3 w-2/5 rounded bg-white/10"></div><div class="h-2.5 w-1/4 rounded bg-white/5"></div></div><div class="hidden h-5 w-16 rounded-full bg-white/10 sm:block"></div><div class="hidden h-5 w-20 rounded-full bg-white/10 md:block"></div></div>
            {/each}
          </div>
        {:else if !filtered.length}
          <div class="panel grid place-items-center px-6 py-16 text-center">
            <span class="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-white/5 text-[#F48FB1]"><FolderOpen size={26} /></span>
            {#if reports.length}
              <h3 class="heading text-lg font-semibold">No reports match your filters</h3><p class="mt-1 max-w-sm text-xs text-[#B8A8D4]">Try a different search term or clear the active filters.</p>
              <button class="btn mt-4 text-xs" on:click={clearFilters}><FilterX size={14} /> Clear filters</button>
            {:else}
              <h3 class="heading text-lg font-semibold">The archive is empty</h3><p class="mt-1 max-w-sm text-xs text-[#B8A8D4]">Upload the first report to start building the repository.</p>
              {#if can(role, 'upload')}<button class="btn btn-primary mt-4 text-xs" on:click={() => (showUpload = true)}><Upload size={14} /> Upload report</button>{/if}
            {/if}
          </div>
        {:else}
          <div class="mb-2 px-1 text-[11px] text-[#8f7fa6]">{filtered.length} of {reports.length} files</div>

          <!-- Table (desktop) -->
          <div class="panel scrollbar overflow-x-auto {view === 'table' ? 'hidden lg:block' : 'hidden'}">
            <table class="tbl min-w-[980px]">
              <thead><tr><th>File name</th><th>Ver.</th><th>Type</th><th>Size</th><th>Source / period</th><th>Uploaded by</th><th>Uploaded</th><th>Status</th><th class="text-right">Actions</th></tr></thead>
              <tbody>
                {#each filtered as { r, s } (r.id)}
                  <tr class="hover:bg-white/[.03]">
                    <td><button class="flex max-w-[16rem] items-center gap-2.5 text-left" on:click={() => open(r)}>
                      <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 {kindClass(r.kind)}"><svelte:component this={kindIcon[r.kind]} size={15} /></span>
                      <span class="min-w-0"><b class="block truncate text-xs hover:text-[#F48FB1]">{r.name}</b><small class="text-[10px] text-[#8f7fa6]">{r.folder}</small></span></button></td>
                    <td><span class="rounded-full bg-[#F48FB1]/10 px-2 py-0.5 text-[10px] font-bold text-[#F48FB1] ring-1 ring-[#F48FB1]/25">v{r.version}</span></td>
                    <td><span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 {kindClass(r.kind)}">{r.ext}</span></td>
                    <td class="whitespace-nowrap text-xs text-[#C9BCDE]">{formatBytes(r.size)}</td>
                    <td class="text-xs"><div class="max-w-[10rem] truncate">{r.source}</div><small class="text-[10px] text-[#8f7fa6]">{r.period}</small></td>
                    <td class="whitespace-nowrap text-xs">{r.uploader}</td>
                    <td class="whitespace-nowrap text-xs text-[#C9BCDE]">{formatDate(r.uploadedAt)}</td>
                    <td><span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 {statusClass(s)}"><i class="h-1.5 w-1.5 rounded-full {statusDot(s)}"></i>{s}</span></td>
                    <td><div class="flex justify-end gap-1">
                      <button class="rounded-md p-1.5 text-[#B8A8D4] hover:bg-white/10 hover:text-white" title="Preview" aria-label="Preview {r.name}" on:click={() => open(r)}><Eye size={15} /></button>
                      <button class="rounded-md p-1.5 text-[#B8A8D4] hover:bg-white/10 hover:text-white" title="Download" aria-label="Download {r.name}" on:click={() => download(r)}><Download size={15} /></button>
                      <button class="rounded-md p-1.5 text-[#B8A8D4] hover:bg-white/10 hover:text-white" title="Version history" aria-label="Version history of {r.name}" on:click={() => open(r, 'history')}><History size={15} /></button>
                      {#if can(role, 'delete')}<button class="rounded-md p-1.5 text-rose-300/80 hover:bg-rose-400/10 hover:text-rose-300" title="Delete" aria-label="Delete {r.name}" on:click={() => (toDelete = r)}><Trash2 size={15} /></button>{/if}
                    </div></td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>

          <!-- Card grid (mobile, or by choice) -->
          <div class="grid gap-3 sm:grid-cols-2 {view === 'table' ? 'lg:hidden' : 'xl:grid-cols-3'}">
            {#each filtered as { r, s } (r.id)}
              <article class="panel flex flex-col gap-3 p-4">
                <div class="flex items-start gap-3">
                  <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 {kindClass(r.kind)}"><svelte:component this={kindIcon[r.kind]} size={18} /></span>
                  <div class="min-w-0 flex-1"><button class="block max-w-full truncate text-left text-sm font-semibold hover:text-[#F48FB1]" on:click={() => open(r)}>{r.name}</button><small class="text-[11px] text-[#8f7fa6]">{r.source} · {r.period}</small></div>
                  <span class="rounded-full bg-[#F48FB1]/10 px-2 py-0.5 text-[10px] font-bold text-[#F48FB1] ring-1 ring-[#F48FB1]/25">v{r.version}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2 text-[10px]">
                  <span class="rounded-full px-2 py-0.5 font-bold uppercase ring-1 {kindClass(r.kind)}">{r.ext}</span>
                  <span class="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-bold ring-1 {statusClass(s)}"><i class="h-1.5 w-1.5 rounded-full {statusDot(s)}"></i>{s}</span>
                  <span class="text-[#B8A8D4]">{formatBytes(r.size)}</span>
                </div>
                <div class="text-[11px] text-[#B8A8D4]">{r.uploader} · {formatDate(r.uploadedAt)}</div>
                <div class="mt-auto flex gap-1 border-t border-white/10 pt-3">
                  <button class="flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-[11px] text-[#C9BCDE] hover:bg-white/10" on:click={() => open(r)}><Eye size={14} /> Preview</button>
                  <button class="flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 text-[11px] text-[#C9BCDE] hover:bg-white/10" on:click={() => download(r)}><Download size={14} /> Download</button>
                  <button class="rounded-md p-1.5 text-[#C9BCDE] hover:bg-white/10" aria-label="Version history of {r.name}" title="Version history" on:click={() => open(r, 'history')}><History size={14} /></button>
                  {#if can(role, 'delete')}<button class="rounded-md p-1.5 text-rose-300/80 hover:bg-rose-400/10" aria-label="Delete {r.name}" title="Delete" on:click={() => (toDelete = r)}><Trash2 size={14} /></button>{/if}
                </div>
              </article>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#if showUpload}<ReportUploadModal onClose={() => (showUpload = false)} onDone={() => (tab = 'files')} />{/if}
{#if selected}<ReportDrawer report={selected} {focus} canDelete={can(role, 'delete')} canDownload={can(role, 'download')} onClose={() => (selected = null)} onDownload={download} onDelete={r => (toDelete = r)} />{/if}

<Modal open={toDelete !== null} title="Delete report?" subtitle="This permanently removes the file and all of its versions." onClose={() => !deleting && (toDelete = null)}>
  {#if toDelete}
    <p class="mb-5 break-words rounded-lg bg-white/5 p-3 text-xs"><b>{toDelete.name}</b><br /><span class="text-[#B8A8D4]">v{toDelete.version} · {toDelete.versions.length} version{toDelete.versions.length === 1 ? '' : 's'} · {toDelete.department}</span></p>
    <div class="flex justify-end gap-2">
      <button class="btn text-xs" disabled={deleting} on:click={() => (toDelete = null)}>Cancel</button>
      <button class="btn text-xs !border-rose-400 !bg-rose-500 !text-white hover:!bg-rose-400 disabled:opacity-50" disabled={deleting} on:click={confirmDelete}><Trash2 size={14} /> {deleting ? 'Deleting…' : 'Delete permanently'}</button>
    </div>
  {/if}
</Modal>
