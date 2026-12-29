<script lang="ts">
  import { lightDismiss } from './lightDismiss';
  import { MISTRAL_DEFAULT_CHAT_MODEL, MISTRAL_DEFAULT_MODEL } from '../providers/mistral';
  import { devKey, mistralReady, saveSettings, settings } from './settings.svelte';
  import { biometric, disableBiometric } from './biometric.svelte';
  import { enableBiometricUnlock, rememberApiKey, vault } from './vault.svelte';

  let biometricBusy = $state(false);
  let biometricError = $state('');
  async function toggleBiometric(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    biometricError = '';
    biometricBusy = true;
    if (input.checked) {
      if (!(await enableBiometricUnlock())) {
        input.checked = false;
        biometricError = 'Der Fingerabdruck wurde nicht eingerichtet.';
      }
    } else await disableBiometric();
    biometricBusy = false;
  }

  /** Beim Schließen: einen gemerkten Schlüssel verschlüsselt ablegen (fragt nötigenfalls nach dem Passwort). */
  function onclose() {
    void rememberApiKey(settings.remember ? settings.apiKey.trim() : '');
  }

  let dialog: HTMLDialogElement;
  export const open = () => dialog.showModal();

  $effect(() => {
    // Jede Änderung sofort übernehmen (liest alle Felder, damit der Effekt darauf reagiert).
    JSON.stringify(settings);
    saveSettings();
  });
</script>

<dialog bind:this={dialog} {@attach lightDismiss} aria-labelledby="settings-title" {onclose}>
  <h2 id="settings-title">Einstellungen</h2>

  <fieldset>
    <legend>Wer stellt die Fragen?</legend>
    <label class="choice"><input type="radio" value="demo" bind:group={settings.provider} />
      <span><strong>Demo ohne KI</strong><br /><span class="muted small">Vorbereitete Gründe und feste Nachfragen. Nichts verlässt dein Gerät.</span></span>
    </label>
    <label class="choice"><input type="radio" value="mistral" bind:group={settings.provider} />
      <span><strong>Mistral AI</strong><br /><span class="muted small">Mit deinem eigenen API-Schlüssel. Versteht, was du erzählst, fragt passend nach und schlägt Gründe aus dem Gespräch vor.</span></span>
    </label>
  </fieldset>

  {#if settings.provider === 'mistral'}
    <div class="fields">
      <label>API-Schlüssel
        <input class="field" type="password" autocomplete="off" spellcheck="false" bind:value={settings.apiKey}
          placeholder={devKey.available ? 'leer lassen: Schlüssel aus .env' : 'Schlüssel von console.mistral.ai'} />
      </label>
      <label class="check"><input type="checkbox" bind:checked={settings.remember} /> Schlüssel auf diesem Gerät merken (verschlüsselt mit deinem Passwort)</label>
      <label>Rechenzentrum
        <select class="field" bind:value={settings.region}>
          <option value="eu">EU (Verarbeitung in der EU, 10 % teurer)</option>
          <option value="global">Global</option>
        </select>
      </label>
      <label>Modell für Grund-Vorschläge
        <input class="field" spellcheck="false" bind:value={settings.model} placeholder={MISTRAL_DEFAULT_MODEL} />
      </label>
      <label>Modell für Gespräche
        <input class="field" spellcheck="false" bind:value={settings.chatModel} placeholder={MISTRAL_DEFAULT_CHAT_MODEL} />
      </label>
      <p class="muted small">Small ist schnell (rund 2 Sekunden). Large fragt im Gespräch genauer nach, braucht aber 5 bis 25 Sekunden.</p>
      {#if !mistralReady()}
        <p class="warn small" role="status">Ohne Schlüssel läuft weiter die Demo.</p>
      {:else if devKey.available && !settings.apiKey.trim()}
        <p class="muted small">Entwicklungsmodus: Der Schlüssel aus .env bleibt auf dem Server.</p>
      {/if}
      <p class="muted small">
        Dein Text geht direkt von diesem Browser an Mistral AI (Frankreich), nicht an uns. Wie Mistral die Daten
        verarbeitet, regeln deren Bedingungen. Der Schlüssel wird nur gespeichert, wenn du es oben ankreuzt.
      </p>
    </div>
  {/if}

  {#if biometric.available && vault.status !== 'none'}
    <fieldset>
      <legend>Entsperren</legend>
      {#if vault.status === 'open'}
        <label class="check">
          <input type="checkbox" checked={biometric.enabled} disabled={biometricBusy} onchange={toggleBiometric} />
          Mit Fingerabdruck entsperren
        </label>
        {#if biometricError}<p class="warn small" role="status">{biometricError}</p>{/if}
        <p class="muted small">Dein Passwort wird dafür im geschützten Speicher von Android abgelegt und nur nach deinem Fingerabdruck freigegeben. Das Passwort funktioniert weiterhin.</p>
      {:else}
        <p class="muted small">Entsperre die App, um den Fingerabdruck ein- oder auszuschalten.</p>
      {/if}
    </fieldset>
  {/if}

  <form method="dialog"><button class="btn primary">Fertig</button></form>
</dialog>

<style>
  dialog { max-width: 32rem; width: calc(100% - 2rem); border: 0; border-radius: 18px; padding: 1.5rem; background: var(--card); color: var(--ink); box-shadow: var(--shadow); }
  dialog::backdrop { background: rgb(0 0 0 / 0.45); }
  fieldset { border: 0; padding: 0; margin: 1rem 0; display: grid; gap: 0.6rem; }
  legend { font-weight: 600; margin-bottom: 0.4rem; }
  .choice { display: flex; gap: 0.7rem; align-items: start; padding: 0.7rem; border: 1px solid var(--line); border-radius: 14px; cursor: pointer; }
  .choice input { margin-top: 0.3rem; }
  .fields { display: grid; gap: 0.8rem; }
  .fields > label:not(.check) { display: grid; gap: 0.3rem; }
  .check { display: flex; gap: 0.5rem; align-items: center; }
  .warn { color: var(--reason); font-weight: 600; }
  form { margin-top: 1.25rem; text-align: right; }
</style>
