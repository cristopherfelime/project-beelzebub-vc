import { validateExamChecks } from './examChecks';
import {
  EXAM_CLI_VARIANTS,
  EXAM_DESIGN_VARIANTS,
  EXAM_SQL_VARIANTS,
  GRADUATION_EXAM_FIXTURE_VERSION,
} from '../data/graduationExamBank';
import type {
  EvidenceCheckSummary,
  EvidenceRecord,
  EvidenceReviewedByType,
  GraduationExamAttemptRecord,
  GraduationExamSectionId,
  GraduationExamSectionResult,
  GraduationExamTimingMode,
  RoleTrackId,
} from '../types/sandbox';

export const EXAM_POLICY_VERSION = '2026.12.v1';
export const EXAM_FIXTURE_VERSION = GRADUATION_EXAM_FIXTURE_VERSION;
export const EXAM_SECTION_MIN_SCORE = 16;

export const EXAM_SECTION_ORDER: readonly GraduationExamSectionId[] = [
  'sql',
  'python',
  'maintenance',
  'design',
  'change_request',
];

export const EXAM_SECTION_TIMERS_SEC: Record<GraduationExamSectionId, number> = {
  sql: 20 * 60,
  python: 35 * 60,
  maintenance: 40 * 60,
  design: 20 * 60,
  change_request: 45 * 60,
};

export interface ParsedExamCliReport {
  schemaVersion: 'beelzebub.exam_cli_report.v1';
  policyVersion: string;
  examAttemptId: string;
  roleId: RoleTrackId;
  sectionId: 'python' | 'maintenance' | 'change_request';
  variantId: string;
  fixtureVersion: string;
  target: string;
  status: 'passed' | 'failed' | 'incomplete_starter';
  score: number;
  maxScore: 20;
  criticalPassed: boolean;
  checks: EvidenceCheckSummary[];
  submissionDigest: string;
  regressionTestVerified: boolean;
  completedAt: number;
}

function deterministicIndex(seed: number, salt: number, length: number): number {
  const mixed = Math.abs((seed * 2654435761 + salt * 40503) | 0);
  return mixed % Math.max(1, length);
}

function pickVariantAvoidingRecent<T extends { variantId: string; roles: readonly RoleTrackId[] }>(
  pool: readonly T[],
  roleId: RoleTrackId,
  seed: number,
  salt: number,
  avoidIds: ReadonlySet<string>,
): T {
  const roleScoped = pool.filter((item) => item.roles.includes(roleId));
  const candidates = roleScoped.length > 0 ? roleScoped : [...pool];
  const fresh = candidates.filter((item) => !avoidIds.has(item.variantId));
  const finalPool = fresh.length > 0 ? fresh : candidates;
  return finalPool[deterministicIndex(seed, salt, finalPool.length)];
}

