<script lang="ts">
  import { onMount } from 'svelte';
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import type { Officer } from '../../lib/officers';

  export let list: Officer[] = [];
  export let autoplay = true;
  export let interval = 4500;

  let track: HTMLDivElement;
  let active = 0, paused = false, dragging = false, startX = 0, startLeft = 0;
  let failed: Record<string, boolean> = {};
  let reduce = false;

  const ini = (n: string) => n.replace(/^Hon\.\s*/, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const slides = () => (track ? (Array.from(track.children) as HTMLElement[]) : []);

  function nearest() {
    const mid = track.scrollLeft + track.clientWidth / 2; let best = 0, dist = Infinity;
    slides().forEach((el, i) => { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
    return best;
  }
  function goTo(i: number) {
    const el = slides()[Math.max(0, Math.min(list.length - 1, i))]; if (!el) return;
    track.scrollTo({ left: el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2, behavior: reduce ? 'auto' : 'smooth' });
  }
  const next = () => goTo(active + 1), prev = () => goTo(active - 1);

  // Touch uses native swipe (scroll-snap). Mouse gets click-and-drag.
  function down(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    dragging = true; startX = e.clientX; startLeft = track.scrollLeft; track.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) { if (dragging) track.scrollLeft = startLeft - (e.clientX - startX); }
  function up() { if (!dragging) return; dragging = false; goTo(nearest()); }
  function key(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Home') { e.preventDefault(); goTo(0); } else if (e.key === 'End') { e.preventDefault(); goTo(list.length - 1); }
  }

  onMount(() => {
    reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    goTo(0);
    if (!autoplay || reduce) return;
    const t = setInterval(() => { if (!paused && !dragging && !document.hidden && list.length > 1) goTo(active >= list.length - 1 ? 0 : active + 1); }, interval);
    return () => clearInterval(t);
  });
</script>

<div class="carousel" role="region" aria-roledescription="carousel" aria-label="Our officers"
  on:pointerenter={() => (paused = true)} on:pointerleave={() => (paused = false)} on:focusin={() => (paused = true)} on:focusout={() => (paused = false)}
  on:touchstart|passive={() => (paused = true)} on:touchend={() => setTimeout(() => (paused = false), 6000)}>
  <button class="arrow left" aria-label="Previous officer" disabled={active <= 0} on:click={prev}><ChevronLeft size={20} /></button>
  <div bind:this={track} class="track" class:dragging tabindex="0" on:scroll={() => (active = nearest())} on:keydown={key}
    on:pointerdown={down} on:pointermove={move} on:pointerup={up} on:pointercancel={up} on:dragstart|preventDefault>
    {#each list as o, i (o.id)}
      <article class="slide" class:on={i === active} role="group" aria-roledescription="slide" aria-label="{i + 1} of {list.length}: {o.name}">
        <div class="photo">
          {#if o.photo && !failed[o.id]}<img src={o.photo} alt={o.name} draggable="false" loading={i < 3 ? 'eager' : 'lazy'} on:error={() => (failed[o.id] = true)} />{:else}<span class="ini">{ini(o.name)}</span>{/if}
        </div>
        <div class="info"><b>{o.name}</b><small>{o.title}</small></div>
      </article>
    {/each}
  </div>
  <button class="arrow right" aria-label="Next officer" disabled={active >= list.length - 1} on:click={next}><ChevronRight size={20} /></button>
  <div class="dots" role="tablist" aria-label="Choose an officer">
    {#each list as o, i (o.id)}<button role="tab" aria-selected={i === active} aria-label="Show {o.name}" class:on={i === active} on:click={() => goTo(i)}></button>{/each}
  </div>
  <p class="hint" aria-hidden="true">Swipe or drag to browse</p>
</div>

<style>
  .carousel{position:relative}
  .track{position:relative;display:flex;gap:16px;overflow-x:auto;padding:18px max(16px,calc(50% - 118px)) 22px;scroll-snap-type:x mandatory;-webkit-overflow-scrolling:touch;scrollbar-width:none;cursor:grab;outline:none;overscroll-behavior-x:contain;user-select:none;-webkit-user-select:none}
  .track::-webkit-scrollbar{display:none}
  .track:focus-visible{box-shadow:0 0 0 2px rgba(244,143,177,.5);border-radius:16px}
  .track.dragging{cursor:grabbing;scroll-snap-type:none}
  .slide{flex:0 0 min(72vw,236px);scroll-snap-align:center;border:1px solid rgba(184,168,212,.15);border-radius:16px;overflow:hidden;background:rgba(255,255,255,.03);transform:scale(.9);opacity:.5;filter:saturate(.7);transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .45s,filter .45s,box-shadow .45s}
  .slide.on{transform:scale(1);opacity:1;filter:none;border-color:rgba(244,143,177,.45);box-shadow:0 18px 50px rgba(244,143,177,.18)}
  .photo{aspect-ratio:3/4;background:rgba(184,168,212,.08);display:grid;place-items:center;overflow:hidden;pointer-events:none}
  .photo img{width:100%;height:100%;object-fit:cover;display:block}
  .ini{font:600 40px 'Space Grotesk',sans-serif;color:#F48FB1}
  .info{padding:13px 15px 16px;display:grid;gap:5px;text-align:center}.info b{font-size:14px}.info small{font-size:11px;line-height:1.5;color:#B8A8D4}
  .arrow{position:absolute;top:42%;z-index:2;width:42px;height:42px;display:none;place-items:center;border-radius:50%;border:1px solid rgba(244,143,177,.35);background:rgba(30,17,56,.85);color:#fff;backdrop-filter:blur(6px);transition:.2s}
  .arrow.left{left:6px}.arrow.right{right:6px}.arrow:hover:not(:disabled){background:#F48FB1;color:#26143c}.arrow:disabled{opacity:.3;cursor:default}
  @media(min-width:640px){.arrow{display:grid}}
  .dots{display:flex;justify-content:center;gap:7px;flex-wrap:wrap}
  .dots button{width:8px;height:8px;border-radius:99px;border:0;padding:0;background:rgba(184,168,212,.3);transition:.3s}.dots button.on{width:24px;background:#F48FB1}
  .hint{margin:10px 0 0;text-align:center;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#8f7fa6}
  @media(prefers-reduced-motion:reduce){.slide{transition:none}}
</style>
