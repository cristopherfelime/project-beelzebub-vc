import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getExamCliVariant,
  getExamDesignVariant,
  getExamSqlVariant,
} from '../data/graduationExamBank';
import {
  applyExamCliSectionReport,
  createGraduationExamAttempt,
  EXAM_SECTION_MIN_SCORE,
  EXAM_SECTION_ORDER,
  exportGraduationExamAttemptJson,
  pauseGraduationExam,
  recordExamDesignReview,
  recordExamSqlSection,
  resumeGraduationExam,
  shouldRevealExamCoaching,
  submitExamDesignDraft,
  toGraduationExamEvidenceRecord,
} from '../engines/graduationExamEngine';
import { parseExamCliReportJson } from '../state/progressStore';
import { gradeExamSqlTask } from '../utils/gradeSqlSubmission';
import type {
  EvidenceRecord,
  EvidenceReviewedByType,
  GraduationExamAttemptRecord,
  GraduationExamSectionId,
  GraduationExamTimingMode,
  RoleTrackId,
} from '../types/sandbox';
import { AlertTriangleIcon, CheckIcon } from './UiIcons';

const SECTION_LABELS: Record<GraduationExamSectionId, string> = {
  sql: '1. SQL Execution (20m)',
  python: '2. Python Implementation (35m)',
  maintenance: '3. Service Maintenance (40m)',
  design: '4. Design & Follow-Up (20m)',
  change_request: '5. Capstone Change Request (45m)',
};

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// Keep unfinished text in this tab only. Never include answers in progress exports.
const DRAFT_KEY = 'beelzebub.exam-draft.v1';

function readDraft(attempt?: GraduationExamAttemptRecord) {
  if (!attempt) return;
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
    if (draft?.id === attempt.attemptId &&
        EXAM_SECTION_ORDER.includes(draft.section) &&
        [draft.sql1, draft.sql2, draft.initial, draft.followup].every(v => typeof v === 'string')) {
      return draft as {
        section: GraduationExamSectionId; elapsed: number; sql1: string; sql2: string;
        initial: string; followup: string; unlocked: boolean;
      };
    }
  } catch { /* A blocked session store must not prevent starting an exam. */ }
}