export function createGraduationExamAttempt(params: {
  roleId: RoleTrackId;
  seed: number;
  timingMode: GraduationExamTimingMode;
  priorAttempts?: readonly GraduationExamAttemptRecord[];
  accommodationsNote?: string;
  assisted?: boolean;
  independentDeclared?: boolean;
  now?: number;
}): GraduationExamAttemptRecord {
  const now = params.now ?? Date.now();
  const lastAttempt =
    params.priorAttempts && params.priorAttempts.length > 0
      ? params.priorAttempts[params.priorAttempts.length - 1]
      : undefined;

  const avoidSql = new Set(lastAttempt ? [lastAttempt.sections.sql.variantId] : []);
  const avoidPy = new Set(lastAttempt ? [lastAttempt.sections.python.variantId] : []);
  const avoidMaint = new Set(lastAttempt ? [lastAttempt.sections.maintenance.variantId] : []);
  const avoidDesign = new Set(lastAttempt ? [lastAttempt.sections.design.variantId] : []);
  const avoidChange = new Set(lastAttempt ? [lastAttempt.sections.change_request.variantId] : []);

  const sqlVariant = pickVariantAvoidingRecent(
    EXAM_SQL_VARIANTS,
    params.roleId,
    params.seed,
    11,
    avoidSql,
  );
  const pyVariant = pickVariantAvoidingRecent(
    EXAM_CLI_VARIANTS.filter((v) => v.sectionId === 'python'),
    params.roleId,
    params.seed,
    23,
    avoidPy,
  );
  const maintVariant = pickVariantAvoidingRecent(
    EXAM_CLI_VARIANTS.filter((v) => v.sectionId === 'maintenance'),
    params.roleId,
    params.seed,
    37,
    avoidMaint,
  );
  const designVariant = pickVariantAvoidingRecent(
    EXAM_DESIGN_VARIANTS,
    params.roleId,
    params.seed,
    53,
    avoidDesign,
  );
  const changeVariant = pickVariantAvoidingRecent(
    EXAM_CLI_VARIANTS.filter((v) => v.sectionId === 'change_request'),
    params.roleId,
    params.seed,
    71,
    avoidChange,
  );

  const makeEmptySection = (
    sectionId: GraduationExamSectionId,
    variantId: string,
  ): GraduationExamSectionResult => ({
    sectionId,
    variantId,
    fixtureVersion: EXAM_FIXTURE_VERSION,
    status: 'not_started',
    score: 0,
    maxScore: 20,
    criticalPassed: false,
    checks: [],
    submissionDigest: '',
    elapsedSec: 0,
    suggestedLimitSec: EXAM_SECTION_TIMERS_SEC[sectionId],
    timedOut: false,
    reviewedByType: sectionId === 'design' ? 'pending' : 'automated',
  });

  const assisted = params.assisted ?? false;
  const independentDeclared = assisted ? false : (params.independentDeclared ?? false);
  const sampledSpecialties: RoleTrackId[] | undefined =
    params.roleId === 'full-staff'
      ? [...new Set([sqlVariant, pyVariant, maintVariant, designVariant, changeVariant]
          .flatMap((v) => v.roles).filter((role) => role !== 'full-staff'))]
      : undefined;

  return {
    attemptId: `exam-${params.roleId}-${params.seed}-${now}`,
    roleId: params.roleId,
    seed: params.seed,
    policyVersion: EXAM_POLICY_VERSION,
    fixtureVersion: EXAM_FIXTURE_VERSION,
    timingMode: params.timingMode,
    ...(params.accommodationsNote?.trim()
      ? { accommodationsNote: params.accommodationsNote.trim().slice(0, 200) }
      : {}),
    assisted,
    independentDeclared,
    status: 'in_progress',
    totalScore: 0,
    maxScore: 100,
    sections: {
      sql: makeEmptySection('sql', sqlVariant.variantId),
      python: makeEmptySection('python', pyVariant.variantId),
      maintenance: makeEmptySection('maintenance', maintVariant.variantId),
      design: makeEmptySection('design', designVariant.variantId),
      change_request: makeEmptySection('change_request', changeVariant.variantId),
    },
    startedAt: now,
    ...(sampledSpecialties ? { sampledSpecialties } : {}),
  };
}

export function pauseGraduationExam(
  attempt: GraduationExamAttemptRecord,
  now = Date.now(),
): GraduationExamAttemptRecord {
  if (attempt.status !== 'in_progress') {
    return attempt;
  }
  return {
    ...attempt,
    status: 'paused',
    pausedAt: now,
  };
}

export function resumeGraduationExam(
  attempt: GraduationExamAttemptRecord,
): GraduationExamAttemptRecord {
  if (attempt.status !== 'paused') {
    return attempt;
  }
  const next: GraduationExamAttemptRecord = {
    ...attempt,
    status: 'in_progress',
  };
  delete next.pausedAt;
  return next;
}

export function evaluateGraduationExamAttempt(
  attempt: GraduationExamAttemptRecord,
  now = Date.now(),
): GraduationExamAttemptRecord {
  const sectionList = EXAM_SECTION_ORDER.map((id) => attempt.sections[id]);
  const totalScore = sectionList.reduce((sum, s) => sum + s.score, 0);

  const anyNotFinished = sectionList.some(
    (s) => s.status === 'not_started' || s.status === 'in_progress',
  );
  if (anyNotFinished) {
    return {
      ...attempt,
      totalScore,
      status: attempt.status === 'paused' ? 'paused' : 'in_progress',
    };
  }

  const anyFailed = sectionList.some(
    (s) =>
      s.status === 'failed' ||
      (s.status !== 'pending_review' && (s.score < EXAM_SECTION_MIN_SCORE || !s.criticalPassed)),
  );
  if (anyFailed) {
    return {
      ...attempt,
      totalScore,
      status: 'failed',
      completedAt: attempt.completedAt ?? now,
    };
  }

  const anyPendingReview = sectionList.some(
    (s) => s.status === 'pending_review' || s.reviewedByType === 'pending',
  );
  if (anyPendingReview) {
    return {
      ...attempt,
      totalScore,
      status: 'pending_review',
    };
  }

  const allPassed = sectionList.every(
    (s) => s.status === 'passed' && s.score >= EXAM_SECTION_MIN_SCORE && s.criticalPassed,
  );
  return {
    ...attempt,
    totalScore,
    status: allPassed ? 'passed' : 'failed',
    completedAt: attempt.completedAt ?? now,
  };
}

