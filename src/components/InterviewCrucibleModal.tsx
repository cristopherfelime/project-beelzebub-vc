import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AiStudioTip } from './AiStudioTip';
import { InlineText } from './InlineText';
import { AlertTriangleIcon, CheckIcon, XMarkIcon } from './UiIcons';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import { ACT_INDEX, getChapterIndexById } from '../curriculum/actIndex';
import type { ChapterDefinition } from '../curriculum/types';
import { CHAOS_DRILLS } from '../data/chaosDrills';
import { FLASHCARDS } from '../data/flashcards';
import {
  evaluateDiagnosticHypothesis,
  extractFallbackKeywords,
  type DiagnosticHypothesisResult,
} from '../engines/assessmentEngine';
import {
  buildDiagnosticExam,
  buildInterviewSprint,
  scoreDiagnosticExam,
  scoreInterviewSprint,
  type DiagnosticQuestionItem,
  type DiagnosticScoreResult,
  type InterviewSprintScoreResult,
} from '../engines/interviewEngine';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  type DesignDefenseResult,
  type SqlEvaluationResult,
} from '../engines/sqlCrucibleEngine';
import type {
  DiagnosticResultRecord,
  InterviewAttemptRecord,
  ProgressSnapshot,
} from '../types/sandbox';

export interface InterviewCrucibleModalProps {
  initialTab: 'diagnostic' | 'interview';
  progress: ProgressSnapshot;
  onClose: (restoreFocus?: boolean) => void;
  onOpenChapter: (chapterId: string) => void;
  onSaveDiagnostic: (result: DiagnosticResultRecord) => void;
  onSaveInterviewAttempt: (record: InterviewAttemptRecord) => void;
}

const DIAGNOSTIC_BUDGET_SEC = 15 * 60;
const INTERVIEW_BUDGET_SEC = 30 * 60;
const CRUCIBLE_MODAL_TABS: readonly ('diagnostic' | 'interview')[] = ['diagnostic', 'interview'];

let cachedChaptersPromise: Promise<ChapterDefinition[]> | null = null;

function loadAllCurriculumChapters(): Promise<ChapterDefinition[]> {
  if (!cachedChaptersPromise) {
    cachedChaptersPromise = import('../curriculum/registry')
      .then((mod) => mod.ALL_CHAPTERS)
      .catch((err) => {
        cachedChaptersPromise = null;
        throw err;
      });
  }
  return cachedChaptersPromise;
}

