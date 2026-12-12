import { AcademyIcon, AcademyMark, lessonTitle } from './components/AcademyArt';
import { loadReadingPreferences, readingControls, saveReadingPreferences } from './state/readingPreferences';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { ArrowLeftIcon } from './components/UiIcons';
import { RoadmapView, type RoadmapActSummary } from './components/RoadmapView';
import type { SandboxJumpTarget } from './components/ChapterReader';
import {
  ACT_INDEX,
  ALL_CHAPTER_INDEX,
  CAPSTONE_INDEX,
  getChapterIndexById,
  getUnlockedFlashcardIdsFromIndex,
  loadActModule,
  loadAllCapstones,
  type LoadedActModule,
} from './curriculum/actIndex';
import type { CapstoneDefinition } from './curriculum/types';
import { CHAOS_DRILLS } from './data/chaosDrills';
import { FLASHCARDS } from './data/flashcards';
import type { DeTab } from './labs/DataEngineeringLab';
import type { GitCloudTab } from './labs/GitCloudLab';
import type { MlOpsTab } from './labs/MlOpsGenAiLab';
import type { SystemsTab } from './labs/RustGoLab';
import type { ScalaSparkTab } from './labs/ScalaSparkLab';
import {
  appendEvidenceRecords,
  computeMasteryStats,
  createInitialProgress,
  exportProgressJson,
  getQuizPassThreshold,
  getUnlockedCards,
  importProgressJson,
  loadProgress,
  MAX_CAPSTONE_GRADE_HISTORY,
  MAX_GRADUATION_EXAM_ATTEMPTS,
  saveProgressWithResult,
  scheduleReview,
} from './state/progressStore';
import type { SqlExecutionReceipt } from './engines/sqlCrucibleEngine';
import type {
  AppMode,
  CapstoneGradeRecord,
  CapstoneVerifyReportSummary,
  CloudLabAuditRecord,
  DiagnosticResultRecord,
  EvidenceRecord,
  GcpBudgetMode,
  GraduationExamAttemptRecord,
  InterviewAttemptRecord,
  LabMeta,
  ProgressSnapshot,
  ReviewRating,
  RoleTrackId,
  TrackId,
} from './types/sandbox';

const ChapterReader = lazy(() =>
  import('./components/ChapterReader').then((m) => ({ default: m.ChapterReader })),
);
const CapstoneHub = lazy(() =>
  import('./components/CapstoneHub').then((m) => ({ default: m.CapstoneHub })),
);
const GraduationExamModal = lazy(() =>
  import('./components/GraduationExamModal').then((m) => ({ default: m.GraduationExamModal })),
);
const SupplementalLessonView = lazy(() =>
  import('./components/SupplementalLessonView').then((m) => ({ default: m.SupplementalLessonView })),
);
const InterviewCrucibleModal = lazy(() =>
  import('./components/InterviewCrucibleModal').then((m) => ({
    default: m.InterviewCrucibleModal,
  })),
);
const DataEngineeringLab = lazy(() =>
  import('./labs/DataEngineeringLab').then((m) => ({ default: m.DataEngineeringLab })),
);
const MlOpsGenAiLab = lazy(() =>
  import('./labs/MlOpsGenAiLab').then((m) => ({ default: m.MlOpsGenAiLab })),
);
const RustGoLab = lazy(() =>
  import('./labs/RustGoLab').then((m) => ({ default: m.RustGoLab })),
);
const ScalaSparkLab = lazy(() =>
  import('./labs/ScalaSparkLab').then((m) => ({ default: m.ScalaSparkLab })),
);
const GitCloudLab = lazy(() =>
  import('./labs/GitCloudLab').then((m) => ({ default: m.GitCloudLab })),
);
const ChaosDrillsLab = lazy(() =>
  import('./labs/ChaosDrillsLab').then((m) => ({ default: m.ChaosDrillsLab })),
);
const RefreshCallbackLab = lazy(() =>
  import('./labs/RefreshCallbackLab').then((m) => ({ default: m.RefreshCallbackLab })),
);

type AcademyViewState =
  | { kind: 'roadmap' }
  | { kind: 'chapter'; chapterId: string }
  | { kind: 'capstone'; capstoneId?: string }
  | { kind: 'supplemental'; lessonId?: string };

interface SandboxDeepLink {
  tab?: string;
  drillId?: string;
}

const LABS: LabMeta[] = [
  {
    id: 'de',
    title: 'Data Engineering',
    subtitle: 'Kafka DLQ, Docker DNS, Airflow, Flink & SQL Crucible',
    shortcut: '1',
    accent: '#f97316',
  },
  {
    id: 'mlops',
    title: 'MLOps & GenAI',
    subtitle: 'VRAM, Hybrid RAG, A/B CUPED, Drift SLO & Eval Gates',
    shortcut: '2',
    accent: '#38bdf8',
  },
  {
    id: 'rust-go',
    title: 'Rust & Go Systems',
    subtitle: 'Ownership, channels & concurrency invariants',
    shortcut: '3',
    accent: '#f59e0b',
  },
  {
    id: 'scala-spark',
    title: 'Scala, Spark & JVM',
    subtitle: 'Catalyst plans, skew, AQE & GC pressure',
    shortcut: '4',
    accent: '#a855f7',
  },
  {
    id: 'chaos',
    title: 'Chaos drills',
    subtitle: 'Production incident triage & root-cause proofs',
    shortcut: '5',
    accent: '#ef4444',
  },
  {
    id: 'refresh',
    title: 'Flashcards',
    subtitle: 'SM-2 spaced repetition recall deck',
    shortcut: '6',
    accent: '#22c55e',
  },
  {
    id: 'git-cloud',
    title: 'Git, GCP & K8s',
    subtitle: 'Commit DAGs, GCP FinOps, IAM/VPC & Data Privacy Laws / Residency (ID/MY/GDPR)',
    shortcut: '7',
    accent: '#14b8a6',
  },
];

const REGISTERED_LAB_ACTIVITY_IDS = [
  // DataEngineeringLab (6)
  'de-kafka-dlq',
  'de-boundary-dns',
  'de-airflow-flink',
  'de-lakehouse-crossover',
  'de-sql-crucible',
  'de-design-pushback',
  // MlOpsGenAiLab (6)
  'mlops-vram-budget',
  'mlops-hybrid-rag',
  'mlops-manglish-eval',
  'mlops-ab-cuped',
  'mlops-drift-slo',
  'mlops-rag-eval',
  // RustGoLab (3)
  'rust-ownership-lab',
  'go-concurrency-lab',
  'polyglot-idioms-lab',
  // ScalaSparkLab (3)
  'spark-dag-lab',
  'scala-types-lab',
  'distributed-systems-lab',
  // GitCloudLab (4)
  'git-dag-visualizer',
  'gcp-cloud-blueprint',
  'gcp-net-iam',
  'privacy-residency-lab',
] as const;

const REGISTERED_LAB_ACTIVITY_SET = new Set<string>(REGISTERED_LAB_ACTIVITY_IDS);
const TOTAL_LAB_ACTIVITIES = REGISTERED_LAB_ACTIVITY_IDS.length;

