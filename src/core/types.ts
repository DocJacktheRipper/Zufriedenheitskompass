// Das Datenmodell eines Check-ins. Reines JSON ohne UI-Bezug: So lässt es sich
// unverändert speichern, exportieren und später über viele Personen auswerten.

import type { DomainId } from './domains';
import type { AreaId } from './needs';

/** Skala für alle Regler. */
export const SCALE_MIN = 1;
export const SCALE_MAX = 10;

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface EmotionRating {
  /** id aus EMOTIONS oder `own:<Text>` für ein eigenes Gefühl */
  id: string;
  /** 1–10: Wie stark? */
  intensity: number;
}

export interface Cause {
  id: string;
  label: string;
  domain: DomainId;
  /**
   * Woher der Grund kam: von der App/KI vorgeschlagen, selbst geschrieben oder aus
   * früheren Check-ins übernommen. Wichtig für die Auswertung, weil Vorschläge aus dem
   * eigenen Verlauf eher wieder gewählt werden.
   */
  origin: 'suggested' | 'own' | 'history';
  /** 1–10: Wie stark trägt das bei? */
  intensity: number;
}

/** Vertiefung eines Bedürfnisbereichs: Gespräch und die Gründe, die die Person festhält. */
export interface Exploration {
  areaId: AreaId;
  chat: ChatMessage[];
  causes: Cause[];
}

export interface CheckIn {
  version: 1;
  id: string;
  /** ISO-Zeitpunkt */
  createdAt: string;
  emotions: EmotionRating[];
  /** 1–10: Wie gut ist dieser Bereich gerade erfüllt? null = noch nicht eingeschätzt */
  needs: Record<AreaId, number | null>;
  explorations: Exploration[];
}
