<script lang="ts">
  import { lightDismiss } from './lightDismiss';
  import {
    CUSTOM_DEFAULT_SPEECH_MODEL,
    MISTRAL_DEFAULT_CHAT_MODEL,
    MISTRAL_DEFAULT_MODEL,
    MISTRAL_DEFAULT_SPEECH_MODEL,
  } from '../providers/mistral';
  import { browserSpeechSupported, recordingSupported } from './Dictation.svelte';
  import { customName, customReady, devKey, mistralReady, saveSettings, settings, speechApi } from './settings.svelte';
  import { biometric, disableBiometric } from './biometric.svelte';
  import { enableBiometricUnlock, rememberApiKeys, vault } from './vault.svelte';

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
    void rememberApiKeys(
      settings.remember ? { apiKey: settings.apiKey.trim(), customKey: settings.customKey.trim() } : { apiKey: '', customKey: '' },
    );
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
    <label class="choice"><input type="radio" value="custom" bind:group={settings.provider} />
      <span><strong>Eigene API</strong><br /><span class="muted small">Jeder Anbieter oder eigene Server mit OpenAI-kompatibler Schnittstelle, z. B. OpenAI, OpenRouter, Groq, Ollama oder LM Studio. Adresse und Modell frei wählbar.</span></span>
    </label>
  </fieldset>

  {#snippet remember()}
    <label class="check"><input type="checkbox" bind:checked={settings.remember} /> Schlüssel auf diesem Gerät merken (verschlüsselt mit deinem Passwort)</label>
  {/snippet}

  {#if settings.provider === 'mistral'}
    <div class="fields">
      <label>API-Schlüssel
        <input class="field" type="password" autocomplete="off" spellcheck="false" bind:value={settings.apiKey}
          placeholder={devKey.available ? 'leer lassen: Schlüssel aus .env' : 'Schlüssel von console.mistral.ai'} />
      </label>
      {@render remember()}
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

  {#if settings.provider === 'custom'}
    <div class="fields">
      <label>Adresse der API
        <input class="field" type="url" spellcheck="false" bind:value={settings.customUrl} placeholder="https://api.openai.com/v1" />
      </label>
      <p class="muted small">Bis einschließlich Versionspfad; die App hängt <code>/chat/completions</code> an. Beispiele: <code>https://openrouter.ai/api/v1</code>, <code>http://localhost:11434/v1</code> (Ollama).</p>
      <label>API-Schlüssel
        <input class="field" type="password" autocomplete="off" spellcheck="false" bind:value={settings.customKey} placeholder="leer lassen, wenn keiner nötig ist" />
      </label>
      {@render remember()}
      <label>Modell
        <input class="field" spellcheck="false" bind:value={settings.customModel} placeholder="z. B. gpt-4.1-mini" />
      </label>
      <label>Modell für Gespräche (optional)
        <input class="field" spellcheck="false" bind:value={settings.customChatModel} placeholder="wie oben" />
      </label>
      {#if !customReady()}
        <p class="warn small" role="status">Ohne Adresse und Modell läuft weiter die Demo.</p>
      {/if}
      <p class="muted small">
        Dein Text geht direkt von diesem Gerät an {customReady() ? customName() : 'die angegebene Adresse'}, nicht an uns. Der Server muss
        Anfragen aus dem Browser erlauben (CORS). Kann das Modell keine strukturierte Ausgabe, fragt die App automatisch einfacher.
      </p>
    </div>
  {/if}

  <fieldset>
    <legend>Spracheingabe im Gespräch</legend>
    <label class="choice"><input type="radio" value="off" bind:group={settings.speech} />
      <span><strong>Aus</strong><br /><span class="muted small">Du kannst trotzdem die Diktierfunktion deiner Tastatur nutzen (z. B. das Mikrofon bei Gboard).</span></span>
    </label>
    {#if browserSpeechSupported}
      <label class="choice"><input type="radio" value="browser" bind:group={settings.speech} />
        <span><strong>Spracherkennung des Browsers</strong><br /><span class="muted small">Kostenlos. Chrome und Edge schicken die Aufnahme dafür an Google bzw. Microsoft.</span></span>
      </label>
    {/if}
    {#if recordingSupported}
      <label class="choice"><input type="radio" value="api" bind:group={settings.speech} />
        <span><strong>Über die KI-Schnittstelle</strong><br /><span class="muted small">Die Aufnahme geht an {settings.provider === 'custom' ? 'deine eigene API' : 'Mistral'} und kommt als Text zurück (Whisper-kompatibel, <code>/audio/transcriptions</code>).</span></span>
      </label>
    {/if}
    {#if settings.speech === 'api'}
      {#if speechApi()}
        <label class="stacked">Modell für Spracherkennung
          <input class="field" spellcheck="false" bind:value={settings.speechModel}
            placeholder={settings.provider === 'custom' ? CUSTOM_DEFAULT_SPEECH_MODEL : MISTRAL_DEFAULT_SPEECH_MODEL} />
        </label>
      {:else}
        <p class="warn small" role="status">Dafür oben Mistral oder eine eigene API einrichten.</p>
      {/if}
    {/if}
    {#if settings.speech !== 'off'}
      <p class="muted small">Im Gespräch erscheint dann neben dem Eingabefeld ein 🎤.</p>
    {/if}
  </fieldset>

  {#if biometric.available && (vault.status === 'open' || vault.status === 'locked')}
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
  .stacked { display: grid; gap: 0.3rem; }
  code { font-size: 0.85em; }
  .check { display: flex; gap: 0.5rem; align-items: center; }
  .warn { color: var(--reason); font-weight: 600; }
  form { margin-top: 1.25rem; text-align: right; }
</style>
