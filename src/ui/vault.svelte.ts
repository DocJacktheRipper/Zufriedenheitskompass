import { parseSavedSplit, removeEntry, splitSaved, upsertEntry, type SavedEntry } from '../core/saved';
import type { CheckIn } from '../core/types';
import { newKey, open, parseVaultFile, seal, type VaultKey } from '../core/vault';
import { disableBiometric, enableBiometric } from './biometric.svelte';
import { legacyApiKey, settings } from './settings.svelte';

/**
 * Alles Gespeicherte liegt verschlüsselt im Browser (bzw. in der App). Entschlüsselt
 * ist es nur, solange die App offen und entsperrt ist; nach einiger Zeit im
 * Hintergrund sperrt sie sich wieder.
 */
const VAULT_KEY = 'kompass.vault';
/** Frühere, unverschlüsselte Ablage; wird beim Festlegen des Passworts übernommen und gelöscht. */
const LEGACY_KEY = 'kompass.saved';
const AUTO_LOCK_MS = 5 * 60 * 1000;
/** Gesetzt, wenn die Person beim Start „Ohne Speichern weiter“ gewählt hat: dann nicht bei jedem Start fragen. */
const SKIP_SETUP_KEY = 'kompass.skipSetup';

interface Content {
  entries: SavedEntry[];
  /** Mistral-Schlüssel, falls „merken“ angekreuzt ist */
  apiKey: string;
  /** Schlüssel der eigenen API, ebenso */
  customKey?: string;
}

/** unsupported: Es gibt gespeicherte Daten, die diese Version nicht lesen kann (z. B. aus einer neueren App). */
type Status = 'none' | 'locked' | 'open' | 'unsupported';

const legacySplit = parseSavedSplit(localStorage.getItem(LEGACY_KEY));
const legacy = legacySplit.entries;

function initialStatus(): Status {
  const raw = localStorage.getItem(VAULT_KEY);
  if (parseVaultFile(raw)) return 'locked';
  // Nie einfach „kein Tresor“ annehmen, wenn etwas da ist: sonst würde ein neues Passwort es überschreiben.
  return raw ? 'unsupported' : 'none';
}

export const vault = $state({
  status: initialStatus(),
  /** Einträge, die diese Version nicht anzeigen kann (bleiben gespeichert) */
  hidden: 0,
  /** Solange kein Passwort existiert, nur alte unverschlüsselte Einträge (zum Übernehmen). */
  entries: legacy as SavedEntry[],
  /** Bittet die Oberfläche um Passwort: festlegen oder entsperren. */
  request: null as null | 'create' | 'unlock',
  /** Alte, unverschlüsselte Daten vorhanden, die noch übernommen werden müssen. */
  legacy: legacy.length > 0 || Boolean(legacyApiKey),
});

let key: VaultKey | null = null;
let apiKey = '';
let customKey = '';
/**
 * Was diese Version nicht versteht, aber nicht verlieren darf: Einträge aus neueren
 * Versionen (bzw. beschädigte) und unbekannte Felder des Tresorinhalts.
 */
let foreign: unknown[] = legacySplit.foreign;
let extra: Record<string, unknown> = {};
/** Nur solange entsperrt: damit sich der Fingerabdruck auch später noch einrichten lässt. */
let password = '';
let answer: ((ok: boolean) => void) | null = null;

async function persist() {
  if (!key) throw new Error('Tresor ist gesperrt.');
  const entries = [...($state.snapshot(vault.entries) as SavedEntry[]), ...(foreign as SavedEntry[])];
  const content: Content = { ...extra, entries, apiKey, customKey };
  localStorage.setItem(VAULT_KEY, JSON.stringify(await seal(key, content)));
}

function finish(ok: boolean) {
  vault.request = null;
  answer?.(ok);
  answer = null;
}

/** Legt das Passwort fest und übernimmt dabei alte, unverschlüsselte Daten. */
export async function createVault(newPassword: string) {
  if (vault.status === 'unsupported') throw new Error('Vorhandene Daten würden überschrieben.');
  key = await newKey(newPassword);
  password = newPassword;
  apiKey = settings.remember ? settings.apiKey || legacyApiKey : '';
  customKey = settings.remember ? settings.customKey : '';
  vault.status = 'open';
  await persist();
  localStorage.removeItem(LEGACY_KEY);
  localStorage.removeItem(SKIP_SETUP_KEY);
  vault.legacy = false;
  finish(true);
}