export function recordExamSqlSection(
  attempt: GraduationExamAttemptRecord,
  input: {
    query1Fixture1Passed: boolean;
    query1Fixture2Passed: boolean;
    query2Fixture1Passed: boolean;
    query2Fixture2Passed: boolean;
    submissionDigest: string;
    elapsedSec: number;
    timedOut?: boolean;
    now?: number;
  },
): GraduationExamAttemptRecord {
  const now = input.now ?? Date.now();
  const q1Correct = input.query1Fixture1Passed && input.query1Fixture2Passed;
  const q2Correct = input.query2Fixture1Passed && input.query2Fixture2Passed;

  const checks: EvidenceCheckSummary[] = [
    {
      checkId: 'sql_q1_primary',
      label: 'Query 1 primary fixture execution',
      points: input.query1Fixture1Passed ? 5 : 0,
      maxPoints: 5,
      critical: true,
      passed: input.query1Fixture1Passed,
    },
    {
      checkId: 'sql_q1_holdout',
      label: 'Query 1 alternate held-out fixture',
      points: input.query1Fixture2Passed ? 5 : 0,
      maxPoints: 5,
      critical: true,
      passed: input.query1Fixture2Passed,
    },
    {
      checkId: 'sql_q2_primary',
      label: 'Query 2 primary fixture execution',
      points: input.query2Fixture1Passed ? 5 : 0,
      maxPoints: 5,
      critical: true,
      passed: input.query2Fixture1Passed,
    },
    {
      checkId: 'sql_q2_holdout',
      label: 'Query 2 alternate held-out fixture',
      points: input.query2Fixture2Passed ? 5 : 0,
      maxPoints: 5,
      critical: true,
      passed: input.query2Fixture2Passed,
    },
  ];

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const criticalPassed = q1Correct && q2Correct;
  const passed = criticalPassed && score >= EXAM_SECTION_MIN_SCORE;

  const next: GraduationExamAttemptRecord = {
    ...attempt,
    sections: {
      ...attempt.sections,
      sql: {
        ...attempt.sections.sql,
        status: passed ? 'passed' : 'failed',
        score,
        maxScore: 20,
        criticalPassed,
        checks,
        submissionDigest: input.submissionDigest,
        elapsedSec: Math.max(0, Math.floor(input.elapsedSec)),
        timedOut: Boolean(input.timedOut),
        reviewedByType: 'automated',
        completedAt: now,
      },
    },
  };

  return evaluateGraduationExamAttempt(next, now);
}

