import type { DomainId } from '../core/domains';
import { AREAS, type AreaId } from '../core/needs';
import type { CheckIn, ChatMessage } from '../core/types';

/** Alles, was ein Anbieter über die Vertiefung eines Bereichs wissen muss. */
export interface ExploreContext {
  checkIn: CheckIn;
  areaId: AreaId;
  chat: ChatMessage[];
  /** Schon vorgeschlagene oder festgehaltene Gründe: nicht wiederholen. */
  known: string[];
}

export interface SuggestedCause {
  label: string;
  domain: DomainId;
}

export interface CauseResult {
  causes: SuggestedCause[];
  /** true, wenn das Gesagte auf eine akute Krise hindeutet. Die App zeigt dann Hilfsangebote. */
  crisis: boolean;
}

/** Anschlussstelle für vorbereitete Beispiele, Mistral oder später andere Modelle. */
export interface Provider {
  id: string;
  name: string;
  /** Mögliche Gründe, warum der Bereich nicht gut erfüllt ist (0 bis count). */
  suggestCauses(context: ExploreContext, count: number, signal?: AbortSignal): Promise<CauseResult>;
  /** Antwort im Gespräch, Stück für Stück. */
  reply(context: ExploreContext, signal?: AbortSignal): AsyncIterable<string>;
  /** Ob der Anbieter freie Texte versteht (sonst Hinweis in der Oberfläche). */
  understandsText: boolean;
}

/** Fehler mit einer Meldung, die man so anzeigen kann. */
export class ProviderError extends Error {}

/** Erste Frage des Gesprächs, für alle Anbieter gleich: schnell und vorhersehbar. */
export function openingQuestion(areaId: AreaId, value: number | null) {
  const area = AREAS[areaId];
  const rating = value === null ? '' : `Du hast ${area.label} mit ${value} von 10 eingeschätzt. `;
  return `${rating}Was fehlt dir da gerade, oder was steht im Weg? Erzähl gern frei, oder tippe unten an, was passt.`;
}
