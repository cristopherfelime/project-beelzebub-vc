import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangleIcon, ArrowLeftIcon, CheckIcon } from './UiIcons';
import { AiStudioTip } from './AiStudioTip';
import { ColabGpuTip } from './ColabGpuTip';
import { InlineText } from './InlineText';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import type { CapstoneDefinition } from '../curriculum/types';
import { getColabLabsForCapstone } from '../curriculum/colabLabsIndex';
import { validateCapstoneGradeJson, validateCloudAuditJson } from '../state/progressStore';
import type {
  CapstoneGradeRecord,
  CloudLabAuditRecord,
  ProgressSnapshot,
} from '../types/sandbox';

export interface CapstoneActMeta {
  id: string;
  number: number;
  title: string;
}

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

function buildGitAuditCommand(capstone: CapstoneDefinition): string {
  const repoTarget =
    capstone.mode !== 'solo'
      ? `~/beelzebub-capstones/${capstone.id}/origin.git`
      : capstone.id === 'cap-00'
        ? '/tmp/beelzebub-cap-00'
        : `~/beelzebub-capstones/${capstone.id}`;
  const requireRevert =
    capstone.id === 'cap-05' || capstone.id === 'cap-07' ? ' --require-revert' : '';
  const maxDirectMain = capstone.id === 'cap-04' || capstone.id === 'cap-05' ? 2 : 0;
  const minConvRate =
    capstone.id === 'cap-04' || capstone.id === 'cap-06'
      ? ' --min-conventional-rate 0.90'
      : capstone.id === 'cap-03'
        ? ' --min-conventional-rate 0.85'
        : '';
  return `python3 capstones/tools/git_audit.py ${repoTarget} --json --require-tag${requireRevert}${minConvRate} --max-direct-main ${maxDirectMain} > GIT_AUDIT.json`;
}

