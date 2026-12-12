import { practiceLabel, simTargets } from '../curriculum/simTargets';
import { lessonGuides } from '../curriculum/lessonGuides';
import { AcademyIcon, lessonTitle } from './AcademyArt';
import { CodeSample } from './CodeSample';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AiStudioTip } from './AiStudioTip';
import { ColabGpuTip } from './ColabGpuTip';
import { GlossaryProvider, useGlossary } from './GlossaryContext';
import { InlineText } from './InlineText';
import { MathExpression } from './MathExpression';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  XMarkIcon,
} from './UiIcons';
import type { ChapterDefinition, EmbeddedSimId } from '../curriculum/types';
import { getColabLabsForChapter } from '../curriculum/colabLabsIndex';
import {
  getLocalLabsForChapter,
  getSupplementalLessonsForChapter,
} from '../curriculum/supplementalLessons';
import { deterministicShuffleOptions } from '../engines/assessmentEngine';
import { detectChapterGlossaryIds, getGlossaryEntry } from '../engines/glossaryEngine';
import { getQuizPassThreshold } from '../state/progressStore';
import type { GcpBudgetMode, ProgressSnapshot, TrackId } from '../types/sandbox';
import { VisualSpecRenderer } from './VisualDiagrams';

export interface SandboxJumpTarget {
  tab?: string;
  drillId?: string;
  simId?: EmbeddedSimId;
}

export interface ChapterNavSummary {
  id: string;
  number: string;
  title: string;
}

export interface ChapterReaderActMeta {
  id: string;
  number: number;
  title: string;
  capstoneId: string;
  chapters: readonly ChapterNavSummary[];
}

export interface ChapterReaderAllActMeta {
  id: string;
  number: number;
  title: string;
  chapters: readonly ChapterNavSummary[];
}

const TRACK_LABELS: Record<TrackId, string> = {
  de: 'Data Engineering Lab',
  mlops: 'MLOps & GenAI Lab',
  'rust-go': 'Rust & Go Lab',
  'scala-spark': 'Scala, Spark & JVM Lab',
  'git-cloud': 'Git & GCP Cloud Lab',
  chaos: 'Chaos Drills Arena',
  refresh: 'Flashcards',
};

const EXERCISE_PATH_TO_PACK: Record<string, string> = {
  'exercises/python': 'python',
  'exercises/sql-de': 'sql-de',
  'exercises/sql-de/polars_duckdb': 'polars-duckdb',
  'exercises/dsa': 'dsa',
  'exercises/genai': 'genai',
  'exercises/data-platform': 'data-platform',
  'exercises/iac': 'iac',
  'exercises/privacy': 'privacy',
  'exercises/go': 'go',
  'exercises/rust': 'rust',
  'exercises/scala': 'scala',
};

function resolveExerciseKataPack(exercisePath: string): string | null {
  const normalized = exercisePath.trim().replace(/\/+$/, '');
  return EXERCISE_PATH_TO_PACK[normalized] ?? null;
}

function extractIncidentId(incidentPath: string): string {
  const cleaned = incidentPath.trim().replace(/\/+$/, '');
  const parts = cleaned.split('/');
  return parts[parts.length - 1] || cleaned;
}

function ChapterKeyTermsStrip({ termIds }: { termIds: readonly string[] }) {
  const glossary = useGlossary();
  const entries = termIds
    .map((id) => getGlossaryEntry(id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));

  if (entries.length === 0) {
    return null;
  }

  return (
    <div className="key-terms-strip" role="group" aria-label="Key terms in this chapter">
      <span className="field-label">Key Terms:</span>
      {entries.map((entry) => {
        const isActive = glossary?.activeTermId === entry.id;
        return (
          <button
            key={entry.id}
            type="button"
            data-glossary-trigger="true"
            className={`key-term-chip ${isActive ? 'active' : ''}`}
            aria-expanded={isActive}
            onClick={(e) => glossary?.openTerm(entry.id, e.currentTarget)}
          >
            {entry.term}
          </button>
        );
      })}
    </div>
  );
}

