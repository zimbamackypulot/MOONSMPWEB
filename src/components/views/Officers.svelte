<script lang="ts">
  import { UserPlus, Lock, ImagePlus } from 'lucide-svelte';
  import { officerStore, officerGroups, addOfficer, removeOfficer, type Officer } from '../../lib/officers';
  import { roleStore, can } from '../../lib/reports';
  import { toast } from '../../lib/stores';
  import OfficerGrid from '../ui/OfficerGrid.svelte';
  import Modal from '../ui/Modal.svelte';

  const NEW = '__new__';
  let open = false, toRemove: Officer | null = null;
  let name = '', title = '', group = officerGroups[0], newGroup = '', photo = '', photoName = '', photoError = '';

  $: isAdmin = can($roleStore, 'delete'); // Admin only
  $: groups = [...officerGroups, ...new Set($officerStore.map(o => o.group).filter(g => !officerGroups.includes(g)))];

  function reset() { name = ''; title = ''; group = officerGroups[0]; newGroup = ''; photo = ''; photoName = ''; photoError = ''; }
  function openAdd() { reset(); open = true; }

  // Downscale to keep localStorage small. TODO: upload to the server instead of storing a data URL.
  function onPhoto(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0]; photoError = '';
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { photoError = 'Use a JPG, PNG or WEBP image'; return; }
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      const s = Math.min(1, 480 / img.width), c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      photo = c.toDataURL('image/jpeg', 0.82); photoName = f.name; URL.revokeObjectURL(url);
    };
    img.onerror = () => { photoError = 'Could not read that image'; URL.revokeObjectURL(url); };
    img.src = url;
  }
  function submit() {
    if (!isAdmin) return;
    const g = group === NEW ? newGroup.trim() : group;
    if (!name.trim() || !title.trim() || !g) return;
    addOfficer({ name: name.trim(), title: title.trim(), group: g, photo });
    toast(`${name.trim()} added to the officers`); open = false;
  }
  function confirmRemove() { if (!toRemove || !isAdmin) return; removeOfficer(toRemove.id); toast(`${toRemove.name} removed`); toRemove = null; }
</script>

<div class="view">
  <div class="page-top">
    <div><div class="eyebrow">MOON SMP · GOVERNMENT</div><h1 class="heading">Our officers</h1><p>The people serving Moon SMP across every department <span>· {$officerStore.length} officers</span></p></div>
    <div class="actions">
      <span class="role"><span>Signed in as</span><b>{$roleStore}</b></span>
      <button class="btn btn-primary" disabled={!isAdmin} title={isAdmin ? 'Add an officer' : 'Only admins can add officers'} on:click={openAdd}>{#if isAdmin}<UserPlus size={16}/>{:else}<Lock size={16}/>{/if} Add officer</button>
    </div>
  </div>
  {#each groups as g}
    {@const list = $officerStore.filter(o => o.group === g)}
    {#if list.length}<section class="group"><h2 class="heading">{g}</h2><OfficerGrid {list} removable={isAdmin} onRemove={o => (toRemove = o)}/></section>{/if}
  {/each}
</div>

<Modal bind:open title="Add officer" subtitle="Admins can add a new officer to the directory." onClose={() => (open = false)}>
  <form class="form" on:submit|preventDefault={submit}>
    <label>Full name<input class="field" bind:value={name} placeholder="e.g. Juan Dela Cruz" required/></label>
    <label>Position / title<input class="field" bind:value={title} placeholder="e.g. 4th Associate Justice" required/></label>
    <label>Group<select class="field" bind:value={group}>{#each groups as g}<option>{g}</option>{/each}<option value={NEW}>+ New group…</option></select></label>
    {#if group === NEW}<label>New group name<input class="field" bind:value={newGroup} placeholder="e.g. Cabinet" required/></label>{/if}
    <label>Photo (optional)
      <span class="pick"><ImagePlus size={16}/>{photoName || 'Choose JPG, PNG or WEBP'}<input type="file" accept="image/jpeg,image/png,image/webp" on:change={onPhoto} hidden/></span>
      {#if photoError}<small class="err">{photoError}</small>{/if}
    </label>
    {#if photo}<img class="prev" src={photo} alt="Photo preview"/>{/if}
    <div class="form-actions"><button type="button" class="btn" on:click={() => (open = false)}>Cancel</button><button class="btn btn-primary">Add officer</button></div>
  </form>
</Modal>

<Modal open={toRemove !== null} title="Remove officer?" subtitle={toRemove ? `${toRemove.name} · ${toRemove.title}` : ''} onClose={() => (toRemove = null)}>
  <div class="form-actions"><button class="btn" on:click={() => (toRemove = null)}>Cancel</button><button class="btn danger" on:click={confirmRemove}>Remove</button></div>
</Modal>

<style>
  .view{max-width:1280px;margin:auto}.page-top{display:flex;justify-content:space-between;align-items:flex-start;gap:15px;flex-wrap:wrap;margin:3px 0 22px}.page-top h1{font-size:30px;margin:7px 0 4px}.page-top p{font-size:11px;color:#B8A8D4;margin:0}
  .actions{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.actions .btn:disabled{opacity:.45;cursor:not-allowed}
  .role{display:flex;align-items:center;gap:8px;font-size:11px;color:#B8A8D4;border:1px solid rgba(184,168,212,.18);border-radius:9px;padding:8px 11px}.role select{background:transparent;color:#fff;font-weight:600;border:0;outline:0}.role option{background:#241540}
  .group{margin-bottom:26px}.group h2{font-size:16px;margin:0 0 12px}
  .form{display:grid;gap:14px}.form label{display:grid;gap:7px;font-size:11px;color:#C9BCDE}.form-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:4px}
  .pick{display:flex;align-items:center;gap:8px;border:1px dashed rgba(184,168,212,.35);border-radius:9px;padding:11px 13px;cursor:pointer;color:#B8A8D4}.pick:hover{border-color:#F48FB1}.err{color:#fda4af}
  .prev{width:110px;aspect-ratio:3/4;object-fit:cover;border-radius:10px;border:1px solid rgba(184,168,212,.2)}
  .danger{background:#e11d48;border-color:#e11d48;color:#fff}.danger:hover{background:#f43f5e}
</style>
