import type {
  CapstoneGradeRecord,
  CapstoneGraderType,
  CapstoneReviewStatus,
  CapstoneRubricCoverageEntry,
  CapstoneRubricScore,
  CapstoneVerifyMode,
  CapstoneVerifyReportSummary,
  CardReviewState,
  ChapterQuizRecord,
  CloudLabAuditRecord,
  DiagnosticResultRecord,
  EvidenceCheckSummary,
  EvidenceExecutionMode,
  EvidenceRecord,
  EvidenceReviewedByType,
  EvidenceSource,
  EvidenceStatus,
  Flashcard,
  GcpBudgetMode,
  GraduationExamAttemptRecord,
  GraduationExamSectionId,
  GraduationExamSectionResult,
  GraduationExamSectionStatus,
  GraduationExamTimingMode,
  InterviewAttemptRecord,
  InterviewAttemptSectionSummary,
  ProgressSnapshot,
  ReviewRating,
  RoleTrackId,
  SolvedDrillRecord,
  SprintOutcome,
  SqlAttemptOutcomeKind,
  SqlAttemptOutcomeSummary,
} from '../types/sandbox';
import { validateExamChecks } from '../engines/examChecks';
import type { ParsedExamCliReport } from '../engines/graduationExamEngine';

export const STORAGE_KEY = 'beelzebub.sandbox.progress.v1';
export const MAX_CAPSTONE_GRADE_HISTORY = 50;
export const MAX_EVIDENCE_RECORDS = 200;
export const MAX_GRADUATION_EXAM_ATTEMPTS = 20;
export const MAX_PROGRESS_PAYLOAD_BYTES = 2_000_000;

const DAY_MS = 86_400_000;
const MIN_EASE_FACTOR = 1.3;
const DEFAULT_EASE_FACTOR = 2.5;
const VALID_RATINGS: readonly ReviewRating[] = ['again', 'hard', 'good', 'easy'];
const VALID_ROLE_TRACKS: readonly RoleTrackId[] = [
  'full-staff',
  'data-engineer',
  'mlops',
  'applied-genai',
  'platform-sre',
];
const VALID_GCP_BUDGET_MODES: readonly GcpBudgetMode[] = [
  'gdp-10-monthly',
  'trial-300-onetime',
];
const VALID_CAPSTONE_MODES: readonly CapstoneGradeRecord['mode'][] = [
  'solo',
  'collab-local',
  'collab-github',
];
const VALID_CAPSTONE_VERIFY_MODES: readonly CapstoneVerifyMode[] = [
  'solo',
  'collab-1',
  'collab-2',
  'collab-local',
  'collab-github',
];
const VALID_CAPSTONE_GRADER_TYPES: readonly CapstoneGraderType[] = [
  'human-offline',
  'ai-assisted',
  'self-review',
  'legacy',
];
const VALID_CAPSTONE_REVIEW_STATUSES: readonly CapstoneReviewStatus[] = [
  'reviewed',
  'pending-review',
  'legacy-unverified',
];
const VALID_SPRINT_OUTCOMES: readonly SprintOutcome[] = [
  'incomplete',
  'needs_practice',
  'practice_target_met',
];
const VALID_SQL_OUTCOME_KINDS: readonly SqlAttemptOutcomeKind[] = [
  'correct',
  'incorrect',
  'unsupported_dialect',
  'invalid_query',
  'timeout',
  'runtime_unavailable',
];
const VALID_EVIDENCE_SOURCES: readonly EvidenceSource[] = [
  'kata-cli',
  'incident-cli',
  'capstone-verifier',
  'browser-sql',
  'graduation-exam',
  'local-lab-cli',
  'portfolio-packet',
];
const VALID_EVIDENCE_REVIEWED_BY: readonly EvidenceReviewedByType[] = [
  'automated',
  'self-review',
  'human-offline',
  'ai-assisted',
  'pending',
];
const VALID_EVIDENCE_STATUSES: readonly EvidenceStatus[] = [
  'passed',
  'failed',
  'pending-review',
  'incomplete_starter',
  'stale',
];
const VALID_EVIDENCE_EXECUTION_MODES: readonly EvidenceExecutionMode[] = [
  'browser-sim',
  'local-cli',
  'local-service',
  'offline-fixture',
  'cloud-optional',
];
const VALID_EXAM_SECTION_IDS: readonly GraduationExamSectionId[] = [
  'sql',
  'python',
  'maintenance',
  'design',
  'change_request',
];
const VALID_EXAM_SECTION_STATUSES: readonly GraduationExamSectionStatus[] = [
  'not_started',
  'in_progress',
  'passed',
  'failed',
  'pending_review',
];
const VALID_EXAM_TIMING_MODES: readonly GraduationExamTimingMode[] = [
  'timed',
  'untimed-practice',
];
const VALID_EXAM_ATTEMPT_STATUSES = [
  'in_progress',
  'paused',
  'pending_review',
  'passed',
  'failed',
] as const;

function roundEase(value: number): number {
  return Math.round(value * 100) / 100;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function assertSafeMapKey(key: string, fieldName: string): void {
  if (key.trim().length === 0 || FORBIDDEN_MAP_KEYS.has(key)) {
    throw new Error(`Invalid key "${key}" in progress map "${fieldName}".`);
  }
}

export function getQuizPassThreshold(total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.min(total, Math.max(1, Math.ceil((total * 2) / 3)));
}

function getSafeLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined') {
      return null;
    }
    const maybeStorage = (globalThis as { localStorage?: Storage }).localStorage;
    if (
      !maybeStorage ||
      typeof maybeStorage.getItem !== 'function' ||
      typeof maybeStorage.setItem !== 'function'
    ) {
      return null;
    }
    return maybeStorage;
  } catch {
    return null;
  }
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  return match ? match[1].trim() : trimmed;
}

function validateStringArray(
  value: unknown,
  fieldName: string,
  context: string,
): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${context} field "${fieldName}" must be an array of strings.`);
  }
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      throw new Error(`Every entry in ${context} "${fieldName}" must be a string.`);
    }
    result.push(entry);
  }
  return result;
}

function validateCapstoneGradeRecord(
  value: unknown,
  context: string,
  options: {
    allowMissingOptionalArrays: boolean;
    allowMissingGradedAt: boolean;
  },
): CapstoneGradeRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }

  if (typeof value.capstoneId !== 'string' || value.capstoneId.trim().length === 0) {
    throw new Error(`${context} field "capstoneId" must be a non-empty string.`);
  }

  if (
    typeof value.mode !== 'string' ||
    !VALID_CAPSTONE_MODES.includes(value.mode as CapstoneGradeRecord['mode'])
  ) {
    throw new Error(
      `${context} field "mode" must be one of: ${VALID_CAPSTONE_MODES.join(', ')}.`,
    );
  }

  if (typeof value.graderAgent !== 'string' || value.graderAgent.trim().length === 0) {
    throw new Error(`${context} field "graderAgent" must be a non-empty string.`);
  }

  if (
    typeof value.totalScore !== 'number' ||
    !Number.isFinite(value.totalScore) ||
    value.totalScore < 0
  ) {
    throw new Error(`${context} field "totalScore" must be a finite number >= 0.`);
  }

  if (
    typeof value.maxScore !== 'number' ||
    !Number.isFinite(value.maxScore) ||
    value.maxScore <= 0
  ) {
    throw new Error(`${context} field "maxScore" must be a finite number > 0.`);
  }

  if (value.totalScore > value.maxScore) {
    throw new Error(
      `${context} field "totalScore" (${value.totalScore}) exceeds "maxScore" (${value.maxScore}).`,
    );
  }

  if (typeof value.passed !== 'boolean') {
    throw new Error(`${context} field "passed" must be a boolean.`);
  }

  if (typeof value.summary !== 'string') {
    throw new Error(`${context} field "summary" must be a string.`);
  }

  if (!Array.isArray(value.rubricScores) || value.rubricScores.length === 0) {
    throw new Error(`${context} field "rubricScores" must be a non-empty array.`);
  }

  const rubricScores: CapstoneRubricScore[] = value.rubricScores.map((item, idx) => {
    const itemContext = `${context} rubricScores[${idx}]`;
    if (!isPlainRecord(item)) {
      throw new Error(`${itemContext} must be an object.`);
    }
    if (typeof item.criterionId !== 'string' || item.criterionId.trim().length === 0) {
      throw new Error(`${itemContext}.criterionId must be a non-empty string.`);
    }
    if (typeof item.label !== 'string' || item.label.trim().length === 0) {
      throw new Error(`${itemContext}.label must be a non-empty string.`);
    }
    if (typeof item.score !== 'number' || !Number.isFinite(item.score) || item.score < 0) {
      throw new Error(`${itemContext}.score must be a finite number >= 0.`);
    }
    if (
      typeof item.maxScore !== 'number' ||
      !Number.isFinite(item.maxScore) ||
      item.maxScore <= 0
    ) {
      throw new Error(`${itemContext}.maxScore must be a finite number > 0.`);
    }
    if (item.score > item.maxScore) {
      throw new Error(
        `${itemContext}.score (${item.score}) exceeds ${itemContext}.maxScore (${item.maxScore}).`,
      );
    }
    if (typeof item.passed !== 'boolean') {
      throw new Error(`${itemContext}.passed must be a boolean.`);
    }
    if (typeof item.notes !== 'string') {
      throw new Error(`${itemContext}.notes must be a string.`);
    }
    return {
      criterionId: item.criterionId,
      label: item.label,
      score: item.score,
      maxScore: item.maxScore,
      passed: item.passed,
      notes: item.notes,
    };
  });

  const gitHygieneNotes =
    value.gitHygieneNotes === undefined && options.allowMissingOptionalArrays
      ? []
      : validateStringArray(value.gitHygieneNotes, 'gitHygieneNotes', context);

  const revisionRequests =
    value.revisionRequests === undefined && options.allowMissingOptionalArrays
      ? []
      : validateStringArray(value.revisionRequests, 'revisionRequests', context);

  let gradedAt: number;
  if (value.gradedAt === undefined && options.allowMissingGradedAt) {
    gradedAt = Date.now();
  } else if (typeof value.gradedAt === 'number' && Number.isFinite(value.gradedAt)) {
    gradedAt = value.gradedAt;
  } else {
    throw new Error(`${context} field "gradedAt" must be a finite timestamp.`);
  }

  if (
    value.provisional === true ||
    value.status === 'provisional' ||
    value.graderType === 'automated-precheck' ||
    value.grader_type === 'automated-precheck' ||
    /deterministic pre-verifier|automated-precheck/i.test(value.graderAgent)
  ) {
    throw new Error(
      `${context} is a provisional automated pre-verifier skeleton and cannot be imported as a final grade.`,
    );
  }

  let graderType: CapstoneGraderType | undefined;
  if (value.graderType !== undefined) {
    if (
      typeof value.graderType !== 'string' ||
      !VALID_CAPSTONE_GRADER_TYPES.includes(value.graderType as CapstoneGraderType)
    ) {
      throw new Error(
        `${context} field "graderType" must be one of: ${VALID_CAPSTONE_GRADER_TYPES.join(', ')}.`,
      );
    }
    graderType = value.graderType as CapstoneGraderType;
  }

  let reviewStatus: CapstoneReviewStatus | undefined;
  if (value.reviewStatus !== undefined) {
    if (
      typeof value.reviewStatus !== 'string' ||
      !VALID_CAPSTONE_REVIEW_STATUSES.includes(value.reviewStatus as CapstoneReviewStatus)
    ) {
      throw new Error(
        `${context} field "reviewStatus" must be one of: ${VALID_CAPSTONE_REVIEW_STATUSES.join(', ')}.`,
      );
    }
    reviewStatus = value.reviewStatus as CapstoneReviewStatus;
  }

  if (reviewStatus === 'pending-review' && value.passed === true) {
    throw new Error(
      `${context} has reviewStatus "pending-review" and cannot claim passed=true.`,
    );
  }

  const readOptionalBoundedString = (
    field: string,
    maxLen: number,
  ): string | undefined => {
    const rawVal = value[field];
    if (rawVal === undefined) {
      return undefined;
    }
    if (typeof rawVal !== 'string' || rawVal.trim().length === 0 || rawVal.length > maxLen) {
      throw new Error(
        `${context} field "${field}" must be a non-empty string (<= ${maxLen} chars) when present.`,
      );
    }
    return rawVal.trim();
  };

  const rubricVersion = readOptionalBoundedString('rubricVersion', 64);
  const verificationRunId = readOptionalBoundedString('verificationRunId', 160);
  const gitAuditDigest = readOptionalBoundedString('gitAuditDigest', 160);
  const submissionDigest = readOptionalBoundedString('submissionDigest', 160);

  let verifiedByVerifier: boolean | undefined;
  if (value.verifiedByVerifier !== undefined) {
    if (typeof value.verifiedByVerifier !== 'boolean') {
      throw new Error(`${context} field "verifiedByVerifier" must be a boolean when present.`);
    }
    verifiedByVerifier = value.verifiedByVerifier;
  }

  let maxAchievableScore: number | undefined;
  if (value.maxAchievableScore !== undefined) {
    if (
      typeof value.maxAchievableScore !== 'number' ||
      !Number.isFinite(value.maxAchievableScore) ||
      value.maxAchievableScore < 0 ||
      value.maxAchievableScore > value.maxScore
    ) {
      throw new Error(
        `${context} field "maxAchievableScore" must be a finite number in [0, maxScore] when present.`,
      );
    }
    maxAchievableScore = value.maxAchievableScore;
  }

  let conformancePassed: boolean | undefined;
  if (value.conformancePassed !== undefined) {
    if (typeof value.conformancePassed !== 'boolean') {
      throw new Error(`${context} field "conformancePassed" must be a boolean when present.`);
    }
    conformancePassed = value.conformancePassed;
  }

  let provisional: false | undefined;
  if (value.provisional !== undefined) {
    if (value.provisional !== false) {
      throw new Error(`${context} field "provisional" must be false on final grades.`);
    }
    provisional = false;
  }

  return {
    capstoneId: value.capstoneId.trim(),
    mode: value.mode as CapstoneGradeRecord['mode'],
    graderAgent: value.graderAgent.trim(),
    totalScore: value.totalScore,
    maxScore: value.maxScore,
    passed: value.passed,
    summary: value.summary,
    rubricScores,
    gitHygieneNotes,
    revisionRequests,
    gradedAt,
    ...(graderType !== undefined ? { graderType } : {}),
    ...(reviewStatus !== undefined ? { reviewStatus } : {}),
    ...(rubricVersion !== undefined ? { rubricVersion } : {}),
    ...(verificationRunId !== undefined ? { verificationRunId } : {}),
    ...(gitAuditDigest !== undefined ? { gitAuditDigest } : {}),
    ...(submissionDigest !== undefined ? { submissionDigest } : {}),
    ...(verifiedByVerifier !== undefined ? { verifiedByVerifier } : {}),
    ...(maxAchievableScore !== undefined ? { maxAchievableScore } : {}),
    ...(conformancePassed !== undefined ? { conformancePassed } : {}),
    ...(provisional !== undefined ? { provisional } : {}),
  };
}

export interface ExpectedCapstoneContract {
  id: string;
  mode?: 'solo' | 'collab-1' | 'collab-2';
  rubric: ReadonlyArray<{ id: string; maxScore: number; label?: string }>;
  passingScore?: number;
}

export function inferCapstoneGraderType(graderAgent: string): CapstoneGraderType {
  const lower = graderAgent.toLowerCase();
  if (/\b(human|mentor|peer|reviewer|instructor|offline-human)\b/.test(lower)) {
    return 'human-offline';
  }
  if (/\b(self|learner-self|self-review)\b/.test(lower)) {
    return 'self-review';
  }
  return 'ai-assisted';
}

export function getCapstoneGradeVerificationStatus(
  grade: CapstoneGradeRecord,
): 'verified' | 'pending-review' | 'legacy-unverified' {
  if (grade.reviewStatus === 'pending-review') {
    return 'pending-review';
  }
  if (grade.verifiedByVerifier === true && grade.conformancePassed === true &&
      grade.reviewStatus === 'reviewed' && grade.verificationRunId && grade.rubricVersion &&
      grade.gitAuditDigest && grade.submissionDigest) {
    return 'verified';
  }
  return 'legacy-unverified';
}

export function isCompatibleCapstoneMode(
  verifyMode: CapstoneVerifyMode,
  gradeMode: CapstoneGradeRecord['mode'],
  expectedMode?: 'solo' | 'collab-1' | 'collab-2',
): boolean {
  if (expectedMode === 'solo' && (verifyMode !== 'solo' || gradeMode !== 'solo')) {
    return false;
  }
  if (
    (expectedMode === 'collab-1' || expectedMode === 'collab-2') &&
    (verifyMode === 'solo' || gradeMode === 'solo')
  ) {
    return false;
  }
  if (verifyMode === 'solo') {
    return gradeMode === 'solo';
  }
  if (verifyMode === 'collab-local' || verifyMode === 'collab-github') {
    return gradeMode === verifyMode;
  }
  // Rubric-level collab-1 / collab-2 matches either collab-local or collab-github grade mode
  return gradeMode === 'collab-local' || gradeMode === 'collab-github';
}

/**
 * Parses and strictly validates a pasted Capstone Grader JSON payload.
 * Accepts optional surrounding markdown ```json code fences.
 * When `expectedCapstone` is provided, also enforces ID match, criterion alignment,
 * exact score sums, and passingScore integrity.
 */
