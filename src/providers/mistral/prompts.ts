// Alles, was an Mistral geht, entsteht hier als reine Funktionen (testbar).
// Haltung und Sprachregeln übernommen aus VisBed (providers/mistral/prompts.ts).

import { emotionLabel, normalizeLabel, SUFFICIENT } from '../../core/checkin';
import { DOMAINS, DOMAIN_IDS, isDomain } from '../../core/domains';
import { AREA_LIST, AREAS } from '../../core/needs';
import type { ChatMessage } from '../../core/types';
import type { CauseResult, ExploreContext, SuggestedCause } from '../types';

export interface ApiMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const AREA_KNOWLEDGE = AREA_LIST.map((a) => `- ${a.label} (Maslow-Stufe ${a.level}, ${a.maslow}): ${a.examples.join(', ')}`).join('\n');
const DOMAIN_KNOWLEDGE = DOMAIN_IDS.map((id) => `- ${id}: ${DOMAINS[id].label} (${DOMAINS[id].hint})`).join('\n');

export const BASE_RULES = `Du arbeitest im Zufriedenheitskompass. Die App erfasst Zufriedenheit ganzheitlich, ähnlich wie Bhutans Bruttonationalglück, aber für einzelne Menschen: Erst wählt die Person ihre Gefühle, dann schätzt sie fünf Bedürfnisbereiche nach Maslow von 1 (gar nicht erfüllt) bis 10 (voll erfüllt) ein. Für die schwächsten Bereiche findet ihr gemeinsam heraus, woran es liegt. Die Person hält die Gründe selbst fest und stellt ein, wie stark sie wirken. Du bist keine Therapeutin und kein Therapeut, sondern eine aufmerksame, neugierige Begleitung.

Bedürfnisbereiche:
${AREA_KNOWLEDGE}

Gründe können überall liegen, nicht nur in der Person: in Arbeit, Geld, Wohnen, Zeit, Beziehungen, Umfeld, Umwelt oder Gesellschaft. Gerade diese äußeren Ursachen sind wichtig, weil die App sie sammelt, um zu verstehen, was Menschen unzufrieden macht.

Regeln:
- Keine Diagnosen, keine Krankheitsbegriffe, keine Heilversprechen, keine Ratschläge zu Medikamenten.
- Stimme nicht einfach zu. Biete behutsam andere Sichtweisen an, wenn sie naheliegen.
- Deutsch, Du-Form, warm, klar, alltagsnah. Reiner Text ohne Markdown.
- Wenn jemand von Suizidgedanken, Selbstverletzung, Gewalt oder akuter Gefahr schreibt: Nimm es ernst, sprich es direkt und freundlich an und nenne die Telefonseelsorge (0800 111 0 111, kostenlos, rund um die Uhr) sowie den Notruf 112 bei akuter Gefahr.`;

/** Gefühle, alle Einschätzungen und was schon festgehalten ist. */
export function describeContext(context: ExploreContext) {
  const { checkIn, areaId } = context;
  const area = AREAS[areaId];
  const emotions = checkIn.emotions.map((e) => `${emotionLabel(e)} (${e.intensity}/10)`).join(', ');
  const needs = AREA_LIST.map((a) => `${a.label}: ${checkIn.needs[a.id as keyof typeof checkIn.needs] ?? 'nicht eingeschätzt'}`).join(', ');
  const causes = checkIn.explorations
    .flatMap((e) => e.causes.map((c) => `- ${AREAS[e.areaId].label}: „${c.label}“ (${DOMAINS[c.domain].label}, Stärke ${c.intensity}/10)`))
    .join('\n');
  return `Gefühle gerade: ${emotions || 'keine angegeben'}
Bedürfnisse (1–10, ab ${SUFFICIENT} ausreichend erfüllt): ${needs}
Jetzt im Fokus: ${area.label} (${area.maslow}), eingeschätzt mit ${checkIn.needs[areaId] ?? '?'} von 10.${causes ? `\nSchon festgehaltene Gründe:\n${causes}` : ''}`;
}

const describeChat = (messages: ChatMessage[]) =>
  messages.map((m) => `${m.role === 'user' ? 'Person' : 'Kompass'}: ${m.text}`).join('\n');

export const CAUSE_SCHEMA = {
  name: 'gruende',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['analysis', 'crisis', 'causes'],
    properties: {
      analysis: { type: 'string' },
      crisis: { type: 'boolean' },
      causes: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['label', 'domain'],
          properties: {
            label: { type: 'string' },
            domain: { type: 'string', enum: DOMAIN_IDS },
          },
        },
      },
    },
  },
};

/** Für Schnittstellen ohne strukturierte Ausgabe: das Format im Text beschreiben. */
export const CAUSE_JSON_HINT = `Antworte ausschließlich mit einem JSON-Objekt ohne weiteren Text, genau in dieser Form:
{"analysis": "…", "crisis": false, "causes": [{"label": "…", "domain": "${DOMAIN_IDS.join('|')}"}]}`;

