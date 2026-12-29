// Lebensbereiche, in denen Gründe für Unzufriedenheit liegen können.
// Angelehnt an die neun Domänen des Gross National Happiness Index (Bhutan, Centre for
// Bhutan Studies 2015), für Einzelpersonen umformuliert und um „Ich selbst“ und „Sonstiges“
// ergänzt. Die Zuordnung zur GNH-Domäne steht jeweils in `gnh`.

export interface Domain {
  id: string;
  label: string;
  /** Entsprechende GNH-Domäne (englisch, wie im Index). */
  gnh: string;
  /** Was dazugehört, vor allem als Hilfe für die KI beim Zuordnen. */
  hint: string;
}

export const DOMAINS = {
  self: { id: 'self', label: 'Ich selbst', gnh: 'Psychological wellbeing', hint: 'Gedanken, Erwartungen an sich, Selbstbild, Sorgen, Gewohnheiten' },
  health: { id: 'health', label: 'Gesundheit', gnh: 'Health', hint: 'Körper, Krankheit, Schlafqualität, Ernährung, Bewegung' },
  time: { id: 'time', label: 'Zeit und Alltag', gnh: 'Time use', hint: 'Zeitdruck, Tagesablauf, Pausen, Pendeln, Vereinbarkeit' },
  work: { id: 'work', label: 'Arbeit und Ausbildung', gnh: 'Education', hint: 'Job, Schule, Studium, Arbeitsbedingungen, Kolleg:innen, Vorgesetzte' },
  money: { id: 'money', label: 'Geld und Wohnen', gnh: 'Living standards', hint: 'Einkommen, Schulden, Wohnung, Wohnumfeld, Lärm zu Hause' },
  relationships: { id: 'relationships', label: 'Familie und Beziehungen', gnh: 'Community vitality', hint: 'Partnerschaft, Familie, Freundschaften' },
  community: { id: 'community', label: 'Gemeinschaft und Umfeld', gnh: 'Community vitality', hint: 'Nachbarschaft, Vereine, Zugehörigkeit vor Ort, Einsamkeit im Umfeld' },
  culture: { id: 'culture', label: 'Kultur und Freizeit', gnh: 'Cultural diversity and resilience', hint: 'Hobbys, Freizeit, Medien, Kultur, Traditionen' },
  environment: { id: 'environment', label: 'Natur und Umwelt', gnh: 'Ecological diversity and resilience', hint: 'Natur, Grünflächen, Klima, Wetter, Umweltbelastung' },
  society: { id: 'society', label: 'Gesellschaft und Politik', gnh: 'Good governance', hint: 'Politik, Gerechtigkeit, Behörden, Weltlage, Diskriminierung' },
  other: { id: 'other', label: 'Sonstiges', gnh: '–', hint: 'passt nirgends sonst' },
} satisfies Record<string, Domain>;

export type DomainId = keyof typeof DOMAINS;
export const DOMAIN_IDS = Object.keys(DOMAINS) as DomainId[];
export const isDomain = (value: unknown): value is DomainId => typeof value === 'string' && value in DOMAINS;