export function validateCapstoneGradeJson(
  raw: string,
  expectedCapstone?: ExpectedCapstoneContract,
): CapstoneGradeRecord {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Capstone grade JSON payload is empty.');
  }

  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed capstone grade JSON: ${message}`);
  }

  const record = validateCapstoneGradeRecord(parsed, 'Capstone grade', {
    allowMissingOptionalArrays: true,
    allowMissingGradedAt: true,
  });

  if (expectedCapstone) {
    if (record.capstoneId !== expectedCapstone.id) {
      throw new Error(
        `Capstone grade capstoneId "${record.capstoneId}" does not match expected "${expectedCapstone.id}".`,
      );
    }

    if (record.rubricScores.length !== expectedCapstone.rubric.length) {
      throw new Error(
        `Capstone grade rubricScores length (${record.rubricScores.length}) does not match expected rubric (${expectedCapstone.rubric.length}).`,
      );
    }

    const expectedById = new Map<string, number>();
    for (const criterion of expectedCapstone.rubric) {
      expectedById.set(criterion.id, criterion.maxScore);
    }

    const seenCriteria = new Set<string>();
    let scoreSum = 0;
    let maxScoreSum = 0;

    for (const item of record.rubricScores) {
      if (seenCriteria.has(item.criterionId)) {
        throw new Error(`Duplicate criterionId "${item.criterionId}" in rubricScores.`);
      }
      seenCriteria.add(item.criterionId);

      const expectedMax = expectedById.get(item.criterionId);
      if (expectedMax === undefined) {
        throw new Error(
          `Unknown criterionId "${item.criterionId}" for capstone "${expectedCapstone.id}".`,
        );
      }
      if (item.maxScore !== expectedMax) {
        throw new Error(
          `Criterion "${item.criterionId}" maxScore (${item.maxScore}) does not match expected (${expectedMax}).`,
        );
      }
      scoreSum += item.score;
      maxScoreSum += item.maxScore;
    }

    if (scoreSum !== record.totalScore) {
      throw new Error(
        `Capstone grade totalScore (${record.totalScore}) does not equal sum of rubricScores (${scoreSum}).`,
      );
    }
    if (maxScoreSum !== record.maxScore) {
      throw new Error(
        `Capstone grade maxScore (${record.maxScore}) does not equal sum of rubric maxScores (${maxScoreSum}).`,
      );
    }

    const minPass = expectedCapstone.passingScore ?? 80;
    if (record.passed && record.totalScore < minPass) {
      throw new Error(
        `Capstone grade claims passed=true with totalScore ${record.totalScore} below passing threshold ${minPass}.`,
      );
    }
  }

  return record;
}

function readSnakeOrCamel<T = unknown>(
  obj: Record<string, unknown>,
  snakeKey: string,
  camelKey: string,
): T | undefined {
  if (obj[camelKey] !== undefined) {
    return obj[camelKey] as T;
  }
  if (obj[snakeKey] !== undefined) {
    return obj[snakeKey] as T;
  }
  return undefined;
}

function validateCapstoneVerifyReportRecord(
  value: unknown,
  context: string,
): CapstoneVerifyReportSummary {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }

  const schemaVersion = readSnakeOrCamel<unknown>(value, 'schema_version', 'schemaVersion');
  if (schemaVersion !== 'beelzebub.verify_report.v2') {
    throw new Error(
      `${context} field "schema_version" must be "beelzebub.verify_report.v2" (got "${String(schemaVersion)}").`,
    );
  }

  const readReqStr = (snake: string, camel: string, maxLen = 160): string => {
    const v = readSnakeOrCamel<unknown>(value, snake, camel);
    if (typeof v !== 'string' || v.trim().length === 0 || v.length > maxLen) {
      throw new Error(`${context} field "${snake}" must be a non-empty string.`);
    }
    return v.trim();
  };

  const readReqBool = (snake: string, camel: string): boolean => {
    const v = readSnakeOrCamel<unknown>(value, snake, camel);
    if (typeof v !== 'boolean') {
      throw new Error(`${context} field "${snake}" must be a boolean.`);
    }
    return v;
  };

  const readReqNum = (snake: string, camel: string, min = 0): number => {
    const v = readSnakeOrCamel<unknown>(value, snake, camel);
    if (typeof v !== 'number' || !Number.isFinite(v) || v < min) {
      throw new Error(`${context} field "${snake}" must be a finite number >= ${min}.`);
    }
    return v;
  };

  const rubricVersion = readReqStr('rubric_version', 'rubricVersion', 64);
  const capstoneId = readReqStr('capstone_id', 'capstoneId', 64);
  assertSafeMapKey(capstoneId, 'capstoneVerifyReports');

  const rawMode = readReqStr('mode', 'mode', 32);
  if (!VALID_CAPSTONE_VERIFY_MODES.includes(rawMode as CapstoneVerifyMode)) {
    throw new Error(
      `${context} field "mode" must be one of: ${VALID_CAPSTONE_VERIFY_MODES.join(', ')}.`,
    );
  }
  const mode = rawMode as CapstoneVerifyMode;

  const verificationRunId = readReqStr('verification_run_id', 'verificationRunId', 160);
  const verifiedPassed = readReqBool('verified_passed', 'verifiedPassed');
  const conformancePassed = readReqBool('conformance_passed', 'conformancePassed');
  const essentialChecksSkipped = readReqBool('essential_checks_skipped', 'essentialChecksSkipped');
  const dirtyWorkingTree = readReqBool('dirty_working_tree', 'dirtyWorkingTree');
  const gitAuditPassed = readReqBool('git_audit_passed', 'gitAuditPassed');
  const testsPassed = readReqBool('tests_passed', 'testsPassed');

  const passingScore = readReqNum('passing_score', 'passingScore', 1);
  const maxScore = readReqNum('max_score', 'maxScore', 1);
  const maxAchievableScore = readReqNum('max_achievable_score', 'maxAchievableScore', 0);
  if (maxAchievableScore > maxScore) {
    throw new Error(
      `${context} field "max_achievable_score" (${maxAchievableScore}) exceeds "max_score" (${maxScore}).`,
    );
  }

  const gitAuditDigest = readReqStr('git_audit_digest', 'gitAuditDigest', 160);
  const submissionDigest = readReqStr('submission_digest', 'submissionDigest', 160);
  if (gitAuditDigest === submissionDigest) {
    throw new Error(
      `${context} fields "git_audit_digest" and "submission_digest" must be distinct digests.`,
    );
  }

  const rawFailedChecks = readSnakeOrCamel<unknown>(value, 'failed_checks', 'failedChecks');
  const failedChecks =
    rawFailedChecks === undefined
      ? []
      : validateStringArray(rawFailedChecks, 'failed_checks', context);

  const rawCoverage = readSnakeOrCamel<unknown>(value, 'rubric_coverage', 'rubricCoverage');
  const coverageRows: Array<{ criterionId: string; raw: Record<string, unknown> }> = [];
  if (Array.isArray(rawCoverage)) {
    rawCoverage.forEach((entry, idx) => {
      if (!isPlainRecord(entry)) {
        throw new Error(`${context} rubric_coverage[${idx}] must be an object.`);
      }
      const cid = readSnakeOrCamel<unknown>(entry, 'criterion_id', 'criterionId');
      if (typeof cid !== 'string' || cid.trim().length === 0) {
        throw new Error(`${context} rubric_coverage[${idx}].criterion_id must be a non-empty string.`);
      }
      coverageRows.push({ criterionId: cid.trim(), raw: entry });
    });
  } else if (isPlainRecord(rawCoverage)) {
    for (const [cid, entry] of Object.entries(rawCoverage)) {
      assertSafeMapKey(cid, 'rubric_coverage');
      if (!isPlainRecord(entry)) {
        throw new Error(`${context} rubric_coverage["${cid}"] must be an object.`);
      }
      coverageRows.push({ criterionId: cid.trim(), raw: entry });
    }
  } else {
    throw new Error(`${context} field "rubric_coverage" must be a non-empty array or object map.`);
  }

  if (coverageRows.length === 0) {
    throw new Error(`${context} field "rubric_coverage" must not be empty.`);
  }

  const seenCoverageIds = new Set<string>();
  const rubricCoverage: CapstoneRubricCoverageEntry[] = coverageRows.map(({ criterionId, raw }) => {
    if (seenCoverageIds.has(criterionId)) {
      throw new Error(`${context} duplicate rubric_coverage criterion "${criterionId}".`);
    }
    seenCoverageIds.add(criterionId);
    const cCtx = `${context} rubric_coverage["${criterionId}"]`;

    const cMax = readSnakeOrCamel<unknown>(raw, 'max_score', 'maxScore');
    if (typeof cMax !== 'number' || !Number.isFinite(cMax) || cMax <= 0) {
      throw new Error(`${cCtx}.max_score must be a finite number > 0.`);
    }

    const rawChecks = readSnakeOrCamel<unknown>(raw, 'automated_checks', 'automatedChecks');
    const automatedChecks =
      rawChecks === undefined
        ? []
        : validateStringArray(rawChecks, 'automated_checks', cCtx);

    const automatedPassed = readSnakeOrCamel<unknown>(raw, 'automated_passed', 'automatedPassed');
    if (typeof automatedPassed !== 'boolean') {
      throw new Error(`${cCtx}.automated_passed must be a boolean.`);
    }

    const reviewerRequired = readSnakeOrCamel<unknown>(
      raw,
      'reviewer_required',
      'reviewerRequired',
    );
    if (typeof reviewerRequired !== 'boolean') {
      throw new Error(`${cCtx}.reviewer_required must be a boolean.`);
    }

    if (automatedChecks.length === 0 && !reviewerRequired) {
      throw new Error(
        `${cCtx} has neither automated_checks nor reviewer_required=true; every criterion needs an accountable source.`,
      );
    }

    const rawEssential = readSnakeOrCamel<unknown>(raw, 'essential', 'essential');
    const essential = typeof rawEssential === 'boolean' ? rawEssential : false;

    const cAchievable = readSnakeOrCamel<unknown>(
      raw,
      'max_achievable_score',
      'maxAchievableScore',
    );
    if (
      typeof cAchievable !== 'number' ||
      !Number.isFinite(cAchievable) ||
      cAchievable < 0 ||
      cAchievable > cMax
    ) {
      throw new Error(`${cCtx}.max_achievable_score must be a finite number in [0, max_score].`);
    }

    return {
      criterionId,
      maxScore: cMax,
      automatedChecks,
      automatedPassed,
      reviewerRequired,
      essential,
      maxAchievableScore: cAchievable,
    };
  });

  let verifiedAt: number;
  const rawTs = readSnakeOrCamel<unknown>(value, 'verified_at', 'verifiedAt');
  if (typeof rawTs === 'number' && Number.isFinite(rawTs)) {
    verifiedAt = rawTs;
  } else if (typeof rawTs === 'string' && rawTs.trim().length > 0) {
    const parsedTs = Date.parse(rawTs);
    verifiedAt = Number.isFinite(parsedTs) ? parsedTs : Date.now();
  } else {
    verifiedAt = Date.now();
  }

  return {
    schemaVersion: 'beelzebub.verify_report.v2',
    rubricVersion,
    capstoneId,
    mode,
    verificationRunId,
    verifiedPassed,
    conformancePassed,
    essentialChecksSkipped,
    dirtyWorkingTree,
    passingScore,
    maxScore,
    maxAchievableScore,
    gitAuditPassed,
    gitAuditDigest,
    submissionDigest,
    testsPassed,
    failedChecks,
    rubricCoverage,
    verifiedAt,
  };
}

/**
 * Parses and strictly validates VERIFY_REPORT.json emitted by `capstones/tools/verify_capstone.py` (v2).
 * Maps snake_case verifier output to camelCase app contract explicitly.
 */
export function parseVerifyReportJson(raw: string): CapstoneVerifyReportSummary {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('VERIFY_REPORT.json payload is empty.');
  }
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed VERIFY_REPORT.json: ${message}`);
  }
  return validateCapstoneVerifyReportRecord(parsed, 'VERIFY_REPORT');
}

