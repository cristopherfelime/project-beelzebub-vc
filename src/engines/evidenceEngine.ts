import { ROLE_TRACKS } from './interviewEngine';
import { getCapstoneGradeVerificationStatus, getQuizPassThreshold } from '../state/progressStore';
import type {
  EvidenceRecord,
  GraduationExamAttemptRecord,
  ProgressSnapshot,
  RoleTrackId,
} from '../types/sandbox';

export const CURRENT_EVIDENCE_POLICY_VERSION = '2026.12.v1';
export const CURRENT_EVIDENCE_FIXTURE_VERSION = '2026.12.v1';

export interface RoleEvidenceManifest {
  roleId: RoleTrackId;
  foundationsChapters: readonly string[];
  requiredPracticePacks: readonly string[];
  optionalAlternativePacks: readonly string[];
  requiredIncidents: readonly string[];
  requiredCapstones: readonly string[];
  electiveCapstones: readonly string[];
  flagshipCapstones: readonly string[];
  earlyCheckpointEligible: boolean;
}

export const ROLE_EVIDENCE_MANIFESTS: Record<RoleTrackId, RoleEvidenceManifest> = {
  'full-staff': {
    roleId: 'full-staff',
    foundationsChapters: ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6'],
    requiredPracticePacks: ['python', 'sql-de', 'data-platform', 'iac', 'genai', 'privacy'],
    optionalAlternativePacks: ['go', 'rust', 'scala', 'dsa'],
    requiredIncidents: ROLE_TRACKS['full-staff'].keyIncidents,
    requiredCapstones: ROLE_TRACKS['full-staff'].coreCapstones,
    electiveCapstones: [],
    flagshipCapstones: ['cap-01', 'cap-05', 'cap-06'],
    earlyCheckpointEligible: true,
  },
  'data-engineer': {
    roleId: 'data-engineer',
    foundationsChapters: ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6'],
    requiredPracticePacks: ['python', 'sql-de', 'data-platform'],
    optionalAlternativePacks: ['scala', 'go', 'rust', 'analytics'],
    requiredIncidents: ROLE_TRACKS['data-engineer'].keyIncidents,
    requiredCapstones: ROLE_TRACKS['data-engineer'].coreCapstones,
    electiveCapstones: [],
    flagshipCapstones: ['cap-01'],
    earlyCheckpointEligible: true,
  },
  mlops: {
    roleId: 'mlops',
    foundationsChapters: ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6'],
    requiredPracticePacks: ['python', 'data-platform', 'iac'],
    optionalAlternativePacks: ['go', 'rust', 'genai'],
    requiredIncidents: ROLE_TRACKS.mlops.keyIncidents,
    requiredCapstones: ROLE_TRACKS.mlops.coreCapstones,
    electiveCapstones: [],
    flagshipCapstones: ['cap-05', 'cap-01'],
    earlyCheckpointEligible: false,
  },
  'applied-genai': {
    roleId: 'applied-genai',
    foundationsChapters: ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6'],
    requiredPracticePacks: ['python', 'genai', 'privacy'],
    optionalAlternativePacks: ['sql-de', 'go', 'rust'],
    requiredIncidents: ROLE_TRACKS['applied-genai'].keyIncidents,
    requiredCapstones: ROLE_TRACKS['applied-genai'].coreCapstones,
    electiveCapstones: ROLE_TRACKS['applied-genai'].electiveCapstones ?? ['cap-03'],
    flagshipCapstones: ['cap-06', 'cap-01'],
    earlyCheckpointEligible: false,
  },
  'platform-sre': {
    roleId: 'platform-sre',
    foundationsChapters: ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6'],
    requiredPracticePacks: ['python', 'iac', 'privacy'],
    optionalAlternativePacks: ['go', 'rust'],
    requiredIncidents: ROLE_TRACKS['platform-sre'].keyIncidents,
    requiredCapstones: ROLE_TRACKS['platform-sre'].coreCapstones,
    electiveCapstones: [],
    flagshipCapstones: ['cap-05'],
    earlyCheckpointEligible: false,
  },
};

