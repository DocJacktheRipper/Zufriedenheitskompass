// Gefühle für den Einstieg „Wie geht es dir gerade?“. Angenehme und unangenehme
// gemischt, damit die Liste nicht nur nach Problemen fragt. Eigene Auswahl für den
// Prototyp, angelehnt an gängige Gefühlslisten (z. B. Rosenberg, GFK).

export type Valence = 'pleasant' | 'unpleasant';

export interface Emotion {
  id: string;
  label: string;
  emoji: string;
  valence: Valence;
}

export const EMOTIONS: Emotion[] = [
  { id: 'happy', label: 'froh', emoji: '😊', valence: 'pleasant' },
  { id: 'content', label: 'zufrieden', emoji: '🙂', valence: 'pleasant' },
  { id: 'calm', label: 'gelassen', emoji: '😌', valence: 'pleasant' },
  { id: 'grateful', label: 'dankbar', emoji: '🙏', valence: 'pleasant' },
  { id: 'connected', label: 'verbunden', emoji: '🤝', valence: 'pleasant' },
  { id: 'hopeful', label: 'zuversichtlich', emoji: '🌱', valence: 'pleasant' },
  { id: 'energetic', label: 'voller Energie', emoji: '⚡', valence: 'pleasant' },
  { id: 'proud', label: 'stolz', emoji: '💪', valence: 'pleasant' },
  { id: 'curious', label: 'neugierig', emoji: '🧐', valence: 'pleasant' },
  { id: 'stressed', label: 'gestresst', emoji: '😖', valence: 'unpleasant' },
  { id: 'exhausted', label: 'erschöpft', emoji: '😩', valence: 'unpleasant' },
  { id: 'sad', label: 'traurig', emoji: '😢', valence: 'unpleasant' },
  { id: 'anxious', label: 'ängstlich', emoji: '😟', valence: 'unpleasant' },
  { id: 'angry', label: 'wütend', emoji: '😠', valence: 'unpleasant' },
  { id: 'frustrated', label: 'frustriert', emoji: '😤', valence: 'unpleasant' },
  { id: 'lonely', label: 'einsam', emoji: '😶', valence: 'unpleasant' },
  { id: 'insecure', label: 'unsicher', emoji: '😕', valence: 'unpleasant' },
  { id: 'overwhelmed', label: 'überfordert', emoji: '😫', valence: 'unpleasant' },
  { id: 'bored', label: 'gelangweilt', emoji: '😑', valence: 'unpleasant' },
];

export const findEmotion = (id: string) => EMOTIONS.find((e) => e.id === id);
