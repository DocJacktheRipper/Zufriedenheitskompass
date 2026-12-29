import type { CheckIn } from './types';

/** Datenformat eines Check-ins, das diese App-Version versteht. */
export const CHECKIN_VERSION = 1;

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
    e.checkIn?.version === CHECKIN_VERSION &&
    Array.isArray(e.checkIn.emotions) &&
    typeof e.checkIn.needs === 'object' &&
    Array.isArray(e.checkIn.explorations)
  );
}

/**
 * Teilt gespeicherte Einträge auf: was diese Version versteht, und alles andere
 * (aus einer neueren App-Version oder beschädigt). Das andere wird nicht angezeigt,
 * aber unverändert mitgespeichert, damit es beim nächsten Speichern nicht verloren geht.
 */
export function splitSaved(data: unknown): { entries: SavedEntry[]; foreign: unknown[] } {
  const list = Array.isArray(data) ? data : [];
  return { entries: list.filter(isEntry), foreign: list.filter((item) => !isEntry(item)) };
}

/** Liest gespeicherte Einträge, die diese Version versteht (siehe splitSaved). */
export function parseSaved(raw: string | null): SavedEntry[] {
  return parseSavedSplit(raw).entries;
}

export function parseSavedSplit(raw: string | null): { entries: SavedEntry[]; foreign: unknown[] } {
  try {
    return splitSaved(JSON.parse(raw ?? '[]'));
  } catch {
    return { entries: [], foreign: [] };
  }
}

/** Neu oder aktualisiert; der neueste Check-in steht oben. */
export function upsertEntry(list: SavedEntry[], entry: SavedEntry): SavedEntry[] {
  return [entry, ...list.filter((e) => e.id !== entry.id)].sort((a, b) => b.checkIn.createdAt.localeCompare(a.checkIn.createdAt));
}

export function removeEntry(list: SavedEntry[], id: string): SavedEntry[] {
  return list.filter((e) => e.id !== id);
}
