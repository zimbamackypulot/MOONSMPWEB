<script lang="ts">
  import { ArrowRight, Users, Construction, Scale, Landmark, Wallet, Mail, Archive, BadgeCheck, Copy, Radio, CalendarDays, ShieldCheck, FileText, Send, CheckCircle2 } from 'lucide-svelte';
  import OfficerCarousel from '../ui/OfficerCarousel.svelte';
  import AuthModal from '../ui/AuthModal.svelte';
  import { user, logout } from '../../lib/auth';
  import { citizenStore, ticketStore, docketStore, noticeStore, enterPortal, toast, submitInquiry } from '../../lib/stores';
  import { officerStore } from '../../lib/officers';
  import { reportStore } from '../../lib/reports';
  import { live, presence } from '../../lib/sync';
  import { eventStore, statusOf, startOf, fmtTime, fmtDate, now, countdown } from '../../lib/events';

  const departments = [
    { id: 'nsrs', name: 'Citizen Registry', short: 'NSRS', desc: 'Identity verification and community records.', icon: Users, tint: 'text-pink-300 bg-pink-400/10' },
    { id: 'dpwh', name: 'Public Works', short: 'DPWH', desc: 'Build and repair requests, tracked to completion.', icon: Construction, tint: 'text-sky-300 bg-sky-400/10' },
    { id: 'court', name: 'Supreme Court', short: 'COURT', desc: 'Public docket, filings and ordinances.', icon: Scale, tint: 'text-emerald-300 bg-emerald-400/10' },
    { id: 'president', name: 'Office of the President', short: 'EXECUTIVE', desc: 'Notices, announcements and citizen reports.', icon: Landmark, tint: 'text-amber-300 bg-amber-400/10' },
    { id: 'nfs', name: 'Finance Board', short: 'NFS', desc: 'Transparent department budgets and proposals.', icon: Wallet, tint: 'text-fuchsia-300 bg-fuchsia-400/10' }
  ];
  const services = [
    { id: 'webmail', name: 'Official webmail', desc: 'Role-based @moonsmp.gov department mail.', icon: Mail },
    { id: 'reports', name: 'Reports archive', desc: 'Versioned reports with retention tracking.', icon: Archive },
    { id: 'officers', name: 'Officer directory', desc: 'Meet the people serving the community.', icon: BadgeCheck }
  ];
  $: stats = [
    { label: 'Registered citizens', value: $citizenStore.length },
    { label: 'Active work orders', value: $ticketStore.filter(t => t.status !== 'Completed').length },
    { label: 'Open case dockets', value: $docketStore.filter(d => d.status !== 'Resolved').length },
    { label: 'Archived reports', value: $reportStore.length }
  ];
  const topics = [{ v: 'dims', l: 'General / DIMS Office' }, { v: 'nsrs', l: 'Citizen registration (NSRS)' }, { v: 'dpwh', l: 'Public works (DPWH)' }, { v: 'court', l: 'Supreme Court' }, { v: 'president', l: "Office of the President" }, { v: 'nfs', l: 'Finance Board' }] as const;
  let iName = '', iContact = '', iDept: (typeof topics)[number]['v'] = 'dims', iSubject = '', iMessage = '', iTrap = '', sentId = '', sending = false, formError = '';
  function sendInquiry() {
    formError = '';
    if (iTrap) return;                                              // honeypot: bots fill hidden fields
    if (iMessage.trim().length < 10) { formError = 'Please describe your question in at least 10 characters.'; return; }
    const last = Number(localStorage.getItem('moon-inq-last') || 0);
    if (Date.now() - last < 30000) { formError = 'Please wait a few seconds before sending another inquiry.'; return; }
    sending = true;
    // TODO: POST /api/inquiries (+ CAPTCHA / rate limiting on the server). Currently saved to the shared store.
    setTimeout(() => {
      sentId = submitInquiry({ name: iName.trim(), contact: iContact.trim(), department: iDept, subject: iSubject.trim(), message: iMessage.trim() });
      localStorage.setItem('moon-inq-last', String(Date.now()));
      sending = false; iName = iContact = iSubject = iMessage = '';
    }, 500);
  }
  // Visitors must log in or register before opening any portal page.
  let authMode: '' | 'login' | 'register' = '', pending = 'home';
  function go(view = 'home') { if ($user) enterPortal(view); else { pending = view; authMode = 'login'; } }
  function openAuth(m: 'login' | 'register') { pending = 'home'; authMode = m; }
  function authed(m: 'login' | 'register') { authMode = ''; toast(m === 'register' ? 'Account created — welcome to Moon SMP!' : 'Logged in'); enterPortal(pending); }
  $: upcoming = $eventStore.filter(e => statusOf(e, $now) !== 'Completed').sort((a, b) => +startOf(a) - +startOf(b)).slice(0, 4);
  $: featured = upcoming[0] ?? null;
  async function signOut() { await logout(); toast('Logged out'); }
  async function copyIp() { try { await navigator.clipboard.writeText('91.197.55.210:26062'); toast('Server IP copied to clipboard'); } catch { toast('Server IP: 91.197.55.210:26062', 'error'); } }
