import { useMemo, useState } from 'react';
import { CHAOS_DRILLS } from '../data/chaosDrills';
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
}: {
  solvedDrills: ProgressSnapshot['solvedDrills'];
  onSolveDrill: (drillId: string, attempts: number) => void;
}) {
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [unsolvedOnly, setUnsolvedOnly] = useState<boolean>(false);
  const [selectedDrillId, setSelectedDrillId] = useState<string>(
    CHAOS_DRILLS[0]?.id ?? '',
  );
  const [selectedOptionByDrill, setSelectedOptionByDrill] = useState<
    Record<string, string>
  >({});
  const [attemptsByDrill, setAttemptsByDrill] = useState<Record<string, number>>(
    {},
  );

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

  const handleSelectOption = (drill: ChaosDrill, optionId: string) => {
    const nextAttempts = (attemptsByDrill[drill.id] ?? 0) + 1;
    setAttemptsByDrill((prev) => ({ ...prev, [drill.id]: nextAttempts }));
    setSelectedOptionByDrill((prev) => ({ ...prev, [drill.id]: optionId }));

    if (optionId === drill.correctOptionId) {
      onSolveDrill(drill.id, nextAttempts);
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

        <div className="row-wrap">
          {TRACK_OPTIONS.map((track) => (
            <button
              key={track.id}
              type="button"
              className={`pill ${trackFilter === track.id ? 'active' : ''}`}
              onClick={() => setTrackFilter(track.id)}
            >
              {track.label}
            </button>
          ))}
        </div>

        <div className="row-wrap">
          {SEVERITY_OPTIONS.map((sev) => (
            <button
              key={sev.id}
              type="button"
              className={`pill ${severityFilter === sev.id ? 'active' : ''}`}
              onClick={() => setSeverityFilter(sev.id)}
            >
              {sev.label}
            </button>
          ))}
          <label className="row">
            <input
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
                <p className="panel-subtitle">{activeDrill.symptom}</p>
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
              <strong>{activeDrill.question}</strong>
              {activeDrill.options.map((option) => {
                const isChosen = chosenOptionId === option.id;
                const isCorrect = option.id === activeDrill.correctOptionId;
                let btnClass = 'btn-secondary';
                if (isChosen) {
                  btnClass = isCorrect ? 'btn-primary' : 'btn-danger';
                }
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`btn ${btnClass}`}
                    style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                    onClick={() => handleSelectOption(activeDrill, option.id)}
                  >
                    {option.id.toUpperCase()}. {option.label}
                  </button>
                );
              })}
            </div>

            {chosenOption && (
              <div
                className={`callout ${
                  chosenOption.id === activeDrill.correctOptionId
                    ? 'callout-ok'
                    : 'callout-warn'
                }`}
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
                <div style={{ marginTop: 4 }}>{chosenOption.explanation}</div>
              </div>
            )}

            {isSolvedInSessionOrStore && (
              <div className="callout callout-ok stack">
                <div>
                  <strong>Root Cause:</strong> {activeDrill.rootCause}
                </div>
                <div>
                  <strong>Prevention Rule:</strong> {activeDrill.preventionRule}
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
    </div>
  );
}
