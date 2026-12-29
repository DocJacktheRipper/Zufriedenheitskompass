<script lang="ts">
  import { lightDismiss } from './lightDismiss';
  let { ai }: { ai: boolean } = $props();
  let dialog: HTMLDialogElement;
  export const open = () => dialog.showModal();
</script>

<dialog bind:this={dialog} {@attach lightDismiss} aria-labelledby="about-title">
  <h2 id="about-title">Über den Zufriedenheitskompass</h2>
  <p>
    Ein Prototyp, um Zufriedenheit ganzheitlich zu erfassen, ähnlich wie Bhutans Bruttonationalglück, aber für einzelne
    Menschen: Wie geht es mir, welche Bedürfnisse sind erfüllt, und was sind die Gründe, wenn nicht?
  </p>
  <ul>
    <li><strong>Gefühle</strong> mit Stärke von 1 bis 10.</li>
    <li><strong>Fünf Bedürfnisbereiche</strong> nach Maslow, von 1 (fehlt sehr) bis 10 (voll erfüllt). Wie beim GNH-Index zählt, wie viele Bereiche über einer Schwelle liegen (hier ab 7).</li>
    <li><strong>Gründe</strong> für die schwächsten Bereiche, im Gespräch gefunden, selbst gewichtet und einem Lebensbereich zugeordnet. Die Lebensbereiche sind an die neun GNH-Domänen angelehnt.</li>
  </ul>
  <p class="muted small">
    Werkzeug zur Selbstreflexion{ai ? ', KI-gestützt und daher nicht fehlerfrei' : ''}. Keine Diagnose, kein Ersatz für
    Beratung oder Therapie. Gespeichert wird nur auf Knopfdruck, verschlüsselt auf diesem Gerät.
  </p>
  <form method="dialog"><button class="btn primary">Schließen</button></form>
</dialog>

<style>
  dialog { max-width: 34rem; width: calc(100% - 2rem); border: 0; border-radius: 18px; padding: 1.5rem; background: var(--card); color: var(--ink); box-shadow: var(--shadow); }
  dialog::backdrop { background: rgb(0 0 0 / 0.45); }
  h2 { margin-bottom: 0.75rem; }
  p, ul { margin: 0 0 0.75rem; }
  ul { padding-left: 1.2rem; display: grid; gap: 0.4rem; }
  form { text-align: right; }
</style>
