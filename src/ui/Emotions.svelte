<script lang="ts">
  import { emotionLabel, setEmotionIntensity, toggleEmotion } from '../core/checkin';
  import { EMOTIONS, findEmotion } from '../core/emotions';
  import type { CheckIn } from '../core/types';
  import Scale from './Scale.svelte';

  let { checkIn, change, next }: { checkIn: CheckIn; change: (c: CheckIn) => void; next: () => void } = $props();

  let own = $state('');
  const selected = (id: string) => checkIn.emotions.some((e) => e.id === id);

  function addOwn(event: Event) {
    event.preventDefault();
    const label = own.trim().slice(0, 40);
    if (!label) return;
    const id = `own:${label}`;
    if (!selected(id)) change(toggleEmotion(checkIn, id));
    own = '';
  }
</script>

<section class="page">
  <h1>Wie geht es dir gerade?</h1>
  <p class="muted">Wähle alle Gefühle, die gerade da sind, und stell ein, wie stark sie sind.</p>

  {#each [['pleasant', 'Angenehm'], ['unpleasant', 'Unangenehm']] as [valence, title] (valence)}
    <fieldset>
      <legend class="small muted">{title}</legend>
      <div class="tiles">
        {#each EMOTIONS.filter((e) => e.valence === valence) as emotion (emotion.id)}
          <button
            class={['tile', emotion.valence, { on: selected(emotion.id) }]}
            aria-pressed={selected(emotion.id)}
            onclick={() => change(toggleEmotion(checkIn, emotion.id))}
          >
            <span class="emoji" aria-hidden="true">{emotion.emoji}</span>{emotion.label}
          </button>
        {/each}
      </div>
    </fieldset>
  {/each}

  <form class="own" onsubmit={addOwn}>
    <input class="field" bind:value={own} maxlength="40" placeholder="Anderes Gefühl …" aria-label="Eigenes Gefühl" />
    <button class="btn" disabled={!own.trim()}>Hinzufügen</button>
  </form>

  {#if checkIn.emotions.length}
    <div class="card stack">
      <h2 class="small muted">Wie stark?</h2>
      {#each checkIn.emotions as rating (rating.id)}
        {const emotion = $derived(findEmotion(rating.id))}
        <div class="rated">
          <div class="head">
            <span>{emotion?.emoji ?? '💬'} {emotionLabel(rating)}</span>
            <button class="remove" aria-label="{emotionLabel(rating)} entfernen" onclick={() => change(toggleEmotion(checkIn, rating.id))}>×</button>
          </div>
          <Scale value={rating.intensity} label="Wie stark fühlst du dich {emotionLabel(rating)}?" low="kaum" high="sehr stark"
            onchange={(v) => change(setEmotionIntensity(checkIn, rating.id, v))} />
        </div>
      {/each}
    </div>
  {/if}

  <div class="actions">
    <button class="btn primary" onclick={next}>{checkIn.emotions.length ? 'Weiter' : 'Überspringen'}</button>
  </div>
</section>

<style>
  fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  legend { margin-bottom: 0.5rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr)); gap: 0.5rem; }
  .tile {
    display: flex; align-items: center; gap: 0.5rem; min-height: 48px; padding: 0.5rem 0.8rem;
    border: 1px solid var(--line); border-radius: 14px; background: var(--card); text-align: left;
  }
  .tile.on { border-width: 2px; padding: calc(0.5rem - 1px) calc(0.8rem - 1px); font-weight: 600; }
  .tile.on.pleasant { border-color: var(--pleasant); }
  .tile.on.unpleasant { border-color: var(--unpleasant); }
  .emoji { font-size: 1.35rem; }
  .own { display: flex; gap: 0.5rem; }
  .rated { display: grid; gap: 0.2rem; }
  .head { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
  .remove { border: 0; background: none; font-size: 1.3rem; color: var(--muted); min-width: 40px; min-height: 40px; }
</style>
