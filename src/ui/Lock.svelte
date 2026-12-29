<script lang="ts">
  import { MIN_PASSWORD_LENGTH, WrongPasswordError } from '../core/vault';
  import { onMount } from 'svelte';
  import { biometric, unlockWithBiometric } from './biometric.svelte';
  import { cancelRequest, createVault, enableBiometricUnlock, resetVault, unlockVault, vault } from './vault.svelte';

  let password = $state('');
  let repeat = $state('');
  let error = $state('');
  let busy = $state(false);
  /** Beim Festlegen bzw. Entsperren gleich den Fingerabdruck einrichten. */
  let useBiometric = $state(true);

  const creating = $derived(vault.request === 'create');
  const valid = $derived(
    creating ? password.length >= MIN_PASSWORD_LENGTH && password === repeat : password.length > 0,
  );

  async function submit(event: Event) {
    event.preventDefault();
    if (!valid || busy) return;
    busy = true;
    error = '';
    try {
      const wantBiometric = biometric.available && !biometric.enabled && useBiometric;
      if (creating) await createVault(password);
      else await unlockVault(password);
      password = repeat = '';
      if (wantBiometric) await enableBiometricUnlock();
    } catch (e) {
      error = e instanceof WrongPasswordError ? 'Das Passwort stimmt nicht.' : 'Das hat nicht geklappt. Versuch es bitte noch einmal.';
    } finally {
      busy = false;
    }
  }

  async function fingerprint() {
    if (busy) return;
    busy = true;
    error = '';
    try {
      const result = await unlockWithBiometric();
      if (result.ok) await unlockVault(result.password);
      else if (result.reason === 'invalid')
        error = 'Die Fingerabdrücke auf dem Gerät haben sich geändert. Bitte gib einmal dein Passwort ein, dann kannst du den Fingerabdruck neu einrichten.';
      else if (result.reason === 'failed') error = 'Der Fingerabdruck hat nicht geklappt. Versuch es noch einmal oder gib dein Passwort ein.';
    } catch (e) {
      // Passwort passt nicht mehr zum Tresor: Fingerabdruck neu einrichten lassen.
      error = e instanceof WrongPasswordError ? 'Bitte gib dein Passwort ein.' : 'Das hat nicht geklappt. Versuch es bitte noch einmal.';
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    if (!creating && biometric.enabled) void fingerprint();
  });

  function forgot() {
    if (confirm('Alles Gespeicherte endgültig löschen? Ohne Passwort lässt es sich nicht wiederherstellen.')) resetVault();
  }
</script>

<div class="screen" role="dialog" aria-modal="true" aria-labelledby="lock-title">
  <form onsubmit={submit}>
    <span class="icon" aria-hidden="true">🔒</span>
    {#if creating}
      <h1 id="lock-title">Passwort festlegen</h1>
      <p class="muted">
        {vault.legacy
          ? 'Deine bisher gespeicherten Daten werden jetzt verschlüsselt.'
          : 'Damit werden deine Check-ins automatisch und verschlüsselt auf diesem Gerät gespeichert, und du siehst deinen Verlauf. Ohne Passwort kann sie niemand lesen.'}
      </p>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="field" type="password" autocomplete="new-password" autofocus bind:value={password}
        placeholder="Passwort" aria-label="Passwort" />
      <input class="field" type="password" autocomplete="new-password" bind:value={repeat} placeholder="Passwort wiederholen"
        aria-label="Passwort wiederholen" />
      {#if repeat && password !== repeat}<p class="small warn">Die beiden Eingaben sind verschieden.</p>{/if}
      {#if biometric.available}
        <label class="check"><input type="checkbox" bind:checked={useBiometric} /> Künftig mit Fingerabdruck entsperren</label>
      {/if}
      <p class="small muted">
        Wie lang es ist, entscheidest du. Wenn du es vergisst, sind die gespeicherten Daten verloren. Ein längeres Passwort
        schützt besser als eine kurze PIN.
      </p>
      <button class="btn primary" disabled={!valid || busy}>{busy ? 'Einen Moment …' : 'Festlegen'}</button>
    {:else}
      <h1 id="lock-title">Der Kompass ist gesperrt</h1>
      <p class="muted">
        {biometric.enabled ? 'Entsperre mit deinem Fingerabdruck oder deinem Passwort.' : 'Gib dein Passwort ein, um deine gespeicherten Check-ins zu sehen.'}
      </p>
      {#if biometric.enabled}
        <button type="button" class="btn primary" onclick={fingerprint} disabled={busy}>👆 Mit Fingerabdruck entsperren</button>
      {/if}
      <!-- svelte-ignore a11y_autofocus -->
      <input class="field" type="password" autocomplete="current-password" autofocus={!biometric.enabled} bind:value={password} placeholder="Passwort"
        aria-label="Passwort" />
      {#if biometric.available && !biometric.enabled}
        <label class="check"><input type="checkbox" bind:checked={useBiometric} /> Künftig mit Fingerabdruck entsperren</label>
      {/if}
      <button class={['btn', !biometric.enabled && 'primary']} disabled={!valid || busy}>{busy ? 'Entsperre …' : 'Entsperren'}</button>
    {/if}
    {#if error}<p class="warn" role="alert">{error}</p>{/if}
    <button type="button" class="link" onclick={cancelRequest}>{creating ? 'Ohne Speichern weiter' : 'Ohne gespeicherte Daten weiter'}</button>
    {#if !creating}<button type="button" class="link small" onclick={forgot}>Passwort vergessen? Alles löschen</button>{/if}
  </form>
</div>

<style>
  .screen { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 1rem; background: var(--surface); overflow-y: auto; }
  form { width: 100%; max-width: 22rem; display: grid; gap: 0.75rem; text-align: center; }
  .icon { font-size: 2.4rem; }
  h1 { font-size: 1.5rem; }
  .warn { color: var(--reason); font-weight: 600; }
  .check { display: flex; gap: 0.5rem; align-items: center; justify-content: center; text-align: left; }
  .link { border: 0; background: none; color: var(--muted); padding: 0.5rem; text-decoration: underline; }
</style>
