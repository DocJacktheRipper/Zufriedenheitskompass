import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { DEFAULT_REMINDERS, nextReminder, normalizeReminders, reminderSlots, type ReminderSettings } from '../core/reminders';

/**
 * Erinnerungen ans Ausfüllen. In der Android-App plant das System die Benachrichtigungen,
 * sie kommen also auch bei geschlossener App. Im Browser geht das nur, solange die Seite offen ist.
 */
const KEY = 'kompass.reminders';
const CHANNEL = 'checkin';
const TITLE = 'Wie geht es dir gerade?';
const BODY = 'Zeit für deinen Check-in. Dauert etwa fünf Minuten.';

export const isNative = Capacitor.isNativePlatform();

function load(): ReminderSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as ReminderSettings | null;
    return raw && Array.isArray(raw.times) && Array.isArray(raw.days) ? normalizeReminders(raw) : { ...DEFAULT_REMINDERS };
  } catch {
    return { ...DEFAULT_REMINDERS };
  }
}

export const reminders = $state<ReminderSettings>(load());

/** Nicht übernommene Änderungen verwerfen (Dialog geschlossen ohne „Übernehmen“). */
export function revertReminders() {
  Object.assign(reminders, load());
}

let onTap: () => void = () => {};
let webTimer: ReturnType<typeof setTimeout> | undefined;

/** Was passieren soll, wenn jemand auf die Benachrichtigung tippt. */
export function onReminderTap(callback: () => void) {
  onTap = callback;
  if (isNative) void LocalNotifications.addListener('localNotificationActionPerformed', () => onTap());
}

/** Speichert die Einstellung und plant die Erinnerungen neu. Liefert eine Meldung für die Oberfläche. */
export async function applyReminders(): Promise<string> {
  const settings = normalizeReminders($state.snapshot(reminders) as ReminderSettings);
  Object.assign(reminders, settings);
  localStorage.setItem(KEY, JSON.stringify(settings));
  return isNative ? scheduleNative(settings) : scheduleWeb(settings);
}

async function scheduleNative(settings: ReminderSettings): Promise<string> {
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  const slots = reminderSlots(settings);
  if (!slots.length) return '';

  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== 'granted') permission = await LocalNotifications.requestPermissions();
  if (permission.display !== 'granted') {
    return 'Benachrichtigungen sind für die App nicht erlaubt. Du kannst sie in den Android-Einstellungen zulassen.';
  }
  await LocalNotifications.createChannel({ id: CHANNEL, name: 'Erinnerungen', description: 'Erinnerung an den Check-in', importance: 4 });
  await LocalNotifications.schedule({
    notifications: slots.map((slot, i) => ({
      id: i + 1,
      title: TITLE,
      body: BODY,
      channelId: CHANNEL,
      schedule: { on: slot, allowWhileIdle: true },
    })),
  });
  return '';
}

async function scheduleWeb(settings: ReminderSettings): Promise<string> {
  clearTimeout(webTimer);
  if (!settings.enabled) return '';
  if (!('Notification' in window)) return 'Dieser Browser kann keine Benachrichtigungen anzeigen.';
  if (Notification.permission === 'default') await Notification.requestPermission();
  if (Notification.permission !== 'granted') return 'Benachrichtigungen sind im Browser nicht erlaubt.';
  const next = nextReminder(settings);
  if (next) {
    // Länger als gut 24 Tage kann setTimeout nicht warten; dann später erneut planen.
    const wait = Math.min(next.getTime() - Date.now(), 2 ** 31 - 1);
    webTimer = setTimeout(() => {
      if (Date.now() >= next.getTime() - 1000) {
        const n = new Notification(TITLE, { body: BODY, icon: './icon.svg' });
        n.onclick = () => {
          window.focus();
          onTap();
        };
      }
      void scheduleWeb(settings);
    }, wait);
  }
  // Der Hinweis, dass es im Browser nur bei offener Seite klappt, steht schon im Dialog.
  return '';
}
