<script lang="ts">
  import { MIN_PASSWORD_LENGTH, WrongPasswordError } from '../core/vault';
  import { cancelRequest, createVault, resetVault, unlockVault, vault } from './vault.svelte';

  let password = $state('');
  let repeat = $state('');
  let error = $state('');
  let busy = $state(false);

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
      if (creating) await createVault(password);
      else await unlockVault(password);
      password = repeat = '';
    } catch (e) {
      error = e instanceof WrongPasswordError ? 'Das Passwort stimmt nicht.' : 'Das hat nicht geklappt. Versuch es bitte noch einmal.';
    } finally {
      busy = false;
    }
  }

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
        placeholder="Passwort (mindestens {MIN_PASSWORD_LENGTH} Zeichen)" aria-label="Passwort" />
      <input class="field" type="password" autocomplete="new-password" bind:value={repeat} placeholder="Passwort wiederholen"
        aria-label="Passwort wiederholen" />
      {#if repeat && password !== repeat}<p class="small warn">Die beiden Eingaben sind verschieden.</p>{/if}
      <p class="small muted">
        Wenn du es vergisst, sind die gespeicherten Daten verloren. Ein längeres Passwort schützt besser als eine kurze PIN.
      </p>
      <button class="btn primary" disabled={!valid || busy}>{busy ? 'Einen Moment …' : 'Festlegen'}</button>
    {:else}
      <h1 id="lock-title">Der Kompass ist gesperrt</h1>
      <p class="muted">Gib dein Passwort ein, um deine gespeicherten Check-ins zu sehen.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input class="field" type="password" autocomplete="current-password" autofocus bind:value={password} placeholder="Passwort"
        aria-label="Passwort" />
      <button class="btn primary" disabled={!valid || busy}>{busy ? 'Entsperre …' : 'Entsperren'}</button>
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
  .link { border: 0; background: none; color: var(--muted); padding: 0.5rem; text-decoration: underline; }
</style>