function quickDigest(text: string): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv32:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function GraduationExamModal({
  roleId,
  activeExam,
  priorAttempts,
  onUpdateActiveExam,
  onCompleteExamAttempt,
  onClose,
}: {
  roleId: RoleTrackId;
  activeExam?: GraduationExamAttemptRecord;
  priorAttempts: readonly GraduationExamAttemptRecord[];
  onUpdateActiveExam: (exam: GraduationExamAttemptRecord | undefined) => void;
  onCompleteExamAttempt: (
    attempt: GraduationExamAttemptRecord,
    evidence: EvidenceRecord,
  ) => void;
  onClose: () => void;
}) {
  const [selectedRole, setSelectedRole] = useState<RoleTrackId>(activeExam?.roleId ?? roleId);
  const [timingMode, setTimingMode] = useState<GraduationExamTimingMode>(
    activeExam?.timingMode ?? 'timed',
  );
  const [seedInput, setSeedInput] = useState<number>(() =>
    activeExam?.seed ?? (priorAttempts.length + 1) * 101,
  );
  const [assistedRetry, setAssistedRetry] = useState<boolean>(activeExam?.assisted ?? false);
  const [independentDeclared, setIndependentDeclared] = useState<boolean>(
    activeExam?.independentDeclared ?? false,
  );
  const [accommodationsNote, setAccommodationsNote] = useState<string>(
    activeExam?.accommodationsNote ?? '',
  );
  const [saved] = useState(() => readDraft(activeExam));
  const [activeSection, setActiveSection] = useState<GraduationExamSectionId>(saved?.section ?? 'sql');
  const [sectionElapsedSec, setSectionElapsedSec] = useState(() =>
    Math.max(activeExam?.sections[activeSection].elapsedSec ?? 0,
      saved && Number.isSafeInteger(saved.elapsed) ? saved.elapsed : 0));

  const [sqlDraft1, setSqlDraft1] = useState(saved?.sql1 ?? '');
  const [sqlDraft2, setSqlDraft2] = useState(saved?.sql2 ?? '');
  const [sqlGrading, setSqlGrading] = useState<boolean>(false);
  const [sqlFeedback, setSqlFeedback] = useState<string | null>(null);

  const [cliInputs, setCliInputs] = useState<Record<'python' | 'maintenance' | 'change_request', string>>({
    python: '',
    maintenance: '',
    change_request: '',
  });
  const [cliFeedback, setCliFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [designInitialDraft, setDesignInitialDraft] = useState(saved?.initial ?? '');
  const [designFollowUpUnlocked, setDesignFollowUpUnlocked] = useState(saved?.unlocked === true);
  const [designFollowUpDraft, setDesignFollowUpDraft] = useState(saved?.followup ?? '');
  const [draftUnavailable, setDraftUnavailable] = useState(false);
  useEffect(() => {
    try {
      if (!activeExam) {
        sessionStorage.removeItem(DRAFT_KEY);
        return;
      }
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
        id: activeExam.attemptId, section: activeSection, elapsed: sectionElapsedSec,
        sql1: sqlDraft1, sql2: sqlDraft2, initial: designInitialDraft,
        followup: designFollowUpDraft, unlocked: designFollowUpUnlocked,
      }));
    } catch { setDraftUnavailable(true); }
  }, [activeExam, activeSection, sectionElapsedSec, sqlDraft1, sqlDraft2,
    designInitialDraft, designFollowUpDraft, designFollowUpUnlocked]);
  const [reviewScores, setReviewScores] = useState<{
    requirements: 0 | 3 | 5;
    quantified_tradeoffs: 0 | 3 | 5;
    failure_recovery: 0 | 3 | 5;
    followup_adaptation: 0 | 3 | 5;
  }>({
    requirements: 0,
    quantified_tradeoffs: 0,
    failure_recovery: 0,
    followup_adaptation: 0,
  });
  const [reviewType, setReviewType] = useState<
    Exclude<EvidenceReviewedByType, 'automated' | 'pending'>
  >('self-review');
  const [reviewRationale, setReviewRationale] = useState<string>('');
  const [designFeedback, setDesignFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [exportPreview, setExportPreview] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sqlVariant = useMemo(
    () => (activeExam ? getExamSqlVariant(activeExam.sections.sql.variantId) : undefined),
    [activeExam],
  );
  const pyVariant = useMemo(
    () => (activeExam ? getExamCliVariant(activeExam.sections.python.variantId) : undefined),
    [activeExam],
  );
  const maintVariant = useMemo(
    () => (activeExam ? getExamCliVariant(activeExam.sections.maintenance.variantId) : undefined),
    [activeExam],
  );
  const changeVariant = useMemo(
    () =>
      activeExam ? getExamCliVariant(activeExam.sections.change_request.variantId) : undefined,
    [activeExam],
  );
  const designVariant = useMemo(
    () => (activeExam ? getExamDesignVariant(activeExam.sections.design.variantId) : undefined),
    [activeExam],
  );

  useEffect(() => {
    if (sqlVariant) {
      setSqlDraft1((prev) => prev || sqlVariant.tasks[0].starterSql);
      setSqlDraft2((prev) => prev || sqlVariant.tasks[1].starterSql);
    }
  }, [sqlVariant]);

  useEffect(() => {
    if (!activeExam || activeExam.status !== 'in_progress' ||
        activeExam.sections[activeSection].status !== 'not_started' || sqlGrading) return;
    const startedAt = Date.now();
    const initial = sectionElapsedSec;
    const timer = window.setInterval(() => {
      setSectionElapsedSec(initial + Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam, activeSection, sqlGrading]);

  const withElapsedTime = (exam: GraduationExamAttemptRecord) => ({
    ...exam,
    sections: {
      ...exam.sections,
      [activeSection]: { ...exam.sections[activeSection], elapsedSec: sectionElapsedSec },
    },
  });

  const commitExamUpdate = (next: GraduationExamAttemptRecord) => {
    onUpdateActiveExam(next);
    if (next.status === 'passed' || next.status === 'failed' || next.status === 'pending_review') {
      onCompleteExamAttempt(next, toGraduationExamEvidenceRecord(next));
    }
  };

  const handleStartExam = () => {
    const fresh = createGraduationExamAttempt({
      roleId: selectedRole,
      seed: Math.max(1, Math.floor(seedInput) || 1),
      timingMode,
      priorAttempts,
      accommodationsNote,
      assisted: assistedRetry,
      independentDeclared: assistedRetry ? false : independentDeclared,
    });
    const variant = getExamSqlVariant(fresh.sections.sql.variantId);
    setSqlDraft1(variant?.tasks[0].starterSql ?? '');
    setSqlDraft2(variant?.tasks[1].starterSql ?? '');
    setCliInputs({ python: '', maintenance: '', change_request: '' });
    setReviewScores({ requirements: 0, quantified_tradeoffs: 0, failure_recovery: 0, followup_adaptation: 0 });
    setReviewType('self-review');
    setReviewRationale('');
    setExportNotice(null);
    setExportPreview(false);
    setDesignInitialDraft('');
    setDesignFollowUpDraft('');
    setDesignFollowUpUnlocked(false);
    setSectionElapsedSec(0);
    setActiveSection('sql');
    setSqlFeedback(null);
    setCliFeedback(null);
    setDesignFeedback(null);
    onUpdateActiveExam(fresh);
  };

  const handlePauseToggle = () => {
    if (!activeExam) {
      return;
    }
    const updated =
      activeExam.status === 'paused'
        ? resumeGraduationExam(activeExam)
        : pauseGraduationExam(withElapsedTime(activeExam));
    onUpdateActiveExam(updated);
  };

  const handleRunSqlSection = async () => {
    if (!activeExam || !sqlVariant || sqlGrading) {
      return;
    }
    setSqlGrading(true);
    setSqlFeedback(null);
    try {
      const [r1, r2] = await Promise.all([
        gradeExamSqlTask(
          sqlVariant.tasks[0],
          sqlDraft1,
          activeExam.attemptId,
          activeExam.fixtureVersion,
        ),
        gradeExamSqlTask(
          sqlVariant.tasks[1],
          sqlDraft2,
          activeExam.attemptId,
          activeExam.fixtureVersion,
        ),
      ]);

      if (!dialogRef.current) return;
      if ([r1, r2].some(r => ['runtime_unavailable', 'timeout'].includes(r.receipt.outcome))) {
        setSqlFeedback('SQLite could not finish. Your section was left unchanged. Retry when ready.');
        return;
      }
      const timedOut =
        activeExam.timingMode === 'timed' &&
        sectionElapsedSec > activeExam.sections.sql.suggestedLimitSec;
      const updated = recordExamSqlSection(activeExam, {
        query1Fixture1Passed: r1.fixture1Passed,
        query1Fixture2Passed: r1.fixture2Passed,
        query2Fixture1Passed: r2.fixture1Passed,
        query2Fixture2Passed: r2.fixture2Passed,
        submissionDigest: quickDigest(`${sqlDraft1}\n--\n${sqlDraft2}`),
        elapsedSec: sectionElapsedSec,
        timedOut,
      });
      commitExamUpdate(updated);
      setSqlFeedback(
        `SQL graded: ${updated.sections.sql.score}/20 (${updated.sections.sql.status}). Q1: ${r1.receipt.feedback} | Q2: ${r2.receipt.feedback}`,
      );
    } catch (err) {
      setSqlFeedback(err instanceof Error ? err.message : 'SQL execution failed.');
    } finally {
      setSqlGrading(false);
    }
  };

  const handleImportCliSection = (sectionId: 'python' | 'maintenance' | 'change_request') => {
    if (!activeExam) {
      return;
    }
    try {
      const parsed = parseExamCliReportJson(cliInputs[sectionId]);
      if (parsed.sectionId !== sectionId) throw new Error('Choose the section named in this report.');
      const timedOut =
        activeExam.timingMode === 'timed' &&
        sectionElapsedSec > activeExam.sections[sectionId].suggestedLimitSec;
      const updated = applyExamCliSectionReport(activeExam, parsed, {
        elapsedSec: sectionElapsedSec,
        timedOut,
      });
      commitExamUpdate(updated);
      setCliFeedback({
        kind: 'ok',
        text: `Imported ${sectionId} CLI report: ${updated.sections[sectionId].score}/20 (${updated.sections[sectionId].status}).`,
      });
    } catch (err) {
      setCliFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Invalid CLI report JSON.',
      });
    }
  };

  const handleSubmitDesign = () => {
    if (!activeExam) {
      return;
    }
    if (designInitialDraft.trim().length < 40 || designFollowUpDraft.trim().length < 25) {
      setDesignFeedback({
        kind: 'err',
        text: 'Write both your initial architecture trade-offs (>= 40 chars) and follow-up adaptation (>= 25 chars) before submitting.',
      });
      return;
    }
    const timedOut =
      activeExam.timingMode === 'timed' &&
      sectionElapsedSec > activeExam.sections.design.suggestedLimitSec;
    const updated = submitExamDesignDraft(activeExam, {
      submissionDigest: quickDigest(`${designInitialDraft}\n---\n${designFollowUpDraft}`),
      elapsedSec: sectionElapsedSec,
      timedOut,
    });
    commitExamUpdate(updated);
    setDesignFeedback({
      kind: 'ok',
      text: 'Design draft recorded as Pending Review. Record a self-review or offline human review below to finalize the Design score.',
    });
  };

  const handleRecordDesignReview = () => {
    if (!activeExam) {
      return;
    }
    try {
      const updated = recordExamDesignReview(activeExam, {
        scores: reviewScores,
        reviewedByType: reviewType,
        reviewRationale,
      });
      commitExamUpdate(updated);
      setDesignFeedback({
        kind: 'ok',
        text: `Design review saved (${reviewType}): ${updated.sections.design.score}/20 (${updated.sections.design.status}). Overall exam status: ${updated.status}.`,
      });
    } catch (err) {
      setDesignFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to save design review.',
      });
    }
  };

  const handleCopyExport = async () => {
    if (!activeExam) {
      return;
    }
    const payload = exportGraduationExamAttemptJson(activeExam);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(payload);
        setExportNotice('Copied sanitized Graduation Exam JSON to clipboard.');
        return;
      }
    } catch {
      // Fallback notice below
    }
    setExportPreview(true);
    setExportNotice('Sanitized export JSON ready in preview below.');
  };

  const revealCoaching = activeExam ? shouldRevealExamCoaching(activeExam) : false;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="graduation-exam-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="modal-dialog stack"
        style={{ maxWidth: 960, maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div className="panel-header">
          <div>
            <h2 id="graduation-exam-title" className="panel-title">
              Offline Graduation Exam (5 x 20 pts)
            </h2>
            <p className="panel-subtitle">
              Unseen case bank separate from solved quizzes &amp; drills. Requires &gt;= {EXAM_SECTION_MIN_SCORE}/20
              on every section (no compensation), both SQL queries correct, critical checks passed, and a reviewed Design defense.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {!activeExam ? (
          <div className="stack">
            <div className="callout">
              <strong>Independence &amp; Offline Exchange:</strong> First attempts hide worked
              answers and coaching until submission. Sections 2, 3, and 5 run in your local terminal
              via <code>exercises/exam_runner.py</code> and exchange validated JSON reports (no
              browser shell execution). Independent credit requires a declared unassisted timed attempt
              within the section limits and an offline human design review. Self-review and AI feedback
              are available for practice.
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="exam-role-select">
                  Target Role Track
                </label>
                <select
                  id="exam-role-select"
                  className="input"
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value as RoleTrackId)}
                >
                  <option value="data-engineer">Data Engineer</option>
                  <option value="mlops">MLOps Engineer</option>
                  <option value="applied-genai">Applied GenAI Engineer</option>
                  <option value="platform-sre">Cloud &amp; Platform SRE</option>
                  <option value="full-staff">Full-Staff (Cross-Specialty Sample)</option>
                </select>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="exam-timing-select">
                  Timing Mode
                </label>
                <select
                  id="exam-timing-select"
                  className="input"
                  value={timingMode}
                  onChange={(e) => setTimingMode(e.target.value as GraduationExamTimingMode)}
                >
                  <option value="timed">Suggested Exam Timers (20 / 35 / 40 / 20 / 45 min)</option>
                  <option value="untimed-practice">Untimed Practice Mode</option>
                </select>
              </div>
            </div>

            <div className="grid-2">
              <div className="field">
                <label className="field-label" htmlFor="exam-seed-input">
                  Deterministic Case Seed (avoids repeating last attempt)
                </label>
                <input
                  id="exam-seed-input"
                  type="number"
                  min={1}
                  className="input mono"
                  value={seedInput}
                  onChange={(e) => setSeedInput(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="exam-accommodations">
                  Timing / Accessibility Accommodations (recorded transparently)
                </label>
                <input
                  id="exam-accommodations"
                  type="text"
                  className="input"
                  placeholder="Optional (e.g., 1.5x extended time, screen reader)"
                  value={accommodationsNote}
                  onChange={(e) => setAccommodationsNote(e.target.value)}
                />
              </div>
            </div>

            <div className="row-wrap">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                <input
                  type="checkbox"
                  checked={independentDeclared && !assistedRetry}
                  disabled={assistedRetry}
                  onChange={(e) => setIndependentDeclared(e.target.checked)}
                />
                <span>I declare this attempt is independent work (no AI hints or worked solutions).</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                <input
                  type="checkbox"
                  checked={assistedRetry}
                  onChange={(e) => {
                    setAssistedRetry(e.target.checked);
                    if (e.target.checked) {
                      setIndependentDeclared(false);
                    }
                  }}
                />
                <span>Assisted retry / practice run (labeled separately; does not earn independent credit)</span>
              </label>
            </div>

            <div className="row-wrap">
              <button type="button" className="btn btn-primary" onClick={handleStartExam}>
                Start New Graduation Exam Attempt
              </button>
            </div>

            {priorAttempts.length > 0 && (
              <div className="stack">
                <strong style={{ fontSize: 14 }}>Prior Exam Attempts ({priorAttempts.length})</strong>
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Attempt</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Score</th>
                        <th>Independence / Review</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priorAttempts.slice().reverse().map((att) => (
                        <tr key={att.attemptId}>
                          <td className="mono" style={{ fontSize: 11.5 }}>{att.attemptId}</td>
                          <td>{att.roleId}</td>
                          <td>
                            <span
                              className={`badge ${
                                att.status === 'passed'
                                  ? 'badge-ok'
                                  : att.status === 'pending_review'
                                    ? 'badge-warn'
                                    : 'badge-err'
                              }`}
                            >
                              {att.status}
                            </span>
                          </td>
                          <td className="mono">{att.totalScore}/100</td>
                          <td>
                            {att.assisted ? 'Assisted retry' : att.independentDeclared ? 'Independent' : 'Practice'} · Design:{' '}
                            {att.sections.design.reviewedByType}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="stack">
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <div className="row-wrap">
                <span className="badge badge-accent mono">{activeExam.attemptId}</span>
                <span className="badge">{activeExam.roleId}</span>
                <span className="badge">
                  {activeExam.assisted ? 'Assisted retry' : activeExam.timingMode === 'untimed-practice'
                    ? 'Untimed practice' : activeExam.independentDeclared ? 'Independence declared' : 'Practice'}
                </span>
                <span
                  className={`badge ${
                    activeExam.status === 'passed'
                      ? 'badge-ok'
                      : activeExam.status === 'pending_review' || activeExam.status === 'paused'
                        ? 'badge-warn'
                        : activeExam.status === 'failed'
                          ? 'badge-err'
                          : 'badge-accent'
                  }`}
                >
                  {activeExam.status} · {activeExam.totalScore}/100
                </span>
              </div>
              <div className="row-wrap">
                <span className="badge mono">
                  Section timer: {formatClock(sectionElapsedSec)}
                  {activeExam.timingMode === 'timed'
                    ? ` / ${formatClock(activeExam.sections[activeSection].suggestedLimitSec)}`
                    : ' (untimed)'}
                </span>
                {(activeExam.status === 'in_progress' || activeExam.status === 'paused') && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={sqlGrading}
                    onClick={handlePauseToggle}
                  >
                    {activeExam.status === 'paused' ? 'Resume Exam' : 'Pause & Save'}
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyExport}>
                  Export Attempt JSON
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={sqlGrading}
                  onClick={() => onUpdateActiveExam(undefined)}
                >
                  Start Fresh Attempt
                </button>
              </div>
            </div>

            <p className="panel-subtitle">
              {draftUnavailable ? 'Draft storage unavailable. Save answers before closing.' :
                'Unsubmitted SQL and design drafts stay in this tab until you start fresh or close the tab.'}
            </p>
            {exportNotice && (
              <div className="callout callout-ok" role="status">
                {exportNotice}
              </div>
            )}

            {exportPreview && <textarea className="input mono" aria-label="Exam export JSON"
              readOnly rows={6} value={exportGraduationExamAttemptJson(activeExam)} />}
            {activeExam.status === 'paused' && (
              <div className="callout callout-warn">
                <strong>Exam Paused:</strong> Progress is persisted in your browser profile so you can
                safely reload and resume between sections.
              </div>
            )}

            <div className="tabs" role="tablist" aria-label="Graduation Exam Sections">
              {EXAM_SECTION_ORDER.map((secId) => {
                const sec = activeExam.sections[secId];
                return (
                  <button
                    key={secId}
                    type="button"
                    role="tab"
                    disabled={sqlGrading}
                    aria-selected={activeSection === secId}
                    className={`tab-btn ${activeSection === secId ? 'active' : ''}`}
                    onClick={() => {
                      if (secId === activeSection) return;
                      onUpdateActiveExam(withElapsedTime(activeExam));
                      setActiveSection(secId);
                      setSectionElapsedSec(sec.elapsedSec);
                    }}
                  >
                    <span>{SECTION_LABELS[secId]}</span>{' '}
                    <span className="badge mono">
                      {sec.status === 'passed' ? (
                        <CheckIcon size={11} />
                      ) : sec.status === 'failed' ? (
                        <AlertTriangleIcon size={11} />
                      ) : null}{' '}
                      {sec.score}/20
                    </span>
                  </button>
                );
              })}
            </div>

            {activeSection === 'sql' && sqlVariant && (
              <div className="stack">
                <h3 className="panel-title">{sqlVariant.title}</h3>
                {sqlVariant.tasks.map((task, idx) => (
                  <div key={task.taskId} className="panel stack">
                    <strong>{task.title}</strong>
                    <p style={{ margin: 0, fontSize: 13.5 }}>{task.prompt}</p>
                    <pre className="code-block">{task.schemaSql.trim()}</pre>
                    <textarea
                      className="input mono"
                      rows={6}
                      disabled={sqlGrading || activeExam.status === 'paused'}
                      aria-label={task.title}
                      value={idx === 0 ? sqlDraft1 : sqlDraft2}
                      onChange={(e) =>
                        idx === 0 ? setSqlDraft1(e.target.value) : setSqlDraft2(e.target.value)
                      }
                    />
                    {revealCoaching && (
                      <div className="callout">
                        <strong>Post-Submission Coaching:</strong> {task.coachingNote}
                      </div>
                    )}
                  </div>
                ))}
                {sqlFeedback && (
                  <div className="callout" role="status">
                    {sqlFeedback}
                  </div>
                )}
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={sqlGrading || activeExam.status === 'paused'}
                    onClick={handleRunSqlSection}
                  >
                    {sqlGrading ? 'Executing SQLite Fixtures...' : 'Execute & Grade Both SQL Queries'}
                  </button>
                </div>
              </div>
            )}

            {(activeSection === 'python' ||
              activeSection === 'maintenance' ||
              activeSection === 'change_request') && (() => {
              const cliSpec =
                activeSection === 'python'
                  ? pyVariant
                  : activeSection === 'maintenance'
                    ? maintVariant
                    : changeVariant;
              if (!cliSpec) return null;
              const verifyCmd = cliSpec.verifyCommandTemplate
                .replace('{{role}}', activeExam.roleId)
                .replaceAll('{{attemptId}}', activeExam.attemptId);
              return (
                <div className="stack">
                  <h3 className="panel-title">{cliSpec.title}</h3>
                  <p className="panel-subtitle">{cliSpec.summary}</p>
                  <div className="field">
                    <span className="field-label">1. Initialize Disposable Local Workspace</span>
                    <pre className="code-block">{cliSpec.initCommand.replaceAll('{{attemptId}}', activeExam.attemptId)}</pre>
                  </div>
                  <div className="field">
                    <span className="field-label">2. Run Verifier &amp; Emit Validated JSON Report</span>
                    <pre className="code-block">{verifyCmd}</pre>
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor={`exam-cli-json-${activeSection}`}>
                      3. Paste <code>beelzebub.exam_cli_report.v1</code> JSON
                    </label>
                    <textarea
                      id={`exam-cli-json-${activeSection}`}
                      className="input mono"
                      rows={5}
                      value={cliInputs[activeSection]}
                      onChange={(e) =>
                        setCliInputs((prev) => ({ ...prev, [activeSection]: e.target.value }))
                      }
                    />
                  </div>
                  {cliFeedback && (
                    <div
                      className={`callout ${cliFeedback.kind === 'ok' ? 'callout-ok' : 'callout-err'}`}
                      role={cliFeedback.kind === 'err' ? 'alert' : 'status'}
                    >
                      {cliFeedback.text}
                    </div>
                  )}
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={
                        cliInputs[activeSection].trim().length === 0 ||
                        activeExam.status === 'paused'
                      }
                      onClick={() => handleImportCliSection(activeSection)}
                    >
                      Validate &amp; Apply CLI Report
                    </button>
                  </div>
                  {revealCoaching && (
                    <div className="callout">
                      <strong>Post-Submission Coaching:</strong> {cliSpec.coachingNote}
                    </div>
                  )}
                </div>
              );
            })()}

            {activeSection === 'design' && designVariant && (
              <div className="stack">
                <h3 className="panel-title">{designVariant.title}</h3>
                <p style={{ margin: 0, fontSize: 14 }}>{designVariant.initialPrompt}</p>
                <ul className="lesson-bullets">
                  {designVariant.constraints.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
                <div className="field">
                  <label className="field-label" htmlFor="exam-design-initial">
                    Initial Architecture &amp; Quantified Trade-Offs
                  </label>
                  <textarea
                    id="exam-design-initial"
                    className="input"
                    rows={5}
                    readOnly={designFollowUpUnlocked || activeExam.status === 'paused'}
                    value={designInitialDraft}
                    onChange={(e) => setDesignInitialDraft(e.target.value)}
                  />
                </div>
                {!designFollowUpUnlocked ? (
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={activeExam.status === 'paused' || designInitialDraft.trim().length < 40}
                      onClick={() => setDesignFollowUpUnlocked(true)}
                    >
                      Lock Initial Draft &amp; Reveal Timed Follow-Up
                    </button>
                  </div>
                ) : (
                  <div className="stack">
                    <div className="callout callout-warn">
                      <strong>{designVariant.followUpPrompt}</strong>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="exam-design-followup">
                        Follow-Up Adaptation Response
                      </label>
                      <textarea
                        id="exam-design-followup"
                        className="input"
                        rows={4}
                        readOnly={activeExam.status === 'paused'}
                        value={designFollowUpDraft}
                        onChange={(e) => setDesignFollowUpDraft(e.target.value)}
                      />
                    </div>
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={activeExam.status === 'paused'}
                        onClick={handleSubmitDesign}
                      >
                        Submit Design Draft (Marks Pending Review)
                      </button>
                    </div>
                  </div>
                )}

                {activeExam.sections.design.status !== 'not_started' && (
                  <div className="panel stack">
                    <div className="panel-header">
                      <strong>Record Design Rubric Review (0 / 3 / 5 Anchors)</strong>
                      <span className="badge badge-warn">
                        Current reviewer: {activeExam.sections.design.reviewedByType}
                      </span>
                    </div>
                    {designVariant.checks.map((chk) => (
                      <div key={chk.checkId} className="field">
                        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                          <span className="field-label">
                            {chk.label} {chk.critical ? '(Critical)' : ''}
                          </span>
                          <select
                            className="input"
                            style={{ width: 'auto' }}
                            aria-label={`Score for ${chk.label}`}
                            value={reviewScores[chk.checkId]}
                            onChange={(e) =>
                              setReviewScores((prev) => ({
                                ...prev,
                                [chk.checkId]: Number(e.target.value) as 0 | 3 | 5,
                              }))
                            }
                          >
                            <option value={0}>0 — {chk.anchor0}</option>
                            <option value={3}>3 — {chk.anchor3}</option>
                            <option value={5}>5 — {chk.anchor5}</option>
                          </select>
                        </div>
                      </div>
                    ))}
                    <div className="grid-2">
                      <div className="field">
                        <label className="field-label" htmlFor="exam-design-reviewer-type">
                          Reviewer Type
                        </label>
                        <select
                          id="exam-design-reviewer-type"
                          className="input"
                          value={reviewType}
                          onChange={(e) =>
                            setReviewType(
                              e.target.value as Exclude<
                                EvidenceReviewedByType,
                                'automated' | 'pending'
                              >,
                            )
                          }
                        >
                          <option value="self-review">Self-Review (practice / declared)</option>
                          <option value="human-offline">External Offline Human Reviewer</option>
                          <option value="ai-assisted">AI-Assisted Review (disclosed)</option>
                        </select>
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="exam-design-rationale">
                          Recorded Review Rationale (&gt;= 12 chars)
                        </label>
                        <input
                          id="exam-design-rationale"
                          type="text"
                          className="input"
                          placeholder="Explain strengths, sizing math accuracy, and follow-up gaps..."
                          value={reviewRationale}
                          onChange={(e) => setReviewRationale(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={activeExam.status === 'paused'}
                        onClick={handleRecordDesignReview}
                      >
                        Save Design Review
                      </button>
                    </div>
                  </div>
                )}

                {designFeedback && (
                  <div
                    className={`callout ${designFeedback.kind === 'ok' ? 'callout-ok' : 'callout-err'}`}
                    role={designFeedback.kind === 'err' ? 'alert' : 'status'}
                  >
                    {designFeedback.text}
                  </div>
                )}

                {revealCoaching && (
                  <div className="callout">
                    <strong>Post-Submission Coaching:</strong> {designVariant.postSubmissionCoaching}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