export function ChapterReader({
  act,
  chapter,
  allActs,
  progress,
  frugalLabProfile = true,
  gcpBudgetMode,
  onBudgetModeChange,
  onSelectChapter,
  onOpenCapstone,
  onPassQuiz,
  onJumpToTrack,
  onCompleteActivity,
  onOpenSupplemental,
}: {
  act: ChapterReaderActMeta;
  chapter: ChapterDefinition;
  allActs: readonly ChapterReaderAllActMeta[];
  progress: ProgressSnapshot;
  frugalLabProfile?: boolean;
  gcpBudgetMode?: GcpBudgetMode;
  onBudgetModeChange?: (mode: GcpBudgetMode) => void;
  onSelectChapter: (chapterId: string) => void;
  onOpenCapstone: (capstoneId: string) => void;
  onPassQuiz: (chapterId: string, score: number, total: number) => void;
  onJumpToTrack: (track: TrackId, target?: SandboxJumpTarget) => void;
  onCompleteActivity: (activityId: string) => void;
  onOpenSupplemental?: (lessonId: string) => void;
}) {
  const guide = lessonGuides[chapter.id];
  const [experiment, setExperiment] = useState(chapter.visuals[0]?.id);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [attemptSeed, setAttemptSeed] = useState<number>(0);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [showAllSections, setShowAllSections] = useState<boolean>(false);
  const activeLab = showAllSections ? undefined : chapter.visuals.find(v => v.id === experiment);
  const labTab = activeLab?.kind === 'embedded-sim' ? simTargets[activeLab.simId].tab : chapter.relatedLabTab;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const stepTabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const copyTimerRef = useRef<number | null>(null);
  const anchorScrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedAnswers({});
    setSubmitted(false);
    setAttemptSeed(0);
    setActiveStep(1);
    setCopiedKey(null);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [chapter.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(copyTimerRef.current);
      }
      if (anchorScrollTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(anchorScrollTimerRef.current);
      }
    };
  }, []);

  const handleCopyCommand = async (key: string, command: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(command);
        setCopiedKey(key);
        if (typeof window !== 'undefined') {
          if (copyTimerRef.current !== null) {
            window.clearTimeout(copyTimerRef.current);
          }
          copyTimerRef.current = window.setTimeout(() => {
            setCopiedKey(null);
          }, 2200);
        }
      }
    } catch {
      // Clipboard blocked in sandboxed context; command remains visible inline.
    }
  };

  const handleSelectStep = (step: 1 | 2 | 3 | 4) => {
    setActiveStep(step);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleJumpToAnchorVisual = (visualId: string) => {
    if (!showAllSections) {
      setExperiment(visualId);
      setActiveStep(2);
    }
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      if (anchorScrollTimerRef.current !== null) {
        window.clearTimeout(anchorScrollTimerRef.current);
      }
      anchorScrollTimerRef.current = window.setTimeout(() => {
        document
          .getElementById(`visual-${visualId}`)
          ?.scrollIntoView({ block: 'start' });
      }, 40);
    }
  };

  const handleStepTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    step: 1 | 2 | 3 | 4,
  ) => {
    let nextStep: 1 | 2 | 3 | 4 | null = null;
    if (event.key === 'ArrowRight') {
      nextStep = ((step % 4) + 1) as 1 | 2 | 3 | 4;
    } else if (event.key === 'ArrowLeft') {
      nextStep = (((step + 2) % 4) + 1) as 1 | 2 | 3 | 4;
    } else if (event.key === 'Home') {
      nextStep = 1;
    } else if (event.key === 'End') {
      nextStep = 4;
    }
    if (nextStep !== null) {
      event.preventDefault();
      setShowAllSections(false);
      handleSelectStep(nextStep);
      stepTabRefs.current[nextStep - 1]?.focus();
    }
  };

  const orderedChapters = useMemo(() => allActs.flatMap((a) => a.chapters), [allActs]);
  const currentIdx = orderedChapters.findIndex((c) => c.id === chapter.id);
  const prevChapter = currentIdx > 0 ? orderedChapters[currentIdx - 1] : undefined;
  const nextChapter =
    currentIdx >= 0 && currentIdx < orderedChapters.length - 1
      ? orderedChapters[currentIdx + 1]
      : undefined;

  const isCompleted = progress.completedChapters.includes(chapter.id);
  const savedQuiz = progress.quizScores[chapter.id];

  const totalQuestions = chapter.quiz.length;
  const passThreshold = getQuizPassThreshold(totalQuestions);
  const allAnswered =
    totalQuestions === 0 || chapter.quiz.every((q) => Boolean(selectedAnswers[q.id]));

  const currentScore = useMemo(() => {
    let score = 0;
    for (const q of chapter.quiz) {
      if (selectedAnswers[q.id] === q.correctOptionId) {
        score += 1;
      }
    }
    return score;
  }, [chapter.quiz, selectedAnswers]);

  const currentPassed = submitted && currentScore >= passThreshold;

  const handleSubmitQuiz = () => {
    if (!allAnswered) {
      return;
    }
    setSubmitted(true);
    if (currentScore >= passThreshold) {
      onPassQuiz(chapter.id, currentScore, totalQuestions);
    }
  };

  const focusQuestion = (index: number) => {
    const question = document.getElementById(`quiz-question-${index}`);
    question?.focus({ preventScroll: true });
    question?.scrollIntoView({ block: 'start' });
  };

  const handleRetakeQuiz = () => {
    focusQuestion(0);
    setSelectedAnswers({});
    setSubmitted(false);
    setAttemptSeed((prev) => prev + 1);
  };

  const relatedIncidents = chapter.relatedIncidentPaths ?? [];
  const relatedDsaKatas = chapter.relatedDsaKatas ?? [];
  const colabLabs = useMemo(() => getColabLabsForChapter(chapter.id), [chapter.id]);

  const hasBridge = Boolean(
    chapter.relatedLabTrack ||
      chapter.relatedDrillIds.length > 0 ||
      chapter.relatedExercisePath ||
      relatedIncidents.length > 0 ||
      relatedDsaKatas.length > 0,
  );
  const hasCodeOrInternals =
    chapter.codeComparisons.length > 0 ||
    chapter.internalsCallouts.length > 0 ||
    Boolean(chapter.gcpNotes);

  const keyTermIds = useMemo(() => {
    if (chapter.intuition?.keyTermIds) {
      return Array.from(
        new Set(chapter.intuition.keyTermIds.filter((id) => Boolean(getGlossaryEntry(id)))),
      );
    }
    return detectChapterGlossaryIds(
      [
        chapter.subtitle,
        chapter.painFirst.headline,
        chapter.painFirst.scenario,
        ...chapter.sections.flatMap((s) => s.paragraphs),
      ],
      6,
    );
  }, [chapter]);

  const anchorVisual = useMemo(
    () =>
      chapter.visuals.find((v) => v.id === chapter.step1AnchorVisualId) ??
      chapter.visuals.find((v) => v.kind === 'structural-diagram') ??
      chapter.visuals.find((v) => v.kind === 'animated-flow') ??
      chapter.visuals[0],
    [chapter.step1AnchorVisualId, chapter.visuals],
  );

  return (
    <GlossaryProvider currentChapterId={chapter.id} onOpenChapter={onSelectChapter}>
      <div className="chapter-shell">
      <header className="chapter-header">
        <div className="chapter-meta-line">
          <span>Chapter {chapter.number}</span>
          <AcademyIcon name="time" size={15} /> {chapter.estimatedMinutes} min
          {isCompleted && <span className="badge badge-ok">Completed</span>}
          {savedQuiz && <span>Quiz {savedQuiz.score}/{savedQuiz.total}</span>}
          <span className="spacer" />
          <button className={`pill chapter-view-toggle ${showAllSections ? 'active' : ''}`}
            aria-pressed={showAllSections} onClick={() => setShowAllSections(prev => !prev)}>
            {showAllSections ? 'Step view' : 'Full scroll'}
          </button>
        </div>
        <h1 className="chapter-title" title={chapter.title}>{lessonTitle(chapter)}</h1>
        <p className="chapter-subtitle"><InlineText text={chapter.subtitle} /></p>
        <nav className="chapter-nav-strip" aria-label={`Unit ${act.number} chapters`}>
          <select className="map-select" aria-label="Go to chapter" value={chapter.id}
            onChange={event => onSelectChapter(event.target.value)}>
            {act.chapters.map(sibling => <option key={sibling.id} value={sibling.id}>
              {sibling.number} · {lessonTitle(sibling)}
            </option>)}
          </select>
          <button className="btn btn-secondary btn-sm" onClick={() => onOpenCapstone(act.capstoneId)}>Capstone</button>
        </nav>
      </header>

      {/* Focused 4-Step Study Stepper (WAI-ARIA Tablist + Full Scroll Toggle) */}
      <div className="chapter-stepper-bar">
        <div
          className="chapter-stepper-tabs"
          role={showAllSections ? 'group' : 'tablist'}
          aria-label="Chapter Study Steps"
        >
          {(
            [
              { id: 1, label: 'Understand' },
              { id: 2, label: 'Explore' },
              { id: 3, label: 'Implement' },
              { id: 4, label: 'Verify' },
            ] as const
          ).map((tab, idx) => {
            const selected = !showAllSections && activeStep === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  stepTabRefs.current[idx] = el;
                }}
                id={`chapter-step-tab-${tab.id}`}
                type="button"
                role={showAllSections ? undefined : 'tab'}
                aria-selected={showAllSections ? undefined : selected}
                aria-controls={showAllSections ? undefined : `chapter-step-panel-${tab.id}`}
                aria-pressed={showAllSections ? false : undefined}
                tabIndex={!showAllSections && !selected ? -1 : 0}
                className={`chapter-step-btn ${selected ? 'active' : ''}`}
                onKeyDown={showAllSections ? undefined : (e) => handleStepTabKeyDown(e, tab.id)}
                onClick={() => {
                  setShowAllSections(false);
                  handleSelectStep(tab.id);
                }}
              >
                <span className="step-index">{tab.id}</span>
                <span className="step-name">{tab.label}</span>
                <span className="step-short">{['Read', 'Explore', 'Code', 'Quiz'][idx]}</span>
                {tab.id === 4 && isCompleted && <CheckIcon size={13} />}
              </button>
            );
          })}
        </div>

      </div>

      {/* Step 1: Pain-First Incident Hook + Core Sections */}
      {(showAllSections || activeStep === 1) && (
        <div
          id="chapter-step-panel-1"
          role={!showAllSections ? 'tabpanel' : undefined}
          aria-labelledby={!showAllSections ? 'chapter-step-tab-1' : undefined}
          className="chapter-step-pane"
        >
          <div className={guide ? 'reading-layout' : undefined}>
          {guide && (
            <details className="mobile-outline">
              <summary>Lesson outline</summary>
              {guide.sections.map((label, i) => <a key={label} href={`#topic-${i}`}>{label}</a>)}
              {chapter.visuals.map((v, i) => <button key={v.id} onClick={() => handleJumpToAnchorVisual(v.id)}>
                {guide.experiments[i]} <ArrowRightIcon />
              </button>)}
            </details>
          )}
          {guide && (
            <nav className="on-this-page" aria-label="On this page">
              <strong>On this page</strong>
              {guide.sections.map((label, idx) => (
                <button key={label} onClick={() => {
                  const topic = document.getElementById(`topic-${idx}`);
                  topic?.focus({ preventScroll: true });
                  topic?.scrollIntoView({ block: 'start' });
                }}>{label}</button>
              ))}
              <strong>Experiments</strong>
              {chapter.visuals.map((visual, idx) => (
                <button key={visual.id} onClick={() => handleJumpToAnchorVisual(visual.id)}>
                  {guide.experiments[idx]} <ArrowRightIcon />
                </button>
              ))}
              <button className="outline-cap" onClick={() => onOpenCapstone(act.capstoneId)}>Unit {act.number} capstone <ArrowRightIcon /></button>
            </nav>
          )}
          <div className="reading-column">
          <section className="intuition-card" aria-label="Intuition First">
            <div className="intuition-badge">The mental model</div>
            <p className="intuition-analogy">
              {chapter.intuition ? chapter.intuition.analogy : chapter.subtitle}
            </p>
            {chapter.intuition && (
              <p className="intuition-plain">
                <InlineText text={chapter.intuition.plainEnglish} />
              </p>
            )}
            {keyTermIds.length > 0 && <ChapterKeyTermsStrip termIds={keyTermIds} />}
          </section>

          <details className="pain-first-card">
            <summary>
            <span className="pain-first-badge">
              <AlertTriangleIcon size={13} />
              <span>Production incident</span><ChevronDownIcon />
            </span>
            <span className="pain-first-heading">
              <InlineText text={chapter.painFirst.headline} disableGlossary />
              </span>
            </summary>
            <p style={{ margin: 0 }}>
              <InlineText text={chapter.painFirst.scenario} />
            </p>
            <div className="pain-first-cost">
              <strong>Failure Cost:</strong> <InlineText text={chapter.painFirst.failureCost} />
            </div>
          </details>
          </div>
          </div>

          {anchorVisual && !showAllSections && (
            <section className="step1-anchor-card" aria-label="Visual Mental Model Anchor">
              <VisualSpecRenderer
                spec={anchorVisual}
                completedActivities={progress.completedActivities}
                onCompleteActivity={onCompleteActivity}
                onJumpToTrack={onJumpToTrack}
                gcpBudgetMode={gcpBudgetMode}
                onBudgetModeChange={onBudgetModeChange}
              />
              <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary btn-sm"
                  onClick={() => handleJumpToAnchorVisual(anchorVisual.id)}>
                  <span>Explore experiments</span>
                  <ArrowRightIcon />
                </button>
              </div>
            </section>
          )}

          <div className="reading-column">
          {chapter.sections.map((section, idx) => (
            <section key={`${section.heading}-${idx}`} className="lesson-section" id={`topic-${idx}`} tabIndex={-1}>
              <h2>
                <InlineText text={section.heading} />
              </h2>
              {section.paragraphs.map((paragraph, pIdx) => (
                <p key={pIdx}>
                  <InlineText text={paragraph} />
                </p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="lesson-bullets">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bIdx}>
                      <InlineText text={bullet} />
                    </li>
                  ))}
                </ul>
              )}
              {section.takeaway && (
                <div className="takeaway-callout">
                  <strong>Key Takeaway:</strong> <InlineText text={section.takeaway} />
                </div>
              )}
            </section>
          ))}

          </div>
          <AiStudioTip
            title={`Deep-Dive Socratic Tutor (${chapter.number}: ${chapter.title})`}
            why="AI Studio can already read this full chapter and its companion extras in your repo — use it for unlimited intuitive explanations, worked numerical examples, and pre-quiz checks without spending Antigravity quota."
            guardrail="Ask it NOT to give away the 5 chapter quiz answers verbatim; make it challenge your reasoning on edge cases first."
            prompt={`Act as my Staff Engineering coach for Beelzebub chapter ${chapter.number} ("${chapter.title}", id: ${chapter.id}).\nWalk me through the core failure mechanism and capacity/correctness tradeoffs step by step, ask me 3 probing "what breaks at 10x scale or under network partition?" questions one at a time, and wait for my answer before revealing your critique (do not quote the chapter quiz answer keys).`}
          />
        </div>
      )}

      {/* Step 2: Interactive Visualizations & Hands-On Lab Bridge */}
      {(showAllSections || activeStep === 2) && (
        <div
          id="chapter-step-panel-2"
          role={!showAllSections ? 'tabpanel' : undefined}
          aria-labelledby={!showAllSections ? 'chapter-step-tab-2' : undefined}
          className="chapter-step-pane"
        >
          {chapter.visuals.length > 0 ? (
            <section className="stack" aria-label="Interactive Visualizations">
              {guide && !showAllSections && chapter.visuals.length > 1 && (
                <div className="row-wrap" role="group" aria-label="Choose experiment">
                  {chapter.visuals.map((v, idx) => <button className={`pill ${experiment === v.id ? 'active' : ''}`}
                    key={v.id} aria-pressed={experiment === v.id} onClick={() => setExperiment(v.id)}>
                    {guide.experiments[idx]}
                  </button>)}
                </div>
              )}
              {chapter.visuals.filter(v => !guide || showAllSections || experiment === v.id).map((spec) => (
                <div key={spec.id} className="lesson-visual" id={`visual-${spec.id}`}>
                  <VisualSpecRenderer
                    spec={spec}
                    completedActivities={progress.completedActivities}
                    onCompleteActivity={onCompleteActivity}
                    onJumpToTrack={onJumpToTrack}
                    gcpBudgetMode={gcpBudgetMode}
                    onBudgetModeChange={onBudgetModeChange}
                  />
                </div>
              ))}
            </section>
          ) : (
            <div className="panel">
              <p className="panel-subtitle">
                This chapter focuses on mental models and hands-on lab practice below.
              </p>
            </div>
          )}

          {hasBridge && (
            <section className="bridge-card" aria-label="Hands-On Practice Bridge">
              <div className="row-wrap">
                <h2 className="panel-title">Practice</h2>
                <span className="spacer" />
                {chapter.relatedLabTrack && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      onJumpToTrack(
                        chapter.relatedLabTrack!,
                        labTab ? { tab: labTab } : undefined,
                      )
                    }
                  >
                    <span>Open {practiceLabel(labTab) ?? TRACK_LABELS[chapter.relatedLabTrack]}</span>
                    <ArrowRightIcon />
                  </button>
                )}
                {chapter.relatedDrillIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      onJumpToTrack('chaos', { drillId: chapter.relatedDrillIds[0] })
                    }
                  >
                    <span>Start a drill</span>
                    <ArrowRightIcon />
                  </button>
                )}
              </div>

              {chapter.relatedDrillIds.length > 0 && (
                <div className="row-wrap">
                  <span className="field-label">Related drills</span>
                  {chapter.relatedDrillIds.map((drillId) => {
                    const solved = progress.solvedDrills[drillId] !== undefined;
                    return (
                      <button
                        key={drillId}
                        type="button"
                        className={`badge mono ${solved ? 'badge-ok' : ''}`}
                        style={{ cursor: 'pointer' }}
                        aria-label={`Open chaos drill ${drillId}`}
                        onClick={() => onJumpToTrack('chaos', { drillId })}
                      >
                        <span>{drillId}</span>
                        {solved && (
                          <>
                            <CheckIcon size={12} />
                            <span>Solved</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {chapter.relatedExercisePath && (() => {
                const kataPack = resolveExerciseKataPack(chapter.relatedExercisePath);
                const exerciseCmd = kataPack
                  ? `exercises/python/.venv/bin/python exercises/kata.py reset ${kataPack} && exercises/python/.venv/bin/python exercises/kata.py test ${kataPack} --target practice`
                  : null;
                const copyKey = kataPack ? `exercise:${kataPack}` : '';
                return (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="row-wrap">
                      <span className="field-label">Local Toolchain Kata:</span>
                      <code className="inline-path-code">{chapter.relatedExercisePath}</code>
                    </div>
                    {exerciseCmd && (
                      <div className="cmd-copy-row">
                        <pre className="code-block">{exerciseCmd}</pre>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyCommand(copyKey, exerciseCmd)}
                        >
                          {copiedKey === copyKey ? 'Copied' : 'Copy Kata Cmd'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}

              {relatedIncidents.length > 0 && (
                <div className="stack" style={{ gap: 8 }}>
                  <span className="field-label">Broken-Repo Incident Labs:</span>
                  {relatedIncidents.map((incidentPath) => {
                    const incId = extractIncidentId(incidentPath);
                    const initCmd = `exercises/python/.venv/bin/python incidents/arena.py init ${incId}`;
                    const copyKey = `inc:${incId}`;
                    return (
                      <div key={incidentPath} className="cmd-copy-row">
                        <div className="stack" style={{ gap: 4, flex: '1 1 auto' }}>
                          <div className="row-wrap">
                            <code className="inline-path-code">{incidentPath}</code>
                          </div>
                          <pre className="code-block">{initCmd}</pre>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyCommand(copyKey, initCmd)}
                        >
                          {copiedKey === copyKey ? 'Copied' : 'Copy Init'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {relatedDsaKatas.length > 0 && (
                <div className="stack" style={{ gap: 8 }}>
                  <div className="row-wrap">
                    <span className="field-label">Timed DE &amp; Systems DSA Katas:</span>
                    <code className="inline-path-code">exercises/dsa/</code>
                    {relatedDsaKatas.map((kataName) => (
                      <span key={kataName} className="badge mono badge-accent">
                        {kataName}
                      </span>
                    ))}
                  </div>
                  {relatedDsaKatas.map((kataName) => {
                    const kataCmd = `exercises/python/.venv/bin/python exercises/kata.py timed-dsa --kata ${kataName}`;
                    const copyKey = `dsa:${kataName}`;
                    return (
                      <div key={kataName} className="cmd-copy-row">
                        <pre className="code-block">{kataCmd}</pre>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleCopyCommand(copyKey, kataCmd)}
                        >
                          {copiedKey === copyKey ? 'Copied' : 'Copy Kata'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <AiStudioTip
                title={`Spoiler-Free Kata & Incident Hint Coach (${chapter.number})`}
                why="When debugging a broken incident or kata in WSL2, let Google AI Studio ask probing diagnostic questions against your terminal error output before burning Antigravity quota."
                guardrail="Instruct AI Studio NEVER to read or reveal solutions/ or reference_fix/ unless you type UNLOCK SOLUTION. Always execute kata.py and arena.py locally in WSL2."
                prompt={`I am practicing ${chapter.number} ("${chapter.title}") locally in WSL2.${
                  chapter.relatedExercisePath
                    ? `\n- Exercise pack: ${chapter.relatedExercisePath}`
                    : ''
                }${
                  relatedIncidents.length > 0
                    ? `\n- Incidents: ${relatedIncidents.join(', ')}`
                    : ''
                }${
                  relatedDsaKatas.length > 0
                    ? `\n- Timed DSA katas: ${relatedDsaKatas.join(', ')}`
                    : ''
                }\n\nSTRICT RULE: Do NOT read or reveal files under solutions/ or reference_fix/ unless I explicitly write UNLOCK SOLUTION. Inspect my current attempt and failing test/log output below and give me ONE Socratic debugging clue:\n\n[Paste your current diff + failing pytest/kata/arena output here]`}
              />
            </section>
          )}

          {colabLabs.length > 0 && (
            <ColabGpuTip
              key={`colab-chapter-${chapter.id}`}
              title={`${colabLabs[0].title} (${chapter.number})`}
              gpuBadge={colabLabs[0].gpuBadge}
              why={colabLabs[0].why}
              guardrail={colabLabs[0].guardrail}
              offlineNote="Every chapter lesson, interactive visual, local WSL2 kata, and quiz stays 100% offline and GPU-free."
              notebookPath={colabLabs[0].notebookPath}
              secondaryNotebookPaths={
                colabLabs.length > 1
                  ? colabLabs.slice(1).map((lab) => lab.notebookPath)
                  : undefined
              }
              snippet={colabLabs[0].quickLaunchSnippet}
            />
          )}

          {(() => {
            const suppLinks = getSupplementalLessonsForChapter(chapter.id);
            const localLabs = getLocalLabsForChapter(chapter.id);
            if (suppLinks.length === 0 && localLabs.length === 0) {
              return null;
            }
            return (
              <section className="panel stack" aria-label="Supplemental practice and optional local labs">
                {suppLinks.length > 0 && (
                  <div className="stack" style={{ gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>Supplemental Analytics &amp; Math Practice (C2/C3)</strong>
                    <div className="row-wrap">
                      {suppLinks.map((lesson) => (
                        <button
                          key={lesson.id}
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onOpenSupplemental?.(lesson.id)}
                        >
                          {lesson.title} (~{lesson.estimatedMinutes}m)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {localLabs.length > 0 && (
                  <div className="stack" style={{ gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>Optional Local Service Lab (C1 · CLI Only, Offline-Safe)</strong>
                    {localLabs.map((lab) => (
                      <div key={lab.profileId} className="git-action-group stack" style={{ gap: 4 }}>
                        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                          <strong>{lab.title}</strong>
                          <span className="badge mono">~{lab.ramMb} MB RAM</span>
                        </div>
                        <p style={{ margin: 0, fontSize: 12.5 }}>{lab.summary}</p>
                        <div className="cmd-copy-row">
                          <pre className="code-block" style={{ fontSize: 11.5 }}>{lab.checkCmd}</pre>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleCopyCommand(`c1-${lab.profileId}`, lab.checkCmd)}
                          >
                            {copiedKey === `c1-${lab.profileId}` ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          Tier-1 offline alternative: {lab.offlineAlternative}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}
        </div>
      )}

      {/* Step 3: Code Comparisons, Deep Internals & GCP Guardrails */}
      {(showAllSections || activeStep === 3) && (
        <div
          id="chapter-step-panel-3"
          role={!showAllSections ? 'tabpanel' : undefined}
          aria-labelledby={!showAllSections ? 'chapter-step-tab-3' : undefined}
          className="chapter-step-pane"
        >
          {!hasCodeOrInternals && (
            <div className="panel">
              <p className="panel-subtitle">
                Proceed to Step 4 to check your mastery and unlock spaced-repetition cards.
              </p>
            </div>
          )}

          {chapter.codeComparisons.length > 0 && (
            <section className="stack" aria-label="Code Comparisons">
              {chapter.codeComparisons.map((cmp, idx) => (
                <div key={`${cmp.title}-${idx}`} className="panel">
                  <div className="panel-header">
                    <h2 className="panel-title">{cmp.title}</h2>
                    <span className="badge mono">{cmp.language}</span>
                  </div>
                  <div className="code-compare-grid">
                    <div className="code-compare-pane bad">
                      <div className="code-compare-head">
                        <span className="code-compare-label bad">
                          <AlertTriangleIcon size={13} />
                          <span>Naive: {cmp.badLabel}</span>
                        </span>
                      </div>
                      <CodeSample language={cmp.language} code={cmp.badCode} label={cmp.badLabel} />
                    </div>
                    <div className="code-compare-pane good">
                      <div className="code-compare-head">
                        <span className="code-compare-label good">
                          <CheckIcon size={13} />
                          <span>Production: {cmp.goodLabel}</span>
                        </span>
                      </div>
                      <CodeSample language={cmp.language} code={cmp.goodCode} label={cmp.goodLabel} />
                    </div>
                  </div>
                  <div className="callout">
                    <strong>Why this matters:</strong> <InlineText text={cmp.explanation} />
                  </div>
                </div>
              ))}
            </section>
          )}

          {chapter.internalsCallouts.length > 0 && (
            <section className="stack" aria-label="Deep Internals and Math">
              {chapter.internalsCallouts.map((callout, idx) => (
                <details key={`${callout.title}-${idx}`} className="internals-drawer">
                  <summary className="internals-summary">
                    <span>Deep Internals: {callout.title}</span>
                    <span className="badge badge-accent">
                      <span>Math &amp; Internals</span>
                      <ChevronDownIcon size={12} />
                    </span>
                  </summary>
                  <div className="internals-body">
                    <p style={{ margin: '10px 0 0', color: 'var(--text-secondary)' }}>
                      <InlineText text={callout.summary} />
                    </p>
                    {callout.formula && (
                      <div className="internals-formula-math">
                        <MathExpression expression={callout.formula} />
                      </div>
                    )}
                    <ul className="lesson-bullets">
                      {callout.deepDive.map((line, lIdx) => (
                        <li key={lIdx}>
                          <InlineText text={line} />
                        </li>
                      ))}
                    </ul>
                  </div>
                </details>
              ))}
            </section>
          )}

          {chapter.gcpNotes && (
            <section className="gcp-card" aria-label="GCP Cloud and Credit Guardrails">
              <div className="row-wrap">
                <span className="badge badge-accent">GCP / CLOUD BLUEPRINT</span>
                {chapter.gcpNotes.services.map((svc) => (
                  <span key={svc} className="badge">
                    {svc}
                  </span>
                ))}
              </div>
              <p style={{ margin: 0, color: 'var(--text-primary)' }}>
                <strong>Architecture Pattern:</strong> <InlineText text={chapter.gcpNotes.pattern} />
              </p>
              {chapter.gcpNotes.cloudCrosswalk && (
                <div
                  className="cloud-crosswalk-grid"
                  role="region"
                  aria-label="Multi-Cloud Crosswalk"
                >
                  <div className="cloud-crosswalk-item">
                    <strong>AWS</strong>
                    <span>
                      <InlineText text={chapter.gcpNotes.cloudCrosswalk.aws} />
                    </span>
                  </div>
                  <div className="cloud-crosswalk-item">
                    <strong>Azure</strong>
                    <span>
                      <InlineText text={chapter.gcpNotes.cloudCrosswalk.azure} />
                    </span>
                  </div>
                  {chapter.gcpNotes.cloudCrosswalk.altDataStack && (
                    <div className="cloud-crosswalk-item">
                      <strong>Data Stack</strong>
                      <span>
                        <InlineText text={chapter.gcpNotes.cloudCrosswalk.altDataStack} />
                      </span>
                    </div>
                  )}
                </div>
              )}
              {frugalLabProfile ? (
                <div className="callout callout-warn">
                  <strong>$10/mo GDP / $300 Trial Guardrail:</strong>{' '}
                  <InlineText text={chapter.gcpNotes.creditGuardrail} />
                </div>
              ) : (
                <details className="internals-drawer">
                  <summary className="internals-summary">
                    <span>Frugal Lab Profile Note ($10/mo GDP / $300 Trial Guardrail)</span>
                    <span className="badge">
                      <span>Budget Note</span>
                      <ChevronDownIcon size={12} />
                    </span>
                  </summary>
                  <div className="internals-body" style={{ paddingTop: 10 }}>
                    <div className="callout callout-warn">
                      <strong>$10/mo GDP / $300 Trial Guardrail:</strong>{' '}
                      <InlineText text={chapter.gcpNotes.creditGuardrail} />
                    </div>
                  </div>
                </details>
              )}
            </section>
          )}
        </div>
      )}

      {/* Step Footer Navigation (when in focused 1-step view on Steps 1-3) */}
      {!showAllSections && activeStep < 4 && (
        <div className="step-nav-footer">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={activeStep === 1}
            onClick={() => handleSelectStep((activeStep - 1) as 1 | 2 | 3 | 4)}
          >
            <ArrowLeftIcon />
            <span>Previous</span>
          </button>
          <span className="badge mono">Step {activeStep} of 4</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleSelectStep((activeStep + 1) as 1 | 2 | 3 | 4)}
          >
            <span>{['Explore experiments', 'Study the code', 'Take the quiz'][activeStep - 1]}</span>
            <ArrowRightIcon />
          </button>
        </div>
      )}

      {/* Step 4: Interactive Quiz Gate & Refresh Callback Unlock + Chapter Footer */}
      {(showAllSections || activeStep === 4) && (
        <div
          id="chapter-step-panel-4"
          role={!showAllSections ? 'tabpanel' : undefined}
          aria-labelledby={!showAllSections ? 'chapter-step-tab-4' : undefined}
          className="chapter-step-pane"
        >
          {!showAllSections && (
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleSelectStep(3)}
              >
                <ArrowLeftIcon />
                <span>Back to Code &amp; Internals</span>
              </button>
              <span className="badge mono">Step 4 of 4</span>
            </div>
          )}

          <section className="quiz-panel" aria-label="Chapter Mastery Check">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">Check your understanding</h2>
                <p className="panel-subtitle">
                  Score at least {passThreshold}/{Math.max(1, totalQuestions)} to mark{' '}
                  <code>{chapter.number}</code> complete and unlock {chapter.unlocksFlashcardIds.length}{' '}
                  flashcards.
                </p>
              </div>
              {isCompleted && <span className="badge badge-ok">Chapter Passed</span>}
            </div>

            {totalQuestions === 0 ? (
              <div className="row-wrap">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onPassQuiz(chapter.id, 1, 1)}
                >
                  Mark Chapter Complete
                </button>
              </div>
            ) : (
              <div className="stack">
                {(() => {
                  const revealAnswerKey = currentPassed || isCompleted;
                  return chapter.quiz.map((q, qIdx) => {
                    const selectedId = selectedAnswers[q.id];
                    const isCorrect = selectedId === q.correctOptionId;
                    const shuffledOptions = deterministicShuffleOptions(
                      `${chapter.id}:${q.id}:${attemptSeed}`,
                      q.options,
                    );
                    return (
                      <div key={q.id} id={`quiz-question-${qIdx}`} className="quiz-question-card" tabIndex={-1}>
                        <div className="row-wrap">
                          <strong>
                            Q{qIdx + 1}. <InlineText text={q.question} />
                          </strong>
                          {submitted && (
                            <span className={`badge ${isCorrect ? 'badge-ok' : 'badge-err'}`}>
                              {isCorrect ? (
                                <>
                                  <CheckIcon size={12} />
                                  <span>Correct</span>
                                </>
                              ) : (
                                <>
                                  <XMarkIcon size={12} />
                                  <span>Incorrect</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>

                        {q.codeSnippet && <pre className="code-block">{q.codeSnippet}</pre>}

                        <div className="quiz-options">
                          {shuffledOptions.map((opt, optIdx) => {
                            const displayLetter = String.fromCharCode(65 + optIdx);
                            const isChosen = selectedId === opt.id;
                            const isRightOption = opt.id === q.correctOptionId;
                            let optionClass = 'quiz-option-btn';
                            if (!submitted && isChosen) {
                              optionClass += ' selected';
                            } else if (submitted && revealAnswerKey && isRightOption) {
                              optionClass += ' correct';
                            } else if (submitted && !revealAnswerKey && isChosen && isRightOption) {
                              optionClass += ' correct';
                            } else if (submitted && isChosen && !isRightOption) {
                              optionClass += ' wrong';
                            }

                            const showExplanation =
                              submitted && (revealAnswerKey ? isChosen || isRightOption : isChosen);

                            return (
                              <div key={opt.id} className="stack" style={{ gap: 4 }}>
                                <button
                                  type="button"
                                  className={optionClass}
                                  aria-pressed={isChosen}
                                  disabled={submitted}
                                  onClick={() =>
                                    setSelectedAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                                  }
                                >
                                  <span className="quiz-option-key">{displayLetter}</span>
                                  <span>
                                    <InlineText text={opt.label} disableGlossary />
                                  </span>
                                </button>
                                {showExplanation && (
                                  <div className="quiz-explanation">
                                    <strong>
                                      {isRightOption && (revealAnswerKey || isChosen)
                                        ? 'Correct Answer:'
                                        : 'Your Choice:'}
                                    </strong>{' '}
                                    <InlineText text={opt.explanation} />
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  });
                })()}

                <nav aria-label="Jump to a quiz question" className="row-wrap">
                  {chapter.quiz.map((question, i) => {
                    const chosen = selectedAnswers[question.id];
                    const status = submitted
                      ? (chosen === question.correctOptionId ? 'right' : 'wrong')
                      : (chosen ? 'answered' : 'unanswered');
                    return <button key={question.id} type="button" className={`ax-qnav-dot is-${status}`}
                      aria-label={`Question ${i + 1}, ${status}`} onClick={() => focusQuestion(i)}>
                      {i + 1}
                    </button>;
                  })}
                  {!submitted && !allAnswered && (
                    <button className="btn btn-secondary btn-sm" type="button"
                      onClick={() => focusQuestion(chapter.quiz.findIndex(q => !selectedAnswers[q.id]))}>
                      First unanswered
                    </button>
                  )}
                </nav>
                <div className="stack" aria-live="polite">
                  <div className="row-wrap">
                    {!submitted ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={!allAnswered}
                        onClick={handleSubmitQuiz}
                      >
                        Submit Quiz ({Object.keys(selectedAnswers).length}/{totalQuestions} answered)
                      </button>
                    ) : (
                      <>
                        <span className={`badge ${currentPassed ? 'badge-ok' : 'badge-err'}`}>
                          Score: {currentScore}/{totalQuestions} (
                          {currentPassed ? 'PASSED' : `Need ${passThreshold}/${totalQuestions}`})
                        </span>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={handleRetakeQuiz}
                        >
                          Retake Quiz
                        </button>
                      </>
                    )}
                  </div>

                  {submitted && !currentPassed && !isCompleted && (
                    <div className="callout callout-warn">
                      Options reshuffle on retake &mdash; review your missed questions and try again.
                    </div>
                  )}

                  {(currentPassed || isCompleted) && chapter.unlocksFlashcardIds.length > 0 && (
                    <div className="unlock-banner">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <strong>
                          Unlocked {chapter.unlocksFlashcardIds.length} flashcards
                        </strong>
                        <div className="row-wrap">
                          {chapter.unlocksFlashcardIds.map((cardId) => (
                            <span key={cardId} className="badge mono badge-ok">
                              {cardId}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onJumpToTrack('refresh')}
                      >
                        <span>Review flashcards</span>
                        <ArrowRightIcon />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          <footer className="chapter-footer-nav">
            <div>
              {prevChapter && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => onSelectChapter(prevChapter.id)}
                >
                  <ArrowLeftIcon />
                  <span>
                    {prevChapter.number}: {prevChapter.title}
                  </span>
                </button>
              )}
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onOpenCapstone(act.capstoneId)}
              >
                Go to Unit {act.number} Capstone
              </button>
              {nextChapter && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => onSelectChapter(nextChapter.id)}
                >
                  <span>
                    Next: {nextChapter.number}: {nextChapter.title}
                  </span>
                  <ArrowRightIcon />
                </button>
              )}
            </div>
          </footer>
        </div>
      )}
      </div>
    </GlossaryProvider>
  );
}
