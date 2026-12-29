<script lang="ts">
  import { causesByDomain, emotionLabel, overview, SUFFICIENT } from '../core/checkin';
  import { DOMAINS } from '../core/domains';
  import { findEmotion } from '../core/emotions';
  import { AREA_LIST, AREAS, type AreaId } from '../core/needs';
  import type { CheckIn } from '../core/types';
  import { vault } from './vault.svelte';

  let {
    checkIn,
    save,
    savedAt,
    dirty,
    more,
    restart,
  }: {
    checkIn: CheckIn;
    save: () => Promise<boolean>;
    savedAt: string | null;
    dirty: boolean;
    more: () => void;
    restart: () => void;
  } = $props();

  const stats = $derived(overview(checkIn));
  const domains = $derived(causesByDomain(checkIn));
  const maxDomain = $derived(Math.max(1, ...domains.map((d) => d.weight)));
  const explorations = $derived(
    checkIn.explorations.filter((e) => e.causes.length).sort((a, b) => (checkIn.needs[a.areaId] ?? 0) - (checkIn.needs[b.areaId] ?? 0)),
  );
  const emotions = $derived(
    [...checkIn.emotions].sort((a, b) => b.intensity - a.intensity).map((e) => ({ ...e, emotion: findEmotion(e.id) })),
  );
  let saving = $state(false);
  let saveNote = $state('');

  const balanceText = (b: number) => (b > 0.33 ? 'eher angenehm' : b < -0.33 ? 'eher unangenehm' : 'gemischt');
  const time = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

  async function onSave() {
    saving = true;
    saveNote = '';
    try {
      saveNote = (await save()) ? 'Gespeichert.' : '';
    } finally {
      saving = false;
    }
  }

  /** Rohdaten als JSON-Datei, etwa zum Vergleichen oder für eine spätere Auswertung über viele Personen. */
  function exportJson() {
    const blob = new Blob([JSON.stringify({ app: 'zufriedenheitskompass', ...checkIn }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: `check-in-${checkIn.createdAt.slice(0, 10)}.json` });
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

{#snippet bar(label: string, value: number, max: number, color: string, text: string)}
  <div class="row" title="{label}: {text}">
    <span class="label">{label}</span>
    <span class="track"><span class="fill" style:width="{(value / max) * 100}%" style:background={color}></span></span>
    <span class="num">{text}</span>
  </div>
{/snippet}

<section class="page">
  <h1>Dein Check-in</h1>
  <p class="muted small">{time(checkIn.createdAt)} · Eine Momentaufnahme zur Orientierung, keine Diagnose.</p>

  <div class="tiles">
    <div class="card tile">
      <span class="big">{stats.sufficient}<span class="of">/{stats.rated}</span></span>
      <span class="muted small">Bereiche ausreichend erfüllt (ab {SUFFICIENT})</span>
    </div>
    <div class="card tile">
      <span class="big">{stats.average?.toLocaleString('de-DE') ?? '–'}</span>
      <span class="muted small">Bedürfnisse im Schnitt (1–10)</span>
    </div>
    <div class="card tile">
      <span class="big text">{stats.emotionBalance === null ? '–' : balanceText(stats.emotionBalance)}</span>
      <span class="muted small">Gefühlslage</span>
    </div>
  </div>

  <div class="card stack">
    <h2>Bedürfnisse</h2>
    <div class="chart needs">
      {#each AREA_LIST as area (area.id)}
        {const v = $derived(checkIn.needs[area.id as AreaId])}
        {@render bar(`${area.emoji} ${area.label}`, v ?? 0, 10, 'var(--need)', v === null ? '–' : `${v}/10`)}
      {/each}
      <p class="threshold small muted">┆ Linie: ab {SUFFICIENT} ausreichend erfüllt</p>
    </div>
  </div>

  {#if emotions.length}
    <div class="card stack">
      <h2>Gefühle</h2>
      <p class="legend small muted">
        <span><i style:background="var(--pleasant)"></i>angenehm</span>
        <span><i style:background="var(--unpleasant)"></i>unangenehm</span>
        <span><i style:background="var(--open-line)"></i>eigenes</span>
      </p>
      <div class="chart">
        {#each emotions as e (e.id)}
          {const color = $derived(e.emotion ? (e.emotion.valence === 'pleasant' ? 'var(--pleasant)' : 'var(--unpleasant)') : 'var(--open-line)')}
          {@render bar(`${e.emotion?.emoji ?? '💬'} ${emotionLabel(e)}`, e.intensity, 10, color, `${e.intensity}/10`)}
        {/each}
      </div>
    </div>
  {/if}

  {#if explorations.length}
    <div class="card stack">
      <h2>Gründe</h2>
      {#each explorations as exploration (exploration.areaId)}
        <div class="stack group">
          <h3>{AREAS[exploration.areaId].emoji} {AREAS[exploration.areaId].label} <span class="muted small">({checkIn.needs[exploration.areaId]}/10)</span></h3>
          <div class="chart">
            {#each [...exploration.causes].sort((a, b) => b.intensity - a.intensity) as cause (cause.id)}
              {@render bar(cause.label, cause.intensity, 10, 'var(--reason)', `${cause.intensity}/10`)}
            {/each}
          </div>
        </div>
      {/each}
    </div>

    <div class="card stack">
      <h2>Wo die Gründe liegen</h2>
      <p class="muted small">Summe der Stärken je Lebensbereich, angelehnt an die Domänen des Bruttonationalglücks.</p>
      <div class="chart">
        {#each domains as d (d.domain)}
          {@render bar(DOMAINS[d.domain].label, d.weight, maxDomain, 'var(--reason)', `${d.weight} (${d.count})`)}
        {/each}
      </div>
    </div>
  {:else}
    <p class="card muted">Noch keine Gründe festgehalten. Über „Weiteren Bereich anschauen“ kannst du herausfinden, woran es liegt.</p>
  {/if}

  <div class="actions">
    <button class="btn" onclick={more}>Weiteren Bereich anschauen</button>
    <button class="btn" onclick={exportJson}>Als JSON exportieren</button>
    <button class="btn" onclick={restart}>Neuer Check-in</button>
    {#if vault.status !== 'open'}
      <button class="btn primary" onclick={onSave} disabled={saving}>Speichern</button>
    {/if}
  </div>
  <p class="muted small" role="status" style="text-align:right">
    {#if vault.status === 'open'}
      {savedAt && !dirty ? '✓ Automatisch gespeichert, verschlüsselt auf diesem Gerät.' : 'Wird gespeichert …'}
    {:else if saveNote}{saveNote}{:else}Nicht gespeichert. Ohne Speichern entsteht kein Verlauf.{/if}
  </p>
</section>

<style>
  h2 { font-size: 1.05rem; }
  h3 { font-size: 0.95rem; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr)); gap: 0.75rem; }
  .tile { display: grid; gap: 0.2rem; }
  .big { font-size: 1.6rem; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
  .big.text { font-size: 1.25rem; }
  .of { font-size: 1rem; color: var(--muted); }
  .chart { display: grid; gap: 0.45rem; position: relative; }
  .row { display: grid; grid-template-columns: minmax(7rem, 36%) 1fr 3.6rem; align-items: center; gap: 0.6rem; }
  .label { overflow-wrap: anywhere; line-height: 1.25; }
  @media (max-width: 560px) {
    .row { grid-template-columns: 1fr 3.6rem; row-gap: 0.15rem; }
    .label { grid-column: 1 / -1; }
    .chart { gap: 0.7rem; }
  }
  .track { height: 12px; background: var(--track); border-radius: 4px; overflow: hidden; }
  .fill { min-width: 2px; }
  .fill { display: block; height: 100%; border-radius: 0 4px 4px 0; }
  .num { text-align: right; font-variant-numeric: tabular-nums; color: var(--muted); font-size: 0.875rem; }
  /* Schwelle: gestrichelte Linie bei 7 von 10 in jeder Spur */
  .needs .track { position: relative; overflow: visible; }
  .needs .fill { border-radius: 4px; }
  .needs .track::after { content: ''; position: absolute; left: 70%; top: -4px; bottom: -4px; border-left: 2px dashed var(--muted); }
  .threshold { text-align: right; }
  .legend { display: flex; gap: 1rem; flex-wrap: wrap; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 0.35rem; vertical-align: middle; }
  .group + .group { padding-top: 0.6rem; border-top: 1px solid var(--line); }
</style>
