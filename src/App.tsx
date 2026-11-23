import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CapstoneHub } from './components/CapstoneHub';
import { ChapterReader } from './components/ChapterReader';
import { RoadmapView } from './components/RoadmapView';
import {
  ALL_CHAPTERS,
  CAPSTONES,
  CURRICULUM_ACTS,
  getChapterById,
  getUnlockedFlashcardIds,
} from './curriculum/registry';
import { CHAOS_DRILLS } from './data/chaosDrills';
import { FLASHCARDS } from './data/flashcards';
import { ChaosDrillsLab } from './labs/ChaosDrillsLab';
import { DataEngineeringLab } from './labs/DataEngineeringLab';
import { GitCloudLab } from './labs/GitCloudLab';
import { MlOpsGenAiLab } from './labs/MlOpsGenAiLab';
import { RefreshCallbackLab } from './labs/RefreshCallbackLab';
import { RustGoLab } from './labs/RustGoLab';
import { ScalaSparkLab } from './labs/ScalaSparkLab';
import {
  computeMasteryStats,
  createInitialProgress,
  exportProgressJson,
  getQuizPassThreshold,
  getUnlockedCards,
  importProgressJson,
  loadProgress,
  saveProgress,
  scheduleReview,
} from './state/progressStore';
import type {
  AppMode,
  CapstoneGradeRecord,
  LabMeta,
  ProgressSnapshot,
  ReviewRating,
  TrackId,
} from './types/sandbox';

type AcademyViewState =
  | { kind: 'roadmap' }
  | { kind: 'chapter'; chapterId: string }
  | { kind: 'capstone'; capstoneId?: string };

const LABS: LabMeta[] = [
  {
    id: 'de',
    title: 'Data Engineering',
    subtitle: 'Kafka DLQ, Docker DNS, Airflow & Flink',
    shortcut: '1',
    accent: '#f97316',
  },
  {
    id: 'mlops',
    title: 'MLOps & GenAI',
    subtitle: 'VRAM, Hybrid RAG, Manglish & Feast PIT',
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
    title: 'Chaos Drills',
    subtitle: 'Production incident triage & root-cause proofs',
    shortcut: '5',
    accent: '#ef4444',
  },
  {
    id: 'refresh',
    title: 'Refresh Callback',
    subtitle: 'SM-2 spaced repetition recall deck',
    shortcut: '6',
    accent: '#22c55e',
  },
  {
    id: 'git-cloud',
    title: 'Git, GCP & K8s',
    subtitle: 'Commit DAGs, Vertex AI, GKE & $300 credit budget',
    shortcut: '7',
    accent: '#14b8a6',
  },
];

const TOTAL_LAB_ACTIVITIES = 15;