export function CapstoneHub({
  capstones,
  acts,
  progress,
  initialCapstoneId,
  onBackToRoadmap,
  onImportGrade,
  onImportCloudAudit,
}: {
  capstones: readonly CapstoneDefinition[];
  acts: readonly CapstoneActMeta[];
  progress: ProgressSnapshot;
  initialCapstoneId?: string | null;
  onBackToRoadmap: () => void;
  onImportGrade: (grade: CapstoneGradeRecord) => void;
  onImportCloudAudit?: (audit: CloudLabAuditRecord) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialCapstoneId && capstones.some((c) => c.id === initialCapstoneId)) {
      return initialCapstoneId;
    }
    return capstones[0]?.id ?? '';
  });
  const [collabMode, setCollabMode] = useState<'local' | 'github' | 'cloud'>('local');
  const [copyToast, setCopyToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [gradeJsonInput, setGradeJsonInput] = useState<string>('');
  const [gradeFeedback, setGradeFeedback] = useState<{
    kind: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);
  const [cloudAuditInput, setCloudAuditInput] = useState<string>('');
  const [cloudAuditFeedback, setCloudAuditFeedback] = useState<{
    kind: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);
  const [localCloudAudits, setLocalCloudAudits] = useState<Record<string, CloudLabAuditRecord>>({});

  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialCapstoneId && capstones.some((c) => c.id === initialCapstoneId)) {
      setSelectedId(initialCapstoneId);
      setGradeFeedback(null);
      setCloudAuditFeedback(null);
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

  useEffect(() => {
    if (collabMode === 'cloud' && !activeCapstone?.cloudLabMode) {
      setCollabMode('local');
    }
  }, [collabMode, activeCapstone]);

  const activeAct = useMemo(
    () => (activeCapstone ? acts.find((a) => a.id === activeCapstone.actId) : undefined),
    [acts, activeCapstone],
  );

  const activeGrade = activeCapstone ? progress.capstoneGrades[activeCapstone.id] : undefined;
  const activeCloudLab = activeCapstone?.cloudLabMode;
  const colabCompanionLabs = useMemo(
    () => (activeCapstone ? getColabLabsForCapstone(activeCapstone.id) : []),
    [activeCapstone],
  );
  const activeCloudAudit = activeCloudLab
    ? progress.cloudLabAudits?.[activeCloudLab.labId] ?? localCloudAudits[activeCloudLab.labId]
    : undefined;

  const effectiveCollabMode: 'local' | 'github' | 'cloud' =
    collabMode === 'cloud' && !activeCloudLab ? 'local' : collabMode;

  const collabModeTabs = useMemo<readonly ('local' | 'github' | 'cloud')[]>(
    () => (activeCloudLab ? ['local', 'github', 'cloud'] : ['local', 'github']),
    [activeCloudLab],
  );
  const { getTabProps: getCollabTabProps } = useTablistKeyboardNav(
    collabModeTabs,
    effectiveCollabMode,
    setCollabMode,
  );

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
      const cleaned = gradeJsonInput
        .trim()
        .replace(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i, '$1')
        .trim();

      let targetCapstone = activeCapstone;
      try {
        const parsedPreview = JSON.parse(cleaned) as unknown;
        if (
          typeof parsedPreview === 'object' &&
          parsedPreview !== null &&
          !Array.isArray(parsedPreview) &&
          typeof (parsedPreview as { capstoneId?: unknown }).capstoneId === 'string'
        ) {
          const parsedId = (parsedPreview as { capstoneId: string }).capstoneId.trim();
          if (parsedId.length > 0) {
            const matched = capstones.find((c) => c.id === parsedId);
            if (!matched) {
              throw new Error(
                `Unknown capstoneId "${parsedId}". Expected one of: ${capstones.map((c) => c.id).join(', ')}.`,
              );
            }
            targetCapstone = matched;
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message.startsWith('Unknown capstoneId')) {
          throw err;
        }
        // Let validateCapstoneGradeJson emit canonical parse/schema errors below.
      }

      const grade = validateCapstoneGradeJson(
        gradeJsonInput,
        targetCapstone
          ? {
              id: targetCapstone.id,
              rubric: targetCapstone.rubric,
              passingScore: targetCapstone.passingScore ?? 80,
            }
          : undefined,
      );
      onImportGrade(grade);
      setGradeJsonInput('');

      if (activeCapstone && grade.capstoneId !== activeCapstone.id && targetCapstone) {
        setSelectedId(targetCapstone.id);
        setGradeFeedback({
          kind: 'ok',
          text: `Saved grade for ${targetCapstone.title} (${grade.totalScore}/${grade.maxScore}). Switched view to ${targetCapstone.id}.`,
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

  const handleImportCloudAuditJson = () => {
    if (!activeCloudLab) {
      return;
    }
    try {
      const audit = validateCloudAuditJson(cloudAuditInput, activeCloudLab.labId);
      setLocalCloudAudits((prev) => ({
        ...prev,
        [audit.labId]: audit,
      }));
      onImportCloudAudit?.(audit);
      setCloudAuditInput('');

      if (audit.zeroBillableIdle && audit.violationsCount === 0) {
        setCloudAuditFeedback({
          kind: 'ok',
          text: `Verified Zero Billable Idle for ${audit.labId} (project ${audit.projectId}, digest ${audit.auditDigest.slice(0, 12)}).`,
        });
      } else {
        setCloudAuditFeedback({
          kind: 'warn',
          text: `Audit imported with ${audit.violationsCount} billing/idle violation(s) on ${audit.projectId}. Run teardownCmd and re-audit.`,
        });
      }
    } catch (err) {
      setCloudAuditFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to validate CLOUD_AUDIT.json payload.',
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
  const gitAuditCmd = buildGitAuditCommand(activeCapstone);
  const verifierCmd =
    activeCapstone.verifierCmd ??
    `python3 capstones/tools/verify_capstone.py --capstone ${activeCapstone.id} --repo /tmp/beelzebub-${activeCapstone.id} --json > VERIFY_REPORT.json`;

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
          <div
            role="group"
            aria-label="Select Capstone Mission"
            style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
          >
            {capstones.map((cap) => {
              const act = acts.find((a) => a.id === cap.actId);
              const grade = progress.capstoneGrades[cap.id];
              const isSelected = cap.id === activeCapstone.id;

              return (
                <button
                  key={cap.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`capstone-rail-btn ${isSelected ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedId(cap.id);
                    setGradeFeedback(null);
                    setCloudAuditFeedback(null);
                    if (!cap.cloudLabMode && collabMode === 'cloud') {
                      setCollabMode('local');
                    }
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
          </div>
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
            <p className="panel-subtitle" style={{ marginTop: 0 }}>
              Local fixture datasets and incident artifacts live in{' '}
              <code className="inline-code">capstones/datasets/</code> and{' '}
              <code className="inline-code">incidents/</code>.
            </p>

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
                        <strong>
                          <InlineText text={row.label} />
                        </strong>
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
                  Base 100-pt grading stays 100% offline via bare-remote simulation; pair with
                  private GitHub PRs or opt into bounded $10/mo live GCP deployment.
                </p>
              </div>
              <div className="mode-switch" role="tablist" aria-label="Collaboration Mode">
                <button
                  id="capstone-mode-tab-local"
                  type="button"
                  role="tab"
                  aria-selected={effectiveCollabMode === 'local'}
                  aria-controls="capstone-mode-panel-local"
                  className={`mode-btn ${effectiveCollabMode === 'local' ? 'active' : ''}`}
                  onClick={() => setCollabMode('local')}
                  {...getCollabTabProps('local')}
                >
                  Mode A: Offline Bare-Remote Sim
                </button>
                <button
                  id="capstone-mode-tab-github"
                  type="button"
                  role="tab"
                  aria-selected={effectiveCollabMode === 'github'}
                  aria-controls="capstone-mode-panel-github"
                  className={`mode-btn ${effectiveCollabMode === 'github' ? 'active' : ''}`}
                  onClick={() => setCollabMode('github')}
                  {...getCollabTabProps('github')}
                >
                  Mode B: Private GitHub PRs
                </button>
                {activeCloudLab && (
                  <button
                    id="capstone-mode-tab-cloud"
                    type="button"
                    role="tab"
                    aria-selected={effectiveCollabMode === 'cloud'}
                    aria-controls="capstone-mode-panel-cloud"
                    className={`mode-btn ${effectiveCollabMode === 'cloud' ? 'active' : ''}`}
                    onClick={() => setCollabMode('cloud')}
                    {...getCollabTabProps('cloud')}
                  >
                    Mode C: Live GCP ($10/mo Optional)
                  </button>
                )}
              </div>
            </div>

            {effectiveCollabMode === 'local' ? (
              <div
                id="capstone-mode-panel-local"
                role="tabpanel"
                aria-labelledby="capstone-mode-tab-local"
                className="stack"
              >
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
                <div className="field">
                  <span className="field-label">3. Run Deterministic Capstone Verifier</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{verifierCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(verifierCmd, 'verifier command')}
                    >
                      Copy Verifier
                    </button>
                  </div>
                </div>
              </div>
            ) : effectiveCollabMode === 'github' ? (
              <div
                id="capstone-mode-panel-github"
                role="tabpanel"
                aria-labelledby="capstone-mode-tab-github"
              >
                <ol className="lesson-bullets" style={{ paddingLeft: 22 }}>
                  {activeCapstone.githubModeSteps.map((step, idx) => (
                    <li key={idx}>
                      <InlineText text={step} />
                    </li>
                  ))}
                </ol>
              </div>
            ) : activeCloudLab ? (
              <div
                id="capstone-mode-panel-cloud"
                role="tabpanel"
                aria-labelledby="capstone-mode-tab-cloud"
                className="stack"
              >
                <div className="callout">
                  <strong>Optional Live GCP Track:</strong> Base 100-pt capstone grading stays 100%
                  offline in Mode A. Run Mode C only when verifying live cloud deployment inside{' '}
                  <code>$10/mo GDP</code> or <code>$300 Trial</code> $0-idle limits.
                </div>

                <div className="stack" style={{ gap: 6 }}>
                  <div className="row-wrap">
                    <strong style={{ fontSize: 14.5 }}>{activeCloudLab.title}</strong>
                    <span className="badge badge-accent">{activeCloudLab.estMonthlyUsd}</span>
                    <span className="badge mono">{activeCloudLab.labId}</span>
                  </div>
                  <div className="row-wrap">
                    <span className="field-label">Terraform / Lab Path:</span>
                    <code className="inline-path-code">{activeCloudLab.labPath}</code>
                  </div>
                </div>

                {activeCloudLab.guardrails.length > 0 && (
                  <div className="callout callout-warn">
                    <strong>Cost &amp; IAM Guardrails:</strong>
                    <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                      {activeCloudLab.guardrails.map((rule, idx) => (
                        <li key={idx}>
                          <InlineText text={rule} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="field">
                  <span className="field-label">1. Deploy Bounded Cloud Lab</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{activeCloudLab.deployCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(activeCloudLab.deployCmd, 'deploy command')}
                    >
                      Copy Deploy
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">2. Generate Signed CLOUD_AUDIT.json</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{activeCloudLab.auditCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(activeCloudLab.auditCmd, 'cloud audit command')}
                    >
                      Copy Audit
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="field-label">3. Teardown to $0 Billable Idle</span>
                  <div className="cmd-copy-row">
                    <pre className="code-block">{activeCloudLab.teardownCmd}</pre>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleCopyText(activeCloudLab.teardownCmd, 'teardown command')}
                    >
                      Copy Teardown
                    </button>
                  </div>
                </div>

                {activeCloudAudit && (
                  <div
                    className={`callout ${
                      activeCloudAudit.zeroBillableIdle && activeCloudAudit.violationsCount === 0
                        ? 'callout-ok'
                        : 'callout-err'
                    }`}
                  >
                    <div className="row-wrap">
                      {activeCloudAudit.zeroBillableIdle &&
                      activeCloudAudit.violationsCount === 0 ? (
                        <span className="badge badge-ok">
                          <CheckIcon size={12} />
                          <span>Zero Billable Idle</span>
                        </span>
                      ) : (
                        <span className="badge badge-err">
                          <AlertTriangleIcon size={12} />
                          <span>
                            Audit Violation ({activeCloudAudit.violationsCount} issue(s))
                          </span>
                        </span>
                      )}
                      <span className="badge mono">project: {activeCloudAudit.projectId}</span>
                      <span className="badge mono">
                        digest: {activeCloudAudit.auditDigest.slice(0, 14)}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        Audited {new Date(activeCloudAudit.auditedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}

                {cloudAuditFeedback && (
                  <div
                    role={cloudAuditFeedback.kind === 'err' ? 'alert' : 'status'}
                    aria-live={cloudAuditFeedback.kind === 'err' ? 'assertive' : 'polite'}
                    className={`callout ${
                      cloudAuditFeedback.kind === 'ok'
                        ? 'callout-ok'
                        : cloudAuditFeedback.kind === 'warn'
                          ? 'callout-warn'
                          : 'callout-err'
                    }`}
                  >
                    {cloudAuditFeedback.text}
                  </div>
                )}

                <div className="field">
                  <label className="field-label" htmlFor="capstone-cloud-audit-json">
                    Import CLOUD_AUDIT.json ({activeCloudLab.labId})
                  </label>
                  <textarea
                    id="capstone-cloud-audit-json"
                    className="input mono"
                    rows={4}
                    placeholder={`{"labId":"${activeCloudLab.labId}","projectId":"my-gcp-project","zeroBillableIdle":true,"violationsCount":0,"auditDigest":"sha256-...","auditedAt":${Date.now()}}`}
                    value={cloudAuditInput}
                    onChange={(e) => setCloudAuditInput(e.target.value)}
                  />
                </div>

                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={cloudAuditInput.trim().length === 0}
                    onClick={handleImportCloudAuditJson}
                  >
                    Validate &amp; Import CLOUD_AUDIT.json
                  </button>
                </div>
              </div>
            ) : null}

            {colabCompanionLabs.length > 0 && (
              <ColabGpuTip
                key={`colab-capstone-${activeCapstone.id}`}
                title={`Tier-2B Colab GPU Burst Companion (${activeCapstone.id.toUpperCase()} — ${colabCompanionLabs[0].title})`}
                gpuBadge={colabCompanionLabs[0].gpuBadge}
                why={colabCompanionLabs[0].why}
                guardrail={colabCompanionLabs[0].guardrail}
                offlineNote="Core offline capstone verification (verify_capstone.py, git_audit.py, and rubric grading) remains 100% GPU-free and offline."
                notebookPath={colabCompanionLabs[0].notebookPath}
                secondaryNotebookPaths={
                  colabCompanionLabs.length > 1
                    ? colabCompanionLabs.slice(1).map((lab) => lab.notebookPath)
                    : undefined
                }
                snippet={colabCompanionLabs[0].quickLaunchSnippet}
              />
            )}

            <AiStudioTip
              title={`Free Solo Grader & Pre-Merge PR Review (${activeCapstone.id.toUpperCase()})`}
              why="Google AI Studio already sees every capstone spec, GRADING_RUBRIC.json, GRADER_PROMPT.md, and TEAMMATE_PROMPT.md in your repo. Run git_audit.py and verify_capstone.py locally in WSL2, then paste the JSON outputs and git diff into AI Studio to generate GRADE_REPORT.json or review Mode B PRs at zero Antigravity quota cost."
              guardrail="Always execute git_audit.py, verify_capstone.py, pytest/docker compose, and optional cloud_audit.py locally in WSL2 (plus teardown_lab.sh in Mode C) — never ask AI Studio to guess test or audit outputs without pasting the actual terminal JSON."
              prompt={`Grade my ${activeCapstone.id} ("${activeCapstone.title}") submission strictly against ${activeCapstone.specPath ?? `capstones/${activeCapstone.id}/SPEC.md`}, capstones/${activeCapstone.id}/GRADING_RUBRIC.json, and capstones/${activeCapstone.id}/GRADER_PROMPT.md.\n\n1) Below are my real local outputs from:\n   ${gitAuditCmd}\n   ${verifierCmd}\n2) Below is my git diff / file tree summary.\nReturn ONLY valid JSON matching CapstoneGradeRecord (GRADE_REPORT.json) with honest rubric scores and actionable revisionRequests, OR review this PR diff for bugs before I merge on GitHub.\n\n[Paste GIT_AUDIT.json, VERIFY_REPORT.json, and git diff here]`}
            />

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
