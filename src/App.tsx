import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CHAOS_DRILLS } from './data/chaosDrills';
import { FLASHCARDS } from './data/flashcards';
import { ChaosDrillsLab } from './labs/ChaosDrillsLab';
import { DataEngineeringLab } from './labs/DataEngineeringLab';
import { MlOpsGenAiLab } from './labs/MlOpsGenAiLab';
import { RefreshCallbackLab } from './labs/RefreshCallbackLab';
import { RustGoLab } from './labs/RustGoLab';
import { ScalaSparkLab } from './labs/ScalaSparkLab';
import {
  computeMasteryStats,
  createInitialProgress,
  exportProgressJson,
  importProgressJson,
  loadProgress,
  saveProgress,
  scheduleReview,
} from './state/progressStore';
import type { LabMeta, ProgressSnapshot, ReviewRating, TrackId } from './types/sandbox';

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
];

const TOTAL_LAB_ACTIVITIES = 13;

export function App() {
  const [activeTrack, setActiveTrack] = useState<TrackId>('de');
  const [progress, setProgress] = useState<ProgressSnapshot>(() => loadProgress());
  const [modalOpen, setModalOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [modalNotice, setModalNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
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
      if (event.key === 'Escape' && modalOpen) {
        setModalOpen(false);
        return;
      }
      const matched = LABS.find((lab) => lab.shortcut === event.key);
      if (matched) {
        setActiveTrack(matched.id);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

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

  const stats = useMemo(
    () => computeMasteryStats(progress, FLASHCARDS, CHAOS_DRILLS.length),
    [progress],
  );

  const activeLab = LABS.find((lab) => lab.id === activeTrack) ?? LABS[0];
  const exportedJson = useMemo(() => exportProgressJson(progress), [progress]);

  const activityDenominator = Math.max(TOTAL_LAB_ACTIVITIES, stats.activitiesCount);
  const activityPct = Math.min(100, Math.round((stats.activitiesCount / activityDenominator) * 100));
  const drillsPct =
    CHAOS_DRILLS.length > 0
      ? Math.min(100, Math.round((stats.drillsSolvedCount / CHAOS_DRILLS.length) * 100))
      : 0;
  const flashcardPct =
    FLASHCARDS.length > 0
      ? Math.min(100, Math.round((stats.masteredCardsCount / FLASHCARDS.length) * 100))
      : 0;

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
    URL.revokeObjectURL(url);
    setModalNotice({ kind: 'ok', text: 'Offline JSON snapshot downloaded.' });
  };

  const handleImportJson = () => {
    try {
      const imported = importProgressJson(importText);
      setProgress(imported);
      setImportText('');
      setModalNotice({
        kind: 'ok',
        text: `Imported ${imported.completedActivities.length} activities, ${Object.keys(imported.solvedDrills).length} drills, and ${Object.keys(imported.cardReviews).length} card reviews.`,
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
    setConfirmReset(false);
    setImportText('');
    setModalNotice({ kind: 'ok', text: 'All local sandbox progress has been reset.' });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Sandbox Tracks">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            B
          </div>
          <div>
            <div className="brand-title">Beelzebub</div>
            <div className="brand-subtitle">100% Offline Sandbox</div>
          </div>
        </div>

        <div className="nav-section-label">Tracks (Keys 1-6)</div>

        <nav className="nav-list">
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

        <div className="sidebar-footer">
          <div className="row-wrap">
            <span className="badge badge-ok">Offline Engine</span>
            <span className="badge">{stats.reviewedCardsCount} cards seen</span>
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
          <div className="topbar-title-group">
            <h1 className="topbar-title">{activeLab.title}</h1>
            <p className="topbar-subtitle">{activeLab.subtitle}</p>
          </div>

          <div className="mastery-strip">
            <div className="mastery-meter">
              <div className="mastery-meter-head">
                <span>Lab Activities</span>
                <strong className="mono">{stats.activitiesCount}</strong>
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${activityPct}%` }} />
              </div>
            </div>

            <div className="mastery-meter">
              <div className="mastery-meter-head">
                <span>Chaos Drills</span>
                <strong className="mono">
                  {stats.drillsSolvedCount}/{CHAOS_DRILLS.length}
                </strong>
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${drillsPct}%` }} />
              </div>
            </div>

            <div className="mastery-meter">
              <div className="mastery-meter-head">
                <span>Cards Mastered</span>
                <strong className="mono">
                  {stats.masteredCardsCount}/{FLASHCARDS.length}
                </strong>
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${flashcardPct}%` }} />
              </div>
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
              Export / Import
            </button>
          </div>
        </header>

        <main className="content-container">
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
            />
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
                  Export or restore SM-2 reviews, Chaos drills, and lab completions via JSON.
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
                <label className="field-label" htmlFor="export-preview">
                  Current Snapshot (read-only preview)
                </label>
                <pre id="export-preview" className="code-block" style={{ maxHeight: 160 }}>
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
                  placeholder='{"version":1,"completedActivities":[],"solvedDrills":{},"cardReviews":{},"updatedAt":0}'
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