const VALID_DE_TABS = new Set<DeTab>(['kafka', 'dns', 'airflow-flink', 'lakehouse', 'crucible']);
const VALID_MLOPS_TABS = new Set<MlOpsTab>([
  'vram',
  'rag',
  'eval-pit',
  'ab-cuped',
  'drift-slo',
  'rag-eval',
]);
const VALID_GIT_CLOUD_TABS = new Set<GitCloudTab>(['git', 'gcp', 'net-iam', 'privacy']);
const VALID_RUST_GO_TABS = new Set<SystemsTab>(['rust', 'go', 'memory']);
const VALID_SCALA_SPARK_TABS = new Set<ScalaSparkTab>(['spark', 'scala', 'theory']);

function resolveDeTab(tab?: string): DeTab | undefined {
  return tab && VALID_DE_TABS.has(tab as DeTab) ? (tab as DeTab) : undefined;
}

function resolveMlOpsTab(tab?: string): MlOpsTab | undefined {
  return tab && VALID_MLOPS_TABS.has(tab as MlOpsTab) ? (tab as MlOpsTab) : undefined;
}

function resolveGitCloudTab(tab?: string): GitCloudTab | undefined {
  return tab && VALID_GIT_CLOUD_TABS.has(tab as GitCloudTab) ? (tab as GitCloudTab) : undefined;
}

export function resolveRustGoTab(tab?: string): SystemsTab | undefined {
  if (tab === 'idioms') {
    return 'memory';
  }
  return tab && VALID_RUST_GO_TABS.has(tab as SystemsTab) ? (tab as SystemsTab) : undefined;
}

export function resolveScalaSparkTab(tab?: string): ScalaSparkTab | undefined {
  return tab && VALID_SCALA_SPARK_TABS.has(tab as ScalaSparkTab)
    ? (tab as ScalaSparkTab)
    : undefined;
}

