// Erinnerungen ans Ausfüllen: Uhrzeiten und Wochentage, ohne Oberfläche (testbar).

export interface ReminderSettings {
  enabled: boolean;
  /** Uhrzeiten als „HH:MM“ */
  times: string[];
  /** Wochentage nach ISO: 1 = Montag … 7 = Sonntag */
  days: number[];
}

export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
export const DAY_LABELS: Record<number, string> = { 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa', 7: 'So' };
export const MAX_TIMES = 6;

export const DEFAULT_REMINDERS: ReminderSettings = { enabled: false, times: ['20:00'], days: [...ALL_DAYS] };

export const PRESETS: { label: string; times: string[]; days: number[] }[] = [
  { label: 'Täglich abends', times: ['20:00'], days: ALL_DAYS },
  { label: 'Morgens und abends', times: ['08:00', '20:00'], days: ALL_DAYS },
  { label: 'Werktags mittags', times: ['12:30'], days: [1, 2, 3, 4, 5] },
  { label: 'Einmal pro Woche', times: ['18:00'], days: [7] },
];

export function parseTime(text: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour < 24 && minute < 60 ? { hour, minute } : null;
}

/** Gültige, sortierte, eindeutige Uhrzeiten und Wochentage. */
export function normalizeReminders(s: ReminderSettings): ReminderSettings {
  const times = [...new Set(s.times.map(parseTime).filter((t) => t !== null).map((t) => `${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`))]
    .sort()
    .slice(0, MAX_TIMES);
  const days = [...new Set(s.days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
  return { enabled: s.enabled, times, days };
}

/** ISO-Wochentag (1 = Montag) eines Datums. */
const isoDay = (date: Date) => ((date.getDay() + 6) % 7) + 1;

/** Nächster Erinnerungszeitpunkt nach `now` (Ortszeit), null wenn keiner eingestellt. */
export function nextReminder(settings: ReminderSettings, now = new Date()): Date | null {
  const s = normalizeReminders(settings);
  if (!s.enabled || !s.times.length || !s.days.length) return null;
  for (let offset = 0; offset <= 7; offset++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (!s.days.includes(isoDay(day))) continue;
    for (const time of s.times) {
      const { hour, minute } = parseTime(time)!;
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);
      if (at > now) return at;
    }
  }
  return null;
}

/**
 * Wiederkehrende Termine für die Android-App. Capacitor zählt Wochentage ab Sonntag = 1.
 * Sind alle Tage gewählt, genügt ein täglicher Termin je Uhrzeit (weekday fehlt).
 */
export function reminderSlots(settings: ReminderSettings): { hour: number; minute: number; weekday?: number }[] {
  const s = normalizeReminders(settings);
  if (!s.enabled) return [];
  const daily = s.days.length === 7;
  return s.times.flatMap((time) => {
    const { hour, minute } = parseTime(time)!;
    return daily ? [{ hour, minute }] : s.days.map((d) => ({ hour, minute, weekday: (d % 7) + 1 }));
  });
}

export function describeReminders(settings: ReminderSettings): string {
  const s = normalizeReminders(settings);
  if (!s.enabled || !s.times.length || !s.days.length) return 'Aus';
  const days =
    s.days.length === 7 ? 'täglich' : s.days.join() === '1,2,3,4,5' ? 'werktags' : s.days.map((d) => DAY_LABELS[d]).join(', ');
  return `${days} um ${s.times.join(' und ')} Uhr`;
}