export interface PairedCapstoneSubmissionResult {
  verifyReport: CapstoneVerifyReportSummary;
  gradeRecord: CapstoneGradeRecord;
}

/**
 * Validates a paired VERIFY_REPORT.json + GRADE_REPORT.json submission.
 * Collects every discrepancy across identity, digests, rubric coverage, ceilings,
 * conformance, git cleanliness, and reviewer decisions, and throws without mutating progress.
 */
export function validatePairedCapstoneSubmission(
  verifyRaw: string,
  gradeRaw: string,
  expectedCapstone?: ExpectedCapstoneContract,
): PairedCapstoneSubmissionResult {
  const verifyReport = parseVerifyReportJson(verifyRaw);
  const parsedGrade = validateCapstoneGradeJson(gradeRaw, expectedCapstone);

  const discrepancies: string[] = [];

  if (expectedCapstone && verifyReport.capstoneId !== expectedCapstone.id) {
    discrepancies.push(
      `VERIFY_REPORT capstone_id "${verifyReport.capstoneId}" does not match expected "${expectedCapstone.id}".`,
    );
  }

  if (verifyReport.capstoneId !== parsedGrade.capstoneId) {
    discrepancies.push(
      `capstoneId mismatch: VERIFY_REPORT="${verifyReport.capstoneId}" vs GRADE_REPORT="${parsedGrade.capstoneId}".`,
    );
  }

  if (!isCompatibleCapstoneMode(verifyReport.mode, parsedGrade.mode, expectedCapstone?.mode)) {
    discrepancies.push(
      `mode mismatch: VERIFY_REPORT="${verifyReport.mode}" is incompatible with GRADE_REPORT="${parsedGrade.mode}"${
        expectedCapstone?.mode ? ` (expected "${expectedCapstone.mode}")` : ''
      }.`,
    );
  }

  if (!parsedGrade.rubricVersion) {
    discrepancies.push(
      `GRADE_REPORT is missing "rubricVersion" (expected "${verifyReport.rubricVersion}" from VERIFY_REPORT).`,
    );
  } else if (parsedGrade.rubricVersion !== verifyReport.rubricVersion) {
    discrepancies.push(
      `rubricVersion mismatch: VERIFY_REPORT="${verifyReport.rubricVersion}" vs GRADE_REPORT="${parsedGrade.rubricVersion}".`,
    );
  }

  if (!parsedGrade.verificationRunId) {
    discrepancies.push(
      `GRADE_REPORT is missing "verificationRunId" (expected "${verifyReport.verificationRunId}" from VERIFY_REPORT).`,
    );
  } else if (parsedGrade.verificationRunId !== verifyReport.verificationRunId) {
    discrepancies.push(
      `verificationRunId mismatch: VERIFY_REPORT="${verifyReport.verificationRunId}" vs GRADE_REPORT="${parsedGrade.verificationRunId}".`,
    );
  }

  if (!parsedGrade.gitAuditDigest) {
    discrepancies.push(
      `GRADE_REPORT is missing "gitAuditDigest" (expected "${verifyReport.gitAuditDigest}" from VERIFY_REPORT).`,
    );
  } else if (parsedGrade.gitAuditDigest !== verifyReport.gitAuditDigest) {
    discrepancies.push(
      `gitAuditDigest mismatch: VERIFY_REPORT="${verifyReport.gitAuditDigest}" vs GRADE_REPORT="${parsedGrade.gitAuditDigest}".`,
    );
  }

  if (!parsedGrade.submissionDigest) {
    discrepancies.push(
      `GRADE_REPORT is missing "submissionDigest" (expected "${verifyReport.submissionDigest}" from VERIFY_REPORT).`,
    );
  } else if (parsedGrade.submissionDigest !== verifyReport.submissionDigest) {
    discrepancies.push(
      `submissionDigest mismatch: VERIFY_REPORT="${verifyReport.submissionDigest}" vs GRADE_REPORT="${parsedGrade.submissionDigest}".`,
    );
  }

  if (parsedGrade.maxScore !== verifyReport.maxScore) {
    discrepancies.push(
      `maxScore mismatch: VERIFY_REPORT=${verifyReport.maxScore} vs GRADE_REPORT=${parsedGrade.maxScore}.`,
    );
  }

  if (parsedGrade.totalScore > verifyReport.maxAchievableScore) {
    discrepancies.push(
      `totalScore (${parsedGrade.totalScore}) exceeds VERIFY_REPORT max_achievable_score ceiling (${verifyReport.maxAchievableScore}).`,
    );
  }

  const coverageById = new Map<string, CapstoneRubricCoverageEntry>();
  for (const cov of verifyReport.rubricCoverage) {
    coverageById.set(cov.criterionId, cov);
  }

  if (expectedCapstone) {
    for (const rubricItem of expectedCapstone.rubric) {
      if (!coverageById.has(rubricItem.id)) {
        discrepancies.push(
          `VERIFY_REPORT rubric_coverage is missing rubric criterion "${rubricItem.id}".`,
        );
      }
    }
  }

  const gradeScoreById = new Map<string, CapstoneRubricScore>();
  for (const scoreItem of parsedGrade.rubricScores) {
    gradeScoreById.set(scoreItem.criterionId, scoreItem);
    const cov = coverageById.get(scoreItem.criterionId);
    if (!cov) {
      discrepancies.push(
        `GRADE_REPORT criterion "${scoreItem.criterionId}" is not present in VERIFY_REPORT rubric_coverage.`,
      );
      continue;
    }
    if (scoreItem.maxScore !== cov.maxScore) {
      discrepancies.push(
        `criterion "${scoreItem.criterionId}" maxScore (${scoreItem.maxScore}) does not match VERIFY_REPORT (${cov.maxScore}).`,
      );
    }
    if (scoreItem.score > cov.maxAchievableScore) {
      discrepancies.push(
        `criterion "${scoreItem.criterionId}" score (${scoreItem.score}) exceeds VERIFY_REPORT ceiling (${cov.maxAchievableScore}).`,
      );
    }
    if (cov.automatedChecks.length > 0 && !cov.automatedPassed && scoreItem.passed) {
      discrepancies.push(
        `criterion "${scoreItem.criterionId}" is marked passed=true, but its automated verifier checks failed.`,
      );
    }
  }

  if (parsedGrade.passed) {
    const minPass = Math.max(expectedCapstone?.passingScore ?? 80, verifyReport.passingScore);
    if (parsedGrade.totalScore < minPass) {
      discrepancies.push(
        `totalScore (${parsedGrade.totalScore}) is below required passing score (${minPass}).`,
      );
    }
    if (!verifyReport.verifiedPassed) {
      discrepancies.push('VERIFY_REPORT reports verified_passed=false; cannot accept passed=true.');
    }
    if (!verifyReport.conformancePassed) {
      discrepancies.push(
        'VERIFY_REPORT reports conformance_passed=false; instructor conformance checks must pass.',
      );
    }
    if (verifyReport.essentialChecksSkipped) {
      discrepancies.push(
        'VERIFY_REPORT reports essential_checks_skipped=true; skipped essential checks cannot award pass.',
      );
    }
    if (verifyReport.dirtyWorkingTree) {
      discrepancies.push(
        'VERIFY_REPORT detected a dirty working tree; clean/commit workspace changes and re-run verifier.',
      );
    }
    if (!verifyReport.gitAuditPassed) {
      discrepancies.push('VERIFY_REPORT reports git_audit_passed=false; Git audit must pass.');
    }
    if (!verifyReport.testsPassed) {
      discrepancies.push('VERIFY_REPORT reports tests_passed=false; test suite must pass.');
    }
    if (parsedGrade.reviewStatus === 'pending-review') {
      discrepancies.push('GRADE_REPORT has reviewStatus="pending-review"; pending review cannot pass.');
    }
    for (const cov of verifyReport.rubricCoverage) {
      if (cov.essential && cov.automatedChecks.length > 0 && !cov.automatedPassed) {
        discrepancies.push(
          `essential criterion "${cov.criterionId}" failed automated checks in VERIFY_REPORT.`,
        );
      }
      const gradeItem = gradeScoreById.get(cov.criterionId);
      if (cov.essential && gradeItem && !gradeItem.passed) {
        discrepancies.push(
          `essential criterion "${cov.criterionId}" is marked passed=false in GRADE_REPORT.`,
        );
      }
    }
  }

  if (discrepancies.length > 0) {
    throw new Error(
      `Paired capstone validation failed (${discrepancies.length} discrepanc${
        discrepancies.length === 1 ? 'y' : 'ies'
      }):\n- ${discrepancies.join('\n- ')}`,
    );
  }

  const verifiedByVerifier =
    verifyReport.verifiedPassed &&
    verifyReport.conformancePassed &&
    !verifyReport.essentialChecksSkipped &&
    !verifyReport.dirtyWorkingTree &&
    verifyReport.gitAuditPassed &&
    verifyReport.testsPassed;

  const reviewStatus: CapstoneReviewStatus = parsedGrade.reviewStatus ?? 'reviewed';
  const graderType: CapstoneGraderType =
    parsedGrade.graderType ?? inferCapstoneGraderType(parsedGrade.graderAgent);

  const gradeRecord: CapstoneGradeRecord = {
    ...parsedGrade,
    graderType,
    reviewStatus,
    rubricVersion: verifyReport.rubricVersion,
    verificationRunId: verifyReport.verificationRunId,
    gitAuditDigest: verifyReport.gitAuditDigest,
    submissionDigest: verifyReport.submissionDigest,
    verifiedByVerifier,
    maxAchievableScore: verifyReport.maxAchievableScore,
    conformancePassed: verifyReport.conformancePassed,
    provisional: false,
  };

  return { verifyReport, gradeRecord };
}

/**
 * Generates an offline human-review GRADE_REPORT.json template using the capstone rubric
 * and optional VERIFY_REPORT.json pairing metadata.
 */
export function buildOfflineHumanReviewTemplate(
  capstone: ExpectedCapstoneContract,
  verifyReport?: CapstoneVerifyReportSummary,
  now = Date.now(),
): string {
  const coverageById = new Map<string, CapstoneRubricCoverageEntry>();
  if (verifyReport) {
    for (const entry of verifyReport.rubricCoverage) {
      coverageById.set(entry.criterionId, entry);
    }
  }
  const mode: CapstoneGradeRecord['mode'] =
    verifyReport?.mode === 'collab-local' || verifyReport?.mode === 'collab-github'
      ? verifyReport.mode
      : capstone.mode === 'solo' || verifyReport?.mode === 'solo'
        ? 'solo'
        : 'collab-local';

  const maxScore = capstone.rubric.reduce((sum, item) => sum + item.maxScore, 0);
  const payload = {
    capstoneId: capstone.id,
    mode,
    graderAgent: 'human-reviewer-offline',
    graderType: 'human-offline' as const,
    reviewStatus: 'pending-review' as const,
    rubricVersion: verifyReport?.rubricVersion ?? '2026.12.v1',
    verificationRunId: verifyReport?.verificationRunId ?? '<paste verification_run_id from VERIFY_REPORT.json>',
    gitAuditDigest: verifyReport?.gitAuditDigest ?? '<paste git_audit_digest from VERIFY_REPORT.json>',
    submissionDigest: verifyReport?.submissionDigest ?? '<paste submission_digest from VERIFY_REPORT.json>',
    provisional: false as const,
    totalScore: 0,
    maxScore,
    passed: false,
    summary: 'Complete each criterion score (<= verifier ceiling), switch reviewStatus to "reviewed", recompute totalScore, and set passed=true only if score >= passingScore and all essential checks passed.',
    rubricScores: capstone.rubric.map((item) => {
      const cov = coverageById.get(item.id);
      const ceilingNote = cov
        ? `Verifier ceiling ${cov.maxAchievableScore}/${item.maxScore} (automated_passed=${String(cov.automatedPassed)}).`
        : 'Enter human review rationale and evidence.';
      return {
        criterionId: item.id,
        label: item.label ?? item.id,
        score: 0,
        maxScore: item.maxScore,
        passed: false,
        notes: ceilingNote,
      };
    }),
    gitHygieneNotes: [],
    revisionRequests: [],
    gradedAt: now,
  };
  return JSON.stringify(payload, null, 2);
}

