<script lang="ts">
  import { SUFFICIENT } from '../core/checkin';
  import { areaAverages, DAY_MS, domainTotals, emotionStats, historyPoints, recurringCauses } from '../core/history';
  import { AREA_LIST, type AreaId } from '../core/needs';
  import type { SavedEntry } from '../core/saved';
  import LineChart from './LineChart.svelte';

  let { entries, open, back }: { entries: SavedEntry[]; open: (entry: SavedEntry) => void; back: () => void } = $props();

  const RANGES = [
    { id: '7', label: '7 Tage', days: 7 },
    { id: '30', label: '30 Tage', days: 30 },
    { id: '90', label: '90 Tage', days: 90 },
    { id: 'all', label: 'Alles', days: 0 },
  ];
  let range = $state('30');

  const now = Date.now();
  const since = $derived.by(() => {
    const days = RANGES.find((r) => r.id === range)!.days;
    return days ? now - days * DAY_MS : 0;
  });
  const checkIns = $derived(entries.map((e) => e.checkIn).filter((c) => Date.parse(c.createdAt) >= since));
  const points = $derived(historyPoints(checkIns));
  const start = $derived(since || (points[0]?.t ?? now) - DAY_MS);
  const end = $derived(Math.max(now, points.at(-1)?.t ?? now));
  const emotions = $derived(emotionStats(checkIns).slice(0, 8));
  const maxCount = $derived(Math.max(1, ...emotions.map((e) => e.count)));
  const domains = $derived(domainTotals(checkIns));
  const maxDomain = $derived(Math.max(1, ...domains.map((d) => d.weight)));
  const recurring = $derived(recurringCauses(checkIns).slice(0, 8));
  const averages = $derived(areaAverages(points));

  const select = (id: string) => {
    const entry = entries.find((e) => e.checkIn.id === id);
    if (entry) open(entry);
  };
  const balanceText = (b: number) => (b > 0.33 ? 'eher angenehm' : b < -0.33 ? 'eher unangenehm' : 'gemischt');
  const valenceColor = (v: string | null) => (v === 'pleasant' ? 'var(--pleasant)' : v === 'unpleasant' ? 'var(--unpleasant)' : 'var(--open-line)');
  const date = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
</script>

