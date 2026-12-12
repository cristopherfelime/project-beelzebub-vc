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

export type SprintOutcome = 'incomplete' | 'needs_practice' | 'practice_target_met';

export type SqlAttemptOutcomeKind =
  | 'correct'
  | 'incorrect'
  | 'unsupported_dialect'
  | 'invalid_query'
  | 'timeout'
  | 'runtime_unavailable';

export interface SqlAttemptOutcomeSummary {
  challengeId: string;
  outcome: SqlAttemptOutcomeKind;
  diagnosticCategory: string;
}

export interface InterviewAttemptSectionSummary {
  drills: { passed: number; total: number };
  sql: {
    passed: number;
    total: number;
    verified: number;
    outcomes: SqlAttemptOutcomeSummary[];
  };
  design: {
    passed: number;
    total: number;
    scorePct: number;
    rubricCoverageOnly: true;
  };
  flashcards: {
    passed: number;
    total: number;
    selfRated: true;
  };
}

export interface InterviewAttemptRecord {
  takenAt: number;
  durationSec: number;
  scorePct: number;
  rawScorePct?: number;
  drillsPassed: number;
  sqlPassed: number;
  designPassed: number;
  cardsReviewed: number;
  /** Present on execution-graded v2 sprint records; absent on legacy records. */
  attemptId?: string;
  scoringVersion?: 'v2-exec-sql';
  fixtureVersion?: string;
  outcome?: SprintOutcome;
  reasonCodes?: string[];
  sectionSummary?: InterviewAttemptSectionSummary;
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

export type CapstoneGraderType =
  | 'human-offline'
  | 'ai-assisted'
  | 'self-review'
  | 'legacy';

export type CapstoneReviewStatus =
  | 'reviewed'
  | 'pending-review'
  | 'legacy-unverified';

export type CapstoneVerifyMode =
  | 'solo'
  | 'collab-1'
  | 'collab-2'
  | 'collab-local'
  | 'collab-github';

export interface CapstoneRubricCoverageEntry {
  criterionId: string;
  maxScore: number;
  automatedChecks: string[];
  automatedPassed: boolean;
  reviewerRequired: boolean;
  essential: boolean;
  maxAchievableScore: number;
}

export interface CapstoneVerifyReportSummary {
  schemaVersion: 'beelzebub.verify_report.v2';
  rubricVersion: string;
  capstoneId: string;
  mode: CapstoneVerifyMode;
  verificationRunId: string;
  verifiedPassed: boolean;
  conformancePassed: boolean;
  essentialChecksSkipped: boolean;
  dirtyWorkingTree: boolean;
  passingScore: number;
  maxScore: number;
  maxAchievableScore: number;
  gitAuditPassed: boolean;
  gitAuditDigest: string;
  submissionDigest: string;
  testsPassed: boolean;
  failedChecks: string[];
  rubricCoverage: CapstoneRubricCoverageEntry[];
  verifiedAt: number;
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
  /** Additive B2 pairing & provenance metadata (absent on legacy standalone grades). */
  graderType?: CapstoneGraderType;
  reviewStatus?: CapstoneReviewStatus;
  rubricVersion?: string;
  verificationRunId?: string;
  gitAuditDigest?: string;
  submissionDigest?: string;
  verifiedByVerifier?: boolean;
  maxAchievableScore?: number;
  conformancePassed?: boolean;
  provisional?: false;
}

export type EvidenceSource =
  | 'kata-cli'
  | 'incident-cli'
  | 'capstone-verifier'
  | 'browser-sql'
  | 'graduation-exam'
  | 'local-lab-cli'
  | 'portfolio-packet';

export type EvidenceReviewedByType =
  | 'automated'
  | 'self-review'
  | 'human-offline'
  | 'ai-assisted'
  | 'pending';

export type EvidenceStatus =
  | 'passed'
  | 'failed'
  | 'pending-review'
  | 'incomplete_starter'
  | 'stale';

export type EvidenceExecutionMode =
  | 'browser-sim'
  | 'local-cli'
  | 'local-service'
  | 'offline-fixture'
  | 'cloud-optional';

export interface EvidenceCheckSummary {
  checkId: string;
  label: string;
  points: number;
  maxPoints: number;
  critical: boolean;
  passed: boolean;
  anchorNote?: string;
}

export interface EvidenceRecord {
  schemaVersion: string;
  policyVersion: string;
  taskId: string;
  roleId: RoleTrackId;
  attemptId: string;
  source: EvidenceSource;
  target: string;
  fixtureVersion: string;
  submissionDigest: string;
  baselineDigest?: string;
  releaseDigest?: string;
  status: EvidenceStatus;
  checks: EvidenceCheckSummary[];
  reviewedByType: EvidenceReviewedByType;
  completedAt: number;
  assisted?: boolean;
  executionMode?: EvidenceExecutionMode;
}

export type GraduationExamSectionId =
  | 'sql'
  | 'python'
  | 'maintenance'
  | 'design'
  | 'change_request';

export type GraduationExamTimingMode = 'timed' | 'untimed-practice';

export type GraduationExamSectionStatus =
  | 'not_started'
  | 'in_progress'
  | 'passed'
  | 'failed'
  | 'pending_review';

export interface GraduationExamSectionResult {
  sectionId: GraduationExamSectionId;
  variantId: string;
  fixtureVersion: string;
  status: GraduationExamSectionStatus;
  score: number;
  maxScore: 20;
  criticalPassed: boolean;
  checks: EvidenceCheckSummary[];
  submissionDigest: string;
  elapsedSec: number;
  suggestedLimitSec: number;
  timedOut: boolean;
  reviewedByType: EvidenceReviewedByType;
  reviewRationale?: string;
  completedAt?: number;
}

export interface GraduationExamAttemptRecord {
  attemptId: string;
  roleId: RoleTrackId;
  seed: number;
  policyVersion: string;
  fixtureVersion: string;
  timingMode: GraduationExamTimingMode;
  accommodationsNote?: string;
  assisted: boolean;
  independentDeclared: boolean;
  status: 'in_progress' | 'paused' | 'pending_review' | 'passed' | 'failed';
  totalScore: number;
  maxScore: 100;
  sections: Record<GraduationExamSectionId, GraduationExamSectionResult>;
  startedAt: number;
  pausedAt?: number;
  completedAt?: number;
  sampledSpecialties?: RoleTrackId[];
}

export interface ProgressSnapshot {
  version: 2;
  completedActivities: string[];
  solvedDrills: Record<string, SolvedDrillRecord>;
  cardReviews: Record<string, CardReviewState>;
  completedChapters: string[];
  quizScores: Record<string, ChapterQuizRecord>;
  capstoneGrades: Record<string, CapstoneGradeRecord>;
  capstoneVerifyReports?: Record<string, CapstoneVerifyReportSummary>;
  capstoneGradeHistory?: CapstoneGradeRecord[];
  evidenceRecords?: EvidenceRecord[];
  graduationExamAttempts?: GraduationExamAttemptRecord[];
  activeGraduationExam?: GraduationExamAttemptRecord;
  completedSupplementalLessons?: string[];
  lastSupplementalLessonId?: string;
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
