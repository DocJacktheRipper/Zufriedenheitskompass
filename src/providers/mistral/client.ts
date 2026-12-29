import { ProviderError } from '../types';
import type { ApiMessage } from './prompts';

export interface MistralConfig {
  /** z. B. https://api.eu.mistral.ai oder /api/mistral/eu (Entwicklungsserver) */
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

async function send(config: MistralConfig, body: Body, signal?: AbortSignal): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${config.baseUrl}/v1/chat/completions`, {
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
    throw new ProviderError('Mistral ist nicht erreichbar. Bist du online?');
  }
  if (response.ok) return response;
  const detail = await response.text().catch(() => '');
  const messages: Record<number, string> = {
    401: 'Der Mistral-Schlüssel wird nicht akzeptiert. Prüfe ihn in den Einstellungen.',
    404: `Das Modell „${config.model}“ gibt es bei Mistral nicht (oder nicht in dieser Region).`,
    429: 'Zu viele Anfragen oder das Guthaben ist aufgebraucht. Warte kurz oder prüfe dein Mistral-Konto.',
  };
  if (response.status === 400 && detail.includes('invalid_model')) throw new ProviderError(messages[404]!);
  throw new ProviderError(messages[response.status] ?? `Mistral meldet einen Fehler (${response.status}). ${detail.slice(0, 200)}`);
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
  if (!response.body) throw new ProviderError('Mistral hat keine Antwort geschickt.');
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