</script>

<div class="min-h-screen bg-[#1E1138] text-[#F8F4FF]">
  <!-- Nav -->
  <header class="sticky top-0 z-40 border-b border-white/10 bg-[#1E1138]/85 backdrop-blur">
    <div class="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5">
      <a href="#top" class="flex items-center gap-2.5"><img src="/logo/logo.jpg" alt="Moon SMP logo" class="h-9 w-9 rounded-xl object-cover ring-1 ring-[#F48FB1]/40" /><span class="heading text-sm font-bold tracking-wide">MOON SMP <small class="block text-[9px] font-medium tracking-[.16em] text-[#B8A8D4]">GOVERNMENT PORTAL</small></span></a>
      <nav class="ml-auto hidden items-center gap-6 text-xs font-semibold text-[#C9BCDE] md:flex">
        <a class="hover:text-white" href="#departments">Departments</a><a class="hover:text-white" href="#services">Services</a><a class="hover:text-white" href="#officers">Officers</a><a class="hover:text-white" href="#events">Events</a><a class="hover:text-white" href="#updates">Updates</a><a class="hover:text-white" href="#contact">Contact</a>
      </nav>
      <span class="ml-auto hidden items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-bold tracking-wider sm:flex md:ml-0 {$live ? 'text-emerald-300' : 'text-amber-300'}"><Radio size={11} />{$live ? `LIVE · ${$presence} ONLINE` : 'LOCAL MODE'}</span>
      {#if $user}
        <span class="hidden text-xs text-[#C9BCDE] lg:inline">Hi, <b class="text-white">{$user.displayName.split(' ')[0]}</b></span>
        <button class="btn btn-primary !min-h-[38px] text-xs" on:click={() => go()}>Open portal <ArrowRight size={14} /></button>
        <button class="btn !min-h-[38px] text-xs" on:click={signOut}>Log out</button>
      {:else}
        <button class="btn !min-h-[38px] text-xs" on:click={() => openAuth('login')}>Log in</button>
        <button class="btn btn-primary !min-h-[38px] text-xs" on:click={() => openAuth('register')}>Register</button>
      {/if}
    </div>
  </header>

  <main id="top">
    <!-- Hero -->
    <section class="grid-bg relative overflow-hidden">
      <div class="pointer-events-none absolute -right-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-[#F48FB1]/20 blur-3xl"></div>
      <div class="pointer-events-none absolute -bottom-32 left-1/4 h-80 w-80 rounded-full bg-violet-500/20 blur-3xl"></div>
      <div class="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-[1.2fr_.8fr] md:py-24">
        <div>
          <div class="eyebrow flex items-center gap-2"><span class="text-[#F48FB1]">✦</span> Moon SMP · Civic services</div>
          <h1 class="heading mt-4 text-4xl font-bold leading-[1.1] sm:text-5xl lg:text-6xl">The records that<br /><em class="not-italic text-[#F48FB1]">keep us connected.</em></h1>
          <p class="mt-5 max-w-xl text-sm leading-relaxed text-[#C9BCDE] sm:text-base">One place for citizen registration, public works, court filings, executive notices and the community budget — updated live for everyone in Moon SMP.</p>
          <div class="mt-7 flex flex-wrap items-center gap-3">
            {#if $user}
              <button class="btn btn-primary" on:click={() => go()}>Open the portal <ArrowRight size={16} /></button>
            {:else}
              <button class="btn btn-primary" on:click={() => openAuth('register')}>Create an account <ArrowRight size={16} /></button>
              <button class="btn" on:click={() => openAuth('login')}>Log in</button>
            {/if}
            <button class="flex items-center gap-2 text-xs text-[#B8A8D4] hover:text-white" on:click={copyIp}><Copy size={14} /> 91.197.55.210:26062</button>
          </div>
        </div>
        <div class="relative mx-auto grid aspect-square w-full max-w-xs place-items-center">
          <div class="absolute inset-0 rounded-full border border-[#F48FB1]/25"></div><div class="absolute inset-6 rounded-full border border-dashed border-white/15"></div>
          <img src="/logo/logo.jpg" alt="Moon SMP — cherry blossom crescent moon logo" class="relative h-52 w-52 rounded-3xl object-cover shadow-[0_0_70px_rgba(244,143,177,.4)] ring-1 ring-[#F48FB1]/40 sm:h-56 sm:w-56" />
          <div class="absolute bottom-3 rounded-full border border-white/10 bg-[#1E1138]/90 px-4 py-1.5 text-center text-[10px] tracking-wider"><b class="heading block text-xs">MOON SMP</b><span class="text-[#B8A8D4]">COMMUNITY · EST. 2024</span></div>
        </div>
      </div>
      <!-- Live stats -->
      <div class="relative mx-auto grid max-w-6xl grid-cols-2 gap-3 px-5 pb-12 md:grid-cols-4">
        {#each stats as s}
          <div class="panel p-4"><b class="heading block text-3xl">{s.value}</b><span class="mt-1 block text-[11px] text-[#B8A8D4]">{s.label}</span></div>
        {/each}
      </div>
    </section>

    <!-- Departments -->
    <section id="departments" class="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
      <div class="eyebrow">Your civic directory</div><h2 class="heading mt-2 text-3xl font-semibold">Five departments, one community</h2>
      <div class="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each departments as d}
          <button class="panel group flex flex-col gap-3 p-5 text-left transition hover:-translate-y-0.5 hover:border-[#F48FB1]/50" on:click={() => go(d.id)}>
            <span class="grid h-11 w-11 place-items-center rounded-xl {d.tint}"><svelte:component this={d.icon} size={20} /></span>
            <div><span class="text-[10px] font-bold tracking-[.14em] text-[#8f7fa6]">{d.short}</span><h3 class="heading text-lg font-semibold">{d.name}</h3></div>
            <p class="text-xs leading-relaxed text-[#B8A8D4]">{d.desc}</p>
            <span class="mt-auto flex items-center gap-1 text-xs font-semibold text-[#F48FB1]">Open <ArrowRight size={13} class="transition group-hover:translate-x-1" /></span>
          </button>
        {/each}
      </div>
    </section>

    <!-- Services -->
    <section id="services" class="border-y border-white/10 bg-white/[.02]">
      <div class="mx-auto grid max-w-6xl scroll-mt-20 gap-8 px-5 py-14 lg:grid-cols-[.8fr_1.2fr]">
        <div><div class="eyebrow">Services</div><h2 class="heading mt-2 text-3xl font-semibold">Everything works in realtime</h2>
          <p class="mt-3 text-sm leading-relaxed text-[#B8A8D4]">Approve a citizen, file a case or publish a notice and everyone connected sees it instantly — no refresh needed.</p>
          <p class="mt-4 flex items-center gap-2 text-xs text-[#C9BCDE]"><ShieldCheck size={15} class="text-emerald-300" /> Role-based access for admins, uploaders and viewers.</p></div>
        <div class="grid gap-3 sm:grid-cols-3">
          {#each services as s}
            <button class="panel p-4 text-left transition hover:border-[#F48FB1]/50" on:click={() => go(s.id)}>
              <span class="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-[#F48FB1]/10 text-[#F48FB1]"><svelte:component this={s.icon} size={18} /></span>
              <b class="heading block text-sm">{s.name}</b><span class="mt-1 block text-[11px] leading-relaxed text-[#B8A8D4]">{s.desc}</span>
            </button>
          {/each}
        </div>
      </div>
    </section>

    <!-- Officers -->
    <section id="officers" class="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
      <div class="mb-7 flex flex-wrap items-end justify-between gap-3"><div><div class="eyebrow">Meet the team</div><h2 class="heading mt-2 text-3xl font-semibold">Our officers</h2></div>
        <button class="btn text-xs" on:click={() => go('officers')}>View all <ArrowRight size={14} /></button></div>
      <OfficerCarousel list={$officerStore} />
    </section>

    <!-- Events -->
    {#if featured}
      <section id="events" class="border-y border-white/10 bg-white/[.02]">
        <div class="mx-auto max-w-6xl scroll-mt-20 px-5 py-14">
          <div class="eyebrow">What's coming up</div><h2 class="heading mb-7 mt-2 text-3xl font-semibold">Upcoming events</h2>
          <div class="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
            <article class="panel grid overflow-hidden sm:grid-cols-[200px_1fr]">
              {#if featured.images?.length}<img src={featured.images[0].src} alt={featured.title} class="h-64 w-full object-cover object-top sm:h-full" loading="lazy" />{:else}<div class="grid h-48 place-items-center bg-[#F48FB1]/10 text-4xl text-[#F48FB1] sm:h-full">✦</div>{/if}
              <div class="flex flex-col gap-3 p-5">
                <span class="w-fit rounded-full bg-[#F48FB1]/15 px-2.5 py-1 text-[10px] font-bold text-[#F48FB1]">{statusOf(featured, $now) === 'Happening now' ? '● HAPPENING NOW' : 'NEXT EVENT'}</span>
                <h3 class="heading text-xl font-semibold leading-snug">{featured.title}</h3>
                <p class="text-xs leading-relaxed text-[#B8A8D4]">{fmtDate(featured.date)} · {fmtTime(featured.startTime)}<br />{featured.location}</p>
                {#if featured.dressCode}<p class="text-[11px] text-[#C9BCDE]">Dress code: {featured.dressCode}</p>{/if}
                {#if statusOf(featured, $now) === 'Upcoming'}<div class="mt-auto rounded-xl bg-white/5 px-4 py-3"><div class="eyebrow">Starts in</div><b class="heading text-2xl tabular-nums text-[#F48FB1]">{countdown(+startOf(featured) - $now)}</b></div>{/if}
                <button class="btn text-xs" on:click={() => go('events')}>View details <ArrowRight size={14} /></button>
              </div>
            </article>
            <div class="grid content-start gap-3">
              {#each upcoming.slice(1) as e (e.id)}
                <button class="panel flex items-center gap-3 p-4 text-left hover:border-[#F48FB1]/50" on:click={() => go('events')}>
                  <span class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#F48FB1]/10 text-center leading-none text-[#F48FB1]"><span><b class="heading block text-lg">{new Date(`${e.date}T00:00`).getDate()}</b><small class="text-[9px] font-bold tracking-widest">{new Date(`${e.date}T00:00`).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</small></span></span>
                  <span class="min-w-0"><b class="block truncate text-sm">{e.title}</b><small class="text-[11px] text-[#B8A8D4]">{fmtTime(e.startTime)} · {e.location}</small></span>
                </button>
              {/each}
            </div>
          </div>
        </div>
      </section>
    {/if}

    <!-- Updates -->
    <section id="updates" class="mx-auto max-w-6xl scroll-mt-20 px-5 pb-16">
      <div class="eyebrow">Community pulse</div><h2 class="heading mb-6 mt-2 text-3xl font-semibold">Latest announcements</h2>
      <div class="grid gap-3 md:grid-cols-2">
        {#each $noticeStore.slice(0, 4) as n (n.id)}
          <article class="panel p-5"><div class="mb-2 flex items-center justify-between text-[11px] text-[#B8A8D4]"><span class="flex items-center gap-1.5 text-[#F48FB1]"><FileText size={13} />{n.category}</span><span class="flex items-center gap-1"><CalendarDays size={12} />{n.date}</span></div>
            <h3 class="heading text-base font-semibold">{n.title}</h3><p class="mt-1.5 line-clamp-3 text-xs leading-relaxed text-[#B8A8D4]">{n.body}</p></article>
        {/each}
        {#if !$noticeStore.length}<p class="panel p-6 text-sm text-[#B8A8D4]">No announcements yet.</p>{/if}
      </div>
      <div class="panel mt-10 flex flex-wrap items-center justify-between gap-4 p-6">
        <div><h3 class="heading text-xl font-semibold">Ready to take part?</h3><p class="text-xs text-[#B8A8D4]">Create a free account to use Moon SMP's civic services.</p></div>
        {#if $user}<button class="btn btn-primary" on:click={() => go()}>Open the portal <ArrowRight size={16} /></button>
        {:else}<div class="flex gap-2"><button class="btn" on:click={() => openAuth('login')}>Log in</button><button class="btn btn-primary" on:click={() => openAuth('register')}>Create account</button></div>{/if}
      </div>
    </section>

    <!-- Contact / inquiries -->
    <section id="contact" class="border-t border-white/10 bg-white/[.02]">
      <div class="mx-auto grid max-w-6xl scroll-mt-20 gap-10 px-5 py-14 lg:grid-cols-[.8fr_1.2fr]">
        <div>
          <div class="eyebrow">Contact us</div><h2 class="heading mt-2 text-3xl font-semibold">Have a question?</h2>
          <p class="mt-3 text-sm leading-relaxed text-[#B8A8D4]">Send an inquiry to the right department — no account needed. Your message is delivered straight to their official inbox and answered by an officer.</p>
          <ul class="mt-5 space-y-2.5 text-xs text-[#C9BCDE]">
            <li class="flex gap-2"><CheckCircle2 size={15} class="mt-px shrink-0 text-emerald-300" />Pick the department that fits your question</li>
            <li class="flex gap-2"><CheckCircle2 size={15} class="mt-px shrink-0 text-emerald-300" />You get a reference number to track it</li>
            <li class="flex gap-2"><CheckCircle2 size={15} class="mt-px shrink-0 text-emerald-300" />Or join us in game at <button class="font-semibold text-[#F48FB1] underline" on:click={copyIp}>91.197.55.210:26062</button></li>
          </ul>
        </div>
        <div class="panel p-5 sm:p-6">
          {#if sentId}
            <div class="grid place-items-center gap-3 py-10 text-center" role="status">
              <span class="grid h-14 w-14 place-items-center rounded-2xl bg-emerald-400/10 text-emerald-300"><CheckCircle2 size={28} /></span>
              <h3 class="heading text-xl font-semibold">Inquiry sent!</h3>
              <p class="text-xs text-[#B8A8D4]">Your reference number is <b class="text-white">{sentId}</b>. An officer will review it soon.</p>
              <button class="btn text-xs" on:click={() => (sentId = '')}>Send another inquiry</button>
            </div>
          {:else}
            <form class="grid gap-4" on:submit|preventDefault={sendInquiry}>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Your name<input class="field" bind:value={iName} required maxlength="60" placeholder="In-game or real name" autocomplete="name" /></label>
                <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Email or Minecraft username<input class="field" bind:value={iContact} required maxlength="80" placeholder="How we can reach you" /></label>
              </div>
              <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Topic / department<select class="field" bind:value={iDept}>{#each topics as t}<option value={t.v}>{t.l}</option>{/each}</select></label>
              <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Subject<input class="field" bind:value={iSubject} required maxlength="100" placeholder="Short summary" /></label>
              <label class="grid gap-1.5 text-xs text-[#C9BCDE]">Message<textarea class="field" rows="5" bind:value={iMessage} required maxlength="2000" placeholder="Tell us how we can help…"></textarea><span class="text-right text-[10px] text-[#8f7fa6]">{iMessage.length}/2000</span></label>
              <input class="hidden" tabindex="-1" autocomplete="off" aria-hidden="true" bind:value={iTrap} />
              {#if formError}<p class="rounded-lg bg-rose-400/10 px-3 py-2 text-xs text-rose-300" role="alert">{formError}</p>{/if}
              <button class="btn btn-primary w-full disabled:opacity-60 sm:w-auto sm:justify-self-end" disabled={sending}><Send size={15} />{sending ? 'Sending…' : 'Send inquiry'}</button>
            </form>
          {/if}
        </div>
      </div>
    </section>
  </main>

  <footer class="border-t border-white/10 px-5 py-6 text-center text-[10px] tracking-[.1em] text-[#827294]">© 2026 MOON SMP · DEPARTMENT OF INFORMATION MANAGEMENT SERVICES · BUILT FOR OUR COMMUNITY ✦</footer>
</div>

{#if authMode}<AuthModal mode={authMode} onClose={() => (authMode = '')} onSuccess={authed} />{/if}