export function App() {
  const [mode, setMode] = useState<AppMode>('academy');
  const [academyView, setAcademyView] = useState<AcademyViewState>({ kind: 'roadmap' });
  const [activeTrack, setActiveTrack] = useState<TrackId>('de');
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [progress, setProgress] = useState<ProgressSnapshot>(() => loadProgress());
  const [modalOpen, setModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [modalNotice, setModalNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [mode, academyView, activeTrack]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === 'Escape' && modalOpen) {
        setModalOpen(false);
        return;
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
      if (mode === 'sandbox' && !modalOpen) {
        const matched = LABS.find((lab) => lab.shortcut === event.key);
        if (matched) {
          setActiveTrack(matched.id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, mode]);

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

  const handleOpenChapter = useCallback((chapterId: string) => {
    setMode('academy');
    setAcademyView({ kind: 'chapter', chapterId });
    setProgress((prev) => ({
      ...prev,
      lastChapterId: chapterId,
      updatedAt: Date.now(),
    }));
  }, []);

  const handleOpenCapstone = useCallback((capstoneId?: string) => {
    setMode('academy');
    setAcademyView({ kind: 'capstone', capstoneId });
  }, []);

  const handleBackToRoadmap = useCallback(() => {
    setMode('academy');
    setAcademyView({ kind: 'roadmap' });
  }, []);

  const handleOpenSandbox = useCallback((track?: TrackId) => {
    if (track) {
      setActiveTrack(track);
    }
    setMode('sandbox');
  }, []);

  const handleJumpToTrack = useCallback((trackId: TrackId) => {
    setActiveTrack(trackId);
    setMode('sandbox');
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
    setProgress((prev) => ({
      ...prev,
      capstoneGrades: {
        ...prev.capstoneGrades,
        [grade.capstoneId]: grade,
      },
      updatedAt: Date.now(),
    }));
  }, []);

  const hasCurriculumChapters = ALL_CHAPTERS.length > 0;

  const unlockedCardIds = useMemo(
    () => getUnlockedFlashcardIds(progress.completedChapters),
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

  const activeLab = LABS.find((lab) => lab.id === activeTrack) ?? LABS[0];
  const activeChapterEntry = useMemo(
    () => (academyView.kind === 'chapter' ? getChapterById(academyView.chapterId) : undefined),
    [academyView],
  );
  const lastChapterEntry = useMemo(
    () => (progress.lastChapterId ? getChapterById(progress.lastChapterId) : undefined),
    [progress.lastChapterId],
  );

  const validChapterIdSet = useMemo(() => new Set(ALL_CHAPTERS.map((ch) => ch.id)), []);
  const validCapstoneIdSet = useMemo(() => new Set(CAPSTONES.map((cap) => cap.id)), []);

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
    if (academyView.kind === 'chapter' && activeChapterEntry) {
      return {
        title: `Unit ${activeChapterEntry.act.number} · ${activeChapterEntry.act.title}`,
        subtitle: '',
      };
    }
    if (academyView.kind === 'capstone') {
      return {
        title: 'Capstone Hub',
        subtitle: 'Solo AI-graded missions, offline Git team simulation & GitHub PR workflows',
      };
    }
    return {
      title: 'Academy Roadmap',
      subtitle: 'Guided 8-Act visual path across Git, DE, GCP/K8s, Systems & GenAI',
    };
  }, [mode, activeLab, academyView, activeChapterEntry]);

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
    <div className={`app-shell ${focusMode ? 'focus-mode' : ''}`}>
      <aside className="sidebar" aria-label="Primary Navigation">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            B
          </div>
          <div>
            <div className="brand-title">Beelzebub</div>
            <div className="brand-subtitle">Offline Academy &amp; Sandbox</div>
          </div>
        </div>

        <div className="nav-section-label">Workspace Mode</div>
        <div className="mode-switcher row-wrap" role="tablist" aria-label="Workspace Mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'academy'}
            className={`pill ${mode === 'academy' ? 'active' : ''}`}
            onClick={() => setMode('academy')}
          >
            Academy Roadmap
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'sandbox'}
            className={`pill ${mode === 'sandbox' ? 'active' : ''}`}
            onClick={() => setMode('sandbox')}
          >
            Free Sandbox
          </button>
        </div>

        {mode === 'academy' ? (
          <>
            <div className="nav-section-label">Academy Navigation</div>
            <nav className="nav-list" aria-label="Academy Views">
              <button
                type="button"
                className={`nav-item ${academyView.kind === 'roadmap' ? 'active' : ''}`}
                onClick={handleBackToRoadmap}
                aria-current={academyView.kind === 'roadmap' ? 'page' : undefined}
              >
                <span className="nav-item-main">
                  <span className="nav-item-title">Roadmap Overview</span>
                  <span className="nav-item-subtitle">
                    {hasCurriculumChapters
                      ? `${completedChaptersCount}/${ALL_CHAPTERS.length} chapters cleared`
                      : 'Curriculum stub ready'}
                  </span>
                </span>
                <span className="kbd-chip">8 Acts</span>
              </button>

              <button
                type="button"
                className={`nav-item ${academyView.kind === 'capstone' ? 'active' : ''}`}
                onClick={() => handleOpenCapstone(CAPSTONES[0]?.id)}
                aria-current={academyView.kind === 'capstone' ? 'page' : undefined}
              >
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Capstone Hub</span>
                    {passedCapstonesCount > 0 && (
                      <span className="badge badge-ok">{passedCapstonesCount} passed</span>
                    )}
                  </span>
                  <span className="nav-item-subtitle">
                    Local bare-remote sim &amp; AI grader reports
                  </span>
                </span>
                <span className="kbd-chip">PR</span>
              </button>

              {lastChapterEntry && (
                <button
                  type="button"
                  className={`nav-item ${
                    academyView.kind === 'chapter' &&
                    academyView.chapterId === lastChapterEntry.chapter.id
                      ? 'active'
                      : ''
                  }`}
                  onClick={() => handleOpenChapter(lastChapterEntry.chapter.id)}
                >
                  <span className="nav-item-main">
                    <span className="nav-item-title">Resume Chapter</span>
                    <span className="nav-item-subtitle">
                      {lastChapterEntry.chapter.number} {lastChapterEntry.chapter.title}
                    </span>
                  </span>
                  <span className="kbd-chip">Go</span>
                </button>
              )}

              <button
                type="button"
                className="nav-item"
                onClick={() => handleOpenSandbox('refresh')}
              >
                <span className="nav-item-main">
                  <span className="nav-item-title">
                    <span>Refresh Callback</span>
                    {stats.dueCardsCount > 0 && (
                      <span className="badge badge-warn">{stats.dueCardsCount} due</span>
                    )}
                  </span>
                  <span className="nav-item-subtitle">SM-2 active-recall flashcards</span>
                </span>
                <span className="kbd-chip">6</span>
              </button>
            </nav>

            {CURRICULUM_ACTS.length > 0 && (
              <details className="sidebar-acts-drawer">
                <summary className="sidebar-acts-summary">
                  <span>Jump to Unit (0-7)</span>
                  <span className="kbd-chip">{CURRICULUM_ACTS.length}</span>
                </summary>
                <nav className="nav-list sidebar-acts-list" aria-label="Curriculum Acts">
                  {CURRICULUM_ACTS.map((act) => {
                    const completedInAct = act.chapters.filter((ch) =>
                      progress.completedChapters.includes(ch.id),
                    ).length;
                    const firstTarget =
                      act.chapters.find((ch) => !progress.completedChapters.includes(ch.id)) ??
                      act.chapters[0];
                    const isActActive =
                      academyView.kind === 'chapter' &&
                      activeChapterEntry?.act.id === act.id;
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
                        <span className="kbd-chip">U{act.number}</span>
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
                    onClick={() => setActiveTrack(lab.id)}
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
          <div className="row-wrap">
            <span className="badge badge-ok">Offline Engine</span>
            <span className="badge">{stats.reviewedCardsCount} cards seen</span>
            {hasCurriculumChapters && (
              <span className="badge">
                {completedChaptersCount}/{ALL_CHAPTERS.length} chapters
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setModalNotice(null);
              setConfirmReset(false);
              setModalOpen(true);
            }}
          >
            Progress JSON / Reset
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="row-wrap" style={{ gap: 12 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-pressed={focusMode}
              onClick={() => setFocusMode((prev) => !prev)}
            >
              {focusMode ? 'Show Sidebar' : 'Focus Mode'}
            </button>
            <div className="topbar-title-group">
              <h1 className="topbar-title">{topbarMeta.title}</h1>
              {topbarMeta.subtitle && <p className="topbar-subtitle">{topbarMeta.subtitle}</p>}
            </div>
          </div>

          <div className="topbar-actions">
            {hasCurriculumChapters && (
              <span className="badge mono">
                {completedChaptersCount}/{ALL_CHAPTERS.length} Ch
              </span>
            )}
            <span className="badge mono">
              {passedCapstonesCount}/{CAPSTONES.length} Cap
            </span>
            <span className="badge mono">
              {stats.drillsSolvedCount}/{CHAOS_DRILLS.length} Drills
            </span>
            <span
              className="badge mono"
              title={`${stats.activitiesCount}/${TOTAL_LAB_ACTIVITIES} lab activities | ${stats.masteredCardsCount}/${visibleFlashcards.length || FLASHCARDS.length} flashcards mastered`}
            >
              {stats.masteredCardsCount}/{visibleFlashcards.length || FLASHCARDS.length} Cards
            </span>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setModalNotice(null);
                setConfirmReset(false);
                setModalOpen(true);
              }}
            >
              Progress JSON
            </button>
          </div>
        </header>

        <main className="content-container">
          {mode === 'academy' ? (
            CURRICULUM_ACTS.length === 0 ? (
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
                  Once curriculum acts and capstones are wired into{' '}
                  <code>src/curriculum/registry.ts</code>, the 8-Act Roadmap, Chapter Reader, and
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
                    Open Refresh Callback ({stats.dueCardsCount} due)
                  </button>
                </div>
              </div>
            ) : academyView.kind === 'chapter' && activeChapterEntry ? (
              <ChapterReader
                key={activeChapterEntry.chapter.id}
                act={activeChapterEntry.act}
                chapter={activeChapterEntry.chapter}
                allActs={CURRICULUM_ACTS}
                progress={progress}
                focusMode={focusMode}
                onToggleFocusMode={() => setFocusMode((prev) => !prev)}
                onBackToRoadmap={handleBackToRoadmap}
                onSelectChapter={handleOpenChapter}
                onOpenCapstone={handleOpenCapstone}
                onPassQuiz={handlePassQuiz}
                onJumpToTrack={handleJumpToTrack}
                onCompleteActivity={handleCompleteActivity}
              />
            ) : academyView.kind === 'capstone' ? (
              <CapstoneHub
                capstones={CAPSTONES}
                acts={CURRICULUM_ACTS}
                progress={progress}
                initialCapstoneId={academyView.capstoneId}
                onBackToRoadmap={handleBackToRoadmap}
                onImportGrade={handleImportGrade}
              />
            ) : (
              <RoadmapView
                acts={CURRICULUM_ACTS}
                capstones={CAPSTONES}
                progress={progress}
                onOpenChapter={handleOpenChapter}
                onOpenCapstone={handleOpenCapstone}
                onOpenSandbox={handleOpenSandbox}
              />
            )
          ) : (
            <>
              {activeTrack === 'de' && (
                <DataEngineeringLab
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={handleCompleteActivity}
                />
              )}
              {activeTrack === 'mlops' && (
                <MlOpsGenAiLab
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={handleCompleteActivity}
                />
              )}
              {activeTrack === 'rust-go' && (
                <RustGoLab
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={handleCompleteActivity}
                />
              )}
              {activeTrack === 'scala-spark' && (
                <ScalaSparkLab
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={handleCompleteActivity}
                />
              )}
              {activeTrack === 'git-cloud' && (
                <GitCloudLab
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={handleCompleteActivity}
                />
              )}
              {activeTrack === 'chaos' && (
                <ChaosDrillsLab
                  solvedDrills={progress.solvedDrills}
                  onSolveDrill={handleSolveDrill}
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
        </main>
      </div>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="progress-modal-title"
          onClick={() => setModalOpen(false)}
        >
          <div className="modal-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div>
                <h2 id="progress-modal-title" className="panel-title">
                  Offline Progress Snapshot
                </h2>
                <p className="panel-subtitle">
                  Export or restore v2 Academy chapters, capstone grades, SM-2 reviews, Chaos
                  drills, and lab completions via JSON (v1 snapshots auto-migrate).
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setModalOpen(false)}
              >
                Close (Esc)
              </button>
            </div>

            {modalNotice && (
              <div className={`callout ${modalNotice.kind === 'ok' ? 'callout-ok' : 'callout-err'}`}>
                {modalNotice.text}
              </div>
            )}

            <div className="stack">
              <div className="row-wrap">
                <button type="button" className="btn btn-primary btn-sm" onClick={handleCopyJson}>
                  Copy Snapshot JSON
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadJson}>
                  Download .json
                </button>
              </div>

              <div className="field">
                <span id="export-preview-label" className="field-label">
                  Current Snapshot (read-only preview)
                </span>
                <pre
                  id="export-preview"
                  aria-labelledby="export-preview-label"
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
