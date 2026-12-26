<script lang="ts">
  import { CalendarDays, Plus, Search, MapPin, Clock, Building2, Pencil, Trash2, CalendarX2, Lock, Shirt, Ticket, ImagePlus, X } from 'lucide-svelte';
  import Modal from '../ui/Modal.svelte';
  import { toast } from '../../lib/stores';
  import { roleStore, can, DEPARTMENTS, who } from '../../lib/reports';
  import { eventStore, EVENT_CATEGORIES, statusOf, startOf, fmtTime, fmtDate, now, countdown, locallyCreated, type PortalEvent, type EventCategory, type EventStatus, type EventImage } from '../../lib/events';

  const catStyle: Record<EventCategory, string> = { Community: 'bg-sky-400/10 text-sky-300 ring-sky-400/25', Government: 'bg-violet-400/10 text-violet-300 ring-violet-400/25', Court: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25', 'Public works': 'bg-amber-400/10 text-amber-300 ring-amber-400/25', Celebration: 'bg-pink-400/10 text-pink-300 ring-pink-400/25', Meeting: 'bg-slate-400/10 text-slate-300 ring-slate-400/25' };
  const stStyle: Record<EventStatus, string> = { Upcoming: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25', 'Happening now': 'bg-pink-400/15 text-pink-300 ring-pink-400/30', Completed: 'bg-slate-400/10 text-slate-400 ring-slate-400/20' };

  let tab: 'upcoming' | 'past' | 'all' = 'upcoming', search = '', cat: '' | EventCategory = '';
  let lightbox: EventImage | null = null, imgError = '';
  let detail: PortalEvent | null = null, form = false, editingId = '', toDelete: PortalEvent | null = null;
  let f = blank(); let formError = '';
  function blank() { return { title: '', category: 'Community' as EventCategory, date: '', startTime: '18:00', endTime: '20:00', location: '', organizer: DEPARTMENTS[0], description: '', dressCode: '', ticketsText: '', images: [] as EventImage[] }; }

  $: canEdit = can($roleStore, 'upload');     // Admin + Uploader
  $: canDelete = can($roleStore, 'delete');   // Admin
  $: all = $eventStore.map(e => ({ e, s: statusOf(e, $now) }));
  $: counts = { upcoming: all.filter(x => x.s !== 'Completed').length, past: all.filter(x => x.s === 'Completed').length, month: all.filter(x => x.e.date.slice(0, 7) === new Date().toISOString().slice(0, 7)).length };
  $: shown = all.filter(({ e, s }) => (tab === 'all' || (tab === 'upcoming' ? s !== 'Completed' : s === 'Completed')) && (!cat || e.category === cat) &&
      `${e.title} ${e.location} ${e.organizer} ${e.description}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (tab === 'past' ? +startOf(b.e) - +startOf(a.e) : +startOf(a.e) - +startOf(b.e)));
  $: groups = shown.reduce((acc: { key: string; label: string; items: typeof shown }[], x) => {
    const key = x.e.date.slice(0, 7); let g = acc.find(a => a.key === key);
    if (!g) { g = { key, label: new Date(`${key}-01T00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), items: [] }; acc.push(g); }
    g.items.push(x); return acc; }, []);
  $: if (detail) { const fresh = $eventStore.find(e => e.id === detail!.id); if (!fresh) detail = null; else if (fresh !== detail) detail = fresh; }

  function openAdd() { editingId = ''; f = blank(); formError = ''; form = true; }
  function openEdit(e: PortalEvent) { editingId = e.id; const { title, category, date, startTime, endTime, location, organizer, description } = e; f = { title, category, date, startTime, endTime, location, organizer, description, dressCode: e.dressCode ?? '', ticketsText: (e.tickets ?? []).map(t => `${t.name} | ${t.price}`).join('\n'), images: [...(e.images ?? [])] }; formError = ''; detail = null; form = true; }
  function save() {
    if (!canEdit) return;
    if (f.endTime && f.startTime && f.endTime <= f.startTime) { formError = 'End time must be after the start time.'; return; }
    const { ticketsText, ...rest } = f;
    const tickets = ticketsText.split('\n').map(l => l.split('|')).map(([n, p]) => ({ name: (n ?? '').trim(), price: (p ?? '').trim() })).filter(t => t.name);
    const clean = { ...rest, title: f.title.trim(), location: f.location.trim(), description: f.description.trim(), dressCode: f.dressCode.trim(), tickets };
    if (editingId) { eventStore.update(v => v.map(e => (e.id === editingId ? { ...e, ...clean } : e))); toast('Event updated'); }
    else { const id = `EV-${Date.now().toString(36).toUpperCase()}`; locallyCreated.add(id); eventStore.update(v => [{ id, ...clean, createdBy: who(), createdAt: new Date().toISOString() }, ...v]); toast('Event recorded'); }
    form = false;
  }
  function confirmDelete() { if (!toDelete || !canDelete) return; const t = toDelete; eventStore.update(v => v.filter(e => e.id !== t.id)); toDelete = null; detail = null; toast(`"${t.title}" deleted`); }
  // Downscale uploaded images so they sync quickly. TODO: upload to server storage instead of data URLs.
  function addImage(e: Event) {
    const input = e.currentTarget as HTMLInputElement, file = input.files?.[0]; input.value = ''; imgError = '';
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { imgError = 'Use a JPG, PNG or WEBP image'; return; }
    if (f.images.length >= 4) { imgError = 'Up to 4 images per event'; return; }
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, 1000 / img.width), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height); f.images = [...f.images, { src: c.toDataURL('image/jpeg', 0.85), caption: file.name.replace(/\.[^.]+$/, '') }]; URL.revokeObjectURL(url); };
    img.onerror = () => { imgError = 'Could not read that image'; URL.revokeObjectURL(url); };
    img.src = url;
  }
  const mon = (d: string) => new Date(`${d}T00:00`).toLocaleDateString('en-US', { month: 'short' }).toUpperCase();
  const dayNum = (d: string) => new Date(`${d}T00:00`).getDate();
