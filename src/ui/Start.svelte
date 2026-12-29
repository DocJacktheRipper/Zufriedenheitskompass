<script lang="ts">
  import { causesByDomain, overview } from '../core/checkin';
  import type { SavedEntry } from '../core/saved';
  import type { CheckIn } from '../core/types';
  import { describeReminders } from '../core/reminders';
  import { reminders as reminderSettings } from './reminders.svelte';
  import { deleteSaved, ensureOpen, vault } from './vault.svelte';

  let {
    start,
    draft,
    resume,
    discard,
    open,
    history,
    reminders,
  }: {
    start: () => void;
    /** Angefangener, noch nicht gespeicherter Check-in */
    draft: { checkIn: CheckIn; step: string } | null;
    resume: () => void;
    discard: () => void;
    open: (entry: SavedEntry) => void;
    history: () => void;
    reminders: () => void;
  } = $props();

  const STEP_NAMES: Record<string, string> = {
    emotions: 'bei den Gefühlen',
    needs: 'bei den Bedürfnissen',
    focus: 'bei den Gründen',
    explore: 'im Gespräch über die Gründe',
    summary: 'bei der Auswertung',
  };

  const recent = $derived(vault.entries.slice(0, 5));

  const date = (iso: string) => new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

  function remove(entry: SavedEntry) {
    if (confirm(`Check-in vom ${date(entry.checkIn.createdAt)} löschen?`)) void deleteSaved(entry.id);
  }
</script>

<section class="page start">
  <span class="logo" aria-hidden="true">🧭</span>
  <h1>Wie zufrieden bist du gerade, und woran liegt es?</h1>
  <p class="muted">
    In drei kurzen Schritten: Gefühle wählen, deine Bedürfnisse grob einschätzen und für die schwächsten Bereiche
    herausfinden, was dahintersteckt. Dauert etwa fünf Minuten.
  </p>
  {#if draft}
    <div class="card draft" role="status">
      <p>
        <strong>Angefangener Check-in</strong> vom {date(draft.checkIn.createdAt)}<br />
        <span class="muted small">Du warst {STEP_NAMES[draft.step] ?? 'mittendrin'}.</span>
      </p>
      <div class="draft-actions">
        <button class="btn primary big" onclick={resume}>Fortsetzen</button>
        <button class="btn" onclick={discard}>Verwerfen</button>
      </div>
    </div>
    <div><button class="btn" onclick={start}>Neuen Check-in beginnen</button></div>
  {:else}
    <div><button class="btn primary big" onclick={start}>Check-in starten</button></div>
  {/if}

  <div class="more">
    {#if vault.status === 'open' && vault.entries.length > 0}
      <button class="btn" onclick={history}>📈 Verlauf ansehen</button>
    {/if}
    <button class="btn" onclick={reminders}>
      🔔 {reminderSettings.enabled ? `Erinnerung: ${describeReminders(reminderSettings)}` : 'Erinnerung einrichten'}
    </button>
    {#if vault.status === 'none'}
      <button class="btn" onclick={() => ensureOpen()}>🔒 Speichern einrichten</button>
    {/if}
  </div>

  {#if vault.status === 'open' && vault.entries.length}
    <div class="stack saved">
      <h2>Letzte Check-ins</h2>
      {#each recent as entry (entry.id)}
        {const stats = $derived(overview(entry.checkIn))}
        {const top = $derived(causesByDomain(entry.checkIn)[0])}
        <div class="card entry">
          <button class="open" onclick={() => open(entry)}>
            <strong>{date(entry.checkIn.createdAt)}</strong>
            <span class="muted small">
              {stats.sufficient} von {stats.rated} Bereichen ausreichend · Schnitt {stats.average?.toLocaleString('de-DE') ?? '–'}{top ? ` · meiste Gründe: ${top.label}` : ''}
            </span>
          </button>
          <button class="remove" aria-label="Check-in löschen" onclick={() => remove(entry)}>×</button>
        </div>
      {/each}
      {#if vault.entries.length > recent.length}
        <button class="link" onclick={history}>Alle {vault.entries.length} im Verlauf ansehen</button>
      {/if}
    </div>
  {:else if vault.status === 'locked'}
    <button class="btn" onclick={() => ensureOpen()}>🔒 Gespeicherte Check-ins entsperren</button>
  {:else if vault.status === 'unsupported'}
    <p class="card notice" role="status">
      Auf diesem Gerät liegen gespeicherte Check-ins, die diese Version der App nicht lesen kann, vermutlich aus einer neueren
      Version. Sie bleiben unangetastet. Aktualisiere die App, um sie zu sehen. Bis dahin wird nichts gespeichert.
    </p>
  {/if}
  {#if vault.status === 'open' && vault.hidden > 0}
    <p class="small muted">
      {vault.hidden === 1 ? 'Ein gespeicherter Eintrag stammt' : `${vault.hidden} gespeicherte Einträge stammen`} aus einer neueren Version
      der App und {vault.hidden === 1 ? 'wird hier nicht angezeigt. Er bleibt erhalten.' : 'werden hier nicht angezeigt. Sie bleiben erhalten.'}
    </p>
  {/if}
</section>

<style>
  .start { text-align: center; justify-items: center; padding-top: clamp(1rem, 6vh, 4rem); }
  .logo { font-size: 3rem; }
  .start > p { max-width: 34rem; }
  .big { font-size: 1.1rem; padding: 0.7rem 1.6rem; }
  .notice { max-width: 34rem; text-align: left; }
  .more { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
  .link { border: 0; background: none; color: var(--muted); text-decoration: underline; padding: 0.5rem; justify-self: start; }
  .saved { width: 100%; text-align: left; margin-top: 1rem; }
  .saved h2 { font-size: 1rem; }
  .entry { display: flex; align-items: center; gap: 0.5rem; padding: 0.4rem 0.4rem 0.4rem 1rem; }
  .open { flex: 1; display: grid; text-align: left; border: 0; background: none; padding: 0.4rem 0; }
  .remove { border: 0; background: none; font-size: 1.3rem; color: var(--muted); min-width: 44px; min-height: 44px; }
  .draft { display: grid; gap: 0.75rem; text-align: left; max-width: 28rem; margin: 0 auto; width: 100%; }
  .draft p { margin: 0; }
  .draft-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }
</style>
