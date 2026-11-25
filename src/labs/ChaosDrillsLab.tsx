import { useEffect, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { InlineText } from '../components/InlineText';
import { CHAOS_DRILLS } from '../data/chaosDrills';
import {
  deterministicShuffleOptions,
  evaluateDiagnosticHypothesis,
  extractFallbackKeywords,
  type DiagnosticHypothesisResult,
} from '../engines/assessmentEngine';
import type { ChaosDrill, ProgressSnapshot } from '../types/sandbox';

type TrackFilter = 'all' | ChaosDrill['track'];
type SeverityFilter = 'all' | ChaosDrill['severity'];

const TRACK_OPTIONS: { id: TrackFilter; label: string }[] = [
  { id: 'all', label: 'All Tracks' },
  { id: 'de', label: 'DE' },
  { id: 'mlops', label: 'MLOps' },
  { id: 'genai', label: 'GenAI' },
  { id: 'rust', label: 'Rust' },
  { id: 'go', label: 'Go' },
  { id: 'scala', label: 'Scala' },
  { id: 'vm', label: 'VM Ops' },
  { id: 'git', label: 'Git' },
  { id: 'gcp', label: 'GCP' },
  { id: 'k8s', label: 'K8s' },
];

const SEVERITY_OPTIONS: { id: SeverityFilter; label: string }[] = [
  { id: 'all', label: 'All Severities' },
  { id: 'critical', label: 'Critical' },
  { id: 'important', label: 'Important' },
  { id: 'subtle', label: 'Subtle' },
];

export function ChaosDrillsLab({
  solvedDrills,
  onSolveDrill,
  initialDrillId,
}: {
  solvedDrills: ProgressSnapshot['solvedDrills'];
  onSolveDrill: (drillId: string, attempts: number) => void;
  initialDrillId?: string;
}) {
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [unsolvedOnly, setUnsolvedOnly] = useState<boolean>(false);
  const [selectedDrillId, setSelectedDrillId] = useState<string>(() => {
    if (initialDrillId && CHAOS_DRILLS.some((drill) => drill.id === initialDrillId)) {
      return initialDrillId;
    }
    return CHAOS_DRILLS[0]?.id ?? '';
  });

  useEffect(() => {
    if (initialDrillId && CHAOS_DRILLS.some((drill) => drill.id === initialDrillId)) {
      setTrackFilter('all');
      setSeverityFilter('all');
      setUnsolvedOnly(false);
      setSelectedDrillId(initialDrillId);
    }
  }, [initialDrillId]);
  const [selectedOptionByDrill, setSelectedOptionByDrill] = useState<
    Record<string, string>
  >({});
  const [attemptsByDrill, setAttemptsByDrill] = useState<Record<string, number>>(
    {},
  );
  const [hypothesisByDrill, setHypothesisByDrill] = useState<
    Record<string, string>
  >({});
  const [hypothesisFeedbackByDrill, setHypothesisFeedbackByDrill] = useState<
    Record<string, DiagnosticHypothesisResult>
  >({});
  const [unlockedByDrill, setUnlockedByDrill] = useState<
    Record<string, boolean>
  >({});
  const [eliminatedOptionsByDrill, setEliminatedOptionsByDrill] = useState<
    Record<string, string[]>
  >({});

  const filteredDrills = useMemo(
    () =>
      CHAOS_DRILLS.filter((drill) => {
        if (trackFilter !== 'all' && drill.track !== trackFilter) {
          return false;
        }
        if (severityFilter !== 'all' && drill.severity !== severityFilter) {
          return false;
        }
        if (unsolvedOnly && solvedDrills[drill.id] !== undefined) {
          return false;
        }
        return true;
      }),
    [trackFilter, severityFilter, unsolvedOnly, solvedDrills],
  );

  const activeDrill = useMemo(
    () =>
      filteredDrills.find((drill) => drill.id === selectedDrillId) ??
      filteredDrills[0],
    [filteredDrills, selectedDrillId],
  );

  const totalSolvedCount = useMemo(
    () =>
      CHAOS_DRILLS.filter((drill) => solvedDrills[drill.id] !== undefined).length,
    [solvedDrills],
  );

  const progressPct =
    CHAOS_DRILLS.length > 0
      ? Math.round((totalSolvedCount / CHAOS_DRILLS.length) * 100)
      : 0;

  const chosenOptionId = activeDrill
    ? selectedOptionByDrill[activeDrill.id]
    : undefined;
  const chosenOption = activeDrill?.options.find(
    (opt) => opt.id === chosenOptionId,
  );
  const isSolvedInSessionOrStore = activeDrill
    ? solvedDrills[activeDrill.id] !== undefined ||
      chosenOptionId === activeDrill.correctOptionId
    : false;
  const shuffledOptions = useMemo(
    () =>
      activeDrill
        ? deterministicShuffleOptions(activeDrill.id, activeDrill.options)
        : [],
    [activeDrill],
  );
  const optionsUnlocked = activeDrill
    ? isSolvedInSessionOrStore || Boolean(unlockedByDrill[activeDrill.id])
    : false;
  const eliminatedIds = activeDrill
    ? (eliminatedOptionsByDrill[activeDrill.id] ?? [])
    : [];
  const hypothesisText = activeDrill
    ? (hypothesisByDrill[activeDrill.id] ?? '')
    : '';
  const hypothesisFeedback = activeDrill
    ? hypothesisFeedbackByDrill[activeDrill.id]
    : undefined;

  const handleCheckHypothesis = (drill: ChaosDrill) => {
    const keywords =
      drill.diagnosticKeywords && drill.diagnosticKeywords.length > 0
        ? drill.diagnosticKeywords
        : extractFallbackKeywords(drill.rootCause);
    const result = evaluateDiagnosticHypothesis(
      hypothesisByDrill[drill.id] ?? '',
      keywords,
    );
    setHypothesisFeedbackByDrill((prev) => ({ ...prev, [drill.id]: result }));
    if (result.passed) {
      setUnlockedByDrill((prev) => ({ ...prev, [drill.id]: true }));
    }
  };

  const handleRevealOptions = (drill: ChaosDrill) => {
    setAttemptsByDrill((prev) => ({
      ...prev,
      [drill.id]: (prev[drill.id] ?? 0) + 1,
    }));
    setUnlockedByDrill((prev) => ({ ...prev, [drill.id]: true }));
    setHypothesisFeedbackByDrill((prev) => {
      if (!prev[drill.id]) {
        return prev;
      }
      const next = { ...prev };
      delete next[drill.id];
      return next;
    });
  };

  const handleSelectOption = (drill: ChaosDrill, optionId: string) => {
    const existingEliminated = eliminatedOptionsByDrill[drill.id] ?? [];
    if (existingEliminated.includes(optionId)) {
      return;
    }

    const alreadySolved =
      solvedDrills[drill.id] !== undefined ||
      selectedOptionByDrill[drill.id] === drill.correctOptionId;

    setSelectedOptionByDrill((prev) => ({ ...prev, [drill.id]: optionId }));

    if (!alreadySolved) {
      const nextAttempts = (attemptsByDrill[drill.id] ?? 0) + 1;
      setAttemptsByDrill((prev) => ({ ...prev, [drill.id]: nextAttempts }));

      if (optionId === drill.correctOptionId) {
        onSolveDrill(drill.id, nextAttempts);
      } else {
        setEliminatedOptionsByDrill((prev) => {
          const current = prev[drill.id] ?? [];
          if (current.includes(optionId)) {
            return prev;
          }
          return { ...prev, [drill.id]: [...current, optionId] };
        });
      }
    }
  };

  const jumpToNextUnsolved = () => {
    const pool = filteredDrills.length > 0 ? filteredDrills : CHAOS_DRILLS;
    const next = pool.find(
      (drill) =>
        drill.id !== activeDrill?.id && solvedDrills[drill.id] === undefined,
    );
    if (next) {
      setSelectedDrillId(next.id);
    } else if (pool[0]) {
      setSelectedDrillId(pool[0].id);
    }
  };

  const severityBadgeClass = (severity: ChaosDrill['severity']) => {
    if (severity === 'critical') {
      return 'badge-err';
    }
    if (severity === 'important') {
      return 'badge-warn';
    }
    return 'badge-accent';
  };

  return (
    <div className="stack">
      <div className="panel stack">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Chaos Drills: Production Failure Diagnostics</h2>
            <p className="panel-subtitle">
              Inspect realistic logs, configs, and code snippets across DE, MLOps/GenAI, Rust, Go,
              Scala, VM, Git, GCP, and K8s operations — pinpoint the root cause before fixing.
            </p>
          </div>
          <span className="badge badge-ok">
            Solved: {totalSolvedCount} / {CHAOS_DRILLS.length} ({progressPct}%)
          </span>
        </div>

        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="row-wrap" role="group" aria-label="Filter drills by track">
          {TRACK_OPTIONS.map((track) => (
            <button
              key={track.id}
              type="button"
              aria-pressed={trackFilter === track.id}
              className={`pill ${trackFilter === track.id ? 'active' : ''}`}
              onClick={() => setTrackFilter(track.id)}
            >
              {track.label}
            </button>
          ))}
        </div>

        <div className="row-wrap" role="group" aria-label="Filter drills by severity">
          {SEVERITY_OPTIONS.map((sev) => (
            <button
              key={sev.id}
              type="button"
              aria-pressed={severityFilter === sev.id}
              className={`pill ${severityFilter === sev.id ? 'active' : ''}`}
              onClick={() => setSeverityFilter(sev.id)}
            >
              {sev.label}
            </button>
          ))}
          <label className="row" htmlFor="chaos-unsolved-only">
            <input
              id="chaos-unsolved-only"
              type="checkbox"
              checked={unsolvedOnly}
              onChange={(e) => setUnsolvedOnly(e.target.checked)}
            />
            Unsolved Only
          </label>
        </div>
      </div>

      {filteredDrills.length === 0 || !activeDrill ? (
        <div className="panel stack">
          <div className="callout callout-ok">
            <strong>All matching drills cleared!</strong> Broaden your track/severity filters or
            uncheck &ldquo;Unsolved Only&rdquo; to review solved drills.
          </div>
          <div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setTrackFilter('all');
                setSeverityFilter('all');
                setUnsolvedOnly(false);
              }}
            >
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="grid-2">
          <div className="panel stack">
            <div className="panel-header">
              <h3 className="panel-title">Scenarios ({filteredDrills.length})</h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={jumpToNextUnsolved}
              >
                Next Unsolved
              </button>
            </div>

            <div className="stack">
              {filteredDrills.map((drill) => {
                const solvedRecord = solvedDrills[drill.id];
                const isSelected = drill.id === activeDrill.id;
                return (
                  <button
                    key={drill.id}
                    type="button"
                    aria-current={isSelected ? 'true' : undefined}
                    className={`btn ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    style={{
                      justifyContent: 'space-between',
                      textAlign: 'left',
                    }}
                    onClick={() => setSelectedDrillId(drill.id)}
                  >
                    <span>
                      [{drill.track.toUpperCase()}] {drill.title}
                    </span>
                    <span
                      className={`badge ${
                        solvedRecord
                          ? 'badge-ok'
                          : severityBadgeClass(drill.severity)
                      }`}
                    >
                      {solvedRecord ? `Solved (${solvedRecord.attempts})` : drill.severity}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel stack">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">{activeDrill.title}</h3>
                <p className="panel-subtitle">
                  <InlineText text={activeDrill.symptom} />
                </p>
              </div>
              <div className="row-wrap">
                <span className="badge badge-accent">
                  {activeDrill.track.toUpperCase()}
                </span>
                <span className={`badge ${severityBadgeClass(activeDrill.severity)}`}>
                  {activeDrill.severity}
                </span>
                {solvedDrills[activeDrill.id] && (
                  <span className="badge badge-ok">Solved</span>
                )}
              </div>
            </div>

            <div className="stack">
              <strong>Artifact: {activeDrill.artifactTitle}</strong>
              <pre className="code-block">{activeDrill.artifactCode}</pre>
            </div>

            <div className="stack">
              <strong>
                <InlineText text={activeDrill.question} />
              </strong>

              {!optionsUnlocked ? (
                <div className="hypothesis-box">
                  <div className="field">
                    <label className="field-label" htmlFor="drill-hypothesis-input">
                      Step 1: Active Diagnosis Hypothesis
                    </label>
                    <textarea
                      id="drill-hypothesis-input"
                      className="input"
                      rows={3}
                      placeholder="Diagnose the failure mechanism from the artifact above before viewing options..."
                      value={hypothesisText}
                      onChange={(e) =>
                        setHypothesisByDrill((prev) => ({
                          ...prev,
                          [activeDrill.id]: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="hypothesis-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleCheckHypothesis(activeDrill)}
                    >
                      Check Hypothesis
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleRevealOptions(activeDrill)}
                    >
                      Stuck? Reveal Options (+1 attempt)
                    </button>
                  </div>
                  {hypothesisFeedback && !hypothesisFeedback.passed && (
                    <div className="callout callout-warn" role="status" aria-live="polite">
                      {hypothesisFeedback.feedback}
                    </div>
                  )}
                </div>
              ) : (
                <div className="stack">
                  {hypothesisFeedback?.passed && (
                    <div className="callout callout-ok" role="status" aria-live="polite">
                      {hypothesisFeedback.feedback}
                    </div>
                  )}
                  <div className="quiz-options">
                    {shuffledOptions.map((option, optIdx) => {
                      const displayLetter = String.fromCharCode(65 + optIdx);
                      const isChosen = chosenOptionId === option.id;
                      const isCorrect = option.id === activeDrill.correctOptionId;
                      const isEliminated = eliminatedIds.includes(option.id);
                      let optionClass = 'quiz-option-btn';
                      if ((isChosen && isCorrect) || (isSolvedInSessionOrStore && isCorrect)) {
                        optionClass += ' correct';
                      } else if (isChosen && !isCorrect) {
                        optionClass += ' wrong';
                      }
                      if (isEliminated) {
                        optionClass += ' eliminated';
                      }

                      return (
                        <div key={option.id} className="stack" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className={optionClass}
                            disabled={isEliminated}
                            aria-pressed={isChosen}
                            onClick={() => handleSelectOption(activeDrill, option.id)}
                          >
                            <span className="quiz-option-key">{displayLetter}</span>
                            <span>
                              <InlineText text={option.label} />
                            </span>
                          </button>
                          {isEliminated && (
                            <div className="quiz-explanation">
                              <strong>Eliminated:</strong>{' '}
                              <InlineText text={option.explanation} />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {chosenOption && (
              <div
                className={`callout ${
                  chosenOption.id === activeDrill.correctOptionId
                    ? 'callout-ok'
                    : 'callout-warn'
                }`}
                role={chosenOption.id === activeDrill.correctOptionId ? undefined : 'status'}
                aria-live={chosenOption.id === activeDrill.correctOptionId ? undefined : 'polite'}
              >
                <strong>
                  {chosenOption.id === activeDrill.correctOptionId
                    ? `Root Cause Identified (Attempts: ${
                        attemptsByDrill[activeDrill.id] ??
                        solvedDrills[activeDrill.id]?.attempts ??
                        1
                      })`
                    : 'Not quite — try another diagnosis:'}
                </strong>
                <div style={{ marginTop: 4 }}>
                  <InlineText text={chosenOption.explanation} />
                </div>
              </div>
            )}

            {isSolvedInSessionOrStore && (
              <div className="callout callout-ok stack">
                <div>
                  <strong>Root Cause:</strong> <InlineText text={activeDrill.rootCause} />
                </div>
                <div>
                  <strong>Prevention Rule:</strong>{' '}
                  <InlineText text={activeDrill.preventionRule} />
                </div>
                <div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={jumpToNextUnsolved}
                  >
                    Next Unsolved Drill
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeDrill && (
        <AiStudioTip
          title={`Spoiler-Free Incident Triage Partner (${activeDrill.track.toUpperCase()}: ${activeDrill.title})`}
          why="Need a subtle nudge on an unfamiliar stack trace or config artifact? Ask Google AI Studio for Socratic troubleshooting questions instead of guessing blindly or spending Antigravity tokens."
          guardrail="CRITICAL: Tell AI Studio never to inspect or reveal correctOptionId, rootCause, or preventionRule from src/data/chaosDrills.ts — ask only for debugging questions or first-principles log reading hints."
          prompt={`I am troubleshooting Beelzebub Chaos Drill "${activeDrill.title}" (id: ${activeDrill.id}, track: ${activeDrill.track}, severity: ${activeDrill.severity}).\nSTRICT RULE: Do NOT look up or reveal correctOptionId, rootCause, or preventionRule from src/data/chaosDrills.ts unless I say UNLOCK SOLUTION.\nBased only on the symptom and my hypothesis below, give me 2 diagnostic questions to help me rule out wrong causes myself:\n\nMy hypothesis: [type your hypothesis here]`}
        />
      )}
    </div>
  );
}
