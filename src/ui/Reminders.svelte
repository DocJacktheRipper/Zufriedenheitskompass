<script lang="ts">
  import { lightDismiss } from './lightDismiss';
  import { ALL_DAYS, DAY_LABELS, describeReminders, MAX_TIMES, nextReminder, PRESETS } from '../core/reminders';
  import { applyReminders, isNative, reminders, revertReminders } from './reminders.svelte';

  let dialog: HTMLDialogElement;
  let note = $state('');
  let busy = $state(false);
  export const open = () => {
    note = '';
    dialog.showModal();
  };

  const next = $derived(nextReminder(reminders));

  function toggleDay(day: number) {
    reminders.days = reminders.days.includes(day) ? reminders.days.filter((d) => d !== day) : [...reminders.days, day].sort();
  }

  async function save(event: Event) {
    event.preventDefault();
    busy = true;
    try {
      note = await applyReminders();
      if (!note) dialog.close();
    } catch {
      note = 'Die Erinnerungen konnten nicht eingerichtet werden.';
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} {@attach lightDismiss} aria-labelledby="reminders-title" onclose={revertReminders}>
  <form onsubmit={save}>
    <h2 id="reminders-title">Erinnerung</h2>
    <p class="muted small">Damit ein Verlauf entsteht, erinnert dich die App, die Fragen erneut auszufüllen.</p>

    <label class="check"><input type="checkbox" bind:checked={reminders.enabled} /> <strong>Erinnerungen an</strong></label>

    {#if reminders.enabled}
      <div class="presets">
        {#each PRESETS as p (p.label)}
          <button type="button" class="chip" onclick={() => { reminders.times = [...p.times]; reminders.days = [...p.days]; }}>{p.label}</button>
        {/each}
      </div>

      <fieldset>
        <legend>Uhrzeiten</legend>
        {#each reminders.times as _, i (i)}
          <div class="time">
            <input class="field" type="time" bind:value={reminders.times[i]} aria-label="Uhrzeit {i + 1}" required />
            {#if reminders.times.length > 1}
              <button type="button" class="remove" aria-label="Uhrzeit entfernen" onclick={() => reminders.times.splice(i, 1)}>×</button>
            {/if}
          </div>
        {/each}
        {#if reminders.times.length < MAX_TIMES}
          <button type="button" class="btn" onclick={() => reminders.times.push('12:00')}>+ Uhrzeit</button>
        {/if}
      </fieldset>

      <fieldset>
        <legend>Tage</legend>
        <div class="days">
          {#each ALL_DAYS as day (day)}
            <button type="button" class={['day', { on: reminders.days.includes(day) }]} aria-pressed={reminders.days.includes(day)}
              onclick={() => toggleDay(day)}>{DAY_LABELS[day]}</button>
          {/each}
        </div>
      </fieldset>

      <p class="small">
        {describeReminders(reminders)}{next ? `. Nächste: ${next.toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}` : ''}
      </p>
      {#if !isNative}
        <p class="muted small">Im Browser kommt die Erinnerung nur, solange die Seite geöffnet ist. Zuverlässig klappt es in der Android-App.</p>
      {/if}
    {/if}

    {#if note}<p class="warn small" role="status">{note}</p>{/if}

    <div class="actions">
      <button type="button" class="btn" onclick={() => dialog.close()}>{note ? 'Schließen' : 'Abbrechen'}</button>
      <button class="btn primary" disabled={busy}>Übernehmen</button>
    </div>
  </form>
</dialog>

<style>
  dialog { max-width: 30rem; width: calc(100% - 2rem); border: 0; border-radius: 18px; padding: 1.5rem; background: var(--card); color: var(--ink); box-shadow: var(--shadow); }
  dialog::backdrop { background: rgb(0 0 0 / 0.45); }
  form { display: grid; gap: 0.9rem; }
  .check { display: flex; gap: 0.5rem; align-items: center; }
  .presets { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 0.5rem; }
  legend { font-weight: 600; margin-bottom: 0.4rem; }
  .time { display: flex; gap: 0.4rem; align-items: center; }
  .time input { max-width: 9rem; }
  .days { display: flex; gap: 0.3rem; flex-wrap: wrap; }
  .day { min-width: 44px; min-height: 44px; border-radius: 50%; border: 1px solid var(--line); background: var(--card); }
  .day.on { background: var(--center); color: var(--on-center); border-color: var(--center); }
  .remove { border: 0; background: none; font-size: 1.3rem; color: var(--muted); min-width: 40px; min-height: 40px; }
  .warn { color: var(--reason); font-weight: 600; }
</style>
