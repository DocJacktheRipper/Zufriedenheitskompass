import type { Provider } from '../types';
import { ProviderError } from '../types';
import { ApiError, complete, stream, type MistralConfig } from './client';
import { buildCauseMessages, buildChatMessages, CAUSE_JSON_HINT, CAUSE_SCHEMA, parseCauseResult, type ApiMessage } from './prompts';

export const MISTRAL_DEFAULT_MODEL = 'mistral-small-latest';
/** Large fragt im Gespräch genauer nach, braucht aber 5 bis 25 Sekunden pro Antwort. */
export const MISTRAL_DEFAULT_CHAT_MODEL = 'mistral-large-latest';
export const MISTRAL_DEFAULT_SPEECH_MODEL = 'voxtral-mini-latest';
export const CUSTOM_DEFAULT_SPEECH_MODEL = 'whisper-1';

/** Mistral Large denkt immer erst nach und braucht dafür Platz im Antwortlimit. */
function thinking(id: string, model: string) {
  return id === 'mistral' && /large/.test(model) ? { reasoning_effort: 'low' as const, extraTokens: 3500 } : { extraTokens: 0 };
}

/**
 * Wie streng die Grund-Vorschläge als JSON angefordert werden. Nicht jede Schnittstelle
 * kennt json_schema; dann wird es mit json_object und schließlich nur per Anweisung versucht.
 */
type Structure = 'schema' | 'object' | 'text';
const FALLBACK: Record<Structure, Structure | null> = { schema: 'object', object: 'text', text: null };

function withHint(messages: ApiMessage[]): ApiMessage[] {
  const [first, ...rest] = messages;
  return first?.role === 'system' ? [{ ...first, content: `${first.content}\n\n${CAUSE_JSON_HINT}` }, ...rest] : [{ role: 'system', content: CAUSE_JSON_HINT }, ...messages];
}

export function createMistralProvider(config: MistralConfig, id: 'mistral' | 'custom' = 'mistral'): Provider {
  const { extraTokens, ...reasoning } = thinking(id, config.model);
  const chatModel = config.chatModel || config.model;
  const { extraTokens: chatExtra, ...chatReasoning } = thinking(id, chatModel);
  const name = config.name ?? 'Mistral';
  let structure: Structure = 'schema';

  async function ask(messages: ApiMessage[], signal?: AbortSignal): Promise<string> {
    while (true) {
      const format =
        structure === 'schema'
          ? { response_format: { type: 'json_schema', json_schema: CAUSE_SCHEMA } }
          : structure === 'object'
            ? { response_format: { type: 'json_object' } }
            : {};
      try {
        return await complete(
          config,
          { messages: structure === 'schema' ? messages : withHint(messages), temperature: 0.35, max_tokens: 900 + extraTokens, ...format, ...reasoning },
          signal,
        );
      } catch (error) {
        // 400/422: Format vermutlich nicht unterstützt, einfacher versuchen (und dabei bleiben).
        const next = FALLBACK[structure];
        if (id !== 'custom' || !(error instanceof ApiError) || ![400, 422].includes(error.status) || !next) throw error;
        structure = next;
      }
    }
  }

  return {
    id,
    name: `${name} (${config.model}${chatModel !== config.model ? `, Chat: ${chatModel}` : ''})`,
    understandsText: true,
    async suggestCauses(context, count, signal) {
      const text = await ask(buildCauseMessages(context, count), signal);
      try {
        return parseCauseResult(text, context.known, count);
      } catch {
        throw new ProviderError(`Die Antwort von ${name} war unvollständig oder kein gültiges JSON. Versuch es bitte noch einmal.`);
      }
    },
    reply(context, signal) {
      return stream(
        { ...config, model: chatModel },
        { messages: buildChatMessages(context), temperature: 0.7, max_tokens: 500 + chatExtra, ...chatReasoning },
        signal,
      );
    },
  };
}
