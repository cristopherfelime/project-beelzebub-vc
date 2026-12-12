import { describe, it, expect } from 'vitest';
import sampleCliReport from '../../exercises/exam_cases/sample_cli_report_v1.json';
import samplePortfolioPacket from '../../capstones/portfolio-packet-starter/sample_portfolio_packet_v1.json';
import sampleLocalLabReport from '../../local-labs/sample_local_lab_report_v1.json';
import {
  EXAM_CLI_VARIANTS,
  EXAM_SQL_VARIANTS,
  getExamSqlVariant,
} from '../data/graduationExamBank';
import {
  CURRENT_EVIDENCE_FIXTURE_VERSION,
  CURRENT_EVIDENCE_POLICY_VERSION,
  deriveSkillsDemonstrated,
} from '../engines/evidenceEngine';
import {
  applyExamCliSectionReport,
  createGraduationExamAttempt,
  exportGraduationExamAttemptJson,
  pauseGraduationExam,
  recordExamDesignReview,
  recordExamSqlSection,
  resumeGraduationExam,
  shouldRevealExamCoaching,
  submitExamDesignDraft,
  toGraduationExamEvidenceRecord,
} from '../engines/graduationExamEngine';
import {
  appendEvidenceRecords,
  createInitialProgress,
  exportProgressJson,
  importProgressJson,
  parseExamCliReportJson,
  parseLocalEvidenceReportJson,
  saveProgressWithResult,
} from '../state/progressStore';
import { gradeExamSqlTask } from '../utils/gradeSqlSubmission';
import type { EvidenceRecord, ProgressSnapshot } from '../types/sandbox';

function makeValidCliReportJson(params: {
  attemptId: string;
  roleId: string;
  sectionId: 'python' | 'maintenance' | 'change_request';
  variantId: string;
  score?: number;
  status?: 'passed' | 'failed';
  regressionVerified?: boolean;
}) {
  const score = params.score ?? 20;
  const status = params.status ?? (score >= 16 ? 'passed' : 'failed');
  const pts = [
    Math.min(5, score),
    Math.min(5, Math.max(0, score - 5)),
    Math.min(5, Math.max(0, score - 10)),
    Math.min(5, Math.max(0, score - 15)),
  ];
  return JSON.stringify({
    schema_version: 'beelzebub.exam_cli_report.v1',
    policy_version: CURRENT_EVIDENCE_POLICY_VERSION,
    exam_attempt_id: params.attemptId,
    role_id: params.roleId,
    section_id: params.sectionId,
    variant_id: params.variantId,
    fixture_version: CURRENT_EVIDENCE_FIXTURE_VERSION,
    target: 'work',
    status,
    score,
    max_score: 20,
    critical_passed: pts[0] === 5 && pts[1] === 5,
    checks: [
      { check_id: 'core_heldout', label: 'Core behavior', points: pts[0], max_points: 5, critical: true, passed: pts[0] === 5 },
      { check_id: 'edge_regression', label: 'Edge cases', points: pts[1], max_points: 5, critical: true, passed: pts[1] === 5 },
      { check_id: 'learner_tests', label: 'Learner tests', points: pts[2], max_points: 5, critical: false, passed: pts[2] === 5 },
      { check_id: 'clean_deterministic', label: 'No regressions', points: pts[3], max_points: 5, critical: false, passed: pts[3] === 5 },
    ],
    submission_digest: `sha256:${params.sectionId.padEnd(64, 'a').slice(0, 64)}`,
    regression_test_verified: params.regressionVerified ?? true,
    completed_at: '2026-12-12T08:30:00Z',
  });
}

