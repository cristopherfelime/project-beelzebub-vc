import { practiceLabel } from '../curriculum/simTargets';
import { AcademyIcon, Summit, lessonTitle, unitIcons } from './AcademyArt';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
} from './UiIcons';
import { AiStudioTip } from './AiStudioTip';
import { ColabGpuTip } from './ColabGpuTip';
import { InlineText } from './InlineText';
import type {
  CapstoneDefinition,
  ChapterDefinition,
  ProfessionTag,
} from '../curriculum/types';
import { COLAB_LABS } from '../curriculum/colabLabsIndex';
import { deriveSkillsDemonstrated } from '../engines/evidenceEngine';
import { ROLE_TRACK_LIST, resolveRoleTrackChapters } from '../engines/interviewEngine';
import { parseLocalEvidenceReportJson } from '../state/progressStore';
import type { EvidenceRecord, ProgressSnapshot, RoleTrackId, TrackId } from '../types/sandbox';

export interface RoadmapChapterSummary {
  id: string;
  actId: string;
  number: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  professions: readonly ProfessionTag[];
  unlocksFlashcardIds: readonly string[];
  relatedDrillIds: readonly string[];
  roleCoreTracks?: readonly Exclude<RoleTrackId, 'full-staff'>[];
  relatedExercisePath?: string;
  relatedIncidentPaths?: readonly string[];
  relatedDsaKatas?: readonly string[];
  relatedLabTrack?: TrackId;
  relatedLabTab?: string;
  painFirst?: { headline: string; scenario?: string; failureCost?: string };
  sections?: readonly unknown[];
  visuals?: readonly unknown[];
  quiz?: readonly unknown[];
  sectionCount?: number;
  visualCount?: number;
  quizCount?: number;
}

export interface RoadmapActSummary {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  accent: string;
  professions: readonly ProfessionTag[];
  summary: string;
  prerequisites: readonly string[];
  capstoneId: string;
  chapters: readonly RoadmapChapterSummary[];
}

export interface RoadmapCapstoneSummary {
  id: string;
  actId: string;
  title: string;
  mode: CapstoneDefinition['mode'];
  difficulty: CapstoneDefinition['difficulty'];
  estimatedHours: string;
  summary: string;
  cloudLabMode?: { labId: string; estMonthlyUsd?: string };
}

type ProfessionFilter = 'all' | ProfessionTag;
type RoadmapLayout = 'path' | 'grid';

const PROFESSION_FILTERS: { id: ProfessionFilter; label: string }[] = [
  { id: 'all', label: 'All Tracks' },
  { id: 'foundations', label: 'Foundations' },
  { id: 'git', label: 'Git & Collab' },
  { id: 'de', label: 'Data Eng' },
  { id: 'gcp', label: 'GCP & Cloud' },
  { id: 'k8s', label: 'Kubernetes' },
  { id: 'systems', label: 'Systems' },
  { id: 'mlops', label: 'MLOps' },
  { id: 'genai', label: 'GenAI' },
];

const PROFESSION_LABELS: Record<ProfessionTag, string> = {
  foundations: 'Foundations',
  git: 'Git',
  de: 'DE',
  gcp: 'GCP',
  k8s: 'K8s',
  systems: 'Systems',
  mlops: 'MLOps',
  genai: 'GenAI',
};

const ROLE_TRACK_SHORT_LABELS: Record<RoleTrackId, string> = {
  'full-staff': 'Full Staff',
  'data-engineer': 'Data Engineer',
  mlops: 'MLOps',
  'applied-genai': 'Applied GenAI',
  'platform-sre': 'Cloud & Platform SRE',
};

// S-curve horizontal offsets (in px from stage center) for a clean Duolingo-style winding path.
const PATH_OFFSETS = [0, 20, 34, 20, 0, -10, 0, 20];
const STAGE_CENTER_X = 40;

function formatCountLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatCapstoneModeBadge(mode: CapstoneDefinition['mode']): string {
  switch (mode) {
    case 'solo':
      return 'Solo';
    case 'collab-1':
      return '1 AI Teammate';
    case 'collab-2':
      return '2 AI Teammates';
  }
}