<section class="page">
  <h1>Dein Verlauf</h1>

  <div class="ranges" role="group" aria-label="Zeitraum">
    {#each RANGES as r (r.id)}
      <button class={['chip', { on: range === r.id }]} aria-pressed={range === r.id} onclick={() => (range = r.id)}>{r.label}</button>
    {/each}
  </div>

  {#if !points.length}
    <p class="card muted">In diesem Zeitraum gibt es noch keine gespeicherten Check-ins.</p>
  {:else}
    <div class="card stack">
      <div>
        <h2>Wie du dich gefühlt hast</h2>
        <p class="muted small">Gefühlslage je Check-in: oben nur angenehme, unten nur unangenehme Gefühle. {points.length} Check-ins.</p>
      </div>
      {#if points.some((p) => p.balance !== null)}
        <LineChart label="Gefühlslage über die Zeit" points={points.filter((p) => p.balance !== null).map((p) => ({ id: p.id, t: p.t, v: p.balance! }))}
          {start} {end} min={-1} max={1} ticks={[-1, 1]} tick={(v) => (v > 0 ? '😊' : '😟')} reference={{ v: 0, label: 'gemischt' }}
          color="var(--ink)" format={(p) => `${balanceText(p.v)} (${p.v.toLocaleString('de-DE')})`} onselect={select} />
      {:else}
        <p class="muted small">Ohne ausgewählte Gefühle gibt es hier keine Linie.</p>
      {/if}

      {#if emotions.length}
        <h3 class="small muted">Häufigste Gefühle</h3>
        <p class="legend small muted">
          <span><i style:background="var(--pleasant)"></i>angenehm</span>
          <span><i style:background="var(--unpleasant)"></i>unangenehm</span>
        </p>
        <div class="bars">
          {#each emotions as e (e.id)}
            <div class="row" title="{e.label}: in {e.count} Check-ins, Stärke im Schnitt {e.averageIntensity}">
              <span>{e.emoji} {e.label}</span>
              <span class="track"><span class="fill" style:width="{(e.count / maxCount) * 100}%" style:background={valenceColor(e.valence)}></span></span>
              <span class="num">{e.count}× · Ø {e.averageIntensity.toLocaleString('de-DE')}</span>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    <div class="card stack">
      <div>
        <h2>Bedürfnisse über die Zeit</h2>
        <p class="muted small">1 bis 10, gestrichelt die Schwelle {SUFFICIENT}.</p>
      </div>
      <div class="multiples">
        {#each AREA_LIST as area (area.id)}
          {const values = $derived(points.filter((p) => p.needs[area.id as AreaId] !== null).map((p) => ({ id: p.id, t: p.t, v: p.needs[area.id as AreaId]! })))}
          <div>
            <h3 class="small">{area.emoji} {area.label} <span class="muted">Ø {averages[area.id as AreaId]?.toLocaleString('de-DE') ?? '–'}</span></h3>
            <LineChart label="{area.label} über die Zeit" points={values} {start} {end} min={1} max={10} ticks={[1, 10]} height={110}
              reference={{ v: SUFFICIENT, label: '' }} format={(p) => `${area.label}: ${p.v}/10`} onselect={select} />
          </div>
        {/each}
      </div>
    </div>

    {#if domains.length}
      <div class="card stack">
        <h2>Wo die Gründe lagen</h2>
        <p class="muted small">Summe der Stärken aller Gründe im Zeitraum, je Lebensbereich.</p>
        <div class="bars">
          {#each domains as d (d.domain)}
            <div class="row" title="{d.label}: {d.count} Gründe, Summe {d.weight}">
              <span>{d.label}</span>
              <span class="track"><span class="fill" style:width="{(d.weight / maxDomain) * 100}%" style:background="var(--reason)"></span></span>
              <span class="num">{d.weight} ({d.count})</span>
            </div>
          {/each}
        </div>
        {#if recurring.length}
          <h3 class="small muted">Gründe, die wiederkehren</h3>
          <ul class="recurring">
            {#each recurring as r (r.label)}<li>{r.label} <span class="muted small">· {r.count} Check-ins, Ø Stärke {r.averageIntensity.toLocaleString('de-DE')}</span></li>{/each}
          </ul>
        {/if}
      </div>
    {/if}

    <details class="card">
      <summary>Als Tabelle</summary>
      <div class="table">
        <table>
          <thead><tr><th>Zeitpunkt</th><th>Gefühlslage</th>{#each AREA_LIST as a (a.id)}<th>{a.label}</th>{/each}</tr></thead>
          <tbody>
            {#each [...points].reverse() as p (p.id)}
              <tr>
                <td><button class="open" onclick={() => select(p.id)}>{date(p.t)}</button></td>
                <td>{p.balance === null ? '–' : p.balance.toLocaleString('de-DE')}</td>
                {#each AREA_LIST as a (a.id)}<td>{p.needs[a.id as AreaId] ?? '–'}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </details>
  {/if}

  <div class="actions"><button class="btn" onclick={back}>Zurück</button></div>
</section>

<style>
  h2 { font-size: 1.05rem; }
  h3 { font-size: 0.9rem; }
  .ranges { display: flex; gap: 0.4rem; flex-wrap: wrap; }
  .chip.on { background: var(--center); color: var(--on-center); border-color: var(--center); }
  .multiples { display: grid; gap: 1rem 1.5rem; grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); }
  .bars { display: grid; gap: 0.45rem; }
  .row { display: grid; grid-template-columns: minmax(7rem, 34%) 1fr 6.5rem; gap: 0.6rem; align-items: center; }
  .track { height: 12px; background: var(--track); border-radius: 4px; overflow: hidden; }
  .fill { display: block; height: 100%; min-width: 2px; border-radius: 0 4px 4px 0; }
  .num { text-align: right; font-size: 0.85rem; color: var(--muted); font-variant-numeric: tabular-nums; }
  @media (max-width: 560px) { .row { grid-template-columns: 1fr 6.5rem; } .row > span:first-child { grid-column: 1 / -1; } }
  .legend { display: flex; gap: 1rem; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 0.35rem; vertical-align: middle; }
  .recurring { margin: 0; padding-left: 1.2rem; display: grid; gap: 0.25rem; }
  summary { cursor: pointer; font-weight: 600; }
  .table { overflow-x: auto; margin-top: 0.75rem; }
  table { border-collapse: collapse; font-size: 0.875rem; width: 100%; }
  th, td { padding: 0.35rem 0.5rem; text-align: right; border-bottom: 1px solid var(--line); white-space: nowrap; font-variant-numeric: tabular-nums; }
  th:first-child, td:first-child { text-align: left; }
  .open { border: 0; background: none; padding: 0; text-decoration: underline; }
</style>