export function App() {
  const [mode, setMode] = useState<AppMode>('academy');
  const [academyView, setAcademyView] = useState<AcademyViewState>({ kind: 'roadmap' });
  const [activeTrack, setActiveTrack] = useState<TrackId>('de');
  const [sandboxDeepLink, setSandboxDeepLink] = useState<SandboxDeepLink>({});
  const [reading, setReading] = useState(loadReadingPreferences);
  const focusMode = reading.focus === 'on';
  const setFocusMode = (enabled: boolean) => setReading(prev => ({ ...prev, focus: enabled ? 'on' : 'off' }));

  useEffect(() => {
    saveReadingPreferences(reading);
    document.documentElement.dataset.theme = reading.theme;
  }, [reading]);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [progress, setProgress] = useState<ProgressSnapshot>(() => loadProgress());
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [crucibleModalMode, setCrucibleModalMode] = useState<'diagnostic' | 'interview' | null>(null);
  const [graduationExamOpen, setGraduationExamOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState('');
  const [modalNotice, setModalNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const [loadedActModules, setLoadedActModules] = useState<Record<string, LoadedActModule>>({});
  const [actLoadError, setActLoadError] = useState<{ actId: string; message: string } | null>(null);
  const [actRetryNonce, setActRetryNonce] = useState<number>(0);

  const [loadedCapstones, setLoadedCapstones] = useState<CapstoneDefinition[] | null>(null);
  const [capstonesLoadError, setCapstonesLoadError] = useState<string | null>(null);
  const [capstonesRetryNonce, setCapstonesRetryNonce] = useState<number>(0);

  const modalDialogRef = useRef<HTMLDivElement | null>(null);
  const modalCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const lastModalTriggerRef = useRef<HTMLElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const prevMobileNavOpenRef = useRef<boolean>(false);

  const openProgressModal = useCallback(() => {
    if (typeof document !== 'undefined') {
      lastModalTriggerRef.current = document.activeElement as HTMLElement | null;
    }
    setCrucibleModalMode(null);
    setGraduationExamOpen(false);
    setModalNotice(null);
    setConfirmReset(false);
    setModalOpen(true);
  }, []);

  const closeProgressModal = useCallback(() => {
    setModalOpen(false);
    const trigger = lastModalTriggerRef.current;
    if (trigger && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) {
          trigger.focus();
        }
      });
    }
  }, []);

  const openCrucibleModal = useCallback((initialTab: 'diagnostic' | 'interview') => {
    if (typeof document !== 'undefined') {
      lastModalTriggerRef.current = document.activeElement as HTMLElement | null;
    }
    setModalOpen(false);
    setGraduationExamOpen(false);
    setMobileNavOpen(false);
    setCrucibleModalMode(initialTab);
  }, []);

  const closeCrucibleModal = useCallback((restoreFocus = true) => {
    setCrucibleModalMode(null);
    if (!restoreFocus) {
      return;
    }
    const trigger = lastModalTriggerRef.current;
    if (trigger && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) {
          trigger.focus();
        }
      });
    }
  }, []);

  const openGraduationExamModal = useCallback(() => {
    if (typeof document !== 'undefined') {
      lastModalTriggerRef.current = document.activeElement as HTMLElement | null;
    }
    setModalOpen(false);
    setCrucibleModalMode(null);
    setMobileNavOpen(false);
    setGraduationExamOpen(true);
  }, []);

  const closeGraduationExamModal = useCallback(() => {
    setGraduationExamOpen(false);
    const trigger = lastModalTriggerRef.current;
    if (trigger && typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        if (trigger.isConnected) {
          trigger.focus();
        }
      });
    }
  }, []);

  useEffect(() => {
    const result = saveProgressWithResult(progress);
    setStorageWarning(result.ok ? null : (result.message ?? 'Unable to persist progress locally.'));
  }, [progress]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [mode, academyView, activeTrack]);

  const activeChapterMeta = useMemo(
    () => (academyView.kind === 'chapter' ? getChapterIndexById(academyView.chapterId) : undefined),
    [academyView],
  );

  useEffect(() => {
    if (mode !== 'academy' || academyView.kind !== 'chapter' || !activeChapterMeta) {
      return;
    }
    const targetActId = activeChapterMeta.act.id;
    if (loadedActModules[targetActId]) {
      setActLoadError(null);
      return;
    }
    let cancelled = false;
    setActLoadError(null);
    loadActModule(targetActId)
      .then((mod) => {
        if (!cancelled) {
          setLoadedActModules((prev) => ({ ...prev, [targetActId]: mod }));
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setActLoadError({
            actId: targetActId,
            message: err instanceof Error ? err.message : `Failed to load ${targetActId}.`,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, academyView.kind, activeChapterMeta, loadedActModules, actRetryNonce]);

  useEffect(() => {
    if (mode !== 'academy' || academyView.kind !== 'capstone' || loadedCapstones !== null) {
      return;
    }
    let cancelled = false;
    setCapstonesLoadError(null);
    loadAllCapstones()
      .then((capstones) => {
        if (!cancelled) {
          setLoadedCapstones(capstones);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCapstonesLoadError(
            err instanceof Error ? err.message : 'Failed to load capstone specifications.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [mode, academyView.kind, loadedCapstones, capstonesRetryNonce]);

  useEffect(() => {
    if (!modalOpen) {
      return;
    }
    modalCloseBtnRef.current?.focus();

    const onModalKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !modalDialogRef.current) {
        return;
      }
      const focusable = Array.from(
        modalDialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!active || !modalDialogRef.current.contains(active)) {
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

    document.addEventListener('keydown', onModalKeyDown);
    return () => document.removeEventListener('keydown', onModalKeyDown);
  }, [modalOpen]);

  useEffect(() => {
    const wasOpen = prevMobileNavOpenRef.current;
    prevMobileNavOpenRef.current = mobileNavOpen;

    if (!mobileNavOpen) {
      if (
        wasOpen &&
        !modalOpen &&
        !crucibleModalMode &&
        mobileMenuBtnRef.current?.isConnected
      ) {
        window.requestAnimationFrame(() => mobileMenuBtnRef.current?.focus());
      }
      return;
    }

    const focusSelector =
      'button:not([disabled]), summary, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const firstSidebarItem = sidebarRef.current?.querySelector<HTMLElement>(focusSelector);
    firstSidebarItem?.focus();

    const onDrawerKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !sidebarRef.current) {
        return;
      }
      const focusable = Array.from(
        sidebarRef.current.querySelectorAll<HTMLElement>(focusSelector),
      ).filter((el) => el.offsetParent !== null);
      if (mobileMenuBtnRef.current && mobileMenuBtnRef.current.offsetParent !== null) {
        focusable.unshift(mobileMenuBtnRef.current);
      }
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const insideTrap =
        Boolean(active) &&
        (sidebarRef.current.contains(active) || active === mobileMenuBtnRef.current);
      if (!insideTrap) {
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

    document.addEventListener('keydown', onDrawerKeyDown);
    return () => document.removeEventListener('keydown', onDrawerKeyDown);
  }, [mobileNavOpen, modalOpen, crucibleModalMode]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === 'Escape') {
        if (crucibleModalMode) {
          event.preventDefault();
          event.stopImmediatePropagation();
          event.stopPropagation();
          closeCrucibleModal();
          return;
        }
        if (modalOpen) {
          event.preventDefault();
          event.stopImmediatePropagation();
          event.stopPropagation();
          closeProgressModal();
          return;
        }
        if (mobileNavOpen) {
          event.preventDefault();
          event.stopImmediatePropagation();
          event.stopPropagation();
          setMobileNavOpen(false);
          return;
        }
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (mode === 'sandbox' && !modalOpen && !crucibleModalMode) {
        const matched = LABS.find((lab) => lab.shortcut === event.key);
        if (matched) {
          setSandboxDeepLink({});
          setActiveTrack(matched.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [modalOpen, crucibleModalMode, mobileNavOpen, mode, closeProgressModal, closeCrucibleModal]);

  const handleCompleteActivity = useCallback((activityId: string) => {
    setProgress((prev) => {
      if (prev.completedActivities.includes(activityId)) {
        return prev;
      }
      return {
        ...prev,
        completedActivities: [...prev.completedActivities, activityId],
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleSolveDrill = useCallback((drillId: string, attempts = 1) => {
    setProgress((prev) => {
      const existing = prev.solvedDrills[drillId];
      const safeAttempts = Math.max(1, attempts);
      return {
        ...prev,
        solvedDrills: {
          ...prev.solvedDrills,
          [drillId]: {
            attempts: existing ? Math.max(existing.attempts, safeAttempts) : safeAttempts,
            solvedAt: Date.now(),
          },
        },
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleRateCard = useCallback((cardId: string, rating: ReviewRating) => {
    setProgress((prev) => {
      const nextReview = scheduleReview(prev.cardReviews[cardId], cardId, rating);
      return {
        ...prev,
        cardReviews: {
          ...prev.cardReviews,
          [cardId]: nextReview,
        },
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleToggleUnlockAll = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      unlockAllCards: !prev.unlockAllCards,
      updatedAt: Date.now(),
    }));
  }, []);

  const frugalLabProfile = progress.frugalLabProfile ?? true;
  const activeRoleTrack: RoleTrackId = progress.activeRoleTrack ?? 'full-staff';
  const gcpBudgetMode: GcpBudgetMode = progress.gcpBudgetMode ?? 'gdp-10-monthly';

  const handleToggleFrugalProfile = useCallback(() => {
    setProgress((prev) => ({
      ...prev,
      frugalLabProfile: !(prev.frugalLabProfile ?? true),
      updatedAt: Date.now(),
    }));
  }, []);

  const handleChangeRoleTrack = useCallback((track: RoleTrackId) => {
    setProgress((prev) => ({
      ...prev,
      activeRoleTrack: track,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleBudgetModeChange = useCallback((nextMode: GcpBudgetMode) => {
    setProgress((prev) => ({
      ...prev,
      gcpBudgetMode: nextMode,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleSaveDiagnostic = useCallback((result: DiagnosticResultRecord) => {
    setProgress((prev) => ({
      ...prev,
      diagnosticResult: result,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleSaveInterviewAttempt = useCallback((record: InterviewAttemptRecord) => {
    setProgress((prev) => ({
      ...prev,
      interviewHistory: [...(prev.interviewHistory ?? []), record],
      updatedAt: Date.now(),
    }));
  }, []);

  const handleImportCloudAudit = useCallback((audit: CloudLabAuditRecord) => {
    setProgress((prev) => ({
      ...prev,
      cloudLabAudits: {
        ...(prev.cloudLabAudits ?? {}),
        [audit.labId]: audit,
      },
      updatedAt: Date.now(),
    }));
  }, []);

  const handleOpenChapter = useCallback((chapterId: string) => {
    setMode('academy');
    setAcademyView({ kind: 'chapter', chapterId });
    setMobileNavOpen(false);
    setProgress((prev) => ({
      ...prev,
      lastChapterId: chapterId,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleOpenCapstone = useCallback((capstoneId?: string) => {
    setMode('academy');
    setAcademyView({ kind: 'capstone', capstoneId });
    setMobileNavOpen(false);
  }, []);

  const handleOpenSupplemental = useCallback((lessonId?: string) => {
    setMode('academy');
    setAcademyView({ kind: 'supplemental', lessonId });
    setMobileNavOpen(false);
    if (lessonId) {
      setProgress((prev) => ({
        ...prev,
        lastSupplementalLessonId: lessonId,
        updatedAt: Date.now(),
      }));
    }
  }, []);

  const handleCompleteSupplemental = useCallback((lessonId: string) => {
    setProgress((prev) => {
      const existing = prev.completedSupplementalLessons ?? [];
      if (existing.includes(lessonId)) {
        return prev;
      }
      return {
        ...prev,
        completedSupplementalLessons: [...existing, lessonId],
        lastSupplementalLessonId: lessonId,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleBackToRoadmap = useCallback(() => {
    setMode('academy');
    setAcademyView({ kind: 'roadmap' });
    setMobileNavOpen(false);
  }, []);

  const handleOpenSandbox = useCallback((track?: TrackId) => {
    if (track) {
      setActiveTrack(track);
    }
    setSandboxDeepLink({});
    setMode('sandbox');
    setMobileNavOpen(false);
  }, []);

  const handleJumpToTrack = useCallback((trackId: TrackId, target?: SandboxJumpTarget) => {
    setSandboxDeepLink({
      tab: target?.tab,
      drillId: target?.drillId,
    });
    setActiveTrack(trackId);
    setMode('sandbox');
    setMobileNavOpen(false);
  }, []);

  const handlePassQuiz = useCallback((chapterId: string, score: number, total: number) => {
    const passThreshold = getQuizPassThreshold(total);
    const clampedScore = Math.min(total, Math.max(0, Math.floor(score)));
    const passed = total > 0 && clampedScore >= passThreshold;
    setProgress((prev) => {
      const existingQuiz = prev.quizScores[chapterId];
      const bestScore = Math.min(
        total,
        existingQuiz ? Math.max(existingQuiz.score, clampedScore) : clampedScore,
      );
      const nextCompletedChapters =
        passed && !prev.completedChapters.includes(chapterId)
          ? [...prev.completedChapters, chapterId]
          : prev.completedChapters;

      return {
        ...prev,
        completedChapters: nextCompletedChapters,
        quizScores: passed
          ? {
              ...prev.quizScores,
              [chapterId]: {
                score: bestScore,
                total,
                passedAt: Date.now(),
              },
            }
          : prev.quizScores,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleImportGrade = useCallback((grade: CapstoneGradeRecord) => {
    setProgress((prev) => {
      const nextHistory = [...(prev.capstoneGradeHistory ?? []), grade].slice(
        -MAX_CAPSTONE_GRADE_HISTORY,
      );
      return {
        ...prev,
        capstoneGrades: {
          ...prev.capstoneGrades,
          [grade.capstoneId]: grade,
        },
        capstoneGradeHistory: nextHistory,
        updatedAt: Date.now(),
      };
    });
  }, []);

  const handleImportPairedCapstone = useCallback(
    (verifyReport: CapstoneVerifyReportSummary, grade: CapstoneGradeRecord) => {
      setProgress((prev) => {
        const nextHistory = [...(prev.capstoneGradeHistory ?? []), grade].slice(
          -MAX_CAPSTONE_GRADE_HISTORY,
        );
        return {
          ...prev,
          capstoneGrades: {
            ...prev.capstoneGrades,
            [grade.capstoneId]: grade,
          },
          capstoneVerifyReports: {
            ...(prev.capstoneVerifyReports ?? {}),
            [verifyReport.capstoneId]: verifyReport,
          },
          capstoneGradeHistory: nextHistory,
          updatedAt: Date.now(),
        };
      });
    },
    [],
  );

  const handleImportEvidenceRecords = useCallback((records: readonly EvidenceRecord[]) => {
    // Validate synchronously so the import dialog can catch duplicate or bad reports.
    setProgress(appendEvidenceRecords(progress, records));
  }, [progress]);

  const handleUpdateActiveExam = useCallback((exam: GraduationExamAttemptRecord | undefined) => {
    setProgress((prev) => {
      const next: ProgressSnapshot = { ...prev, updatedAt: Date.now() };
      if (exam) {
        next.activeGraduationExam = exam;
      } else {
        delete next.activeGraduationExam;
      }
      return next;
    });
  }, []);

  const handleCompleteExamAttempt = useCallback(
    (attempt: GraduationExamAttemptRecord, evidence: EvidenceRecord) => {
      setProgress((prev) => {
        const filtered = (prev.graduationExamAttempts ?? []).filter(
          (a) => a.attemptId !== attempt.attemptId,
        );
        const nextAttempts = [...filtered, attempt].slice(-MAX_GRADUATION_EXAM_ATTEMPTS);
        const existingEvidence = (prev.evidenceRecords ?? []).filter(
          (e) =>
            !(
              e.source === evidence.source &&
              e.taskId === evidence.taskId &&
              e.attemptId === evidence.attemptId
            ),
        );
        return appendEvidenceRecords(
          {
            ...prev,
            graduationExamAttempts: nextAttempts,
            activeGraduationExam: attempt,
            evidenceRecords: existingEvidence,
          },
          [evidence],
        );
      });
    },
    [],
  );

  const handleRecordSqlEvidence = useCallback((receipt: SqlExecutionReceipt) => {
    const now = Date.now();
    const record: EvidenceRecord = {
      schemaVersion: 'beelzebub.evidence.v1',
      policyVersion: '2026.12.v1',
      taskId: receipt.challengeId,
      roleId: 'data-engineer',
      attemptId: `${receipt.attemptId}:${now}`,
      source: 'browser-sql',
      target: 'sql-crucible',
      fixtureVersion: receipt.fixtureVersion,
      submissionDigest: `sql:${receipt.challengeId}:${receipt.casesPassed}/${receipt.casesTotal}:${now}`,
      status: receipt.passed && receipt.outcome === 'correct' ? 'passed' : 'failed',
      checks: [
        {
          checkId: 'sqlite_fixtures',
          label: `${receipt.casesPassed}/${receipt.casesTotal} SQLite fixtures`,
          points: receipt.casesPassed,
          maxPoints: Math.max(1, receipt.casesTotal),
          critical: true,
          passed: receipt.passed && receipt.outcome === 'correct',
        },
      ],
      reviewedByType: 'automated',
      completedAt: now,
      executionMode: 'browser-sim',
    };
    setProgress((prev) => appendEvidenceRecords(prev, [record], now));
  }, []);

  const hasCurriculumChapters = ALL_CHAPTER_INDEX.length > 0;

  const unlockedCardIds = useMemo(
    () => getUnlockedFlashcardIdsFromIndex(progress.completedChapters),
    [progress.completedChapters],
  );

  const visibleFlashcards = useMemo(() => {
    if (!hasCurriculumChapters) {
      return FLASHCARDS;
    }
    return getUnlockedCards(FLASHCARDS, unlockedCardIds, progress.unlockAllCards);
  }, [hasCurriculumChapters, unlockedCardIds, progress.unlockAllCards]);

  const stats = useMemo(
    () => computeMasteryStats(progress, visibleFlashcards, CHAOS_DRILLS.length),
    [progress, visibleFlashcards],
  );

  const registeredActivitiesCount = useMemo(
    () =>
      progress.completedActivities.filter((id) => REGISTERED_LAB_ACTIVITY_SET.has(id)).length,
    [progress.completedActivities],
  );

  const roadmapActs: readonly RoadmapActSummary[] = useMemo(
    () =>
      ACT_INDEX.map((act) => ({
        ...act,
        chapters: act.chapters.map((ch) => ({
          ...ch,
          sectionCount: ch.sectionsCount,
          visualCount: ch.visualsCount,
          quizCount: ch.quizCount,
        })),
      })),
    [],
  );

  const activeLab = LABS.find((lab) => lab.id === activeTrack) ?? LABS[0];
  const lastChapterMeta = useMemo(
    () => (progress.lastChapterId ? getChapterIndexById(progress.lastChapterId) : undefined),
    [progress.lastChapterId],
  );

  const loadedActiveModule = activeChapterMeta
    ? loadedActModules[activeChapterMeta.act.id]
    : undefined;
  const loadedActiveChapter = useMemo(() => {
    if (!loadedActiveModule || !activeChapterMeta) {
      return undefined;
    }
    return loadedActiveModule.act.chapters.find(
      (item) => item.id === activeChapterMeta.chapter.id,
    );
  }, [loadedActiveModule, activeChapterMeta]);

  const validChapterIdSet = useMemo(() => new Set(ALL_CHAPTER_INDEX.map((ch) => ch.id)), []);
  const validCapstoneIdSet = useMemo(() => new Set(CAPSTONE_INDEX.map((cap) => cap.id)), []);

  const completedChaptersCount = useMemo(
    () => progress.completedChapters.filter((id) => validChapterIdSet.has(id)).length,
    [progress.completedChapters, validChapterIdSet],
  );

  const passedCapstonesCount = useMemo(
    () =>
      Object.values(progress.capstoneGrades).filter(
        (grade) => grade.passed && validCapstoneIdSet.has(grade.capstoneId),
      ).length,
    [progress.capstoneGrades, validCapstoneIdSet],
  );

  const exportedJson = useMemo(() => exportProgressJson(progress), [progress]);

  const topbarMeta = useMemo(() => {
    if (mode === 'sandbox') {
      return {
        title: activeLab.title,
        subtitle: activeLab.subtitle,
      };
    }
    if (academyView.kind === 'chapter' && activeChapterMeta) {
      return {
        title: `Unit ${activeChapterMeta.act.number} · ${activeChapterMeta.act.title}`,
        subtitle: '',
      };
    }
    if (academyView.kind === 'capstone') {
      return {
        title: 'Capstone Hub',
        subtitle: 'Solo AI-graded missions, offline Git team simulation & GitHub PR workflows',
      };
    }
    if (academyView.kind === 'supplemental') {
      return {
        title: 'Supplemental Practice (C1–C3)',
        subtitle: 'Business analytics reconciliation, engineering math & optional local infrastructure labs',
      };
    }
    return {
      title: 'Academy Roadmap',
      subtitle: 'Guided 8-Act visual path across Git, DE, GCP/K8s, Systems & GenAI',
    };
  }, [mode, activeLab, academyView, activeChapterMeta]);

  const quietProgressSummary = hasCurriculumChapters
    ? `${completedChaptersCount}/${ALL_CHAPTER_INDEX.length} Ch · ${passedCapstonesCount}/${CAPSTONE_INDEX.length} Cap · ${stats.drillsSolvedCount}/${CHAOS_DRILLS.length} Drills`
    : `${stats.drillsSolvedCount}/${CHAOS_DRILLS.length} Drills · ${stats.masteredCardsCount}/${visibleFlashcards.length || FLASHCARDS.length} Cards`;

  const quietProgressTitle = `${registeredActivitiesCount}/${TOTAL_LAB_ACTIVITIES} lab activities | ${stats.masteredCardsCount}/${visibleFlashcards.length || FLASHCARDS.length} flashcards mastered`;

  const showTopbar =
    mode === 'sandbox' ||
    academyView.kind === 'chapter' ||
    academyView.kind === 'capstone' ||
    academyView.kind === 'supplemental' ||
    focusMode;

  const isViewingLastChapter =
    academyView.kind === 'chapter' &&
    lastChapterMeta !== undefined &&
    academyView.chapterId === lastChapterMeta.chapter.id;

  const diagnosticPct =
    progress.diagnosticResult && progress.diagnosticResult.totalQuestions > 0
      ? Math.round(
          (progress.diagnosticResult.totalCorrect / progress.diagnosticResult.totalQuestions) * 100,
        )
      : null;

  const handleCopyJson = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(exportedJson);
        setModalNotice({ kind: 'ok', text: 'Progress JSON copied to clipboard.' });
      } else {
        setImportText(exportedJson);
        setModalNotice({
          kind: 'ok',
          text: 'Clipboard API unavailable; exported JSON placed in the editor below.',
        });
      }
    } catch {
      setImportText(exportedJson);
      setModalNotice({
        kind: 'ok',
        text: 'Clipboard write blocked; exported JSON placed in the editor below.',
      });
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `beelzebub-progress-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setModalNotice({ kind: 'ok', text: 'Offline JSON snapshot downloaded.' });
  };

  const handleImportJson = () => {
    try {
      const imported = importProgressJson(importText);
      setProgress(imported);
      setImportText('');
      setModalNotice({
        kind: 'ok',
        text: `Imported v${imported.version} snapshot: ${imported.completedChapters.length} chapters, ${Object.keys(imported.capstoneGrades).length} capstones, ${imported.completedActivities.length} activities, ${Object.keys(imported.solvedDrills).length} drills, and ${Object.keys(imported.cardReviews).length} card reviews.`,
      });
    } catch (err) {
      setModalNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse progress JSON.',
      });
    }
  };

  const handleResetProgress = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setProgress(createInitialProgress());
    setAcademyView({ kind: 'roadmap' });
    setConfirmReset(false);
    setImportText('');
    setModalNotice({ kind: 'ok', text: 'All local Academy and Sandbox progress has been reset.' });
  };

  return (
    <div data-size={reading.size} data-spacing={reading.spacing} data-width={reading.width} className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
      <div className="mobile-nav-bar">
        <div className="mobile-brand">
          <div className="brand-mark brand-mark-sm" aria-hidden="true">
            <AcademyMark />
          </div>
          <span className="brand-title">Beelzebub</span>
        </div>
        <span className="mobile-nav-progress mono" title={quietProgressTitle}>
          {hasCurriculumChapters
            ? `${completedChaptersCount}/${ALL_CHAPTER_INDEX.length} Ch`
            : `${stats.drillsSolvedCount}/${CHAOS_DRILLS.length} Drills`}
        </span>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-secondary btn-sm mobile-backup" onClick={openProgressModal}>
            Backup
          </button>
          <button
            ref={mobileMenuBtnRef}
            type="button"
            className="btn btn-secondary btn-sm"
            aria-expanded={mobileNavOpen}
            aria-controls="primary-sidebar"
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            {mobileNavOpen ? 'Close' : 'Menu'}
          </button>
        </div>
      </div>

      {mobileNavOpen && (
        <div
          className="mobile-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <aside
        ref={sidebarRef}
        id="primary-sidebar"
        className={`sidebar ${mobileNavOpen ? 'mobile-open' : ''}`}
        aria-label="Primary Navigation"
      >
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <AcademyMark />
          </div>
          <div>
            <div className="brand-title">Beelzebub</div>
            <div className="brand-subtitle">Engineering academy</div>
          </div>
        </div>

        <div className="mode-switcher row-wrap" role="group" aria-label="Workspace Mode">
          <button
            type="button"
            aria-pressed={mode === 'academy'}
            className={`pill ${mode === 'academy' ? 'active' : ''}`}
            onClick={() => {
              setMode('academy');
              setMobileNavOpen(false);
            }}
          >
            Academy
          </button>
          <button
            type="button"
            aria-pressed={mode === 'sandbox'}
            className={`pill ${mode === 'sandbox' ? 'active' : ''}`}
            onClick={() => {
              setMode('sandbox');
              setMobileNavOpen(false);
            }}
          >
            Sandbox
          </button>
        </div>

        {mode === 'academy' ? (
          <>
            <div className="nav-section-label">Workspace</div>
            <nav className="nav-list" aria-label="Academy Views">
              <button
                type="button"
                className={`nav-item ${academyView.kind === 'roadmap' ? 'active' : ''}`}
                onClick={handleBackToRoadmap}
                aria-current={academyView.kind === 'roadmap' ? 'page' : undefined}
              >
                <AcademyIcon name="map" />
                <span className="nav-item-main">
                  <span className="nav-item-title">Roadmap</span>
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${academyView.kind === 'capstone' ? 'active' : ''}`}
                onClick={() => handleOpenCapstone(CAPSTONE_INDEX[0]?.id)}
                aria-current={academyView.kind === 'capstone' ? 'page' : undefined}
              >
                <AcademyIcon name="capstone" />
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Capstones</span>
                    {passedCapstonesCount > 0 && (
                      <span className="badge badge-ok">{passedCapstonesCount} passed</span>
                    )}
                  </span>
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${academyView.kind === 'supplemental' ? 'active' : ''}`}
                onClick={() => handleOpenSupplemental(progress.lastSupplementalLessonId)}
                aria-current={academyView.kind === 'supplemental' ? 'page' : undefined}
              >
                <AcademyIcon name="book" />
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Analytics &amp; Math</span>
                    {(progress.completedSupplementalLessons?.length ?? 0) > 0 && (
                      <span className="badge badge-ok">
                        {progress.completedSupplementalLessons?.length}/10
                      </span>
                    )}
                  </span>
                </span>
              </button>

              <button
                type="button"
                className={`nav-item ${crucibleModalMode !== null ? 'active' : ''}`}
                onClick={() => openCrucibleModal('diagnostic')}
              >
                <AcademyIcon name="interview" />
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Interview prep</span>
                    {diagnosticPct !== null && (
                      <span className="badge badge-accent">{diagnosticPct}%</span>
                    )}
                  </span>
                </span>
              </button>

              {lastChapterMeta && !isViewingLastChapter && academyView.kind !== 'roadmap' && (
                <button
                  type="button"
                  className="nav-item"
                  onClick={() => handleOpenChapter(lastChapterMeta.chapter.id)}
                >
                  <AcademyIcon name="time" />
                  <span className="nav-item-main">
                    <span className="nav-item-title">Resume chapter</span>
                  </span>
                </button>
              )}

              <button
                type="button"
                className="nav-item"
                onClick={() => handleOpenSandbox('refresh')}
              >
                <AcademyIcon name="cards" />
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Flashcards</span>
                    {stats.dueCardsCount > 0 && (
                      <span className="badge badge-warn">{stats.dueCardsCount} due</span>
                    )}
                  </span>
                </span>
              </button>
            </nav>

            {academyView.kind === 'chapter' && activeChapterMeta && (
              <nav className="unit-outline" aria-label="Unit chapters">
                <div className="nav-section-label">Unit {activeChapterMeta.act.number}</div>
                {activeChapterMeta.act.chapters.map(ch => (
                  <button key={ch.id} aria-current={ch.id === activeChapterMeta.chapter.id ? 'page' : undefined}
                    onClick={() => handleOpenChapter(ch.id)} title={ch.title}>
                    <span>{ch.number}</span> {lessonTitle(ch)}
                  </button>
                ))}
              </nav>
            )}
            {ACT_INDEX.length > 0 && (
              <details className="sidebar-acts-drawer">
                <summary className="sidebar-acts-summary">
                  <span>Jump to unit</span>
                  <span className="nav-meta-tag">{ACT_INDEX.length}</span>
                </summary>
                <nav className="nav-list sidebar-acts-list" aria-label="Curriculum Acts">
                  {ACT_INDEX.map((act) => {
                    const completedInAct = act.chapters.filter((ch) =>
                      progress.completedChapters.includes(ch.id),
                    ).length;
                    const firstTarget =
                      act.chapters.find((ch) => !progress.completedChapters.includes(ch.id)) ??
                      act.chapters[0];
                    const isActActive =
                      academyView.kind === 'chapter' && activeChapterMeta?.act.id === act.id;
                    const style = { '--track-accent': act.accent } as CSSProperties;

                    return (
                      <button
                        key={act.id}
                        type="button"
                        className={`nav-item ${isActActive ? 'active' : ''}`}
                        style={style}
                        disabled={!firstTarget}
                        onClick={() => {
                          if (firstTarget) {
                            handleOpenChapter(firstTarget.id);
                          }
                        }}
                      >
                        <span className="nav-item-main">
                          <span className="nav-item-title">
                            <span>
                              Unit {act.number}: {act.title}
                            </span>
                          </span>
                          <span className="nav-item-subtitle">
                            {completedInAct}/{act.chapters.length} chapters
                          </span>
                        </span>
                        <span className="nav-meta-tag">U{act.number}</span>
                      </button>
                    );
                  })}
                </nav>
              </details>
            )}
          </>
        ) : (
          <>
            <div className="nav-section-label">Tracks (Keys 1-7)</div>

            <nav className="nav-list" aria-label="Sandbox Tracks">
              {LABS.map((lab) => {
                const isActive = lab.id === activeTrack;
                const style = { '--track-accent': lab.accent } as CSSProperties;
                return (
                  <button
                    key={lab.id}
                    type="button"
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    style={style}
                    onClick={() => {
                      setSandboxDeepLink({});
                      setActiveTrack(lab.id);
                      setMobileNavOpen(false);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    <span className="nav-item-main">
                      <span className="nav-item-title">
                        <span>{lab.title}</span>
                        {lab.id === 'refresh' && stats.dueCardsCount > 0 && (
                          <span className="badge badge-warn">{stats.dueCardsCount} due</span>
                        )}
                      </span>
                      <span className="nav-item-subtitle">{lab.subtitle}</span>
                    </span>
                    <span className="kbd-chip">{lab.shortcut}</span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        <div className="sidebar-footer">
          <div className="study-progress" title={quietProgressTitle}>
            <div><strong>Course progress</strong> {Math.round(completedChaptersCount / Math.max(1, ALL_CHAPTER_INDEX.length) * 100)}%</div>
            <progress aria-label="Chapters completed" value={completedChaptersCount} max={ALL_CHAPTER_INDEX.length || 1} />
            {completedChaptersCount} / {ALL_CHAPTER_INDEX.length} chapters
          </div>
          <details className="preferences" onToggle={({currentTarget}) => {
            if (currentTarget.open) currentTarget.scrollIntoView({block: 'nearest'});
            else sidebarRef.current?.scrollTo({top: 0});
          }}>
            <summary><AcademyIcon name="settings"/>Preferences</summary>
            {readingControls.map(({key, label, choices}) => (
              <label key={key}>{label}
                <select value={reading[key]} onChange={event => setReading({...reading, [key]: event.target.value})}>
                  {choices.map(choice => <option key={choice} value={choice}>{choice[0].toUpperCase() + choice.slice(1)}</option>)}
                </select>
              </label>
            ))}
            <label>Frugal cloud<input type="checkbox" checked={frugalLabProfile} onChange={handleToggleFrugalProfile} /></label>
            <button type="button" className="btn btn-secondary" onClick={openProgressModal}>Manage progress JSON</button>
          </details>
          <button type="button" className="focus-action desktop-focus-btn" onClick={() => setFocusMode(true)}>
            <AcademyIcon name="focus" /> Focus mode
          </button>
        </div>
      </aside>

      <div className="main-area">
        {showTopbar &&
          (mode === 'academy' && academyView.kind === 'chapter' && activeChapterMeta ? (
            <header className="topbar topbar-minimal">
              <div className="row-wrap" style={{ gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleBackToRoadmap}
                >
                  <ArrowLeftIcon />
                  <span>Roadmap</span>
                </button>
                <span className="topbar-sep" aria-hidden="true">
                  /
                </span>
                <span className="topbar-breadcrumb">
                  Unit {activeChapterMeta.act.number}: {activeChapterMeta.act.title}
                </span>
              </div>
              {!focusMode && (
                <button className="btn btn-secondary btn-sm desktop-focus-btn" onClick={() => setFocusMode(true)}>
                  <AcademyIcon name="focus" size={16} /> Focus mode
                </button>
              )}
              {focusMode && (
                <div className="topbar-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-backup-btn"
                    onClick={openProgressModal}
                  >
                    Progress JSON
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-focus-btn"
                    aria-pressed={true}
                    onClick={() => setFocusMode(false)}
                  >
                    Show Sidebar
                  </button>
                </div>
              )}
            </header>
          ) : mode === 'academy' && academyView.kind === 'capstone' ? (
            <header className="topbar topbar-minimal">
              <div className="row-wrap" style={{ gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleBackToRoadmap}
                >
                  <ArrowLeftIcon />
                  <span>Roadmap</span>
                </button>
                <span className="topbar-sep" aria-hidden="true">
                  /
                </span>
                <span className="topbar-breadcrumb">Capstone Hub</span>
              </div>
              {focusMode && (
                <div className="topbar-actions">
                  <span className="topbar-progress-line mono" title={quietProgressTitle}>
                    {quietProgressSummary}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-backup-btn"
                    onClick={openProgressModal}
                  >
                    Progress JSON
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-focus-btn"
                    aria-pressed={true}
                    onClick={() => setFocusMode(false)}
                  >
                    Show Sidebar
                  </button>
                </div>
              )}
            </header>
          ) : mode === 'academy' && academyView.kind === 'roadmap' && focusMode ? (
            <header className="topbar topbar-minimal">
              <div className="row-wrap" style={{ gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm desktop-focus-btn"
                  aria-pressed={true}
                  onClick={() => setFocusMode(false)}
                >
                  Show Sidebar
                </button>
                <span className="topbar-breadcrumb">Academy Roadmap</span>
              </div>
              <div className="topbar-actions">
                <span className="topbar-progress-line mono" title={quietProgressTitle}>
                  {quietProgressSummary}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm desktop-backup-btn"
                  onClick={openProgressModal}
                >
                  Progress JSON
                </button>
              </div>
            </header>
          ) : (
            <header className="topbar topbar-minimal">
              <div className="topbar-title-group">
                <h1 className="topbar-title">{topbarMeta.title}</h1>
                {topbarMeta.subtitle && activeTrack !== 'chaos' && activeTrack !== 'refresh' && (
                  <p className="topbar-subtitle">{topbarMeta.subtitle}</p>
                )}
              </div>
              {focusMode && (
                <div className="topbar-actions">
                  <span className="topbar-progress-line mono" title={quietProgressTitle}>
                    {quietProgressSummary}
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-backup-btn"
                    onClick={openProgressModal}
                  >
                    Progress JSON
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm desktop-focus-btn"
                    aria-pressed={true}
                    onClick={() => setFocusMode(false)}
                  >
                    Show Sidebar
                  </button>
                </div>
              )}
            </header>
          ))}

        <main className="content-container">
          {storageWarning && (
            <div className="callout callout-warn row-wrap" role="alert" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <span>
                <strong>Storage Warning:</strong> {storageWarning}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={openProgressModal}
              >
                Export Progress JSON
              </button>
            </div>
          )}
          <Suspense fallback={<div className="panel">Loading module...</div>}>
            {mode === 'academy' ? (
              ACT_INDEX.length === 0 ? (
                <div className="panel stack">
                  <div className="panel-header">
                    <div>
                      <h2 className="panel-title">Academy Roadmap Shell Ready</h2>
                      <p className="panel-subtitle">
                        No curriculum acts are registered yet in this workspace build. Switch to Free
                        Sandbox to use all 7 interactive labs, Chaos Drills, and SM-2 Flashcards.
                      </p>
                    </div>
                    <span className="badge badge-accent">0 Acts Loaded</span>
                  </div>

                  <div className="callout">
                    Once curriculum acts and capstones are indexed in{' '}
                    <code>src/curriculum/actIndex.ts</code>, the 8-Act Roadmap, Chapter Reader, and
                    Capstone Hub appear here automatically.
                  </div>

                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleOpenSandbox('de')}
                    >
                      Switch to Free Sandbox
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleOpenSandbox('git-cloud')}
                    >
                      Open Git, GCP &amp; K8s Lab
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => handleOpenSandbox('refresh')}
                    >
                      Review flashcards ({stats.dueCardsCount} due)
                    </button>
                  </div>
                </div>
              ) : academyView.kind === 'chapter' ? (
                !activeChapterMeta ? (
                  <div className="panel stack">
                    <div className="panel-header">
                      <h2 className="panel-title">Chapter Not Found</h2>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleBackToRoadmap}
                      >
                        Back to Roadmap
                      </button>
                    </div>
                    <p className="panel-subtitle">
                      No chapter matches ID <code>{academyView.chapterId}</code>.
                    </p>
                  </div>
                ) : actLoadError && actLoadError.actId === activeChapterMeta.act.id ? (
                  <div className="panel stack" role="alert">
                    <div className="panel-header">
                      <h2 className="panel-title">
                        Failed to Load Unit {activeChapterMeta.act.number}
                      </h2>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleBackToRoadmap}
                      >
                        Back to Roadmap
                      </button>
                    </div>
                    <p className="panel-subtitle">{actLoadError.message}</p>
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setActRetryNonce((n) => n + 1)}
                      >
                        Retry Load
                      </button>
                    </div>
                  </div>
                ) : !loadedActiveModule || !loadedActiveChapter ? (
                  <div className="panel">
                    Loading Unit {activeChapterMeta.act.number}: {activeChapterMeta.chapter.number}{' '}
                    {activeChapterMeta.chapter.title}...
                  </div>
                ) : (
                  <ChapterReader
                    key={loadedActiveChapter.id}
                    act={loadedActiveModule.act}
                    chapter={loadedActiveChapter}
                    allActs={ACT_INDEX}
                    progress={progress}
                    frugalLabProfile={frugalLabProfile}
                    gcpBudgetMode={progress.gcpBudgetMode ?? 'gdp-10-monthly'}
                    onBudgetModeChange={handleBudgetModeChange}
                    onSelectChapter={handleOpenChapter}
                    onOpenCapstone={handleOpenCapstone}
                    onPassQuiz={handlePassQuiz}
                    onJumpToTrack={handleJumpToTrack}
                    onCompleteActivity={handleCompleteActivity}
                    onOpenSupplemental={handleOpenSupplemental}
                  />
                )
              ) : academyView.kind === 'capstone' ? (
                capstonesLoadError ? (
                  <div className="panel stack" role="alert">
                    <div className="panel-header">
                      <h2 className="panel-title">Failed to Load Capstone Specifications</h2>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={handleBackToRoadmap}
                      >
                        Back to Roadmap
                      </button>
                    </div>
                    <p className="panel-subtitle">{capstonesLoadError}</p>
                    <div className="row-wrap">
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => setCapstonesRetryNonce((n) => n + 1)}
                      >
                        Retry Load
                      </button>
                    </div>
                  </div>
                ) : loadedCapstones === null ? (
                  <div className="panel">Loading 8-Act Capstones &amp; Rubrics...</div>
                ) : (
                  <CapstoneHub
                    capstones={loadedCapstones}
                    acts={ACT_INDEX}
                    progress={progress}
                    initialCapstoneId={academyView.capstoneId}
                    onBackToRoadmap={handleBackToRoadmap}
                    onImportGrade={handleImportGrade}
                    onImportPairedCapstone={handleImportPairedCapstone}
                    onImportCloudAudit={handleImportCloudAudit}
                  />
                )
              ) : academyView.kind === 'supplemental' ? (
                <SupplementalLessonView
                  initialLessonId={academyView.lessonId ?? progress.lastSupplementalLessonId}
                  completedSupplementalIds={progress.completedSupplementalLessons ?? []}
                  onSelectLesson={(lessonId) =>
                    setProgress((prev) => ({
                      ...prev,
                      lastSupplementalLessonId: lessonId,
                      updatedAt: Date.now(),
                    }))
                  }
                  onCompleteSupplemental={handleCompleteSupplemental}
                  onBackToRoadmap={handleBackToRoadmap}
                  onOpenChapter={handleOpenChapter}
                />
              ) : (
                <RoadmapView
                  acts={roadmapActs}
                  capstones={CAPSTONE_INDEX}
                  progress={progress}
                  onOpenChapter={handleOpenChapter}
                  onOpenCapstone={handleOpenCapstone}
                  onOpenSandbox={handleJumpToTrack}
                  activeRoleTrack={activeRoleTrack}
                  onChangeRoleTrack={handleChangeRoleTrack}
                  onOpenDiagnostic={() => openCrucibleModal('diagnostic')}
                  onOpenInterviewCrucible={() => openCrucibleModal('interview')}
                  onOpenGraduationExam={openGraduationExamModal}
                  onImportEvidenceRecords={handleImportEvidenceRecords}
                  onOpenProgressExport={openProgressModal}
                  onOpenSupplemental={handleOpenSupplemental}
                />
              )
            ) : (
              <>
                {activeTrack === 'de' && (
                  <DataEngineeringLab
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={handleCompleteActivity}
                    initialTab={resolveDeTab(sandboxDeepLink.tab)}
                    onRecordSqlEvidence={handleRecordSqlEvidence}
                  />
                )}
                {activeTrack === 'mlops' && (
                  <MlOpsGenAiLab
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={handleCompleteActivity}
                    initialTab={resolveMlOpsTab(sandboxDeepLink.tab)}
                  />
                )}
                {activeTrack === 'rust-go' && (
                  <RustGoLab
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={handleCompleteActivity}
                    initialTab={resolveRustGoTab(sandboxDeepLink.tab)}
                  />
                )}
                {activeTrack === 'scala-spark' && (
                  <ScalaSparkLab
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={handleCompleteActivity}
                    initialTab={resolveScalaSparkTab(sandboxDeepLink.tab)}
                  />
                )}
                {activeTrack === 'git-cloud' && (
                  <GitCloudLab
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={handleCompleteActivity}
                    initialTab={resolveGitCloudTab(sandboxDeepLink.tab) ?? 'git'}
                    initialBudgetMode={gcpBudgetMode}
                    onBudgetModeChange={handleBudgetModeChange}
                  />
                )}
                {activeTrack === 'chaos' && (
                  <ChaosDrillsLab
                    solvedDrills={progress.solvedDrills}
                    onSolveDrill={handleSolveDrill}
                    initialDrillId={sandboxDeepLink.drillId}
                  />
                )}
                {activeTrack === 'refresh' && (
                  <RefreshCallbackLab
                    cardReviews={progress.cardReviews}
                    onRateCard={handleRateCard}
                    unlockedCardIds={unlockedCardIds}
                    unlockAllCards={progress.unlockAllCards}
                    onToggleUnlockAll={handleToggleUnlockAll}
                    hasCurriculumChapters={hasCurriculumChapters}
                  />
                )}
              </>
            )}
          </Suspense>
        </main>
      </div>

      {crucibleModalMode !== null && (
        <Suspense
          fallback={
            <div className="modal-backdrop" role="status">
              <div className="modal-dialog">Loading Crucible Assessment...</div>
            </div>
          }
        >
          <InterviewCrucibleModal
            initialTab={crucibleModalMode}
            progress={progress}
            onClose={closeCrucibleModal}
            onOpenChapter={handleOpenChapter}
            onJumpToPractice={handleJumpToTrack}
            onSaveDiagnostic={handleSaveDiagnostic}
            onSaveInterviewAttempt={handleSaveInterviewAttempt}
          />
        </Suspense>
      )}

      {graduationExamOpen && (
        <Suspense
          fallback={
            <div className="modal-backdrop" role="status">
              <div className="modal-dialog">Loading Offline Graduation Exam...</div>
            </div>
          }
        >
          <GraduationExamModal
            roleId={activeRoleTrack}
            activeExam={progress.activeGraduationExam}
            priorAttempts={progress.graduationExamAttempts ?? []}
            onUpdateActiveExam={handleUpdateActiveExam}
            onCompleteExamAttempt={handleCompleteExamAttempt}
            onClose={closeGraduationExamModal}
          />
        </Suspense>
      )}

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="progress-modal-title"
          onClick={closeProgressModal}
        >
          <div ref={modalDialogRef} className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h2 id="progress-modal-title" className="panel-title">
                  Offline Progress Snapshot
                </h2>
                <p className="panel-subtitle">
                  Export or restore v2 Academy chapters, capstone grades, SM-2 reviews, Chaos
                  drills, lab completions, diagnostic scores, interview history, role fast-track,
                  and imported cloud audits via JSON (v1 snapshots auto-migrate).
                </p>
              </div>
              <button
                ref={modalCloseBtnRef}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={closeProgressModal}
              >
                <span>Close</span>
                <span className="kbd-chip">Esc</span>
              </button>
            </div>

            {modalNotice && (
              <div
                role={modalNotice.kind === 'err' ? 'alert' : 'status'}
                aria-live={modalNotice.kind === 'err' ? 'assertive' : 'polite'}
                className={`callout ${modalNotice.kind === 'ok' ? 'callout-ok' : 'callout-err'}`}
              >
                {modalNotice.text}
              </div>
            )}

            <div className="stack">
              <div className="row-wrap">
                <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyJson}>
                  Copy Snapshot JSON
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleDownloadJson}
                >
                  Download .json
                </button>
              </div>

              <div className="field">
                <span id="export-preview-label" className="field-label">
                  Current Snapshot (read-only preview)
                </span>
                <pre
                  id="export-preview"
                  role="region"
                  aria-labelledby="export-preview-label"
                  tabIndex={0}
                  className="code-block"
                  style={{ maxHeight: 160 }}
                >
                  {exportedJson}
                </pre>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="import-json-input">
                  Paste Snapshot JSON to Import
                </label>
                <textarea
                  id="import-json-input"
                  className="input mono"
                  rows={6}
                  placeholder='{"version":2,"completedActivities":[],"solvedDrills":{},"cardReviews":{},"completedChapters":[],"quizScores":{},"capstoneGrades":{},"unlockAllCards":false,"updatedAt":0}'
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                />
              </div>

              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={importText.trim().length === 0}
                  onClick={handleImportJson}
                >
                  Validate &amp; Import JSON
                </button>
                <span className="spacer" />
                {confirmReset ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel Reset
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      onClick={handleResetProgress}
                    >
                      Confirm Wipe All
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={handleResetProgress}
                  >
                    Reset Progress
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
