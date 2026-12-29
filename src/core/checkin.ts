// Logik rund um einen Check-in, ohne Oberfläche (testbar).

import { DOMAINS, type DomainId } from './domains';
import { findEmotion } from './emotions';
import { AREA_IDS, AREAS, type AreaId } from './needs';
import type { Cause, CheckIn, EmotionRating, Exploration } from './types';

/**
 * Ab diesem Wert gilt ein Bereich als ausreichend erfüllt. Angelehnt an die
 * „sufficiency cut-offs“ des GNH-Index: Dort zählt nicht der Durchschnitt, sondern
 * in wie vielen Bereichen jemand über der Schwelle liegt.
 */
export const SUFFICIENT = 7;
/** Höchstens so viele Bereiche werden zum Vertiefen vorgeschlagen. */
export const MAX_FOCUS = 3;

export function createCheckIn(now = new Date()): CheckIn {
  return {
    version: 1,
    id: crypto.randomUUID(),
    createdAt: now.toISOString(),
    emotions: [],
    needs: Object.fromEntries(AREA_IDS.map((id) => [id, null])) as Record<AreaId, number | null>,
    explorations: [],
  };
}

export const clampScale = (value: number) => Math.min(10, Math.max(1, Math.round(value)));

export function emotionLabel(rating: Pick<EmotionRating, 'id'>) {
  return rating.id.startsWith('own:') ? rating.id.slice(4) : (findEmotion(rating.id)?.label ?? rating.id);
}

export function toggleEmotion(checkIn: CheckIn, id: string, intensity = 5): CheckIn {
  const has = checkIn.emotions.some((e) => e.id === id);
  return {
    ...checkIn,
    emotions: has ? checkIn.emotions.filter((e) => e.id !== id) : [...checkIn.emotions, { id, intensity: clampScale(intensity) }],
  };
}

export function setEmotionIntensity(checkIn: CheckIn, id: string, intensity: number): CheckIn {
  return { ...checkIn, emotions: checkIn.emotions.map((e) => (e.id === id ? { ...e, intensity: clampScale(intensity) } : e)) };
}

export function setNeed(checkIn: CheckIn, areaId: AreaId, value: number): CheckIn {
  return { ...checkIn, needs: { ...checkIn.needs, [areaId]: clampScale(value) } };
}

export const ratedAreas = (checkIn: CheckIn) =>
  AREA_IDS.filter((id) => checkIn.needs[id] !== null).map((id) => ({ id, value: checkIn.needs[id]! }));

/**
 * Bereiche zum Vertiefen, der am schlechtesten erfüllte zuerst: alle unter der
 * Schwelle (höchstens MAX_FOCUS). Ist alles ausreichend erfüllt, der niedrigste.
 * Bei Gleichstand gehen grundlegendere Bedürfnisse (Maslow-Stufe) vor.
 */
export function focusAreas(checkIn: CheckIn): AreaId[] {
  const sorted = ratedAreas(checkIn).sort((a, b) => a.value - b.value || AREAS[a.id].level - AREAS[b.id].level);
  const low = sorted.filter((a) => a.value < SUFFICIENT).slice(0, MAX_FOCUS);
  return (low.length ? low : sorted.slice(0, 1)).map((a) => a.id);
}

export function getExploration(checkIn: CheckIn, areaId: AreaId): Exploration {
  return checkIn.explorations.find((e) => e.areaId === areaId) ?? { areaId, chat: [], causes: [] };
}

export function updateExploration(checkIn: CheckIn, exploration: Exploration): CheckIn {
  const others = checkIn.explorations.filter((e) => e.areaId !== exploration.areaId);
  return { ...checkIn, explorations: [...others, exploration] };
}

export const normalizeLabel = (label: string) => label.trim().toLowerCase().replace(/\s+/g, ' ');

export function addCause(
  exploration: Exploration,
  cause: { label: string; domain: DomainId; origin: Cause['origin'] },
  intensity = 5,
): Exploration {
  const label = cause.label.trim().slice(0, 80);
  if (!label || exploration.causes.some((c) => normalizeLabel(c.label) === normalizeLabel(label))) return exploration;
  return {
    ...exploration,
    causes: [...exploration.causes, { id: crypto.randomUUID(), label, domain: cause.domain, origin: cause.origin, intensity: clampScale(intensity) }],
  };
}

export function setCauseIntensity(exploration: Exploration, id: string, intensity: number): Exploration {
  return { ...exploration, causes: exploration.causes.map((c) => (c.id === id ? { ...c, intensity: clampScale(intensity) } : c)) };
}

export function removeCause(exploration: Exploration, id: string): Exploration {
  return { ...exploration, causes: exploration.causes.filter((c) => c.id !== id) };
}

export interface Overview {
  /** Mittelwert der eingeschätzten Bereiche (1–10), null ohne Angaben */
  average: number | null;
  rated: number;
  /** Bereiche ab SUFFICIENT */
  sufficient: number;
  /** Summe der Stärke angenehmer minus unangenehmer Gefühle, geteilt durch alle (−1 bis 1) */
  emotionBalance: number | null;
}

export function overview(checkIn: CheckIn): Overview {
  const rated = ratedAreas(checkIn);
  const total = rated.reduce((sum, a) => sum + a.value, 0);
  let pleasant = 0;
  let all = 0;
  for (const e of checkIn.emotions) {
    all += e.intensity;
    const emotion = findEmotion(e.id);
    // Eigene Gefühle lassen sich nicht einordnen und zählen nicht zur Bilanz.
    if (emotion?.valence === 'pleasant') pleasant += e.intensity;
    else if (!emotion) all -= e.intensity;
  }
  return {
    average: rated.length ? Math.round((total / rated.length) * 10) / 10 : null,
    rated: rated.length,
    sufficient: rated.filter((a) => a.value >= SUFFICIENT).length,
    emotionBalance: all > 0 ? Math.round(((2 * pleasant - all) / all) * 100) / 100 : null,
  };
}

export interface DomainWeight {
  domain: DomainId;
  label: string;
  /** Summe der Stärken aller Gründe aus diesem Lebensbereich */
  weight: number;
  count: number;
}

/** Gründe über alle vertieften Bereiche, nach Lebensbereich zusammengefasst, das Gewichtigste zuerst. */
export function causesByDomain(checkIn: CheckIn): DomainWeight[] {
  const map = new Map<DomainId, DomainWeight>();
  for (const cause of checkIn.explorations.flatMap((e) => e.causes)) {
    const entry = map.get(cause.domain) ?? { domain: cause.domain, label: DOMAINS[cause.domain].label, weight: 0, count: 0 };
    entry.weight += cause.intensity;
    entry.count += 1;
    map.set(cause.domain, entry);
  }
  return [...map.values()].sort((a, b) => b.weight - a.weight);
}

/** Ob schon etwas eingegeben wurde, das beim Neuanfang verloren ginge. */
export const isTouched = (checkIn: CheckIn) =>
  checkIn.emotions.length > 0 || ratedAreas(checkIn).length > 0 || checkIn.explorations.some((e) => e.causes.length || e.chat.length > 1);
