import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
} from './UiIcons';
import type {
  ActDefinition,
  CapstoneDefinition,
  ChapterDefinition,
  ProfessionTag,
} from '../curriculum/types';
import type { ProgressSnapshot, TrackId } from '../types/sandbox';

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
}: {
  acts: ActDefinition[];
  capstones: CapstoneDefinition[];
  progress: ProgressSnapshot;
  onOpenChapter: (chapterId: string) => void;
  onOpenCapstone: (capstoneId: string) => void;
  onOpenSandbox: (track: TrackId) => void;
}) {
  const [professionFilter, setProfessionFilter] = useState<ProfessionFilter>('all');
  const [layoutMode, setLayoutMode] = useState<RoadmapLayout>('path');
  const [filtersExpanded, setFiltersExpanded] = useState<boolean>(false);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedCapstoneId, setSelectedCapstoneId] = useState<string | null>(null);
  const [openGuidebookActId, setOpenGuidebookActId] = useState<string | null>(null);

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

  const allChapters = useMemo(() => acts.flatMap((act) => act.chapters), [acts]);
  const completedChaptersCount = allChapters.filter((ch) => completedChapterSet.has(ch.id)).length;

  const nextActiveChapter = useMemo(
    () => allChapters.find((ch) => !completedChapterSet.has(ch.id)) ?? allChapters[0],
    [allChapters, completedChapterSet],
  );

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
    if (professionFilter === 'all') {
      return acts.map((act) => ({ act, visibleChapters: act.chapters }));
    }
    return acts
      .map((act) => {
        const matchingChapters = act.chapters.filter((ch) =>
          ch.professions.includes(professionFilter),
        );
        if (matchingChapters.length > 0) {
          return { act, visibleChapters: matchingChapters };
        }
        if (act.professions.includes(professionFilter)) {
          return { act, visibleChapters: act.chapters };
        }
        return null;
      })
      .filter(
        (entry): entry is { act: ActDefinition; visibleChapters: ChapterDefinition[] } =>
          entry !== null,
      );
  }, [acts, professionFilter]);

  const activeFilterLabel =
    PROFESSION_FILTERS.find((item) => item.id === professionFilter)?.label ?? 'All Tracks';

  return (
    <div className="stack">
      <section className="roadmap-hero" aria-label="Continue Learning">
        <div className="roadmap-hero-main">
          {resumeChapter ? (
            <>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                {resumeChapter.number}: {resumeChapter.title}
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                {resumeAct ? `Unit ${resumeAct.number}: ${resumeAct.title}` : 'Curriculum'} · ~
                {resumeChapter.estimatedMinutes} min
              </p>
            </>
          ) : (
            <>
              <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>
                8-Act Visual Systems &amp; AI Engineering Path
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                Master Git, SQL, DuckDB, Polars, GCP, Vertex AI, Kubernetes, Rust/Go, Spark, MLOps,
                and GenAI node by node.
              </p>
            </>
          )}
        </div>

        <div className="roadmap-hero-actions">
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
            No units matched filter &ldquo;{activeFilterLabel}&rdquo;.
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setProfessionFilter('all')}
          >
            Reset to All Tracks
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
                      <h3 className="panel-title">{act.title}</h3>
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
                    const quiz = progress.quizScores[ch.id];
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        className={`chapter-tile ${isDone ? 'done' : ''}`}
                        onClick={() => onOpenChapter(ch.id)}
                      >
                        <div className="chapter-tile-head">
                          <span className="chapter-num-tag mono">{ch.number}</span>
                          <div className="row-wrap">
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
                    <h3 className="unit-title">{act.title}</h3>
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
                      const nodeState: 'completed' | 'current' | 'upcoming' = isDone
                        ? 'completed'
                        : isCurrent
                          ? 'current'
                          : 'upcoming';
                      const quiz = progress.quizScores[ch.id];
                      const isPopoverOpen = selectedChapterId === ch.id;
                      const labelOnRight = offset <= 0;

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
                                    {ch.professions.slice(0, 3).map((prof) => (
                                      <span key={prof} className="badge">
                                        {PROFESSION_LABELS[prof]}
                                      </span>
                                    ))}
                                  </div>
                                  <h4 style={{ margin: '6px 0 2px', fontSize: 16 }}>
                                    {ch.title}
                                  </h4>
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

                              <div className="duo-popover-pain">
                                <strong>Real Incident:</strong> {ch.painFirst.headline}
                              </div>

                              <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                <span>{formatCountLabel(ch.sections.length, 'study section')}</span>
                                <span>
                                  &middot; {formatCountLabel(ch.visuals.length, 'animated/formula visual')}
                                </span>
                                <span>
                                  &middot; {formatCountLabel(ch.unlocksFlashcardIds.length, 'flashcard unlocked', 'flashcards unlocked')}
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
                                <h4 style={{ margin: '6px 0 4px', fontSize: 16 }}>
                                  {capstone.title}
                                </h4>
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