export type MilestoneId =
  | 'foundations-completed'
  | 'implementation-verified'
  | 'interview-practice-passed'
  | 'portfolio-ready';

export type MilestoneStatus = 'achieved' | 'pending-review' | 'in-progress' | 'not-started';

export interface DerivedMilestoneState {
  id: MilestoneId;
  title: string;
  description: string;
  status: MilestoneStatus;
  completedUnits: number;
  totalUnits: number;
  missingItems: string[];
  staleItems: string[];
  provenanceNotes: string[];
  optionalAlternatives: string[];
}

export interface EarlyDeCheckpointState {
  applicable: boolean;
  achieved: boolean;
  completedUnits: number;
  totalUnits: number;
  missingItems: string[];
  summary: string;
}

export interface NextRecommendedAction {
  kind: 'chapter' | 'lab' | 'capstone' | 'exam' | 'evidence-import';
  label: string;
  detail: string;
  targetId?: string;
  labTab?: string;
}

export interface ProvenanceBreakdown {
  browserSimVerified: number;
  localCliVerified: number;
  localServiceVerified: number;
  offlineFixtureVerified: number;
  cloudOptionalVerified: number;
  verifiedCapstones: number;
  legacyUnverifiedCapstones: number;
  pendingReviews: number;
  selfReviewedExams: number;
  externalHumanReviewedExams: number;
}

export interface SkillsDemonstratedReport {
  roleId: RoleTrackId;
  manifest: RoleEvidenceManifest;
  milestones: DerivedMilestoneState[];
  achievedCount: number;
  earlyDeCheckpoint: EarlyDeCheckpointState;
  nextAction: NextRecommendedAction;
  provenance: ProvenanceBreakdown;
}

function isFreshEvidence(record: EvidenceRecord): boolean {
  return (
    record.policyVersion === CURRENT_EVIDENCE_POLICY_VERSION &&
    record.fixtureVersion === CURRENT_EVIDENCE_FIXTURE_VERSION
  );
}

/**
 * Returns the latest evidence record per (source, taskId) key so that a subsequent
 * failing re-run immediately invalidates an earlier pass.
 */
export function indexLatestEvidence(
  records: readonly EvidenceRecord[] | undefined,
): Map<string, EvidenceRecord> {
  const latest = new Map<string, EvidenceRecord>();
  if (!records) {
    return latest;
  }
  for (const rec of records) {
    const key = `${rec.source}::${rec.taskId}`;
    const prev = latest.get(key);
    if (!prev || rec.completedAt >= prev.completedAt) {
      latest.set(key, rec);
    }
  }
  return latest;
}

function isValidPassingEvidence(
  record: EvidenceRecord | undefined,
  requiredTarget?: string,
): { passed: boolean; stale: boolean; regressed: boolean } {
  if (!record) {
    return { passed: false, stale: false, regressed: false };
  }
  if (requiredTarget && record.target !== requiredTarget) {
    return { passed: false, stale: false, regressed: false };
  }
  if (!isFreshEvidence(record)) {
    return { passed: false, stale: true, regressed: false };
  }
  if (record.status === 'passed' && record.checks.length > 0 &&
      record.checks.every((c) => !c.critical || (c.passed && c.points > 0))) {
    return { passed: true, stale: false, regressed: false };
  }
  if (record.status === 'failed' || record.status === 'incomplete_starter') {
    return { passed: false, stale: false, regressed: true };
  }
  return { passed: false, stale: record.status === 'stale', regressed: false };
}

