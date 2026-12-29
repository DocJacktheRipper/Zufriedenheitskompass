<script lang="ts">
  import { onMount } from 'svelte';
  import { createCheckIn, isTouched } from '../core/checkin';
  import type { AreaId } from '../core/needs';
  import type { SavedEntry } from '../core/saved';
  import type { CheckIn } from '../core/types';
  import About from './About.svelte';
  import Emotions from './Emotions.svelte';
  import Explore from './Explore.svelte';
  import Focus from './Focus.svelte';
  import History from './History.svelte';
  import Lock from './Lock.svelte';
  import Needs from './Needs.svelte';
  import Reminders from './Reminders.svelte';
  import { applyReminders, onReminderTap } from './reminders.svelte';
  import Settings from './Settings.svelte';
  import { currentProvider, detectDevKey } from './settings.svelte';
  import Start from './Start.svelte';
  import Summary from './Summary.svelte';
  import { detectBiometric } from './biometric.svelte';
  import { askAtStart, ensureOpen, lockVault, saveCheckIn, startAutoLock, vault } from './vault.svelte';

  type Step = 'start' | 'emotions' | 'needs' | 'focus' | 'explore' | 'summary' | 'history';
  const STEPS: { id: Step; label: string }[] = [
    { id: 'emotions', label: 'Gefühle' },
    { id: 'needs', label: 'Bedürfnisse' },
    { id: 'focus', label: 'Gründe' },
    { id: 'summary', label: 'Auswertung' },
  ];

  let checkIn = $state.raw<CheckIn>(createCheckIn());
  let step = $state<Step>('start');
  let areaId = $state<AreaId | null>(null);
  /** Zuletzt gespeicherter Stand (genau das Objekt), um ungespeicherte Änderungen zu erkennen. */
  let stored = $state.raw<{ savedAt: string; checkIn: CheckIn } | null>(null);
  const dirty = $derived(stored !== null && stored.checkIn !== checkIn);
  let crisis = $state(false);
  /** Schritt des Check-ins, an dem man zuletzt war: dorthin geht es beim Fortsetzen zurück. */
  let sessionStep = $state<Step>('emotions');
  /** Wohin „Zurück“ aus dem Verlauf führt. */
  let returnTo = $state<Step>('start');

  /**
   * Ein angefangener Check-in bleibt erhalten, bis er verworfen oder die App geschlossen
   * wird: auch wenn man zwischendurch den Verlauf oder einen alten Check-in ansieht.
   * Dafür wird er hier „geparkt“, solange ein gespeicherter Check-in offen ist.
   */
  interface Session { checkIn: CheckIn; stored: typeof stored; step: Step; areaId: AreaId | null; crisis: boolean }
  let parked = $state.raw<Session | null>(null);
  /** Ungespeicherte Angaben im gerade offenen Check-in */
  const unsaved = $derived(isTouched(checkIn) && (stored === null || dirty));
  /** Was die Startseite zum Fortsetzen anbietet */
  const draft = $derived<Session | null>(parked ?? (unsaved && stored === null ? current() : null));

  function current(): Session {
    return { checkIn, stored, step: sessionStep, areaId, crisis };
  }

  function restore(session: Session) {
    checkIn = session.checkIn;
    stored = session.stored;
    areaId = session.areaId;
    crisis = session.crisis;
    sessionStep = session.step;
  }

  function reset() {
    checkIn = createCheckIn();
    stored = null;
    areaId = null;
    crisis = false;
    sessionStep = 'emotions';
  }
  let about = $state<About>();
  let settingsDialog = $state<Settings>();
  let remindersDialog = $state<Reminders>();

  const provider = $derived(currentProvider());
  const stepIndex = $derived(STEPS.findIndex((s) => s.id === (step === 'explore' ? 'focus' : step)));

  onMount(() => {
    detectDevKey();
    startAutoLock();
    // Erst prüfen, ob es einen Fingerabdruck gibt, damit der Sperrbildschirm gleich danach fragen kann.
    void detectBiometric().finally(askAtStart);
    void applyReminders().catch(() => {});
    // Tippen auf die Erinnerung: gleich einen neuen Check-in beginnen.
    onReminderTap(() => {
      if (draft) resume();
      else if (step === 'start' || step === 'history' || (step === 'summary' && !dirty)) newCheckIn(false);
    });
  });

  /**
   * Automatisch speichern, sobald der Check-in die Auswertung erreicht hat (oder schon
   * gespeichert war) und die App entsperrt ist. Kurz verzögert, damit Regler nicht bei
   * jeder Bewegung neu verschlüsseln.
   */
  $effect(() => {
    const current = checkIn;
    if (vault.status !== 'open' || current === stored?.checkIn) return;
    if (step !== 'summary' && !stored) return;
    const timer = setTimeout(() => void save(), 700);
    return () => clearTimeout(timer);
  });

  function newCheckIn(ask = true) {
    if (ask && draft && !confirm('Den angefangenen Check-in verwerfen und neu beginnen?')) return;
    parked = null;
    reset();
    go('emotions');
  }

  function resume() {
    if (parked) {
      restore(parked);
      parked = null;
    }
    go(sessionStep);
  }

  /** Angefangenen Check-in ausdrücklich verwerfen. */
  function discard() {
    if (!confirm('Angefangenen Check-in verwerfen? Deine Angaben darin gehen verloren.')) return;
    if (parked) parked = null;
    else reset();
  }

  async function showHistory() {
    if (step === 'history' || !(await ensureOpen())) return;
    returnTo = step;
    go('history');
  }

  function go(next: Step) {
    step = next;
    if (next !== 'start' && next !== 'history') sessionStep = next;
    window.scrollTo({ top: 0 });
  }

  /** Zur Startseite, ohne etwas zu verwerfen: Dort lässt sich der Check-in fortsetzen. */
  function home() {
    go('start');
  }

  /** „Neuer Check-in“ in der Auswertung */
  function restart() {
    if (unsaved && !confirm('Neu anfangen? Nicht gespeicherte Angaben gehen verloren.')) return;
    reset();
    go(parked ? 'start' : 'emotions');
  }

  async function save() {
    const current = checkIn;
    const entry = await saveCheckIn(current);
    if (entry) stored = { savedAt: entry.savedAt, checkIn: current };
    return Boolean(entry);
  }

  function openSaved(entry: SavedEntry) {
    // Angefangenen Check-in parken statt überschreiben.
    if (!parked && unsaved && checkIn.id !== entry.id) parked = current();
    checkIn = entry.checkIn;
    stored = { savedAt: entry.savedAt, checkIn: entry.checkIn };
    crisis = false;
    go('summary');
  }
