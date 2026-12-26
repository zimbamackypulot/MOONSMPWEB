<script lang="ts">
  import { UploadCloud, X, FileText, CheckCircle2, AlertCircle } from 'lucide-svelte';
  import Modal from './Modal.svelte';
  import { toast } from '../../lib/stores';
  import { ALLOWED_EXT, MAX_FILE_BYTES, DEPARTMENTS, FOLDERS, RETENTION_OPTIONS, api, extOf, formatBytes } from '../../lib/reports';

  export let onClose: () => void = () => {};
  export let onDone: () => void = () => {};

  interface Item { file: File; error: string; progress: number; done: boolean }
  let items: Item[] = [];
  let dragging = false, uploading = false;
  let input: HTMLInputElement;
  let department = DEPARTMENTS[0], folder = FOLDERS[0], source = '', period = '', tags = '', notes = '', retention = 12;

  $: valid = items.filter(i => !i.error);
  $: canSubmit = valid.length > 0 && !uploading && items.every(i => !i.done);

  function validate(f: File): string {
    const ext = extOf(f.name);
    if (!ALLOWED_EXT.includes(ext)) return `.${ext || '?'} is not allowed (use ${ALLOWED_EXT.map(e => '.' + e).join(', ')})`;
    if (f.size > MAX_FILE_BYTES) return `File exceeds ${formatBytes(MAX_FILE_BYTES)}`;
    if (f.size === 0) return 'File is empty';
    return '';
  }
  function addFiles(list: FileList | File[] | null) {
    if (!list || uploading) return;
    const next = Array.from(list).filter(f => !items.some(i => i.file.name === f.name && i.file.size === f.size)).map(file => ({ file, error: validate(file), progress: 0, done: false }));
    items = [...items, ...next];
  }
  function remove(i: number) { if (!uploading) items = items.filter((_, n) => n !== i); }
  function onDrop(e: DragEvent) { e.preventDefault(); dragging = false; addFiles(e.dataTransfer?.files ?? null); }

  async function submit() {
    if (!canSubmit) return;
    uploading = true;
    const meta = { department, folder, source: source.trim() || department, period: period.trim() || '—', tags: tags.split(',').map(t => t.trim()).filter(Boolean), notes: notes.trim(), retentionMonths: Number(retention) };
    let ok = 0;
    for (const it of items) {
      if (it.error) continue;
      try { await api.uploadReport(it.file, meta, p => { it.progress = p; items = items; }); it.done = true; ok++; }
      catch { it.error = 'Upload failed — try again'; }
      items = items;
    }
    uploading = false;
    if (ok) { toast(`${ok} report${ok > 1 ? 's' : ''} uploaded`); onDone(); onClose(); }
  }
</script>

<Modal open={true} title="Upload report" subtitle="Add files to the reports archive. Re-uploading a file name creates a new version." {onClose}>
  <form class="grid gap-4" on:submit|preventDefault={submit}>
    <div role="button" tabindex="0" aria-label="Drop files here or press Enter to browse"
      class="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition {dragging ? 'border-[#F48FB1] bg-[#F48FB1]/10' : 'border-white/15 bg-white/[.03] hover:border-[#F48FB1]/60'}"
      on:click={() => input.click()} on:keydown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.click())}
      on:dragover|preventDefault={() => (dragging = true)} on:dragleave={() => (dragging = false)} on:drop={onDrop}>
      <UploadCloud size={28} class="text-[#F48FB1]" />
      <b class="text-sm">Drag &amp; drop files here, or <span class="text-[#F48FB1] underline">browse</span></b>
      <small class="text-xs text-[#B8A8D4]">{ALLOWED_EXT.map(e => '.' + e).join('  ')} · max {formatBytes(MAX_FILE_BYTES)}</small>
      <input bind:this={input} type="file" multiple hidden accept={ALLOWED_EXT.map(e => '.' + e).join(',')} on:change={e => { addFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
    </div>

    {#if items.length}
      <ul class="grid gap-2">
        {#each items as it, i}
          <li class="rounded-lg border px-3 py-2 text-xs {it.error ? 'border-rose-400/40 bg-rose-400/5' : 'border-white/10 bg-white/5'}">
            <div class="flex items-center gap-2">
              {#if it.error}<AlertCircle size={15} class="shrink-0 text-rose-300" />{:else if it.done}<CheckCircle2 size={15} class="shrink-0 text-emerald-300" />{:else}<FileText size={15} class="shrink-0 text-[#B8A8D4]" />{/if}
              <span class="min-w-0 flex-1 truncate font-semibold">{it.file.name}</span>
              <span class="text-[#B8A8D4]">{formatBytes(it.file.size)}</span>
              <button type="button" aria-label="Remove file" class="rounded p-1 text-[#B8A8D4] hover:bg-white/10 disabled:opacity-40" disabled={uploading} on:click={() => remove(i)}><X size={14} /></button>
            </div>
            {#if it.error}<p class="mt-1 text-rose-300">{it.error}</p>{/if}
            {#if uploading || it.done}<div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={it.progress} aria-valuemin="0" aria-valuemax="100"><div class="h-full rounded-full bg-[#F48FB1] transition-all" style="width:{it.progress}%"></div></div>{/if}
          </li>
        {/each}
      </ul>
    {/if}

    <div class="grid gap-3 sm:grid-cols-2">
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Department<select class="field" bind:value={department} disabled={uploading}>{#each DEPARTMENTS as d}<option>{d}</option>{/each}</select></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Folder / category<select class="field" bind:value={folder} disabled={uploading}>{#each FOLDERS as f}<option>{f}</option>{/each}</select></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Source<input class="field" bind:value={source} placeholder="e.g. National Finance Board" disabled={uploading} /></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Period<input class="field" bind:value={period} placeholder="e.g. Q4 2026" disabled={uploading} /></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Retention period<select class="field" bind:value={retention} disabled={uploading}>{#each RETENTION_OPTIONS as o}<option value={o.value}>{o.label}</option>{/each}</select></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Tags (optional)<input class="field" bind:value={tags} placeholder="budget, quarterly" disabled={uploading} /></label>
    </div>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Notes (optional)<textarea class="field" rows="2" bind:value={notes} placeholder="What changed, who should review it…" disabled={uploading}></textarea></label>

    <div class="flex justify-end gap-2">
      <button type="button" class="btn text-xs" on:click={onClose} disabled={uploading}>Cancel</button>
      <button class="btn btn-primary text-xs disabled:opacity-50" disabled={!canSubmit}><UploadCloud size={15} />{uploading ? 'Uploading…' : `Upload ${valid.length || ''} file${valid.length === 1 ? '' : 's'}`}</button>
    </div>
  </form>
</Modal>