function hasFreshExecutableSqlCheck(
  snapshot: ProgressSnapshot,
  latestEvidence: Map<string, EvidenceRecord>,
): { passed: boolean; stale: boolean; provenance?: string } {
  // Check explicit browser-sql evidence records first
  let foundStale = false;
  for (const rec of latestEvidence.values()) {
    if (rec.source === 'browser-sql') {
      const check = isValidPassingEvidence(rec);
      if (check.passed) {
        return { passed: true, stale: false, provenance: `SQL check (${rec.taskId})` };
      }
      if (check.stale) {
        foundStale = true;
      }
    }
  }
  // Check v2 executed sprint SQL records
  const history = snapshot.interviewHistory ?? [];
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const attempt = history[i];
    if (attempt.scoringVersion !== 'v2-exec-sql') {
      continue;
    }
    if (attempt.fixtureVersion !== CURRENT_EVIDENCE_FIXTURE_VERSION) {
      foundStale = true;
      continue;
    }
    const outcomes = attempt.sectionSummary?.sql.outcomes ?? [];
    if (outcomes.some((o) => o.outcome === 'correct')) {
      return {
        passed: true,
        stale: false,
        provenance: `Executed SQLite sprint (${attempt.attemptId ?? 'v2'})`,
      };
    }
  }
  return { passed: false, stale: foundStale };
}

function evaluateExamEligibilityForRole(
  attempts: readonly GraduationExamAttemptRecord[] | undefined,
  roleId: RoleTrackId,
): {
  bestPassed?: GraduationExamAttemptRecord;
  pendingReview?: GraduationExamAttemptRecord;
  assistedOnly?: GraduationExamAttemptRecord;
  staleAttempt?: GraduationExamAttemptRecord;
} {
  if (!attempts || attempts.length === 0) {
    return {};
  }
  // Each exam has its own case mix. Switching roles must not certify untested assignments.
  const matching = attempts
    .filter((a) => a.roleId === roleId)
    .slice()
    .sort((a, b) => (b.completedAt ?? b.startedAt) - (a.completedAt ?? a.startedAt));

  let bestPassed: GraduationExamAttemptRecord | undefined;
  let pendingReview: GraduationExamAttemptRecord | undefined;
  let assistedOnly: GraduationExamAttemptRecord | undefined;
  let staleAttempt: GraduationExamAttemptRecord | undefined;

  for (const attempt of matching) {
    const isFresh =
      attempt.policyVersion === CURRENT_EVIDENCE_POLICY_VERSION &&
      attempt.fixtureVersion === CURRENT_EVIDENCE_FIXTURE_VERSION;
    if (!isFresh) {
      if (!staleAttempt && attempt.status === 'passed') {
        staleAttempt = attempt;
      }
      continue;
    }
    if (attempt.status === 'pending_review' && !pendingReview) {
      pendingReview = attempt;
      continue;
    }
    if (attempt.status === 'passed') {
      if (!attempt.assisted && attempt.independentDeclared && attempt.timingMode === 'timed' &&
          attempt.sections.design.reviewedByType === 'human-offline' &&
          Object.values(attempt.sections).every((section) => !section.timedOut)) {
        if (!bestPassed) {
          bestPassed = attempt;
        }
      } else if (!assistedOnly) {
        assistedOnly = attempt;
      }
    }
  }

  return { bestPassed, pendingReview, assistedOnly, staleAttempt };
}

/**
 * Pure on-read derivation of the 4 Beelzebub milestones and Early DE checkpoint.
 * Never trusts imported badge strings; recomputes strictly from validated evidence.
 */
