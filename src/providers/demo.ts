import { normalizeLabel } from '../core/checkin';
import { AREAS } from '../core/needs';
import type { Provider } from './types';

/** Feste Nachfragen, der Reihe nach. Die Demo liest den Text nicht. */
const FOLLOW_UPS = [
  'Danke, dass du das teilst. Seit wann ist das schon so?',
  'Was davon wiegt für dich gerade am schwersten?',
  'Gibt es noch etwas anderes, das in diesem Bereich mit hineinspielt?',
  'Danke. Halte unten fest, was mitspielt, und stell ein, wie stark es wirkt. Danach kannst du einen weiteren Bereich anschauen.',
];

export const demoProvider: Provider = {
  id: 'demo',
  name: 'Demo ohne KI',
  understandsText: false,
  async suggestCauses(context) {
    const known = new Set(context.known.map(normalizeLabel));
    const causes = AREAS[context.areaId].causes.filter((c) => !known.has(normalizeLabel(c.label)));
    // Ohne KI gibt es nur die vorbereiteten Gründe, alle gleich am Anfang.
    return { causes: context.chat.some((m) => m.role === 'user') ? [] : causes, crisis: false };
  },
  async *reply(context) {
    const answered = context.chat.filter((m) => m.role === 'user').length;
    yield FOLLOW_UPS[Math.min(answered, FOLLOW_UPS.length) - 1] ?? FOLLOW_UPS[0]!;
  },
};
