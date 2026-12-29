// Fünf Bedürfnisbereiche nach Maslow (1943, 1954), vom Grundlegenden zum Höheren.
// Die Beispiele und vorbereiteten Gründe sind eigene Setzungen für den Prototyp.
// Feinere Unterbedürfnisse (z. B. Desmet & Fokkinga 2020) können später je Bereich folgen.

import type { DomainId } from './domains';

export interface PreparedCause {
  label: string;
  domain: DomainId;
}

export interface NeedArea {
  id: string;
  /** Stufe in Maslows Pyramide, 1 = grundlegend */
  level: number;
  label: string;
  /** Maslows Bezeichnung */
  maslow: string;
  emoji: string;
  /** Was dazugehört, als kurze Stichworte für die Skala. */
  examples: string[];
  /** Vorbereitete Gründe für die Demo und als erste Vorschläge. */
  causes: PreparedCause[];
}

export const AREAS = {
  body: {
    id: 'body', level: 1, label: 'Körper', maslow: 'Physiologische Bedürfnisse', emoji: '🌿',
    examples: ['Schlaf', 'Essen und Trinken', 'Bewegung', 'Erholung', 'Gesundheit'],
    causes: [
      { label: 'Zu wenig Schlaf', domain: 'health' },
      { label: 'Keine Zeit für Pausen', domain: 'time' },
      { label: 'Kaum Bewegung', domain: 'health' },
      { label: 'Unregelmäßig gegessen', domain: 'time' },
      { label: 'Schmerzen oder Krankheit', domain: 'health' },
      { label: 'Lange Bildschirmzeit', domain: 'culture' },
      { label: 'Lärm oder Unruhe zu Hause', domain: 'money' },
      { label: 'Zu wenig draußen', domain: 'environment' },
    ],
  },
  safety: {
    id: 'safety', level: 2, label: 'Sicherheit', maslow: 'Sicherheitsbedürfnisse', emoji: '🏠',
    examples: ['Geld', 'Wohnung', 'sicherer Job', 'verlässlicher Alltag', 'Planbarkeit'],
    causes: [
      { label: 'Geldsorgen', domain: 'money' },
      { label: 'Unsicherer Arbeitsplatz', domain: 'work' },
      { label: 'Wohnsituation unsicher', domain: 'money' },
      { label: 'Ungewisse Zukunft', domain: 'self' },
      { label: 'Sorge um die Gesundheit', domain: 'health' },
      { label: 'Zu viele Veränderungen', domain: 'time' },
      { label: 'Sorge um Weltlage oder Klima', domain: 'society' },
      { label: 'Unsicherheit in der Nachbarschaft', domain: 'community' },
    ],
  },
  social: {
    id: 'social', level: 3, label: 'Zugehörigkeit', maslow: 'Soziale Bedürfnisse', emoji: '🤝',
    examples: ['Freundschaft', 'Familie', 'Partnerschaft', 'dazugehören', 'Nähe'],
    causes: [
      { label: 'Zu wenig Zeit mit Freunden', domain: 'time' },
      { label: 'Streit oder Spannungen', domain: 'relationships' },
      { label: 'Niemand zum Reden', domain: 'relationships' },
      { label: 'Fehlende Nähe in der Partnerschaft', domain: 'relationships' },
      { label: 'Neu an einem Ort', domain: 'community' },
      { label: 'Nicht dazugehören im Team', domain: 'work' },
      { label: 'Familie weit weg', domain: 'relationships' },
      { label: 'Kaum Gemeinschaft vor Ort', domain: 'community' },
    ],
  },
  esteem: {
    id: 'esteem', level: 4, label: 'Anerkennung', maslow: 'Individualbedürfnisse (Wertschätzung)', emoji: '⭐',
    examples: ['Wertschätzung', 'Respekt', 'Selbstwert', 'etwas können', 'gesehen werden'],
    causes: [
      { label: 'Arbeit wird nicht gesehen', domain: 'work' },
      { label: 'Hohe Ansprüche an mich', domain: 'self' },
      { label: 'Vergleich mit anderen', domain: 'self' },
      { label: 'Kritik oder Abwertung', domain: 'relationships' },
      { label: 'Gefühl, nicht gut genug zu sein', domain: 'self' },
      { label: 'Wenig Mitsprache', domain: 'work' },
      { label: 'Kaum Erfolgserlebnisse', domain: 'work' },
      { label: 'Ungerecht behandelt', domain: 'society' },
    ],
  },
  growth: {
    id: 'growth', level: 5, label: 'Entfaltung', maslow: 'Selbstverwirklichung', emoji: '🌻',
    examples: ['Sinn', 'Neues lernen', 'Kreativität', 'eigene Werte leben', 'Ziele'],
    causes: [
      { label: 'Tätigkeit fühlt sich sinnlos an', domain: 'work' },
      { label: 'Keine Zeit für Hobbys', domain: 'time' },
      { label: 'Kein klares Ziel', domain: 'self' },
      { label: 'Wenig Neues lernen', domain: 'work' },
      { label: 'Gegen eigene Werte handeln', domain: 'self' },
      { label: 'Kreativität kommt zu kurz', domain: 'culture' },
      { label: 'Fremdbestimmter Alltag', domain: 'time' },
      { label: 'Kaum etwas bewirken können', domain: 'society' },
    ],
  },
} satisfies Record<string, NeedArea>;

export type AreaId = keyof typeof AREAS;
export const AREA_IDS = Object.keys(AREAS) as AreaId[];
export const AREA_LIST: NeedArea[] = AREA_IDS.map((id) => AREAS[id]);
export const isArea = (value: unknown): value is AreaId => typeof value === 'string' && value in AREAS;
