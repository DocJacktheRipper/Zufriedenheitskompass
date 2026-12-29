<script lang="ts" module>
  interface Recognition {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void;
    stop(): void;
  }
  type RecognitionClass = new () => Recognition;

  const BrowserRecognition = (globalThis as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass })
    .SpeechRecognition ?? (globalThis as { webkitSpeechRecognition?: RecognitionClass }).webkitSpeechRecognition;

  /** Spracherkennung des Browsers (Chrome, Edge, Safari; nicht in der Android-App). */
  export const browserSpeechSupported = Boolean(BrowserRecognition);
  /** Aufnehmen fürs Senden an eine Transkriptions-API */
  export const recordingSupported = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { transcribe } from '../providers/mistral/client';
  import { settings, speechApi } from './settings.svelte';

  /** Erkannter Text, wird an die Eingabe angehängt. */
  let { ontext, disabled = false }: { ontext: (text: string) => void; disabled?: boolean } = $props();

  let phase = $state<'idle' | 'listening' | 'working'>('idle');
  let error = $state('');
  let recognition: Recognition | null = null;
  let recorder: MediaRecorder | null = null;
  let abort: AbortController | null = null;

  const mode = $derived(settings.speech === 'browser' && browserSpeechSupported ? 'browser' : settings.speech === 'api' && recordingSupported && speechApi() ? 'api' : null);

  function startBrowser() {
    if (!BrowserRecognition) return;
    recognition = new BrowserRecognition();
    recognition.lang = 'de-DE';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        if (result.isFinal && result[0].transcript.trim()) ontext(result[0].transcript.trim());
      }
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') error = 'Kein Zugriff aufs Mikrofon.';
      else if (event.error !== 'no-speech' && event.error !== 'aborted') error = 'Die Spracherkennung hat nicht geklappt.';
    };
    recognition.onend = () => {
      phase = 'idle';
      recognition = null;
    };
    recognition.start();
    phase = 'listening';
  }

  async function startRecording() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      error = 'Kein Zugriff aufs Mikrofon.';
      return;
    }
    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      const api = speechApi();
      const audio = new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' });
      recorder = null;
      if (!api || !audio.size) return void (phase = 'idle');
      phase = 'working';
      abort = new AbortController();
      try {
        const text = await transcribe(api.config, audio, api.model, abort.signal);
        if (text) ontext(text);
        else error = 'Es wurde nichts verstanden.';
      } catch (e) {
        if (!abort.signal.aborted) error = e instanceof Error ? e.message : 'Die Spracherkennung hat nicht geklappt.';
      } finally {
        abort = null;
        phase = 'idle';
      }
    };
    recorder.start();
    phase = 'listening';
  }

  function toggle() {
    error = '';
    if (phase === 'listening') {
      recognition?.stop();
      if (recorder?.state === 'recording') recorder.stop();
      return;
    }
    if (phase !== 'idle') return;
    if (mode === 'browser') startBrowser();
    else if (mode === 'api') void startRecording();
  }

  onDestroy(() => {
    recognition?.stop();
    abort?.abort();
    if (recorder?.state === 'recording') recorder.stop();
  });
</script>

{#if mode}
  <span class="dictation">
    <button
      type="button"
      class={['btn', 'mic', phase]}
      onclick={toggle}
      disabled={disabled || phase === 'working'}
      aria-pressed={phase === 'listening'}
      aria-label={phase === 'listening' ? 'Aufnahme beenden' : 'Sprechen statt tippen'}
      title={phase === 'listening' ? 'Aufnahme beenden' : 'Sprechen statt tippen'}
    >
      {phase === 'listening' ? '⏹' : phase === 'working' ? '…' : '🎤'}
    </button>
    {#if phase === 'listening'}<span class="small muted" role="status">Hört zu …</span>{/if}
    {#if phase === 'working'}<span class="small muted" role="status">Wird umgewandelt …</span>{/if}
    {#if error}<span class="small warn" role="alert">{error}</span>{/if}
  </span>
{/if}

<style>
  .dictation { display: inline-flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
  .mic { min-width: 2.75rem; padding-inline: 0.7rem; }
  .mic.listening { background: var(--unpleasant); color: #fff; border-color: var(--unpleasant); }
  .warn { color: var(--reason); font-weight: 600; }
</style>
