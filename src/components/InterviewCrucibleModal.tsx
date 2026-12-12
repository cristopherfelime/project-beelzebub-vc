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
  formatSprintOutcomeLabel,
  scoreDiagnosticExam,
  scoreInterviewSprint,
  type DiagnosticQuestionItem,
  type DiagnosticScoreResult,
  type InterviewSprintBundle,
  type InterviewSprintScoreResult,
  type SprintRemediationAction,
} from '../engines/interviewEngine';
import {
  DESIGN_PUSHBACK_SCENARIOS,
  SQL_CRUCIBLE_CHALLENGES,
  detectUnsupportedSqliteDialect,
  evaluateDesignDefense,
  evaluateSqlAttempt,
  type DesignDefenseResult,
  type SqlEvaluationResult,
  type SqlExecutionReceipt,
} from '../engines/sqlCrucibleEngine';
import {
  ACTIVE_SQL_FIXTURE_VERSION,
  gradeSqlSubmission,
  type SqlGraderFn,
} from '../utils/gradeSqlSubmission';
import type {
  DiagnosticResultRecord,
  InterviewAttemptRecord,
  ProgressSnapshot,
  TrackId,
} from '../types/sandbox';

export interface InterviewCrucibleModalProps {
  initialTab: 'diagnostic' | 'interview';
  progress: ProgressSnapshot;
  onClose: (restoreFocus?: boolean) => void;
  onOpenChapter: (chapterId: string) => void;
  onJumpToPractice?: (track: TrackId, target?: { tab?: string; drillId?: string }) => void;
  onSaveDiagnostic: (result: DiagnosticResultRecord) => void;
  onSaveInterviewAttempt: (record: InterviewAttemptRecord) => void;
  sqlGrader?: SqlGraderFn;
}

type SprintPhase = 'editing' | 'grading' | 'graded' | 'incomplete';

interface FrozenSprintSubmission {
  attemptId: string;
  sprint: InterviewSprintBundle;
  drillAnswers: Record<string, string>;
  sqlAnswers: Record<string, string>;
  designAnswers: Record<number, string>;
  recalledCardIds: string[];
  elapsedSec: number;
}

