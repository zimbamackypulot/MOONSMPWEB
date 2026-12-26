<script lang="ts">
  import Modal from './Modal.svelte';
  import { changePassword } from '../../lib/auth';
  import { toast } from '../../lib/stores';
  export let open = false;
  let current = '', next = '', confirm = '', error = '', busy = false, show = false;
  $: if (!open) { current = next = confirm = error = ''; show = false; }
  async function submit() {
    error = '';
    if (next.length < 8) return void (error = 'New password must be at least 8 characters');
    if (next !== confirm) return void (error = 'Passwords do not match');
    busy = true;
    try { await changePassword(current, next); toast('Password changed'); open = false; }
    catch (e) { error = e instanceof Error ? e.message : 'Could not change password'; }
    finally { busy = false; }
  }
</script>

<Modal {open} title="Change password" subtitle="Other devices will be signed out." onClose={() => (open = false)}>
  <form class="space-y-3" on:submit|preventDefault={submit}>
    <label class="block text-xs text-[#B8A8D4]">Current password
      <input class="field mt-1" type={show ? 'text' : 'password'} bind:value={current} autocomplete="current-password" required /></label>
    <label class="block text-xs text-[#B8A8D4]">New password
      <input class="field mt-1" type={show ? 'text' : 'password'} bind:value={next} autocomplete="new-password" minlength="8" required /></label>
    <label class="block text-xs text-[#B8A8D4]">Confirm new password
      <input class="field mt-1" type={show ? 'text' : 'password'} bind:value={confirm} autocomplete="new-password" required /></label>
    <label class="flex items-center gap-2 text-xs text-[#B8A8D4]"><input type="checkbox" bind:checked={show} /> Show passwords</label>
    {#if error}<p class="rounded-lg bg-rose-400/10 px-3 py-2 text-xs text-rose-300" role="alert">{error}</p>{/if}
    <div class="flex justify-end gap-2 pt-1">
      <button type="button" class="btn" on:click={() => (open = false)}>Cancel</button>
      <button class="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
    </div>
  </form>
</Modal>
