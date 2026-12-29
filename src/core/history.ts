// Verlauf über mehrere Check-ins, ohne Oberfläche (testbar).

import { causesByDomain, emotionLabel, normalizeLabel, overview } from './checkin';
import { DOMAINS, type DomainId } from './domains';
import { findEmotion, type Valence } from './emotions';
import { AREA_IDS, type AreaId } from './needs';
import type { CheckIn } from './types';

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface HistoryPoint {
  id: string;
  /** Zeitpunkt in ms */
  t: number;
  /** Gefühlslage −1 (nur unangenehm) bis 1 (nur angenehm), null ohne einordenbare Gefühle */
  balance: number | null;
  average: number | null;
  sufficient: number;
  rated: number;
  needs: Record<AreaId, number | null>;
}

/** Check-ins ab `since` (ms), der älteste zuerst. */
export function historyPoints(checkIns: CheckIn[], since = 0): HistoryPoint[] {
  return checkIns
    .map((c) => ({ c, t: Date.parse(c.createdAt) }))
    .filter(({ t }) => Number.isFinite(t) && t >= since)
    .sort((a, b) => a.t - b.t)
    .map(({ c, t }) => {
      const o = overview(c);
      return { id: c.id, t, balance: o.emotionBalance, average: o.average, sufficient: o.sufficient, rated: o.rated, needs: { ...c.needs } };
    });
}

export interface EmotionStat {
  id: string;
  label: string;
  emoji: string;
  valence: Valence | null;
  /** In wie vielen Check-ins das Gefühl vorkam */
  count: number;
  averageIntensity: number;
}

/** Wie oft welches Gefühl vorkam, das Häufigste zuerst (bei Gleichstand das Stärkere). */
export function emotionStats(checkIns: CheckIn[]): EmotionStat[] {
  const map = new Map<string, { count: number; sum: number }>();
  for (const c of checkIns) {
    for (const e of c.emotions) {
      const entry = map.get(e.id) ?? { count: 0, sum: 0 };
      entry.count += 1;
      entry.sum += e.intensity;
      map.set(e.id, entry);
    }
  }
  return [...map.entries()]
    .map(([id, { count, sum }]) => {
      const emotion = findEmotion(id);
      return {
        id,
        label: emotionLabel({ id }),
        emoji: emotion?.emoji ?? '💬',
        valence: emotion?.valence ?? null,
        count,
        averageIntensity: Math.round((sum / count) * 10) / 10,
      };
    })
    .sort((a, b) => b.count - a.count || b.averageIntensity - a.averageIntensity);
}

export interface DomainTotal {
  domain: DomainId;
  label: string;
  weight: number;
  count: number;
}

/** Gründe aller Check-ins je Lebensbereich zusammengezählt. */
export function domainTotals(checkIns: CheckIn[]): DomainTotal[] {
  const map = new Map<DomainId, DomainTotal>();
  for (const d of checkIns.flatMap(causesByDomain)) {
    const entry = map.get(d.domain) ?? { domain: d.domain, label: DOMAINS[d.domain].label, weight: 0, count: 0 };
    entry.weight += d.weight;
    entry.count += d.count;
    map.set(d.domain, entry);
  }
  return [...map.values()].sort((a, b) => b.weight - a.weight);
}

export interface RecurringCause {
  label: string;
  /** In wie vielen Check-ins genannt */
  count: number;
  averageIntensity: number;
}

/** Gründe, die in mehr als einem Check-in vorkamen (gleicher Wortlaut). */
export function recurringCauses(checkIns: CheckIn[]): RecurringCause[] {
  const map = new Map<string, { label: string; ids: Set<string>; sum: number; n: number }>();
  for (const c of checkIns) {
    for (const cause of c.explorations.flatMap((e) => e.causes)) {
      const key = normalizeLabel(cause.label);
      const entry = map.get(key) ?? { label: cause.label, ids: new Set<string>(), sum: 0, n: 0 };
      entry.ids.add(c.id);
      entry.sum += cause.intensity;
      entry.n += 1;
      map.set(key, entry);
    }
  }
  return [...map.values()]
    .filter((e) => e.ids.size > 1)
    .map((e) => ({ label: e.label, count: e.ids.size, averageIntensity: Math.round((e.sum / e.n) * 10) / 10 }))
    .sort((a, b) => b.count - a.count || b.averageIntensity - a.averageIntensity);
}

export interface PastCause {
  label: string;
  /** Lebensbereich beim letzten Mal */
  domain: DomainId;
  /** In wie vielen früheren Check-ins */
  count: number;
  /** Zuletzt festgehalten (ms) */
  lastAt: number;
  averageIntensity: number;
}

/**
 * Gründe, die in früheren Check-ins für diesen Bedürfnisbereich festgehalten wurden:
 * am häufigsten zuerst, bei Gleichstand die jüngsten. Der laufende Check-in zählt nicht mit.
 */
export function pastCauses(checkIns: CheckIn[], areaId: AreaId, currentId?: string): PastCause[] {
  const map = new Map<string, PastCause & { ids: Set<string>; sum: number; n: number }>();
  for (const c of checkIns) {
    if (c.id === currentId) continue;
    const t = Date.parse(c.createdAt);
    for (const cause of c.explorations.find((e) => e.areaId === areaId)?.causes ?? []) {
      const key = normalizeLabel(cause.label);
      const entry = map.get(key) ?? { label: cause.label, domain: cause.domain, count: 0, lastAt: 0, averageIntensity: 0, ids: new Set<string>(), sum: 0, n: 0 };
      entry.ids.add(c.id);
      entry.sum += cause.intensity;
      entry.n += 1;
      if (t >= entry.lastAt) Object.assign(entry, { lastAt: t, label: cause.label, domain: cause.domain });
      map.set(key, entry);
    }
  }
  return [...map.values()]
    .map(({ ids, sum, n, ...rest }) => ({ ...rest, count: ids.size, averageIntensity: Math.round((sum / n) * 10) / 10 }))
    .sort((a, b) => b.count - a.count || b.lastAt - a.lastAt);
}

/** Durchschnitt je Bereich über alle Punkte (für die Kopfzeile der kleinen Diagramme). */
export function areaAverages(points: HistoryPoint[]): Record<AreaId, number | null> {
  return Object.fromEntries(
    AREA_IDS.map((id) => {
      const values = points.map((p) => p.needs[id]).filter((v): v is number => v !== null);
      return [id, values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null];
    }),
  ) as Record<AreaId, number | null>;
}