export function deriveSkillsDemonstrated(
  snapshot: ProgressSnapshot,
  roleId: RoleTrackId = snapshot.activeRoleTrack ?? 'full-staff',
): SkillsDemonstratedReport {
  const manifest = ROLE_EVIDENCE_MANIFESTS[roleId] ?? ROLE_EVIDENCE_MANIFESTS['full-staff'];
  const latestEvidence = indexLatestEvidence(snapshot.evidenceRecords);
  const completedChaptersSet = new Set(snapshot.completedChapters);

  // 1. Foundations completed: Act 0 quizzes + fresh executable SQL + fresh Python practice check
  const foundationsMissing: string[] = [];
  const foundationsStale: string[] = [];
  const foundationsProvenance: string[] = [];
  let foundationsDone = 0;
  const foundationsTotal = manifest.foundationsChapters.length + 2;

  const passedFoundation = (chId: string) => {
    const quiz = snapshot.quizScores[chId];
    return completedChaptersSet.has(chId) && quiz !== undefined && quiz.total > 0 &&
      quiz.score >= getQuizPassThreshold(quiz.total);
  };
  for (const chId of manifest.foundationsChapters) {
    if (passedFoundation(chId)) {
      foundationsDone += 1;
    } else {
      foundationsMissing.push(`Act 0 quiz: ${chId}`);
    }
  }
  if (foundationsDone > 0) {
    foundationsProvenance.push(
      `Act 0 quizzes (${Math.min(foundationsDone, manifest.foundationsChapters.length)}/${manifest.foundationsChapters.length})`,
    );
  }

  const sqlCheck = hasFreshExecutableSqlCheck(snapshot, latestEvidence);
  if (sqlCheck.passed) {
    foundationsDone += 1;
    if (sqlCheck.provenance) {
      foundationsProvenance.push(sqlCheck.provenance);
    }
  } else {
    foundationsMissing.push('Fresh executable SQLite check (SQL Crucible or v2 Sprint)');
    if (sqlCheck.stale) {
      foundationsStale.push('Prior SQL check used an older fixture version');
    }
  }

  const pyEvidence = latestEvidence.get('kata-cli::python');
  const pyCheck = isValidPassingEvidence(pyEvidence, 'practice');
  if (pyCheck.passed) {
    foundationsDone += 1;
    foundationsProvenance.push(`Python practice kata (${pyEvidence!.submissionDigest.slice(0, 15)})`);
  } else {
    foundationsMissing.push('Python practice check (kata.py test python --report)');
    if (pyCheck.stale) {
      foundationsStale.push('Python practice report is stale');
    } else if (pyCheck.regressed) {
      foundationsMissing.push('Latest Python practice re-run failed (regression)');
    }
  }

  const foundationsMilestone: DerivedMilestoneState = {
    id: 'foundations-completed',
    title: 'Foundations completed',
    description: 'Act 0 quizzes plus a fresh executable SQL and Python practice check.',
    status:
      foundationsDone === foundationsTotal
        ? 'achieved'
        : foundationsDone > 0
          ? 'in-progress'
          : 'not-started',
    completedUnits: foundationsDone,
    totalUnits: foundationsTotal,
    missingItems: foundationsMissing,
    staleItems: foundationsStale,
    provenanceNotes: foundationsProvenance,
    optionalAlternatives: [],
  };

  // 2. Implementation verified: required practice packs + role incidents + paired verified capstones
  const implMissing: string[] = [];
  const implStale: string[] = [];
  const implProvenance: string[] = [];
  let implDone = 0;
  let implPendingCount = 0;
  const implTotal =
    manifest.requiredPracticePacks.length +
    manifest.requiredIncidents.length +
    manifest.requiredCapstones.length;

  for (const packId of manifest.requiredPracticePacks) {
    const rec = latestEvidence.get(`kata-cli::${packId}`);
    const check = isValidPassingEvidence(rec, 'practice');
    if (check.passed) {
      implDone += 1;
      implProvenance.push(`kata:${packId} (${rec!.submissionDigest.slice(0, 14)})`);
    } else {
      implMissing.push(`Practice pack: ${packId} (--target practice)`);
      if (check.stale) {
        implStale.push(`Practice pack ${packId} evidence is stale`);
      }
    }
  }

  for (const incId of manifest.requiredIncidents) {
    const rec = latestEvidence.get(`incident-cli::${incId}`);
    const check = isValidPassingEvidence(rec, 'work');
    if (check.passed) {
      implDone += 1;
      implProvenance.push(`incident:${incId}`);
    } else {
      implMissing.push(`Incident: ${incId} (--target work)`);
      if (check.stale) {
        implStale.push(`Incident ${incId} evidence is stale`);
      }
    }
  }

  for (const capId of manifest.requiredCapstones) {
    const grade = snapshot.capstoneGrades[capId];
    if (!grade) {
      implMissing.push(`Capstone: ${capId} (paired VERIFY_REPORT + GRADE_REPORT)`);
      continue;
    }
    const status = getCapstoneGradeVerificationStatus(grade);
    if (status === 'verified' && grade.passed && grade.conformancePassed !== false) {
      implDone += 1;
      implProvenance.push(`${capId} (${grade.graderType ?? 'reviewed'}, ${grade.totalScore}/${grade.maxScore})`);
    } else if (status === 'pending-review') {
      implPendingCount += 1;
      implMissing.push(`Capstone: ${capId} (awaiting reviewer sign-off)`);
    } else if (status === 'legacy-unverified') {
      implMissing.push(`Capstone: ${capId} (legacy standalone grade needs paired VERIFY_REPORT.json)`);
    } else {
      implMissing.push(`Capstone: ${capId} (needs revision)`);
    }
  }

  const implOptionalAlternatives: string[] = [];
  if (manifest.optionalAlternativePacks.length > 0) {
    implOptionalAlternatives.push(
      `Optional language/extension packs for this role: ${manifest.optionalAlternativePacks.join(', ')}`,
    );
  }
  if (manifest.electiveCapstones.length > 0) {
    implOptionalAlternatives.push(
      `Elective systems capstones: ${manifest.electiveCapstones.join(', ')}`,
    );
  }
  if (manifest.requiredCapstones.includes('cap-03')) {
    implOptionalAlternatives.push('cap-03 accepts either Go (ch-3-2, ch-3-3) or Rust (ch-3-4, ch-3-5)');
  }

  const implementationMilestone: DerivedMilestoneState = {
    id: 'implementation-verified',
    title: 'Implementation verified',
    description: 'Required practice packs, role incidents, and paired capstone conformance checks.',
    status:
      implDone === implTotal
        ? 'achieved'
        : implPendingCount > 0 && implDone + implPendingCount === implTotal
          ? 'pending-review'
          : implDone > 0
            ? 'in-progress'
            : 'not-started',
    completedUnits: implDone,
    totalUnits: implTotal,
    missingItems: implMissing,
    staleItems: implStale,
    provenanceNotes: implProvenance,
    optionalAlternatives: implOptionalAlternatives,
  };

  // 3. Interview practice passed: Independent Graduation Exam with all 5 sections >= 16/20 & reviewed design
  const examEval = evaluateExamEligibilityForRole(snapshot.graduationExamAttempts, roleId);
  const examMissing: string[] = [];
  const examStale: string[] = [];
  const examProvenance: string[] = [];
  let examStatus: MilestoneStatus = 'not-started';
  let examDone = 0;

  if (examEval.bestPassed) {
    examStatus = 'achieved';
    examDone = 5;
    const designReviewer = examEval.bestPassed.sections.design.reviewedByType;
    examProvenance.push(
      `Independent Graduation Exam ${examEval.bestPassed.totalScore}/100 (${examEval.bestPassed.roleId}, design: ${designReviewer})`,
    );
  } else if (examEval.pendingReview) {
    examStatus = 'pending-review';
    examDone = Object.values(examEval.pendingReview.sections).filter(
      (s) => s.status === 'passed',
    ).length;
    examMissing.push('Design section defense awaits recorded review rationale');
    examProvenance.push(
      `Exam attempt ${examEval.pendingReview.attemptId} pending design review`,
    );
  } else {
    if (examEval.assistedOnly) {
      examMissing.push(
        'For independent credit, complete a timed, unassisted exam within section limits and record an offline human design review.',
      );
      examProvenance.push(`Exam practice recorded (${examEval.assistedOnly.totalScore}/100)`);
      examStatus = 'in-progress';
    } else {
      examMissing.push(
        'Complete the 5-section Offline Graduation Exam (>= 16/20 per section, both SQL tasks correct, reviewed design defense)',
      );
    }
    if (examEval.staleAttempt) {
      examStale.push('Earlier Graduation Exam used an older policy/fixture version');
    }
  }

  const interviewMilestone: DerivedMilestoneState = {
    id: 'interview-practice-passed',
    title: 'Interview practice passed',
    description:
      'Independent 5-section Graduation Exam (>= 16/20 each, both SQL queries correct, reviewed design defense).',
    status: examStatus,
    completedUnits: examDone,
    totalUnits: 5,
    missingItems: examMissing,
    staleItems: examStale,
    provenanceNotes: examProvenance,
    optionalAlternatives: [
      'Self-review is valid for practice; offline external human review is recorded separately and never blocks lessons.',
    ],
  };

  // 4. Portfolio ready for review: 1 verified flagship + follow-up change + complete reviewer packet
  const portfolioMissing: string[] = [];
  const portfolioStale: string[] = [];
  const portfolioProvenance: string[] = [];
  let portfolioDone = 0;

  // Bind all three milestones to the same project and the exact baseline reviewed.
  const verifiedProjects = manifest.flagshipCapstones.filter((id) => {
    const grade = snapshot.capstoneGrades[id];
    return grade?.passed && getCapstoneGradeVerificationStatus(grade) === 'verified';
  });
  const hasPacket = (id: string) => {
    const packet = latestEvidence.get(`portfolio-packet::${id}-lifecycle`);
    const check = isValidPassingEvidence(packet, 'portfolio-review');
    if (check.stale) portfolioStale.push(`Portfolio packet for ${id} is stale`);
    return check.passed && !!packet?.baselineDigest &&
      [packet.baselineDigest, packet.releaseDigest].includes(snapshot.capstoneGrades[id]?.submissionDigest) &&
      ['packet_completeness', 'follow_up_change'].every((key) =>
        packet.checks.some((c) => c.checkId === key && c.passed));
  };
  const matched = verifiedProjects.find(hasPacket);
  const verifiedFlagship = matched ?? verifiedProjects[0];
  if (verifiedFlagship) {
    portfolioDone += 1;
    portfolioProvenance.push(`Verified flagship capstone: ${verifiedFlagship}`);
  } else {
    portfolioMissing.push(
      `One verified flagship capstone (${manifest.flagshipCapstones.join(' or ')})`,
    );
  }

  const hasFollowUpChange = Boolean(matched);
  const hasCompletePacket = Boolean(matched);
  if (matched) {
    portfolioProvenance.push(`Reviewer packet and regression match the verified ${matched} baseline`);
  }

  if (hasFollowUpChange) {
    portfolioDone += 1;
  } else {
    portfolioMissing.push('Verified follow-up change release with regression test');
  }

  if (hasCompletePacket) {
    portfolioDone += 1;
  } else {
    portfolioMissing.push('Import a reviewer packet matching the verified project and baseline digest');
  }

  const portfolioMilestone: DerivedMilestoneState = {
    id: 'portfolio-ready',
    title: 'Portfolio ready for review',
    description:
      'One reproducible flagship capstone, a verified follow-up change, and a sanitized reviewer packet.',
    status:
      portfolioDone === 3
        ? 'achieved'
        : portfolioDone > 0
          ? 'in-progress'
          : 'not-started',
    completedUnits: portfolioDone,
    totalUnits: 3,
    missingItems: portfolioMissing,
    staleItems: portfolioStale,
    provenanceNotes: portfolioProvenance,
    optionalAlternatives: [
      'Optional local-labs or GCP Mode C runs enrich evidence separately without replacing offline verification.',
    ],
  };

  // Early DE Checkpoint (Acts 0-2, cap-00..cap-02, reconciliation brief, independent sample)
  const earlyDeMissing: string[] = [];
  let earlyDeDone = 0;
  const earlyDeCaps = ['cap-00', 'cap-01', 'cap-02'];
  for (const capId of earlyDeCaps) {
    const grade = snapshot.capstoneGrades[capId];
    if (grade?.passed && getCapstoneGradeVerificationStatus(grade) === 'verified') {
      earlyDeDone += 1;
    } else {
      earlyDeMissing.push(`Verified ${capId}`);
    }
  }
  const reconCheck = isValidPassingEvidence(
    latestEvidence.get('incident-cli::inc-12-revenue-reconciliation'),
    'work',
  );
  if (reconCheck.passed) {
    earlyDeDone += 1;
  } else {
    earlyDeMissing.push('Revenue reconciliation incident (inc-12-revenue-reconciliation)');
  }
  const dePracticeCheck = isValidPassingEvidence(latestEvidence.get('kata-cli::sql-de'), 'practice');
  if (dePracticeCheck.passed) {
    earlyDeDone += 1;
  } else {
    earlyDeMissing.push('SQL/DE practice pack verified');
  }
  if (verifiedProjects.includes('cap-01') && hasPacket('cap-01')) {
    earlyDeDone += 1;
  } else {
    earlyDeMissing.push('Maintained lakehouse reviewer packet (cap-01-lifecycle)');
  }

  if (isValidPassingEvidence(latestEvidence.get('kata-cli::analytics'), 'practice').passed) {
    earlyDeDone += 1;
  } else {
    earlyDeMissing.push('Analytics practice pack');
  }
  const deInterview = snapshot.interviewHistory?.some((attempt) =>
    attempt.scoringVersion === 'v2-exec-sql' && attempt.fixtureVersion === CURRENT_EVIDENCE_FIXTURE_VERSION &&
    attempt.outcome === 'practice_target_met' && attempt.sqlPassed === 2 && attempt.designPassed === 1 &&
    attempt.sectionSummary?.sql.verified === 2);
  if (deInterview) {
    earlyDeDone += 1;
  } else {
    earlyDeMissing.push('Meet the practice target in a mixed interview sprint');
  }
  const earlyDeTotal = earlyDeCaps.length + 5;
  const earlyDeCheckpoint: EarlyDeCheckpointState = {
    applicable: manifest.earlyCheckpointEligible,
    achieved: earlyDeDone === earlyDeTotal,
    completedUnits: earlyDeDone,
    totalUnits: earlyDeTotal,
    missingItems: earlyDeMissing,
    summary:
      'Optional Acts 0-2 Data Engineering checkpoint (cap-00..cap-02, maintained lakehouse, reconciliation incident, SQL/DE and analytics practice, and a mixed interview sprint). Full-course milestones remain preserved.',
  };

  // Provenance breakdown
  let browserSimVerified = 0;
  let localCliVerified = 0;
  let localServiceVerified = 0;
  let offlineFixtureVerified = 0;
  let pendingReviews = 0;
  for (const rec of latestEvidence.values()) {
    if (rec.status === 'pending-review') {
      pendingReviews += 1;
      continue;
    }
    if (!isValidPassingEvidence(rec).passed) {
      continue;
    }
    if (rec.executionMode === 'offline-fixture') {
      offlineFixtureVerified += 1;
    } else if (rec.executionMode === 'local-service' && rec.source === 'local-lab-cli') {
      localServiceVerified += 1;
    } else if (rec.source === 'browser-sql' || rec.executionMode === 'browser-sim') {
      browserSimVerified += 1;
    } else {
      localCliVerified += 1;
    }
  }

  let verifiedCapstones = 0;
  let legacyUnverifiedCapstones = 0;
  for (const grade of Object.values(snapshot.capstoneGrades)) {
    const status = getCapstoneGradeVerificationStatus(grade);
    if (status === 'verified' && grade.passed) {
      verifiedCapstones += 1;
    } else if (status === 'pending-review') {
      pendingReviews += 1;
    } else if (status === 'legacy-unverified' && grade.passed) {
      legacyUnverifiedCapstones += 1;
    }
  }

  const cloudOptionalVerified = Object.values(snapshot.cloudLabAudits ?? {}).filter(
    (a) => a.zeroBillableIdle && a.violationsCount === 0,
  ).length;

  let selfReviewedExams = 0;
  let externalHumanReviewedExams = 0;
  for (const attempt of snapshot.graduationExamAttempts ?? []) {
    if (attempt.status === 'pending_review') {
      pendingReviews += 1;
    } else if (attempt.status === 'passed') {
      const rev = attempt.sections.design.reviewedByType;
      if (rev === 'human-offline') {
        externalHumanReviewedExams += 1;
      } else if (rev === 'self-review') {
        selfReviewedExams += 1;
      }
    }
  }

  // Single highest-leverage next action
  let nextAction: NextRecommendedAction;
  const firstUnfinishedFoundationChapter = manifest.foundationsChapters.find(
    (chId) => !passedFoundation(chId),
  );
  if (firstUnfinishedFoundationChapter) {
    nextAction = {
      kind: 'chapter',
      label: `Study ${firstUnfinishedFoundationChapter === 'ch-0-1' ? 'Chapter 0.1' : firstUnfinishedFoundationChapter}`,
      detail: 'Start or finish Act 0 foundation quizzes.',
      targetId: firstUnfinishedFoundationChapter,
    };
  } else if (!sqlCheck.passed) {
    nextAction = {
      kind: 'lab',
      label: 'Run executable SQLite check',
      detail: 'Pass at least one SQL Crucible query against held-out fixtures.',
      targetId: 'de',
      labTab: 'crucible',
    };
  } else if (!pyCheck.passed) {
    nextAction = {
      kind: 'evidence-import',
      label: 'Run & import Python practice report',
      detail: 'Execute python3 exercises/kata.py test python --report report.json and import below.',
    };
  } else if (implementationMilestone.status !== 'achieved') {
    const firstMissingCap = manifest.requiredCapstones.find((capId) => {
      const g = snapshot.capstoneGrades[capId];
      return !(g?.passed && getCapstoneGradeVerificationStatus(g) === 'verified');
    });
    if (firstMissingCap) {
      nextAction = {
        kind: 'capstone',
        label: `Verify ${firstMissingCap}`,
        detail: 'Run verify_capstone.py and import paired VERIFY_REPORT.json + GRADE_REPORT.json.',
        targetId: firstMissingCap,
      };
    } else {
      nextAction = {
        kind: 'evidence-import',
        label: 'Import local practice / incident reports',
        detail: implMissing[0] ?? 'Complete remaining local practice packs and incidents.',
      };
    }
  } else if (interviewMilestone.status !== 'achieved') {
    nextAction = {
      kind: 'exam',
      label:
        examEval.pendingReview !== undefined
          ? 'Record Design Review Rationale'
          : 'Start Offline Graduation Exam',
      detail: examMissing[0] ?? 'Complete the 5-section independent graduation exam.',
    };
  } else if (portfolioMilestone.status !== 'achieved') {
    nextAction = {
      kind: 'capstone',
      label: 'Complete Flagship Maintenance & Reviewer Packet',
      detail: portfolioMissing[0] ?? 'Export sanitized portfolio reviewer packet.',
      targetId: manifest.flagshipCapstones[0],
    };
  } else {
    nextAction = {
      kind: 'exam',
      label: 'Export Verified Evidence & Exam Packet',
      detail: 'All four role milestones are demonstrated. Export your JSON snapshot for offline review.',
    };
  }

  const milestones = [
    foundationsMilestone,
    implementationMilestone,
    interviewMilestone,
    portfolioMilestone,
  ];

  return {
    roleId,
    manifest,
    milestones,
    achievedCount: milestones.filter((m) => m.status === 'achieved').length,
    earlyDeCheckpoint,
    nextAction,
    provenance: {
      browserSimVerified,
      localCliVerified,
      localServiceVerified,
      offlineFixtureVerified,
      cloudOptionalVerified,
      verifiedCapstones,
      legacyUnverifiedCapstones,
      pendingReviews,
      selfReviewedExams,
      externalHumanReviewedExams,
    },
  };
}