function validateEvidenceCheckList(value: unknown, context: string): EvidenceCheckSummary[] {
  if (!Array.isArray(value)) {
    throw new Error(`${context} field "checks" must be an array.`);
  }
  if (value.length > 32) {
    throw new Error(`${context} field "checks" exceeds maximum of 32 checks.`);
  }
  return value.map((raw, idx) => {
    const cCtx = `${context}.checks[${idx}]`;
    if (!isPlainRecord(raw)) {
      throw new Error(`${cCtx} must be an object.`);
    }
    const checkId = readSnakeOrCamel<unknown>(raw, 'check_id', 'checkId');
    if (typeof checkId !== 'string' || checkId.trim().length === 0 || checkId.length > 80) {
      throw new Error(`${cCtx}.checkId must be a non-empty string (<= 80 chars).`);
    }
    const label = raw.label;
    if (typeof label !== 'string' || label.trim().length === 0 || label.length > 160) {
      throw new Error(`${cCtx}.label must be a non-empty string (<= 160 chars).`);
    }
    const points = raw.points;
    const maxPoints = readSnakeOrCamel<unknown>(raw, 'max_points', 'maxPoints');
    if (typeof points !== 'number' || !Number.isFinite(points) || points < 0) {
      throw new Error(`${cCtx}.points must be a finite number >= 0.`);
    }
    if (typeof maxPoints !== 'number' || !Number.isFinite(maxPoints) || maxPoints <= 0) {
      throw new Error(`${cCtx}.maxPoints must be a finite number > 0.`);
    }
    if (points > maxPoints) {
      throw new Error(`${cCtx}.points (${points}) exceeds maxPoints (${maxPoints}).`);
    }
    if (typeof raw.critical !== 'boolean') {
      throw new Error(`${cCtx}.critical must be a boolean.`);
    }
    if (typeof raw.passed !== 'boolean') {
      throw new Error(`${cCtx}.passed must be a boolean.`);
    }
    const anchorNote = readSnakeOrCamel<unknown>(raw, 'anchor_note', 'anchorNote');
    if (anchorNote !== undefined && (typeof anchorNote !== 'string' || anchorNote.length > 240)) {
      throw new Error(`${cCtx}.anchorNote must be a string <= 240 chars.`);
    }
    return {
      checkId: checkId.trim(),
      label: label.trim(),
      points,
      maxPoints,
      critical: raw.critical,
      passed: raw.passed,
      ...(typeof anchorNote === 'string' && anchorNote.trim().length > 0
        ? { anchorNote: anchorNote.trim() }
        : {}),
    };
  });
}

function assertNoAbsoluteFilesystemPath(val: string, fieldName: string, context: string): void {
  if (/^(\/home\/|\/Users\/|\/tmp\/|\/var\/|C:\\\\|C:\\)/i.test(val.trim())) {
    throw new Error(`${context} field "${fieldName}" must not contain absolute filesystem paths.`);
  }
}

export function validateEvidenceRecord(value: unknown, context: string): EvidenceRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }
  const reqStr = (field: string, maxLen: number): string => {
    const v = value[field];
    if (typeof v !== 'string' || v.trim().length === 0 || v.length > maxLen) {
      throw new Error(`${context} field "${field}" must be a non-empty string (<= ${maxLen} chars).`);
    }
    assertNoAbsoluteFilesystemPath(v, field, context);
    return v.trim();
  };

  const schemaVersion = reqStr('schemaVersion', 64);
  const policyVersion = reqStr('policyVersion', 64);
  const taskId = reqStr('taskId', 100);
  const attemptId = reqStr('attemptId', 160);
  const target = reqStr('target', 48);
  const fixtureVersion = reqStr('fixtureVersion', 64);
  const submissionDigest = reqStr('submissionDigest', 160);

  if (
    typeof value.roleId !== 'string' ||
    !VALID_ROLE_TRACKS.includes(value.roleId as RoleTrackId)
  ) {
    throw new Error(`${context} field "roleId" must be a valid RoleTrackId.`);
  }
  if (
    typeof value.source !== 'string' ||
    !VALID_EVIDENCE_SOURCES.includes(value.source as EvidenceSource)
  ) {
    throw new Error(
      `${context} field "source" must be one of: ${VALID_EVIDENCE_SOURCES.join(', ')}.`,
    );
  }
  if (
    typeof value.status !== 'string' ||
    !VALID_EVIDENCE_STATUSES.includes(value.status as EvidenceStatus)
  ) {
    throw new Error(
      `${context} field "status" must be one of: ${VALID_EVIDENCE_STATUSES.join(', ')}.`,
    );
  }
  if (
    typeof value.reviewedByType !== 'string' ||
    !VALID_EVIDENCE_REVIEWED_BY.includes(value.reviewedByType as EvidenceReviewedByType)
  ) {
    throw new Error(
      `${context} field "reviewedByType" must be one of: ${VALID_EVIDENCE_REVIEWED_BY.join(', ')}.`,
    );
  }
  if (typeof value.completedAt !== 'number' || !Number.isFinite(value.completedAt) || value.completedAt <= 0) {
    throw new Error(`${context} field "completedAt" must be a finite positive timestamp.`);
  }
  const checks = validateEvidenceCheckList(value.checks, context);

  let assisted: boolean | undefined;
  if (value.assisted !== undefined) {
    if (typeof value.assisted !== 'boolean') {
      throw new Error(`${context} field "assisted" must be a boolean.`);
    }
    assisted = value.assisted;
  }

  let executionMode: EvidenceExecutionMode | undefined;
  if (value.executionMode !== undefined) {
    if (
      typeof value.executionMode !== 'string' ||
      !VALID_EVIDENCE_EXECUTION_MODES.includes(value.executionMode as EvidenceExecutionMode)
    ) {
      throw new Error(`${context} field "executionMode" is invalid.`);
    }
    executionMode = value.executionMode as EvidenceExecutionMode;
  }

  return {
    schemaVersion,
    policyVersion,
    taskId,
    roleId: value.roleId as RoleTrackId,
    attemptId,
    source: value.source as EvidenceSource,
    ...(value.source === 'portfolio-packet' && typeof value.baselineDigest === 'string' &&
      /^sha256:[a-f0-9]{64}$/i.test(value.baselineDigest) ? { baselineDigest: value.baselineDigest } : {}),
    ...(value.source === 'portfolio-packet' && typeof value.releaseDigest === 'string' &&
      /^sha256:[a-f0-9]{64}$/i.test(value.releaseDigest) ? { releaseDigest: value.releaseDigest } : {}),
    target,
    fixtureVersion,
    submissionDigest,
    status: value.status as EvidenceStatus,
    checks,
    reviewedByType: value.reviewedByType as EvidenceReviewedByType,
    completedAt: value.completedAt,
    ...(assisted !== undefined ? { assisted } : {}),
    ...(executionMode !== undefined ? { executionMode } : {}),
  };
}

