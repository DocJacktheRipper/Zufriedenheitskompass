<script lang="ts">
  import { focusAreas, getExploration, SUFFICIENT } from '../core/checkin';
  import { AREA_IDS, AREAS, type AreaId } from '../core/needs';
  import type { CheckIn } from '../core/types';

  let { checkIn, explore, finish, back }: { checkIn: CheckIn; explore: (id: AreaId) => void; finish: () => void; back: () => void } =
    $props();

  const focus = $derived(focusAreas(checkIn));
  const others = $derived(
    AREA_IDS.filter((id) => !focus.includes(id) && checkIn.needs[id] !== null).sort((a, b) => checkIn.needs[a]! - checkIn.needs[b]!),
  );
  const allFine = $derived(focus.every((id) => (checkIn.needs[id] ?? 0) >= SUFFICIENT));
  const anyExplored = $derived(checkIn.explorations.some((e) => e.causes.length));
</script>

{#snippet areaButton(id: AreaId, big: boolean)}
  {const area = $derived(AREAS[id])}
  {const causes = $derived(getExploration(checkIn, id).causes.length)}
  <button class={['area', { big }]} onclick={() => explore(id)}>
    <span class="emoji" aria-hidden="true">{area.emoji}</span>
    <span class="text">
      <strong>{area.label}</strong>
      <span class="muted small">{causes ? `${causes} ${causes === 1 ? 'Grund' : 'Gründe'} festgehalten` : area.maslow}</span>
    </span>
    <span class="value" aria-label="{checkIn.needs[id]} von 10">{checkIn.needs[id]}<span class="muted small">/10</span></span>
  </button>
{/snippet}

<section class="page">
  <h1>Woran liegt es?</h1>
  <p class="muted">
    {allFine
      ? 'Alle Bereiche sind recht gut erfüllt. Wenn du magst, schau dir trotzdem den niedrigsten genauer an.'
      : `${focus.length === 1 ? 'Dieser Bereich ist' : 'Diese Bereiche sind'} gerade am wenigsten erfüllt. Such dir einen aus, um herauszufinden, woran es liegt.`}
  </p>

  <div class="list">
    {#each focus as id (id)}{@render areaButton(id, true)}{/each}
  </div>

  {#if others.length}
    <details>
      <summary class="muted">Einen anderen Bereich anschauen</summary>
      <div class="list">
        {#each others as id (id)}{@render areaButton(id, false)}{/each}
      </div>
    </details>
  {/if}

  <div class="actions">
    <button class="btn" onclick={back}>Zurück</button>
    <button class={['btn', { primary: anyExplored }]} onclick={finish}>Zur Auswertung</button>
  </div>
</section>

<style>
  .list { display: grid; gap: 0.6rem; }
  .area {
    display: flex; align-items: center; gap: 0.9rem; width: 100%; padding: 0.8rem 1rem; text-align: left;
    border: 1px solid var(--line); border-radius: 16px; background: var(--card);
  }
  .area:hover { border-color: var(--muted); }
  .area.big { padding: 1rem 1.1rem; box-shadow: 0 2px 10px rgb(0 0 0 / 0.06); }
  .area.big strong { font-size: 1.1rem; }
  .emoji { font-size: 1.7rem; }
  .text { flex: 1; display: grid; }
  .value { font-weight: 700; font-size: 1.3rem; font-variant-numeric: tabular-nums; }
  details { display: grid; gap: 0.6rem; }
  summary { cursor: pointer; padding: 0.4rem 0; margin-bottom: 0.6rem; }
</style>
