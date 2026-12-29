import { demoProvider } from '../providers/demo';
import type { MistralConfig } from '../providers/mistral/client';
import {
  createMistralProvider,
  CUSTOM_DEFAULT_SPEECH_MODEL,
  MISTRAL_DEFAULT_CHAT_MODEL,
  MISTRAL_DEFAULT_MODEL,
  MISTRAL_DEFAULT_SPEECH_MODEL,
} from '../providers/mistral';
import type { Provider } from '../providers/types';

export type Region = 'eu' | 'global';

/** Spracheingabe im Gespräch: aus (Standard), über die Spracherkennung des Browsers oder über die eingestellte API. */
export type Speech = 'off' | 'browser' | 'api';

interface Stored {
  provider: 'demo' | 'mistral' | 'custom';
  apiKey: string;
  remember: boolean;
  region: Region;
  model: string;
  chatModel: string;
  /** Eigene, OpenAI-kompatible Schnittstelle: Adresse bis einschließlich /v1 */
  customUrl: string;
  /** Schlüssel dafür; wie apiKey nur im Speicher bzw. verschlüsselt im Tresor */
  customKey: string;
  customModel: string;
  customChatModel: string;
  speech: Speech;
  /** Leer: Standardmodell des Anbieters (Voxtral bei Mistral, sonst whisper-1) */
  speechModel: string;
}

const STORAGE_KEY = 'kompass.settings';

function load(): Stored | null {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Stored | null;
  } catch {
    return null;
  }
}

const saved = load();

/** Früher unverschlüsselt gemerkter Schlüssel; wird beim Festlegen des Passworts in den Tresor übernommen. */
export const legacyApiKey = saved?.remember ? (saved.apiKey ?? '') : '';

export const settings = $state<Stored>({
  provider: saved?.provider ?? 'demo',
  // Ein gemerkter Schlüssel liegt verschlüsselt im Tresor und kommt erst beim Entsperren hierher.
  apiKey: '',
  remember: saved?.remember ?? false,
  region: saved?.region ?? 'eu',
  model: saved?.model || MISTRAL_DEFAULT_MODEL,
  chatModel: saved?.chatModel || MISTRAL_DEFAULT_CHAT_MODEL,
  customUrl: saved?.customUrl ?? '',
  customKey: '',
  customModel: saved?.customModel ?? '',
  customChatModel: saved?.customChatModel ?? '',
  speech: saved?.speech ?? 'off',
  speechModel: saved?.speechModel ?? '',
});

/** Nur im Entwicklungsserver: Schlüssel aus .env, bleibt auf dem Server. */
export const devKey = $state({ available: false });

export function saveSettings() {
  // Der Schlüssel steht hier nie: Gemerkt wird er verschlüsselt im Tresor (siehe vault.svelte.ts).
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, apiKey: '', customKey: '' }));
}

export async function detectDevKey() {
  if (!import.meta.env.DEV) return;
  try {
    const response = await fetch('/api/mistral/status');
    devKey.available = response.ok && ((await response.json()) as { configured?: boolean }).configured === true;
  } catch {
    devKey.available = false;
  }
  // Erster Start im Entwicklungsserver mit Schlüssel: gleich mit KI.
  if (devKey.available && !saved) settings.provider = 'mistral';
}

export const mistralReady = () => Boolean(settings.apiKey.trim() || devKey.available);

/** Eigene API: Adresse und Modell genügen (lokale Server brauchen oft keinen Schlüssel). */
export const customReady = () => Boolean(settings.customUrl.trim() && settings.customModel.trim());

/** Anzeigename einer eigenen API: ihr Hostname */
export function customName() {
  try {
    return new URL(settings.customUrl.trim()).hostname || 'Eigene API';
  } catch {
    return 'Eigene API';
  }
}

function mistralConfig(): MistralConfig {
  const key = settings.apiKey.trim();
  return {
    name: 'Mistral',
    apiKey: key,
    baseUrl: key ? `https://api${settings.region === 'eu' ? '.eu' : ''}.mistral.ai/v1` : `/api/mistral/${settings.region}/v1`,
    model: settings.model.trim() || MISTRAL_DEFAULT_MODEL,
    chatModel: settings.chatModel.trim() || MISTRAL_DEFAULT_CHAT_MODEL,
  };
}

function customConfig(): MistralConfig {
  return {
    name: customName(),
    apiKey: settings.customKey.trim(),
    baseUrl: settings.customUrl.trim(),
    model: settings.customModel.trim(),
    chatModel: settings.customChatModel.trim() || settings.customModel.trim(),
  };
}

export function currentProvider(): Provider {
  if (settings.provider === 'mistral' && mistralReady()) return createMistralProvider(mistralConfig());
  if (settings.provider === 'custom' && customReady()) return createMistralProvider(customConfig(), 'custom');
  return demoProvider;
}

/** Wohin Sprachaufnahmen gehen, wenn die Spracheingabe über die API läuft; null: geht gerade nicht. */
export function speechApi(): { config: MistralConfig; model: string } | null {
  const own = settings.speechModel.trim();
  if (settings.provider === 'mistral' && mistralReady()) return { config: mistralConfig(), model: own || MISTRAL_DEFAULT_SPEECH_MODEL };
  if (settings.provider === 'custom' && customReady()) return { config: customConfig(), model: own || CUSTOM_DEFAULT_SPEECH_MODEL };
  return null;
}
