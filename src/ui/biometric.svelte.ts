import { Capacitor } from '@capacitor/core';
import { AccessControl, BiometricAuthError, NativeBiometric } from '@capgo/capacitor-native-biometric';

/**
 * Entsperren per Fingerabdruck (nur in der Android-App).
 *
 * Das Passwort liegt dafür im Android-Keystore, verschlüsselt mit einem Schlüssel, den das
 * System nur nach erfolgreichem Fingerabdruck herausgibt. Kommt ein neuer Fingerabdruck
 * hinzu, macht Android diesen Schlüssel ungültig (BIOMETRY_CURRENT_SET): dann muss das
 * Passwort einmal neu eingegeben werden.
 */
const DATA_KEY = 'kompass.vaultPassword';
/** Merker, damit der Sperrbildschirm ohne Rückfrage beim System weiß, ob er fragen soll. */
const FLAG_KEY = 'kompass.biometric';

export const biometric = $state({
  /** Gerät hat einen eingerichteten Fingerabdruck (o. Ä.) und die App läuft nativ. */
  available: false,
  enabled: localStorage.getItem(FLAG_KEY) === '1',
});

export async function detectBiometric() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const result = await NativeBiometric.isAvailable({ useFallback: false });
    biometric.available = result.isAvailable;
  } catch {
    biometric.available = false;
  }
  if (!biometric.available && biometric.enabled) await disableBiometric();
}

function setEnabled(value: boolean) {
  biometric.enabled = value;
  if (value) localStorage.setItem(FLAG_KEY, '1');
  else localStorage.removeItem(FLAG_KEY);
}

/** Legt das Passwort fingerabdruckgeschützt ab. Android fragt dabei einmal nach dem Finger. */
export async function enableBiometric(password: string): Promise<boolean> {
  if (!biometric.available) return false;
  try {
    await NativeBiometric.setData({
      key: DATA_KEY,
      value: password,
      accessControl: AccessControl.BIOMETRY_CURRENT_SET,
      title: 'Fingerabdruck einrichten',
      negativeButtonText: 'Abbrechen',
      maxAttempts: 5,
    });
    setEnabled(true);
    return true;
  } catch {
    return false;
  }
}

export async function disableBiometric() {
  setEnabled(false);
  try {
    await NativeBiometric.deleteData({ key: DATA_KEY });
  } catch {
    // war nichts gespeichert
  }
}

export type BiometricResult =
  | { ok: true; password: string }
  | { ok: false; reason: 'cancel' | 'invalid' | 'failed' };

/** Fragt nach dem Fingerabdruck und gibt das gespeicherte Passwort zurück. */
export async function unlockWithBiometric(): Promise<BiometricResult> {
  try {
    const { value } = await NativeBiometric.getSecureData({
      key: DATA_KEY,
      title: 'Kompass entsperren',
      subtitle: 'Mit Fingerabdruck bestätigen',
      negativeButtonText: 'Passwort eingeben',
      maxAttempts: 5,
    });
    return { ok: true, password: value };
  } catch (e) {
    const code = Number((e as { code?: string | number }).code);
    if (code === BiometricAuthError.NO_PROTECTED_CREDENTIALS_FOUND) {
      // Fingerabdrücke wurden geändert: gespeichertes Passwort ist nicht mehr lesbar.
      await disableBiometric();
      return { ok: false, reason: 'invalid' };
    }
    if (code === BiometricAuthError.USER_CANCEL || code === BiometricAuthError.SYSTEM_CANCEL || code === BiometricAuthError.USER_FALLBACK)
      return { ok: false, reason: 'cancel' };
    return { ok: false, reason: 'failed' };
  }
}
