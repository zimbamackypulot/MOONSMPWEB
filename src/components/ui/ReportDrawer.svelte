<script lang="ts">
  import { onMount } from 'svelte';
  import { fly, fade } from 'svelte/transition';
  import { X, Download, Trash2, FileText, Table2, Braces } from 'lucide-svelte';
  import { statusOf, statusClass, kindClass, formatBytes, formatDate, formatDateTime, expiryOf, type Report } from '../../lib/reports';

  export let report: Report;
  export let focus: '' | 'history' = '';
  export let canDelete = false;
  export let canDownload = true;
  export let onClose: () => void = () => {};
  export let onDownload: (r: Report) => void = () => {};
  export let onDelete: (r: Report) => void = () => {};

  onMount(() => { if (focus === 'history') setTimeout(() => document.getElementById('version-history')?.scrollIntoView({ behavior: 'smooth' }), 260); });
  $: status = statusOf(report);
  $: expiry = expiryOf(report);

  // Read-only preview placeholders (replace with a real PDF.js / spreadsheet / code viewer).
  const sheetRows = [['Department', 'Allocated', 'Spent', 'Balance'], ['NSRS', '180', '96', '84'], ['DPWH', '240', '152', '88'], ['Supreme Court', '160', '71', '89'], ['President', '210', '134', '76'], ['NFS', '210', '88', '122']];
  const sqlSnippet = `-- Portal database backup (placeholder preview)\nCREATE TABLE citizens (\n  id         VARCHAR(12) PRIMARY KEY,\n  name       TEXT NOT NULL,\n  username   TEXT NOT NULL,\n  status     TEXT DEFAULT 'Pending'\n);\nINSERT INTO citizens VALUES\n  ('C-1042','Aria Moonvale','aria_m','Active'),\n  ('C-1039','Theo Ashford','theo_a','Pending');`;
  const jsonSnippet = `{\n  "exportedAt": "2026-12-20T02:00:00Z",\n  "records": 6,\n  "citizens": [\n    { "id": "C-1042", "name": "Aria Moonvale", "status": "Active" },\n    { "id": "C-1039", "name": "Theo Ashford", "status": "Pending" }\n  ]\n}`;
  $: snippet = report.ext === 'json' ? jsonSnippet : report.ext === 'bak' ? '[binary backup — contents are not previewable]\n\n00000000  4d 4f 4f 4e 53 4d 50 42  41 43 4b 55 50 00 01 00  |MOONSMPBACKUP...|\n00000010  e2 9c a6 00 00 00 00 00  00 00 00 00 00 00 00 00  |................|' : sqlSnippet;
</script>

<svelte:window on:keydown={e => e.key === 'Escape' && onClose()} />

