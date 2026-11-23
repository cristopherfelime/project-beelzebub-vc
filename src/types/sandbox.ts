export type TrackId =
  | 'de'
  | 'mlops'
  | 'rust-go'
  | 'scala-spark'
  | 'chaos'
  | 'refresh';

export interface LabMeta {
  id: TrackId;
  title: string;
  subtitle: string;
  shortcut: string;
  accent: string;
}

export interface ChaosDrillOption {
  id: string;
  label: string;
  explanation: string;
}

export interface ChaosDrill {
  id: string;
  track: 'de' | 'mlops' | 'genai' | 'rust' | 'go' | 'scala' | 'vm';
  severity: 'critical' | 'important' | 'subtle';
  title: string;
  symptom: string;
  artifactTitle: string;
  artifactCode: string;
  question: string;
  options: ChaosDrillOption[];
  correctOptionId: string;
  rootCause: string;
  preventionRule: string;
}

export type FlashcardTag = 'de' | 'mlops' | 'genai' | 'rust' | 'go' | 'scala' | 'theory';

export interface Flashcard {
  id: string;
  tag: FlashcardTag;
  prompt: string;
  hint: string;
  answer: string;
  pitfall: string;
}

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface CardReviewState {
  cardId: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: number;
  lastRating?: ReviewRating;
}

export interface SolvedDrillRecord {
  attempts: number;
  solvedAt: number;
}

export interface ProgressSnapshot {
  version: 1;
  completedActivities: string[];
  solvedDrills: Record<string, SolvedDrillRecord>;
  cardReviews: Record<string, CardReviewState>;
  updatedAt: number;
}