function validateGraduationExamAttemptRecord(
  value: unknown,
  context: string,
): GraduationExamAttemptRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be an object.`);
  }
  if (typeof value.attemptId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,63}$/.test(value.attemptId)) {
    throw new Error(`${context}.attemptId must be a valid exam runner identifier.`);
  }
  if (typeof value.roleId !== 'string' || !VALID_ROLE_TRACKS.includes(value.roleId as RoleTrackId)) {
    throw new Error(`${context}.roleId is invalid.`);
  }
  if (typeof value.seed !== 'number' || !Number.isFinite(value.seed) || value.seed < 0) {
    throw new Error(`${context}.seed must be a finite number >= 0.`);
  }
  if (typeof value.policyVersion !== 'string' || value.policyVersion.trim().length === 0) {
    throw new Error(`${context}.policyVersion must be a non-empty string.`);
  }
  if (typeof value.fixtureVersion !== 'string' || value.fixtureVersion.trim().length === 0) {
    throw new Error(`${context}.fixtureVersion must be a non-empty string.`);
  }
  if (
    typeof value.timingMode !== 'string' ||
    !VALID_EXAM_TIMING_MODES.includes(value.timingMode as GraduationExamTimingMode)
  ) {
    throw new Error(`${context}.timingMode is invalid.`);
  }
  if (typeof value.assisted !== 'boolean' || typeof value.independentDeclared !== 'boolean') {
    throw new Error(`${context}.assisted and independentDeclared must be booleans.`);
  }
  if (
    typeof value.status !== 'string' ||
    !(VALID_EXAM_ATTEMPT_STATUSES as readonly string[]).includes(value.status)
  ) {
    throw new Error(`${context}.status is invalid.`);
  }
  if (
    typeof value.totalScore !== 'number' ||
    !Number.isFinite(value.totalScore) ||
    value.totalScore < 0 ||
    value.totalScore > 100
  ) {
    throw new Error(`${context}.totalScore must be in [0, 100].`);
  }
  if (value.maxScore !== 100) {
    throw new Error(`${context}.maxScore must be 100.`);
  }
  if (typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt)) {
    throw new Error(`${context}.startedAt must be a finite timestamp.`);
  }
  if (value.pausedAt !== undefined && (typeof value.pausedAt !== 'number' || !Number.isFinite(value.pausedAt))) {
    throw new Error(`${context}.pausedAt must be a finite timestamp.`);
  }
  if (
    value.completedAt !== undefined &&
    (typeof value.completedAt !== 'number' || !Number.isFinite(value.completedAt))
  ) {
    throw new Error(`${context}.completedAt must be a finite timestamp.`);
  }
  if (!isPlainRecord(value.sections)) {
    throw new Error(`${context}.sections must be an object.`);
  }

  const sections = {} as Record<GraduationExamSectionId, GraduationExamSectionResult>;
  for (const secId of VALID_EXAM_SECTION_IDS) {
    const rawSec = value.sections[secId];
    const sCtx = `${context}.sections.${secId}`;
    if (!isPlainRecord(rawSec)) {
      throw new Error(`${sCtx} is required.`);
    }
    if (rawSec.sectionId !== secId) {
      throw new Error(`${sCtx}.sectionId must be "${secId}".`);
    }
    if (typeof rawSec.variantId !== 'string' || rawSec.variantId.trim().length === 0) {
      throw new Error(`${sCtx}.variantId must be non-empty.`);
    }
    if (typeof rawSec.fixtureVersion !== 'string' || rawSec.fixtureVersion.trim().length === 0) {
      throw new Error(`${sCtx}.fixtureVersion must be non-empty.`);
    }
    if (
      typeof rawSec.status !== 'string' ||
      !VALID_EXAM_SECTION_STATUSES.includes(rawSec.status as GraduationExamSectionStatus)
    ) {
      throw new Error(`${sCtx}.status is invalid.`);
    }
    if (typeof rawSec.score !== 'number' || !Number.isFinite(rawSec.score) || rawSec.score < 0 || rawSec.score > 20) {
      throw new Error(`${sCtx}.score must be in [0, 20].`);
    }
    if (rawSec.maxScore !== 20) {
      throw new Error(`${sCtx}.maxScore must be 20.`);
    }
    if (typeof rawSec.criticalPassed !== 'boolean') {
      throw new Error(`${sCtx}.criticalPassed must be boolean.`);
    }
    if (typeof rawSec.submissionDigest !== 'string' || rawSec.submissionDigest.length > 160) {
      throw new Error(`${sCtx}.submissionDigest must be a string <= 160 chars.`);
    }
    if (typeof rawSec.elapsedSec !== 'number' || !Number.isFinite(rawSec.elapsedSec) || rawSec.elapsedSec < 0) {
      throw new Error(`${sCtx}.elapsedSec must be >= 0.`);
    }
    if (
      typeof rawSec.suggestedLimitSec !== 'number' ||
      !Number.isFinite(rawSec.suggestedLimitSec) ||
      rawSec.suggestedLimitSec <= 0
    ) {
      throw new Error(`${sCtx}.suggestedLimitSec must be > 0.`);
    }
    if (typeof rawSec.timedOut !== 'boolean') {
      throw new Error(`${sCtx}.timedOut must be boolean.`);
    }
    if (
      typeof rawSec.reviewedByType !== 'string' ||
      !VALID_EVIDENCE_REVIEWED_BY.includes(rawSec.reviewedByType as EvidenceReviewedByType)
    ) {
      throw new Error(`${sCtx}.reviewedByType is invalid.`);
    }
    const checks = validateEvidenceCheckList(rawSec.checks, sCtx);
    if (
      rawSec.reviewRationale !== undefined &&
      (typeof rawSec.reviewRationale !== 'string' || rawSec.reviewRationale.length > 600)
    ) {
      throw new Error(`${sCtx}.reviewRationale must be a string <= 600 chars.`);
    }
    if (
      rawSec.completedAt !== undefined &&
      (typeof rawSec.completedAt !== 'number' || !Number.isFinite(rawSec.completedAt))
    ) {
      throw new Error(`${sCtx}.completedAt must be a finite timestamp.`);
    }

    sections[secId] = {
      sectionId: secId,
      variantId: rawSec.variantId.trim(),
      fixtureVersion: rawSec.fixtureVersion.trim(),
      status: rawSec.status as GraduationExamSectionStatus,
      score: rawSec.score,
      maxScore: 20,
      criticalPassed: rawSec.criticalPassed,
      checks,
      submissionDigest: rawSec.submissionDigest,
      elapsedSec: Math.floor(rawSec.elapsedSec),
      suggestedLimitSec: Math.floor(rawSec.suggestedLimitSec),
      timedOut: rawSec.timedOut,
      reviewedByType: rawSec.reviewedByType as EvidenceReviewedByType,
      ...(typeof rawSec.reviewRationale === 'string'
        ? { reviewRationale: rawSec.reviewRationale }
        : {}),
      ...(typeof rawSec.completedAt === 'number' ? { completedAt: rawSec.completedAt } : {}),
    };
  }

  const sectionList = Object.values(sections);
  for (const section of sectionList) {
    if (section.status !== 'passed') continue;
    validateExamChecks(section.sectionId, section.checks, section.score, section.criticalPassed);
    const reviewed = section.sectionId === 'design'
      ? section.reviewedByType !== 'automated' && section.reviewedByType !== 'pending' &&
        (section.reviewRationale?.trim().length ?? 0) >= 12
      : section.reviewedByType === 'automated';
    if (!reviewed || !section.submissionDigest.trim() || section.score < 16 ||
        !section.criticalPassed || section.fixtureVersion !== value.fixtureVersion) {
      throw new Error(`${context}: invalid evidence for passed ${section.sectionId} section.`);
    }
  }
  if (sectionList.reduce((sum, sec) => sum + sec.score, 0) !== value.totalScore ||
      (value.status === 'passed' && !sectionList.every((sec) => sec.status === 'passed'))) {
    throw new Error(`${context}: exam result disagrees with its sections.`);
  }

  let accommodationsNote: string | undefined;
  if (value.accommodationsNote !== undefined) {
    if (typeof value.accommodationsNote !== 'string' || value.accommodationsNote.length > 200) {
      throw new Error(`${context}.accommodationsNote must be <= 200 chars.`);
    }
    accommodationsNote = value.accommodationsNote;
  }

  let sampledSpecialties: RoleTrackId[] | undefined;
  if (value.sampledSpecialties !== undefined) {
    const rawList = validateStringArray(value.sampledSpecialties, 'sampledSpecialties', context);
    for (const r of rawList) {
      if (!VALID_ROLE_TRACKS.includes(r as RoleTrackId)) {
        throw new Error(`${context}.sampledSpecialties contains invalid role "${r}".`);
      }
    }
    sampledSpecialties = rawList as RoleTrackId[];
  }

  return {
    attemptId: value.attemptId.trim(),
    roleId: value.roleId as RoleTrackId,
    seed: Math.floor(value.seed),
    policyVersion: value.policyVersion.trim(),
    fixtureVersion: value.fixtureVersion.trim(),
    timingMode: value.timingMode as GraduationExamTimingMode,
    ...(accommodationsNote !== undefined ? { accommodationsNote } : {}),
    assisted: value.assisted,
    independentDeclared: value.independentDeclared,
    status: value.status as GraduationExamAttemptRecord['status'],
    totalScore: value.totalScore,
    maxScore: 100,
    sections,
    startedAt: value.startedAt,
    ...(typeof value.pausedAt === 'number' ? { pausedAt: value.pausedAt } : {}),
    ...(typeof value.completedAt === 'number' ? { completedAt: value.completedAt } : {}),
    ...(sampledSpecialties !== undefined ? { sampledSpecialties } : {}),
  };
}

/**
 * Atomically appends validated evidence record(s) to a ProgressSnapshot while rejecting
 * duplicate (source, taskId, attemptId) imports and enforcing bounded retention.
 */
export function appendEvidenceRecords(
  snapshot: ProgressSnapshot,
  incoming: readonly EvidenceRecord[],
  now = Date.now(),
): ProgressSnapshot {
  const existing = snapshot.evidenceRecords ?? [];
  const seenKeys = new Set(existing.map((r) => `${r.source}::${r.taskId}::${r.attemptId}`));
  const validatedIncoming: EvidenceRecord[] = [];

  for (let i = 0; i < incoming.length; i += 1) {
    const rec = validateEvidenceRecord(incoming[i], `evidence[${i}]`);
    const dedupKey = `${rec.source}::${rec.taskId}::${rec.attemptId}`;
    if (seenKeys.has(dedupKey)) {
      throw new Error(
        `Duplicate evidence import rejected: (${rec.source}, ${rec.taskId}, attemptId="${rec.attemptId}") already exists.`,
      );
    }
    seenKeys.add(dedupKey);
    validatedIncoming.push(rec);
  }

  const combined = [...existing, ...validatedIncoming].slice(-MAX_EVIDENCE_RECORDS);
  return {
    ...snapshot,
    evidenceRecords: combined,
    updatedAt: now,
  };
}

function parseTimestampMs(raw: unknown, fallback = Date.now()): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return fallback;
}

/**
 * Parses `beelzebub.practice_report.v1` emitted by `exercises/kata.py --report`.
 * Rejects non-practice runs (e.g., `--target solutions`).
 */
export function parsePracticeReportJson(
  raw: string,
  roleId: RoleTrackId = 'full-staff',
): EvidenceRecord[] {
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed practice report JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(parsed) || parsed.schema_version !== 'beelzebub.practice_report.v1') {
    throw new Error('Expected schema_version "beelzebub.practice_report.v1".');
  }
  if (parsed.target !== 'practice') {
    throw new Error(
      `Practice report target must be "practice" (got "${String(parsed.target)}"). Reference solution runs cannot earn learner credit.`,
    );
  }
  // kata.py emits tasks for both a single pack and the aggregate report.
  const entries = parsed.tasks ?? parsed.results ?? parsed.packs;
  const results = Array.isArray(entries) ? entries : typeof parsed.task_id === 'string' ? [parsed] : null;
  if (!results || results.length === 0) {
    throw new Error('Practice report contains no pack results.');
  }
  const completedAt = parseTimestampMs(parsed.generated_at ?? parsed.completed_at);
  const fixtureVersion =
    typeof parsed.fixture_version === 'string' && parsed.fixture_version.trim()
      ? parsed.fixture_version.trim()
      : '2026.12.v1';

  return results.map((entry, idx) => {
    if (!isPlainRecord(entry)) {
      throw new Error(`practice_report.results[${idx}] must be an object.`);
    }
    const rawTaskId = String(entry.task_id ?? entry.pack ?? '').trim();
    const taskId = rawTaskId.replace(/^kata:/, '');
    if (!taskId) {
      throw new Error(`practice_report.results[${idx}] missing task_id.`);
    }
    const rawTarget = String(entry.target ?? parsed.target).trim();
    if (rawTarget !== 'practice') {
      throw new Error(`practice_report.results[${idx}] target must be "practice".`);
    }
    const statusRaw = String(entry.status ?? 'failed').trim();
    const eligible = entry.eligible_for_credit === true;
    const status: EvidenceStatus =
      statusRaw === 'passed' && eligible
        ? 'passed'
        : statusRaw === 'incomplete_starter'
          ? 'incomplete_starter'
          : 'failed';
    const digest = String(entry.source_digest ?? 'sha256:unknown').trim();
    const checksRun =
      typeof entry.checks_run === 'number' && Number.isFinite(entry.checks_run)
        ? Math.max(0, Math.floor(entry.checks_run))
        : 1;
    if (status === 'passed' && (!Number.isInteger(entry.checks_run) || checksRun < 1 ||
        !/^sha256:[0-9a-f]{64}$/i.test(digest))) {
      throw new Error(`Practice pack ${taskId} needs executed checks and a source digest.`);
    }
    const entryFixture =
      typeof entry.fixture_version === 'string' && entry.fixture_version.trim()
        ? entry.fixture_version.trim()
        : fixtureVersion;
    return validateEvidenceRecord(
      {
        schemaVersion: 'beelzebub.practice_report.v1',
        policyVersion: '2026.12.v1',
        taskId,
        roleId,
        attemptId: `kata-${taskId}-${digest.slice(0, 19)}-${completedAt}`,
        source: 'kata-cli',
        target: 'practice',
        fixtureVersion: entryFixture,
        submissionDigest: digest,
        status,
        checks: [
          {
            checkId: `kata_${taskId}`,
            label: `${taskId} (${String(entry.tool ?? 'pytest')}, ${checksRun} checks)`,
            points: status === 'passed' ? 1 : 0,
            maxPoints: 1,
            critical: true,
            passed: status === 'passed',
          },
        ],
        reviewedByType: 'automated',
        completedAt,
        executionMode: 'local-cli',
      },
      `practice_report[${idx}]`,
    );
  });
}

/**
 * Parses `beelzebub.incident_report.v1` emitted by `incidents/arena.py verify --report`.
 * Only `--target work` entries can earn verified credit.
 */
export function parseIncidentReportJson(
  raw: string,
  roleId: RoleTrackId = 'full-staff',
): EvidenceRecord[] {
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed incident report JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(parsed) || parsed.schema_version !== 'beelzebub.incident_report.v1') {
    throw new Error('Expected schema_version "beelzebub.incident_report.v1".');
  }
  if (parsed.target !== 'work') {
    throw new Error(
      `Incident report target must be "work" (got "${String(parsed.target)}"). Solution runs cannot earn learner credit.`,
    );
  }
  const results = Array.isArray(parsed.results)
    ? parsed.results
    : Array.isArray(parsed.incidents)
      ? parsed.incidents
      : typeof parsed.task_id === 'string'
        ? [parsed]
        : null;
  if (!results || results.length === 0) {
    throw new Error('Incident report contains no incident results.');
  }
  const completedAt = parseTimestampMs(parsed.generated_at ?? parsed.completed_at);

  return results.map((entry, idx) => {
    if (!isPlainRecord(entry)) {
      throw new Error(`incident_report.results[${idx}] must be an object.`);
    }
    if ((entry.target ?? parsed.target) !== 'work') {
      throw new Error('Incident evidence must come from the learner work directory.');
    }
    const rawTaskId = String(entry.task_id ?? entry.incident_id ?? '').trim();
    const taskId = rawTaskId.replace(/^incident:/, '');
    if (!taskId) {
      throw new Error(`incident_report.results[${idx}] missing task_id.`);
    }
    const statusRaw = String(entry.status ?? 'failed').trim();
    const eligible = entry.eligible_for_credit === true;
    const status: EvidenceStatus =
      statusRaw === 'passed' && eligible
        ? 'passed'
        : statusRaw === 'incomplete_starter'
          ? 'incomplete_starter'
          : 'failed';
    const digest = String(entry.source_digest ?? 'sha256:unknown').trim();
    const fixtureVersion =
      typeof entry.fixture_version === 'string' && entry.fixture_version.trim()
        ? entry.fixture_version.trim()
        : '2026.12.v1';

    return validateEvidenceRecord(
      {
        schemaVersion: 'beelzebub.incident_report.v1',
        policyVersion: '2026.12.v1',
        taskId,
        roleId,
        attemptId: `inc-${taskId}-${digest.slice(0, 19)}-${completedAt}`,
        source: 'incident-cli',
        target: 'work',
        fixtureVersion,
        submissionDigest: digest,
        status,
        checks: [
          {
            checkId: `inc_${taskId}`,
            label: `Incident ${taskId} verification`,
            points: status === 'passed' ? 1 : 0,
            maxPoints: 1,
            critical: true,
            passed: status === 'passed',
          },
        ],
        reviewedByType: 'automated',
        completedAt,
        executionMode: 'local-cli',
      },
      `incident_report[${idx}]`,
    );
  });
}

/**
 * Parses `beelzebub.exam_cli_report.v1` emitted by `exercises/exam_runner.py verify --report`.
 */
export function parseExamCliReportJson(raw: string): ParsedExamCliReport {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Exam CLI report JSON is empty.');
  }
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed exam CLI report JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(parsed)) {
    throw new Error('Exam CLI report must be a JSON object.');
  }
  if (parsed.schema_version !== 'beelzebub.exam_cli_report.v1') {
    throw new Error(
      `Expected schema_version "beelzebub.exam_cli_report.v1" (got "${String(parsed.schema_version)}").`,
    );
  }
  const sectionId = parsed.section_id;
  if (sectionId !== 'python' && sectionId !== 'maintenance' && sectionId !== 'change_request') {
    throw new Error(`Unsupported exam CLI section_id "${String(sectionId)}".`);
  }
  if (
    typeof parsed.role_id !== 'string' ||
    !VALID_ROLE_TRACKS.includes(parsed.role_id as RoleTrackId)
  ) {
    throw new Error(`Invalid exam CLI role_id "${String(parsed.role_id)}".`);
  }
  const reqStr = (k: string): string => {
    const v = parsed[k];
    if (typeof v !== 'string' || v.trim().length === 0 || v.length > 160) {
      throw new Error(`Exam CLI report field "${k}" must be a non-empty string.`);
    }
    assertNoAbsoluteFilesystemPath(v, k, 'exam_cli_report');
    return v.trim();
  };
  const policyVersion = reqStr('policy_version');
  const examAttemptId = reqStr('exam_attempt_id');
  const variantId = reqStr('variant_id');
  const fixtureVersion = reqStr('fixture_version');
  const target = reqStr('target');
  const submissionDigest = reqStr('submission_digest');

  const status = parsed.status;
  if (status !== 'passed' && status !== 'failed' && status !== 'incomplete_starter') {
    throw new Error(`Invalid exam CLI status "${String(status)}".`);
  }
  if (typeof parsed.score !== 'number' || !Number.isFinite(parsed.score) || parsed.score < 0 || parsed.score > 20) {
    throw new Error('Exam CLI score must be in [0, 20].');
  }
  if (parsed.max_score !== 20) {
    throw new Error('Exam CLI max_score must be 20.');
  }
  if (typeof parsed.critical_passed !== 'boolean') {
    throw new Error('Exam CLI critical_passed must be boolean.');
  }
  if (typeof parsed.regression_test_verified !== 'boolean') {
    throw new Error('Exam CLI regression_test_verified must be boolean.');
  }
  const checks = validateEvidenceCheckList(parsed.checks, 'exam_cli_report');

  return {
    schemaVersion: 'beelzebub.exam_cli_report.v1',
    policyVersion,
    examAttemptId,
    roleId: parsed.role_id as RoleTrackId,
    sectionId,
    variantId,
    fixtureVersion,
    target,
    status,
    score: parsed.score,
    maxScore: 20,
    criticalPassed: parsed.critical_passed,
    checks,
    submissionDigest,
    regressionTestVerified: parsed.regression_test_verified,
    completedAt: parseTimestampMs(parsed.completed_at),
  };
}

/**
 * Parses `beelzebub.local_lab_report.v1` emitted by `local-labs/labctl.py verify --report`.
 */
export function parseLocalLabReportJson(
  raw: string,
  roleId: RoleTrackId = 'full-staff',
): EvidenceRecord {
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed local lab report JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(parsed) || parsed.schema_version !== 'beelzebub.local_lab_report.v1') {
    throw new Error('Expected schema_version "beelzebub.local_lab_report.v1".');
  }
  const profileId = typeof parsed.profile_id === 'string' ? parsed.profile_id.trim() : '';
  if (!profileId) {
    throw new Error('Local lab report missing profile_id.');
  }
  const execMode =
    parsed.execution_mode === 'local-service' ? 'local-service' : 'offline-fixture';
  const passed = parsed.status === 'passed' && Array.isArray(parsed.checks_run) &&
    parsed.checks_run.length > 0 && parsed.checks_run.every((c) => isPlainRecord(c) && c.passed === true);
  const digest = typeof parsed.digest === 'string' && parsed.digest.trim()
    ? parsed.digest.trim()
    : `sha256:local-${profileId}`;
  const completedAt = parseTimestampMs(parsed.completed_at);

  return validateEvidenceRecord(
    {
      schemaVersion: 'beelzebub.local_lab_report.v1',
      policyVersion: '2026.12.v1',
      taskId: `local-lab:${profileId}`,
      roleId,
      attemptId: `locallab-${profileId}-${digest.slice(0, 16)}-${completedAt}`,
      source: 'local-lab-cli',
      target: execMode,
      fixtureVersion: '2026.12.v1',
      submissionDigest: digest,
      status: passed ? 'passed' : 'failed',
      checks: [
        {
          checkId: `local_lab_${profileId}`,
          label: `Local lab ${profileId} (${execMode})`,
          points: passed ? 1 : 0,
          maxPoints: 1,
          critical: true,
          passed,
        },
      ],
      reviewedByType: 'automated',
      completedAt,
      executionMode: execMode,
    },
    'local_lab_report',
  );
}

/**
 * Parses `beelzebub.portfolio_packet.v1` emitted by D1 reviewer packet tooling.
 */
export function parsePortfolioPacketManifestJson(
  raw: string,
  roleId: RoleTrackId = 'full-staff',
): EvidenceRecord {
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed portfolio packet JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(parsed) || parsed.schema_version !== 'beelzebub.portfolio_packet.v1') {
    throw new Error('Expected schema_version "beelzebub.portfolio_packet.v1".');
  }
  const projectId = String(parsed.project_id ?? parsed.capstone_id ?? '').trim();
  if (!projectId) {
    throw new Error('Portfolio packet missing project_id.');
  }
  const digest = String(parsed.packet_digest ?? parsed.submission_digest ?? '').trim();
  if (!digest) {
    throw new Error('Portfolio packet missing packet_digest.');
  }
  const baseline = parsed.baseline_submission_digest;
  const release = parsed.release_v2_submission_digest;
  const regression = parsed.regression_test;
  const followUpVerified = parsed.follow_up_change_verified === true &&
    typeof baseline === 'string' && /^sha256:[a-f0-9]{64}$/i.test(baseline) &&
    typeof release === 'string' && /^sha256:[a-f0-9]{64}$/i.test(release) &&
    baseline !== release && isPlainRecord(regression) &&
    regression.failed_on_baseline === true && regression.passed_on_release_v2 === true;
  const passed = parsed.status === 'passed' && parsed.benchmark_reproduced === true &&
    projectId === `${parsed.capstone_id}-lifecycle` && followUpVerified &&
    Array.isArray(parsed.artifact_references) && parsed.artifact_references.length > 0;
  const completedAt = parseTimestampMs(parsed.generated_at ?? parsed.completed_at);

  return validateEvidenceRecord(
    {
      schemaVersion: 'beelzebub.portfolio_packet.v1',
      policyVersion:
        typeof parsed.policy_version === 'string' && parsed.policy_version.trim()
          ? parsed.policy_version.trim()
          : '2026.12.v1',
      taskId: projectId,
      roleId,
      attemptId: `packet-${projectId}-${digest.slice(0, 16)}-${completedAt}`,
      source: 'portfolio-packet',
      target: 'portfolio-review',
      ...(passed ? { baselineDigest: baseline, releaseDigest: release } : {}),
      fixtureVersion:
        typeof parsed.fixture_version === 'string' && parsed.fixture_version.trim()
          ? parsed.fixture_version.trim()
          : '2026.12.v1',
      submissionDigest: digest,
      status: passed ? 'passed' : 'failed',
      checks: [
        {
          checkId: 'packet_completeness',
          label: 'Sanitized reviewer packet complete',
          points: passed ? 1 : 0,
          maxPoints: 1,
          critical: true,
          passed,
        },
        {
          checkId: 'follow_up_change',
          label: 'Follow-up change & regression verified',
          points: followUpVerified ? 1 : 0,
          maxPoints: 1,
          critical: true,
          passed: followUpVerified,
        },
      ],
      reviewedByType:
        typeof parsed.reviewed_by_type === 'string' &&
        VALID_EVIDENCE_REVIEWED_BY.includes(parsed.reviewed_by_type as EvidenceReviewedByType)
          ? (parsed.reviewed_by_type as EvidenceReviewedByType)
          : 'automated',
      completedAt,
      executionMode: 'local-cli',
    },
    'portfolio_packet',
  );
}

/**
 * Dispatches any supported local CLI evidence report JSON by `schema_version`.
 */
export function parseLocalEvidenceReportJson(
  raw: string,
  roleId: RoleTrackId = 'full-staff',
): EvidenceRecord[] {
  const cleaned = stripMarkdownJsonFence(raw);
  let preview: unknown;
  try {
    preview = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Malformed evidence report JSON: ${err instanceof Error ? err.message : 'Invalid JSON'}`);
  }
  if (!isPlainRecord(preview) || typeof preview.schema_version !== 'string') {
    throw new Error(
      'Evidence report must be a JSON object with a supported "schema_version" (beelzebub.practice_report.v1, beelzebub.incident_report.v1, beelzebub.local_lab_report.v1, or beelzebub.portfolio_packet.v1).',
    );
  }
  switch (preview.schema_version) {
    case 'beelzebub.practice_report.v1':
      return parsePracticeReportJson(cleaned, roleId);
    case 'beelzebub.incident_report.v1':
      return parseIncidentReportJson(cleaned, roleId);
    case 'beelzebub.local_lab_report.v1':
      return [parseLocalLabReportJson(cleaned, roleId)];
    case 'beelzebub.portfolio_packet.v1':
      return [parsePortfolioPacketManifestJson(cleaned, roleId)];
    default:
      throw new Error(`Unsupported evidence report schema_version "${preview.schema_version}".`);
  }
}