</script>

<div class="app">
  <header>
    <button class="brand" onclick={home} aria-label="Zufriedenheitskompass, zum Anfang">🧭 Kompass</button>
    <nav>
      <button class="btn" onclick={() => settingsDialog?.open()}>
        <span class={['dot', { ai: provider.id !== 'demo' }]} aria-hidden="true"></span>
        {provider.id === 'demo' ? 'Demo' : 'KI'}<span class="wide">&nbsp;· Einstellungen</span>
      </button>
      <button class="btn" onclick={showHistory} aria-label="Verlauf">📈<span class="wide">&nbsp;Verlauf</span></button>
      <button class="btn" onclick={() => remindersDialog?.open()} aria-label="Erinnerung">🔔<span class="wide">&nbsp;Erinnerung</span></button>
      {#if vault.status === 'open'}<button class="btn" onclick={lockVault} aria-label="App sperren">🔒<span class="wide">&nbsp;Sperren</span></button>{/if}
    </nav>
  </header>

  {#if step !== 'start' && step !== 'history'}
    <ol class="steps" aria-label="Fortschritt">
      {#each STEPS as s, i (s.id)}
        <li class={{ done: i < stepIndex, current: i === stepIndex }} aria-current={i === stepIndex ? 'step' : undefined}>
          <span class="n">{i + 1}</span><span class="t">{s.label}</span>
        </li>
      {/each}
    </ol>
  {/if}

  {#if crisis}
    <p class="crisis" role="alert">
      Es klingt, als ginge es dir gerade sehr schlecht. Bitte sprich mit einem Menschen: Die Telefonseelsorge ist kostenlos und
      rund um die Uhr da, <a href="tel:08001110111">0800 111 0 111</a>. In akuter Gefahr wähle <a href="tel:112">112</a>.
    </p>
  {/if}

  <main>
    {#if step === 'start'}
      <Start start={() => newCheckIn()} {draft} {resume} {discard} open={openSaved} history={showHistory} reminders={() => remindersDialog?.open()} />
    {:else if step === 'emotions'}
      <Emotions {checkIn} change={(c) => (checkIn = c)} next={() => go('needs')} />
    {:else if step === 'needs'}
      <Needs {checkIn} change={(c) => (checkIn = c)} next={() => go('focus')} back={() => go('emotions')} />
    {:else if step === 'focus'}
      <Focus {checkIn} explore={(id) => { areaId = id; go('explore'); }} finish={() => go('summary')} back={() => go('needs')} />
    {:else if step === 'explore' && areaId}
      {#key areaId}
        <Explore {checkIn} {areaId} {provider} past={vault.status === 'open' ? vault.entries.map((e) => e.checkIn) : []} change={(c) => (checkIn = c)} done={() => go('focus')} onCrisis={() => (crisis = true)} />
      {/key}
    {:else if step === 'history'}
      <History entries={vault.entries} open={openSaved} back={() => go(returnTo)} />
    {:else if step === 'summary'}
      <Summary {checkIn} {save} savedAt={stored?.savedAt ?? null} {dirty} more={() => go('focus')} {restart} />
    {/if}
  </main>

  <footer class="muted small">
    Werkzeug zur Selbstreflexion{provider.id === 'demo' ? '' : ', KI-gestützt und daher nicht fehlerfrei'}. Keine Diagnose, kein
    Ersatz für Beratung oder Therapie. <button class="about" onclick={() => about?.open()}>Über die App</button>
  </footer>
</div>

<About bind:this={about} ai={provider.id !== 'demo'} />
<Settings bind:this={settingsDialog} />
<Reminders bind:this={remindersDialog} />
{#if vault.request}<Lock />{/if}

<style>
  .app { min-height: 100dvh; display: flex; flex-direction: column; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.6rem 1rem; }
  .brand { border: 0; background: none; font-weight: 700; font-size: 1.05rem; padding: 0.5rem 0; }
  nav { display: flex; gap: 0.5rem; }
  .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 0.4rem; background: var(--open-line); }
  .dot.ai { background: var(--need); }
  @media (max-width: 560px) { .wide { display: none; } .steps .t { display: none; } .steps .current .t { display: inline; } }
  .steps { list-style: none; display: flex; justify-content: center; gap: 0.4rem; padding: 0 1rem 0.5rem; margin: 0; flex-wrap: wrap; }
  .steps li { display: flex; align-items: center; gap: 0.35rem; color: var(--muted); font-size: 0.875rem; }
  .steps li + li::before { content: ''; width: 1.2rem; height: 1px; background: var(--line); margin-right: 0.1rem; }
  .n { display: inline-grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; border: 1px solid var(--line); font-size: 0.8rem; }
  .done .n { background: var(--open); }
  .current { color: var(--ink); font-weight: 600; }
  .current .n { background: var(--center); color: var(--on-center); border-color: var(--center); }
  main { flex: 1; display: flex; flex-direction: column; }
  .crisis { margin: 0 auto 0.5rem; max-width: 46rem; padding: 0.7rem 1rem; border-radius: 14px; background: var(--card); border: 2px solid var(--reason); }
  .crisis a { color: inherit; font-weight: 700; }
  footer { padding: 0.6rem 1rem; text-align: center; }
  .about { border: 0; background: none; color: inherit; text-decoration: underline; padding: 0.25rem; }
  @media (max-width: 560px) { nav .btn { padding: 0.5rem 0.75rem; } nav { gap: 0.35rem; } }
</style>
