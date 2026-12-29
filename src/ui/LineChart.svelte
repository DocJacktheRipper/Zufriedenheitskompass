<script lang="ts">
  /** Eine Linie über die Zeit, mit Bezugslinie, Tooltip beim Überfahren und antippbaren Punkten. */
  interface Point {
    id: string;
    t: number;
    v: number;
  }

  let {
    points,
    start,
    end,
    min,
    max,
    ticks,
    tick = (v: number) => String(v),
    reference,
    color = 'var(--need)',
    height = 170,
    label,
    format,
    onselect,
  }: {
    points: Point[];
    /** Sichtbarer Zeitraum in ms */
    start: number;
    end: number;
    min: number;
    max: number;
    ticks: number[];
    tick?: (v: number) => string;
    reference?: { v: number; label: string };
    color?: string;
    height?: number;
    /** Beschreibung für Screenreader */
    label: string;
    /** Text im Tooltip */
    format: (p: Point) => string;
    onselect?: (id: string) => void;
  } = $props();

  let width = $state(600);
  let hover = $state<Point | null>(null);

  const pad = { l: 34, r: 14, t: 10, b: 24 };
  const span = $derived(Math.max(1, end - start));
  const x = (t: number) => pad.l + ((t - start) / span) * (width - pad.l - pad.r);
  const y = (v: number) => pad.t + ((max - v) / (max - min)) * (height - pad.t - pad.b);
  const path = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(''));
  const day = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' });
  const xTicks = $derived([start, start + span / 2, end]);

  function move(event: PointerEvent) {
    const rect = (event.currentTarget as SVGElement).getBoundingClientRect();
    const px = event.clientX - rect.left;
    let best: Point | null = null;
    for (const p of points) if (!best || Math.abs(x(p.t) - px) < Math.abs(x(best.t) - px)) best = p;
    hover = best && Math.abs(x(best.t) - px) < 40 ? best : null;
  }
</script>

<div class="chart" bind:clientWidth={width}>
  <!-- Mit Tastatur und Screenreader geht es über die Tabellenansicht im Verlauf. -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg width="100%" {height} role="img" aria-label={label} onpointermove={move} onpointerleave={() => (hover = null)}
    onclick={() => hover && onselect?.(hover.id)}>
    {#each ticks as v (v)}
      <line class="grid" x1={pad.l} x2={width - pad.r} y1={y(v)} y2={y(v)} />
      <text class="axis" x={pad.l - 6} y={y(v)} dy="0.32em" text-anchor="end">{tick(v)}</text>
    {/each}
    {#if reference}
      <line class="ref" x1={pad.l} x2={width - pad.r} y1={y(reference.v)} y2={y(reference.v)} />
      <text class="axis" x={width - pad.r} y={y(reference.v) - 4} text-anchor="end">{reference.label}</text>
    {/if}
    {#each xTicks as t, i (i)}
      <text class="axis" x={x(t)} y={height - 6} text-anchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>{day(t)}</text>
    {/each}
    {#if hover}<line class="cross" x1={x(hover.t)} x2={x(hover.t)} y1={pad.t} y2={height - pad.b} />{/if}
    {#if points.length > 1}<path d={path} fill="none" stroke={color} stroke-width="2" stroke-linejoin="round" />{/if}
    {#each points as p (p.id)}
      <circle cx={x(p.t)} cy={y(p.v)} r={hover?.id === p.id ? 6 : 4} fill={color} stroke="var(--card)" stroke-width="2" />
    {/each}
  </svg>
  {#if hover}
    <div class="tip small" style:left="{Math.min(Math.max(x(hover.t), 70), width - 70)}px" style:top="{y(hover.v)}px">
      <strong>{new Date(hover.t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</strong><br />{format(hover)}
      {#if onselect}<br /><span class="muted">Antippen zum Öffnen</span>{/if}
    </div>
  {/if}
</div>

<style>
  .chart { position: relative; width: 100%; min-width: 0; }
  svg { display: block; overflow: visible; cursor: crosshair; }
  .grid { stroke: var(--line); stroke-width: 1; }
  .ref { stroke: var(--muted); stroke-width: 1.5; stroke-dasharray: 4 4; }
  .cross { stroke: var(--muted); stroke-width: 1; }
  .axis { fill: var(--muted); font-size: 11px; }
  .tip {
    position: absolute; transform: translate(-50%, calc(-100% - 12px)); pointer-events: none; z-index: 2;
    background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 0.4rem 0.6rem;
    box-shadow: var(--shadow); white-space: nowrap; line-height: 1.35;
  }
</style>