<div class="fixed inset-0 z-[70]">
  <button class="absolute inset-0 bg-[#07040f]/70 backdrop-blur-sm" aria-label="Close details" on:click={onClose} transition:fade={{ duration: 150 }}></button>
  <aside class="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-[#F48FB1]/20 bg-[#241540] shadow-2xl" role="dialog" aria-modal="true" aria-label="Report details" transition:fly={{ x: 560, duration: 220 }}>
    <header class="flex items-start gap-3 border-b border-white/10 p-5">
      <div class="min-w-0 flex-1">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 {kindClass(report.kind)}">{report.ext}</span>
          <span class="rounded-full bg-[#F48FB1]/10 px-2 py-0.5 text-[10px] font-bold text-[#F48FB1] ring-1 ring-[#F48FB1]/25">v{report.version}</span>
          <span class="rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 {statusClass(status)}">{status}</span>
        </div>
        <h2 class="heading break-words text-lg font-semibold leading-snug">{report.name}</h2>
        <p class="mt-1 text-xs text-[#B8A8D4]">{report.id} · {report.folder}</p>
      </div>
      <button class="rounded-lg bg-white/10 p-2 text-[#B8A8D4] hover:bg-white/20" aria-label="Close" on:click={onClose}><X size={18} /></button>
    </header>

    <div class="scrollbar flex-1 space-y-6 overflow-y-auto p-5">
      <section>
        <h3 class="eyebrow mb-2">Preview <span class="normal-case tracking-normal text-[#8f7fa6]">· read-only placeholder</span></h3>
        {#if report.kind === 'pdf' || report.kind === 'doc'}
          <div class="rounded-xl border border-white/10 bg-white/[.04] p-3">
            <div class="mx-auto aspect-[3/4] max-h-80 w-full max-w-[15rem] rounded bg-white p-4 shadow-lg">
              <div class="mb-3 flex items-center gap-1.5 text-[9px] font-bold text-slate-500"><FileText size={12} /> {report.ext.toUpperCase()} · PAGE 1 / {Math.max(1, Math.round(report.size / 400000))}</div>
              <div class="mb-2 h-2.5 w-3/4 rounded bg-slate-800"></div>
              {#each Array(9) as _, i}<div class="mb-1.5 h-1.5 rounded bg-slate-200" style="width:{i % 4 === 3 ? 55 : 100}%"></div>{/each}
              <div class="my-3 h-16 rounded bg-slate-100"></div>
              {#each Array(4) as _, i}<div class="mb-1.5 h-1.5 rounded bg-slate-200" style="width:{i % 3 === 2 ? 40 : 96}%"></div>{/each}
            </div>
          </div>
        {:else if report.kind === 'sheet'}
          <div class="overflow-x-auto rounded-xl border border-white/10">
            <div class="flex items-center gap-1.5 border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-[#B8A8D4]"><Table2 size={12} /> SHEET 1 · first 5 rows</div>
            <table class="w-full text-left text-xs">
              {#each sheetRows as row, i}
                <tr class={i === 0 ? 'bg-white/5 font-bold text-[#F48FB1]' : 'border-t border-white/5'}>{#each row as cell}<td class="px-3 py-1.5">{cell}</td>{/each}</tr>
              {/each}
            </table>
          </div>
        {:else}
          <div class="overflow-hidden rounded-xl border border-white/10">
            <div class="flex items-center gap-1.5 border-b border-white/10 bg-white/5 px-3 py-1.5 text-[10px] font-bold text-[#B8A8D4]"><Braces size={12} /> {report.ext.toUpperCase()} SNIPPET</div>
            <pre class="scrollbar max-h-56 overflow-auto bg-[#160c29] p-3 font-mono text-[11px] leading-relaxed text-emerald-200/90">{snippet}</pre>
          </div>
        {/if}
      </section>

      <section>
        <h3 class="eyebrow mb-2">Metadata</h3>
        <dl class="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          {#each [['Department', report.department], ['Source', report.source], ['Period', report.period], ['Size', formatBytes(report.size)], ['Uploaded by', report.uploader], ['Uploaded', formatDate(report.uploadedAt)], ['Retention', report.retentionMonths ? `${report.retentionMonths} months` : 'Indefinite'], ['Expires', expiry ? formatDate(expiry.toISOString()) : '—']] as [k, v]}
            <div><dt class="text-[#8f7fa6]">{k}</dt><dd class="mt-0.5 font-semibold">{v}</dd></div>
          {/each}
        </dl>
        {#if report.tags.length}<div class="mt-3 flex flex-wrap gap-1.5">{#each report.tags as t}<span class="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-[#C9BCDE]">#{t}</span>{/each}</div>{/if}
        {#if report.notes}<p class="mt-3 rounded-lg bg-white/5 p-3 text-xs leading-relaxed text-[#C9BCDE]">{report.notes}</p>{/if}
      </section>

      <section id="version-history">
        <h3 class="eyebrow mb-3">Version history</h3>
        <ol class="relative ml-2 space-y-4 border-l border-white/15 pl-5">
          {#each report.versions as v, i}
            <li class="relative">
              <span class="absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-[#241540] {i === 0 ? 'bg-[#F48FB1]' : 'bg-[#60447d]'}"></span>
              <div class="flex flex-wrap items-center gap-2 text-xs"><b>v{v.version}</b>{#if i === 0}<span class="rounded-full bg-[#F48FB1]/15 px-1.5 text-[9px] font-bold text-[#F48FB1]">CURRENT</span>{/if}<span class="text-[#8f7fa6]">{formatDateTime(v.date)}</span></div>
              <p class="mt-0.5 text-xs text-[#C9BCDE]">{v.note}</p>
              <p class="text-[11px] text-[#8f7fa6]">{v.by} · {formatBytes(v.size)}</p>
            </li>
          {/each}
        </ol>
      </section>
    </div>

    <footer class="flex gap-2 border-t border-white/10 p-4">
      <button class="btn btn-primary flex-1 text-xs disabled:opacity-50" disabled={!canDownload} on:click={() => onDownload(report)}><Download size={15} /> Download</button>
      {#if canDelete}<button class="btn text-xs !border-rose-400/40 !text-rose-300 hover:!bg-rose-400/10" on:click={() => onDelete(report)}><Trash2 size={15} /> Delete</button>{/if}
    </footer>
  </aside>
</div>