const DIAGNOSTIC_BUDGET_SEC = 15 * 60;
const INTERVIEW_BUDGET_SEC = 30 * 60;
const CRUCIBLE_MODAL_TABS: readonly ('diagnostic' | 'interview')[] = ['diagnostic', 'interview'];
type SprintSection = 'drills' | 'sql' | 'design' | 'recall';
const SPRINT_SECTIONS: readonly SprintSection[] = ['drills', 'sql', 'design', 'recall'];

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
  onJumpToPractice,
  onSaveDiagnostic,
  onSaveInterviewAttempt,
  sqlGrader = gradeSqlSubmission,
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
  const [diagIndex, setDiagIndex] = useState<number>(0);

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
    setDiagIndex(0);
    setDiagSecondsLeft(DIAGNOSTIC_BUDGET_SEC);
    setDiagTimerRunning(true);
  };

  // ============================================================================
  // Tab 2: 30-Minute Timed Mock-Interview Crucible State
  // ============================================================================
  const [sprintSeed, setSprintSeed] = useState<number>(1);
  const [sprintSecondsLeft, setSprintSecondsLeft] = useState<number>(INTERVIEW_BUDGET_SEC);
  const [sprintTimerRunning, setSprintTimerRunning] = useState<boolean>(true);
  const [sprintSection, setSprintSection] = useState<SprintSection>('drills');

  const [drillHypotheses, setDrillHypotheses] = useState<Record<string, string>>({});
  const [drillHypothesisFeedback, setDrillHypothesisFeedback] = useState<
    Record<string, DiagnosticHypothesisResult>
  >({});
  const [drillAnswers, setDrillAnswers] = useState<Record<string, string>>({});

  const [sqlAnswers, setSqlAnswers] = useState<Record<string, string>>({});
  const [sqlFeedbackById, setSqlFeedbackById] = useState<Record<string, SqlEvaluationResult>>({});
  const [sqlReceiptById, setSqlReceiptById] = useState<Record<string, SqlExecutionReceipt>>({});
  const [sqlCheckingId, setSqlCheckingId] = useState<string | null>(null);

  const [designAnswers, setDesignAnswers] = useState<Record<number, string>>({});
  const [designFeedback, setDesignFeedback] = useState<DesignDefenseResult | null>(null);

  const [cardDraftNotes, setCardDraftNotes] = useState<Record<string, string>>({});
  const [revealedCardIds, setRevealedCardIds] = useState<Record<string, boolean>>({});
  const [cardGrades, setCardGrades] = useState<Record<string, 'recalled' | 'missed'>>({});

  const [sprintPhase, setSprintPhase] = useState<SprintPhase>('editing');
  const [sprintScore, setSprintScore] = useState<InterviewSprintScoreResult | null>(null);
  const [sprintStatusBanner, setSprintStatusBanner] = useState<string | null>(null);

  const isMountedRef = useRef<boolean>(true);
  const sprintPhaseRef = useRef<SprintPhase>('editing');
  const submitTokenRef = useRef<number>(0);
  const attemptCounterRef = useRef<number>(0);
  const perQuestionSqlTokenRef = useRef<Record<string, number>>({});
  const sqlAnswersRef = useRef<Record<string, string>>(sqlAnswers);
  const frozenSubmissionRef = useRef<FrozenSprintSubmission | null>(null);
  const recordedAttemptIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      submitTokenRef.current += 1;
    };
  }, []);

  useEffect(() => {
    sqlAnswersRef.current = sqlAnswers;
  }, [sqlAnswers]);

  useEffect(() => {
    sprintPhaseRef.current = sprintPhase;
  }, [sprintPhase]);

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
    sqlAnswersRef.current = nextSql;
  }, [sprint]);

  const handleCheckDrillHypothesis = (drillId: string, rootCause: string, keywords?: string[]) => {
    const input = drillHypotheses[drillId] ?? '';
    const kwList =
      keywords && keywords.length > 0 ? keywords : extractFallbackKeywords(rootCause);
    const res = evaluateDiagnosticHypothesis(input, kwList);
    setDrillHypothesisFeedback((prev) => ({ ...prev, [drillId]: res }));
  };

  const handleSqlDraftChange = (challengeId: string, nextValue: string) => {
    if (sprintPhaseRef.current !== 'editing') {
      return;
    }
    perQuestionSqlTokenRef.current[challengeId] =
      (perQuestionSqlTokenRef.current[challengeId] ?? 0) + 1;
    setSqlCheckingId((prev) => (prev === challengeId ? null : prev));
    setSqlAnswers((prev) => ({
      ...prev,
      [challengeId]: nextValue,
    }));
    setSqlReceiptById((prev) => {
      if (!prev[challengeId]) {
        return prev;
      }
      const next = { ...prev };
      delete next[challengeId];
      return next;
    });
  };

  const handleCheckSqlStructure = (challengeId: string) => {
    const sql = sqlAnswers[challengeId] ?? '';
    const res = evaluateSqlAttempt(challengeId, sql);
    setSqlFeedbackById((prev) => ({ ...prev, [challengeId]: res }));
  };

  const handleRunSqlCheck = async (challengeId: string) => {
    if (sprintPhaseRef.current !== 'editing') {
      return;
    }
    const draft = sqlAnswers[challengeId] ?? '';
    const structural = evaluateSqlAttempt(challengeId, draft);
    setSqlFeedbackById((prev) => ({ ...prev, [challengeId]: structural }));

    const token = (perQuestionSqlTokenRef.current[challengeId] ?? 0) + 1;
    perQuestionSqlTokenRef.current[challengeId] = token;
    setSqlCheckingId(challengeId);
    try {
      const receipt = await sqlGrader({
        attemptId: `sprint-check:${sprintSeed}:${challengeId}:${token}`,
        challengeId,
        sql: draft,
        fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
      });
      if (
        !isMountedRef.current ||
        sprintPhaseRef.current !== 'editing' ||
        perQuestionSqlTokenRef.current[challengeId] !== token ||
        (sqlAnswersRef.current[challengeId] ?? '') !== draft
      ) {
        return;
      }
      setSqlReceiptById((prev) => ({ ...prev, [challengeId]: receipt }));
    } finally {
      if (
        isMountedRef.current &&
        perQuestionSqlTokenRef.current[challengeId] === token
      ) {
        setSqlCheckingId((prev) => (prev === challengeId ? null : prev));
      }
    }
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

  const executeFrozenSprintGrading = useCallback(
    async (frozen: FrozenSprintSubmission) => {
      const token = ++submitTokenRef.current;
      sprintPhaseRef.current = 'grading';
      setSprintPhase('grading');
      setSprintTimerRunning(false);
      setSprintStatusBanner(
        'Grading submitted SQL in offline SQLite WASM across visible and held-out cases...',
      );

      let receipts: SqlExecutionReceipt[];
      try {
        receipts = await Promise.all(
          frozen.sprint.sqlChallenges.map((challenge) =>
            sqlGrader({
              attemptId: frozen.attemptId,
              challengeId: challenge.id,
              sql: frozen.sqlAnswers[challenge.id] ?? '',
              fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
            }).catch(
              (err: unknown): SqlExecutionReceipt => ({
                attemptId: frozen.attemptId,
                challengeId: challenge.id,
                submittedSql: frozen.sqlAnswers[challenge.id] ?? '',
                fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
                outcome: 'runtime_unavailable',
                passed: false,
                diagnosticCategory: 'runtime_unavailable',
                casesPassed: 0,
                casesTotal: 3,
                caseResults: [],
                mandatoryConstraintsFailed: [],
                unsupportedDialectSignals: [],
                feedback: 'Offline SQLite WASM grader threw an unexpected error. Retry grading.',
                error: err instanceof Error ? err.message : String(err),
                durationMs: 0,
              }),
            ),
          ),
        );
      } catch {
        receipts = [];
      }

      if (!isMountedRef.current || submitTokenRef.current !== token) {
        return;
      }

      const scored = scoreInterviewSprint({
        sprint: frozen.sprint,
        attemptId: frozen.attemptId,
        expectedFixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
        drillAnswers: frozen.drillAnswers,
        sqlAnswers: frozen.sqlAnswers,
        sqlExecutionReceipts: receipts,
        designAnswer: frozen.designAnswers,
        flashcardRecallCorrectIds: frozen.recalledCardIds,
        durationSec: frozen.elapsedSec,
      });

      const nextSqlFeedback: Record<string, SqlEvaluationResult> = {};
      const nextSqlReceipts: Record<string, SqlExecutionReceipt> = {};
      for (const challenge of frozen.sprint.sqlChallenges) {
        nextSqlFeedback[challenge.id] = evaluateSqlAttempt(
          challenge.id,
          frozen.sqlAnswers[challenge.id] ?? '',
        );
      }
      for (const receipt of receipts) {
        nextSqlReceipts[receipt.challengeId] = receipt;
      }
      setSqlFeedbackById(nextSqlFeedback);
      setSqlReceiptById(nextSqlReceipts);
      if (frozen.sprint.designScenario) {
        setDesignFeedback(
          evaluateDesignDefense(frozen.sprint.designScenario.id, frozen.designAnswers),
        );
      }

      setSprintScore(scored);

      if (scored.outcome === 'incomplete') {
        sprintPhaseRef.current = 'incomplete';
        setSprintPhase('incomplete');
        setSprintStatusBanner(
          'Grading incomplete: offline SQLite execution could not be verified. Retry grading with your frozen submission.',
        );
        return;
      }

      sprintPhaseRef.current = 'graded';
      setSprintPhase('graded');
      setSprintStatusBanner(
        `Sprint graded: ${scored.outcomeLabel} (${scored.scorePct}%).`,
      );

      if (!recordedAttemptIdsRef.current.has(frozen.attemptId)) {
        recordedAttemptIdsRef.current.add(frozen.attemptId);
        onSaveInterviewAttempt({
          takenAt: scored.takenAt,
          durationSec: scored.durationSec,
          scorePct: scored.scorePct,
          rawScorePct: scored.rawScorePct,
          drillsPassed: scored.drillsPassed,
          sqlPassed: scored.sqlPassed,
          designPassed: scored.designPassed,
          cardsReviewed: scored.cardsReviewed,
          attemptId: frozen.attemptId,
          scoringVersion: scored.scoringVersion,
          fixtureVersion: ACTIVE_SQL_FIXTURE_VERSION,
          outcome: scored.outcome,
          reasonCodes: scored.reasonCodes,
          sectionSummary: scored.sectionSummary,
        });
      }
    },
    [onSaveInterviewAttempt, sqlGrader],
  );

  const handleSubmitSprint = useCallback(() => {
    if (sprintPhaseRef.current !== 'editing') {
      return;
    }
    const elapsedSec = Math.max(1, INTERVIEW_BUDGET_SEC - sprintSecondsLeft);
    const attemptSeq = ++attemptCounterRef.current;
    const frozen: FrozenSprintSubmission = {
      attemptId: `sprint-${sprintSeed}-${attemptSeq}-${Date.now()}`,
      sprint,
      drillAnswers: { ...drillAnswers },
      sqlAnswers: { ...sqlAnswersRef.current },
      designAnswers: { ...designAnswers },
      recalledCardIds: [...recalledCardIds],
      elapsedSec,
    };
    frozenSubmissionRef.current = frozen;
    void executeFrozenSprintGrading(frozen);
  }, [
    designAnswers,
    drillAnswers,
    executeFrozenSprintGrading,
    recalledCardIds,
    sprint,
    sprintSecondsLeft,
    sprintSeed,
  ]);

  const handleRetryFrozenGrading = () => {
    if (sprintPhaseRef.current !== 'incomplete' || !frozenSubmissionRef.current) {
      return;
    }
    const prior = frozenSubmissionRef.current;
    const retrySeq = ++attemptCounterRef.current;
    const retryFrozen: FrozenSprintSubmission = {
      ...prior,
      attemptId: `sprint-${prior.sprint.seed}-retry-${retrySeq}-${Date.now()}`,
    };
    frozenSubmissionRef.current = retryFrozen;
    void executeFrozenSprintGrading(retryFrozen);
  };

  useEffect(() => {
    if (!sprintTimerRunning || activeTab !== 'interview' || sprintPhase !== 'editing') {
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
  }, [sprintTimerRunning, activeTab, sprintPhase]);

  // Auto-freeze and grade on timer expiry (race-guarded by sprintPhaseRef)
  useEffect(() => {
    if (
      activeTab === 'interview' &&
      sprintSecondsLeft === 0 &&
      sprintPhaseRef.current === 'editing'
    ) {
      handleSubmitSprint();
    }
  }, [activeTab, sprintSecondsLeft, handleSubmitSprint]);

  const handleNewSprint = () => {
    submitTokenRef.current += 1;
    perQuestionSqlTokenRef.current = {};
    frozenSubmissionRef.current = null;
    sprintPhaseRef.current = 'editing';
    setSprintPhase('editing');
    setSprintStatusBanner(null);
    setSprintSeed((prev) => prev + 1);
    setSprintSecondsLeft(INTERVIEW_BUDGET_SEC);
    setSprintTimerRunning(true);
    setDrillHypotheses({});
    setDrillHypothesisFeedback({});
    setDrillAnswers({});
    setSqlFeedbackById({});
    setSqlReceiptById({});
    setSqlCheckingId(null);
    setDesignAnswers({});
    setDesignFeedback(null);
    setCardDraftNotes({});
    setRevealedCardIds({});
    setCardGrades({});
    setSprintScore(null);
    setSprintSection('drills');
  };

  const handleCloseModal = (restoreFocus?: boolean) => {
    submitTokenRef.current += 1;
    onClose(restoreFocus);
  };

  const sprintLocked = sprintPhase !== 'editing';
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

  const diagCurrentIndex = Math.min(diagIndex, Math.max(0, diagQuestions.length - 1));
  const diagCurrent = diagQuestions[diagCurrentIndex];
  const diagTimerPct = Math.max(
    0,
    Math.min(100, Math.round((diagSecondsLeft / DIAGNOSTIC_BUDGET_SEC) * 100)),
  );
  const diagCorrectCount = diagResult
    ? diagQuestions.filter((q) => diagAnswers[q.examQuestionId] === q.correctOptionId).length
    : 0;

  const { getTabProps: getSectionTabProps } = useTablistKeyboardNav(
    SPRINT_SECTIONS,
    sprintSection,
    setSprintSection,
  );
  const designTotal = sprint.designScenario?.pushbackQuestions.length ?? 0;
  const sectionMeta: Record<SprintSection, { label: string; weight: string; done: number; total: number }> = {
    drills: { label: 'Chaos triage', weight: '25%', done: drillsAnsweredCount, total: sprint.drills.length },
    sql: { label: 'SQL', weight: '35%', done: sqlEditedCount, total: sprint.sqlChallenges.length },
    design: { label: 'Design pushback', weight: '25%', done: designAnsweredCount, total: designTotal },
    recall: { label: 'Recall', weight: '15%', done: cardsGradedCount, total: sprint.flashcards.length },
  };
  const visibleSections = SPRINT_SECTIONS.filter(
    (id) => id !== 'design' || Boolean(sprint.designScenario),
  );

  const timerTone = (secondsLeft: number) =>
    secondsLeft <= 120 ? 'urgent' : secondsLeft <= 300 ? 'warn' : '';

  const openChapter = (chId: string) => {
    submitTokenRef.current += 1;
    onOpenChapter(chId);
    onClose(false);
  };

  const handleRemediationJump = (action: SprintRemediationAction) => {
    if (!action.targetTrack || !onJumpToPractice) {
      return;
    }
    submitTokenRef.current += 1;
    onJumpToPractice(action.targetTrack, {
      tab: action.targetTab,
      drillId: action.drillId,
    });
    onClose(false);
  };

  const renderChapterChips = (chapterIds: string[], limit: number) => (
    <div className="diagnostic-rec-list">
      {chapterIds.slice(0, limit).map((chId) => {
        const entry = getChapterIndexById(chId);
        return (
          <button key={chId} type="button" className="lx-btn ax-chapter-chip" onClick={() => openChapter(chId)}>
            {entry ? `${entry.chapter.number} · ${entry.chapter.title}` : chId}
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="crucible-modal-title"
      onClick={() => handleCloseModal(true)}
    >
      <div
        ref={dialogRef}
        className="modal-dialog crucible-modal-dialog lx ax-crucible"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="ax-crucible-head">
          <div>
            <h2 id="crucible-modal-title" className="lx-title">
              Practice diagnostic &amp; mock interview
            </h2>
            <p className="lx-lede">
              Offline self-practice checks: a 15-minute placement diagnostic across all 8 units,
              and a 30-minute timed practice sprint with executed SQLite SQL, rubric-checked design
              notes, and self-rated recall.
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="lx-btn ax-close"
            onClick={() => handleCloseModal(true)}
          >
            <span>Close</span>
            <span className="kbd-chip">Esc</span>
          </button>
        </header>

        <div className="lx-segmented ax-mode-tabs" role="tablist" aria-label="Crucible Assessment Modes">
          <button
            id="crucible-modal-tab-diagnostic"
            type="button"
            role="tab"
            aria-selected={activeTab === 'diagnostic'}
            aria-controls="crucible-modal-panel-diagnostic"
            className={`lx-seg ${activeTab === 'diagnostic' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('diagnostic')}
            {...getModalTabProps('diagnostic')}
          >
            Diagnostic
            <span className="lx-seg-sub">15 min placement exam</span>
          </button>
          <button
            id="crucible-modal-tab-interview"
            type="button"
            role="tab"
            aria-selected={activeTab === 'interview'}
            aria-controls="crucible-modal-panel-interview"
            className={`lx-seg ${activeTab === 'interview' ? 'is-active' : ''}`}
            onClick={() => setActiveTab('interview')}
            {...getModalTabProps('interview')}
          >
            Mock interview
            <span className="lx-seg-sub">30 min timed sprint</span>
          </button>
        </div>

        {activeTab === 'diagnostic' ? (
          <div
            id="crucible-modal-panel-diagnostic"
            role="tabpanel"
            aria-labelledby="crucible-modal-tab-diagnostic"
            className="ax-panel"
          >
            <div className="crucible-timer-bar ax-timer">
              <div className="ax-timer-main">
                <span
                  className={`crucible-timer-clock mono ${timerTone(diagSecondsLeft)}`}
                  role="timer"
                  aria-label={`Time left ${formatCountdown(diagSecondsLeft)}`}
                >
                  {formatCountdown(diagSecondsLeft)}
                </span>
                <span className="ax-timer-state">
                  {diagResult
                    ? 'Scored'
                    : diagSecondsLeft === 0
                      ? "Time's up"
                      : diagTimerRunning
                        ? 'Running'
                        : 'Paused'}
                </span>
                <span className="ax-timer-meta">
                  {diagAnsweredCount}/{diagQuestions.length || 16} answered · seed #{diagSeed}
                </span>
              </div>
              <div className="ax-control-groups">
                <div className="ax-control-group" role="group" aria-label="Timer">
                  <button
                    type="button"
                    className="lx-btn"
                    disabled={Boolean(diagResult) || diagSecondsLeft === 0}
                    onClick={() => setDiagTimerRunning((prev) => !prev)}
                  >
                    {diagTimerRunning ? 'Pause timer' : 'Start 15m timer'}
                  </button>
                </div>
                <div className="ax-control-group" role="group" aria-label="Exam">
                  <button
                    type="button"
                    className="lx-btn"
                    disabled={diagLoading}
                    onClick={handleResetDiagnostic}
                  >
                    New exam
                  </button>
                </div>
              </div>
              <div className="crucible-timer-track" aria-hidden="true">
                <div className="crucible-timer-fill" style={{ width: `${diagTimerPct}%` }} />
              </div>
            </div>

            {savedDiagnostic && !diagResult && (
              <details className="ax-disclosure">
                <summary>
                  <span className="ax-disclosure-title">Last saved result</span>
                  <span className="ax-disclosure-meta">
                    {savedDiagnostic.totalCorrect}/{savedDiagnostic.totalQuestions} (
                    {Math.round(
                      (savedDiagnostic.totalCorrect / Math.max(1, savedDiagnostic.totalQuestions)) *
                        100,
                    )}
                    %) · {formatShortDate(savedDiagnostic.takenAt)}
                  </span>
                </summary>
                <div className="ax-disclosure-body">
                  {savedDiagnostic.recommendedChapters.length > 0 ? (
                    <>
                      <p className="lx-hint">
                        {savedDiagnostic.recommendedChapters.length} recommended chapters. Open one
                        to study it now.
                      </p>
                      {renderChapterChips(savedDiagnostic.recommendedChapters, 8)}
                    </>
                  ) : (
                    <p className="lx-hint">No chapters were flagged for review.</p>
                  )}
                </div>
              </details>
            )}

            {diagLoading && (
              <div className="lx-verdict tone-info" role="status">
                <p className="lx-verdict-body">Loading the 8-unit diagnostic question bank...</p>
              </div>
            )}

            {diagLoadError && (
              <div className="lx-verdict tone-err" role="alert">
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">Could not load the question bank</p>
                  <p className="lx-verdict-body">{diagLoadError}</p>
                </div>
                <button type="button" className="lx-btn" onClick={() => ensureDiagnosticChapters()}>
                  Retry load
                </button>
              </div>
            )}

            {diagResult && (
              <section
                className={`ax-result ${
                  diagResult.readinessScorePct >= 75
                    ? 'tone-ok'
                    : diagResult.readinessScorePct >= 50
                      ? 'tone-warn'
                      : 'tone-err'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="ax-result-head">
                  <div>
                    <p className="ax-eyebrow">Diagnostic score</p>
                    <p className="ax-result-score">{diagResult.readinessScorePct}%</p>
                  </div>
                  <p className="ax-result-summary">{diagResult.summary}</p>
                </div>
                <details className="ax-disclosure" open>
                  <summary>
                    <span className="ax-disclosure-title">By unit</span>
                    <span className="ax-disclosure-meta">
                      {diagResult.totalCorrect}/{diagResult.totalQuestions} correct
                    </span>
                  </summary>
                  <div className="ax-disclosure-body diagnostic-act-bars">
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
                </details>
                {diagResult.recommendedChapters.length > 0 && (
                  <div className="ax-field">
                    <span className="ax-field-label">Study these first</span>
                    {renderChapterChips(diagResult.recommendedChapters, 10)}
                  </div>
                )}
              </section>
            )}

            {!diagLoading && !diagLoadError && diagQuestions.length > 0 && diagCurrent && (
              <>
                <nav className="ax-qnav" aria-label="Diagnostic questions">
                  {diagQuestions.map((item, idx) => {
                    const chosen = diagAnswers[item.examQuestionId];
                    const state = diagResult
                      ? chosen === item.correctOptionId
                        ? 'is-right'
                        : 'is-wrong'
                      : chosen
                        ? 'is-answered'
                        : '';
                    const stateLabel = diagResult
                      ? chosen === item.correctOptionId
                        ? 'correct'
                        : 'missed'
                      : chosen
                        ? 'answered'
                        : 'unanswered';
                    return (
                      <button
                        key={item.examQuestionId}
                        type="button"
                        className={`ax-qnav-dot ${state}`}
                        aria-current={idx === diagCurrentIndex ? 'step' : undefined}
                        aria-label={`Question ${idx + 1}, ${stateLabel}`}
                        onClick={() => setDiagIndex(idx)}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </nav>

                {(() => {
                  const item = diagCurrent;
                  const chosen = diagAnswers[item.examQuestionId];
                  const isCorrect = chosen === item.correctOptionId;
                  return (
                    <article
                      key={item.examQuestionId}
                      className="ax-qcard"
                      aria-labelledby="crucible-diag-question"
                    >
                      <div className="ax-card-top">
                        <div className="ax-tags">
                          <span className="ax-tag">Q{diagCurrentIndex + 1} of {diagQuestions.length}</span>
                          <span className="ax-tag">{actTitleById.get(item.actId) ?? item.actId}</span>
                          <span className="ax-tag">Ch {item.chapterNumber}</span>
                        </div>
                        {diagResult && (
                          <span className={`ax-tag ${isCorrect ? 'tone-ok' : 'tone-err'}`}>
                            {isCorrect ? <CheckIcon size={12} /> : <XMarkIcon size={12} />}
                            <span>{isCorrect ? 'Correct' : chosen ? 'Missed' : 'Unanswered'}</span>
                          </span>
                        )}
                      </div>

                      <p id="crucible-diag-question" className="ax-question-text">
                        <InlineText text={item.question} />
                      </p>

                      {item.codeSnippet && (
                        <pre className="code-block ax-code" tabIndex={0}>
                          {item.codeSnippet}
                        </pre>
                      )}

                      <div className="quiz-options ax-options" role="group" aria-label="Answer options">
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
                            <div key={opt.id} className="ax-option">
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
                                <p className="ax-option-note">
                                  <strong>{isRight ? 'Why this is right.' : 'Your choice.'}</strong>{' '}
                                  <InlineText text={opt.explanation} />
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })()}

                <footer className="ax-footer">
                  <div className="ax-nav" role="group" aria-label="Question navigation">
                    <button
                      type="button"
                      className="lx-btn"
                      disabled={diagCurrentIndex === 0}
                      onClick={() => setDiagIndex(diagCurrentIndex - 1)}
                    >
                      Prev
                    </button>
                    <span className="ax-nav-count" aria-live="polite">
                      {diagCurrentIndex + 1} / {diagQuestions.length}
                    </span>
                    <button
                      type="button"
                      className="lx-btn"
                      disabled={diagCurrentIndex >= diagQuestions.length - 1}
                      onClick={() => setDiagIndex(diagCurrentIndex + 1)}
                    >
                      Next
                    </button>
                  </div>
                  <div className="ax-actions">
                    {diagResult ? (
                      <>
                        <span className="ax-timer-meta">
                          {diagCorrectCount}/{diagQuestions.length} correct
                        </span>
                        <button type="button" className="lx-btn lx-btn-go" onClick={handleResetDiagnostic}>
                          Retake with a fresh sample
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="lx-btn lx-btn-go"
                        disabled={diagAnsweredCount === 0}
                        onClick={handleSubmitDiagnostic}
                      >
                        Score exam ({diagAnsweredCount}/{diagQuestions.length} answered)
                      </button>
                    )}
                  </div>
                </footer>
              </>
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
            className="ax-panel"
          >
            <div className="crucible-timer-bar ax-timer">
              <div className="ax-timer-main">
                <span
                  className={`crucible-timer-clock mono ${timerTone(sprintSecondsLeft)}`}
                  role="timer"
                  aria-label={`Time left ${formatCountdown(sprintSecondsLeft)}`}
                >
                  {formatCountdown(sprintSecondsLeft)}
                </span>
                <span className="ax-timer-state">
                  {sprintPhase === 'grading'
                    ? 'Grading SQL...'
                    : sprintPhase === 'graded'
                      ? 'Recorded'
                      : sprintPhase === 'incomplete'
                        ? 'Incomplete'
                        : sprintSecondsLeft === 0
                          ? "Time's up"
                          : sprintTimerRunning
                            ? 'Running'
                            : 'Paused'}
                </span>
                <span className="ax-timer-meta">Sprint #{sprintSeed}</span>
              </div>
              <div className="ax-control-groups">
                <div className="ax-control-group" role="group" aria-label="Timer">
                  <button
                    type="button"
                    className="lx-btn"
                    disabled={sprintLocked || sprintSecondsLeft === 0}
                    onClick={() => setSprintTimerRunning((prev) => !prev)}
                  >
                    {sprintTimerRunning ? 'Pause' : 'Resume'}
                  </button>
                </div>
                <div className="ax-control-group" role="group" aria-label="Sprint">
                  <button type="button" className="lx-btn" onClick={handleNewSprint}>
                    New sprint (#{sprintSeed + 1})
                  </button>
                  <button
                    type="button"
                    className="lx-btn lx-btn-go"
                    disabled={sprintLocked}
                    aria-busy={sprintPhase === 'grading'}
                    onClick={handleSubmitSprint}
                  >
                    {sprintPhase === 'grading'
                      ? 'Grading SQL...'
                      : sprintPhase === 'graded'
                        ? 'Recorded'
                        : sprintPhase === 'incomplete'
                          ? 'Incomplete'
                          : 'Submit & grade'}
                  </button>
                </div>
              </div>
              <div className="crucible-timer-track" aria-hidden="true">
                <div className="crucible-timer-fill" style={{ width: `${sprintTimerPct}%` }} />
              </div>
            </div>

            {sprintPhase === 'grading' && (
              <div className="lx-verdict tone-info" role="status" aria-live="polite" aria-busy="true">
                <p className="lx-verdict-body">
                  {sprintStatusBanner ??
                    'Executing submitted SQL in offline SQLite WASM across visible and held-out cases...'}
                </p>
              </div>
            )}

            {sprintScore && (
              <section
                className={`ax-result ${
                  sprintScore.outcome === 'practice_target_met'
                    ? 'tone-ok'
                    : sprintScore.outcome === 'incomplete'
                      ? 'tone-warn'
                      : 'tone-err'
                }`}
                role="status"
                aria-live="polite"
              >
                <div className="ax-result-head">
                  <div>
                    <p className="ax-eyebrow">Practice composite</p>
                    <p className="ax-result-score">
                      {sprintScore.scorePct}%
                      {Math.abs(sprintScore.rawScorePct - sprintScore.scorePct) >= 0.05 && (
                        <span className="ax-timer-meta">
                          {' '}
                          (exact {sprintScore.rawScorePct.toFixed(1)}%)
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="ax-result-summary">
                    <p>
                      <strong>{sprintScore.outcomeLabel}</strong>
                      <span className="ax-timer-meta">
                        {' '}
                        · {formatCountdown(sprintScore.durationSec)} used
                      </span>
                    </p>
                    <p className="lx-hint">
                      Practice signal only — has no automatic graduation or hiring effect. Requires
                      &gt;= 80% before rounding plus all compulsory section minima.
                    </p>
                    {sprintScore.outcome === 'incomplete' && (
                      <div className="ax-actions" style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="lx-btn lx-btn-go"
                          onClick={handleRetryFrozenGrading}
                        >
                          Retry SQL grading (same frozen submission)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <dl className="lx-stats ax-stats">
                  <div className="lx-stat">
                    <dt>Chaos drills (25%)</dt>
                    <dd>
                      {sprintScore.sectionBreakdown.drills.passed}/
                      {sprintScore.sectionBreakdown.drills.total}
                    </dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Executed SQL (35%)</dt>
                    <dd>
                      {sprintScore.sectionBreakdown.sql.passed}/
                      {sprintScore.sectionBreakdown.sql.total}
                      {' '}
                      ({sprintScore.sectionBreakdown.sql.verified} ran)
                    </dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Design rubric coverage (25%)</dt>
                    <dd>
                      {sprintScore.sectionBreakdown.design.scorePct}% ·{' '}
                      {sprintScore.sectionBreakdown.design.passed > 0 ? 'Bar met' : 'Missed'}
                    </dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Self-rated recall (15%)</dt>
                    <dd>
                      {sprintScore.sectionBreakdown.flashcards.passed}/
                      {sprintScore.sectionBreakdown.flashcards.total}
                    </dd>
                  </div>
                </dl>
                {sprintScore.remediationActions.length > 0 && (
                  <div className="ax-field">
                    <span className="ax-field-label">Next practice actions</span>
                    <ul className="ax-bullets">
                      {sprintScore.remediationActions.map((act) => (
                        <li key={act.code}>
                          <strong>{act.title}:</strong> {act.action}{' '}
                          {act.targetTrack && onJumpToPractice && (
                            <button
                              type="button"
                              className="lx-btn ax-chapter-chip"
                              onClick={() => handleRemediationJump(act)}
                            >
                              Open practice
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {sprintScore.feedback.length > 0 && (
                  <details className="ax-disclosure" open={sprintScore.outcome !== 'practice_target_met'}>
                    <summary>
                      <span className="ax-disclosure-title">Execution &amp; section notes</span>
                      <span className="ax-disclosure-meta">{sprintScore.feedback.length} notes</span>
                    </summary>
                    <ul className="ax-disclosure-body ax-bullets">
                      {sprintScore.feedback.map((line, i) => (
                        <li key={i}>
                          <InlineText text={line} />
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </section>
            )}

            <div className="ax-section-tabs" role="tablist" aria-label="Interview sprint parts">
              {visibleSections.map((id, idx) => {
                const meta = sectionMeta[id];
                const complete = meta.total > 0 && meta.done >= meta.total;
                return (
                  <button
                    key={id}
                    id={`crucible-sprint-tab-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={sprintSection === id}
                    aria-controls={`crucible-sprint-panel-${id}`}
                    className={`ax-section-tab ${complete ? 'is-complete' : ''}`}
                    onClick={() => setSprintSection(id)}
                    {...getSectionTabProps(id)}
                  >
                    <span className="ax-section-tab-top">
                      <span className="ax-step-num" aria-hidden="true">
                        {complete ? <CheckIcon size={12} /> : idx + 1}
                      </span>
                      <span className="ax-section-tab-label">{meta.label}</span>
                    </span>
                    <span className="ax-section-tab-meta">
                      {meta.done}/{meta.total} · {meta.weight}
                    </span>
                  </button>
                );
              })}
            </div>

            {sprintSection === 'drills' && (
              <section
                id="crucible-sprint-panel-drills"
                role="tabpanel"
                aria-labelledby="crucible-sprint-tab-drills"
                className="crucible-section-card ax-section"
              >
                <p className="lx-hint">
                  Read each artifact and pick the root cause. Testing a hypothesis first is optional.
                </p>
                {sprint.drills.map((item, idx) => {
                  const { drill, shuffledOptions } = item;
                  const chosen = drillAnswers[drill.id];
                  const hypFeedback = drillHypothesisFeedback[drill.id];
                  const isCorrect = chosen === drill.correctOptionId;

                  return (
                    <article key={drill.id} className="ax-qcard" aria-labelledby={`sprint-drill-title-${drill.id}`}>
                      <div className="ax-card-top">
                        <div className="ax-tags">
                          <span className="ax-tag">Drill {idx + 1}</span>
                          <span className="ax-tag">{drill.track.toUpperCase()}</span>
                          <span className="ax-tag">{drill.severity}</span>
                        </div>
                        {sprintScore && (
                          <span className={`ax-tag ${isCorrect ? 'tone-ok' : 'tone-err'}`}>
                            {isCorrect ? 'Passed' : 'Missed'}
                          </span>
                        )}
                      </div>

                      <h3 id={`sprint-drill-title-${drill.id}`} className="ax-task-title">
                        {drill.title}
                      </h3>
                      <p className="ax-task-symptom">{drill.symptom}</p>
                      <pre className="code-block ax-code" tabIndex={0}>
                        {drill.artifactCode}
                      </pre>

                      <details className="ax-disclosure">
                        <summary>
                          <span className="ax-disclosure-title">Test a hypothesis (optional)</span>
                          <span className="ax-disclosure-meta">
                            {hypFeedback ? (hypFeedback.passed ? 'Strong signal' : 'Weak signal') : 'Not checked'}
                          </span>
                        </summary>
                        <div className="ax-disclosure-body">
                          <label className="ax-field-label" htmlFor={`sprint-hyp-${drill.id}`}>
                            Root-cause hypothesis
                          </label>
                          <textarea
                            id={`sprint-hyp-${drill.id}`}
                            className="input ax-textarea"
                            rows={3}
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
                          <div className="ax-actions">
                            <button
                              type="button"
                              className="lx-btn"
                              disabled={sprintLocked}
                              onClick={() =>
                                handleCheckDrillHypothesis(
                                  drill.id,
                                  drill.rootCause,
                                  drill.diagnosticKeywords,
                                )
                              }
                            >
                              Check hypothesis signal
                            </button>
                          </div>
                          <div role="status" aria-live="polite">
                            {hypFeedback && (
                              <div className={`lx-verdict ${hypFeedback.passed ? 'tone-ok' : 'tone-warn'}`}>
                                <p className="lx-verdict-body">{hypFeedback.feedback}</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </details>

                      <p className="ax-question-text">
                        <InlineText text={drill.question} />
                      </p>

                      <div className="quiz-options ax-options" role="group" aria-label={`Drill ${idx + 1} options`}>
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
                            <div key={opt.id} className="ax-option">
                              <button
                                type="button"
                                className={cls}
                                aria-pressed={isChosen}
                                disabled={sprintLocked}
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
                                <p className="ax-option-note">
                                  <strong>{isRight ? 'Root cause.' : 'Your choice.'}</strong>{' '}
                                  <InlineText text={opt.explanation} />
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            {sprintSection === 'sql' && (
              <section
                id="crucible-sprint-panel-sql"
                role="tabpanel"
                aria-labelledby="crucible-sprint-tab-sql"
                className="crucible-section-card ax-section"
              >
                <p className="lx-hint">
                  Scored SQL executes in offline SQLite (WASM) against the visible dataset plus
                  held-out edge cases. Write SQLite-compatible syntax (<code>strftime</code>,{' '}
                  <code>unixepoch</code>, <code>julianday</code>, CTE + <code>ROW_NUMBER()</code>);
                  warehouse-only syntax (<code>QUALIFY</code>, <code>ASOF LEFT</code>,{' '}
                  <code>DATE_TRUNC</code>, <code>INTERVAL</code>) is unverified and will not pass.
                </p>
                {sprint.sqlChallenges.map((challenge, idx) => {
                  const sqlText = sqlAnswers[challenge.id] ?? challenge.starterSql;
                  const evalRes = sqlFeedbackById[challenge.id];
                  const rawReceipt = sqlReceiptById[challenge.id];
                  const receipt =
                    rawReceipt && rawReceipt.submittedSql === sqlText ? rawReceipt : undefined;
                  const dialectHint = detectUnsupportedSqliteDialect(sqlText);
                  const isChecking = sqlCheckingId === challenge.id;

                  return (
                    <article key={challenge.id} className="ax-qcard" aria-labelledby={`sprint-sql-title-${challenge.id}`}>
                      <div className="ax-card-top">
                        <div className="ax-tags">
                          <span className="ax-tag">SQL {idx + 1}</span>
                          <span className="ax-tag">{challenge.dialect}</span>
                          <span className="ax-tag">{challenge.difficulty}</span>
                        </div>
                        {receipt ? (
                          <span
                            className={`ax-tag ${
                              receipt.outcome === 'correct'
                                ? 'tone-ok'
                                : receipt.outcome === 'unsupported_dialect' ||
                                    receipt.outcome === 'runtime_unavailable' ||
                                    receipt.outcome === 'timeout'
                                  ? 'tone-warn'
                                  : 'tone-err'
                            }`}
                          >
                            {receipt.outcome === 'correct'
                              ? `Verified (${receipt.casesPassed}/${receipt.casesTotal})`
                              : `${receipt.outcome} (${receipt.casesPassed}/${receipt.casesTotal})`}
                          </span>
                        ) : evalRes ? (
                          <span className="ax-tag">Coaching {evalRes.scorePct}% (not executed)</span>
                        ) : null}
                      </div>

                      <h3 id={`sprint-sql-title-${challenge.id}`} className="ax-task-title">
                        {challenge.title}
                      </h3>
                      <p className="ax-task-symptom">{challenge.prompt}</p>
                      <details className="ax-disclosure" open>
                        <summary>
                          <span className="ax-disclosure-title">Schema</span>
                        </summary>
                        <pre className="code-block ax-code ax-flush" tabIndex={0}>
                          {challenge.schemaSql}
                        </pre>
                      </details>

                      <div className="ax-work">
                        <label className="ax-field-label" htmlFor={`sprint-sql-${challenge.id}`}>
                          Your SQL (SQLite-executable)
                        </label>
                        <textarea
                          id={`sprint-sql-${challenge.id}`}
                          className="input mono crucible-editor"
                          rows={7}
                          spellCheck={false}
                          disabled={sprintLocked}
                          value={sqlText}
                          onChange={(e) => handleSqlDraftChange(challenge.id, e.target.value)}
                        />
                        {dialectHint.unsupported && !sprintLocked && (
                          <p className="lx-hint">{dialectHint.guidance}</p>
                        )}
                        <div className="ax-actions">
                          <button
                            type="button"
                            className="lx-btn lx-btn-go"
                            disabled={sprintLocked || sqlCheckingId !== null}
                            aria-busy={isChecking}
                            onClick={() => void handleRunSqlCheck(challenge.id)}
                          >
                            {isChecking ? 'Running SQLite...' : 'Run & verify SQL (SQLite)'}
                          </button>
                          <button
                            type="button"
                            className="lx-btn"
                            disabled={sprintLocked}
                            onClick={() => handleCheckSqlStructure(challenge.id)}
                          >
                            Structural coaching
                          </button>
                          <button
                            type="button"
                            className="lx-btn"
                            disabled={sprintLocked}
                            onClick={() => handleSqlDraftChange(challenge.id, challenge.starterSql)}
                          >
                            Reset starter
                          </button>
                        </div>
                      </div>

                      <div role="status" aria-live="polite">
                        {receipt && (
                          <div
                            className={`lx-verdict ${
                              receipt.outcome === 'correct'
                                ? 'tone-ok'
                                : receipt.outcome === 'unsupported_dialect' ||
                                    receipt.outcome === 'runtime_unavailable' ||
                                    receipt.outcome === 'timeout'
                                  ? 'tone-warn'
                                  : 'tone-err'
                            }`}
                          >
                            <div className="lx-verdict-text">
                              <p className="lx-verdict-title">{receipt.feedback}</p>
                              {receipt.diagnosticCategory !== 'none' && (
                                <p className="lx-verdict-body mono">
                                  Outcome: {receipt.outcome} · Diagnostic: {receipt.diagnosticCategory}
                                </p>
                              )}
                              {receipt.error && (
                                <p className="lx-verdict-body mono">{receipt.error}</p>
                              )}
                            </div>
                          </div>
                        )}
                        {evalRes && !receipt && (
                          <div className="lx-verdict tone-info">
                            <div className="lx-verdict-text">
                              <p className="lx-verdict-title">
                                Coaching hint only (unverified until executed): {evalRes.summary}
                              </p>
                              {evalRes.failedChecks.length > 0 && (
                                <p className="lx-verdict-body">
                                  Hints: {evalRes.failedChecks.join('; ')}
                                </p>
                              )}
                              {evalRes.antiPatternsTriggered.length > 0 && (
                                <p className="lx-verdict-body">
                                  Anti-patterns: {evalRes.antiPatternsTriggered.join('; ')}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            {sprintSection === 'design' && sprint.designScenario && (
              <section
                id="crucible-sprint-panel-design"
                role="tabpanel"
                aria-labelledby="crucible-sprint-tab-design"
                className="crucible-section-card ax-section"
              >
                <div className="ax-card-top">
                  <div className="ax-tags">
                    <span className="ax-tag">{sprint.designScenario.roleBar}</span>
                    <span className="ax-tag">Rubric coverage heuristic (not a correctness proof)</span>
                  </div>
                  {designFeedback && (
                    <span className={`ax-tag ${designFeedback.passed ? 'tone-ok' : 'tone-warn'}`}>
                      {designFeedback.scorePct}% rubric ·{' '}
                      {designFeedback.passed ? 'Coverage bar met (70%+)' : 'Revise'}
                    </span>
                  )}
                </div>
                <h3 className="ax-task-title">{sprint.designScenario.title}</h3>
                <p className="ax-task-symptom">{sprint.designScenario.prompt}</p>
                <p className="lx-hint">
                  Automated checks measure rubric keyword and substance coverage only. They cannot
                  verify architectural soundness without independent review.
                </p>

                <ol className="ax-pushbacks">
                  {sprint.designScenario.pushbackQuestions.map((question, qIdx) => {
                    const len = (designAnswers[qIdx] ?? '').trim().length;
                    return (
                      <li key={qIdx} className="ax-work">
                        <label className="ax-field-label" htmlFor={`sprint-design-q-${qIdx}`}>
                          <span className="ax-step-num" aria-hidden="true">{qIdx + 1}</span>{' '}
                          {question}
                        </label>
                        <textarea
                          id={`sprint-design-q-${qIdx}`}
                          className="input ax-textarea"
                          rows={4}
                          disabled={sprintLocked}
                          aria-describedby={`sprint-design-count-${qIdx}`}
                          placeholder="Defend concrete mechanisms, invariants, failure modes, and quantitative trade-offs..."
                          value={designAnswers[qIdx] ?? ''}
                          onChange={(e) =>
                            setDesignAnswers((prev) => ({
                              ...prev,
                              [qIdx]: e.target.value,
                            }))
                          }
                        />
                        <p id={`sprint-design-count-${qIdx}`} className={`lx-hint ${len >= 20 ? 'ax-ok' : ''}`}>
                          {len >= 20 ? 'Counts as answered' : `${len}/20 characters to count as answered`}
                        </p>
                      </li>
                    );
                  })}
                </ol>

                <div className="ax-actions">
                  <button
                    type="button"
                    className="lx-btn"
                    disabled={sprintLocked}
                    onClick={handleCheckDesign}
                  >
                    Evaluate design defense
                  </button>
                </div>

                <div role="status" aria-live="polite">
                  {designFeedback && (
                    <div className={`lx-verdict ${designFeedback.passed ? 'tone-ok' : 'tone-warn'}`}>
                      <div className="lx-verdict-text">
                        <p className="lx-verdict-title">{designFeedback.feedback}</p>
                        {designFeedback.missingPrompts.length > 0 && (
                          <ul className="ax-bullets">
                            {designFeedback.missingPrompts.map((msg, i) => (
                              <li key={i}>{msg}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {sprintSection === 'recall' && (
              <section
                id="crucible-sprint-panel-recall"
                role="tabpanel"
                aria-labelledby="crucible-sprint-tab-recall"
                className="crucible-section-card ax-section"
              >
                <p className="lx-hint">
                  <strong>Self-rated recall:</strong> type a quick recall, flip the card, then grade
                  yourself honestly (minimum 3 of {sprint.flashcards.length} required to meet the
                  practice target). {recalledCardIds.length}/{sprint.flashcards.length} self-rated
                  recalled so far.
                </p>
                {sprint.flashcards.map((card, idx) => {
                  const isRevealed = Boolean(revealedCardIds[card.id]);
                  const grade = cardGrades[card.id];
                  return (
                    <article key={card.id} className="crucible-flashcard ax-recall-card">
                      <div className="ax-card-top">
                        <div className="ax-tags">
                          <span className="ax-tag">Card {idx + 1}</span>
                          <span className="ax-tag">{card.tag.toUpperCase()}</span>
                        </div>
                        {grade && (
                          <span className={`ax-tag ${grade === 'recalled' ? 'tone-ok' : 'tone-err'}`}>
                            {grade === 'recalled' ? 'Recalled' : 'Missed'}
                          </span>
                        )}
                      </div>

                      <p className="ax-question-text">
                        <InlineText text={card.prompt} />
                      </p>

                      <label className="lx-sr" htmlFor={`sprint-card-note-${card.id}`}>
                        Recall attempt for card {idx + 1}
                      </label>
                      <input
                        id={`sprint-card-note-${card.id}`}
                        type="text"
                        className="input ax-input"
                        disabled={sprintLocked}
                        placeholder="Key invariant or failure mode, from memory..."
                        value={cardDraftNotes[card.id] ?? ''}
                        onChange={(e) =>
                          setCardDraftNotes((prev) => ({
                            ...prev,
                            [card.id]: e.target.value,
                          }))
                        }
                      />

                      <div className="ax-actions">
                        <button
                          type="button"
                          className="lx-btn"
                          disabled={sprintLocked}
                          aria-expanded={isRevealed || sprintLocked}
                          onClick={() =>
                            setRevealedCardIds((prev) => ({
                              ...prev,
                              [card.id]: !prev[card.id],
                            }))
                          }
                        >
                          {isRevealed ? 'Hide answer' : 'Reveal answer'}
                        </button>
                        <div className="ax-grade" role="group" aria-label={`Grade card ${idx + 1}`}>
                          <button
                            type="button"
                            disabled={sprintLocked || !isRevealed}
                            aria-pressed={grade === 'recalled'}
                            title={!isRevealed ? 'Reveal answer before grading recall' : undefined}
                            className="lx-chip ax-grade-btn tone-ok"
                            onClick={() =>
                              setCardGrades((prev) => ({ ...prev, [card.id]: 'recalled' }))
                            }
                          >
                            Recalled
                          </button>
                          <button
                            type="button"
                            disabled={sprintLocked || !isRevealed}
                            aria-pressed={grade === 'missed'}
                            title={!isRevealed ? 'Reveal answer before grading recall' : undefined}
                            className="lx-chip ax-grade-btn tone-err"
                            onClick={() =>
                              setCardGrades((prev) => ({ ...prev, [card.id]: 'missed' }))
                            }
                          >
                            Missed
                          </button>
                        </div>
                      </div>

                      {(isRevealed || sprintLocked) && (
                        <dl className="ax-facts">
                          <div>
                            <dt>Answer</dt>
                            <dd>
                              <InlineText text={card.answer} />
                            </dd>
                          </div>
                          <div>
                            <dt>Pitfall</dt>
                            <dd>
                              <InlineText text={card.pitfall} />
                            </dd>
                          </div>
                        </dl>
                      )}
                    </article>
                  );
                })}
              </section>
            )}

            <footer className="ax-footer">
              <div className="ax-nav" role="group" aria-label="Part navigation">
                {(() => {
                  const pos = visibleSections.indexOf(sprintSection);
                  const prev = visibleSections[pos - 1];
                  const next = visibleSections[pos + 1];
                  return (
                    <>
                      <button
                        type="button"
                        className="lx-btn"
                        disabled={!prev}
                        onClick={() => prev && setSprintSection(prev)}
                      >
                        {prev ? `Back: ${sectionMeta[prev].label}` : 'Back'}
                      </button>
                      <button
                        type="button"
                        className="lx-btn"
                        disabled={!next}
                        onClick={() => next && setSprintSection(next)}
                      >
                        {next ? `Next: ${sectionMeta[next].label}` : 'Next'}
                      </button>
                    </>
                  );
                })()}
              </div>
              <div className="ax-actions">
                <button type="button" className="lx-btn" onClick={handleNewSprint}>
                  Start fresh sprint
                </button>
                <button
                  type="button"
                  className="lx-btn lx-btn-go"
                  disabled={sprintLocked}
                  aria-busy={sprintPhase === 'grading'}
                  onClick={handleSubmitSprint}
                >
                  {sprintPhase === 'grading'
                    ? 'Grading SQL in offline SQLite...'
                    : sprintPhase === 'graded'
                      ? 'Sprint recorded (start fresh to retry)'
                      : sprintPhase === 'incomplete'
                        ? 'Incomplete (use Retry above)'
                        : 'Submit & grade sprint'}
                </button>
              </div>
            </footer>

            {pastAttempts.length > 0 && (
              <details className="ax-disclosure">
                <summary>
                  <span className="ax-disclosure-title">Past attempts</span>
                  <span className="ax-disclosure-meta">
                    {pastAttempts.length} recorded · best{' '}
                    {Math.max(...pastAttempts.map((entry) => entry.scorePct))}%
                  </span>
                </summary>
                <div className="table-scroll ax-flush">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Outcome</th>
                        <th>Score</th>
                        <th>Drills</th>
                        <th>SQL</th>
                        <th>Design</th>
                        <th>Recall (self)</th>
                        <th>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pastAttempts.slice(0, 8).map((entry, idx) => (
                        <tr key={`${entry.attemptId ?? entry.takenAt}-${idx}`}>
                          <td>{formatShortDate(entry.takenAt)}</td>
                          <td>
                            {entry.scoringVersion === 'v2-exec-sql' && entry.outcome ? (
                              <span
                                className={`ax-tag ${
                                  entry.outcome === 'practice_target_met'
                                    ? 'tone-ok'
                                    : entry.outcome === 'incomplete'
                                      ? 'tone-warn'
                                      : 'tone-err'
                                }`}
                              >
                                {formatSprintOutcomeLabel(entry.outcome)}
                              </span>
                            ) : (
                              <span className="ax-tag">Earlier scoring method</span>
                            )}
                          </td>
                          <td className="mono">{entry.scorePct}%</td>
                          <td className="mono">
                            {entry.drillsPassed}/{entry.sectionSummary?.drills.total ?? 2}
                          </td>
                          <td className="mono">
                            {entry.sqlPassed}/{entry.sectionSummary?.sql.total ?? 2}
                          </td>
                          <td className="mono">
                            {entry.designPassed}/{entry.sectionSummary?.design.total ?? 1}
                          </td>
                          <td className="mono">
                            {entry.cardsReviewed}/{entry.sectionSummary?.flashcards.total ?? 5}
                          </td>
                          <td className="mono">{formatCountdown(entry.durationSec)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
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
