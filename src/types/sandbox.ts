export type TrackId =
  | 'de'
  | 'mlops'
  | 'rust-go'
  | 'scala-spark'
  | 'git-cloud'
  | 'chaos'
  | 'refresh';

export type AppMode = 'academy' | 'sandbox';

export type RoleTrackId =
  | 'full-staff'
  | 'data-engineer'
  | 'mlops'
  | 'applied-genai'
  | 'platform-sre';

export type GcpBudgetMode = 'gdp-10-monthly' | 'trial-300-onetime';

export interface DiagnosticResultRecord {
  takenAt: number;
  totalCorrect: number;
  totalQuestions: number;
  actScores: Record<string, { correct: number; total: number }>;
  recommendedChapters: string[];
}

export interface InterviewAttemptRecord {
  takenAt: number;
  durationSec: number;
  scorePct: number;
  drillsPassed: number;
  sqlPassed: number;
  designPassed: number;
  cardsReviewed: number;
}

export interface CloudLabAuditRecord {
  labId: string;
  projectId: string;
  zeroBillableIdle: boolean;
  auditedAt: number;
  auditDigest: string;
  violationsCount: number;
}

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
  track: 'de' | 'mlops' | 'genai' | 'rust' | 'go' | 'scala' | 'vm' | 'git' | 'gcp' | 'k8s';
  severity: 'critical' | 'important' | 'subtle';
  title: string;
  symptom: string;
  artifactTitle: string;
  artifactCode: string;
  question: string;
  options: ChaosDrillOption[];
  correctOptionId: string;
  diagnosticKeywords?: string[];
  rootCause: string;
  preventionRule: string;
}

export type FlashcardTag =
  | 'de'
  | 'mlops'
  | 'genai'
  | 'rust'
  | 'go'
  | 'scala'
  | 'theory'
  | 'git'
  | 'gcp'
  | 'k8s';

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

export interface ChapterQuizRecord {
  score: number;
  total: number;
  passedAt: number;
}

export interface CapstoneRubricScore {
  criterionId: string;
  label: string;
  score: number;
  maxScore: number;
  passed: boolean;
  notes: string;
}

export interface CapstoneGradeRecord {
  capstoneId: string;
  mode: 'solo' | 'collab-local' | 'collab-github';
  graderAgent: string;
  totalScore: number;
  maxScore: number;
  passed: boolean;
  summary: string;
  rubricScores: CapstoneRubricScore[];
  gitHygieneNotes: string[];
  revisionRequests: string[];
  gradedAt: number;
}

export interface ProgressSnapshot {
  version: 2;
  completedActivities: string[];
  solvedDrills: Record<string, SolvedDrillRecord>;
  cardReviews: Record<string, CardReviewState>;
  completedChapters: string[];
  quizScores: Record<string, ChapterQuizRecord>;
  capstoneGrades: Record<string, CapstoneGradeRecord>;
  unlockAllCards: boolean;
  frugalLabProfile?: boolean;
  activeRoleTrack?: RoleTrackId;
  gcpBudgetMode?: GcpBudgetMode;
  diagnosticResult?: DiagnosticResultRecord;
  interviewHistory?: InterviewAttemptRecord[];
  cloudLabAudits?: Record<string, CloudLabAuditRecord>;
  lastChapterId?: string;
  updatedAt: number;
}