function NodeGlyph({
  kind,
  profession,
}: {
  kind: 'completed' | 'current' | 'upcoming' | 'capstone';
  profession?: ProfessionTag;
}) {
  if (kind === 'completed') {
    return (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 12.5L9.5 17L19 7.5"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'capstone') {
    return (
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7 4H17V10C17 12.76 14.76 15 12 15C9.24 15 7 12.76 7 10V4Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M7 6H4.5C4.5 9.2 5.5 11 7 11M17 6H19.5C19.5 9.2 18.5 11 17 11M12 15V19M8.5 19H15.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === 'current') {
    return (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 3.2L14.7 8.8L20.8 9.6L16.3 13.9L17.4 20L12 17.1L6.6 20L7.7 13.9L3.2 9.6L9.3 8.8L12 3.2Z" />
      </svg>
    );
  }
  if (profession === 'git' || profession === 'systems') {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M8 7L4 12L8 17M16 7L20 12L16 17M13.5 5L10.5 19"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (profession === 'gcp' || profession === 'k8s') {
    return (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M7.5 18H17.2C19.3 18 21 16.4 21 14.3C21 12.4 19.5 10.8 17.6 10.6C16.9 7.9 14.5 6 11.7 6C8.4 6 5.8 8.6 5.8 11.9C4.2 12.3 3 13.7 3 15.4C3 16.9 4.2 18 5.8 18H7.5Z"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.5 6.5C4.5 5.4 5.4 4.5 6.5 4.5H11.5V19H6.5C5.4 19 4.5 18.1 4.5 17V6.5ZM19.5 6.5C19.5 5.4 18.6 4.5 17.5 4.5H12.5V19H17.5C18.6 19 19.5 18.1 19.5 17V6.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RoadmapView({
  acts,
  capstones,
  progress,
  onOpenChapter,
  onOpenCapstone,
  onOpenSandbox,
  activeRoleTrack,
  onChangeRoleTrack,
  onOpenDiagnostic,
  onOpenInterviewCrucible,
  onOpenGraduationExam,
  onImportEvidenceRecords,
  onOpenProgressExport,
  onOpenSupplemental,
}: {
  acts: readonly RoadmapActSummary[];
  capstones: readonly RoadmapCapstoneSummary[];
  progress: ProgressSnapshot;
  onOpenChapter: (chapterId: string) => void;
  onOpenCapstone: (capstoneId: string) => void;
  onOpenSandbox: (track: TrackId, target?: { tab?: string }) => void;
  activeRoleTrack?: RoleTrackId;
  onChangeRoleTrack?: (track: RoleTrackId) => void;
  onOpenDiagnostic?: () => void;
  onOpenInterviewCrucible?: () => void;
  onOpenGraduationExam?: () => void;
  onImportEvidenceRecords?: (records: readonly EvidenceRecord[]) => void;
  onOpenProgressExport?: () => void;
  onOpenSupplemental?: (lessonId?: string) => void;
}) {
  const [professionFilter, setProfessionFilter] = useState<ProfessionFilter>('all');
  const [layoutMode, setLayoutMode] = useState<RoadmapLayout>('path');
  const [toolsOpen, setToolsOpen] = useState(false);
  const [skillsOpen, setSkillsOpen] = useState<boolean>(
    () =>
      progress.completedChapters.length > 0 ||
      (progress.evidenceRecords?.length ?? 0) > 0 ||
      Object.keys(progress.capstoneGrades).length > 0 ||
      Boolean(progress.activeGraduationExam),
  );
  const [evidenceInput, setEvidenceInput] = useState<string>('');
  const [evidenceFeedback, setEvidenceFeedback] = useState<{
    kind: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedCapstoneId, setSelectedCapstoneId] = useState<string | null>(null);
  const [openGuidebookActId, setOpenGuidebookActId] = useState<string | null>(null);
  const [internalRoleTrack, setInternalRoleTrack] = useState<RoleTrackId>(
    activeRoleTrack ?? progress.activeRoleTrack ?? 'full-staff',
  );
  const [coreOnly, setCoreOnly] = useState<boolean>(false);

  const effectiveRoleTrack: RoleTrackId = activeRoleTrack ?? internalRoleTrack;
  const isSpecializedRole = effectiveRoleTrack !== 'full-staff';

  const handleSelectRoleTrack = (track: RoleTrackId) => {
    setInternalRoleTrack(track);
    if (track === 'full-staff') {
      setCoreOnly(false);
    }
    onChangeRoleTrack?.(track);
  };

  useEffect(() => {
    if (!selectedChapterId && !selectedCapstoneId) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedChapterId(null);
        setSelectedCapstoneId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedChapterId, selectedCapstoneId]);

  const completedChapterSet = useMemo(
    () => new Set(progress.completedChapters),
    [progress.completedChapters],
  );

  const diagnosticRecommendedSet = useMemo(
    () => new Set(progress.diagnosticResult?.recommendedChapters ?? []),
    [progress.diagnosticResult],
  );

  const allChapters = useMemo(() => acts.flatMap((act) => act.chapters), [acts]);
  const completedChaptersCount = allChapters.filter((ch) => completedChapterSet.has(ch.id)).length;

  const roleCoreChapterIdSet = useMemo(() => {
    const resolved = resolveRoleTrackChapters(
      effectiveRoleTrack,
      allChapters as unknown as readonly ChapterDefinition[],
    );
    return new Set(resolved.map((ch) => ch.id));
  }, [effectiveRoleTrack, allChapters]);

  const activeRoleMeta = useMemo(
    () => ROLE_TRACK_LIST.find((track) => track.id === effectiveRoleTrack) ?? ROLE_TRACK_LIST[0],
    [effectiveRoleTrack],
  );

  const roleCoreCompletedCount = useMemo(() => {
    let count = 0;
    for (const ch of allChapters) {
      if (roleCoreChapterIdSet.has(ch.id) && completedChapterSet.has(ch.id)) {
        count += 1;
      }
    }
    return count;
  }, [allChapters, roleCoreChapterIdSet, completedChapterSet]);

  const nextActiveChapter = useMemo(() => {
    const scope = isSpecializedRole
      ? allChapters.filter((ch) => roleCoreChapterIdSet.has(ch.id))
      : allChapters;
    const pool = scope.length > 0 ? scope : allChapters;
    return pool.find((ch) => !completedChapterSet.has(ch.id)) ?? pool[0];
  }, [allChapters, completedChapterSet, isSpecializedRole, roleCoreChapterIdSet]);

  const resumeChapter = useMemo(() => {
    if (progress.lastChapterId) {
      const matched = allChapters.find((ch) => ch.id === progress.lastChapterId);
      if (matched && !completedChapterSet.has(matched.id) && roleCoreChapterIdSet.has(matched.id)) {
        return matched;
      }
    }
    return nextActiveChapter;
  }, [allChapters, nextActiveChapter, progress.lastChapterId, completedChapterSet, roleCoreChapterIdSet]);

  const resumeAct = useMemo(
    () => (resumeChapter ? acts.find((act) => act.id === resumeChapter.actId) : undefined),
    [acts, resumeChapter],
  );

  const filteredActs = useMemo(() => {
    return acts
      .map((act) => {
        let baseChapters = act.chapters;
        if (professionFilter !== 'all') {
          const matching = act.chapters.filter((ch) => ch.professions.includes(professionFilter));
          if (matching.length > 0) {
            baseChapters = matching;
          } else if (!act.professions.includes(professionFilter)) {
            return null;
          }
        }
        const visibleChapters =
          coreOnly && isSpecializedRole
            ? baseChapters.filter((ch) => roleCoreChapterIdSet.has(ch.id))
            : baseChapters;
        if (visibleChapters.length === 0) {
          return null;
        }
        return { act, visibleChapters };
      })
      .filter(
        (
          entry,
        ): entry is { act: RoadmapActSummary; visibleChapters: readonly RoadmapChapterSummary[] } =>
          entry !== null,
      );
  }, [acts, professionFilter, coreOnly, isSpecializedRole, roleCoreChapterIdSet]);

  const activeFilterLabel =
    PROFESSION_FILTERS.find((item) => item.id === professionFilter)?.label ?? 'All Tracks';

  const diagnosticSummaryPct =
    progress.diagnosticResult && progress.diagnosticResult.totalQuestions > 0
      ? Math.round(
          (progress.diagnosticResult.totalCorrect / progress.diagnosticResult.totalQuestions) * 100,
        )
      : null;

  const skillsReport = useMemo(
    () => deriveSkillsDemonstrated(progress, effectiveRoleTrack),
    [progress, effectiveRoleTrack],
  );

  const handleImportEvidenceJson = () => {
    try {
      const records = parseLocalEvidenceReportJson(evidenceInput, effectiveRoleTrack);
      onImportEvidenceRecords?.(records);
      setEvidenceInput('');
      setEvidenceFeedback({
        kind: 'ok',
        text: `Imported ${records.length} validated evidence record${records.length === 1 ? '' : 's'} (${records.map((r) => `${r.taskId}:${r.status}`).join(', ')}).`,
      });
    } catch (err) {
      setEvidenceFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to parse local evidence report JSON.',
      });
    }
  };

  const handleRunNextSkillAction = () => {
    const action = skillsReport.nextAction;
    if (action.kind === 'chapter' && action.targetId) {
      onOpenChapter(action.targetId);
    } else if (action.kind === 'lab' && action.targetId) {
      onOpenSandbox(action.targetId as TrackId, { tab: action.labTab });
    } else if (action.kind === 'capstone' && action.targetId) {
      onOpenCapstone(action.targetId);
    } else if (action.kind === 'exam') {
      onOpenGraduationExam?.();
    } else {
      setSkillsOpen(true);
    }
  };

  return (
    <div className="roadmap">
      <header className="roadmap-heading">
        <h1>Learning roadmap</h1>
        <div className="row-wrap">
          <select className="map-select" aria-label="Career track" title={activeRoleMeta.subtitle}
            value={effectiveRoleTrack} onChange={(e) => handleSelectRoleTrack(e.target.value as RoleTrackId)}>
            {ROLE_TRACK_LIST.map(track => <option key={track.id} value={track.id}>
              {ROLE_TRACK_SHORT_LABELS[track.id]} track
            </option>)}
          </select>
          <button type="button" className="btn btn-secondary" aria-expanded={toolsOpen}
            aria-controls="study-tools" onClick={() => setToolsOpen(!toolsOpen)}>
            <AcademyIcon name="book" /> Resources <ChevronDownIcon />
          </button>
        </div>
      </header>
      <div id="study-tools" hidden={!toolsOpen}>
        <div className="stack">
          <div className="row-wrap">
            {onOpenDiagnostic && <button className="btn btn-secondary" onClick={onOpenDiagnostic}>Diagnostic exam · 15 min</button>}
            {onOpenInterviewCrucible && <button className="btn btn-secondary" onClick={onOpenInterviewCrucible}>Mock interview · 30 min</button>}
            {onOpenGraduationExam && (
              <button className="btn btn-secondary" onClick={onOpenGraduationExam}>
                {progress.activeGraduationExam ? 'Resume graduation exam' : 'Graduation exam · 5 sections'}
              </button>
            )}
            {onOpenSupplemental && (
              <button
                className="btn btn-secondary"
                onClick={() => onOpenSupplemental(progress.lastSupplementalLessonId)}
              >
                {progress.lastSupplementalLessonId
                  ? 'Resume Analytics & Math practice'
                  : 'Analytics, Math & Local Labs (C1–C3)'}
              </button>
            )}
            {diagnosticSummaryPct !== null && <span>Last diagnostic {diagnosticSummaryPct}% · {diagnosticRecommendedSet.size} recommended chapters</span>}
          </div>
          <AiStudioTip
            title="Mock Interview Coach, Weak-Topic Tutor & Plan-Before-Edit Architecture"
            why="Because your Beelzebub repository is imported in Google AI Studio, offload long Socratic Q&A, study coaching, and multi-file design planning there so Antigravity quota stays free for actual WSL2 edits and test runs."
            guardrail="Use Google AI Studio to study, drill weak chapters, or write a concrete file-by-file spec (respecting AGENTS.md invariants); switch back to Antigravity when you want code edited or verified in WSL2."
            prompt={`I imported Beelzebub v3 into Google AI Studio. Focus track: "${activeRoleMeta.title}".${
              progress.diagnosticResult &&
              progress.diagnosticResult.recommendedChapters.length > 0
                ? ` Weak chapters from my Diagnostic Exam: ${progress.diagnosticResult.recommendedChapters.join(', ')}.`
                : ''
            }\n\nHelp me with either:\n1) A 15-minute Socratic verbal drill across my weak chapters (give one production failure scenario or pushback question at a time, wait for my answer, then critique).\n2) Or planning a clean Beelzebub enhancement following AGENTS.md invariants (100% offline Tier-1, pure src/engines/, theme.css tokens) as a concise spec for Antigravity to implement in WSL2.`}
          />

          {(effectiveRoleTrack === 'mlops' ||
            effectiveRoleTrack === 'applied-genai' ||
            effectiveRoleTrack === 'full-staff') &&
            COLAB_LABS.length > 0 && (
              <ColabGpuTip
                title="Tier-2B Colab GPU Burst Pack (5 Optional CUDA Labs — colab-01 to colab-05)"
                gpuBadge="Colab L4 (~1.6 CU/hr) | 200 CUs/mo AI Pro"
                why="Use the 200 Compute Units/month included in Google AI Pro (90-day FIFO rollover, $0 extra GCP spend) to run real CUDA benchmarks on NVIDIA L4 (22.5 GB VRAM at ~1.6 CU/hr default) or A100 (40/80 GB VRAM) across GBDT/SHAP/ONNX (colab-01), PyTorch AMP profiling (colab-02), vLLM PagedAttention TTFT/TPOT (colab-03), NF4 QLoRA SFT -> mini-DPO VRAM audits (colab-04), and Docling + MRL hybrid RAG/rerank/debiased judge (colab-05)."
                offlineNote="Core Tier-1 offline roadmap lessons, interactive browser labs, WSL2 katas, incidents, and capstones remain 100% GPU-free."
                guardrail="Default to NVIDIA L4 (22.5 GB, ~1.6 CU/hr) and escalate to A100 (40/80 GB) only when colab-04 needs extra headroom. Keep AUTO_UNASSIGN = True so the final cell executes runtime.unassign(), and disconnect/delete the runtime in the VS Code Google Colab extension sidebar immediately after exporting metrics."
                notebookPath={COLAB_LABS[0].notebookPath}
                secondaryNotebookPaths={COLAB_LABS.slice(1).map((l) => l.notebookPath)}
                snippetLabel="Colab GPU Pack Quick-Launch & 200 CU/mo Protection"
                snippet={[
                  '# Tier-2B Optional Google Colab GPU Burst Pack (200 CUs/mo AI Pro, 90-day FIFO, $0 extra GCP spend):',
                  '#   colab-01: colab-labs/colab-01-gbdt-shap-onnx/lab.ipynb            (L4, ~0.5-1.0 CU)',
                  '#   colab-02: colab-labs/colab-02-pytorch-amp-profiler/lab.ipynb      (L4, ~0.5-1.5 CU)',
                  '#   colab-03: colab-labs/colab-03-vllm-kvcache-bench/lab.ipynb        (L4, ~1.0-2.0 CUs)',
                  '#   colab-04: colab-labs/colab-04-qlora-sft-dpo-budget/lab.ipynb      (L4/A100, ~2-6 CUs)',
                  '#   colab-05: colab-labs/colab-05-hybrid-rag-rerank-docling/lab.ipynb (L4, ~1.0-2.0 CUs)',
                  '',
                  '# Launch in Google Colab web UI or the VS Code Google Colab extension (NVIDIA L4 22.5 GB default).',
                  '# Mandatory CU Protection:',
                  '#   1. Leave AUTO_UNASSIGN = True so the final cell runs runtime.unassign()',
                  '#   2. Disconnect and delete the runtime in the VS Code Google Colab extension sidebar',
                ].join('\n')}
              />
            )}

        </div>
      </div>

      {resumeChapter && (
        <section className="journey" aria-label="Continue learning">
          <Summit />
          <div className="journey-content">
            <div className="journey-label">
              <span>Chapter {resumeChapter.number}</span>
              <span><AcademyIcon name="time" size={15} /> {resumeChapter.estimatedMinutes} min</span>
            </div>
            <h2>{lessonTitle(resumeChapter)}</h2>
            <p>{resumeAct?.title}</p>
            <button className="btn btn-primary" onClick={() => onOpenChapter(resumeChapter.id)}>
              {completedChapterSet.has(resumeChapter.id) ? 'Review chapter' :
                progress.lastChapterId === resumeChapter.id || completedChaptersCount > 0 ? 'Continue learning' : 'Start learning'}
              <ArrowRightIcon size={18} />
            </button>
          </div>
        </section>
      )}

      <section className="panel stack" aria-label="Skills demonstrated">
        <div className="panel-header">
          <div>
            <div className="row-wrap">
              <h2 className="panel-title">Skills demonstrated</h2>
              <span className="badge badge-accent">
                {skillsReport.achievedCount}/4 milestones · {ROLE_TRACK_SHORT_LABELS[effectiveRoleTrack]}
              </span>
              {progress.activeGraduationExam && (
                <span className="badge badge-warn">
                  Exam {progress.activeGraduationExam.status} ({progress.activeGraduationExam.totalScore}/100)
                </span>
              )}
            </div>
            <p className="panel-subtitle">
              Derived on read from validated local practice, paired capstone checks, and independent exam evidence. Lessons remain unrestricted at all times.
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleRunNextSkillAction}
            >
              Next: {skillsReport.nextAction.label}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-expanded={skillsOpen}
              aria-controls="skills-demonstrated-body"
              onClick={() => setSkillsOpen((open) => !open)}
            >
              {skillsOpen ? 'Hide evidence details' : 'View milestones & import'}
            </button>
          </div>
        </div>

        {skillsOpen && (
          <div id="skills-demonstrated-body" className="stack">
            <div className="grid-2">
              {skillsReport.milestones.map((m) => (
                <article key={m.id} className="git-action-group stack" style={{ gap: 6 }}>
                  <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                    <strong style={{ fontSize: 14.5 }}>{m.title}</strong>
                    <span
                      className={`badge ${
                        m.status === 'achieved'
                          ? 'badge-ok'
                          : m.status === 'pending-review' || m.status === 'in-progress'
                            ? 'badge-warn'
                            : ''
                      }`}
                    >
                      {m.status === 'achieved'
                        ? 'Demonstrated'
                        : m.status === 'pending-review'
                          ? 'Pending review'
                          : `${m.completedUnits}/${m.totalUnits}`}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    {m.description}
                  </p>
                  {m.missingItems.length > 0 && (
                    <ul className="lesson-bullets" style={{ margin: 0, fontSize: 12 }}>
                      {m.missingItems.slice(0, 3).map((item, idx) => (
                        <li key={idx}>Gap: {item}</li>
                      ))}
                      {m.missingItems.length > 3 && (
                        <li>+{m.missingItems.length - 3} more item(s)</li>
                      )}
                    </ul>
                  )}
                  {m.staleItems.length > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--warn-text)' }}>
                      Stale: {m.staleItems.join('; ')}
                    </div>
                  )}
                  {m.provenanceNotes.length > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      Evidence: {m.provenanceNotes.slice(0, 3).join(' · ')}
                    </div>
                  )}
                  {m.optionalAlternatives.length > 0 && (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {m.optionalAlternatives[0]}
                    </div>
                  )}
                </article>
              ))}
            </div>

            {skillsReport.earlyDeCheckpoint.applicable && (
              <div className="callout">
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>
                    Early DE Portfolio Checkpoint (Acts 0–2):{' '}
                    {skillsReport.earlyDeCheckpoint.completedUnits}/
                    {skillsReport.earlyDeCheckpoint.totalUnits}
                  </strong>
                  <span
                    className={`badge ${
                      skillsReport.earlyDeCheckpoint.achieved ? 'badge-ok' : 'badge-accent'
                    }`}
                  >
                    {skillsReport.earlyDeCheckpoint.achieved ? 'Checkpoint Met' : 'Optional Milestone'}
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12.5 }}>
                  {skillsReport.earlyDeCheckpoint.summary}
                </p>
                {skillsReport.earlyDeCheckpoint.missingItems.length > 0 && (
                  <details>
                    <summary>Remaining checkpoint tasks</summary>
                    <ul className="lesson-bullets">
                      {skillsReport.earlyDeCheckpoint.missingItems.map(item => <li key={item}>{item}</li>)}
                    </ul>
                  </details>
                )}
              </div>
            )}

            <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              <span className="badge">Browser SQL: {skillsReport.provenance.browserSimVerified}</span>
              <span className="badge">Local CLI: {skillsReport.provenance.localCliVerified}</span>
              <span className="badge">Offline fixtures: {skillsReport.provenance.offlineFixtureVerified}</span>
              <span className="badge">Local Services: {skillsReport.provenance.localServiceVerified}</span>
              <span className="badge">Verified Capstones: {skillsReport.provenance.verifiedCapstones}</span>
              {skillsReport.provenance.legacyUnverifiedCapstones > 0 && (
                <span className="badge badge-warn">
                  Legacy Unverified: {skillsReport.provenance.legacyUnverifiedCapstones}
                </span>
              )}
              {skillsReport.provenance.pendingReviews > 0 && (
                <span className="badge badge-warn">
                  Pending Reviews: {skillsReport.provenance.pendingReviews}
                </span>
              )}
              <span className="badge">Cloud Optional: {skillsReport.provenance.cloudOptionalVerified}</span>
            </div>

            <div className="row-wrap">
              {onOpenGraduationExam && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={onOpenGraduationExam}
                >
                  {progress.activeGraduationExam
                    ? 'Resume Offline Graduation Exam'
                    : 'Launch Offline Graduation Exam'}
                </button>
              )}
              {onOpenProgressExport && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={onOpenProgressExport}
                >
                  Export / Backup Evidence JSON
                </button>
              )}
            </div>

            {onImportEvidenceRecords && (
              <details className="internals-drawer">
                <summary className="internals-summary">
                  <span>Import Local CLI Evidence Report (kata / arena / local-labs / portfolio packet)</span>
                  <span className="badge">JSON Exchange</span>
                </summary>
                <div className="internals-body stack" style={{ paddingTop: 10 }}>
                  {evidenceFeedback && (
                    <div
                      role={evidenceFeedback.kind === 'err' ? 'alert' : 'status'}
                      className={`callout ${
                        evidenceFeedback.kind === 'ok' ? 'callout-ok' : 'callout-err'
                      }`}
                    >
                      {evidenceFeedback.text}
                    </div>
                  )}
                  <textarea
                    id="roadmap-evidence-json"
                    aria-label="Local CLI evidence report JSON"
                    className="input mono"
                    rows={4}
                    placeholder='Paste JSON emitted by kata.py --report, arena.py verify --report, local-labs/labctl.py verify --report, or portfolio_packet.py...'
                    value={evidenceInput}
                    onChange={(e) => setEvidenceInput(e.target.value)}
                  />
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={evidenceInput.trim().length === 0}
                      onClick={handleImportEvidenceJson}
                    >
                      Validate &amp; Import Evidence Report
                    </button>
                  </div>
                </div>
              </details>
            )}
          </div>
        )}
      </section>

      <div className="map-tools">
        <div>
          <h2>Curriculum</h2>
          <span>{roleCoreCompletedCount} of {roleCoreChapterIdSet.size} {isSpecializedRole ? 'core ' : ''}chapters complete</span>
        </div>
        <div className="row-wrap">
          {isSpecializedRole && <label className="core-toggle">
            <input type="checkbox" checked={coreOnly} onChange={e => setCoreOnly(e.target.checked)} /> Core only
          </label>}
          <select className="map-select" aria-label="Filter by topic" value={professionFilter}
            onChange={e => setProfessionFilter(e.target.value as ProfessionFilter)}>
            {PROFESSION_FILTERS.map(item => <option key={item.id} value={item.id}>
              {item.id === 'all' ? 'All topics' : item.label}
            </option>)}
          </select>
          <div className="map-layout" role="group" aria-label="Roadmap view">
            {(['path','grid'] as const).map(view => (
              <button key={view} title={view === 'path' ? 'Path view' : 'Compact grid'}
                aria-label={view === 'path' ? 'Path view' : 'Compact grid'}
                aria-pressed={layoutMode === view} onClick={() => setLayoutMode(view)}>
                <AcademyIcon name={view} />
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredActs.length === 0 ? (
        <div className="panel row-wrap" style={{ justifyContent: 'space-between' }}>
          <p className="panel-subtitle" style={{ margin: 0 }}>
            No units matched filter &ldquo;{activeFilterLabel}&rdquo;
            {coreOnly ? ` (${ROLE_TRACK_SHORT_LABELS[effectiveRoleTrack]} Core Only)` : ''}.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setProfessionFilter('all');
              setCoreOnly(false);
            }}
          >
            Reset Filters
          </button>
        </div>
      ) : layoutMode === 'grid' ? (
        <div className="act-timeline">
          {filteredActs.map(({ act, visibleChapters }) => {
            const actDoneCount = act.chapters.filter((ch) => completedChapterSet.has(ch.id)).length;
            const capstone = capstones.find((c) => c.id === act.capstoneId);
            const capstoneGrade = capstone ? progress.capstoneGrades[capstone.id] : undefined;
            const actStyle = { '--act-accent': act.accent } as CSSProperties;

            return (
              <article key={act.id} className="act-card" style={actStyle}>
                <div className="act-card-head">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div className="row-wrap">
                      <span className="act-number-badge">UNIT {act.number}</span>
                      <h2 className="panel-title">{act.title}</h2>
                      {act.professions.map((prof) => (
                        <span key={prof} className="badge">
                          {PROFESSION_LABELS[prof]}
                        </span>
                      ))}
                    </div>
                    <p className="panel-subtitle">{act.subtitle}</p>
                  </div>

                  <span
                    className={`badge ${
                      actDoneCount === act.chapters.length && act.chapters.length > 0
                        ? 'badge-ok'
                        : 'badge-accent'
                    }`}
                  >
                    {actDoneCount}/{act.chapters.length} Chapters
                  </span>
                </div>

                <div className="chapter-grid">
                  {visibleChapters.map((ch) => {
                    const isDone = completedChapterSet.has(ch.id);
                    const isCore = roleCoreChapterIdSet.has(ch.id);
                    const isRecommended = diagnosticRecommendedSet.has(ch.id);
                    const quiz = progress.quizScores[ch.id];
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={`chapter-tile ${isDone ? 'done' : ''}`}
                        style={!isDone && isRecommended ? { borderColor: 'var(--warn)' } : undefined}
                        onClick={() => onOpenChapter(ch.id)}
                      >
                        <div className="chapter-tile-head">
                          <span className="chapter-num-tag mono">{ch.number}</span>
                          <div className="row-wrap">
                            {isSpecializedRole && (
                              <span className={`badge ${isCore ? 'badge-accent' : ''}`}>
                                {isCore ? 'Core' : 'Elective'}
                              </span>
                            )}
                            {isRecommended && (
                              <span className="badge badge-warn">Recommended</span>
                            )}
                            {quiz && (
                              <span className="badge badge-accent">
                                Quiz {quiz.score}/{quiz.total}
                              </span>
                            )}
                            <span className={`badge ${isDone ? 'badge-ok' : ''}`}>
                              {isDone ? (
                                <>
                                  <CheckIcon size={12} />
                                  <span>Done</span>
                                </>
                              ) : (
                                'Open'
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="chapter-tile-title" title={ch.title}>{lessonTitle(ch)}</div>
                        <div className="chapter-tile-sub">{ch.subtitle}</div>

                        <div className="chapter-tile-meta">
                          <span className="badge">~{ch.estimatedMinutes}m</span>
                          {ch.professions.slice(0, 3).map((prof) => (
                            <span key={prof} className="badge">
                              {PROFESSION_LABELS[prof]}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {capstone && (
                  <div className="capstone-checkpoint-bar">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div className="row-wrap">
                        <span className="badge badge-accent">
                          {formatCapstoneModeBadge(capstone.mode)}
                        </span>
                        <span className="badge">{capstone.difficulty.toUpperCase()}</span>
                        {capstoneGrade ? (
                          <span
                            className={`badge ${capstoneGrade.passed ? 'badge-ok' : 'badge-warn'}`}
                          >
                            {capstoneGrade.passed ? (
                              <>
                                <CheckIcon size={12} />
                                <span>
                                  Pass {capstoneGrade.totalScore}/{capstoneGrade.maxScore}
                                </span>
                              </>
                            ) : (
                              `Needs Revision ${capstoneGrade.totalScore}/${capstoneGrade.maxScore}`
                            )}
                          </span>
                        ) : (
                          <span className="badge">Not Graded</span>
                        )}
                      </div>
                      <strong style={{ fontSize: 13.5 }}>
                        Unit {act.number} Capstone: {capstone.title}
                      </strong>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onOpenCapstone(capstone.id)}
                    >
                      <span>Open Capstone</span>
                      <ArrowRightIcon />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="duo-units-stack">
          {filteredActs.map(({ act, visibleChapters }) => {
            const actDoneCount = act.chapters.filter((ch) => completedChapterSet.has(ch.id)).length;
            const capstone = capstones.find((c) => c.id === act.capstoneId);
            const capstoneGrade = capstone ? progress.capstoneGrades[capstone.id] : undefined;
            const guidebookOpen = openGuidebookActId === act.id;
            const actStyle = { '--act-accent': act.accent } as CSSProperties;

            return (
              <details key={act.id} open={actDoneCount !== act.chapters.length || resumeAct?.id === act.id}
                className="duo-unit-section" style={actStyle}>
                <summary className="unit-banner">
                  <span className="unit-icon"><AcademyIcon name={unitIcons[act.number] ?? 'book'} size={23}/></span>
                  <span className="unit-banner-main">
                    <span className="unit-kicker">Unit {act.number}</span>
                    <span className="unit-title" role="heading" aria-level={3}>{act.title}</span>
                  </span>
                  <span className="unit-progress-text">{actDoneCount} / {act.chapters.length}</span>
                  <ChevronDownIcon size={18}/>
                </summary>
                <button type="button" className="guide-btn" aria-expanded={guidebookOpen}
                  onClick={() => setOpenGuidebookActId(guidebookOpen ? null : act.id)}>
                  <AcademyIcon name="book" size={16} />{guidebookOpen ? 'Hide guide' : 'Unit guide'}
                </button>


                {guidebookOpen && (
                  <div className="duo-guidebook-drawer">
                    <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                      {act.summary}
                    </p>
                    {act.prerequisites.length > 0 && (
                      <div className="act-prereqs">
                        <span>Recommended prerequisites:</span>
                        {act.prerequisites.map((pre) => (
                          <span key={pre} className="badge">
                            {pre}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="duo-path-stage">
                  <div className="duo-nodes-column">
                    {visibleChapters.map((ch, idx) => {
                      const offset = PATH_OFFSETS[idx % PATH_OFFSETS.length];
                      const nextOffset =
                        idx + 1 < visibleChapters.length
                          ? PATH_OFFSETS[(idx + 1) % PATH_OFFSETS.length]
                          : capstone
                            ? 0
                            : null;
                      const isDone = completedChapterSet.has(ch.id);
                      const isCurrent = resumeChapter?.id === ch.id;
                      const isCore = roleCoreChapterIdSet.has(ch.id);
                      const isRecommended = diagnosticRecommendedSet.has(ch.id);
                      const nodeState: 'completed' | 'current' | 'upcoming' = isDone
                        ? 'completed'
                        : isCurrent
                          ? 'current'
                          : 'upcoming';
                      const quiz = progress.quizScores[ch.id];
                      const isPopoverOpen = selectedChapterId === ch.id;

                      const sectionCount = ch.sections?.length ?? ch.sectionCount;
                      const visualCount = ch.visuals?.length ?? ch.visualCount;

                      return (
                        <div key={ch.id} className="duo-node-slot">
                          <div
                            className="duo-node-anchor"
                            style={{ '--bend': offset + 'px' } as CSSProperties}
                          >
                            <button
                              type="button"
                              data-impeccable-ignore="hard-offset-shadow"
                              className={`duo-node-btn duo-node-${nodeState} ${
                                isPopoverOpen ? 'selected' : ''
                              }`}
                              style={
                                !isDone && !isCurrent && isRecommended
                                  ? { borderColor: 'var(--warn)' }
                                  : undefined
                              }
                              aria-label={`Chapter ${ch.number}: ${ch.title}`}
                              aria-expanded={isPopoverOpen}
                              onClick={() => {
                                setSelectedCapstoneId(null);
                                setSelectedChapterId((prev) => (prev === ch.id ? null : ch.id));
                              }}
                            >
                              <NodeGlyph kind={nodeState} profession={ch.professions[0]} />
                            </button>

                            <button className="path-lesson" title={ch.title} onClick={() => onOpenChapter(ch.id)}>
                              <span className="path-number">{ch.number}</span>
                              <span className="path-name">{lessonTitle(ch)}
                                {isSpecializedRole && <small>{isCore ? 'Core' : 'Elective'}</small>}
                                {isRecommended && <small>Recommended</small>}
                                {quiz && <small>Quiz {quiz.score}/{quiz.total}</small>}
                              </span>
                              <span className="path-time">{ch.estimatedMinutes} min</span>
                              <AcademyIcon name="arrow" size={16}/>
                            </button>
                          </div>

                          {isPopoverOpen && (
                            <div className="duo-popover-card" role="region" aria-label={ch.title}>
                              <div className="duo-popover-head">
                                <div>
                                  <div className="row-wrap">
                                    <span className="chapter-num-tag mono">{ch.number}</span>
                                    <span className="badge">~{ch.estimatedMinutes} min</span>
                                    {isSpecializedRole && (
                                      <span className={`badge ${isCore ? 'badge-accent' : ''}`}>
                                        {isCore ? 'Core' : 'Elective'}
                                      </span>
                                    )}
                                    {isRecommended && (
                                      <span className="badge badge-warn">Recommended</span>
                                    )}
                                    {ch.professions.slice(0, 3).map((prof) => (
                                      <span key={prof} className="badge">
                                        {PROFESSION_LABELS[prof]}
                                      </span>
                                    ))}
                                  </div>
                                  <h3 style={{ margin: '6px 0 2px', fontSize: 16 }}>
                                    {ch.title}
                                  </h3>
                                  <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                                    {ch.subtitle}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => setSelectedChapterId(null)}
                                >
                                  Close
                                </button>
                              </div>

                              {ch.painFirst?.headline && (
                                <div className="duo-popover-pain">
                                  <strong>Real Incident:</strong>{' '}
                                  <InlineText text={ch.painFirst.headline} />
                                </div>
                              )}

                              <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                {sectionCount !== undefined && (
                                  <span>{formatCountLabel(sectionCount, 'study section')} &middot;</span>
                                )}
                                {visualCount !== undefined && (
                                  <span>
                                    {formatCountLabel(visualCount, 'animated/formula visual')} &middot;
                                  </span>
                                )}
                                <span>
                                  {formatCountLabel(
                                    ch.unlocksFlashcardIds.length,
                                    'flashcard unlocked',
                                    'flashcards unlocked',
                                  )}
                                </span>
                              </div>

                              <div className="row-wrap">
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  onClick={() => onOpenChapter(ch.id)}
                                >
                                  <span>
                                    {isDone ? 'Review Chapter Material' : 'Open Chapter Study Material'}
                                  </span>
                                  <ArrowRightIcon />
                                </button>
                                {ch.relatedLabTrack && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    onClick={() => onOpenSandbox(ch.relatedLabTrack!, { tab: ch.relatedLabTab })}
                                  >
                                    Open {practiceLabel(ch.relatedLabTab) ?? 'lab'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {nextOffset !== null && (
                            <svg
                              className="duo-segment-svg"
                              preserveAspectRatio="none"
                              width="110"
                              height="44"
                              viewBox="0 0 110 44"
                              aria-hidden="true"
                            >
                              <path
                                d={`M ${STAGE_CENTER_X + offset} 0 C ${STAGE_CENTER_X + offset} 22, ${STAGE_CENTER_X + nextOffset} 22, ${STAGE_CENTER_X + nextOffset} 44`}
                                fill="none"
                                stroke={isDone ? 'var(--ok)' : 'var(--border-strong)'}
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeDasharray={isDone ? undefined : '4 6'}
                                opacity={isDone ? 0.9 : 0.78}
                              />
                            </svg>
                          )}
                        </div>
                      );
                    })}

                    {capstone && (
                      <div className="duo-node-slot">
                        <div className="duo-node-anchor">
                          <button
                            type="button"
                            data-impeccable-ignore="hard-offset-shadow"
                            className={`duo-node-btn duo-node-capstone ${
                              capstoneGrade?.passed ? 'duo-node-completed' : ''
                            } ${selectedCapstoneId === capstone.id ? 'selected' : ''}`}
                            aria-label={`Unit ${act.number} Capstone: ${capstone.title}`}
                            aria-expanded={selectedCapstoneId === capstone.id}
                            onClick={() => {
                              setSelectedChapterId(null);
                              setSelectedCapstoneId((prev) =>
                                prev === capstone.id ? null : capstone.id,
                              );
                            }}
                          >
                            <NodeGlyph kind="capstone" />
                          </button>

                          <div className="duo-node-caption">
                            <button
                              type="button"
                              className="duo-caption-trigger"
                              onClick={() => onOpenCapstone(capstone.id)}
                            >
                              <span className="duo-caption-num">CAPSTONE {act.number}</span>
                              <span className="duo-caption-title">{capstone.title}</span>
                            </button>
                            <div className="row-wrap">
                              <span className="badge badge-accent">
                                {formatCapstoneModeBadge(capstone.mode)}
                              </span>
                              {capstoneGrade && (
                                <span
                                  className={`badge ${capstoneGrade.passed ? 'badge-ok' : 'badge-warn'}`}
                                >
                                  {capstoneGrade.totalScore}/{capstoneGrade.maxScore}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {selectedCapstoneId === capstone.id && (
                          <div
                            className="duo-popover-card"
                            role="region"
                            aria-label={`Capstone ${capstone.title}`}
                          >
                            <div className="duo-popover-head">
                              <div>
                                <div className="row-wrap">
                                  <span className="badge badge-accent">
                                    {formatCapstoneModeBadge(capstone.mode)}
                                  </span>
                                  <span className="badge">{capstone.difficulty.toUpperCase()}</span>
                                  <span className="badge">{capstone.estimatedHours}</span>
                                </div>
                                <h3 style={{ margin: '6px 0 4px', fontSize: 16 }}>
                                  {capstone.title}
                                </h3>
                                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                                  {capstone.summary}
                                </p>
                              </div>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => setSelectedCapstoneId(null)}
                              >
                                Close
                              </button>
                            </div>

                            <div className="row-wrap">
                              <button
                                type="button"
                                className="btn btn-primary"
                                onClick={() => onOpenCapstone(capstone.id)}
                              >
                                <span>Open Capstone &amp; AI Grader</span>
                                <ArrowRightIcon />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