function validateCloudAuditRecord(value: unknown, context: string): CloudLabAuditRecord {
  if (!isPlainRecord(value)) {
    throw new Error(`${context} must be a JSON object.`);
  }

  const rawLabId =
    typeof value.labId === 'string' && value.labId.trim().length > 0
      ? value.labId.trim()
      : typeof value.lab_id === 'string' && value.lab_id.trim().length > 0
        ? value.lab_id.trim()
        : '';
  if (!rawLabId) {
    throw new Error(`${context} field "labId" (or "lab_id") must be a non-empty string.`);
  }
  assertSafeMapKey(rawLabId, 'cloudLabAudits');

  const rawProjectId =
    typeof value.projectId === 'string' && value.projectId.trim().length > 0
      ? value.projectId.trim()
      : typeof value.project_id === 'string' && value.project_id.trim().length > 0
        ? value.project_id.trim()
        : '';
  if (!rawProjectId) {
    throw new Error(`${context} field "projectId" (or "project_id") must be a non-empty string.`);
  }

  const rawZeroIdle =
    typeof value.zeroBillableIdle === 'boolean'
      ? value.zeroBillableIdle
      : typeof value.zero_billable_idle === 'boolean'
        ? value.zero_billable_idle
        : null;
  if (rawZeroIdle === null) {
    throw new Error(
      `${context} field "zeroBillableIdle" (or "zero_billable_idle") must be a boolean.`,
    );
  }

  const rawDigest =
    typeof value.auditDigest === 'string' && value.auditDigest.trim().length > 0
      ? value.auditDigest.trim()
      : typeof value.audit_digest === 'string' && value.audit_digest.trim().length > 0
        ? value.audit_digest.trim()
        : '';
  if (!rawDigest) {
    throw new Error(
      `${context} field "auditDigest" (or "audit_digest") must be a non-empty string.`,
    );
  }

  let parsedCount: number | null = null;
  if (value.violationsCount !== undefined) {
    if (
      typeof value.violationsCount !== 'number' ||
      !Number.isFinite(value.violationsCount) ||
      value.violationsCount < 0
    ) {
      throw new Error(`${context} field "violationsCount" must be a finite number >= 0.`);
    }
    parsedCount = Math.floor(value.violationsCount);
  }

  let arrayCount: number | null = null;
  if (value.violations !== undefined) {
    if (!Array.isArray(value.violations)) {
      throw new Error(`${context} field "violations" must be an array when provided.`);
    }
    arrayCount = value.violations.length;
  }

  if (parsedCount !== null && arrayCount !== null && parsedCount !== arrayCount) {
    throw new Error(
      `${context} field "violationsCount" (${parsedCount}) does not match "violations" length (${arrayCount}).`,
    );
  }

  let violationsCount: number;
  if (parsedCount !== null) {
    violationsCount = parsedCount;
  } else if (arrayCount !== null) {
    violationsCount = arrayCount;
  } else {
    throw new Error(
      `${context} must provide a valid "violationsCount" (>= 0) or "violations" array.`,
    );
  }

  if (rawZeroIdle !== (violationsCount === 0)) {
    throw new Error(
      `${context} field "zeroBillableIdle" (${String(rawZeroIdle)}) contradicts violationsCount (${violationsCount}).`,
    );
  }

  let auditedAt: number;
  if (typeof value.auditedAt === 'number' && Number.isFinite(value.auditedAt)) {
    auditedAt = value.auditedAt;
  } else if (typeof value.audited_at === 'string' && value.audited_at.trim().length > 0) {
    const parsedTs = Date.parse(value.audited_at);
    auditedAt = Number.isFinite(parsedTs) ? parsedTs : Date.now();
  } else {
    auditedAt = Date.now();
  }

  return {
    labId: rawLabId,
    projectId: rawProjectId,
    zeroBillableIdle: rawZeroIdle,
    auditedAt,
    auditDigest: rawDigest,
    violationsCount,
  };
}

/**
 * Parses and strictly validates CLOUD_AUDIT.json emitted by `cloud-labs/tools/cloud_audit.py`.
 */