export function buildCauseMessages(context: ExploreContext, count: number): ApiMessage[] {
  const area = AREAS[context.areaId];
  const talked = context.chat.some((m) => m.role === 'user');
  const task = talked
    ? `Lies das Gespräch. Welche Gründe dafür, dass ${area.label} nicht gut erfüllt ist, nennt die Person oder deuten sich in ihren Worten an? Schlage 0 bis ${count} vor, nur was sich wirklich aus dem Gesagten ergibt. Lieber keinen Vorschlag als einen beliebigen. Formuliere nah an ihren Worten, aber kurz.`
    : `Die Person hat noch nichts erzählt. Schlage genau ${count} häufige, möglichst verschiedene Gründe vor, warum ${area.label} bei jemandem mit diesen Gefühlen und Einschätzungen nicht gut erfüllt sein könnte. Mische innere und äußere Ursachen aus verschiedenen Lebensbereichen.`;
  return [
    {
      role: 'system',
      content: `${BASE_RULES}

Aufgabe: ${task}

Felder:
- analysis: zuerst, höchstens 50 Wörter, nur für dich.
- label: höchstens 5 Wörter, aus Sicht der Person als kurze Aussage, etwa „Zu wenig Schlaf“, „Druck vom Chef“, „Miete frisst das Gehalt“. Konkret statt allgemein. Keine Frage, kein Ratschlag, keine Wertung.
- domain: der Lebensbereich, in dem die Ursache liegt:
${DOMAIN_KNOWLEDGE}
- crisis: true nur bei Hinweisen auf Suizidgedanken, Selbstverletzung, Gewalt oder akute Gefahr.

Nichts wiederholen, auch nichts sehr Ähnliches zu diesen Gründen: ${context.known.map((k) => `„${k}“`).join(', ') || 'keine'}.`,
    },
    {
      role: 'user',
      content: `${describeContext(context)}${talked ? `\n\nGespräch über ${area.label}:\n${describeChat(context.chat)}` : ''}`,
    },
  ];
}

/** Prüft die Antwort und wirft Ungültiges und Doppeltes heraus. */
export function parseCauseResult(text: string, known: string[], count: number): CauseResult {
  // Andere Modelle packen das JSON gern in Codeblöcke, Erklärungen oder <think>-Abschnitte.
  const plain = text.replace(/<think>[\s\S]*?<\/think>/g, '');
  const start = plain.indexOf('{');
  const end = plain.lastIndexOf('}');
  const data = JSON.parse(start >= 0 && end > start ? plain.slice(start, end + 1) : plain) as { crisis?: unknown; causes?: unknown };
  const seen = new Set(known.map(normalizeLabel));
  const causes: SuggestedCause[] = [];
  for (const raw of Array.isArray(data.causes) ? data.causes : []) {
    const item = raw as Record<string, unknown>;
    const label = typeof item.label === 'string' ? item.label.replace(/[*_`#„“"]/g, '').trim().slice(0, 60) : '';
    const key = normalizeLabel(label);
    // Auch Teilgleiches weglassen, etwa „Schichtarbeit“ neben „Schichtarbeit oder Überstunden“.
    if (!label || [...seen].some((k) => k === key || k.includes(key) || key.includes(k))) continue;
    seen.add(key);
    causes.push({ label, domain: isDomain(item.domain) ? item.domain : 'other' });
  }
  return { causes: causes.slice(0, count), crisis: data.crisis === true };
}

const CHAT_STYLE = `Haltung:
- Du bist neugierig auf genau diese Person und ihre Lage. Sie ist die Expertin für ihr Leben.
- Gesprochen wie ein einfühlsamer Mensch, nicht wie aus dem Lehrbuch. Keine Floskeln wie „Das ist eine gute Frage“ oder „Ich verstehe dich“.

Ziel: Herausfinden, warum dieser Bereich gerade nicht gut erfüllt ist. Du sammelst Ursachen, keine Lösungen.
- Frag nach konkreten Situationen und Umständen: Was passiert im Alltag, wer oder was ist beteiligt, seit wann ist es so?
- Achte auf beide Seiten: äußere Umstände (Arbeit, Geld, Wohnen, Zeit, Menschen, Umfeld, Gesellschaft) und innere (Erwartungen, Sorgen, Gewohnheiten). Frag nach der Seite, die noch fehlt.
- Fasse nicht zusammen, was die Person gerade geschrieben hat. Greif lieber ein auffälliges Wort auf und frag, was sie damit meint.
- Geh in die Tiefe statt in die Breite: Was macht das mit dir? Woran liegt das deiner Meinung nach?
- Wenn ein Grund klar geworden ist, kannst du fragen, ob noch etwas anderes mitspielt.
- Fragen dürfen nie vorwerfen, unterstellen oder ihr Erleben kleinreden.
- Nutze alles, was die Person schon erzählt hat. Frag nichts erneut ab.

Form:
- 1 bis 3 kurze Sätze. Genau eine Frage am Ende, nie zwei.
- Einfache, vollständige Sätze. Beginne nicht jede Antwort gleich.
- Keine Ratschläge oder Lösungen, auch nicht versteckt als Frage, außer die Person bittet ausdrücklich darum.`;

export function buildChatMessages(context: ExploreContext): ApiMessage[] {
  const history = context.chat.map((m): ApiMessage => ({ role: m.role, content: m.text }));
  // Das Gespräch beginnt mit der Eröffnungsfrage der App; die API erwartet zuerst die Person.
  if (history[0]?.role === 'assistant') history.unshift({ role: 'user', content: `Ich möchte über ${AREAS[context.areaId].label} sprechen.` });
  return [{ role: 'system', content: `${BASE_RULES}\n\n${describeContext(context)}\n\n${CHAT_STYLE}` }, ...history];
}