export function applyExamCliSectionReport(
  attempt: GraduationExamAttemptRecord,
  report: ParsedExamCliReport,
  options?: { elapsedSec?: number; timedOut?: boolean; now?: number },
): GraduationExamAttemptRecord {
  const now = options?.now ?? Date.now();
  const targetSection = attempt.sections[report.sectionId];

  if (report.roleId !== attempt.roleId) {
    throw new Error('CLI report role does not match the active exam.');
  }
  validateExamChecks(report.sectionId, report.checks, report.score, report.criticalPassed);
  if (report.policyVersion !== attempt.policyVersion) {
    throw new Error(
      `CLI report policy_version "${report.policyVersion}" does not match exam policy "${attempt.policyVersion}".`,
    );
  }
  if (report.fixtureVersion !== targetSection.fixtureVersion) {
    throw new Error(
      `CLI report fixture_version "${report.fixtureVersion}" does not match exam fixture "${targetSection.fixtureVersion}".`,
    );
  }
  if (report.target !== 'work') {
    throw new Error(`CLI report target must be "work" (got "${report.target}").`);
  }
  if (report.variantId !== targetSection.variantId) {
    throw new Error(
      `CLI report variant_id "${report.variantId}" does not match assigned variant "${targetSection.variantId}".`,
    );
  }
  if (report.examAttemptId !== attempt.attemptId) {
    throw new Error(
      `CLI report exam_attempt_id "${report.examAttemptId}" does not match active exam "${attempt.attemptId}".`,
    );
  }
  const criticalPassed = report.criticalPassed;
  const sectionPassed =
    report.status === 'passed' &&
    criticalPassed &&
    report.score >= EXAM_SECTION_MIN_SCORE &&
    (report.sectionId === 'python' || report.regressionTestVerified);

  const next: GraduationExamAttemptRecord = {
    ...attempt,
    sections: {
      ...attempt.sections,
      [report.sectionId]: {
        ...targetSection,
        status: sectionPassed ? 'passed' : 'failed',
        score: report.score,
        maxScore: 20,
        criticalPassed,
        checks: report.checks,
        submissionDigest: report.submissionDigest,
        elapsedSec: Math.max(0, Math.floor(options?.elapsedSec ?? targetSection.elapsedSec)),
        timedOut: Boolean(options?.timedOut),
        reviewedByType: 'automated',
        completedAt: report.completedAt || now,
      },
    },
  };

  return evaluateGraduationExamAttempt(next, now);
}

export function submitExamDesignDraft(
  attempt: GraduationExamAttemptRecord,
  input: {
    submissionDigest: string;
    elapsedSec: number;
    timedOut?: boolean;
    now?: number;
  },
): GraduationExamAttemptRecord {
  const now = input.now ?? Date.now();
  if (!input.submissionDigest.trim()) {
    throw new Error('Design submission digest cannot be empty.');
  }

  const next: GraduationExamAttemptRecord = {
    ...attempt,
    sections: {
      ...attempt.sections,
      design: {
        ...attempt.sections.design,
        status: 'pending_review',
        score: 0,
        maxScore: 20,
        criticalPassed: false,
        checks: [],
        submissionDigest: input.submissionDigest.trim(),
        elapsedSec: Math.max(0, Math.floor(input.elapsedSec)),
        timedOut: Boolean(input.timedOut),
        reviewedByType: 'pending',
        completedAt: now,
      },
    },
  };

  return evaluateGraduationExamAttempt(next, now);
}

export function recordExamDesignReview(
  attempt: GraduationExamAttemptRecord,
  input: {
    scores: {
      requirements: 0 | 3 | 5;
      quantified_tradeoffs: 0 | 3 | 5;
      failure_recovery: 0 | 3 | 5;
      followup_adaptation: 0 | 3 | 5;
    };
    reviewedByType: Exclude<EvidenceReviewedByType, 'automated' | 'pending'>;
    reviewRationale: string;
    now?: number;
  },
): GraduationExamAttemptRecord {
  const now = input.now ?? Date.now();
  if (!attempt.sections.design.submissionDigest || attempt.status === 'paused') {
    throw new Error('Submit a design response before recording its review.');
  }
  const rationale = input.reviewRationale.trim();
  if (rationale.length < 12) {
    throw new Error('Design review rationale must be at least 12 characters.');
  }
  const validAnchors = new Set<number>([0, 3, 5]);
  const entries: Array<{
    checkId: keyof typeof input.scores;
    label: string;
    critical: boolean;
  }> = [
    { checkId: 'requirements', label: 'Requirements & Non-Functional Bounds', critical: true },
    { checkId: 'quantified_tradeoffs', label: 'Quantified Engineering Trade-Offs', critical: true },
    { checkId: 'failure_recovery', label: 'Failure Modes & Operational Recovery', critical: false },
    { checkId: 'followup_adaptation', label: 'Adaptation to Timed Follow-Up Constraint', critical: false },
  ];

  const checks: EvidenceCheckSummary[] = entries.map((meta) => {
    const pts = input.scores[meta.checkId];
    if (!validAnchors.has(pts)) {
      throw new Error(`Design check "${meta.checkId}" must use published anchor 0, 3, or 5.`);
    }
    return {
      checkId: meta.checkId,
      label: meta.label,
      points: pts,
      maxPoints: 5,
      critical: meta.critical,
      passed: pts >= 3,
    };
  });

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  const criticalPassed = checks.every((c) => !c.critical || c.passed);
  const passed = criticalPassed && score >= EXAM_SECTION_MIN_SCORE;

  const next: GraduationExamAttemptRecord = {
    ...attempt,
    sections: {
      ...attempt.sections,
      design: {
        ...attempt.sections.design,
        status: passed ? 'passed' : 'failed',
        score,
        maxScore: 20,
        criticalPassed,
        checks,
        reviewedByType: input.reviewedByType,
        reviewRationale: rationale.slice(0, 600),
        completedAt: now,
      },
    },
  };

  return evaluateGraduationExamAttempt(next, now);
}