describe('B3 Evidence store, milestones & Offline Graduation Exam', () => {
  it('accepts kata.py tasks, preserves partial results and rejects zero-check passes', () => {
    const task = {
      task_id: 'kata:python', pack: 'python', target: 'practice', tool: 'pytest',
      status: 'passed', eligible_for_credit: true, checks_run: 12,
      source_digest: 'sha256:' + 'a'.repeat(64), fixture_version: '2026.12.v1',
    };
    const report = {
      schema_version: 'beelzebub.practice_report.v1', target: 'practice',
      generated_at: '2026-12-12T00:00:00Z', overall_status: 'incomplete',
      tasks: [task, { ...task, task_id: 'kata:go', pack: 'go', tool: 'go',
        status: 'missing_toolchain', eligible_for_credit: false, checks_run: 0 }],
    };
    const results = parseLocalEvidenceReportJson(JSON.stringify(report));
    expect(results.map(r => [r.taskId, r.status])).toEqual([['python', 'passed'], ['go', 'failed']]);
    report.tasks[0].checks_run = 0;
    expect(() => parseLocalEvidenceReportJson(JSON.stringify(report))).toThrow(/executed checks/);
  });

  it('rejects a zero-point pass, wrong-role reports and duplicate scoring checks', () => {
    const attempt = createGraduationExamAttempt({ roleId: 'data-engineer', seed: 1, timingMode: 'timed' });
    const snapshot = { ...createInitialProgress(), graduationExamAttempts: [{ ...attempt, status: 'passed' }] };
    expect(() => importProgressJson(JSON.stringify(snapshot))).toThrow(/disagrees/);
    const report = parseExamCliReportJson(JSON.stringify({ ...sampleCliReport, exam_attempt_id: attempt.attemptId }));
    expect(() => applyExamCliSectionReport(attempt, { ...report, roleId: 'mlops' })).toThrow(/role/);
    report.checks[1] = report.checks[0];
    expect(() => applyExamCliSectionReport(attempt, report)).toThrow(/anchor/);
  });

  it('keeps exam workspace and report commands isolated and uses the test environment', () => {
    for (const spec of EXAM_CLI_VARIANTS) {
      for (const cmd of [spec.initCommand, spec.verifyCommandTemplate]) {
        expect(cmd).toMatch(/^exercises\/python\/\.venv\/bin\/python /);
        expect(cmd).toContain('/tmp/{{attemptId}}-');
      }
    }
  });

  it('routes eligible learners to the executable SQL tab and flags incomplete early DE work', () => {
    const snap = createInitialProgress();
    for (let i = 1; i <= 6; i++) {
      const id = 'ch-0-' + i;
      snap.completedChapters.push(id);
      snap.quizScores[id] = { score: 4, total: 5, passedAt: Date.now() };
    }
    const skills = deriveSkillsDemonstrated(snap, 'data-engineer');
    expect(skills.nextAction.labTab).toBe('crucible');
    expect(skills.earlyDeCheckpoint.missingItems).toHaveLength(skills.earlyDeCheckpoint.totalUnits);
    expect(skills.earlyDeCheckpoint.missingItems).toContain('Analytics practice pack');
    snap.quizScores['ch-0-3'].score = 1;
    expect(deriveSkillsDemonstrated(snap).nextAction.targetId).toBe('ch-0-3');
  });

  it('executes all unseen Graduation Exam SQL reference solutions cleanly across primary & held-out fixtures while failing starters', async () => {
    for (const variant of EXAM_SQL_VARIANTS) {
      for (const task of variant.tasks) {
        const refRes = await gradeExamSqlTask(
          task,
          task.referenceSql,
          `ref-${task.taskId}`,
          CURRENT_EVIDENCE_FIXTURE_VERSION,
          { useWorker: false },
        );
        expect(refRes.fixture1Passed).toBe(true);
        expect(refRes.fixture2Passed).toBe(true);
        expect(refRes.receipt.outcome).toBe('correct');

        const starterRes = await gradeExamSqlTask(
          task,
          task.starterSql,
          `starter-${task.taskId}`,
          CURRENT_EVIDENCE_FIXTURE_VERSION,
          { useWorker: false },
        );
        expect(starterRes.fixture1Passed && starterRes.fixture2Passed).toBe(false);
        expect(starterRes.receipt.outcome).not.toBe('correct');
      }
    }
  });

  it('never awards independent exam, implementation, or portfolio credit from 100% chapters and practice sprint alone', () => {
    const snap = createInitialProgress(1_700_000_000);
    for (let a = 0; a <= 7; a += 1) {
      for (let c = 1; c <= 8; c += 1) {
        const id = `ch-${a}-${c}`;
        snap.completedChapters.push(id);
        snap.quizScores[id] = { score: 5, total: 5, passedAt: 1_700_000_001 };
      }
    }
    snap.interviewHistory = [
      {
        takenAt: 1_700_000_050,
        durationSec: 900,
        scorePct: 100,
        rawScorePct: 100,
        drillsPassed: 2,
        sqlPassed: 2,
        designPassed: 1,
        cardsReviewed: 5,
        attemptId: 'sprint-perfect-1',
        scoringVersion: 'v2-exec-sql',
        fixtureVersion: CURRENT_EVIDENCE_FIXTURE_VERSION,
        outcome: 'practice_target_met',
        reasonCodes: [],
        sectionSummary: {
          drills: { passed: 2, total: 2 },
          sql: {
            passed: 2,
            total: 2,
            verified: 2,
            outcomes: [
              { challengeId: 'sql-sargable-btree', outcome: 'correct', diagnosticCategory: 'none' },
              { challengeId: 'sql-window-dedup', outcome: 'correct', diagnosticCategory: 'none' },
            ],
          },
          design: { passed: 1, total: 1, scorePct: 100, rubricCoverageOnly: true },
          flashcards: { passed: 5, total: 5, selfRated: true },
        },
      },
    ];

    const derived = deriveSkillsDemonstrated(snap, 'data-engineer');
    const byId = new Map(derived.milestones.map((m) => [m.id, m]));
    expect(byId.get('foundations-completed')?.status).toBe('in-progress'); // still needs Python practice report!
    expect(byId.get('implementation-verified')?.status).toBe('not-started');
    expect(byId.get('interview-practice-passed')?.status).toBe('not-started');
    expect(byId.get('portfolio-ready')?.status).toBe('not-started');
    expect(derived.achievedCount).toBe(0);
  });

  it('walks from an empty snapshot through pause/reload, real SQLite execution, CLI JSON exchange, pending review, recorded human review, and sanitized export', async () => {
    let snap: ProgressSnapshot = createInitialProgress(1_700_100_000);
    expect(deriveSkillsDemonstrated(snap, 'data-engineer').achievedCount).toBe(0);

    // Start exam attempt (first attempt hides coaching until submission)
    let exam = createGraduationExamAttempt({
      roleId: 'data-engineer',
      seed: 101,
      timingMode: 'timed',
      accommodationsNote: 'Standard time',
      assisted: false,
      independentDeclared: true,
      now: 1_700_100_100,
    });
    expect(shouldRevealExamCoaching(exam)).toBe(false);

    // Pause between sections, persist to JSON, and reload cleanly
    exam = pauseGraduationExam(exam, 1_700_100_200);
    expect(exam.status).toBe('paused');
    snap = { ...snap, activeGraduationExam: exam, updatedAt: 1_700_100_200 };
    const reloaded = importProgressJson(exportProgressJson(snap));
    expect(reloaded.activeGraduationExam?.status).toBe('paused');

    exam = resumeGraduationExam(reloaded.activeGraduationExam!);
    expect(exam.status).toBe('in_progress');

    // Execute Section 1 SQL against real SQLite WASM fixtures
    const sqlVariant = getExamSqlVariant(exam.sections.sql.variantId)!;
    const [q1, q2] = await Promise.all([
      gradeExamSqlTask(sqlVariant.tasks[0], sqlVariant.tasks[0].referenceSql, exam.attemptId, exam.fixtureVersion, { useWorker: false }),
      gradeExamSqlTask(sqlVariant.tasks[1], sqlVariant.tasks[1].referenceSql, exam.attemptId, exam.fixtureVersion, { useWorker: false }),
    ]);
    exam = recordExamSqlSection(exam, {
      query1Fixture1Passed: q1.fixture1Passed,
      query1Fixture2Passed: q1.fixture2Passed,
      query2Fixture1Passed: q2.fixture1Passed,
      query2Fixture2Passed: q2.fixture2Passed,
      submissionDigest: 'sha256:sqlpass1111111111',
      elapsedSec: 640,
      now: 1_700_100_800,
    });
    expect(exam.sections.sql.status).toBe('passed');
    expect(exam.sections.sql.score).toBe(20);

    // Apply validated CLI JSON reports for Sections 2, 3, and 5
    for (const secId of ['python', 'maintenance', 'change_request'] as const) {
      const cliJson = makeValidCliReportJson({
        attemptId: exam.attemptId,
        roleId: exam.roleId,
        sectionId: secId,
        variantId: exam.sections[secId].variantId,
        score: 18,
      });
      const parsedCli = parseExamCliReportJson(cliJson);
      exam = applyExamCliSectionReport(exam, parsedCli, { elapsedSec: 1200, now: 1_700_102_000 });
      expect(exam.sections[secId].status).toBe('passed');
    }

    // Submit Section 4 Design draft -> must stay pending_review (never auto-pass!)
    exam = submitExamDesignDraft(exam, {
      submissionDigest: 'sha256:designdraft2222',
      elapsedSec: 950,
      now: 1_700_103_000,
    });
    expect(exam.sections.design.status).toBe('pending_review');
    expect(exam.status).toBe('pending_review');
    expect(shouldRevealExamCoaching(exam)).toBe(true);

    const pendingSnap: ProgressSnapshot = {
      ...reloaded,
      graduationExamAttempts: [exam],
      activeGraduationExam: exam,
    };
    const pendingSkills = deriveSkillsDemonstrated(pendingSnap, 'data-engineer');
    expect(pendingSkills.milestones.find((m) => m.id === 'interview-practice-passed')?.status).toBe(
      'pending-review',
    );
    expect(pendingSkills.provenance.pendingReviews).toBeGreaterThanOrEqual(1);

    // Record offline human review -> exam transitions to passed and milestone achieved!
    exam = recordExamDesignReview(exam, {
      scores: {
        requirements: 5,
        quantified_tradeoffs: 5,
        failure_recovery: 5,
        followup_adaptation: 3,
      },
      reviewedByType: 'human-offline',
      reviewRationale: 'Strong sizing math, idempotent ledger partitioning, and solid backfill sequence.',
      now: 1_700_104_000,
    });
    expect(exam.sections.design.score).toBe(18);
    expect(exam.status).toBe('passed');
    expect(exam.totalScore).toBe(92);

    for (const practice of [
      { ...exam, timingMode: 'untimed-practice' as const },
      { ...exam, sections: { ...exam.sections, sql: { ...exam.sections.sql, timedOut: true } } },
      { ...exam, sections: { ...exam.sections, design: { ...exam.sections.design, reviewedByType: 'self-review' as const } } },
    ]) {
      const report = deriveSkillsDemonstrated({ ...snap, graduationExamAttempts: [practice] }, 'data-engineer');
      expect(report.milestones[2].status).not.toBe('achieved');
    }
    const examEvidence = toGraduationExamEvidenceRecord(exam);
    const finalSnap = appendEvidenceRecords(
      {
        ...pendingSnap,
        graduationExamAttempts: [exam],
        activeGraduationExam: exam,
      },
      [examEvidence],
      1_700_104_000,
    );

    const roundTripped = importProgressJson(exportProgressJson(finalSnap));
    const derived = deriveSkillsDemonstrated(roundTripped, 'data-engineer');
    expect(derived.milestones.find((m) => m.id === 'interview-practice-passed')?.status).toBe('achieved');
    expect(derived.provenance.externalHumanReviewedExams).toBe(1);

    const exportedExam = JSON.parse(exportGraduationExamAttemptJson(exam)) as Record<string, unknown>;
    expect(exportedExam.schemaVersion).toBe('beelzebub.graduation_exam_export.v1');
    expect(exportedExam.status).toBe('passed');
  });

  it('enforces no cross-section compensation, avoids immediate repeats, labels assisted retries, detects regression/staleness, and preserves evidence on role switch', () => {
    // 1. No compensation: 4x20 + 1x15 = 95/100 MUST fail
    let exam = createGraduationExamAttempt({
      roleId: 'data-engineer',
      seed: 1,
      timingMode: 'timed',
      now: 1_700_200_000,
    });
    exam = recordExamSqlSection(exam, {
      query1Fixture1Passed: true,
      query1Fixture2Passed: true,
      query2Fixture1Passed: true,
      query2Fixture2Passed: true,
      submissionDigest: 'sha256:s1',
      elapsedSec: 500,
      timedOut: true,
    });
    expect(exam.sections.sql.timedOut).toBe(true);
    for (const secId of ['python', 'maintenance', 'change_request'] as const) {
      exam = applyExamCliSectionReport(
        exam,
        parseExamCliReportJson(
          makeValidCliReportJson({
            attemptId: exam.attemptId,
            roleId: exam.roleId,
            sectionId: secId,
            variantId: exam.sections[secId].variantId,
            score: secId === 'python' ? 15 : 20,
            status: secId === 'python' ? 'failed' : 'passed',
          }),
        ),
      );
    }
    exam = submitExamDesignDraft(exam, { submissionDigest: 'sha256:d1', elapsedSec: 600 });
    exam = recordExamDesignReview(exam, {
      scores: { requirements: 5, quantified_tradeoffs: 5, failure_recovery: 5, followup_adaptation: 5 },
      reviewedByType: 'self-review',
      reviewRationale: 'Complete self-review across all 4 anchors.',
    });
    expect(exam.totalScore).toBe(95);
    expect(exam.status).toBe('failed');

    // 2. Next attempt avoids repeating the same SQL & Design variants
    const secondAttempt = createGraduationExamAttempt({
      roleId: 'data-engineer',
      seed: 1,
      timingMode: 'untimed-practice',
      priorAttempts: [exam],
      assisted: true,
      now: 1_700_201_000,
    });
    expect(secondAttempt.sections.sql.variantId).not.toBe(exam.sections.sql.variantId);
    expect(secondAttempt.sections.design.variantId).not.toBe(exam.sections.design.variantId);
    expect(secondAttempt.assisted).toBe(true);
    expect(secondAttempt.independentDeclared).toBe(false);

    // 3. Assisted passing exam does NOT earn independent interview-practice-passed milestone
    let assistedPass = recordExamSqlSection(secondAttempt, {
      query1Fixture1Passed: true,
      query1Fixture2Passed: true,
      query2Fixture1Passed: true,
      query2Fixture2Passed: true,
      submissionDigest: 'sha256:s2',
      elapsedSec: 400,
    });
    for (const secId of ['python', 'maintenance', 'change_request'] as const) {
      assistedPass = applyExamCliSectionReport(
        assistedPass,
        parseExamCliReportJson(
          makeValidCliReportJson({
            attemptId: assistedPass.attemptId,
            roleId: assistedPass.roleId,
            sectionId: secId,
            variantId: assistedPass.sections[secId].variantId,
            score: 20,
          }),
        ),
      );
    }
    assistedPass = submitExamDesignDraft(assistedPass, { submissionDigest: 'sha256:d2', elapsedSec: 400 });
    assistedPass = recordExamDesignReview(assistedPass, {
      scores: { requirements: 5, quantified_tradeoffs: 5, failure_recovery: 5, followup_adaptation: 5 },
      reviewedByType: 'self-review',
      reviewRationale: 'Assisted practice run with thorough follow-up defense.',
    });
    expect(assistedPass.status).toBe('passed');
    const assistedSnap: ProgressSnapshot = {
      ...createInitialProgress(1_700_202_000),
      graduationExamAttempts: [assistedPass],
    };
    expect(
      deriveSkillsDemonstrated(assistedSnap, 'data-engineer').milestones.find(
        (m) => m.id === 'interview-practice-passed',
      )?.status,
    ).toBe('in-progress');

    // 4. Duplicate evidence rejected, regression after pass revokes credit, stale evidence flagged
    const pyPass: EvidenceRecord = {
      schemaVersion: 'beelzebub.practice_report.v1',
      policyVersion: CURRENT_EVIDENCE_POLICY_VERSION,
      taskId: 'python',
      roleId: 'data-engineer',
      attemptId: 'kata-py-1',
      source: 'kata-cli',
      target: 'practice',
      fixtureVersion: CURRENT_EVIDENCE_FIXTURE_VERSION,
      submissionDigest: 'sha256:aaaa',
      status: 'passed',
      checks: [{ checkId: 'kata_python', label: 'python', points: 1, maxPoints: 1, critical: true, passed: true }],
      reviewedByType: 'automated',
      completedAt: 1_700_200_000,
      executionMode: 'local-cli',
    };
    let snap = createInitialProgress(1_700_200_000);
    for (const chId of ['ch-0-1', 'ch-0-2', 'ch-0-3', 'ch-0-4', 'ch-0-5', 'ch-0-6']) {
      snap.completedChapters.push(chId);
      snap.quizScores[chId] = { score: 3, total: 3, passedAt: 1_700_200_000 };
    }
    const sqlPass: EvidenceRecord = {
      ...pyPass,
      taskId: 'sql-sargable-btree',
      attemptId: 'sql-1',
      source: 'browser-sql',
      target: 'sql-crucible',
      executionMode: 'browser-sim',
    };
    snap = appendEvidenceRecords(snap, [pyPass, sqlPass], 1_700_200_100);
    expect(
      deriveSkillsDemonstrated(snap, 'data-engineer').milestones.find(
        (m) => m.id === 'foundations-completed',
      )?.status,
    ).toBe('achieved');

    // Duplicate rejected atomically
    expect(() => appendEvidenceRecords(snap, [pyPass])).toThrow(/Duplicate evidence/);

    // Role switch recomputes scope without deleting evidence
    const genaiView = deriveSkillsDemonstrated(snap, 'applied-genai');
    expect(genaiView.milestones.find((m) => m.id === 'foundations-completed')?.status).toBe('achieved');
    expect(genaiView.manifest.electiveCapstones).toContain('cap-03');
    expect(snap.evidenceRecords?.length).toBe(2);

    // Regression after earlier pass revokes credit
    const pyRegressed: EvidenceRecord = {
      ...pyPass,
      attemptId: 'kata-py-2-regressed',
      submissionDigest: 'sha256:bbbb',
      status: 'failed',
      completedAt: 1_700_205_000,
    };
    const regressedSnap = appendEvidenceRecords(snap, [pyRegressed], 1_700_205_000);
    expect(
      deriveSkillsDemonstrated(regressedSnap, 'data-engineer').milestones.find(
        (m) => m.id === 'foundations-completed',
      )?.status,
    ).toBe('in-progress');

    // Stale evidence does not count and is surfaced in staleItems
    const stalePy: EvidenceRecord = {
      ...pyPass,
      attemptId: 'kata-py-stale',
      fixtureVersion: '2025.01.legacy',
      completedAt: 1_700_206_000,
    };
    const staleSnap = appendEvidenceRecords(snap, [stalePy], 1_700_206_000);
    const staleFoundations = deriveSkillsDemonstrated(staleSnap, 'data-engineer').milestones.find(
      (m) => m.id === 'foundations-completed',
    );
    expect(staleFoundations?.status).toBe('in-progress');
    expect(staleFoundations?.staleItems.length).toBeGreaterThan(0);
  });

  it('rejects non-practice kata/incident reports, parses local-lab & portfolio packet reports, and handles unavailable storage safely', () => {
    expect(() =>
      parseLocalEvidenceReportJson(
        JSON.stringify({
          schema_version: 'beelzebub.practice_report.v1',
          target: 'solutions',
          results: [{ task_id: 'python', status: 'passed', eligible_for_credit: false }],
        }),
      ),
    ).toThrow(/must be "practice"/);

    expect(() =>
      parseLocalEvidenceReportJson(
        JSON.stringify({
          schema_version: 'beelzebub.incident_report.v1',
          target: 'solution',
          results: [{ task_id: 'inc-01', status: 'passed', eligible_for_credit: false }],
        }),
      ),
    ).toThrow(/must be "work"/);

    const localLabRecords = parseLocalEvidenceReportJson(
      JSON.stringify({
        schema_version: 'beelzebub.local_lab_report.v1',
        profile_id: 'postgres',
        checks_run: [{ id: 'replay', passed: true }],
        execution_mode: 'local-service',
        status: 'passed',
        digest: 'sha256:pg1234',
        completed_at: '2026-12-12T08:00:00Z',
      }),
      'data-engineer',
    );
    expect(localLabRecords[0].source).toBe('local-lab-cli');
    expect(localLabRecords[0].executionMode).toBe('local-service');
    const actual = appendEvidenceRecords(createInitialProgress(), localLabRecords);
    expect(deriveSkillsDemonstrated(actual).provenance.localServiceVerified).toBe(1);

    const packetRecords = parseLocalEvidenceReportJson(
      JSON.stringify({
        schema_version: 'beelzebub.portfolio_packet.v1',
        project_id: 'cap-01-lifecycle',
        packet_digest: 'sha256:pkt9999',
        status: 'passed',
        follow_up_change_verified: true,
        benchmark_reproduced: true,
        generated_at: '2026-12-12T08:15:00Z',
      }),
      'data-engineer',
    );
    expect(packetRecords[0].source).toBe('portfolio-packet');
    expect(packetRecords[0].status).toBe('failed'); // No baseline or regression evidence

    // In Node without localStorage, saveProgressWithResult reports unavailable cleanly
    const saveRes = saveProgressWithResult(createInitialProgress(1));
    expect(saveRes.ok).toBe(false);
    expect(saveRes.error).toBe('unavailable');
  });

  it('cross-validates real Python exam_runner sample_cli_report_v1.json directly in TypeScript', () => {
    const raw = JSON.stringify(sampleCliReport);
    const parsed = parseExamCliReportJson(raw);
    expect(parsed.schemaVersion).toBe('beelzebub.exam_cli_report.v1');
    expect(parsed.sectionId).toBe('python');
    expect(parsed.variantId).toBe('py-de-v1');
    expect(parsed.score).toBe(20);
    expect(parsed.checks).toHaveLength(4);

    // Apply directly to a matching exam attempt
    const base = createGraduationExamAttempt({
      roleId: parsed.roleId,
      seed: 1,
      timingMode: 'timed',
      now: 1_700_500_000,
    });
    const matchedAttempt = {
      ...base,
      attemptId: parsed.examAttemptId,
      sections: {
        ...base.sections,
        python: { ...base.sections.python, variantId: parsed.variantId },
      },
    };
    const applied = applyExamCliSectionReport(matchedAttempt, parsed, { elapsedSec: 700 });
    expect(applied.sections.python.status).toBe('passed');
    expect(applied.sections.python.score).toBe(20);
  });

  it('cross-validates real D1 sample_portfolio_packet_v1.json and unlocks Portfolio ready milestone with a verified flagship', () => {
    const records = parseLocalEvidenceReportJson(
      JSON.stringify(samplePortfolioPacket),
      'data-engineer',
    );
    expect(records).toHaveLength(1);
    expect(records[0].source).toBe('portfolio-packet');
    expect(records[0].status).toBe('passed');

    let snap = createInitialProgress(1_700_600_000);
    snap.capstoneGrades['cap-01'] = {
      capstoneId: 'cap-01',
      mode: 'collab-local',
      graderAgent: 'human-reviewer-offline',
      graderType: 'human-offline',
      reviewStatus: 'reviewed',
      verifiedByVerifier: true,
      rubricVersion: '2026.12.v1',
      verificationRunId: 'vrun-01',
      gitAuditDigest: 'a'.repeat(64),
      submissionDigest: samplePortfolioPacket.baseline_submission_digest,
      conformancePassed: true,
      totalScore: 94,
      maxScore: 100,
      passed: true,
      summary: 'Verified lakehouse baseline.',
      rubricScores: [
        { criterionId: 'c1', label: 'Core', score: 94, maxScore: 100, passed: true, notes: 'ok' },
      ],
      gitHygieneNotes: [],
      revisionRequests: [],
      gradedAt: 1_700_590_000,
    };
    snap = appendEvidenceRecords(snap, records, 1_700_600_100);
    const derived = deriveSkillsDemonstrated(snap, 'data-engineer');
    expect(derived.milestones.find((m) => m.id === 'portfolio-ready')?.status).toBe('achieved');
    expect(deriveSkillsDemonstrated(snap, 'platform-sre').milestones[3].status).not.toBe('achieved');
    snap.capstoneGrades['cap-01'].submissionDigest = samplePortfolioPacket.release_v2_submission_digest;
    expect(deriveSkillsDemonstrated(snap, 'data-engineer').milestones[3].status).toBe('achieved');
    snap.capstoneGrades['cap-01'].submissionDigest = 'sha256:' + 'a'.repeat(64);
    expect(deriveSkillsDemonstrated(snap, 'data-engineer').milestones[3].status).not.toBe('achieved');
  });

  it('cross-validates real C1 local-labs/sample_local_lab_report_v1.json directly in TypeScript', () => {
    const records = parseLocalEvidenceReportJson(
      JSON.stringify(sampleLocalLabReport),
      'data-engineer',
    );
    expect(records).toHaveLength(1);
    expect(records[0].source).toBe('local-lab-cli');
    expect(records[0].taskId).toBe('local-lab:postgres');
    expect(records[0].executionMode).toBe('offline-fixture');
    expect(records[0].status).toBe('passed');

    const snap = appendEvidenceRecords(createInitialProgress(1_700_700_000), records, 1_700_700_100);
    const derived = deriveSkillsDemonstrated(snap, 'data-engineer');
    expect(derived.provenance.localServiceVerified).toBe(0);
    expect(derived.provenance.offlineFixtureVerified).toBe(1);
    // Optional local lab does NOT substitute for independent exam or verified capstone credit
    expect(derived.milestones.find((m) => m.id === 'interview-practice-passed')?.status).toBe('not-started');
  });
});