function formatCountdown(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortDate(timestamp: number): string {
  if (!Number.isFinite(timestamp) || timestamp <= 0) {
    return '-';
  }
  try {
    return new Date(timestamp).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export function InterviewCrucibleModal({
  initialTab,
  progress,
  onClose,
  onOpenChapter,
  onSaveDiagnostic,
  onSaveInterviewAttempt,
}: InterviewCrucibleModalProps) {
  const [activeTab, setActiveTab] = useState<'diagnostic' | 'interview'>(initialTab);
  const { getTabProps: getModalTabProps } = useTablistKeyboardNav(
    CRUCIBLE_MODAL_TABS,
    activeTab,
    setActiveTab,
  );
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  // Sync tab if caller re-opens or switches requested mode
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Auto-focus Close button & trap Tab inside dialog
  useEffect(() => {
    closeBtnRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialogRef.current) {
        return;
      }
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !dialogRef.current.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  // ============================================================================
  // Tab 1: 15-Minute Diagnostic Placement Exam State
  // ============================================================================
  const [diagChapters, setDiagChapters] = useState<ChapterDefinition[] | null>(null);
  const [diagLoading, setDiagLoading] = useState<boolean>(false);
  const [diagLoadError, setDiagLoadError] = useState<string | null>(null);
  const [diagSeed, setDiagSeed] = useState<number>(1);
  const [diagAnswers, setDiagAnswers] = useState<Record<string, string>>({});
  const [diagResult, setDiagResult] = useState<DiagnosticScoreResult | null>(null);
  const [diagSecondsLeft, setDiagSecondsLeft] = useState<number>(DIAGNOSTIC_BUDGET_SEC);
  const [diagTimerRunning, setDiagTimerRunning] = useState<boolean>(false);

  const ensureDiagnosticChapters = useCallback(() => {
    if (diagChapters) {
      return;
    }
    let cancelled = false;
    setDiagLoading(true);
    setDiagLoadError(null);
    loadAllCurriculumChapters()
      .then((chapters) => {
        if (!cancelled) {
          setDiagChapters(chapters);
          setDiagLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setDiagLoadError(
            err instanceof Error ? err.message : 'Failed to load curriculum quiz bank.',
          );
          setDiagLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [diagChapters]);

  useEffect(() => {
    if (activeTab !== 'diagnostic') {
      return;
    }
    return ensureDiagnosticChapters();
  }, [activeTab, ensureDiagnosticChapters]);

  useEffect(() => {
    if (!diagTimerRunning || activeTab !== 'diagnostic') {
      return;
    }
    const timerId = window.setInterval(() => {
      setDiagSecondsLeft((prev) => {
        if (prev <= 1) {
          setDiagTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [diagTimerRunning, activeTab]);

  const diagQuestions: DiagnosticQuestionItem[] = useMemo(() => {
    if (!diagChapters || diagChapters.length === 0) {
      return [];
    }
    return buildDiagnosticExam(diagChapters, diagSeed);
  }, [diagChapters, diagSeed]);

  const diagAnsweredCount = useMemo(
    () => diagQuestions.filter((q) => Boolean(diagAnswers[q.examQuestionId])).length,
    [diagQuestions, diagAnswers],
  );

  const handleSubmitDiagnostic = () => {
    if (!diagChapters || diagQuestions.length === 0) {
      return;
    }
    const scored = scoreDiagnosticExam(diagQuestions, diagAnswers, diagChapters);
    setDiagResult(scored);
    setDiagTimerRunning(false);
    onSaveDiagnostic({
      takenAt: scored.takenAt,
      totalCorrect: scored.totalCorrect,
      totalQuestions: scored.totalQuestions,
      actScores: scored.actScores,
      recommendedChapters: scored.recommendedChapters,
    });
  };

  const handleResetDiagnostic = () => {
    setDiagSeed((prev) => prev + 1);
    setDiagAnswers({});
    setDiagResult(null);
    setDiagSecondsLeft(DIAGNOSTIC_BUDGET_SEC);
    setDiagTimerRunning(true);
  };

  // ============================================================================
  // Tab 2: 30-Minute Timed Mock-Interview Crucible State
  // ============================================================================
  const [sprintSeed, setSprintSeed] = useState<number>(1);
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState<number>(INTERVIEW_BUDGET_SEC);
  const [sprintTimerRunning, setSprintTimerRunning] = useState<boolean>(true);

  const [drillHypotheses, setDrillHypotheses] = useState<Record<string, string>>({});
  const [drillHypothesisFeedback, setDrillHypothesisFeedback] = useState<
    Record<string, DiagnosticHypothesisResult>
  >({});
  const [drillAnswers, setDrillAnswers] = useState<Record<string, string>>({});

  const [sqlAnswers, setSqlAnswers] = useState<Record<string, string>>({});
  const [sqlFeedbackById, setSqlFeedbackById] = useState<Record<string, SqlEvaluationResult>>({});

  const [designAnswers, setDesignAnswers] = useState<Record<number, string>>({});
  const [designFeedback, setDesignFeedback] = useState<DesignDefenseResult | null>(null);

  const [cardDraftNotes, setCardDraftNotes] = useState<Record<string, string>>({});
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});
  const [cardGrades, setCardGrades] = useState<Record<string, 'recalled' | 'missed'>>({});

  const [sprintScore, setSprintScore] = useState<InterviewSprintScoreResult | null>(null);

  const sprint = useMemo(
    () =>
      buildInterviewSprint(
        sprintSeed,
        CHAOS_DRILLS,
        SQL_CRUCIBLE_CHALLENGES,
        DESIGN_PUSHBACK_SCENARIOS,
        FLASHCARDS,
      ),
    [sprintSeed],
  );

  // Initialize starter SQL drafts whenever a new sprint seed generates
  useEffect(() => {
    const nextSql: Record<string, string> = {};
    for (const challenge of sprint.sqlChallenges) {
      nextSql[challenge.id] = challenge.starterSql;
    }
    setSqlAnswers(nextSql);
  }, [sprint]);

  useEffect(() => {
    if (!sprintTimerRunning || activeTab !== 'interview') {
      return;
    }
    const timerId = window.setInterval(() => {
      setSprintSecondsLeft((prev) => {
        if (prev <= 1) {
          setSprintTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [sprintTimerRunning, activeTab]);

  const handleCheckDrillHypothesis = (drillId: string, rootCause: string, keywords?: string[]) => {
    const input = drillHypotheses[drillId] ?? '';
    const kwList =
      keywords && keywords.length > 0 ? keywords : extractFallbackKeywords(rootCause);
    const res = evaluateDiagnosticHypothesis(input, kwList);
    setDrillHypothesisFeedback((prev) => ({ ...prev, [drillId]: res }));
  };

  const handleCheckSql = (challengeId: string) => {
    const sql = sqlAnswers[challengeId] ?? '';
    const res = evaluateSqlAttempt(challengeId, sql);
    setSqlFeedbackById((prev) => ({ ...prev, [challengeId]: res }));
  };

  const handleCheckDesign = () => {
    if (!sprint.designScenario) {
      return;
    }
    const res = evaluateDesignDefense(sprint.designScenario.id, designAnswers);
    setDesignFeedback(res);
  };

  const recalledCardIds = useMemo(
    () =>
      sprint.flashcards
        .filter((card) => cardGrades[card.id] === 'recalled')
        .map((card) => card.id),
    [sprint.flashcards, cardGrades],
  );

  const handleSubmitSprint = () => {
    if (sprintScore) {
      return;
    }
    const elapsedSec = Math.max(1, INTERVIEW_BUDGET_SEC - sprintSecondsLeft);
    const scored = scoreInterviewSprint({
      sprint,
      drillAnswers,
      sqlAnswers,
      designAnswer: designAnswers,
      flashcardRecallCorrectIds: recalledCardIds,
      durationSec: elapsedSec,
    });
    setSprintScore(scored);
    setSprintTimerRunning(false);

    // Populate live per-question feedback panels so user sees exact details immediately
    const nextSqlFeedback: Record<string, SqlEvaluationResult> = {};
    for (const challenge of sprint.sqlChallenges) {
      nextSqlFeedback[challenge.id] = evaluateSqlAttempt(
        challenge.id,
        sqlAnswers[challenge.id] ?? '',
      );
    }
    setSqlFeedbackById(nextSqlFeedback);
    if (sprint.designScenario) {
      setDesignFeedback(evaluateDesignDefense(sprint.designScenario.id, designAnswers));
    }

    onSaveInterviewAttempt({
      takenAt: scored.takenAt,
      durationSec: scored.durationSec,
      scorePct: scored.scorePct,
      drillsPassed: scored.drillsPassed,
      sqlPassed: scored.sqlPassed,
      designPassed: scored.designPassed,
      cardsReviewed: scored.cardsReviewed,
    });
  };

  const handleNewSprint = () => {
    setSprintSeed((prev) => prev + 1);
    setSprintSecondsLeft(INTERVIEW_BUDGET_SEC);
    setSprintTimerRunning(true);
    setDrillHypotheses({});
    setDrillHypothesisFeedback({});
    setDrillAnswers({});
    setSqlFeedbackById({});
    setDesignAnswers({});
    setDesignFeedback(null);
    setCardDraftNotes({});
    setRevealedCardIds({});
    setCardGrades({});
    setSprintScore(null);
  };

  const sprintLocked = Boolean(sprintScore);
  const drillsAnsweredCount = sprint.drills.filter((d) => Boolean(drillAnswers[d.drill.id])).length;
  const sqlEditedCount = sprint.sqlChallenges.filter(
    (c) => (sqlAnswers[c.id] ?? '').trim() !== c.starterSql.trim(),
  ).length;
  const designAnsweredCount = sprint.designScenario
    ? sprint.designScenario.pushbackQuestions.filter(
        (_, idx) => (designAnswers[idx] ?? '').trim().length >= 20,
      ).length
    : 0;
  const cardsGradedCount = sprint.flashcards.filter((c) => Boolean(cardGrades[c.id])).length;
  const sprintTimerPct = Math.max(
    0,
    Math.min(100, Math.round((sprintSecondsLeft / INTERVIEW_BUDGET_SEC) * 100)),
  );
  const pastAttempts = useMemo(
    () => [...(progress.interviewHistory ?? [])].sort((a, b) => b.takenAt - a.takenAt),
    [progress.interviewHistory],
  );

  const actTitleById = useMemo(
    () => new Map(ACT_INDEX.map((act) => [act.id, `Unit ${act.number}: ${act.title}`])),
    [],
  );

  const savedDiagnostic = progress.diagnosticResult;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crucible-modal-title"
      onClick={() => onClose(true)}
    >
      <div
        ref={dialogRef}
        className="modal-dialog crucible-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div>
            <h2 id="crucible-modal-title" className="panel-title">
              Employment Crucible: Diagnostic &amp; Timed Mock Interview
            </h2>
            <p className="panel-subtitle">
              100% offline readiness assessment across all 8 curriculum units, Chaos triage, SQL
              queries, Staff design pushback, and active-recall cards.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onClose(true)}
          >
            <span>Close</span>
            <span className="kbd-chip">Esc</span>
          </button>
        </div>

        <div className="tabs" role="tablist" aria-label="Crucible Assessment Modes">
          <button
            id="crucible-modal-tab-diagnostic"
            type="button"
            role="tab"
            aria-selected={activeTab === 'diagnostic'}
            aria-controls="crucible-modal-panel-diagnostic"
            className={`tab-btn ${activeTab === 'diagnostic' ? 'active' : ''}`}
            onClick={() => setActiveTab('diagnostic')}
            {...getModalTabProps('diagnostic')}
          >
            15-Min Diagnostic Placement Exam
          </button>
          <button
            id="crucible-modal-tab-interview"
            type="button"
            role="tab"
            aria-selected={activeTab === 'interview'}
            aria-controls="crucible-modal-panel-interview"
            className={`tab-btn ${activeTab === 'interview' ? 'active' : ''}`}
            onClick={() => setActiveTab('interview')}
            {...getModalTabProps('interview')}
          >
            30-Min Timed Mock-Interview Crucible
          </button>
        </div>

        {activeTab === 'diagnostic' ? (
          <div
            id="crucible-modal-panel-diagnostic"
            role="tabpanel"
            aria-labelledby="crucible-modal-tab-diagnostic"
            className="stack"
          >
            <div className="crucible-timer-bar">
              <div className="crucible-timer-row">
                <div className="row-wrap">
                  <span
                    className={`crucible-timer-clock mono ${
                      diagSecondsLeft <= 120
                        ? 'urgent'
                        : diagSecondsLeft <= 300
                          ? 'warn'
                          : ''
                    }`}
                  >
                    {formatCountdown(diagSecondsLeft)}
                  </span>
                  <span className="badge badge-accent">
                    Answered: {diagAnsweredCount}/{diagQuestions.length || 16}
                  </span>
                  <span className="badge mono">Exam Seed #{diagSeed}</span>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={Boolean(diagResult) || diagSecondsLeft === 0}
                    onClick={() => setDiagTimerRunning((prev) => !prev)}
                  >
                    {diagTimerRunning ? 'Pause Timer' : 'Start 15m Timer'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={diagLoading}
                    onClick={handleResetDiagnostic}
                  >
                    New Diagnostic Exam
                  </button>
                </div>
              </div>
              <div className="crucible-timer-track" aria-hidden="true">
                <div
                  className="crucible-timer-fill"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(100, Math.round((diagSecondsLeft / DIAGNOSTIC_BUDGET_SEC) * 100)),
                    )}%`,
                  }}
                />
              </div>
            </div>

            {savedDiagnostic && !diagResult && (
              <div className="callout stack" style={{ gap: 8 }}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>
                    Latest Saved Diagnostic ({formatShortDate(savedDiagnostic.takenAt)}):{' '}
                    {savedDiagnostic.totalCorrect}/{savedDiagnostic.totalQuestions} (
                    {Math.round(
                      (savedDiagnostic.totalCorrect /
                        Math.max(1, savedDiagnostic.totalQuestions)) *
                        100,
                    )}
                    %)
                  </strong>
                  <span className="badge badge-accent">
                    {savedDiagnostic.recommendedChapters.length} recommended
                  </span>
                </div>
                {savedDiagnostic.recommendedChapters.length > 0 && (
                  <div className="diagnostic-rec-list">
                    {savedDiagnostic.recommendedChapters.slice(0, 8).map((chId) => {
                      const entry = getChapterIndexById(chId);
                      return (
                        <button
                          key={chId}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            onOpenChapter(chId);
                            onClose(false);
                          }}
                        >
                          {entry ? `${entry.chapter.number}: ${entry.chapter.title}` : chId}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {diagLoading && (
              <div className="callout">
                Loading full 8-Act diagnostic quiz bank asynchronously...
              </div>
            )}

            {diagLoadError && (
              <div className="callout callout-err row-wrap" role="alert">
                <span>{diagLoadError}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => ensureDiagnosticChapters()}
                >
                  Retry Load
                </button>
              </div>
            )}

            {diagResult && (
              <div
                className={`callout stack ${
                  diagResult.readinessScorePct >= 75
                    ? 'callout-ok'
                    : diagResult.readinessScorePct >= 50
                      ? 'callout-warn'
                      : 'callout-err'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>{diagResult.summary}</strong>
                  <span className="badge badge-accent mono">
                    Readiness: {diagResult.readinessScorePct}%
                  </span>
                </div>

                <div className="diagnostic-act-bars">
                  {diagResult.actBreakdown.map((row) => (
                    <div key={row.actId} className="diagnostic-act-row">
                      <div className="diagnostic-act-head">
                        <span>{actTitleById.get(row.actId) ?? row.actId}</span>
                        <span className="mono">
                          {row.correct}/{row.total} ({row.accuracyPct}%)
                        </span>
                      </div>
                      <div className="progress-bar">
                        <div
                          className={`diagnostic-bar-fill ${
                            row.accuracyPct >= 100
                              ? 'strong'
                              : row.accuracyPct >= 50
                                ? 'mid'
                                : 'weak'
                          }`}
                          style={{ width: `${row.accuracyPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {diagResult.recommendedChapters.length > 0 && (
                  <div className="stack" style={{ gap: 6 }}>
                    <span className="field-label">
                      Recommended Chapters to Study First (click to jump):
                    </span>
                    <div className="diagnostic-rec-list">
                      {diagResult.recommendedChapters.slice(0, 10).map((chId) => {
                        const entry = getChapterIndexById(chId);
                        return (
                          <button
                            key={chId}
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              onOpenChapter(chId);
                              onClose(false);
                            }}
                          >
                            {entry ? `${entry.chapter.number}: ${entry.chapter.title}` : chId}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!diagLoading && !diagLoadError && diagQuestions.length > 0 && (
              <div className="stack">
                {diagQuestions.map((item, idx) => {
                  const chosen = diagAnswers[item.examQuestionId];
                  const isCorrect = chosen === item.correctOptionId;
                  return (
                    <div key={item.examQuestionId} className="quiz-question-card">
                      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                        <div className="row-wrap">
                          <span className="chapter-num-tag mono">Q{idx + 1}</span>
                          <span className="badge">
                            {actTitleById.get(item.actId) ?? item.actId}
                          </span>
                          <span className="badge mono">
                            Ch {item.chapterNumber}
                          </span>
                        </div>
                        {diagResult && (
                          <span className={`badge ${isCorrect ? 'badge-ok' : 'badge-err'}`}>
                            {isCorrect ? (
                              <>
                                <CheckIcon size={12} />
                                <span>Correct</span>
                              </>
                            ) : (
                              <>
                                <XMarkIcon size={12} />
                                <span>Missed</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      <div>
                        <strong>
                          <InlineText text={item.question} />
                        </strong>
                      </div>

                      {item.codeSnippet && <pre className="code-block">{item.codeSnippet}</pre>}

                      <div className="quiz-options">
                        {item.options.map((opt, optIdx) => {
                          const letter = String.fromCharCode(65 + optIdx);
                          const isChosen = chosen === opt.id;
                          const isRight = opt.id === item.correctOptionId;
                          let cls = 'quiz-option-btn';
                          if (!diagResult && isChosen) {
                            cls += ' selected';
                          } else if (diagResult && isRight) {
                            cls += ' correct';
                          } else if (diagResult && isChosen && !isRight) {
                            cls += ' wrong';
                          }

                          return (
                            <div key={opt.id} className="stack" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className={cls}
                                aria-pressed={isChosen}
                                disabled={Boolean(diagResult)}
                                onClick={() => {
                                  if (
                                    Object.keys(diagAnswers).length === 0 &&
                                    !diagTimerRunning &&
                                    !diagResult &&
                                    diagSecondsLeft > 0
                                  ) {
                                    setDiagTimerRunning(true);
                                  }
                                  setDiagAnswers((prev) => ({
                                    ...prev,
                                    [item.examQuestionId]: opt.id,
                                  }));
                                }}
                              >
                                <span className="quiz-option-key">{letter}</span>
                                <span>
                                  <InlineText text={opt.label} />
                                </span>
                              </button>
                              {diagResult && (isChosen || isRight) && (
                                <div className="quiz-explanation">
                                  <strong>
                                    {isRight ? 'Correct Explanation:' : 'Your Choice:'}
                                  </strong>{' '}
                                  <InlineText text={opt.explanation} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={Boolean(diagResult) || diagAnsweredCount === 0}
                    onClick={handleSubmitDiagnostic}
                  >
                    Score Diagnostic Exam ({diagAnsweredCount}/{diagQuestions.length} answered)
                  </button>
                  {diagResult && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleResetDiagnostic}
                    >
                      Retake with Fresh Sample
                    </button>
                  )}
                </div>
              </div>
            )}

            <AiStudioTip
              title="Turn Diagnostic Gaps into an Interactive AI Studio Recovery Drill"
              why="After finishing the 15-minute diagnostic here, paste your missed chapter IDs into Google AI Studio so Gemini acts as a free Socratic tutor targeting only your weak spots."
              guardrail="Keep your Beelzebub repo imported in AI Studio and paste only your missed chapter list + notes — save Antigravity for repo coding work."
              prompt={`I just completed Beelzebub's 15-minute Diagnostic Exam (${diagQuestions.length} questions${
                diagResult
                  ? `, score: ${diagResult.totalCorrect}/${diagResult.totalQuestions}, recommended chapters: ${diagResult.recommendedChapters.join(', ') || 'none'}`
                  : ''
              }).\n\nQuiz me conversationally on my weakest recommended chapters above — one focused failure-mode scenario or calculation question at a time, pushing back on hand-wavy answers before moving on.`}
            />
          </div>
        ) : (
          <div
            id="crucible-modal-panel-interview"
            role="tabpanel"
            aria-labelledby="crucible-modal-tab-interview"
            className="stack"
          >
            <div className="crucible-timer-bar">
              <div className="crucible-timer-row">
                <div className="row-wrap">
                  <span
                    className={`crucible-timer-clock mono ${
                      sprintSecondsLeft <= 120
                        ? 'urgent'
                        : sprintSecondsLeft <= 300
                          ? 'warn'
                          : ''
                    }`}
                  >
                    {formatCountdown(sprintSecondsLeft)}
                  </span>
                  <span className="badge">Drills {drillsAnsweredCount}/{sprint.drills.length}</span>
                  <span className="badge">SQL {sqlEditedCount}/{sprint.sqlChallenges.length}</span>
                  <span className="badge">
                    Design {designAnsweredCount}/
                    {sprint.designScenario?.pushbackQuestions.length ?? 0}
                  </span>
                  <span className="badge">Cards {cardsGradedCount}/{sprint.flashcards.length}</span>
                </div>
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={sprintLocked || sprintSecondsLeft === 0}
                    onClick={() => setSprintTimerRunning((prev) => !prev)}
                  >
                    {sprintTimerRunning ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleNewSprint}
                  >
                    New Sprint (#{sprintSeed + 1})
                  </button>
                </div>
              </div>
              <div className="crucible-timer-track" aria-hidden="true">
                <div
                  className="crucible-timer-fill"
                  style={{ width: `${sprintTimerPct}%` }}
                />
              </div>
            </div>

            {sprintScore && (
              <div
                className={`callout stack ${
                  sprintScore.scorePct >= 80
                    ? 'callout-ok'
                    : sprintScore.scorePct >= 55
                      ? 'callout-warn'
                      : 'callout-err'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>Verdict: {sprintScore.readinessBand}</strong>
                  <span className="badge badge-accent mono">
                    Composite Score: {sprintScore.scorePct}% ({formatCountdown(sprintScore.durationSec)} used)
                  </span>
                </div>
                <div className="metric-grid">
                  <div className="metric-card">
                    <span className="metric-value">
                      {sprintScore.sectionBreakdown.drills.passed}/
                      {sprintScore.sectionBreakdown.drills.total}
                    </span>
                    <span className="metric-label">Chaos Drills (25%)</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-value">
                      {sprintScore.sectionBreakdown.sql.passed}/
                      {sprintScore.sectionBreakdown.sql.total}
                    </span>
                    <span className="metric-label">SQL Crucible (35%)</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-value">
                      {sprintScore.sectionBreakdown.design.scorePct}%
                    </span>
                    <span className="metric-label">Design Pushback (25%)</span>
                  </div>
                  <div className="metric-card">
                    <span className="metric-value">
                      {sprintScore.sectionBreakdown.flashcards.passed}/
                      {sprintScore.sectionBreakdown.flashcards.total}
                    </span>
                    <span className="metric-label">Active Recall (15%)</span>
                  </div>
                </div>
                <ul className="lesson-bullets">
                  {sprintScore.feedback.map((line, i) => (
                    <li key={i}>
                      <InlineText text={line} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Section 1: 2 Chaos Drills */}
            <section className="crucible-section-card stack" aria-label="Chaos Triage Drills">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h3 className="panel-title">Part 1: Production Chaos Triage (25% Weight)</h3>
                <span className="badge mono">{sprint.drills.length} Incidents</span>
              </div>

              {sprint.drills.map((item, idx) => {
                const { drill, shuffledOptions } = item;
                const chosen = drillAnswers[drill.id];
                const hypFeedback = drillHypothesisFeedback[drill.id];
                const isCorrect = chosen === drill.correctOptionId;

                return (
                  <div key={drill.id} className="quiz-question-card">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <div className="row-wrap">
                        <span className="chapter-num-tag mono">Drill {idx + 1}</span>
                        <span className="badge badge-accent">{drill.track.toUpperCase()}</span>
                        <span className="badge">{drill.severity.toUpperCase()}</span>
                      </div>
                      {sprintScore && (
                        <span className={`badge ${isCorrect ? 'badge-ok' : 'badge-err'}`}>
                          {isCorrect ? 'Passed' : 'Missed'}
                        </span>
                      )}
                    </div>

                    <strong>{drill.title}</strong>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                      {drill.symptom}
                    </p>
                    <pre className="code-block">{drill.artifactCode}</pre>

                    <div className="hypothesis-box">
                      <label className="field-label" htmlFor={`sprint-hyp-${drill.id}`}>
                        Root-Cause Hypothesis (optional drill prep before picking an option)
                      </label>
                      <textarea
                        id={`sprint-hyp-${drill.id}`}
                        className="input"
                        rows={2}
                        disabled={sprintLocked}
                        placeholder="Identify the failing component or invariant..."
                        value={drillHypotheses[drill.id] ?? ''}
                        onChange={(e) =>
                          setDrillHypotheses((prev) => ({
                            ...prev,
                            [drill.id]: e.target.value,
                          }))
                        }
                      />
                      <div className="hypothesis-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={sprintLocked}
                          onClick={() =>
                            handleCheckDrillHypothesis(
                              drill.id,
                              drill.rootCause,
                              drill.diagnosticKeywords,
                            )
                          }
                        >
                          Check Hypothesis Signal
                        </button>
                      </div>
                      {hypFeedback && (
                        <div
                          role="status"
                          aria-live="polite"
                          className={`callout ${
                            hypFeedback.passed ? 'callout-ok' : 'callout-warn'
                          }`}
                        >
                          {hypFeedback.feedback}
                        </div>
                      )}
                    </div>

                    <div>
                      <strong>
                        <InlineText text={drill.question} />
                      </strong>
                    </div>

                    <div className="quiz-options">
                      {shuffledOptions.map((opt, optIdx) => {
                        const letter = String.fromCharCode(65 + optIdx);
                        const isChosen = chosen === opt.id;
                        const isRight = opt.id === drill.correctOptionId;
                        let cls = 'quiz-option-btn';
                        if (!sprintScore && isChosen) {
                          cls += ' selected';
                        } else if (sprintScore && isRight) {
                          cls += ' correct';
                        } else if (sprintScore && isChosen && !isRight) {
                          cls += ' wrong';
                        }

                        return (
                          <div key={opt.id} className="stack" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className={cls}
                              aria-pressed={isChosen}
                              disabled={Boolean(sprintScore)}
                              onClick={() =>
                                setDrillAnswers((prev) => ({ ...prev, [drill.id]: opt.id }))
                              }
                            >
                              <span className="quiz-option-key">{letter}</span>
                              <span>
                                <InlineText text={opt.label} />
                              </span>
                            </button>
                            {sprintScore && (isChosen || isRight) && (
                              <div className="quiz-explanation">
                                <strong>{isRight ? 'Root Cause:' : 'Your Choice:'}</strong>{' '}
                                <InlineText text={opt.explanation} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Section 2: 2 SQL Crucible Prompts */}
            <section className="crucible-section-card stack" aria-label="SQL Crucible Prompts">
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h3 className="panel-title">Part 2: SQL Crucible Prompts (35% Weight)</h3>
                <span className="badge mono">{sprint.sqlChallenges.length} Queries</span>
              </div>

              {sprint.sqlChallenges.map((challenge, idx) => {
                const sqlText = sqlAnswers[challenge.id] ?? challenge.starterSql;
                const evalRes = sqlFeedbackById[challenge.id];

                return (
                  <div key={challenge.id} className="quiz-question-card">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <div className="row-wrap">
                        <span className="chapter-num-tag mono">SQL {idx + 1}</span>
                        <span className="badge badge-accent">{challenge.dialect}</span>
                        <span className="badge">{challenge.difficulty.toUpperCase()}</span>
                      </div>
                      {evalRes && (
                        <span className={`badge ${evalRes.passed ? 'badge-ok' : 'badge-err'}`}>
                          {evalRes.passed ? 'Passed' : `Score ${evalRes.scorePct}%`}
                        </span>
                      )}
                    </div>

                    <strong>{challenge.title}</strong>
                    <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                      {challenge.prompt}
                    </p>
                    <pre className="code-block">{challenge.schemaSql}</pre>

                    <div className="field">
                      <label className="field-label" htmlFor={`sprint-sql-${challenge.id}`}>
                        Your SQL Solution
                      </label>
                      <textarea
                        id={`sprint-sql-${challenge.id}`}
                        className="input mono crucible-editor"
                        rows={7}
                        spellCheck={false}
                        disabled={sprintLocked}
                        value={sqlText}
                        onChange={(e) =>
                          setSqlAnswers((prev) => ({
                            ...prev,
                            [challenge.id]: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={sprintLocked}
                        onClick={() => handleCheckSql(challenge.id)}
                      >
                        Check SQL Structure
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={sprintLocked}
                        onClick={() =>
                          setSqlAnswers((prev) => ({
                            ...prev,
                            [challenge.id]: challenge.starterSql,
                          }))
                        }
                      >
                        Reset Starter
                      </button>
                    </div>

                    {evalRes && (
                      <div
                        className={`callout ${evalRes.passed ? 'callout-ok' : 'callout-err'}`}
                        role="status"
                      >
                        <div>
                          <strong>{evalRes.summary}</strong>
                        </div>
                        {evalRes.failedChecks.length > 0 && (
                          <div style={{ marginTop: 4, fontSize: 12 }}>
                            Missing: {evalRes.failedChecks.join('; ')}
                          </div>
                        )}
                        {evalRes.antiPatternsTriggered.length > 0 && (
                          <div style={{ marginTop: 4, fontSize: 12 }}>
                            Anti-patterns: {evalRes.antiPatternsTriggered.join('; ')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Section 3: 1 Staff System Design Pushback */}
            {sprint.designScenario && (
              <section
                className="crucible-section-card stack"
                aria-label="Staff System Design Pushback"
              >
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <h3 className="panel-title">Part 3: Staff Design Pushback (25% Weight)</h3>
                  <span className="badge badge-accent">{sprint.designScenario.roleBar}</span>
                </div>

                <strong>{sprint.designScenario.title}</strong>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                  {sprint.designScenario.prompt}
                </p>

                <div className="stack">
                  {sprint.designScenario.pushbackQuestions.map((question, qIdx) => (
                    <div key={qIdx} className="field">
                      <label
                        className="field-label"
                        htmlFor={`sprint-design-q-${qIdx}`}
                      >
                        Pushback {qIdx + 1}: {question}
                      </label>
                      <textarea
                        id={`sprint-design-q-${qIdx}`}
                        className="input"
                        rows={3}
                        disabled={sprintLocked}
                        placeholder="Defend concrete mechanisms, invariants, failure modes, and quantitative trade-offs..."
                        value={designAnswers[qIdx] ?? ''}
                        onChange={(e) =>
                          setDesignAnswers((prev) => ({
                            ...prev,
                            [qIdx]: e.target.value,
                          }))
                        }
                      />
                    </div>
                  ))}
                </div>

                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={sprintLocked}
                    onClick={handleCheckDesign}
                  >
                    Evaluate Design Defense
                  </button>
                  {designFeedback && (
                    <span
                      className={`badge ${
                        designFeedback.passed ? 'badge-ok' : 'badge-warn'
                      }`}
                    >
                      {designFeedback.scorePct}% ({designFeedback.passed ? 'Pass >= 70%' : 'Revise'})
                    </span>
                  )}
                </div>

                {designFeedback && (
                  <div
                    className={`callout ${
                      designFeedback.passed ? 'callout-ok' : 'callout-warn'
                    }`}
                  >
                    <strong>{designFeedback.feedback}</strong>
                    {designFeedback.missingPrompts.length > 0 && (
                      <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                        {designFeedback.missingPrompts.map((msg, i) => (
                          <li key={i}>{msg}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Section 4: 5 Active-Recall Flashcards */}
            <section
              className="crucible-section-card stack"
              aria-label="Active Recall Flashcards"
            >
              <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                <h3 className="panel-title">Part 4: Active-Recall Lightning Round (15% Weight)</h3>
                <span className="badge mono">
                  {recalledCardIds.length}/{sprint.flashcards.length} Recalled
                </span>
              </div>

              {sprint.flashcards.map((card, idx) => {
                const isRevealed = Boolean(revealedCardIds[card.id]);
                const grade = cardGrades[card.id];
                return (
                  <div key={card.id} className="crucible-flashcard">
                    <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                      <div className="row-wrap">
                        <span className="chapter-num-tag mono">Card {idx + 1}</span>
                        <span className="badge badge-accent">{card.tag.toUpperCase()}</span>
                        <span className="badge mono">{card.id}</span>
                      </div>
                      {grade && (
                        <span
                          className={`badge ${grade === 'recalled' ? 'badge-ok' : 'badge-err'}`}
                        >
                          {grade === 'recalled' ? 'Recalled' : 'Missed'}
                        </span>
                      )}
                    </div>

                    <strong>
                      <InlineText text={card.prompt} />
                    </strong>

                    <div className="field">
                      <label className="field-label" htmlFor={`sprint-card-note-${card.id}`}>
                        Recall Attempt (type from memory before flipping)
                      </label>
                      <input
                        id={`sprint-card-note-${card.id}`}
                        type="text"
                        className="input"
                        disabled={sprintLocked}
                        placeholder="Summarize the key invariant or failure mode..."
                        value={cardDraftNotes[card.id] ?? ''}
                        onChange={(e) =>
                          setCardDraftNotes((prev) => ({
                            ...prev,
                            [card.id]: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={sprintLocked}
                        onClick={() =>
                          setRevealedCardIds((prev) => ({
                            ...prev,
                            [card.id]: !prev[card.id],
                          }))
                        }
                      >
                        {isRevealed ? 'Hide Answer' : 'Reveal Answer & Pitfall'}
                      </button>
                      <button
                        type="button"
                        disabled={sprintLocked || !isRevealed}
                        aria-pressed={grade === 'recalled'}
                        title={!isRevealed ? 'Reveal answer before grading recall' : undefined}
                        className={`btn btn-sm ${
                          grade === 'recalled' ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() =>
                          setCardGrades((prev) => ({ ...prev, [card.id]: 'recalled' }))
                        }
                      >
                        Recalled Accurately
                      </button>
                      <button
                        type="button"
                        disabled={sprintLocked || !isRevealed}
                        aria-pressed={grade === 'missed'}
                        title={!isRevealed ? 'Reveal answer before grading recall' : undefined}
                        className={`btn btn-sm ${
                          grade === 'missed' ? 'btn-danger' : 'btn-secondary'
                        }`}
                        onClick={() =>
                          setCardGrades((prev) => ({ ...prev, [card.id]: 'missed' }))
                        }
                      >
                        Missed / Review Again
                      </button>
                    </div>

                    {(isRevealed || sprintLocked) && (
                      <div className="callout stack" style={{ gap: 6 }}>
                        <div>
                          <strong>Answer:</strong> <InlineText text={card.answer} />
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                          <strong>Pitfall:</strong> <InlineText text={card.pitfall} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </section>

            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={sprintLocked}
                onClick={handleSubmitSprint}
              >
                {sprintLocked
                  ? 'Sprint Recorded (Start Fresh Sprint to Retry)'
                  : 'Submit & Grade Interview Sprint'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleNewSprint}
              >
                Start Fresh Sprint
              </button>
            </div>

            {pastAttempts.length > 0 && (
              <div className="stack">
                <span className="field-label">
                  Recorded Mock-Interview History ({pastAttempts.length})
                </span>
                <div className="table-scroll">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Score</th>
                        <th>Drills</th>
                        <th>SQL</th>
                        <th>Design</th>
                        <th>Recalled</th>
                        <th>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pastAttempts.slice(0, 8).map((entry, idx) => (
                        <tr key={`${entry.takenAt}-${idx}`}>
                          <td>{formatShortDate(entry.takenAt)}</td>
                          <td className="mono">{entry.scorePct}%</td>
                          <td className="mono">{entry.drillsPassed}/2</td>
                          <td className="mono">{entry.sqlPassed}/2</td>
                          <td className="mono">{entry.designPassed}/1</td>
                          <td className="mono">{entry.cardsReviewed}/5</td>
                          <td className="mono">{formatCountdown(entry.durationSec)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <AiStudioTip
              title="Extend This 30m Sprint into a Live Multi-Turn Staff Interview"
              why="After submitting your sprint here, continue the exact same incident, SQL, and system-design scenario conversationally in Google AI Studio so an AI Staff panelist can grill your tradeoffs live at zero Antigravity cost."
              guardrail="Keep timed local evaluation here in Beelzebub; move multi-turn verbal pushback practice into AI Studio."
              prompt={`Continue my 30-minute Beelzebub Mock Interview Sprint as a live Staff panelist.${
                sprint.designScenario
                  ? ` Scenario: "${sprint.designScenario.title}" (${sprint.designScenario.id}).`
                  : ''
              }${
                sprintScore
                  ? ` Current score: ${sprintScore.scorePct}%.`
                  : ''
              }\n\nGive me one sharp follow-up scaling, failure-mode, or cost-cap challenge on my architecture defense below, wait for my response, and grade my Staff-bar reasoning:\n\n[Paste your design response or SQL/drill summary here]`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
