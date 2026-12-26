<script lang="ts">
  import { MessageSquare, Search, Mail, Trash2, Lock, CheckCheck } from 'lucide-svelte';
  import { inquiryStore, toast } from '../../lib/stores';
  import { roleStore, can } from '../../lib/reports';
  import type { Inquiry } from '../../lib/types';

  const STATUSES = ['New', 'In progress', 'Resolved'] as const;
  const deptName: Record<string, string> = { dims: 'DIMS Office', dpwh: 'Public Works', nsrs: 'Citizen Registry', court: 'Supreme Court', president: "President's Office", nfs: 'Finance Board' };
  const badge: Record<string, string> = { New: 'bg-pink-400/10 text-pink-300 ring-pink-400/25', 'In progress': 'bg-amber-400/10 text-amber-300 ring-amber-400/25', Resolved: 'bg-emerald-400/10 text-emerald-300 ring-emerald-400/25' };
  let filter: '' | Inquiry['status'] = '', search = '', selectedId = '', reply = '';

  $: canManage = can($roleStore, 'upload');   // Admin + Uploader
  $: canDelete = can($roleStore, 'delete');   // Admin
  $: list = $inquiryStore.filter(i => (!filter || i.status === filter) && `${i.id} ${i.name} ${i.subject} ${i.contact}`.toLowerCase().includes(search.toLowerCase()));
  $: selected = $inquiryStore.find(i => i.id === selectedId) ?? null;
  $: if (selected) reply = selected.response;
  const count = (s: string) => $inquiryStore.filter(i => i.status === s).length;
  const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: '2-digit', hour: 'numeric', minute: '2-digit' });

  function update(id: string, patch: Partial<Inquiry>) { if (!canManage) return; inquiryStore.update(v => v.map(i => (i.id === id ? { ...i, ...patch } : i))); }
  function saveReply() { if (!selected) return; update(selected.id, { response: reply.trim(), status: reply.trim() && selected.status === 'New' ? 'In progress' : selected.status }); toast('Response saved'); }
  function remove() { if (!selected || !canDelete) return; const id = selected.id; inquiryStore.update(v => v.filter(i => i.id !== id)); selectedId = ''; toast(`${id} deleted`); }
</script>

<div class="mx-auto max-w-[1280px] pb-6">
  <div class="mb-5 flex flex-wrap items-start justify-between gap-4">
    <div><div class="eyebrow">PUBLIC CONTACT</div><h1 class="heading mb-1 mt-2 text-3xl font-semibold">Website inquiries</h1><p class="text-xs text-[#B8A8D4]">Questions sent from the public landing page. Each one is also delivered to the department's webmail inbox.</p></div>
    <span class="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-[#B8A8D4]">Signed in as <b class="text-white">{$roleStore}</b></span>
  </div>

  <div class="mb-4 grid grid-cols-3 gap-3">
    {#each STATUSES as s}<button class="panel p-4 text-left {filter === s ? '!border-[#F48FB1]' : ''}" on:click={() => (filter = filter === s ? '' : s)}><div class="eyebrow">{s}</div><b class="heading mt-1 block text-2xl">{count(s)}</b></button>{/each}
  </div>

  <div class="grid gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
    <section class="panel flex max-h-[70vh] flex-col overflow-hidden">
      <label class="m-3 flex items-center gap-2 rounded-lg border border-white/10 bg-[#21143b] px-3 text-[#B8A8D4] focus-within:border-[#F48FB1]"><Search size={15} /><input class="w-full bg-transparent py-2.5 text-sm text-white outline-none placeholder:text-[#83739f]" placeholder="Search inquiries…" bind:value={search} aria-label="Search inquiries" /></label>
      <div class="scrollbar flex-1 divide-y divide-white/5 overflow-y-auto">
        {#each list as i (i.id)}
          <button class="block w-full px-4 py-3 text-left hover:bg-white/5 {selectedId === i.id ? 'bg-[#F48FB1]/10' : ''}" on:click={() => (selectedId = i.id)}>
            <div class="mb-1 flex items-center justify-between gap-2"><span class="rounded-full px-2 py-0.5 text-[9px] font-bold ring-1 {badge[i.status]}">{i.status}</span><span class="text-[10px] text-[#8f7fa6]">{when(i.createdAt)}</span></div>
            <b class="block truncate text-xs">{i.subject}</b><span class="text-[11px] text-[#B8A8D4]">{i.name} · {deptName[i.department]}</span>
          </button>
        {:else}
          <div class="grid place-items-center gap-2 px-6 py-14 text-center text-xs text-[#B8A8D4]"><MessageSquare size={24} class="text-[#F48FB1]" />{$inquiryStore.length ? 'No inquiries match your filters.' : 'No inquiries yet. Messages from the landing page will appear here.'}</div>
        {/each}
      </div>
    </section>

    <section class="panel min-h-[20rem] p-5">
      {#if selected}
        <div class="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0"><div class="text-[11px] text-[#8f7fa6]">{selected.id} · {when(selected.createdAt)}</div><h2 class="heading mt-1 break-words text-xl font-semibold">{selected.subject}</h2></div>
          <span class="rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 {badge[selected.status]}">{selected.status}</span>
        </div>
        <dl class="mb-4 grid grid-cols-2 gap-3 text-xs"><div><dt class="text-[#8f7fa6]">From</dt><dd class="font-semibold">{selected.name}</dd></div><div><dt class="text-[#8f7fa6]">Contact</dt><dd class="break-all font-semibold">{selected.contact}</dd></div><div><dt class="text-[#8f7fa6]">Routed to</dt><dd class="flex items-center gap-1 font-semibold"><Mail size={12} />{selected.department}@moonsmp.gov</dd></div></dl>
        <p class="whitespace-pre-wrap rounded-lg bg-white/5 p-4 text-sm leading-relaxed text-[#E4DAF3]">{selected.message}</p>

        <label class="mt-5 grid gap-1.5 text-xs text-[#C9BCDE]">Response / internal note
          <textarea class="field" rows="4" bind:value={reply} disabled={!canManage} placeholder={canManage ? 'Write the reply you will send to the visitor…' : 'Viewers cannot respond'}></textarea></label>
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button class="btn btn-primary text-xs disabled:opacity-40" disabled={!canManage} on:click={saveReply}>{#if canManage}<CheckCheck size={14} />{:else}<Lock size={14} />{/if} Save response</button>
          {#each STATUSES.filter(s => s !== selected?.status) as s}<button class="btn text-xs disabled:opacity-40" disabled={!canManage} on:click={() => { update(selected.id, { status: s }); toast(`${selected.id} marked ${s}`); }}>Mark {s}</button>{/each}
          {#if canDelete}<button class="btn ml-auto text-xs !border-rose-400/40 !text-rose-300" on:click={remove}><Trash2 size={14} /> Delete</button>{/if}
        </div>
        <p class="mt-3 text-[10px] text-[#8f7fa6]">Replies are stored here; email delivery to the visitor needs a mail service (placeholder).</p>
      {:else}
        <div class="grid h-full min-h-[16rem] place-items-center text-center text-xs text-[#B8A8D4]"><div><MessageSquare size={28} class="mx-auto mb-3 text-[#F48FB1]" />Select an inquiry to read and respond.</div></div>
      {/if}
    </section>
  </div>
</div>