</script>

<div class="mx-auto max-w-[1100px] pb-6">
  <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
    <div><div class="eyebrow">COMMUNITY CALENDAR</div><h1 class="heading mb-1 mt-2 text-3xl font-semibold">Events</h1><p class="text-xs text-[#B8A8D4]">Recorded community, government and department events — with full details.</p></div>
    <button class="btn btn-primary text-xs disabled:cursor-not-allowed disabled:opacity-40" disabled={!canEdit} title={canEdit ? 'Record a new event' : 'Only Admins and Uploaders can record events'} on:click={openAdd}>{#if canEdit}<Plus size={15} />{:else}<Lock size={15} />{/if} Add event</button>
  </div>

  <div class="mb-4 grid grid-cols-3 gap-3">
    {#each [['Upcoming', counts.upcoming], ['This month', counts.month], ['Past events', counts.past]] as [label, n]}
      <div class="panel p-4"><div class="eyebrow">{label}</div><b class="heading mt-1 block text-2xl">{n}</b></div>
    {/each}
  </div>

  <div class="panel mb-4 flex flex-wrap items-center gap-2 p-3">
    <div class="flex rounded-lg bg-white/5 p-1 text-xs font-semibold" role="tablist">
      {#each [['upcoming', 'Upcoming'], ['past', 'Past'], ['all', 'All']] as [id, label]}<button role="tab" aria-selected={tab === id} class="rounded-md px-3.5 py-1.5 {tab === id ? 'bg-[#F48FB1] text-[#26143c]' : 'text-[#C9BCDE] hover:text-white'}" on:click={() => (tab = id as typeof tab)}>{label}</button>{/each}
    </div>
    <label class="flex min-w-[10rem] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-[#21143b] px-3 text-[#B8A8D4] focus-within:border-[#F48FB1]"><Search size={15} /><input class="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-[#83739f]" placeholder="Search events…" bind:value={search} aria-label="Search events" /></label>
    <select class="field !w-auto !py-2 text-xs" bind:value={cat} aria-label="Filter by category"><option value="">All categories</option>{#each EVENT_CATEGORIES as c}<option>{c}</option>{/each}</select>
  </div>

  {#each groups as g (g.key)}
    <h2 class="eyebrow mb-2 mt-5 px-1">{g.label}</h2>
    <div class="grid gap-2.5">
      {#each g.items as { e, s } (e.id)}
        <button class="panel flex w-full items-center gap-4 p-3.5 text-left transition hover:border-[#F48FB1]/50 sm:p-4" on:click={() => (detail = e)}>
          <span class="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-[#F48FB1]/10 text-center leading-none text-[#F48FB1]"><span><b class="heading block text-xl">{dayNum(e.date)}</b><small class="text-[9px] font-bold tracking-widest">{mon(e.date)}</small></span></span>
          <span class="min-w-0 flex-1">
            <span class="mb-1 flex flex-wrap items-center gap-1.5"><span class="rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 {catStyle[e.category]}">{e.category}</span><span class="rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 {stStyle[s]}">{s}</span>{#if s === 'Upcoming'}<span class="text-[10px] text-[#B8A8D4]">starts in {countdown(startOf(e).getTime() - $now)}</span>{/if}</span>
            <b class="block truncate text-sm sm:text-base">{e.title}</b>
            <span class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#B8A8D4]"><span class="flex items-center gap-1"><Clock size={12} />{fmtTime(e.startTime)}{e.endTime ? ` – ${fmtTime(e.endTime)}` : ''}</span><span class="flex items-center gap-1"><MapPin size={12} />{e.location}</span></span>
          </span>
          {#if e.images?.length}<img src={e.images[0].src} alt="" class="hidden h-16 w-12 shrink-0 rounded-md object-cover ring-1 ring-white/15 sm:block" loading="lazy" />{/if}
        </button>
      {/each}
    </div>
  {:else}
    <div class="panel grid place-items-center px-6 py-16 text-center"><span class="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white/5 text-[#F48FB1]"><CalendarX2 size={26} /></span>
      <h3 class="heading text-lg font-semibold">{$eventStore.length ? 'No events match' : 'No events recorded yet'}</h3><p class="mt-1 text-xs text-[#B8A8D4]">{$eventStore.length ? 'Try another tab, category or search term.' : 'Recorded events will appear here.'}</p></div>
  {/each}
</div>

<!-- Details -->
<Modal open={detail !== null} title={detail?.title ?? ''} subtitle={detail ? `${detail.id} · ${detail.category}` : ''} onClose={() => (detail = null)}>
  {#if detail}
    {@const st = statusOf(detail, $now)}
    <div class="grid gap-4">
      <div class="flex flex-wrap gap-1.5"><span class="rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 {catStyle[detail.category]}">{detail.category}</span><span class="rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 {stStyle[st]}">{st}</span></div>
      {#if st === 'Upcoming'}<div class="rounded-xl border border-[#F48FB1]/30 bg-[#F48FB1]/10 px-4 py-3 text-center"><div class="eyebrow">Starts in</div><b class="heading text-2xl tabular-nums text-[#F48FB1]" aria-live="off">{countdown(startOf(detail).getTime() - $now)}</b></div>
      {:else if st === 'Happening now'}<div class="rounded-xl border border-pink-300/40 bg-pink-400/15 px-4 py-3 text-center text-sm font-bold text-pink-200">● Happening now</div>{/if}
      {#if detail.images?.length}<div class="grid grid-cols-2 gap-2">{#each detail.images as img}<button class="group overflow-hidden rounded-xl ring-1 ring-white/15 {detail.images.length === 1 ? 'col-span-2' : ''}" aria-label="View {img.caption || 'image'} full size" on:click={() => (lightbox = img)}><img src={img.src} alt={img.caption} class="max-h-72 w-full object-cover object-top transition group-hover:scale-[1.02]" loading="lazy" /></button>{/each}</div>{/if}
      <dl class="grid gap-3 text-xs">
        <div class="flex gap-3"><CalendarDays size={16} class="mt-0.5 shrink-0 text-[#F48FB1]" /><div><dt class="text-[#8f7fa6]">Date</dt><dd class="font-semibold">{fmtDate(detail.date)}</dd></div></div>
        <div class="flex gap-3"><Clock size={16} class="mt-0.5 shrink-0 text-[#F48FB1]" /><div><dt class="text-[#8f7fa6]">Time</dt><dd class="font-semibold">{fmtTime(detail.startTime)}{detail.endTime ? ` – ${fmtTime(detail.endTime)}` : ''}</dd></div></div>
        <div class="flex gap-3"><MapPin size={16} class="mt-0.5 shrink-0 text-[#F48FB1]" /><div><dt class="text-[#8f7fa6]">Location</dt><dd class="font-semibold">{detail.location}</dd></div></div>
        <div class="flex gap-3"><Building2 size={16} class="mt-0.5 shrink-0 text-[#F48FB1]" /><div><dt class="text-[#8f7fa6]">Organizer</dt><dd class="font-semibold">{detail.organizer}</dd></div></div>
        {#if detail.dressCode}<div class="flex gap-3"><Shirt size={16} class="mt-0.5 shrink-0 text-[#F48FB1]" /><div><dt class="text-[#8f7fa6]">Dress code</dt><dd class="font-semibold">{detail.dressCode}</dd></div></div>{/if}
      </dl>
      {#if detail.tickets?.length}<div><div class="eyebrow mb-2 flex items-center gap-1.5"><Ticket size={13} /> Tickets</div><ul class="divide-y divide-white/10 overflow-hidden rounded-lg border border-white/10 text-xs">{#each detail.tickets as t}<li class="flex items-center justify-between gap-3 bg-white/[.03] px-3 py-2.5"><span>{t.name}</span><b class="text-[#F48FB1]">{t.price}</b></li>{/each}</ul></div>{/if}
      {#if detail.description}<p class="whitespace-pre-wrap rounded-lg bg-white/5 p-3.5 text-sm leading-relaxed text-[#E4DAF3]">{detail.description}</p>{/if}
      <p class="text-[10px] text-[#8f7fa6]">Recorded by {detail.createdBy} · {new Date(detail.createdAt).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}</p>
      {#if canEdit || canDelete}
        <div class="flex gap-2 border-t border-white/10 pt-3">
          {#if canEdit}<button class="btn text-xs" on:click={() => detail && openEdit(detail)}><Pencil size={14} /> Edit</button>{/if}
          {#if canDelete}<button class="btn ml-auto text-xs !border-rose-400/40 !text-rose-300" on:click={() => (toDelete = detail)}><Trash2 size={14} /> Delete</button>{/if}
        </div>
      {/if}
    </div>
  {/if}
</Modal>

<!-- Add / edit -->
<Modal bind:open={form} title={editingId ? 'Edit event' : 'Record an event'} subtitle="Fill in the details residents will see." onClose={() => (form = false)}>
  <form class="grid gap-3.5" on:submit|preventDefault={save}>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Event title<input class="field" bind:value={f.title} required maxlength="100" placeholder="e.g. Town Hall Meeting" /></label>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Category<select class="field" bind:value={f.category}>{#each EVENT_CATEGORIES as c}<option>{c}</option>{/each}</select></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Organizer<select class="field" bind:value={f.organizer}>{#each DEPARTMENTS as d}<option>{d}</option>{/each}</select></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Date<input class="field" type="date" bind:value={f.date} required /></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Location<input class="field" bind:value={f.location} required maxlength="80" placeholder="Where is it held?" /></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Start time<input class="field" type="time" bind:value={f.startTime} required /></label>
      <label class="grid gap-1.5 text-xs text-[#C9BCDE]">End time (optional)<input class="field" type="time" bind:value={f.endTime} /></label>
    </div>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Details<textarea class="field" rows="4" bind:value={f.description} maxlength="1500" placeholder="What is it about? Who should attend? What to bring?"></textarea></label>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Dress code (optional)<input class="field" bind:value={f.dressCode} maxlength="100" placeholder="e.g. Formal evening attire" /></label>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Tickets (optional) — one per line: Name | Price<textarea class="field" rows="3" bind:value={f.ticketsText} placeholder={'General Admission | 24,000 SCU\nVIP Entry | 24,000 SCU'}></textarea></label>
    <div class="grid gap-2 text-xs text-[#C9BCDE]">Images (optional, up to 4)
      <div class="flex flex-wrap gap-2">
        {#each f.images as img, i}<span class="relative"><img src={img.src} alt={img.caption} class="h-20 w-16 rounded-md object-cover ring-1 ring-white/15" /><button type="button" class="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-rose-500 text-white" aria-label="Remove image" on:click={() => (f.images = f.images.filter((_, n) => n !== i))}><X size={11} /></button></span>{/each}
        {#if f.images.length < 4}<label class="grid h-20 w-16 cursor-pointer place-items-center rounded-md border border-dashed border-white/30 text-[#B8A8D4] hover:border-[#F48FB1]" title="Add image"><ImagePlus size={18} /><input type="file" accept="image/jpeg,image/png,image/webp" hidden on:change={addImage} /></label>{/if}
      </div>
      {#if imgError}<span class="text-rose-300">{imgError}</span>{/if}
    </div>
    {#if formError}<p class="rounded-lg bg-rose-400/10 px-3 py-2 text-xs text-rose-300" role="alert">{formError}</p>{/if}
    <div class="flex justify-end gap-2"><button type="button" class="btn text-xs" on:click={() => (form = false)}>Cancel</button><button class="btn btn-primary text-xs">{editingId ? 'Save changes' : 'Record event'}</button></div>
  </form>
</Modal>

<Modal open={toDelete !== null} title="Delete event?" subtitle={toDelete?.title ?? ''} onClose={() => (toDelete = null)}>
  <div class="flex justify-end gap-2"><button class="btn text-xs" on:click={() => (toDelete = null)}>Cancel</button><button class="btn text-xs !border-rose-400 !bg-rose-500 !text-white hover:!bg-rose-400" on:click={confirmDelete}><Trash2 size={14} /> Delete</button></div>
</Modal>

{#if lightbox}
  <div class="fixed inset-0 z-[90] grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={lightbox.caption || 'Image'}>
    <button class="absolute inset-0 bg-black/85" aria-label="Close image" on:click={() => (lightbox = null)}></button>
    <figure class="relative max-h-full max-w-3xl"><img src={lightbox.src} alt={lightbox.caption} class="max-h-[88vh] rounded-xl object-contain shadow-2xl" />{#if lightbox.caption}<figcaption class="mt-2 text-center text-xs text-[#C9BCDE]">{lightbox.caption}</figcaption>{/if}
      <button class="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white hover:bg-black" aria-label="Close" on:click={() => (lightbox = null)}><X size={18} /></button></figure>
  </div>
{/if}
<svelte:window on:keydown={e => e.key === 'Escape' && lightbox && (lightbox = null)} />
