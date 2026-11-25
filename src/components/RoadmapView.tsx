import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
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
import { ROLE_TRACK_LIST, resolveRoleTrackChapters } from '../engines/interviewEngine';
import type { ProgressSnapshot, RoleTrackId, TrackId } from '../types/sandbox';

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
const PATH_OFFSETS = [0, -72, -104, -52, 46, 98, 52, 0];
const STAGE_CENTER_X = 280;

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
}: {
  acts: readonly RoadmapActSummary[];
  capstones: readonly RoadmapCapstoneSummary[];
  progress: ProgressSnapshot;
  onOpenChapter: (chapterId: string) => void;
  onOpenCapstone: (capstoneId: string) => void;
  onOpenSandbox: (track: TrackId) => void;
  activeRoleTrack?: RoleTrackId;
  onChangeRoleTrack?: (track: RoleTrackId) => void;
  onOpenDiagnostic?: () => void;
  onOpenInterviewCrucible?: () => void;
}) {
  const [professionFilter, setProfessionFilter] = useState<ProfessionFilter>('all');
  const [layoutMode, setLayoutMode] = useState<RoadmapLayout>('path');
  const [filtersExpanded, setFiltersExpanded] = useState<boolean>(false);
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
      if (matched) {
        return matched;
      }
    }
    return nextActiveChapter;
  }, [allChapters, nextActiveChapter, progress.lastChapterId]);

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

  return (
    <div className="stack">
      <section className="roadmap-hero" aria-label="Continue Learning">
        <div className="roadmap-hero-main">
          {resumeChapter ? (
            <>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                {resumeChapter.number}: {resumeChapter.title}
              </h1>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                {resumeAct ? `Unit ${resumeAct.number}: ${resumeAct.title}` : 'Curriculum'} &middot; ~
                {resumeChapter.estimatedMinutes} min
              </p>
            </>
          ) : (
            <>
              <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                8-Act Visual Systems &amp; AI Engineering Path
              </h1>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                Master Git, SQL, DuckDB, Polars, GCP, Vertex AI, Kubernetes, Rust/Go, Spark, MLOps,
                and GenAI node by node.
              </p>
            </>
          )}

          {progress.diagnosticResult && diagnosticSummaryPct !== null && (
            <div className="row-wrap" style={{ marginTop: 4 }}>
              <span className="badge badge-accent">
                Diagnostic: {progress.diagnosticResult.totalCorrect}/
                {progress.diagnosticResult.totalQuestions} ({diagnosticSummaryPct}%)
              </span>
              {progress.diagnosticResult.recommendedChapters.length > 0 &&
                (onOpenDiagnostic ? (
                  <button
                    type="button"
                    className="badge badge-warn"
                    style={{ cursor: 'pointer' }}
                    onClick={onOpenDiagnostic}
                  >
                    {formatCountLabel(
                      progress.diagnosticResult.recommendedChapters.length,
                      'recommended chapter',
                      'recommended chapters',
                    )}
                  </button>
                ) : (
                  <span className="badge badge-warn">
                    {formatCountLabel(
                      progress.diagnosticResult.recommendedChapters.length,
                      'recommended chapter',
                      'recommended chapters',
                    )}
                  </span>
                ))}
            </div>
          )}
        </div>

        <div className="roadmap-hero-actions">
          {onOpenDiagnostic && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenDiagnostic}
            >
              15m Diagnostic Exam
            </button>
          )}
          {onOpenInterviewCrucible && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenInterviewCrucible}
            >
              30m Mock Interview
            </button>
          )}
          {resumeChapter && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onOpenChapter(resumeChapter.id)}
            >
              <span>
                {completedChaptersCount > 0 ||
                (progress.lastChapterId && resumeChapter.id === progress.lastChapterId)
                  ? `Resume ${resumeChapter.number}`
                  : `Start ${resumeChapter.number}`}
              </span>
              <ArrowRightIcon />
            </button>
          )}
        </div>
      </section>

      <section className="panel" aria-label="Role Fast-Track Selector">
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="field-label">Role Fast-Track Selector</span>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {activeRoleMeta.subtitle}
            </span>
          </div>
          <div className="row-wrap">
            <span className="badge badge-accent">
              {roleCoreCompletedCount}/{roleCoreChapterIdSet.size} Core cleared
            </span>
            {isSpecializedRole && (
              <button
                type="button"
                className={`pill ${coreOnly ? 'active' : ''}`}
                aria-pressed={coreOnly}
                onClick={() => setCoreOnly((prev) => !prev)}
              >
                {coreOnly ? 'Showing Core Only' : 'Show Core Only'}
              </button>
            )}
          </div>
        </div>

        <div className="row-wrap" role="group" aria-label="Role Fast-Track Selector">
          {ROLE_TRACK_LIST.map((track) => {
            const isSelected = effectiveRoleTrack === track.id;
            return (
              <button
                key={track.id}
                type="button"
                aria-pressed={isSelected}
                className={`pill ${isSelected ? 'active' : ''}`}
                onClick={() => handleSelectRoleTrack(track.id)}
              >
                {ROLE_TRACK_SHORT_LABELS[track.id] ?? track.title}
              </button>
            );
          })}
        </div>
      </section>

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

      <div className="roadmap-filter-bar" role="group" aria-label="Filter Acts and Layout">
        <div className="row-wrap" role="group" aria-label="Roadmap Display Mode">
          <button
            type="button"
            className={`pill ${layoutMode === 'path' ? 'active' : ''}`}
            aria-pressed={layoutMode === 'path'}
            onClick={() => setLayoutMode('path')}
          >
            Path View
          </button>
          <button
            type="button"
            className={`pill ${layoutMode === 'grid' ? 'active' : ''}`}
            aria-pressed={layoutMode === 'grid'}
            onClick={() => setLayoutMode('grid')}
          >
            Compact Grid
          </button>
        </div>

        <span className="spacer" />

        <button
          type="button"
          className={`btn btn-secondary btn-sm ${professionFilter !== 'all' ? 'active' : ''}`}
          aria-expanded={filtersExpanded}
          onClick={() => setFiltersExpanded((prev) => !prev)}
        >
          <span>Filter Track: {activeFilterLabel}</span>
          {filtersExpanded ? <ChevronUpIcon /> : <ChevronDownIcon />}
        </button>
      </div>

      {filtersExpanded && (
        <div className="roadmap-filter-drawer" role="group" aria-label="Profession Track Filters">
          {PROFESSION_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              className={`pill ${professionFilter === filter.id ? 'active' : ''}`}
              aria-pressed={professionFilter === filter.id}
              onClick={() => setProfessionFilter(filter.id)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      )}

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

                        <div className="chapter-tile-title">{ch.title}</div>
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
              <section key={act.id} className="duo-unit-section" style={actStyle}>
                <header className="unit-banner">
                  <div className="unit-banner-main">
                    <div className="row-wrap">
                      <span className="unit-accent-dot" aria-hidden="true" />
                      <span className="unit-kicker">UNIT {act.number}</span>
                      <span className="unit-progress-text">
                        {actDoneCount}/{act.chapters.length} cleared
                      </span>
                      {act.professions.slice(0, 4).map((prof) => (
                        <span key={prof} className="unit-prof-chip">
                          {PROFESSION_LABELS[prof]}
                        </span>
                      ))}
                    </div>
                    <h2 className="unit-title">{act.title}</h2>
                    <p className="unit-subtitle">{act.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-secondary btn-sm unit-guidebook-btn"
                    aria-expanded={guidebookOpen}
                    onClick={() =>
                      setOpenGuidebookActId((prev) => (prev === act.id ? null : act.id))
                    }
                  >
                    {guidebookOpen ? 'Hide Guidebook' : 'Unit Guidebook'}
                  </button>
                </header>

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
                      const isCurrent = nextActiveChapter?.id === ch.id;
                      const isCore = roleCoreChapterIdSet.has(ch.id);
                      const isRecommended = diagnosticRecommendedSet.has(ch.id);
                      const nodeState: 'completed' | 'current' | 'upcoming' = isDone
                        ? 'completed'
                        : isCurrent
                          ? 'current'
                          : 'upcoming';
                      const quiz = progress.quizScores[ch.id];
                      const isPopoverOpen = selectedChapterId === ch.id;
                      const labelOnRight = offset <= 0;
                      const sectionCount = ch.sections?.length ?? ch.sectionCount;
                      const visualCount = ch.visuals?.length ?? ch.visualCount;

                      return (
                        <div key={ch.id} className="duo-node-slot">
                          <div
                            className="duo-node-anchor"
                            style={{ transform: `translateX(${offset}px)` }}
                          >
                            {isCurrent && (
                              <button
                                type="button"
                                className="duo-start-pill"
                                onClick={() => onOpenChapter(ch.id)}
                              >
                                {completedChaptersCount > 0 ? 'CONTINUE' : 'START'}
                              </button>
                            )}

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

                            <div
                              className={`duo-node-caption ${labelOnRight ? 'right' : 'left'}`}
                            >
                              <button
                                type="button"
                                className="duo-caption-trigger"
                                onClick={() => onOpenChapter(ch.id)}
                              >
                                <span className="duo-caption-num">{ch.number}</span>
                                <span className="duo-caption-title">{ch.title}</span>
                              </button>
                              <div className="row-wrap">
                                <span className="duo-caption-meta">~{ch.estimatedMinutes}m</span>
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
                                    {quiz.score}/{quiz.total}
                                  </span>
                                )}
                              </div>
                            </div>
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
                                    onClick={() => onOpenSandbox(ch.relatedLabTrack!)}
                                  >
                                    Try Lab
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {nextOffset !== null && (
                            <svg
                              className="duo-segment-svg"
                              width="560"
                              height="44"
                              viewBox="0 0 560 44"
                              aria-hidden="true"
                            >
                              <path
                                d={`M ${STAGE_CENTER_X + offset} 0 C ${STAGE_CENTER_X + offset} 22, ${STAGE_CENTER_X + nextOffset} 22, ${STAGE_CENTER_X + nextOffset} 44`}
                                fill="none"
                                stroke={isDone ? act.accent : '#2a3449'}
                                strokeWidth="5"
                                strokeLinecap="round"
                                strokeDasharray={isDone ? undefined : '7 9'}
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

                          <div className="duo-node-caption right">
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
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
