import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangleIcon, ArrowLeftIcon, CheckIcon } from './UiIcons';
import { AiStudioTip } from './AiStudioTip';
import { ColabGpuTip } from './ColabGpuTip';
import { InlineText } from './InlineText';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import type { CapstoneDefinition } from '../curriculum/types';
import { getColabLabsForCapstone } from '../curriculum/colabLabsIndex';
import {
  buildOfflineHumanReviewTemplate,
  getCapstoneGradeVerificationStatus,
  parseVerifyReportJson,
  validateCapstoneGradeJson,
  validateCloudAuditJson,
  validatePairedCapstoneSubmission,
} from '../state/progressStore';
import type {
  CapstoneGradeRecord,
  CapstoneVerifyReportSummary,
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

const projectSteps = ['Brief', 'Rubric', 'Workspace', 'Grade'] as const;
const projectNames = [
  'Validator CLI', 'Lakehouse', 'Streaming', 'Concurrency',
  'ML pipeline', 'Serving', 'Hybrid RAG', 'Platform',
];

const FLAGSHIP_MAINTENANCE_META: Record<
  string,
  {
    briefPath: string;
    estimatedHours: string;
    prerequisites: string;
    spoilerSummary: string;
    reproCmd: string;
    packetCmd: string;
  }
> = {
  'cap-01': {
    briefPath: 'capstones/cap-01/MAINTENANCE_BRIEF.md',
    estimatedHours: '2–3 hrs post-v1',
    prerequisites: 'Verified cap-01 baseline + ch-1-2, ch-1-3, ch-1-7',
    spoilerSummary:
      'Retroactive merchant tier change (3 days back) + Finance 1-day restatement with duplicate replays & partial refund; rebuild affected partitions without double counting.',
    reproCmd:
      'python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-01 --preset small --seed 202602 --out /tmp/cap01-v2-data',
    packetCmd:
      'python3 capstones/tools/portfolio_packet.py build-packet --project cap-01 --workspace /tmp/beelzebub-cap-01 --out-dir /tmp/cap01-packet',
  },
  'cap-05': {
    briefPath: 'capstones/cap-05/MAINTENANCE_BRIEF.md',
    estimatedHours: '2–3 hrs post-v1',
    prerequisites: 'Verified cap-04 + cap-05 baseline + ch-4-3, ch-5-2, ch-5-4',
    spoilerSummary:
      'Model update alters a feature contract field and saturates the serving queue; restore dual-schema compatibility, enforce bounded concurrency, and document rollback postmortem.',
    reproCmd:
      'python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-05 --preset small --seed 202605 --out /tmp/cap05-v2-data',
    packetCmd:
      'python3 capstones/tools/portfolio_packet.py build-packet --project cap-05 --workspace /tmp/beelzebub-cap-05 --out-dir /tmp/cap05-packet',
  },
  'cap-06': {
    briefPath: 'capstones/cap-06/MAINTENANCE_BRIEF.md',
    estimatedHours: '2–3 hrs post-v1',
    prerequisites: 'Verified cap-06 baseline + ch-6-3, ch-6-4, ch-6-5',
    spoilerSummary:
      '20% of corpus clauses are superseded and held-out eval adds unanswerable questions; re-index cleanly, enforce citation subsets, and add calibrated abstention.',
    reproCmd:
      'python3 capstones/tools/portfolio_packet.py generate-dataset --project cap-06 --preset small --seed 202606 --out /tmp/cap06-v2-data',
    packetCmd:
      'python3 capstones/tools/portfolio_packet.py build-packet --project cap-06 --workspace /tmp/beelzebub-cap-06 --out-dir /tmp/cap06-packet',
  },
  'cap-07': {
    briefPath: 'capstones/cap-07/MAINTENANCE_BRIEF.md',
    estimatedHours: '2 hrs integration review',
    prerequisites: 'Maintained outputs from cap-01, cap-05, and cap-06',
    spoilerSummary:
      'Integrate maintained lakehouse, serving, and retrieval contracts under a shared failure budget and independently recompute capacity units.',
    reproCmd: 'cat capstones/cap-07/MAINTENANCE_BRIEF.md',
    packetCmd: 'cat capstones/LIFECYCLE_GUIDE.md',
  },
};

export function CapstoneHub({
  capstones,
  acts,
  progress,
  initialCapstoneId,
  onBackToRoadmap,
  onImportGrade,
  onImportPairedCapstone,
  onImportCloudAudit,
}: {
  capstones: readonly CapstoneDefinition[];
  acts: readonly CapstoneActMeta[];
  progress: ProgressSnapshot;
  initialCapstoneId?: string | null;
  onBackToRoadmap: () => void;
  onImportGrade: (grade: CapstoneGradeRecord) => void;
  onImportPairedCapstone?: (
    verifyReport: CapstoneVerifyReportSummary,
    grade: CapstoneGradeRecord,
  ) => void;
  onImportCloudAudit?: (audit: CloudLabAuditRecord) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialCapstoneId && capstones.some((c) => c.id === initialCapstoneId)) {
      return initialCapstoneId;
    }
    return capstones[0]?.id ?? '';
  });
  const [step, setStep] = useState<typeof projectSteps[number]>('Brief');
  const { getTabProps: getStepProps } = useTablistKeyboardNav(projectSteps, step, setStep);
  const [collabMode, setCollabMode] = useState<'local' | 'github' | 'cloud'>('local');
  const [copyToast, setCopyToast] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const [verifyJsonInput, setVerifyJsonInput] = useState<string>('');
  const [gradeJsonInput, setGradeJsonInput] = useState<string>('');
  const [legacyGradeJsonInput, setLegacyGradeJsonInput] = useState<string>('');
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
      setStep('Brief');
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
  const activeVerifyReport = activeCapstone
    ? progress.capstoneVerifyReports?.[activeCapstone.id]
    : undefined;
  const activeGradeHistory = useMemo(
    () =>
      activeCapstone
        ? (progress.capstoneGradeHistory ?? [])
            .filter((entry) => entry.capstoneId === activeCapstone.id)
            .slice()
            .reverse()
        : [],
    [activeCapstone, progress.capstoneGradeHistory],
  );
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

  const resolveTargetCapstoneFromJson = (raw: string): CapstoneDefinition | undefined => {
    const cleaned = raw
      .trim()
      .replace(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i, '$1')
      .trim();
    try {
      const parsedPreview = JSON.parse(cleaned) as unknown;
      if (
        typeof parsedPreview === 'object' &&
        parsedPreview !== null &&
        !Array.isArray(parsedPreview)
      ) {
        const obj = parsedPreview as { capstoneId?: unknown; capstone_id?: unknown };
        const candidate =
          typeof obj.capstoneId === 'string'
            ? obj.capstoneId.trim()
            : typeof obj.capstone_id === 'string'
              ? obj.capstone_id.trim()
              : '';
        if (candidate.length > 0) {
          const matched = capstones.find((c) => c.id === candidate);
          if (!matched) {
            throw new Error(
              `Unknown capstoneId "${candidate}". Expected one of: ${capstones.map((c) => c.id).join(', ')}.`,
            );
          }
          return matched;
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Unknown capstoneId')) {
        throw err;
      }
    }
    return activeCapstone;
  };

  const handleImportPairedSubmission = () => {
    try {
      const targetCapstone =
        resolveTargetCapstoneFromJson(verifyJsonInput) ??
        resolveTargetCapstoneFromJson(gradeJsonInput) ??
        activeCapstone;

      const { verifyReport, gradeRecord } = validatePairedCapstoneSubmission(
        verifyJsonInput,
        gradeJsonInput,
        targetCapstone
          ? {
              id: targetCapstone.id,
              mode: targetCapstone.mode,
              rubric: targetCapstone.rubric,
              passingScore: targetCapstone.passingScore ?? 80,
            }
          : undefined,
      );

      if (onImportPairedCapstone) {
        onImportPairedCapstone(verifyReport, gradeRecord);
      } else {
        onImportGrade(gradeRecord);
      }
      setVerifyJsonInput('');
      setGradeJsonInput('');

      const statusLabel =
        gradeRecord.reviewStatus === 'pending-review'
          ? 'PENDING REVIEW'
          : gradeRecord.passed
            ? 'VERIFIED PASS'
            : 'NEEDS REVISION';

      if (activeCapstone && gradeRecord.capstoneId !== activeCapstone.id && targetCapstone) {
        setSelectedId(targetCapstone.id);
        setGradeFeedback({
          kind: gradeRecord.passed ? 'ok' : 'warn',
          text: `Saved paired ${statusLabel} report for ${targetCapstone.title} (${gradeRecord.totalScore}/${gradeRecord.maxScore}, run ${verifyReport.verificationRunId}). Switched view to ${targetCapstone.id}.`,
        });
        return;
      }

      setGradeFeedback({
        kind: gradeRecord.passed ? 'ok' : 'warn',
        text: `Imported paired ${statusLabel} report (${gradeRecord.totalScore}/${gradeRecord.maxScore}, ceiling ${verifyReport.maxAchievableScore}/${verifyReport.maxScore}, reviewer type: ${gradeRecord.graderType ?? 'ai-assisted'}).`,
      });
    } catch (err) {
      setGradeFeedback({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Failed to validate paired VERIFY_REPORT.json and GRADE_REPORT.json payloads.',
      });
    }
  };

  const handleGenerateHumanTemplate = () => {
    if (!activeCapstone) {
      return;
    }
    let parsedVerify: CapstoneVerifyReportSummary | undefined;
    if (verifyJsonInput.trim().length > 0) {
      try {
        parsedVerify = parseVerifyReportJson(verifyJsonInput);
      } catch (err) {
        setGradeFeedback({
          kind: 'err',
          text:
            err instanceof Error
              ? `Cannot prefill template from VERIFY_REPORT.json: ${err.message}`
              : 'Cannot prefill template from VERIFY_REPORT.json.',
        });
        return;
      }
    }
    const template = buildOfflineHumanReviewTemplate(
      {
        id: activeCapstone.id,
        mode: activeCapstone.mode,
        rubric: activeCapstone.rubric,
        passingScore: activeCapstone.passingScore ?? 80,
      },
      parsedVerify,
    );
    setGradeJsonInput(template);
    setGradeFeedback({
      kind: 'ok',
      text: parsedVerify
        ? `Generated offline human-review template bound to verification run ${parsedVerify.verificationRunId}. Fill scores (<= verifier ceilings) and switch reviewStatus to "reviewed" when done.`
        : 'Generated offline human-review template from rubric. Paste VERIFY_REPORT.json above first to auto-bind digests and score ceilings.',
    });
  };

  const handleImportLegacyStandaloneGrade = () => {
    try {
      const targetCapstone = resolveTargetCapstoneFromJson(legacyGradeJsonInput);
      const parsed = validateCapstoneGradeJson(
        legacyGradeJsonInput,
        targetCapstone
          ? {
              id: targetCapstone.id,
              mode: targetCapstone.mode,
              rubric: targetCapstone.rubric,
              passingScore: targetCapstone.passingScore ?? 80,
            }
          : undefined,
      );
      const legacyRecord: CapstoneGradeRecord = {
        ...parsed,
        graderType: parsed.graderType ?? 'legacy',
        reviewStatus: 'legacy-unverified',
        verifiedByVerifier: false,
      };
      onImportGrade(legacyRecord);
      setLegacyGradeJsonInput('');

      if (activeCapstone && legacyRecord.capstoneId !== activeCapstone.id && targetCapstone) {
        setSelectedId(targetCapstone.id);
      }

      setGradeFeedback({
        kind: 'warn',
        text: `Imported legacy standalone grade (${legacyRecord.totalScore}/${legacyRecord.maxScore}) marked as UNVERIFIED. Pair with VERIFY_REPORT.json to establish verified conformance.`,
      });
    } catch (err) {
      setGradeFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to validate legacy GRADE_REPORT.json payload.',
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
    <div className="stack project-studio">
      <header className="capstone-hub-header">
        <div className="row-wrap">
          <h1 className="chapter-title capstone-hub-title">
            Capstone projects
          </h1>
          <span className="badge badge-accent">
            {
              capstones.filter(
                (cap) =>
                  progress.capstoneGrades[cap.id]?.passed === true &&
                  getCapstoneGradeVerificationStatus(progress.capstoneGrades[cap.id]) === 'verified',
              ).length
            }
            /{capstones.length} verified
            {(() => {
              const legacyPassed = capstones.filter(
                (cap) =>
                  progress.capstoneGrades[cap.id]?.passed === true &&
                  getCapstoneGradeVerificationStatus(progress.capstoneGrades[cap.id]) !== 'verified',
              ).length;
              return legacyPassed > 0 ? ` · ${legacyPassed} legacy` : '';
            })()}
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

      <nav className="project-picker" aria-label="Select a capstone">
        {capstones.map(cap => {
          const act = acts.find(a => a.id === cap.actId);
          const grade = progress.capstoneGrades[cap.id];
          const verificationStatus = grade ? getCapstoneGradeVerificationStatus(grade) : null;
          return (
            <button type="button" key={cap.id} title={cap.title} aria-pressed={cap.id === activeCapstone.id}
              onClick={() => {
                if (cap.id === activeCapstone.id) return;
                setSelectedId(cap.id);
                setStep('Brief');
                setGradeFeedback(null);
                setCloudAuditFeedback(null);
                setCollabMode('local');
              }}>
              <span>Unit {act?.number}</span>
              <strong>{projectNames[act?.number ?? -1] ?? cap.title}</strong>
              {grade && <span className={grade.passed && verificationStatus === 'verified' ? 'project-pass' : 'project-revise'}>
                {verificationStatus === 'pending-review'
                  ? 'Pending'
                  : verificationStatus === 'legacy-unverified'
                    ? (grade.passed ? 'Legacy' : 'Revise')
                    : grade.passed
                      ? 'Verified'
                      : 'Revise'} · {grade.totalScore}/{grade.maxScore}
              </span>}
            </button>
          );
        })}
      </nav>

      <div className="capstone-detail">
        <header className="project-heading">
          <div className="row-wrap">
            <strong>Unit {activeAct?.number}</strong>
            <span>{formatModeBadge(activeCapstone.mode)}</span>
            <span>{activeCapstone.difficulty}</span>
            <span>{activeCapstone.estimatedHours}</span>
          </div>
          <h2>{activeCapstone.title.replace(/^Capstone \d+: /, '').replaceAll('->', '→')}</h2>
          <p><InlineText text={activeCapstone.summary} /></p>
        </header>

        <div className="project-tabs" role="tablist" aria-label="Project stages">
          {projectSteps.map((name, index) =>
            <button type="button" key={name} role="tab" aria-selected={step === name}
              id={`project-tab-${name}`} aria-controls={`project-panel-${name}`}
              {...getStepProps(name)} onClick={() => setStep(name)}>
              <span>{index + 1}</span> {name}
            </button>)}
        </div>

        {step === 'Brief' && (
          <section className="panel" role="tabpanel" aria-labelledby="project-tab-Brief" id="project-panel-Brief">
            <div className="row-wrap">
              <span className="field-label">Project spec</span>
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
                <strong style={{ fontSize: 16 }}>Acceptance criteria</strong>
                <ul className="lesson-bullets">
                  {activeCapstone.acceptanceCriteria.map((item, idx) => (
                    <li key={idx}>
                      <InlineText text={item} />
                    </li>
                  ))}
                </ul>
              </div>
              <div className="git-action-group">
                <strong style={{ fontSize: 16 }}>Git workflow</strong>
                <ul className="lesson-bullets">
                  {activeCapstone.gitRequirements.map((req, idx) => (
                    <li key={idx}>
                      <InlineText text={req} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {(() => {
              const maint = FLAGSHIP_MAINTENANCE_META[activeCapstone.id];
              if (!maint) return null;
              const packetEvidence = (progress.evidenceRecords ?? []).find(
                (r) => r.source === 'portfolio-packet' && r.taskId === `${activeCapstone.id}-lifecycle`,
              );
              const verifiedStatus = activeGrade
                ? getCapstoneGradeVerificationStatus(activeGrade)
                : null;
              const nextStepText =
                verifiedStatus !== 'verified' || !activeGrade?.passed
                  ? 'Finish v1 and import a paired VERIFY_REPORT.json + GRADE_REPORT.json first.'
                  : packetEvidence?.status === 'passed'
                    ? 'Reviewer packet verified. You can update this project anytime without resetting other evidence.'
                    : 'Run the v2 change request, write a failing-then-passing regression test, and export PORTFOLIO_PACKET.json.';
              return (
                <div className="panel stack" style={{ marginTop: 12 }}>
                  <div className="panel-header">
                    <div>
                      <div className="row-wrap">
                        <h3 className="panel-title">Post-Submission Maintenance &amp; Portfolio Packet (D1)</h3>
                        <span className="badge badge-accent">{maint.estimatedHours}</span>
                        {packetEvidence?.status === 'passed' && (
                          <span className="badge badge-ok">
                            <CheckIcon size={12} /> Packet Verified
                          </span>
                        )}
                      </div>
                      <p className="panel-subtitle" style={{ margin: 0 }}>
                        Prerequisites: {maint.prerequisites} · Brief: <code>{maint.briefPath}</code>
                      </p>
                    </div>
                  </div>
                  <div className="row-wrap" style={{ fontSize: 12.5 }}>
                    <span className="badge">
                      Last v1 status:{' '}
                      {activeGrade
                        ? `${verifiedStatus} (${activeGrade.totalScore}/${activeGrade.maxScore})`
                        : 'Not yet submitted'}
                    </span>
                    <span className="badge">
                      Reviewer: {activeGrade?.graderType ?? 'none'}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13 }}>
                    <strong>Next step:</strong> {nextStepText}
                  </p>
                  <details className="internals-drawer">
                    <summary className="internals-summary">
                      <span>Reveal Release v2 Surprise Change Request (Spoiler Disclosure)</span>
                      <span className="badge badge-warn">Post-v1 Twist</span>
                    </summary>
                    <div className="internals-body stack" style={{ paddingTop: 10 }}>
                      <p style={{ margin: 0, fontSize: 13 }}>{maint.spoilerSummary}</p>
                      <div className="cmd-copy-row">
                        <pre className="code-block">{maint.reproCmd}</pre>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyText(maint.reproCmd, 'v2 dataset command')}
                        >
                          Copy
                        </button>
                      </div>
                      <div className="cmd-copy-row">
                        <pre className="code-block">{maint.packetCmd}</pre>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyText(maint.packetCmd, 'reviewer packet command')}
                        >
                          Copy
                        </button>
                      </div>
                    </div>
                  </details>
                </div>
              );
            })()}
          </section>

        )}

        {step === 'Rubric' && (
          <section className="panel" role="tabpanel" aria-labelledby="project-tab-Rubric" id="project-panel-Rubric">
            <div className="panel-header">
              <h3 className="panel-title">How your work is scored</h3>
              <span className="badge badge-accent">Pass mark {activeCapstone.passingScore ?? 80} / {totalMaxRubric}</span>
            </div>
            {activeCapstone.rubric.map(row => {
              const grade = activeGrade?.rubricScores.find(item => item.criterionId === row.id);
              return <article className="project-criterion" key={row.id}>
                <div className="row-wrap">
                  <strong><InlineText text={row.label} /></strong>
                  <span>{grade && `${grade.score} / `}{row.maxScore} points</span>
                </div>
                <div className="project-weight" aria-hidden="true">
                  <div style={{ width: `${100 * row.maxScore / totalMaxRubric}%` }}>
                    {grade && <span style={{ width: `${100 * grade.score / row.maxScore}%` }} />}
                  </div>
                </div>
                <p><InlineText text={row.description} /></p>
                <code>{row.id}</code>
              </article>;
            })}
          </section>
        )}

        {step === 'Workspace' && (
          <section className="panel" role="tabpanel" aria-labelledby="project-tab-Workspace" id="project-panel-Workspace">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Set up your workspace</h3>
                <p className="panel-subtitle">
                  The offline simulation covers all grading requirements. You can also practice with private GitHub pull requests{activeCloudLab && ' or the optional GCP lab'}.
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
                  A · Offline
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
                  B · Private GitHub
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
                    C · Optional GCP ($10/mo)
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

        )}

        {step === 'Grade' && (
          <section className="panel stack" role="tabpanel" aria-labelledby="project-tab-Grade" id="project-panel-Grade">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Paired Verifier &amp; Review Import</h3>
                <p className="panel-subtitle">
                  Pair <code>VERIFY_REPORT.json</code> (from <code>verify_capstone.py</code>) with{' '}
                  <code>GRADE_REPORT.json</code> (offline human review, self-review, or optional AI-assisted review).
                  Provisional pre-verifier skeletons are rejected as final grades.
                </p>
              </div>
            </div>

            <div className="callout">
              <strong>Local Consistency Check Only:</strong> Matching{' '}
              <code>verification_run_id</code>, <code>git_audit_digest</code>, and{' '}
              <code>submission_digest</code> verifies that both reports describe the same local
              submission run. Local digests are a consistency check only and are{' '}
              <strong>not</strong> cryptographic proof of authorship, identity, or tamper resistance.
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
                style={{ whiteSpace: 'pre-line' }}
              >
                {gradeFeedback.text}
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="capstone-verify-json">
                1. VERIFY_REPORT.json Payload (Schema <code>beelzebub.verify_report.v2</code>)
              </label>
              <textarea
                id="capstone-verify-json"
                className="input mono"
                rows={4}
                placeholder={`{"schema_version":"beelzebub.verify_report.v2","rubric_version":"2026.12.v1","capstone_id":"${activeCapstone.id}","mode":"${activeCapstone.mode}","verification_run_id":"vrun-...","verified_passed":true,"conformance_passed":true,...}`}
                value={verifyJsonInput}
                onChange={(e) => setVerifyJsonInput(e.target.value)}
              />
            </div>

            <div className="field">
              <div className="row-wrap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="field-label" htmlFor="capstone-grade-json">
                  2. GRADE_REPORT.json Payload (Human Offline, Self-Review, or Optional AI-Assisted)
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleGenerateHumanTemplate}
                >
                  Generate Offline Human Review Template
                </button>
              </div>
              <textarea
                id="capstone-grade-json"
                className="input mono"
                rows={5}
                placeholder={`{"capstoneId":"${activeCapstone.id}","mode":"${activeCapstone.mode === 'solo' ? 'solo' : 'collab-local'}","graderAgent":"human-reviewer-offline","graderType":"human-offline","reviewStatus":"reviewed","rubricVersion":"2026.12.v1","verificationRunId":"vrun-...","gitAuditDigest":"...","submissionDigest":"sha256:...","totalScore":92,"maxScore":100,"passed":true,...}`}
                value={gradeJsonInput}
                onChange={(e) => setGradeJsonInput(e.target.value)}
              />
            </div>

            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-primary"
                disabled={verifyJsonInput.trim().length === 0 || gradeJsonInput.trim().length === 0}
                onClick={handleImportPairedSubmission}
              >
                Validate &amp; Import Paired Reports
              </button>
            </div>

            <details className="internals-drawer">
              <summary className="internals-summary">
                <span>Legacy Standalone GRADE_REPORT.json Import (Unverified)</span>
                <span className="badge badge-warn">Unverified</span>
              </summary>
              <div className="internals-body stack" style={{ paddingTop: 10 }}>
                <p className="panel-subtitle" style={{ margin: 0 }}>
                  Standalone imports without a matching <code>VERIFY_REPORT.json</code> are retained
                  for compatibility and permanently marked as <strong>Legacy / unverified</strong>.
                  They do not satisfy verified capstone conformance milestones.
                </p>
                <textarea
                  id="capstone-legacy-grade-json"
                  className="input mono"
                  rows={4}
                  aria-label="Legacy standalone GRADE_REPORT.json payload"
                  placeholder={`{"capstoneId":"${activeCapstone.id}","mode":"${activeCapstone.mode === 'solo' ? 'solo' : 'collab-local'}","graderAgent":"claude-code","totalScore":92,"maxScore":100,"passed":true,"summary":"...","rubricScores":[...],"gitHygieneNotes":[],"revisionRequests":[],"gradedAt":${Date.now()}}`}
                  value={legacyGradeJsonInput}
                  onChange={(e) => setLegacyGradeJsonInput(e.target.value)}
                />
                <div className="row-wrap">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={legacyGradeJsonInput.trim().length === 0}
                    onClick={handleImportLegacyStandaloneGrade}
                  >
                    Import Legacy Standalone Grade (Unverified)
                  </button>
                </div>
              </div>
            </details>

            {activeGrade && (() => {
              const verificationStatus = getCapstoneGradeVerificationStatus(activeGrade);
              const graderTypeLabel =
                activeGrade.graderType === 'human-offline'
                  ? 'Human Offline Review'
                  : activeGrade.graderType === 'self-review'
                    ? 'Self-Review'
                    : activeGrade.graderType === 'ai-assisted'
                      ? 'AI-Assisted Review'
                      : 'Legacy Standalone';
              return (
                <div className="scorecard-panel">
                  <div className="scorecard-header">
                    <div className="row-wrap">
                      <span
                        className={`badge ${
                          verificationStatus === 'verified' && activeGrade.passed
                            ? 'badge-ok'
                            : verificationStatus === 'pending-review'
                              ? 'badge-warn'
                              : 'badge-warn'
                        }`}
                      >
                        {verificationStatus === 'pending-review' ? (
                          'Pending Review'
                        ) : activeGrade.passed ? (
                          <>
                            <CheckIcon size={12} />
                            <span>
                              {verificationStatus === 'verified' ? 'Verified Pass' : 'Pass (Unverified)'}
                            </span>
                          </>
                        ) : (
                          'Needs Revision'
                        )}
                      </span>
                      <span
                        className={`badge ${
                          verificationStatus === 'verified' ? 'badge-ok' : 'badge-warn'
                        }`}
                      >
                        {verificationStatus === 'verified'
                          ? 'Paired Verifier Match'
                          : verificationStatus === 'pending-review'
                            ? 'Awaiting Reviewer Sign-Off'
                            : 'Legacy / Unverified Standalone'}
                      </span>
                      <strong style={{ fontSize: 16 }}>
                        Score: {activeGrade.totalScore} / {activeGrade.maxScore}
                      </strong>
                      <span className="badge mono">{activeGrade.mode}</span>
                      <span className="badge">{graderTypeLabel}</span>
                      <span className="badge mono">{activeGrade.graderAgent}</span>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Graded {new Date(activeGrade.gradedAt).toLocaleString()}
                    </span>
                  </div>

                  {activeGrade.graderType === 'ai-assisted' && (
                    <div className="callout" style={{ marginTop: 8 }}>
                      <strong>Provenance Disclosure:</strong> This rubric review was AI-assisted (
                      <code>{activeGrade.graderAgent}</code>). You may substitute or follow up with
                      an offline human review using the same rubric at any time.
                    </div>
                  )}

                  {verificationStatus === 'legacy-unverified' && (
                    <div className="callout callout-warn" style={{ marginTop: 8 }}>
                      <strong>Unverified Legacy Grade:</strong> This grade was imported without a
                      paired <code>VERIFY_REPORT.json</code> conformance report. Re-run{' '}
                      <code>verify_capstone.py</code> and import the matched pair to earn verified
                      capstone credit.
                    </div>
                  )}

                  {(activeGrade.verificationRunId || activeVerifyReport) && (
                    <div className="row-wrap" style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)' }}>
                      {activeGrade.rubricVersion && (
                        <span className="badge mono">rubric: {activeGrade.rubricVersion}</span>
                      )}
                      {activeGrade.verificationRunId && (
                        <span className="badge mono">run: {activeGrade.verificationRunId}</span>
                      )}
                      {activeGrade.submissionDigest && (
                        <span className="badge mono">
                          submission: {activeGrade.submissionDigest.slice(0, 19)}
                        </span>
                      )}
                      {activeGrade.gitAuditDigest && (
                        <span className="badge mono">
                          git: {activeGrade.gitAuditDigest.slice(0, 14)}
                        </span>
                      )}
                      {activeGrade.maxAchievableScore !== undefined && (
                        <span className="badge mono">
                          ceiling: {activeGrade.maxAchievableScore}/{activeGrade.maxScore}
                        </span>
                      )}
                    </div>
                  )}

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
              );
            })()}

            {activeGradeHistory.length > 1 && (
              <details className="internals-drawer">
                <summary className="internals-summary">
                  <span>Submission &amp; Re-Check History ({activeGradeHistory.length} runs)</span>
                  <span className="badge">Chronological Log</span>
                </summary>
                <div className="internals-body table-scroll" style={{ paddingTop: 10 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Outcome</th>
                        <th>Score</th>
                        <th>Provenance</th>
                        <th>Run / Digest</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeGradeHistory.map((entry, idx) => {
                        const status = getCapstoneGradeVerificationStatus(entry);
                        return (
                          <tr key={`${entry.gradedAt}-${idx}`}>
                            <td className="mono" style={{ fontSize: 12 }}>
                              {new Date(entry.gradedAt).toLocaleString()}
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  status === 'verified' && entry.passed ? 'badge-ok' : 'badge-warn'
                                }`}
                              >
                                {status === 'pending-review'
                                  ? 'Pending'
                                  : entry.passed
                                    ? status === 'verified'
                                      ? 'Verified Pass'
                                      : 'Legacy Pass'
                                    : 'Revise'}
                              </span>
                            </td>
                            <td className="mono">
                              {entry.totalScore}/{entry.maxScore}
                            </td>
                            <td>{entry.graderType ?? 'legacy'} ({entry.graderAgent})</td>
                            <td className="mono" style={{ fontSize: 11 }}>
                              {entry.verificationRunId ?? 'standalone'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