export function validateCloudAuditJson(raw: string, expectedLabId?: string): CloudLabAuditRecord {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Cloud audit JSON payload is empty.');
  }
  const cleaned = stripMarkdownJsonFence(raw);
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed cloud audit JSON: ${message}`);
  }
  const record = validateCloudAuditRecord(parsed, 'Cloud audit');
  if (expectedLabId && record.labId !== expectedLabId) {
    throw new Error(
      `Cloud audit labId "${record.labId}" does not match expected "${expectedLabId}".`,
    );
  }
  return record;
}

/**
 * Schedules the next spaced-repetition review using an SM-2 inspired algorithm.
 */
export function scheduleReview(
  prev: CardReviewState | undefined,
  cardId: string,
  rating: ReviewRating,
  now = Date.now(),
): CardReviewState {
  const prevReps = prev?.repetitions ?? 0;
  const prevInterval = prev?.intervalDays ?? 0;
  const prevEase = Math.max(MIN_EASE_FACTOR, prev?.easeFactor ?? DEFAULT_EASE_FACTOR);

  let repetitions: number;
  let intervalDays: number;
  let easeFactor: number;

  switch (rating) {
    case 'again':
      repetitions = 0;
      intervalDays = 1;
      easeFactor = roundEase(Math.max(MIN_EASE_FACTOR, prevEase - 0.2));
      break;
    case 'hard':
      repetitions = prevReps === 0 ? 1 : prevReps + 1;
      intervalDays = prevReps === 0 ? 1 : Math.max(1, Math.round(prevInterval * 1.2));
      easeFactor = roundEase(Math.max(MIN_EASE_FACTOR, prevEase - 0.15));
      break;
    case 'good':
      repetitions = prevReps + 1;
      if (prevReps === 0) {
        intervalDays = 1;
      } else if (prevReps === 1) {
        intervalDays = 6;
      } else {
        intervalDays = Math.max(1, Math.round(prevInterval * prevEase));
      }
      easeFactor = roundEase(prevEase);
      break;
    case 'easy':
      easeFactor = roundEase(prevEase + 0.15);
      repetitions = prevReps + 1;
      if (prevReps === 0) {
        intervalDays = 4;
      } else if (prevReps === 1) {
        intervalDays = 8;
      } else {
        intervalDays = Math.max(1, Math.round(prevInterval * easeFactor * 1.3));
      }
      break;
  }

  return {
    cardId,
    repetitions,
    intervalDays,
    easeFactor,
    dueAt: now + intervalDays * DAY_MS,
    lastRating: rating,
  };
}

export function createInitialProgress(now = Date.now()): ProgressSnapshot {
  return {
    version: 2,
    completedActivities: [],
    solvedDrills: {},
    cardReviews: {},
    completedChapters: [],
    quizScores: {},
    capstoneGrades: {},
    unlockAllCards: false,
    updatedAt: now,
  };
}

export function loadProgress(): ProgressSnapshot {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return createInitialProgress();
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialProgress();
    }
    return importProgressJson(raw);
  } catch {
    return createInitialProgress();
  }
}

export interface SaveProgressResult {
  ok: boolean;
  error?: 'unavailable' | 'quota_exceeded' | 'unknown';
  message?: string;
}

export function saveProgressWithResult(snapshot: ProgressSnapshot): SaveProgressResult {
  const storage = getSafeLocalStorage();
  if (!storage) {
    return {
      ok: false,
      error: 'unavailable',
      message: 'Browser localStorage is unavailable. Export your progress JSON to preserve your work.',
    };
  }
  try {
    storage.setItem(STORAGE_KEY, exportProgressJson(snapshot));
    return { ok: true };
  } catch (err) {
    const isQuota =
      err instanceof Error &&
      (/quota|storage|exceeded|full/i.test(err.name) || /quota|storage/i.test(err.message));
    return {
      ok: false,
      error: isQuota ? 'quota_exceeded' : 'unknown',
      message: isQuota
        ? 'Browser storage quota was exceeded. Export your progress JSON now to avoid losing updates.'
        : 'Unable to persist progress to browser storage. Export your progress JSON as a backup.',
    };
  }
}

export function saveProgress(snapshot: ProgressSnapshot): void {
  saveProgressWithResult(snapshot);
}

export function exportProgressJson(snapshot: ProgressSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function importProgressJson(raw: string): ProgressSnapshot {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error('Progress JSON payload is empty.');
  }
  if (raw.length > MAX_PROGRESS_PAYLOAD_BYTES) {
    throw new Error(
      `Progress JSON payload exceeds maximum allowed size (${MAX_PROGRESS_PAYLOAD_BYTES} bytes).`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
    throw new Error(`Malformed progress JSON: ${message}`);
  }

  if (!isPlainRecord(parsed)) {
    throw new Error('Progress snapshot must be a JSON object.');
  }

  if (parsed.version !== 1 && parsed.version !== 2) {
    throw new Error(
      `Unsupported progress version: ${String(parsed.version)}. Expected 1 or 2.`,
    );
  }

  if (!Array.isArray(parsed.completedActivities)) {
    throw new Error('Progress field "completedActivities" must be an array of activity IDs.');
  }

  const seenActivities = new Set<string>();
  const completedActivities: string[] = [];
  for (const item of parsed.completedActivities) {
    if (typeof item !== 'string' || item.trim().length === 0) {
      throw new Error('Every entry in "completedActivities" must be a non-empty string.');
    }
    if (!seenActivities.has(item)) {
      seenActivities.add(item);
      completedActivities.push(item);
    }
  }

  if (!isPlainRecord(parsed.solvedDrills)) {
    throw new Error('Progress field "solvedDrills" must be an object map.');
  }

  const solvedDrills: Record<string, SolvedDrillRecord> = {};
  for (const [drillId, value] of Object.entries(parsed.solvedDrills)) {
    assertSafeMapKey(drillId, 'solvedDrills');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid solvedDrills entry for "${drillId}".`);
    }
    if (
      typeof value.attempts !== 'number' ||
      !Number.isFinite(value.attempts) ||
      value.attempts < 0
    ) {
      throw new Error(`Invalid "attempts" count for drill "${drillId}".`);
    }
    if (typeof value.solvedAt !== 'number' || !Number.isFinite(value.solvedAt)) {
      throw new Error(`Invalid "solvedAt" timestamp for drill "${drillId}".`);
    }
    solvedDrills[drillId] = {
      attempts: Math.floor(value.attempts),
      solvedAt: value.solvedAt,
    };
  }

  if (!isPlainRecord(parsed.cardReviews)) {
    throw new Error('Progress field "cardReviews" must be an object map.');
  }

  const cardReviews: Record<string, CardReviewState> = {};
  for (const [cardKey, value] of Object.entries(parsed.cardReviews)) {
    assertSafeMapKey(cardKey, 'cardReviews');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid cardReviews entry for "${cardKey}".`);
    }
    if (typeof value.cardId !== 'string' || value.cardId.length === 0) {
      throw new Error(`Invalid "cardId" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.repetitions !== 'number' ||
      !Number.isFinite(value.repetitions) ||
      value.repetitions < 0
    ) {
      throw new Error(`Invalid "repetitions" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.intervalDays !== 'number' ||
      !Number.isFinite(value.intervalDays) ||
      value.intervalDays < 0
    ) {
      throw new Error(`Invalid "intervalDays" in cardReviews["${cardKey}"].`);
    }
    if (
      typeof value.easeFactor !== 'number' ||
      !Number.isFinite(value.easeFactor) ||
      value.easeFactor < MIN_EASE_FACTOR
    ) {
      throw new Error(`Invalid "easeFactor" in cardReviews["${cardKey}"].`);
    }
    if (typeof value.dueAt !== 'number' || !Number.isFinite(value.dueAt)) {
      throw new Error(`Invalid "dueAt" in cardReviews["${cardKey}"].`);
    }

    let lastRating: ReviewRating | undefined;
    if (value.lastRating !== undefined) {
      if (
        typeof value.lastRating !== 'string' ||
        !VALID_RATINGS.includes(value.lastRating as ReviewRating)
      ) {
        throw new Error(`Invalid "lastRating" in cardReviews["${cardKey}"].`);
      }
      lastRating = value.lastRating as ReviewRating;
    }

    cardReviews[cardKey] = {
      cardId: value.cardId,
      repetitions: Math.floor(value.repetitions),
      intervalDays: value.intervalDays,
      easeFactor: roundEase(value.easeFactor),
      dueAt: value.dueAt,
      ...(lastRating !== undefined ? { lastRating } : {}),
    };
  }

  if (typeof parsed.updatedAt !== 'number' || !Number.isFinite(parsed.updatedAt)) {
    throw new Error('Progress field "updatedAt" must be a finite timestamp.');
  }

  if (parsed.version === 1) {
    return {
      version: 2,
      completedActivities,
      solvedDrills,
      cardReviews,
      completedChapters: [],
      quizScores: {},
      capstoneGrades: {},
      unlockAllCards: false,
      updatedAt: parsed.updatedAt,
    };
  }

  // Strict v2 field validation
  if (!Array.isArray(parsed.completedChapters)) {
    throw new Error('Progress field "completedChapters" must be an array of chapter IDs.');
  }

  const seenChapters = new Set<string>();
  const completedChapters: string[] = [];
  for (const chapterId of parsed.completedChapters) {
    if (typeof chapterId !== 'string' || chapterId.trim().length === 0) {
      throw new Error('Every entry in "completedChapters" must be a non-empty string.');
    }
    if (!seenChapters.has(chapterId)) {
      seenChapters.add(chapterId);
      completedChapters.push(chapterId);
    }
  }

  if (!isPlainRecord(parsed.quizScores)) {
    throw new Error('Progress field "quizScores" must be an object map.');
  }

  const quizScores: Record<string, ChapterQuizRecord> = {};
  for (const [chapterId, value] of Object.entries(parsed.quizScores)) {
    assertSafeMapKey(chapterId, 'quizScores');
    if (!isPlainRecord(value)) {
      throw new Error(`Invalid quizScores entry for "${chapterId}".`);
    }
    if (typeof value.score !== 'number' || !Number.isFinite(value.score) || value.score < 0) {
      throw new Error(`Invalid "score" in quizScores["${chapterId}"].`);
    }
    if (typeof value.total !== 'number' || !Number.isFinite(value.total) || value.total < 0) {
      throw new Error(`Invalid "total" in quizScores["${chapterId}"].`);
    }
    if (value.score > value.total) {
      throw new Error(
        `Invalid quizScores["${chapterId}"]: score (${value.score}) exceeds total (${value.total}).`,
      );
    }
    if (typeof value.passedAt !== 'number' || !Number.isFinite(value.passedAt)) {
      throw new Error(`Invalid "passedAt" in quizScores["${chapterId}"].`);
    }
    quizScores[chapterId] = {
      score: Math.floor(value.score),
      total: Math.floor(value.total),
      passedAt: value.passedAt,
    };
  }

  if (!isPlainRecord(parsed.capstoneGrades)) {
    throw new Error('Progress field "capstoneGrades" must be an object map.');
  }

  const capstoneGrades: Record<string, CapstoneGradeRecord> = {};
  for (const [capstoneKey, value] of Object.entries(parsed.capstoneGrades)) {
    assertSafeMapKey(capstoneKey, 'capstoneGrades');
    const validated = validateCapstoneGradeRecord(
      value,
      `capstoneGrades["${capstoneKey}"]`,
      {
        allowMissingOptionalArrays: false,
        allowMissingGradedAt: false,
      },
    );
    if (capstoneKey !== validated.capstoneId) {
      throw new Error(
        `Invalid capstoneGrades["${capstoneKey}"]: key does not match capstoneId "${validated.capstoneId}".`,
      );
    }
    capstoneGrades[capstoneKey] = validated;
  }

  if (typeof parsed.unlockAllCards !== 'boolean') {
    throw new Error('Progress field "unlockAllCards" must be a boolean.');
  }

  let frugalLabProfile: boolean | undefined;
  if (parsed.frugalLabProfile !== undefined) {
    if (typeof parsed.frugalLabProfile !== 'boolean') {
      throw new Error('Progress field "frugalLabProfile" must be a boolean when present.');
    }
    frugalLabProfile = parsed.frugalLabProfile;
  }

  let lastChapterId: string | undefined;
  if (parsed.lastChapterId !== undefined) {
    if (typeof parsed.lastChapterId !== 'string' || parsed.lastChapterId.trim().length === 0) {
      throw new Error('Progress field "lastChapterId" must be a non-empty string when present.');
    }
    lastChapterId = parsed.lastChapterId;
  }

  let activeRoleTrack: RoleTrackId | undefined;
  if (parsed.activeRoleTrack !== undefined) {
    if (
      typeof parsed.activeRoleTrack !== 'string' ||
      !VALID_ROLE_TRACKS.includes(parsed.activeRoleTrack as RoleTrackId)
    ) {
      throw new Error(
        `Progress field "activeRoleTrack" must be one of: ${VALID_ROLE_TRACKS.join(', ')}.`,
      );
    }
    activeRoleTrack = parsed.activeRoleTrack as RoleTrackId;
  }

  let gcpBudgetMode: GcpBudgetMode | undefined;
  if (parsed.gcpBudgetMode !== undefined) {
    if (
      typeof parsed.gcpBudgetMode !== 'string' ||
      !VALID_GCP_BUDGET_MODES.includes(parsed.gcpBudgetMode as GcpBudgetMode)
    ) {
      throw new Error(
        `Progress field "gcpBudgetMode" must be one of: ${VALID_GCP_BUDGET_MODES.join(', ')}.`,
      );
    }
    gcpBudgetMode = parsed.gcpBudgetMode as GcpBudgetMode;
  }

  let diagnosticResult: DiagnosticResultRecord | undefined;
  if (parsed.diagnosticResult !== undefined) {
    if (!isPlainRecord(parsed.diagnosticResult)) {
      throw new Error('Progress field "diagnosticResult" must be an object when present.');
    }
    const diag = parsed.diagnosticResult;
    if (typeof diag.takenAt !== 'number' || !Number.isFinite(diag.takenAt)) {
      throw new Error('diagnosticResult.takenAt must be a finite timestamp.');
    }
    if (
      typeof diag.totalCorrect !== 'number' ||
      !Number.isFinite(diag.totalCorrect) ||
      diag.totalCorrect < 0
    ) {
      throw new Error('diagnosticResult.totalCorrect must be >= 0.');
    }
    if (
      typeof diag.totalQuestions !== 'number' ||
      !Number.isFinite(diag.totalQuestions) ||
      diag.totalQuestions <= 0
    ) {
      throw new Error('diagnosticResult.totalQuestions must be > 0.');
    }
    if (!isPlainRecord(diag.actScores)) {
      throw new Error('diagnosticResult.actScores must be an object map.');
    }
    const actScores: Record<string, { correct: number; total: number }> = {};
    for (const [actKey, scoreVal] of Object.entries(diag.actScores)) {
      assertSafeMapKey(actKey, 'diagnosticResult.actScores');
      if (
        !isPlainRecord(scoreVal) ||
        typeof scoreVal.correct !== 'number' ||
        !Number.isFinite(scoreVal.correct) ||
        scoreVal.correct < 0 ||
        typeof scoreVal.total !== 'number' ||
        !Number.isFinite(scoreVal.total) ||
        scoreVal.total < 0 ||
        scoreVal.correct > scoreVal.total
      ) {
        throw new Error(`Invalid diagnosticResult.actScores entry for "${actKey}".`);
      }
      actScores[actKey] = {
        correct: Math.floor(scoreVal.correct),
        total: Math.floor(scoreVal.total),
      };
    }
    const recommendedChapters = validateStringArray(
      diag.recommendedChapters ?? [],
      'recommendedChapters',
      'diagnosticResult',
    );
    diagnosticResult = {
      takenAt: diag.takenAt,
      totalCorrect: Math.floor(diag.totalCorrect),
      totalQuestions: Math.floor(diag.totalQuestions),
      actScores,
      recommendedChapters,
    };
  }

  let interviewHistory: InterviewAttemptRecord[] | undefined;
  if (parsed.interviewHistory !== undefined) {
    if (!Array.isArray(parsed.interviewHistory)) {
      throw new Error('Progress field "interviewHistory" must be an array when present.');
    }
    interviewHistory = parsed.interviewHistory.map((item, idx) => {
      if (!isPlainRecord(item)) {
        throw new Error(`interviewHistory[${idx}] must be an object.`);
      }
      const numFields = [
        'takenAt',
        'durationSec',
        'scorePct',
        'drillsPassed',
        'sqlPassed',
        'designPassed',
        'cardsReviewed',
      ] as const;
      for (const field of numFields) {
        const v = item[field];
        if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
          throw new Error(`interviewHistory[${idx}].${field} must be a finite number >= 0.`);
        }
      }
      const baseRecord: InterviewAttemptRecord = {
        takenAt: item.takenAt as number,
        durationSec: Math.floor(item.durationSec as number),
        scorePct: Math.min(100, Math.round(item.scorePct as number)),
        drillsPassed: Math.floor(item.drillsPassed as number),
        sqlPassed: Math.floor(item.sqlPassed as number),
        designPassed: Math.floor(item.designPassed as number),
        cardsReviewed: Math.floor(item.cardsReviewed as number),
      };

      if (item.rawScorePct !== undefined) {
        if (
          typeof item.rawScorePct !== 'number' ||
          !Number.isFinite(item.rawScorePct) ||
          item.rawScorePct < 0 ||
          item.rawScorePct > 100
        ) {
          throw new Error(
            `interviewHistory[${idx}].rawScorePct must be a finite number in [0, 100].`,
          );
        }
        baseRecord.rawScorePct = Math.round(item.rawScorePct * 100) / 100;
      }

      if (item.attemptId !== undefined) {
        if (
          typeof item.attemptId !== 'string' ||
          item.attemptId.trim().length === 0 ||
          item.attemptId.length > 120
        ) {
          throw new Error(
            `interviewHistory[${idx}].attemptId must be a non-empty string (<= 120 chars).`,
          );
        }
        baseRecord.attemptId = item.attemptId.trim();
      }

      if (item.scoringVersion !== undefined) {
        if (item.scoringVersion !== 'v2-exec-sql') {
          throw new Error(
            `interviewHistory[${idx}].scoringVersion "${String(item.scoringVersion)}" is unsupported.`,
          );
        }
        baseRecord.scoringVersion = 'v2-exec-sql';
      }

      if (item.fixtureVersion !== undefined) {
        if (
          typeof item.fixtureVersion !== 'string' ||
          item.fixtureVersion.trim().length === 0 ||
          item.fixtureVersion.length > 64
        ) {
          throw new Error(
            `interviewHistory[${idx}].fixtureVersion must be a non-empty string (<= 64 chars).`,
          );
        }
        baseRecord.fixtureVersion = item.fixtureVersion.trim();
      }

      if (item.outcome !== undefined) {
        if (
          typeof item.outcome !== 'string' ||
          !VALID_SPRINT_OUTCOMES.includes(item.outcome as SprintOutcome)
        ) {
          throw new Error(
            `interviewHistory[${idx}].outcome must be one of: ${VALID_SPRINT_OUTCOMES.join(', ')}.`,
          );
        }
        baseRecord.outcome = item.outcome as SprintOutcome;
      }

      if (item.reasonCodes !== undefined) {
        const codes = validateStringArray(
          item.reasonCodes,
          'reasonCodes',
          `interviewHistory[${idx}]`,
        );
        if (codes.length > 24 || codes.some((c) => c.trim().length === 0 || c.length > 80)) {
          throw new Error(
            `interviewHistory[${idx}].reasonCodes entries must be non-empty strings (max 24).`,
          );
        }
        baseRecord.reasonCodes = codes.map((c) => c.trim());
      }

      if (item.sectionSummary !== undefined) {
        const rawSec = item.sectionSummary;
        if (!isPlainRecord(rawSec)) {
          throw new Error(`interviewHistory[${idx}].sectionSummary must be an object.`);
        }
        const checkPair = (obj: unknown, name: string): { passed: number; total: number } => {
          if (
            !isPlainRecord(obj) ||
            typeof obj.passed !== 'number' ||
            !Number.isFinite(obj.passed) ||
            obj.passed < 0 ||
            typeof obj.total !== 'number' ||
            !Number.isFinite(obj.total) ||
            obj.total < 0 ||
            obj.passed > obj.total
          ) {
            throw new Error(`Invalid interviewHistory[${idx}].sectionSummary.${name}.`);
          }
          return { passed: Math.floor(obj.passed), total: Math.floor(obj.total) };
        };
        const drills = checkPair(rawSec.drills, 'drills');
        const sqlPair = checkPair(rawSec.sql, 'sql');
        const rawSql = rawSec.sql as Record<string, unknown>;
        if (
          typeof rawSql.verified !== 'number' ||
          !Number.isFinite(rawSql.verified) ||
          rawSql.verified < 0 ||
          rawSql.verified > sqlPair.total
        ) {
          throw new Error(`Invalid interviewHistory[${idx}].sectionSummary.sql.verified.`);
        }
        if (!Array.isArray(rawSql.outcomes) || rawSql.outcomes.length > 16) {
          throw new Error(`Invalid interviewHistory[${idx}].sectionSummary.sql.outcomes.`);
        }
        const outcomes: SqlAttemptOutcomeSummary[] = rawSql.outcomes.map((o, oIdx) => {
          if (
            !isPlainRecord(o) ||
            typeof o.challengeId !== 'string' ||
            o.challengeId.trim().length === 0 ||
            typeof o.outcome !== 'string' ||
            !VALID_SQL_OUTCOME_KINDS.includes(o.outcome as SqlAttemptOutcomeKind) ||
            typeof o.diagnosticCategory !== 'string' ||
            o.diagnosticCategory.trim().length === 0
          ) {
            throw new Error(
              `Invalid interviewHistory[${idx}].sectionSummary.sql.outcomes[${oIdx}].`,
            );
          }
          return {
            challengeId: o.challengeId.trim(),
            outcome: o.outcome as SqlAttemptOutcomeKind,
            diagnosticCategory: o.diagnosticCategory.trim(),
          };
        });
        const designPair = checkPair(rawSec.design, 'design');
        const rawDesign = rawSec.design as Record<string, unknown>;
        if (
          typeof rawDesign.scorePct !== 'number' ||
          !Number.isFinite(rawDesign.scorePct) ||
          rawDesign.scorePct < 0 ||
          rawDesign.scorePct > 100
        ) {
          throw new Error(`Invalid interviewHistory[${idx}].sectionSummary.design.scorePct.`);
        }
        const flashcardsPair = checkPair(rawSec.flashcards, 'flashcards');
        const sectionSummary: InterviewAttemptSectionSummary = {
          drills,
          sql: {
            ...sqlPair,
            verified: Math.floor(rawSql.verified),
            outcomes,
          },
          design: {
            ...designPair,
            scorePct: Math.round(rawDesign.scorePct),
            rubricCoverageOnly: true,
          },
          flashcards: {
            ...flashcardsPair,
            selfRated: true,
          },
        };
        baseRecord.sectionSummary = sectionSummary;
      }

      return baseRecord;
    });
  }

  let cloudLabAudits: Record<string, CloudLabAuditRecord> | undefined;
  if (parsed.cloudLabAudits !== undefined) {
    if (!isPlainRecord(parsed.cloudLabAudits)) {
      throw new Error('Progress field "cloudLabAudits" must be an object map.');
    }
    cloudLabAudits = {};
    for (const [labKey, auditVal] of Object.entries(parsed.cloudLabAudits)) {
      assertSafeMapKey(labKey, 'cloudLabAudits');
      const validated = validateCloudAuditRecord(auditVal, `cloudLabAudits["${labKey}"]`);
      if (labKey !== validated.labId) {
        throw new Error(
          `Invalid cloudLabAudits["${labKey}"]: key does not match labId "${validated.labId}".`,
        );
      }
      cloudLabAudits[labKey] = validated;
    }
  }

  let capstoneVerifyReports: Record<string, CapstoneVerifyReportSummary> | undefined;
  if (parsed.capstoneVerifyReports !== undefined) {
    if (!isPlainRecord(parsed.capstoneVerifyReports)) {
      throw new Error('Progress field "capstoneVerifyReports" must be an object map.');
    }
    capstoneVerifyReports = {};
    for (const [capKey, verifyVal] of Object.entries(parsed.capstoneVerifyReports)) {
      assertSafeMapKey(capKey, 'capstoneVerifyReports');
      const validated = validateCapstoneVerifyReportRecord(
        verifyVal,
        `capstoneVerifyReports["${capKey}"]`,
      );
      if (capKey !== validated.capstoneId) {
        throw new Error(
          `Invalid capstoneVerifyReports["${capKey}"]: key does not match capstoneId "${validated.capstoneId}".`,
        );
      }
      capstoneVerifyReports[capKey] = validated;
    }
  }

  let capstoneGradeHistory: CapstoneGradeRecord[] | undefined;
  if (parsed.capstoneGradeHistory !== undefined) {
    if (!Array.isArray(parsed.capstoneGradeHistory)) {
      throw new Error('Progress field "capstoneGradeHistory" must be an array when present.');
    }
    if (parsed.capstoneGradeHistory.length > MAX_CAPSTONE_GRADE_HISTORY) {
      throw new Error(
        `Progress field "capstoneGradeHistory" exceeds retention limit (${MAX_CAPSTONE_GRADE_HISTORY}).`,
      );
    }
    capstoneGradeHistory = parsed.capstoneGradeHistory.map((item, idx) =>
      validateCapstoneGradeRecord(item, `capstoneGradeHistory[${idx}]`, {
        allowMissingOptionalArrays: false,
        allowMissingGradedAt: false,
      }),
    );
  }

  // Recheck the binding even when the files arrive embedded in a saved snapshot.
  for (const [id, grade] of Object.entries(capstoneGrades)) {
    if (!grade.verifiedByVerifier) continue;
    const report = capstoneVerifyReports?.[id];
    if (!report) throw new Error(`Missing verification report for ${id}.`);
    const pair = validatePairedCapstoneSubmission(JSON.stringify(report), JSON.stringify(grade));
    if (!pair.gradeRecord.verifiedByVerifier) throw new Error(`Unverified capstone evidence for ${id}.`);
    capstoneGrades[id] = pair.gradeRecord;
  }

  let evidenceRecords: EvidenceRecord[] | undefined;
  if (parsed.evidenceRecords !== undefined) {
    if (!Array.isArray(parsed.evidenceRecords)) {
      throw new Error('Progress field "evidenceRecords" must be an array when present.');
    }
    if (parsed.evidenceRecords.length > MAX_EVIDENCE_RECORDS) {
      throw new Error(
        `Progress field "evidenceRecords" exceeds retention limit (${MAX_EVIDENCE_RECORDS}).`,
      );
    }
    const seenEvidenceKeys = new Set<string>();
    evidenceRecords = parsed.evidenceRecords.map((item, idx) => {
      const validated = validateEvidenceRecord(item, `evidenceRecords[${idx}]`);
      const dedupKey = `${validated.source}::${validated.taskId}::${validated.attemptId}`;
      if (seenEvidenceKeys.has(dedupKey)) {
        throw new Error(
          `Duplicate evidenceRecords entry at index ${idx} (${validated.source}, ${validated.taskId}, ${validated.attemptId}).`,
        );
      }
      seenEvidenceKeys.add(dedupKey);
      return validated;
    });
  }

  let graduationExamAttempts: GraduationExamAttemptRecord[] | undefined;
  if (parsed.graduationExamAttempts !== undefined) {
    if (!Array.isArray(parsed.graduationExamAttempts)) {
      throw new Error('Progress field "graduationExamAttempts" must be an array when present.');
    }
    if (parsed.graduationExamAttempts.length > MAX_GRADUATION_EXAM_ATTEMPTS) {
      throw new Error(
        `Progress field "graduationExamAttempts" exceeds retention limit (${MAX_GRADUATION_EXAM_ATTEMPTS}).`,
      );
    }
    const seenAttempts = new Set<string>();
    graduationExamAttempts = parsed.graduationExamAttempts.map((item, idx) => {
      const validated = validateGraduationExamAttemptRecord(
        item,
        `graduationExamAttempts[${idx}]`,
      );
      if (seenAttempts.has(validated.attemptId)) {
        throw new Error(
          `Duplicate graduationExamAttempts entry "${validated.attemptId}" at index ${idx}.`,
        );
      }
      seenAttempts.add(validated.attemptId);
      return validated;
    });
  }

  let activeGraduationExam: GraduationExamAttemptRecord | undefined;
  if (parsed.activeGraduationExam !== undefined) {
    activeGraduationExam = validateGraduationExamAttemptRecord(
      parsed.activeGraduationExam,
      'activeGraduationExam',
    );
  }

  let completedSupplementalLessons: string[] | undefined;
  if (parsed.completedSupplementalLessons !== undefined) {
    const rawSupp = validateStringArray(
      parsed.completedSupplementalLessons,
      'completedSupplementalLessons',
      'Progress',
    );
    const seenSupp = new Set<string>();
    completedSupplementalLessons = [];
    for (const id of rawSupp) {
      const trimmed = id.trim();
      if (trimmed.length === 0 || trimmed.length > 80) {
        throw new Error('Every entry in "completedSupplementalLessons" must be a non-empty ID.');
      }
      if (!seenSupp.has(trimmed)) {
        seenSupp.add(trimmed);
        completedSupplementalLessons.push(trimmed);
      }
    }
  }

  let lastSupplementalLessonId: string | undefined;
  if (parsed.lastSupplementalLessonId !== undefined) {
    if (
      typeof parsed.lastSupplementalLessonId !== 'string' ||
      parsed.lastSupplementalLessonId.trim().length === 0 ||
      parsed.lastSupplementalLessonId.length > 80
    ) {
      throw new Error(
        'Progress field "lastSupplementalLessonId" must be a non-empty string when present.',
      );
    }
    lastSupplementalLessonId = parsed.lastSupplementalLessonId.trim();
  }

  return {
    version: 2,
    completedActivities,
    solvedDrills,
    cardReviews,
    completedChapters,
    quizScores,
    capstoneGrades,
    ...(capstoneVerifyReports !== undefined ? { capstoneVerifyReports } : {}),
    ...(capstoneGradeHistory !== undefined ? { capstoneGradeHistory } : {}),
    ...(evidenceRecords !== undefined ? { evidenceRecords } : {}),
    ...(graduationExamAttempts !== undefined ? { graduationExamAttempts } : {}),
    ...(activeGraduationExam !== undefined ? { activeGraduationExam } : {}),
    ...(completedSupplementalLessons !== undefined ? { completedSupplementalLessons } : {}),
    ...(lastSupplementalLessonId !== undefined ? { lastSupplementalLessonId } : {}),
    unlockAllCards: parsed.unlockAllCards,
    ...(frugalLabProfile !== undefined ? { frugalLabProfile } : {}),
    ...(activeRoleTrack !== undefined ? { activeRoleTrack } : {}),
    ...(gcpBudgetMode !== undefined ? { gcpBudgetMode } : {}),
    ...(diagnosticResult !== undefined ? { diagnosticResult } : {}),
    ...(interviewHistory !== undefined ? { interviewHistory } : {}),
    ...(cloudLabAudits !== undefined ? { cloudLabAudits } : {}),
    ...(lastChapterId !== undefined ? { lastChapterId } : {}),
    updatedAt: parsed.updatedAt,
  };
}

/**
 * Returns cards whose review is overdue (`dueAt <= now`) or unseen (`reviews[id]` missing),
 * ordered with overdue reviewed cards first (earliest dueAt first), then unseen cards.
 */
export function getDueCards(
  cards: Flashcard[],
  reviews: Record<string, CardReviewState>,
  now = Date.now(),
): Flashcard[] {
  const overdue: Array<{ card: Flashcard; dueAt: number }> = [];
  const unseen: Flashcard[] = [];

  for (const card of cards) {
    const state = reviews[card.id];
    if (!state) {
      unseen.push(card);
    } else if (state.dueAt <= now) {
      overdue.push({ card, dueAt: state.dueAt });
    }
  }

  overdue.sort((a, b) => a.dueAt - b.dueAt);
  return [...overdue.map((item) => item.card), ...unseen];
}

/**
 * Filters flashcards to the learner's unlocked academy chapters unless `unlockAll` is enabled.
 */
export function getUnlockedCards(
  allCards: Flashcard[],
  unlockedCardIds: Set<string>,
  unlockAll: boolean,
): Flashcard[] {
  if (unlockAll) {
    return [...allCards];
  }
  return allCards.filter((card) => unlockedCardIds.has(card.id));
}

export function computeMasteryStats(
  snapshot: ProgressSnapshot,
  allCards: Flashcard[],
  totalDrills: number,
  now = Date.now(),
): {
  activitiesCount: number;
  drillsSolvedCount: number;
  reviewedCardsCount: number;
  dueCardsCount: number;
  masteredCardsCount: number;
} {
  const activitiesCount = snapshot.completedActivities.length;
  const drillsSolvedCount = Math.min(
    Object.keys(snapshot.solvedDrills).length,
    Math.max(0, totalDrills),
  );

  let reviewedCardsCount = 0;
  let masteredCardsCount = 0;

  for (const card of allCards) {
    const review = snapshot.cardReviews[card.id];
    if (review) {
      reviewedCardsCount += 1;
      if (review.repetitions >= 2 && review.intervalDays >= 6) {
        masteredCardsCount += 1;
      }
    }
  }

  const dueCardsCount = getDueCards(allCards, snapshot.cardReviews, now).length;

  return {
    activitiesCount,
    drillsSolvedCount,
    reviewedCardsCount,
    dueCardsCount,
    masteredCardsCount,
  };
}
