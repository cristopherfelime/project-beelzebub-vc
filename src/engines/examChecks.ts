import type { EvidenceCheckSummary, GraduationExamSectionId } from '../types/sandbox';

const CLI_CHECKS = ['core_heldout', 'edge_regression', 'learner_tests', 'clean_deterministic'];
const CHECKS: Record<GraduationExamSectionId, string[]> = {
  sql: ['sql_q1_primary', 'sql_q1_holdout', 'sql_q2_primary', 'sql_q2_holdout'],
  python: CLI_CHECKS,
  maintenance: CLI_CHECKS,
  change_request: CLI_CHECKS,
  design: ['requirements', 'quantified_tradeoffs', 'failure_recovery', 'followup_adaptation'],
};

// Shared by CLI import and progress restoration. Match the anchors in exam_runner.py.
export function validateExamChecks(
  section: GraduationExamSectionId,
  checks: readonly EvidenceCheckSummary[],
  score: number,
  criticalPassed: boolean,
): void {
  const expected = CHECKS[section];
  if (checks.length !== expected.length) throw new Error('Exam requires four named checks.');
  expected.forEach((id, index) => {
    const check = checks.find((c) => c.checkId === id);
    const critical = section === 'sql' || index < 2;
    const anchors = section === 'sql' ? [0, 5] : [0, 3, 5];
    if (!check || check.maxPoints !== 5 || check.critical !== critical ||
        !anchors.includes(check.points) || check.passed !== (section === 'design' ? check.points >= 3 : check.points === 5)) {
      throw new Error(`Invalid exam check or scoring anchor for ${section} / ${id}.`);
    }
  });
  if (checks.reduce((sum, c) => sum + c.points, 0) !== score ||
      criticalPassed !== checks.every((c) => !c.critical || c.passed)) {
    throw new Error('Exam score or critical result disagrees with the checks.');
  }
}
