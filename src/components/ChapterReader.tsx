import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { InlineText } from './InlineText';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ChevronDownIcon,
  XMarkIcon,
} from './UiIcons';
import type { ActDefinition, ChapterDefinition } from '../curriculum/types';
import { getQuizPassThreshold } from '../state/progressStore';
import type { ProgressSnapshot, TrackId } from '../types/sandbox';
import { VisualSpecRenderer } from './VisualDiagrams';

const TRACK_LABELS: Record<TrackId, string> = {
  de: 'Data Engineering Lab',
  mlops: 'MLOps & GenAI Lab',
  'rust-go': 'Rust & Go Lab',
  'scala-spark': 'Scala, Spark & JVM Lab',
  'git-cloud': 'Git & GCP Cloud Lab',
  chaos: 'Chaos Drills Arena',
  refresh: 'Refresh Callback Deck',
};

export function ChapterReader({
  act,
  chapter,
  allActs,
  progress,
  onSelectChapter,
  onOpenCapstone,
  onPassQuiz,
  onJumpToTrack,
  onCompleteActivity,
}: {
  act: ActDefinition;
  chapter: ChapterDefinition;
  allActs: ActDefinition[];
  progress: ProgressSnapshot;
  onSelectChapter: (chapterId: string) => void;
  onOpenCapstone: (capstoneId: string) => void;
  onPassQuiz: (chapterId: string, score: number, total: number) => void;
  onJumpToTrack: (track: TrackId) => void;
  onCompleteActivity: (activityId: string) => void;
}) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);
  const [showAllSections, setShowAllSections] = useState<boolean>(false);
  const stepTabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    setSelectedAnswers({});
    setSubmitted(false);
    setActiveStep(1);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [chapter.id]);

  const handleSelectStep = (step: 1 | 2 | 3 | 4) => {
    setActiveStep(step);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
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

  const handleRetakeQuiz = () => {
    setSelectedAnswers({});
    setSubmitted(false);
  };

  const hasBridge = Boolean(
    chapter.relatedLabTrack ||
      chapter.relatedDrillIds.length > 0 ||
      chapter.relatedExercisePath,
  );
  const hasCodeOrInternals =
    chapter.codeComparisons.length > 0 ||
    chapter.internalsCallouts.length > 0 ||
    Boolean(chapter.gcpNotes);

  return (
    <div className="chapter-shell">
      {/* Unboxed Editorial Chapter Header & Sibling Strip */}
      <header className="chapter-header">
        <div className="chapter-header-top">
          <div className="chapter-header-main stack" style={{ gap: 6 }}>
            <h1 className="chapter-title">
              {chapter.number}: {chapter.title}
            </h1>
            <p className="chapter-subtitle">{chapter.subtitle}</p>
            <div className="chapter-meta-line">
              <span>~{chapter.estimatedMinutes} min read</span>
              <span aria-hidden="true">&middot;</span>
              <span className={`badge ${isCompleted ? 'badge-ok' : 'badge-warn'}`}>
                {isCompleted ? (
                  <>
                    <CheckIcon size={12} />
                    <span>Completed</span>
                  </>
                ) : (
                  'In Progress'
                )}
              </span>
              {savedQuiz && (
                <>
                  <span aria-hidden="true">&middot;</span>
                  <span className="mono">
                    Quiz {savedQuiz.score}/{savedQuiz.total}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onOpenCapstone(act.capstoneId)}
          >
            <span>Unit {act.number} Capstone</span>
            <ArrowRightIcon />
          </button>
        </div>

        <nav className="chapter-nav-strip" aria-label={`Unit ${act.number} Chapters`}>
          {act.chapters.map((sibling) => {
            const sibDone = progress.completedChapters.includes(sibling.id);
            const sibActive = sibling.id === chapter.id;
            return (
              <button
                key={sibling.id}
                type="button"
                title={`${sibling.number}: ${sibling.title}`}
                className={`chapter-pill ${sibActive ? 'active' : ''} ${sibDone ? 'done' : ''}`}
                aria-current={sibActive ? 'page' : undefined}
                onClick={() => onSelectChapter(sibling.id)}
              >
                <span>{sibling.number}</span>
                {sibDone && <CheckIcon size={12} />}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Focused 4-Step Study Stepper (WAI-ARIA Tablist + Full Scroll Toggle) */}
      <div className="chapter-stepper-bar">
        <div className="chapter-stepper-tabs" role="tablist" aria-label="Chapter Study Steps">
          {(
            [
              { id: 1, label: '1. Story & Concepts' },
              { id: 2, label: `2. Visuals & Labs (${chapter.visuals.length})` },
              { id: 3, label: '3. Code & Internals' },
              { id: 4, label: '4. Quiz & Unlock' },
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
                role="tab"
                aria-selected={selected}
                aria-controls={`chapter-step-panel-${tab.id}`}
                tabIndex={!showAllSections && !selected ? -1 : 0}
                className={`chapter-step-btn ${selected ? 'active' : ''}`}
                onKeyDown={(e) => handleStepTabKeyDown(e, tab.id)}
                onClick={() => {
                  setShowAllSections(false);
                  handleSelectStep(tab.id);
                }}
              >
                <span>{tab.label}</span>
                {tab.id === 4 && isCompleted && <CheckIcon size={13} />}
              </button>
            );
          })}
        </div>

        <span className="spacer" />

        <button
          type="button"
          className={`pill chapter-view-toggle ${showAllSections ? 'active' : ''}`}
          aria-pressed={showAllSections}
          onClick={() => setShowAllSections((prev) => !prev)}
        >
          {showAllSections ? 'Step View' : 'Full Scroll'}
        </button>
      </div>

      {/* Step 1: Pain-First Incident Hook + Core Sections */}
      {(showAllSections || activeStep === 1) && (
        <div
          id="chapter-step-panel-1"
          role={!showAllSections ? 'tabpanel' : undefined}
          aria-labelledby={!showAllSections ? 'chapter-step-tab-1' : undefined}
          className="chapter-step-pane"
        >
          <section className="pain-first-card" aria-label="Production Failure Scenario">
            <div className="pain-first-badge">
              <AlertTriangleIcon size={13} />
              <span>Production Failure</span>
            </div>
            <h2 className="pain-first-heading">
              <InlineText text={chapter.painFirst.headline} />
            </h2>
            <p style={{ margin: 0, color: 'var(--text-primary)', lineHeight: 1.6 }}>
              <InlineText text={chapter.painFirst.scenario} />
            </p>
            <div className="pain-first-cost">
              <strong>Failure Cost:</strong> <InlineText text={chapter.painFirst.failureCost} />
            </div>
          </section>

          {chapter.sections.map((section, idx) => (
            <section key={`${section.heading}-${idx}`} className="lesson-section">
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
              {chapter.visuals.map((spec) => (
                <VisualSpecRenderer
                  key={spec.id}
                  spec={spec}
                  completedActivities={progress.completedActivities}
                  onCompleteActivity={onCompleteActivity}
                  onJumpToTrack={onJumpToTrack}
                />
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
                <h2 className="panel-title">Hands-On Lab &amp; Exercise Bridge</h2>
                <span className="spacer" />
                {chapter.relatedLabTrack && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onJumpToTrack(chapter.relatedLabTrack!)}
                  >
                    <span>Open {TRACK_LABELS[chapter.relatedLabTrack]}</span>
                    <ArrowRightIcon />
                  </button>
                )}
                {chapter.relatedDrillIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onJumpToTrack('chaos')}
                  >
                    <span>Practice Chaos Drills</span>
                    <ArrowRightIcon />
                  </button>
                )}
              </div>

              {chapter.relatedDrillIds.length > 0 && (
                <div className="row-wrap">
                  <span className="field-label">Related Chaos Drills:</span>
                  {chapter.relatedDrillIds.map((drillId) => {
                    const solved = progress.solvedDrills[drillId] !== undefined;
                    return (
                      <span key={drillId} className={`badge mono ${solved ? 'badge-ok' : ''}`}>
                        <span>{drillId}</span>
                        {solved && (
                          <>
                            <CheckIcon size={12} />
                            <span>Solved</span>
                          </>
                        )}
                      </span>
                    );
                  })}
                </div>
              )}

              {chapter.relatedExercisePath && (
                <div className="row-wrap">
                  <span className="field-label">Local Toolchain Kata:</span>
                  <code className="inline-path-code">{chapter.relatedExercisePath}</code>
                </div>
              )}
            </section>
          )}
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
                        <span className="badge badge-err">Avoid</span>
                      </div>
                      <pre className="code-block">{cmp.badCode}</pre>
                    </div>
                    <div className="code-compare-pane good">
                      <div className="code-compare-head">
                        <span className="code-compare-label good">
                          <CheckIcon size={13} />
                          <span>Production: {cmp.goodLabel}</span>
                        </span>
                        <span className="badge badge-ok">Use</span>
                      </div>
                      <pre className="code-block">{cmp.goodCode}</pre>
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
                    {callout.formula && <pre className="internals-formula">{callout.formula}</pre>}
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
              <div className="callout callout-warn">
                <strong>$300 Credit Guardrail:</strong>{' '}
                <InlineText text={chapter.gcpNotes.creditGuardrail} />
              </div>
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
            <span>Previous Step</span>
          </button>
          <span className="badge mono">Step {activeStep} of 4</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleSelectStep((activeStep + 1) as 1 | 2 | 3 | 4)}
          >
            <span>Continue to Step {activeStep + 1}</span>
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
                <h2 className="panel-title">Chapter Mastery Quiz Gate</h2>
                <p className="panel-subtitle">
                  Score at least {passThreshold}/{Math.max(1, totalQuestions)} to mark{' '}
                  <code>{chapter.number}</code> complete and unlock {chapter.unlocksFlashcardIds.length}{' '}
                  Refresh Callback flashcards.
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
                {chapter.quiz.map((q, qIdx) => {
                  const selectedId = selectedAnswers[q.id];
                  const isCorrect = selectedId === q.correctOptionId;
                  return (
                    <div key={q.id} className="quiz-question-card">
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
                        {q.options.map((opt) => {
                          const isChosen = selectedId === opt.id;
                          const isRightOption = opt.id === q.correctOptionId;
                          let optionClass = 'quiz-option-btn';
                          if (!submitted && isChosen) {
                            optionClass += ' selected';
                          } else if (submitted && isRightOption) {
                            optionClass += ' correct';
                          } else if (submitted && isChosen && !isRightOption) {
                            optionClass += ' wrong';
                          }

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
                                <span className="quiz-option-key">{opt.id.toUpperCase()}</span>
                                <span>
                                  <InlineText text={opt.label} />
                                </span>
                              </button>
                              {submitted && (isChosen || isRightOption) && (
                                <div className="quiz-explanation">
                                  <strong>{isRightOption ? 'Correct Answer:' : 'Your Choice:'}</strong>{' '}
                                  <InlineText text={opt.explanation} />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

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

                  {(currentPassed || isCompleted) && chapter.unlocksFlashcardIds.length > 0 && (
                    <div className="unlock-banner">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <strong>
                          Refresh Callback: Unlocked {chapter.unlocksFlashcardIds.length} Spaced-Repetition Cards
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
                        <span>Review in Refresh Callback</span>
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
  );
}
