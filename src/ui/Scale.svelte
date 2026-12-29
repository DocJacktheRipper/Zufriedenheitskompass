<script lang="ts">
  import { SCALE_MAX, SCALE_MIN } from '../core/types';

  let {
    value,
    onchange,
    label,
    low = 'wenig',
    high = 'sehr',
    oncommit,
  }: {
    /** null = noch nicht eingestellt */
    value: number | null;
    onchange: (value: number) => void;
    /** Für Screenreader */
    label: string;
    low?: string;
    high?: string;
    /** Nach dem Loslassen (bzw. nach einer Tastatureingabe): endgültiger Wert. */
    oncommit?: () => void;
  } = $props();
</script>

<div class={['scale', { unset: value === null }]}>
  <input
    type="range"
    min={SCALE_MIN}
    max={SCALE_MAX}
    step="1"
    value={value ?? 5}
    aria-label={label}
    aria-valuetext={value === null ? 'noch nicht eingestellt' : `${value} von ${SCALE_MAX}`}
    oninput={(e) => onchange(Number(e.currentTarget.value))}
    onclick={(e) => value === null && onchange(Number(e.currentTarget.value))}
    onchange={() => oncommit?.()}
  />
  <output class="value" aria-hidden="true">{value ?? '–'}</output>
  <span class="ends muted small" aria-hidden="true"><span>{SCALE_MIN} {low}</span><span>{high} {SCALE_MAX}</span></span>
</div>

<style>
  .scale { display: grid; grid-template-columns: 1fr 2.4rem; align-items: center; column-gap: 0.6rem; }
  .value { font-weight: 700; font-size: 1.15rem; text-align: center; font-variant-numeric: tabular-nums; }
  .ends { grid-column: 1; display: flex; justify-content: space-between; margin-top: -0.2rem; }
  .unset input { opacity: 0.45; }
  .unset .value { color: var(--muted); }
</style>
