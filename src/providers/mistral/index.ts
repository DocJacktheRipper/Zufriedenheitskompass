import type { Provider } from '../types';
import { ProviderError } from '../types';
import { complete, stream, type MistralConfig } from './client';
import { buildCauseMessages, buildChatMessages, CAUSE_SCHEMA, parseCauseResult } from './prompts';

export const MISTRAL_DEFAULT_MODEL = 'mistral-small-latest';
/** Large fragt im Gespräch genauer nach, braucht aber 5 bis 25 Sekunden pro Antwort. */
export const MISTRAL_DEFAULT_CHAT_MODEL = 'mistral-large-latest';

/** Large denkt immer erst nach und braucht dafür Platz im Antwortlimit. */
function thinking(model: string) {
  return /large/.test(model) ? { reasoning_effort: 'low' as const, extraTokens: 3500 } : { extraTokens: 0 };
}

export function createMistralProvider(config: MistralConfig): Provider {
  const { extraTokens, ...reasoning } = thinking(config.model);
  const chatModel = config.chatModel || config.model;
  const { extraTokens: chatExtra, ...chatReasoning } = thinking(chatModel);

  return {
    id: 'mistral',
    name: `Mistral (${config.model}${chatModel !== config.model ? `, Chat: ${chatModel}` : ''})`,
    understandsText: true,
    async suggestCauses(context, count, signal) {
      const text = await complete(
        config,
        {
          messages: buildCauseMessages(context, count),
          temperature: 0.35,
          max_tokens: 900 + extraTokens,
          response_format: { type: 'json_schema', json_schema: CAUSE_SCHEMA },
          ...reasoning,
        },
        signal,
      );
      try {
        return parseCauseResult(text, context.known, count);
      } catch {
        throw new ProviderError('Die Antwort von Mistral war unvollständig. Versuch es bitte noch einmal.');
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