export function shouldRevealExamCoaching(attempt: GraduationExamAttemptRecord): boolean {
  return (
    attempt.status === 'passed' ||
    attempt.status === 'failed' ||
    attempt.status === 'pending_review'
  );
}

export function toGraduationExamEvidenceRecord(
  attempt: GraduationExamAttemptRecord,
): EvidenceRecord {
  const checks: EvidenceCheckSummary[] = EXAM_SECTION_ORDER.map((id) => {
    const sec = attempt.sections[id];
    return {
      checkId: `exam_${id}`,
      label: `Exam ${id} (${sec.variantId})`,
      points: sec.score,
      maxPoints: sec.maxScore,
      critical: true,
      passed: sec.status === 'passed',
    };
  });

  const digestParts = EXAM_SECTION_ORDER.map(
    (id) => `${id}:${attempt.sections[id].submissionDigest || 'none'}`,
  ).join('|');

  return {
    schemaVersion: 'beelzebub.evidence.v1',
    policyVersion: attempt.policyVersion,
    taskId: `graduation-exam:${attempt.roleId}`,
    roleId: attempt.roleId,
    attemptId: attempt.attemptId,
    source: 'graduation-exam',
    target: attempt.assisted ? 'assisted-practice' : 'independent-exam',
    fixtureVersion: attempt.fixtureVersion,
    submissionDigest: `exam:${digestParts.slice(0, 120)}`,
    status:
      attempt.status === 'passed'
        ? 'passed'
        : attempt.status === 'pending_review'
          ? 'pending-review'
          : 'failed',
    checks,
    reviewedByType: attempt.sections.design.reviewedByType,
    completedAt: attempt.completedAt ?? Date.now(),
    assisted: attempt.assisted,
    executionMode: 'local-cli',
  };
}

export function exportGraduationExamAttemptJson(
  attempt: GraduationExamAttemptRecord,
): string {
  const sanitized = {
    schemaVersion: 'beelzebub.graduation_exam_export.v1',
    attemptId: attempt.attemptId,
    roleId: attempt.roleId,
    seed: attempt.seed,
    policyVersion: attempt.policyVersion,
    fixtureVersion: attempt.fixtureVersion,
    timingMode: attempt.timingMode,
    accommodationsNote: attempt.accommodationsNote ?? null,
    assisted: attempt.assisted,
    independentDeclared: attempt.independentDeclared,
    status: attempt.status,
    totalScore: attempt.totalScore,
    maxScore: attempt.maxScore,
    sampledSpecialties: attempt.sampledSpecialties ?? null,
    startedAt: attempt.startedAt,
    completedAt: attempt.completedAt ?? null,
    sections: EXAM_SECTION_ORDER.map((id) => {
      const s = attempt.sections[id];
      return {
        sectionId: s.sectionId,
        variantId: s.variantId,
        fixtureVersion: s.fixtureVersion,
        status: s.status,
        score: s.score,
        maxScore: s.maxScore,
        criticalPassed: s.criticalPassed,
        checks: s.checks,
        submissionDigest: s.submissionDigest,
        elapsedSec: s.elapsedSec,
        suggestedLimitSec: s.suggestedLimitSec,
        timedOut: s.timedOut,
        reviewedByType: s.reviewedByType,
        reviewRationale: s.reviewRationale ?? null,
        completedAt: s.completedAt ?? null,
      };
    }),
  };
  return JSON.stringify(sanitized, null, 2);
}