/** Wirft WrongPasswordError bei falschem Passwort. */
export async function unlockVault(given: string) {
  const file = parseVaultFile(localStorage.getItem(VAULT_KEY));
  if (!file) return;
  const result = await open<Content>(file, given);
  // Bekannte Felder werden unten gelesen, alles Unbekannte bleibt beim Speichern erhalten.
  const { entries, apiKey: _apiKey, customKey: _customKey, ...rest } = result.content;
  const split = splitSaved(entries);
  foreign = split.foreign;
  vault.hidden = foreign.length;
  extra = rest;
  key = result.vaultKey;
  password = given;
  apiKey = result.content.apiKey ?? '';
  customKey = result.content.customKey ?? '';
  vault.entries = split.entries;
  vault.status = 'open';
  if (settings.remember && apiKey) settings.apiKey = apiKey;
  if (settings.remember && customKey) settings.customKey = customKey;
  finish(true);
}

export function lockVault() {
  if (vault.status !== 'open') return;
  key = null;
  password = '';
  foreign = [];
  extra = {};
  vault.entries = [];
  vault.status = 'locked';
  // Ein gemerkter Schlüssel ist nur entsperrt im Speicher.
  if (settings.remember) settings.apiKey = settings.customKey = '';
  apiKey = customKey = '';
}

export function cancelRequest() {
  finish(false);
}

/** Passwort vergessen: Alles Gespeicherte endgültig löschen. */
export function resetVault() {
  localStorage.removeItem(VAULT_KEY);
  localStorage.removeItem(LEGACY_KEY);
  void disableBiometric();
  foreign = [];
  extra = {};
  key = null;
  password = '';
  apiKey = customKey = '';
  vault.entries = [];
  vault.status = 'none';
  vault.legacy = false;
  if (settings.remember) settings.apiKey = settings.customKey = '';
  finish(false);
}

/** Fingerabdruck für den offenen Tresor einrichten (Android fragt dabei nach dem Finger). */
export async function enableBiometricUnlock(): Promise<boolean> {
  if (vault.status !== 'open' || !password) return false;
  return enableBiometric(password);
}

/** Sorgt dafür, dass der Tresor offen ist; fragt dafür nötigenfalls nach dem Passwort. */
export function ensureOpen(): Promise<boolean> {
  if (vault.status === 'open') return Promise.resolve(true);
  if (vault.status === 'unsupported') return Promise.resolve(false);
  answer?.(false);
  vault.request = vault.status === 'none' ? 'create' : 'unlock';
  return new Promise((resolve) => (answer = resolve));
}

export async function saveCheckIn(checkIn: CheckIn): Promise<SavedEntry | null> {
  if (!(await ensureOpen())) return null;
  const entry: SavedEntry = { id: checkIn.id, savedAt: new Date().toISOString(), checkIn };
  vault.entries = upsertEntry(vault.entries, entry);
  await persist();
  return entry;
}

export async function deleteSaved(id: string) {
  if (!(await ensureOpen())) return;
  vault.entries = removeEntry(vault.entries, id);
  await persist();
}

/** Merkt sich die Schlüssel (Mistral, eigene API) verschlüsselt; leer: vergessen. */
export async function rememberApiKeys(keys: { apiKey: string; customKey: string }) {
  if (keys.apiKey === apiKey && keys.customKey === customKey) return;
  if (!keys.apiKey && !keys.customKey) {
    apiKey = customKey = '';
    if (vault.status === 'open') await persist();
    return;
  }
  if (!(await ensureOpen())) return;
  apiKey = keys.apiKey;
  customKey = keys.customKey;
  await persist();
}

/** Sperrt die App, wenn sie länger im Hintergrund war. */
export function startAutoLock() {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > AUTO_LOCK_MS) lockVault();
  });
}

/** Beim Start: alte Klartext-Daten sofort verschlüsseln lassen. */
export function askForMigration() {
  if (vault.status === 'none' && vault.legacy) void ensureOpen();
}

/**
 * Beim Start: entsperren, oder beim ersten Mal ein Passwort festlegen, damit jeder
 * Check-in gleich gespeichert wird und ein Verlauf entsteht. Beides ist überspringbar.
 */
export async function askAtStart() {
  if (vault.status === 'locked') return void ensureOpen();
  if (vault.status === 'none' && !localStorage.getItem(SKIP_SETUP_KEY)) {
    const ok = await ensureOpen();
    if (!ok && vault.status === 'none') localStorage.setItem(SKIP_SETUP_KEY, '1');
  }
}
