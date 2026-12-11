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
type DrillStage = 'hypothesis' | 'choose' | 'debrief';

const TRACK_OPTIONS: { id: TrackFilter; label: string }[] = [
  { id: 'all', label: 'All tracks' },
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
  { id: 'all', label: 'All severities' },
  { id: 'critical', label: 'Critical' },
  { id: 'important', label: 'Important' },
  { id: 'subtle', label: 'Subtle' },
];

const STAGES: { id: DrillStage | 'evidence'; label: string; short: string }[] = [
  { id: 'evidence', label: 'Read the evidence', short: 'Evidence' },
  { id: 'hypothesis', label: 'Form a hypothesis', short: 'Hypothesis' },
  { id: 'choose', label: 'Pick the root cause', short: 'Root cause' },
  { id: 'debrief', label: 'Debrief', short: 'Debrief' },
];

const severityTone = (severity: ChaosDrill['severity']) => {
  if (severity === 'critical') {
    return 'tone-err';
  }
  if (severity === 'important') {
    return 'tone-warn';
  }
  return 'tone-info';
};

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

  const activeFilterCount =
    (trackFilter !== 'all' ? 1 : 0) +
    (severityFilter !== 'all' ? 1 : 0) +
    (unsolvedOnly ? 1 : 0);

  const activeIndex = activeDrill
    ? filteredDrills.findIndex((drill) => drill.id === activeDrill.id)
    : -1;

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
  const currentAttempts = activeDrill
    ? (attemptsByDrill[activeDrill.id] ?? solvedDrills[activeDrill.id]?.attempts ?? 0)
    : 0;

  const stage: DrillStage = isSolvedInSessionOrStore
    ? 'debrief'
    : optionsUnlocked
      ? 'choose'
      : 'hypothesis';
  const stageIndex = STAGES.findIndex((item) => item.id === stage);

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

  const stepDrill = (delta: number) => {
    if (filteredDrills.length === 0) {
      return;
    }
    const base = activeIndex < 0 ? 0 : activeIndex;
    const next =
      filteredDrills[(base + delta + filteredDrills.length) % filteredDrills.length];
    if (next) {
      setSelectedDrillId(next.id);
    }
  };

  const resetFilters = () => {
    setTrackFilter('all');
    setSeverityFilter('all');
    setUnsolvedOnly(false);
  };

  return (
    <div className="stack ax-page">
      <section className="panel lx ax-hero" aria-labelledby="chaos-title">
        <div className="ax-hero-head">
          <div>
            <h2 id="chaos-title" className="lx-title">Incident queue</h2>
            <p className="lx-lede">
              Read the incident evidence, name the failure mechanism in your own words,
              then confirm the root cause. One incident at a time.
            </p>
          </div>
          <dl className="ax-score" aria-label="Drill progress">
            <dt>Solved</dt>
            <dd>
              {totalSolvedCount}
              <span className="ax-score-of"> / {CHAOS_DRILLS.length}</span>
            </dd>
          </dl>
        </div>
        <div
          className="ax-meter"
          role="progressbar"
          aria-label="Drills solved"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPct}
          aria-valuetext={`${totalSolvedCount} of ${CHAOS_DRILLS.length} solved`}
        >
          <span style={{ width: `${progressPct}%` }} />
        </div>

        <div className="ax-toolbar">
          <div className="ax-nav" role="group" aria-label="Scenario navigation">
            <button
              type="button"
              className="lx-btn"
              disabled={filteredDrills.length <= 1}
              onClick={() => stepDrill(-1)}
              aria-label="Previous scenario"
            >
              Prev
            </button>
            <span className="ax-nav-count" aria-live="polite">
              {filteredDrills.length > 0
                ? `Scenario ${activeIndex + 1} of ${filteredDrills.length}`
                : 'No scenarios'}
            </span>
            <button
              type="button"
              className="lx-btn"
              disabled={filteredDrills.length <= 1}
              onClick={() => stepDrill(1)}
              aria-label="Next scenario"
            >
              Next
            </button>
          </div>
          <button type="button" className="lx-btn" onClick={jumpToNextUnsolved}>
            Next unsolved
          </button>
        </div>

        <div className="ax-disclosures">
          <details className="ax-disclosure">
            <summary>
              <span className="ax-disclosure-title">Filters</span>
              <span className="ax-disclosure-meta">
                {activeFilterCount > 0 ? `${activeFilterCount} active` : 'Showing everything'}
              </span>
            </summary>
            <div className="ax-disclosure-body">
              <div className="ax-field">
                <span className="ax-field-label" id="chaos-track-label">Track</span>
                <div
                  className="lx-segmented ax-chips"
                  role="group"
                  aria-labelledby="chaos-track-label"
                >
                  {TRACK_OPTIONS.map((track) => (
                    <button
                      key={track.id}
                      type="button"
                      aria-pressed={trackFilter === track.id}
                      className="lx-chip"
                      onClick={() => setTrackFilter(track.id)}
                    >
                      {track.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ax-field">
                <span className="ax-field-label" id="chaos-severity-label">Severity</span>
                <div
                  className="lx-segmented ax-chips"
                  role="group"
                  aria-labelledby="chaos-severity-label"
                >
                  {SEVERITY_OPTIONS.map((sev) => (
                    <button
                      key={sev.id}
                      type="button"
                      aria-pressed={severityFilter === sev.id}
                      className="lx-chip"
                      onClick={() => setSeverityFilter(sev.id)}
                    >
                      {sev.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ax-inline-actions">
                <label className="ax-check" htmlFor="chaos-unsolved-only">
                  <input
                    id="chaos-unsolved-only"
                    type="checkbox"
                    checked={unsolvedOnly}
                    onChange={(e) => setUnsolvedOnly(e.target.checked)}
                  />
                  Unsolved only
                </label>
                {activeFilterCount > 0 && (
                  <button type="button" className="lx-btn" onClick={resetFilters}>
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          </details>

          {filteredDrills.length > 0 && activeDrill && (
            <details className="ax-disclosure">
              <summary>
                <span className="ax-disclosure-title">All scenarios</span>
                <span className="ax-disclosure-meta">{filteredDrills.length} in view</span>
              </summary>
              <ul className="ax-list ax-disclosure-body" aria-label="Scenarios">
                {filteredDrills.map((drill) => {
                  const solvedRecord = solvedDrills[drill.id];
                  const isSelected = drill.id === activeDrill.id;
                  return (
                    <li key={drill.id}>
                      <button
                        type="button"
                        aria-current={isSelected ? 'true' : undefined}
                        className={`ax-list-row ${solvedRecord ? 'tone-ok' : severityTone(drill.severity)}`}
                        onClick={() => setSelectedDrillId(drill.id)}
                      >
                        <span className="ax-list-dot" aria-hidden="true" />
                        <span className="ax-list-main">
                          <span className="ax-list-title">{drill.title}</span>
                          <span className="ax-list-meta">
                            {drill.track.toUpperCase()} · {drill.severity}
                          </span>
                        </span>
                        <span className="ax-list-status">
                          {solvedRecord ? `Solved in ${solvedRecord.attempts}` : 'Open'}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      </section>

      {filteredDrills.length === 0 || !activeDrill ? (
        <section className="panel lx ax-empty-state">
          <div className="lx-verdict tone-ok">
            <div className="lx-verdict-text">
              <p className="lx-verdict-title">All matching drills cleared</p>
              <p className="lx-verdict-body">
                Broaden the track or severity filters, or turn off &ldquo;Unsolved only&rdquo; to
                review solved drills.
              </p>
            </div>
            <button type="button" className="lx-btn lx-btn-go" onClick={resetFilters}>
              Reset filters
            </button>
          </div>
        </section>
      ) : (
        <article className="panel lx ax-task" aria-labelledby="chaos-drill-title">
          <ol className="ax-steps" aria-label="Drill progress">
            {STAGES.map((item, idx) => {
              const state =
                idx < stageIndex ? 'done' : idx === stageIndex ? 'current' : 'todo';
              return (
                <li
                  key={item.id}
                  className={`ax-step is-${state}`}
                  aria-current={state === 'current' ? 'step' : undefined}
                >
                  <span className="ax-step-num" aria-hidden="true">
                    {idx + 1}
                  </span>
                  <span className="step-name">{item.label}</span>
                  <span className="step-short">{item.short}</span>
                  {state === 'done' && <span className="lx-sr"> (done)</span>}
                </li>
              );
            })}
          </ol>

          <header className="ax-task-head">
            <div className="ax-tags">
              <span className="ax-tag">{activeDrill.track.toUpperCase()}</span>
              <span className={`ax-tag ${severityTone(activeDrill.severity)}`}>
                {activeDrill.severity}
              </span>
              {solvedDrills[activeDrill.id] && (
                <span className="ax-tag tone-ok">Solved</span>
              )}
              {currentAttempts > 0 && !isSolvedInSessionOrStore && (
                <span className="ax-tag">Attempts {currentAttempts}</span>
              )}
            </div>
            <h3 id="chaos-drill-title" className="ax-task-title">
              {activeDrill.title}
            </h3>
            <p className="ax-task-symptom">
              <InlineText text={activeDrill.symptom} />
            </p>
          </header>

          <section className="ax-evidence" aria-label="Evidence">
            <p className="ax-evidence-title">{activeDrill.artifactTitle}</p>
            <pre className="code-block ax-code" tabIndex={0}>
              {activeDrill.artifactCode}
            </pre>
          </section>

          <section className="ax-question" aria-labelledby="chaos-question">
            <p id="chaos-question" className="ax-question-text">
              <InlineText text={activeDrill.question} />
            </p>

            {!optionsUnlocked ? (
              <div className="ax-work">
                <label className="ax-field-label" htmlFor="drill-hypothesis-input">
                  Your diagnosis
                </label>
                <p className="lx-hint" id="drill-hypothesis-hint">
                  Name the mechanism before you see any options. Keywords from the artifact help.
                </p>
                <textarea
                  id="drill-hypothesis-input"
                  className="input ax-textarea"
                  rows={4}
                  aria-describedby="drill-hypothesis-hint"
                  placeholder="What is failing, and why?"
                  value={hypothesisText}
                  onChange={(e) =>
                    setHypothesisByDrill((prev) => ({
                      ...prev,
                      [activeDrill.id]: e.target.value,
                    }))
                  }
                />
                <div className="ax-actions">
                  <button
                    type="button"
                    className="lx-btn lx-btn-go"
                    onClick={() => handleCheckHypothesis(activeDrill)}
                  >
                    Check hypothesis
                  </button>
                  <button
                    type="button"
                    className="lx-btn"
                    onClick={() => handleRevealOptions(activeDrill)}
                  >
                    Stuck? Show options (+1 attempt)
                  </button>
                </div>
                <div role="status" aria-live="polite">
                  {hypothesisFeedback && !hypothesisFeedback.passed && (
                    <div className="lx-verdict tone-warn">
                      <div className="lx-verdict-text">
                        <p className="lx-verdict-title">Not there yet</p>
                        <p className="lx-verdict-body">{hypothesisFeedback.feedback}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="ax-work">
                <div role="status" aria-live="polite">
                  {hypothesisFeedback?.passed && stage === 'choose' && (
                    <div className="lx-verdict tone-ok">
                      <div className="lx-verdict-text">
                        <p className="lx-verdict-title">Hypothesis accepted</p>
                        <p className="lx-verdict-body">{hypothesisFeedback.feedback}</p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="quiz-options ax-options" role="group" aria-label="Root cause options">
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
                      <div key={option.id} className="ax-option">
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
                          <p className="ax-option-note">
                            <strong>Ruled out.</strong> <InlineText text={option.explanation} />
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {chosenOption && chosenOption.id !== activeDrill.correctOptionId && (
            <div className="lx-verdict tone-warn" role="status" aria-live="polite">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">Not quite. Try another diagnosis.</p>
                <p className="lx-verdict-body">
                  <InlineText text={chosenOption.explanation} />
                </p>
              </div>
            </div>
          )}

          {isSolvedInSessionOrStore && (
            <section className="ax-debrief" aria-label="Debrief">
              <div className="lx-verdict tone-ok">
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    Root cause identified
                    {currentAttempts > 0 ? ` in ${currentAttempts} attempt${currentAttempts === 1 ? '' : 's'}` : ''}
                  </p>
                  {chosenOption && chosenOption.id === activeDrill.correctOptionId && (
                    <p className="lx-verdict-body">
                      <InlineText text={chosenOption.explanation} />
                    </p>
                  )}
                </div>
                <button type="button" className="lx-btn lx-btn-go" onClick={jumpToNextUnsolved}>
                  Next unsolved drill
                </button>
              </div>
              <dl className="ax-facts">
                <div>
                  <dt>Root cause</dt>
                  <dd>
                    <InlineText text={activeDrill.rootCause} />
                  </dd>
                </div>
                <div>
                  <dt>Prevention rule</dt>
                  <dd>
                    <InlineText text={activeDrill.preventionRule} />
                  </dd>
                </div>
              </dl>
            </section>
          )}
        </article>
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
