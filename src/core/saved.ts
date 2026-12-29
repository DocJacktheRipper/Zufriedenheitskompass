import type { CheckIn } from './types';

/** Ein gespeicherter Check-in. */
export interface SavedEntry {
  id: string;
  /** ISO-Zeitpunkt des letzten Speicherns */
  savedAt: string;
  checkIn: CheckIn;
}

function isEntry(value: unknown): value is SavedEntry {
  const e = value as SavedEntry;
  return (
    typeof e?.id === 'string' &&
    typeof e.savedAt === 'string' &&
    e.checkIn?.version === 1 &&
    Array.isArray(e.checkIn.emotions) &&
    typeof e.checkIn.needs === 'object' &&
    Array.isArray(e.checkIn.explorations)
  );
}

/** Liest gespeicherte Einträge; Kaputtes wird übersprungen statt alles zu verlieren. */
export function parseSaved(raw: string | null): SavedEntry[] {
  try {
    const data: unknown = JSON.parse(raw ?? '[]');
    return Array.isArray(data) ? data.filter(isEntry) : [];
  } catch {
    return [];
  }
}

/** Neu oder aktualisiert; der neueste Check-in steht oben. */
export function upsertEntry(list: SavedEntry[], entry: SavedEntry): SavedEntry[] {
  return [entry, ...list.filter((e) => e.id !== entry.id)].sort((a, b) => b.checkIn.createdAt.localeCompare(a.checkIn.createdAt));
}

export function removeEntry(list: SavedEntry[], id: string): SavedEntry[] {
  return list.filter((e) => e.id !== id);
}
