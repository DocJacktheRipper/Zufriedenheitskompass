<script lang="ts">
  import { ratedAreas, setNeed } from '../core/checkin';
  import { AREA_LIST, type AreaId } from '../core/needs';
  import type { CheckIn } from '../core/types';
  import Scale from './Scale.svelte';

  let { checkIn, change, next, back }: { checkIn: CheckIn; change: (c: CheckIn) => void; next: () => void; back: () => void } =
    $props();

  const done = $derived(ratedAreas(checkIn).length);
</script>

<section class="page">
  <h1>Wie gut sind deine Bedürfnisse gerade erfüllt?</h1>
  <p class="muted">Ein grobes Gefühl reicht. 1 heißt: fehlt mir sehr. 10 heißt: voll erfüllt.</p>

  <div class="stack">
    {#each AREA_LIST as area (area.id)}
      <div class="card area">
        <div class="title">
          <span class="emoji" aria-hidden="true">{area.emoji}</span>
          <div>
            <h2>{area.label}</h2>
            <p class="muted small">{area.examples.join(' · ')}</p>
          </div>
        </div>
        <Scale value={checkIn.needs[area.id as AreaId]} label="Wie gut ist {area.label} erfüllt?" low="fehlt sehr" high="voll erfüllt"
          onchange={(v) => change(setNeed(checkIn, area.id as AreaId, v))} />
      </div>
    {/each}
  </div>

  <div class="actions">
    <button class="btn" onclick={back}>Zurück</button>
    <button class="btn primary" disabled={done < AREA_LIST.length} onclick={next}>
      {done < AREA_LIST.length ? `Noch ${AREA_LIST.length - done} einschätzen` : 'Weiter'}
    </button>
  </div>
</section>

<style>
  .area { display: grid; gap: 0.6rem; }
  .title { display: flex; gap: 0.75rem; align-items: center; }
  .title h2 { font-size: 1.1rem; }
  .emoji { font-size: 1.8rem; }
</style>
