/**
 * Verschlüsselter Tresor für alles, was die App dauerhaft speichert.
 *
 * Aus dem Passwort wird mit PBKDF2-SHA-256 ein AES-GCM-Schlüssel (256 Bit) berechnet.
 * Der Schlüssel lebt nur im Arbeitsspeicher, solange die App entsperrt ist; gespeichert
 * werden nur Salt, Iterationen, IV und der verschlüsselte Inhalt. AES-GCM erkennt dabei
 * auch ein falsches Passwort (die Prüfsumme passt dann nicht).
 */

export interface VaultFile {
  v: 1;
  /** Base64 */
  salt: string;
  iterations: number;
  /** Base64, für jedes Speichern neu */
  iv: string;
  /** Base64, verschlüsselter JSON-Inhalt */
  data: string;
}

/** OWASP-Empfehlung für PBKDF2-SHA-256 (Stand 2023). */
export const DEFAULT_ITERATIONS = 600_000;
/** Wie lang das Passwort ist, entscheidet die Person selbst; leer geht nicht. */
export const MIN_PASSWORD_LENGTH = 1;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export class WrongPasswordError extends Error {
  constructor() {
    super('Falsches Passwort.');
  }
}

export interface VaultKey {
  key: CryptoKey;
  salt: Uint8Array;
  iterations: number;
}

export async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<VaultKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    // Nicht exportierbar: Der Schlüssel lässt sich auch aus dem Speicher der Seite nicht auslesen.
    false,
    ['encrypt', 'decrypt'],
  );
  return { key, salt, iterations };
}

export function newKey(password: string, iterations = DEFAULT_ITERATIONS) {
  return deriveKey(password, crypto.getRandomValues(new Uint8Array(16)), iterations);
}

export async function seal(vaultKey: VaultKey, content: unknown): Promise<VaultFile> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vaultKey.key, encoder.encode(JSON.stringify(content)));
  return { v: 1, salt: toBase64(vaultKey.salt), iterations: vaultKey.iterations, iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** Entschlüsselt mit einem Passwort; liefert auch den Schlüssel für späteres Speichern. */
export async function open<T>(file: VaultFile, password: string): Promise<{ vaultKey: VaultKey; content: T }> {
  const vaultKey = await deriveKey(password, fromBase64(file.salt), file.iterations);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(file.iv) as BufferSource }, vaultKey.key, fromBase64(file.data) as BufferSource);
    return { vaultKey, content: JSON.parse(decoder.decode(plain)) as T };
  } catch {
    throw new WrongPasswordError();
  }
}

export function parseVaultFile(raw: string | null): VaultFile | null {
  try {
    const f = JSON.parse(raw ?? 'null') as VaultFile | null;
    return f?.v === 1 && typeof f.salt === 'string' && typeof f.iv === 'string' && typeof f.data === 'string' && f.iterations > 0
      ? f
      : null;
  } catch {
    return null;
  }
}
