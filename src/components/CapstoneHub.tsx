import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangleIcon, ArrowLeftIcon, CheckIcon } from './UiIcons';
import { InlineText } from './InlineText';
import type { ActDefinition, CapstoneDefinition } from '../curriculum/types';
import { validateCapstoneGradeJson } from '../state/progressStore';
import type { CapstoneGradeRecord, ProgressSnapshot } from '../types/sandbox';

function formatModeBadge(mode: CapstoneDefinition['mode']): string {
  switch (mode) {
    case 'solo':
      return 'Solo';
    case 'collab-1':
      return '1 AI Teammate';
    case 'collab-2':
      return '2 AI Teammates';
  }
}

export function CapstoneHub({
  capstones,
  acts,
  progress,
  initialCapstoneId,
  onBackToRoadmap,
  onImportGrade,
}: {
  capstones: CapstoneDefinition[];
  acts: ActDefinition[];
  progress: ProgressSnapshot;
  initialCapstoneId?: string | null;
  onBackToRoadmap: () => void;
  onImportGrade: (grade: CapstoneGradeRecord) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialCapstoneId && capstones.some((c) => c.id === initialCapstoneId)) {
      return initialCapstoneId;
    }
    return capstones[0]?.id ?? '';
  });
  const [collabMode, setCollabMode] = useState<'local' | 'github'>('local');
  const [copyToast, setCopyToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [gradeJsonInput, setGradeJsonInput] = useState<string>('');
  const [gradeFeedback, setGradeFeedback] = useState<{
    kind: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialCapstoneId && capstones.some((c) => c.id === initialCapstoneId)) {
      setSelectedId(initialCapstoneId);
      setGradeFeedback(null);
    }
  }, [initialCapstoneId, capstones]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const activeCapstone = useMemo(
    () => capstones.find((c) => c.id === selectedId) ?? capstones[0],
    [capstones, selectedId],
  );

  const activeAct = useMemo(
    () => (activeCapstone ? acts.find((a) => a.id === activeCapstone.actId) : undefined),
    [acts, activeCapstone],
  );

  const activeGrade = activeCapstone ? progress.capstoneGrades[activeCapstone.id] : undefined;

  const triggerToast = (kind: 'ok' | 'warn', message: string) => {
    setCopyToast({ kind, text: message });
    if (typeof window !== 'undefined') {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setCopyToast(null);
      }, 2600);
    }
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        triggerToast('ok', `Copied ${label} to clipboard.`);
      } else {
        triggerToast('warn', `Clipboard unavailable; view ${label} inline below.`);
      }
    } catch {
      triggerToast('warn', `Clipboard blocked; copy ${label} directly from preview.`);
    }
  };

  const handleImportGradeJson = () => {
    try {
      const grade = validateCapstoneGradeJson(gradeJsonInput);
      onImportGrade(grade);
      setGradeJsonInput('');

      if (activeCapstone && grade.capstoneId !== activeCapstone.id) {
        const matched = capstones.find((c) => c.id === grade.capstoneId);
        if (matched) {
          setSelectedId(matched.id);
          setGradeFeedback({
            kind: 'ok',
            text: `Saved grade for ${matched.title} (${grade.totalScore}/${grade.maxScore}). Switched view to ${matched.id}.`,
          });
          return;
        }
        setGradeFeedback({
          kind: 'warn',
          text: `Saved grade for "${grade.capstoneId}" (${grade.totalScore}/${grade.maxScore}), which differs from active capstone "${activeCapstone.id}".`,
        });
        return;
      }

      setGradeFeedback({
        kind: 'ok',
        text: `Imported ${grade.passed ? 'PASS' : 'NEEDS REVISION'} scorecard (${grade.totalScore}/${grade.maxScore}) from ${grade.graderAgent}.`,
      });
    } catch (err) {
      setGradeFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to validate GRADE_REPORT.json payload.',
      });
    }
  };

  if (!activeCapstone) {
    return (
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">Capstone Hub</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToRoadmap}>
            <ArrowLeftIcon />
            <span>Back to Roadmap</span>
          </button>
        </div>
        <p className="panel-subtitle">No capstones are registered yet.</p>
      </div>
    );
  }

  const totalMaxRubric = activeCapstone.rubric.reduce((sum, r) => sum + r.maxScore, 0);
  const localSimCmd =
    activeCapstone.localSimCommand ??
    (activeCapstone.mode === 'solo'
      ? `mkdir -p /tmp/beelzebub-${activeCapstone.id} && git -C /tmp/beelzebub-${activeCapstone.id} init -b main`
      : `python3 capstones/tools/setup_team_sim.py --capstone ${activeCapstone.id} --out /tmp/beelzebub-${activeCapstone.id} --teammates ${activeCapstone.mode === 'collab-2' ? 2 : 1}`);
  const gitAuditCmd = `python3 capstones/tools/git_audit.py /tmp/beelzebub-${activeCapstone.id} --json --require-tag --max-direct-main 0 > GIT_AUDIT.json`;

  return (
    <div className="stack">
      <header className="capstone-hub-header">
        <div className="row-wrap">
          <h1 className="chapter-title capstone-hub-title">
            8-Act Capstone &amp; Collab Simulator Hub
          </h1>
          <span className="badge badge-accent">
            {
              capstones.filter((cap) => progress.capstoneGrades[cap.id]?.passed === true)
                .length
            }
            /{capstones.length} Passed
          </span>
        </div>
        {copyToast && (
          <span
            className={`copy-toast ${copyToast.kind === 'warn' ? 'warn' : ''}`}
            role={copyToast.kind === 'warn' ? 'alert' : 'status'}
            aria-live="polite"
          >
            {copyToast.kind === 'ok' ? <CheckIcon size={12} /> : <AlertTriangleIcon size={12} />}
            <span>{copyToast.text}</span>
          </span>
        )}
      </header>

      <div className="capstone-hub-grid">
        {/* Left Capstone Selector Rail */}
        <aside className="capstone-rail" aria-label="Capstone Missions">
          {capstones.map((cap) => {
            const act = acts.find((a) => a.id === cap.actId);
            const grade = progress.capstoneGrades[cap.id];
            const isSelected = cap.id === activeCapstone.id;

            return (
              <button
                key={cap.id}
                type="button"
                className={`capstone-rail-btn ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  setSelectedId(cap.id);
                  setGradeFeedback(null);
                }}
              >
                <div className="row-wrap">
                  <span className="nav-meta-tag">Act {act?.number ?? '?'}</span>
                  <span className="badge badge-accent">{formatModeBadge(cap.mode)}</span>
                  {grade ? (
                    <span className={`badge ${grade.passed ? 'badge-ok' : 'badge-warn'}`}>
                      {grade.passed ? (
                        <>
                          <CheckIcon size={12} />
                          <span>Pass</span>
                        </>
                      ) : (
                        'Revise'
                      )}{' '}
                      {grade.totalScore}/{grade.maxScore}
                    </span>
                  ) : (
                    <span className="badge">Pending</span>
                  )}
                </div>
                <strong style={{ fontSize: 13.5, lineHeight: 1.35 }}>{cap.title}</strong>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {cap.difficulty.toUpperCase()} &middot; {cap.estimatedHours}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Right Mission Detail Panel */}
        <div className="capstone-detail">
          <section className="panel">
            <div className="panel-header">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div className="row-wrap">
                  <span className="badge badge-accent">{formatModeBadge(activeCapstone.mode)}</span>
                  <span className="badge">{activeCapstone.difficulty.toUpperCase()}</span>
                  <span className="badge">{activeCapstone.estimatedHours}</span>
                  {activeAct && (
                    <span className="badge">
                      Act {activeAct.number}: {activeAct.title}
                    </span>
                  )}
                </div>
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>{activeCapstone.title}</h2>
                <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
                  <InlineText text={activeCapstone.summary} />
                </p>
              </div>
            </div>

            <div className="row-wrap">
              <span className="field-label">Spec Path:</span>
              <code className="inline-path-code">{activeCapstone.specPath}</code>
            </div>

            {activeCapstone.asmodeusScaffoldCmd && (
              <div className="field">
                <span className="field-label">Asmodeus Workspace Scaffold Command</span>
                <div className="cmd-copy-row">
                  <pre className="code-block">{activeCapstone.asmodeusScaffoldCmd}</pre>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      handleCopyText(activeCapstone.asmodeusScaffoldCmd!, 'scaffold command')
                    }
                  >
                    Copy Cmd
                  </button>
                </div>
              </div>
            )}

            {activeCapstone.gcpOptionalExtension && (
              <div className="callout callout-warn">
                <strong>Optional GCP Extension (Guardrailed):</strong>{' '}
                <InlineText text={activeCapstone.gcpOptionalExtension} />
              </div>
            )}

            <div className="grid-2">
              <div className="git-action-group">
                <strong style={{ fontSize: 13.5 }}>Acceptance Criteria</strong>
                <ul className="lesson-bullets">
                  {activeCapstone.acceptanceCriteria.map((item, idx) => (
                    <li key={idx}>
                      <InlineText text={item} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="git-action-group">
                <strong style={{ fontSize: 13.5 }}>Git Workflow Requirements</strong>
                <ul className="lesson-bullets">
                  {activeCapstone.gitRequirements.map((req, idx) => (
                    <li key={idx}>
                      <InlineText text={req} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Weighted 100-Point Rubric */}
          <section className="panel">
            <div className="panel-header">
              <h3 className="panel-title">Weighted Grading Rubric</h3>
              <span className="badge badge-accent">{totalMaxRubric} Points Total</span>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Criterion</th>
                    <th>Weight</th>
                    <th>Expectation</th>
                  </tr>
                </thead>
                <tbody>
                  {activeCapstone.rubric.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.label}</strong>
                        <div className="mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {row.id}
                        </div>
                      </td>
                      <td className="mono">{row.maxScore} pts</td>
                      <td>
                        <InlineText text={row.description} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Collaboration Mode Switcher + 1-Click Prompt Kit */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Collaboration &amp; Grading Workflow</h3>
                <p className="panel-subtitle">
                  Run 100% offline with a local bare-remote simulator, or pair with private GitHub PRs.
                </p>
              </div>
              <div className="mode-switch" role="tablist" aria-label="Collaboration Mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={collabMode === 'local'}
                  className={`mode-btn ${collabMode === 'local' ? 'active' : ''}`}
                  onClick={() => setCollabMode('local')}
                >
                  Mode A: Offline Bare-Remote Sim
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={collabMode === 'github'}
                  className={`mode-btn ${collabMode === 'github' ? 'active' : ''}`}
                  onClick={() => setCollabMode('github')}
                >
                  Mode B: Private GitHub PRs
                </button>
              </div>
            </div>

            {collabMode === 'local' ? (
              <div className="stack">
                <div className="field">
                  <span className="field-label">1. Initialize Local Bare Remote &amp; Worktrees</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{localSimCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(localSimCmd, 'local simulator command')}
                    >
                      Copy Cmd
                    </button>
                  </div>
                </div>
                <div className="field">
                  <span className="field-label">2. Run Deterministic Git Hygiene Audit</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{gitAuditCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(gitAuditCmd, 'git_audit command')}
                    >
                      Copy Audit
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <ol className="lesson-bullets" style={{ paddingLeft: 22 }}>
                {activeCapstone.githubModeSteps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            )}

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleCopyText(activeCapstone.graderPrompt, 'Solo Grader Prompt')}
              >
                Copy Solo Grader Prompt
              </button>
              {activeCapstone.teammatePrompt && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    handleCopyText(activeCapstone.teammatePrompt!, 'AI-Teammate Prompt')
                  }
                >
                  Copy AI-Teammate Prompt
                </button>
              )}
            </div>

            <details className="internals-drawer">
              <summary className="internals-summary">
                <span>Preview Solo Grader Prompt</span>
                <span className="badge">Inspect Prompt</span>
              </summary>
              <div className="internals-body" style={{ paddingTop: 10 }}>
                <pre className="code-block">{activeCapstone.graderPrompt}</pre>
              </div>
            </details>

            {activeCapstone.teammatePrompt && (
              <details className="internals-drawer">
                <summary className="internals-summary">
                  <span>Preview AI-Teammate Role Prompt</span>
                  <span className="badge badge-accent">{formatModeBadge(activeCapstone.mode)}</span>
                </summary>
                <div className="internals-body" style={{ paddingTop: 10 }}>
                  <pre className="code-block">{activeCapstone.teammatePrompt}</pre>
                </div>
              </details>
            )}
          </section>

          {/* Import GRADE_REPORT.json & Rendered Scorecard */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Import GRADE_REPORT.json</h3>
                <p className="panel-subtitle">
                  Paste the <code>GRADE_REPORT.json</code> generated by your Solo Grader agent (after feeding it <code>GIT_AUDIT.json</code> and the prompt above).
                </p>
              </div>
            </div>

            {gradeFeedback && (
              <div
                role={gradeFeedback.kind === 'err' ? 'alert' : 'status'}
                aria-live={gradeFeedback.kind === 'err' ? 'assertive' : 'polite'}
                className={`callout ${
                  gradeFeedback.kind === 'ok'
                    ? 'callout-ok'
                    : gradeFeedback.kind === 'warn'
                      ? 'callout-warn'
                      : 'callout-err'
                }`}
              >
                {gradeFeedback.text}
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="capstone-grade-json">
                GRADE_REPORT.json Payload
              </label>
              <textarea
                id="capstone-grade-json"
                className="input mono"
                rows={5}
                placeholder={`{"capstoneId":"${activeCapstone.id}","mode":"solo","graderAgent":"claude-code","totalScore":92,"maxScore":100,"passed":true,"summary":"...","rubricScores":[...],"gitHygieneNotes":[],"revisionRequests":[],"gradedAt":${Date.now()}}`}
                value={gradeJsonInput}
                onChange={(e) => setGradeJsonInput(e.target.value)}
              />
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-primary"
                disabled={gradeJsonInput.trim().length === 0}
                onClick={handleImportGradeJson}
              >
                Validate &amp; Import Grade Report
              </button>
            </div>

            {activeGrade && (
              <div className="scorecard-panel">
                <div className="scorecard-header">
                  <div className="row-wrap">
                    <span className={`badge ${activeGrade.passed ? 'badge-ok' : 'badge-warn'}`}>
                      {activeGrade.passed ? (
                        <>
                          <CheckIcon size={12} />
                          <span>Pass</span>
                        </>
                      ) : (
                        'Needs Revision'
                      )}
                    </span>
                    <strong style={{ fontSize: 16 }}>
                      Score: {activeGrade.totalScore} / {activeGrade.maxScore}
                    </strong>
                    <span className="badge mono">{activeGrade.mode}</span>
                    <span className="badge">{activeGrade.graderAgent}</span>
                  </div>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Graded {new Date(activeGrade.gradedAt).toLocaleString()}
                  </span>
                </div>

                <p className="scorecard-summary">
                  <InlineText text={activeGrade.summary} />
                </p>

                {activeGrade.rubricScores.length > 0 && (
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Criterion</th>
                          <th>Score</th>
                          <th>Status</th>
                          <th>Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeGrade.rubricScores.map((item) => (
                          <tr key={item.criterionId}>
                            <td>
                              <strong>{item.label}</strong>
                            </td>
                            <td className="mono">
                              {item.score}/{item.maxScore}
                            </td>
                            <td>
                              <span className={`badge ${item.passed ? 'badge-ok' : 'badge-err'}`}>
                                {item.passed ? 'PASS' : 'FAIL'}
                              </span>
                            </td>
                            <td>
                              <InlineText text={item.notes} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeGrade.gitHygieneNotes.length > 0 && (
                  <div className="callout">
                    <strong>Git Hygiene Audit Notes:</strong>
                    <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                      {activeGrade.gitHygieneNotes.map((note, idx) => (
                        <li key={idx}>
                          <InlineText text={note} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeGrade.revisionRequests.length > 0 && (
                  <div className="callout callout-warn">
                    <strong>Revision Requests:</strong>
                    <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                      {activeGrade.revisionRequests.map((req, idx) => (
                        <li key={idx}>
                          <InlineText text={req} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
