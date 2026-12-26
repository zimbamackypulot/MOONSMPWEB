<script lang="ts">
  import { onMount } from 'svelte';
  import { Users, Trash2, ShieldCheck } from 'lucide-svelte';
  import { user, listUsers, setUserRole, deleteUser, type AccountRow, type Role } from '../../lib/auth';
  import { toast } from '../../lib/stores';

  let rows: AccountRow[] = [], loading = true, error = '';
  const ROLES: Role[] = ['Admin', 'Uploader', 'Viewer'];
  const when = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });

  async function refresh() { try { rows = await listUsers(); error = ''; } catch (e) { error = e instanceof Error ? e.message : 'Failed to load'; } loading = false; }
  async function changeRole(u: AccountRow, role: Role) { try { await setUserRole(u.email, role); toast(`${u.email} is now ${role}`); } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error'); } await refresh(); }
  async function remove(u: AccountRow) { if (!confirm(`Delete account "${u.email}"? They will be signed out.`)) return; try { await deleteUser(u.email); toast(`${u.email} deleted`); } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'error'); } await refresh(); }
  onMount(refresh);
</script>

<div class="mx-auto max-w-[1100px] pb-6">
  <div class="eyebrow">ADMINISTRATION</div><h1 class="heading mb-1 mt-2 text-3xl font-semibold">Accounts</h1>
  <p class="mb-5 text-xs text-[#B8A8D4]">New registrations start as <b>Viewer</b>. Promote trusted people to Uploader (can upload and respond) or Admin (full control).</p>
  <section class="panel scrollbar overflow-x-auto">
    {#if loading}<p class="p-8 text-center text-sm text-[#B8A8D4]">Loading accounts…</p>
    {:else if error}<p class="p-8 text-center text-sm text-rose-300" role="alert">{error}</p>
    {:else}
      <table class="tbl min-w-[600px]"><thead><tr><th>Name</th><th>Email</th><th>Joined</th><th>Role</th><th class="text-right">Actions</th></tr></thead>
        <tbody>{#each rows as u (u.email)}<tr>
          <td class="font-semibold">{u.displayName}{#if u.email === $user?.email} <span class="ml-1 rounded-full bg-[#F48FB1]/15 px-1.5 text-[9px] font-bold text-[#F48FB1]">YOU</span>{/if}</td>
          <td class="text-[#B8A8D4]">{u.email}</td><td class="text-xs text-[#C9BCDE]">{when(u.createdAt)}</td>
          <td><select class="field !w-auto !py-1.5 text-xs" value={u.role} aria-label="Role for {u.email}" on:change={e => changeRole(u, e.currentTarget.value as Role)}>{#each ROLES as r}<option>{r}</option>{/each}</select></td>
          <td class="text-right">{#if u.email !== $user?.email}<button class="rounded-md p-2 text-rose-300/80 hover:bg-rose-400/10" aria-label="Delete {u.email}" title="Delete account" on:click={() => remove(u)}><Trash2 size={15} /></button>{/if}</td>
        </tr>{/each}</tbody></table>
      <p class="flex items-center gap-2 border-t border-white/10 px-4 py-3 text-[11px] text-[#8f7fa6]"><Users size={13} />{rows.length} account{rows.length === 1 ? '' : 's'} <ShieldCheck size={13} class="ml-3" />Passwords are stored hashed (scrypt) and never shown.</p>
    {/if}
  </section>
</div>
