<script lang="ts">
  import { Eye, EyeOff, LogIn, UserPlus, AlertCircle } from 'lucide-svelte';
  import Modal from './Modal.svelte';
  import { login, register } from '../../lib/auth';

  export let mode: 'login' | 'register' = 'login';
  export let onClose: () => void = () => {};
  export let onSuccess: (mode: 'login' | 'register') => void = () => {};

  let displayName = '', email = '', password = '', confirm = '', show = false, busy = false, error = '';
  const switchTo = (m: 'login' | 'register') => { mode = m; error = ''; password = confirm = ''; };

  async function submit() {
    error = '';
    if (mode === 'register') {
      if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email.trim())) { error = 'Please enter a valid email address.'; return; }
      if (password.length < 8) { error = 'Password must be at least 8 characters.'; return; }
      if (password !== confirm) { error = 'Passwords do not match.'; return; }
    }
    busy = true;
    try {
      if (mode === 'login') await login(email.trim(), password); else await register(displayName.trim(), email.trim(), password);
      onSuccess(mode);
    } catch (e) { error = e instanceof Error ? e.message : 'Something went wrong'; }
    busy = false;
  }
</script>

<Modal open={true} title={mode === 'login' ? 'Welcome back' : 'Create your account'} subtitle={mode === 'login' ? 'Log in to open the Moon SMP portal.' : 'Register to use the portal and its services.'} {onClose}>
  <div class="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-xs font-semibold" role="tablist">
    <button type="button" role="tab" aria-selected={mode === 'login'} class="rounded-lg py-2 {mode === 'login' ? 'bg-[#F48FB1] text-[#26143c]' : 'text-[#C9BCDE] hover:text-white'}" on:click={() => switchTo('login')}>Log in</button>
    <button type="button" role="tab" aria-selected={mode === 'register'} class="rounded-lg py-2 {mode === 'register' ? 'bg-[#F48FB1] text-[#26143c]' : 'text-[#C9BCDE] hover:text-white'}" on:click={() => switchTo('register')}>Register</button>
  </div>
  <form class="grid gap-4" on:submit|preventDefault={submit}>
    {#if mode === 'register'}<label class="grid gap-1.5 text-xs text-[#C9BCDE]">Full name<input class="field" bind:value={displayName} required maxlength="60" autocomplete="name" placeholder="Your name" /></label>{/if}
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Email<input class="field" type="email" inputmode="email" bind:value={email} required maxlength="254" autocomplete="email" placeholder="you@example.com" /></label>
    <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Password
      <span class="relative block"><input class="field !pr-11" type={show ? 'text' : 'password'} bind:value={password} required autocomplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'register' ? 'At least 8 characters' : 'Your password'} />
        <button type="button" class="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-[#B8A8D4] hover:text-white" aria-label={show ? 'Hide password' : 'Show password'} on:click={() => (show = !show)}>{#if show}<EyeOff size={16} />{:else}<Eye size={16} />{/if}</button></span></label>
    {#if mode === 'register'}<label class="grid gap-1.5 text-xs text-[#C9BCDE]">Confirm password<input class="field" type={show ? 'text' : 'password'} bind:value={confirm} required autocomplete="new-password" placeholder="Repeat password" /></label>{/if}
    {#if error}<p class="flex items-start gap-2 rounded-lg bg-rose-400/10 px-3 py-2 text-xs text-rose-300" role="alert"><AlertCircle size={14} class="mt-px shrink-0" />{error}</p>{/if}
    <button class="btn btn-primary w-full disabled:opacity-60" disabled={busy}>{#if mode === 'login'}<LogIn size={16} />{busy ? 'Logging in…' : 'Log in'}{:else}<UserPlus size={16} />{busy ? 'Creating account…' : 'Create account'}{/if}</button>
    <p class="text-center text-[11px] text-[#8f7fa6]">{#if mode === 'login'}New here? <button type="button" class="font-semibold text-[#F48FB1] underline" on:click={() => switchTo('register')}>Create an account</button>{:else}Already registered? <button type="button" class="font-semibold text-[#F48FB1] underline" on:click={() => switchTo('login')}>Log in</button>{/if}</p>
  </form>
</Modal>
