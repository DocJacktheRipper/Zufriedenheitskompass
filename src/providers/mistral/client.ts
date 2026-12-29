import { ProviderError } from '../types';
import type { ApiMessage } from './prompts';

/**
 * Client für OpenAI-kompatible Schnittstellen (Mistral, OpenAI, OpenRouter, Groq, Ollama,
 * LM Studio …): POST <baseUrl>/chat/completions, Streaming als Server-Sent Events.
 */
export interface MistralConfig {
  /** Anzeigename in Fehlermeldungen, z. B. „Mistral“ */
  name?: string;
  /** Bis einschließlich Versionspfad, z. B. https://api.eu.mistral.ai/v1 oder /api/mistral/eu/v1 (Entwicklungsserver) */
  baseUrl: string;
  /** Leer, wenn der Entwicklungsserver den Schlüssel aus .env ergänzt. */
  apiKey: string;
  /** Für die Bubble-Vorschläge (strukturiert, soll schnell sein). */
  model: string;
  /** Für die Gespräche; fehlt es, gilt `model`. */
  chatModel?: string;
}

interface Body {
  messages: ApiMessage[];
  temperature?: number;
  max_tokens?: number;
  response_format?: unknown;
  stream?: boolean;
  /** Wie viel das Modell vorher nachdenkt. Welche Werte gehen, hängt vom Modell ab. */
  reasoning_effort?: 'none' | 'low' | 'medium' | 'high';
}

/** Fehler mit HTTP-Status, damit Aufrufer z. B. ohne strukturierte Ausgabe erneut fragen können. */
export class ApiError extends ProviderError {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const endpoint = (config: MistralConfig, path: string) => `${config.baseUrl.replace(/\/+$/, '')}/${path}`;

async function fail(config: MistralConfig, response: Response, model: string): Promise<never> {
  const name = config.name ?? 'Die KI';
  const detail = await response.text().catch(() => '');
  const messages: Record<number, string> = {
    401: `Der API-Schlüssel für ${name} wird nicht akzeptiert. Prüfe ihn in den Einstellungen.`,
    403: `${name} verweigert den Zugriff (403). Prüfe Schlüssel und Berechtigungen.`,
    404: `Das Modell „${model}“ oder die Adresse gibt es bei ${name} nicht.`,
    429: `Zu viele Anfragen oder das Guthaben ist aufgebraucht. Warte kurz oder prüfe dein Konto bei ${name}.`,
  };
  if (response.status === 400 && detail.includes('invalid_model')) throw new ApiError(messages[404]!, 404);
  throw new ApiError(messages[response.status] ?? `${name} meldet einen Fehler (${response.status}). ${detail.slice(0, 200)}`, response.status);
}

function unreachable(config: MistralConfig): ProviderError {
  return new ProviderError(
    `${config.name ?? 'Die KI'} ist nicht erreichbar. Bist du online? Bei eigenen Servern: Stimmt die Adresse, und erlaubt der Server Anfragen aus dem Browser (CORS)?`,
  );
}

async function send(config: MistralConfig, body: Body, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(endpoint(config, 'chat/completions'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({ model: config.model, ...body }),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw unreachable(config);
  }
  if (response.ok) return response;
  return fail(config, response, config.model);
}

/** Sprache zu Text über POST <baseUrl>/audio/transcriptions (Whisper-kompatibel, bei Mistral Voxtral). */
export async function transcribe(config: MistralConfig, audio: Blob, model: string, signal?: AbortSignal): Promise<string> {
  const form = new FormData();
  const type = audio.type.split(';')[0] ?? '';
  const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
  form.append('file', audio, `aufnahme.${ext}`);
  form.append('model', model);
  form.append('language', 'de');
  let response: Response;
  try {
    response = await fetch(endpoint(config, 'audio/transcriptions'), {
      method: 'POST',
      headers: config.apiKey ? { Authorization: `Bearer ${config.apiKey}` } : {},
      body: form,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw unreachable(config);
  }
  if (!response.ok) await fail(config, response, model);
  const data = (await response.json()) as { text?: unknown };
  return typeof data.text === 'string' ? data.text.trim() : '';
}

/** Mistral liefert Text entweder als String oder als Liste von Teilen. */
export function textOf(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === 'object' && (part as { type?: string }).type === 'text' ? String((part as { text?: unknown }).text ?? '') : ''))
      .join('');
  }
  return '';
}

export async function complete(config: MistralConfig, body: Body, signal?: AbortSignal): Promise<string> {
  const response = await send(config, body, signal);
  const data = (await response.json()) as { choices?: { message?: { content?: unknown } }[] };
  return textOf(data.choices?.[0]?.message?.content);
}

/** Zerlegt Server-Sent Events in Textstücke. Unvollständige Zeilen bleiben im Puffer. */
export function createSseParser() {
  let buffer = '';
  return (chunk: string): { texts: string[]; done: boolean } => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    const texts: string[] = [];
    for (const line of lines) {
      const data = line.trim();
      if (!data.startsWith('data:')) continue;
      const payload = data.slice(5).trim();
      if (payload === '[DONE]') return { texts, done: true };
      try {
        const json = JSON.parse(payload) as { choices?: { delta?: { content?: unknown } }[] };
        const text = textOf(json.choices?.[0]?.delta?.content);
        if (text) texts.push(text);
      } catch {
        // Unvollständiges oder unbekanntes Ereignis: überspringen.
      }
    }
    return { texts, done: false };
  };
}

export async function* stream(config: MistralConfig, body: Body, signal?: AbortSignal): AsyncGenerator<string> {
  const response = await send(config, { ...body, stream: true }, signal);
  if (!response.body) throw new ProviderError(`${config.name ?? 'Die KI'} hat keine Antwort geschickt.`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  const parse = createSseParser();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      const result = parse(value);
      yield* result.texts;
      if (result.done) return;
    }
  } finally {
    reader.releaseLock();
  }
}
