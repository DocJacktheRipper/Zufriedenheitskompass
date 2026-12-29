import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCheckIn, setNeed } from '../src/core/checkin';
import { createMistralProvider } from '../src/providers/mistral';
import { transcribe } from '../src/providers/mistral/client';
import { parseCauseResult } from '../src/providers/mistral/prompts';

const context = { checkIn: setNeed(createCheckIn(), 'body', 3), areaId: 'body' as const, chat: [], known: [] };
const answer = JSON.stringify({ analysis: '', crisis: false, causes: [{ label: 'Zu wenig Schlaf', domain: 'health' }] });
const ok = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('Eigene API', () => {
  it('liest JSON auch aus Codeblöcken und <think>-Abschnitten', () => {
    const text = `<think>{"x":1}</think>Hier: \`\`\`json\n${answer}\n\`\`\``;
    expect(parseCauseResult(text, [], 3).causes).toEqual([{ label: 'Zu wenig Schlaf', domain: 'health' }]);
  });

  it('fragt einfacher, wenn die Schnittstelle kein json_schema kann, und bleibt dabei', async () => {
    const bodies: { response_format?: { type: string }; messages: { content: string }[] }[] = [];
    const fetch = vi.fn(async (url: string, init: RequestInit) => {
      expect(url).toBe('http://localhost:11434/v1/chat/completions');
      const body = JSON.parse(String(init.body));
      bodies.push(body);
      return body.response_format?.type === 'json_schema' ? new Response('unsupported', { status: 400 }) : ok(answer);
    });
    vi.stubGlobal('fetch', fetch);
    const provider = createMistralProvider({ name: 'localhost', baseUrl: 'http://localhost:11434/v1/', apiKey: '', model: 'llama3' }, 'custom');
    expect((await provider.suggestCauses(context, 3)).causes).toHaveLength(1);
    await provider.suggestCauses(context, 3);
    expect(bodies.map((b) => b.response_format?.type)).toEqual(['json_schema', 'json_object', 'json_object']);
    expect(bodies[1]!.messages[0]!.content).toContain('Antworte ausschließlich mit einem JSON-Objekt');
    expect(fetch.mock.calls[0]![1].headers).not.toHaveProperty('Authorization');
  });

  it('meldet bei Mistral Formatfehler direkt, ohne Rückfall', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('bad', { status: 400 })));
    const provider = createMistralProvider({ name: 'Mistral', baseUrl: '/api/mistral/eu/v1', apiKey: '', model: 'mistral-small-latest' });
    await expect(provider.suggestCauses(context, 3)).rejects.toThrow(/Mistral meldet einen Fehler \(400\)/);
  });

  it('schickt Sprachaufnahmen an /audio/transcriptions', async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ text: ' Ich bin müde. ' }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const text = await transcribe({ baseUrl: 'https://api.example.org/v1', apiKey: 'k', model: 'x' }, new Blob(['a'], { type: 'audio/webm;codecs=opus' }), 'whisper-1');
    expect(text).toBe('Ich bin müde.');
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.example.org/v1/audio/transcriptions');
    const form = init.body as FormData;
    expect([form.get('model'), form.get('language'), (form.get('file') as File).name]).toEqual(['whisper-1', 'de', 'aufnahme.webm']);
    expect(init.headers).toEqual({ Authorization: 'Bearer k' });
  });
});
