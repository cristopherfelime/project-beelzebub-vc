import { useEffect, useMemo, useState } from 'react';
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
  focusMode = false,
  onToggleFocusMode,
  onBackToRoadmap,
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
  focusMode?: boolean;
  onToggleFocusMode?: () => void;
  onBackToRoadmap: () => void;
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
      {/* Compact Header & Unit Navigation */}
      <div className="panel">
        <div className="chapter-breadcrumb">
          <div className="row-wrap">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToRoadmap}>
              &lt;- Roadmap
            </button>
            <span className="badge">
              Unit {act.number}: {act.title}
            </span>
            <span className="kbd-chip">{chapter.number}</span>
            <span className="badge">~{chapter.estimatedMinutes} min</span>
            {isCompleted ? (
              <span className="badge badge-ok">[COMPLETED]</span>
            ) : (
              <span className="badge badge-warn">[IN PROGRESS]</span>
            )}
            {savedQuiz && (
              <span className="badge badge-accent">
                Quiz {savedQuiz.score}/{savedQuiz.total}
              </span>
            )}
          </div>

          <div className="row-wrap">
            {onToggleFocusMode && (
              <button
                type="button"
                className={`btn btn-secondary btn-sm ${focusMode ? 'active' : ''}`}
                aria-pressed={focusMode}
                onClick={onToggleFocusMode}
              >
                {focusMode ? 'Exit Focus' : 'Focus Mode'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onOpenCapstone(act.capstoneId)}
            >
              Unit {act.number} Capstone -&gt;
            </button>
          </div>
        </div>

        <div>
          <h2 style={{ margin: '4px 0 2px', fontSize: 21, fontWeight: 800 }}>
            {chapter.number} - {chapter.title}
          </h2>
          <p className="panel-subtitle">{chapter.subtitle}</p>
        </div>

        <div className="chapter-nav-strip" role="navigation" aria-label={`Unit ${act.number} Chapters`}>
          {act.chapters.map((sibling) => {
            const sibDone = progress.completedChapters.includes(sibling.id);
            const sibActive = sibling.id === chapter.id;
            return (
              <button
                key={sibling.id}
                type="button"
                className={`chapter-pill ${sibActive ? 'active' : ''} ${sibDone ? 'done' : ''}`}
                aria-current={sibActive ? 'page' : undefined}
                onClick={() => onSelectChapter(sibling.id)}
              >
                {sibling.number} {sibDone ? '[OK]' : ''}
              </button>
            );
          })}
        </div>
      </div>

      {/* Focused 4-Step Study Stepper */}
      <nav className="chapter-stepper-bar" aria-label="Chapter Study Steps">
        <button
          type="button"
          className={`chapter-step-btn ${!showAllSections && activeStep === 1 ? 'active' : ''}`}
          aria-pressed={!showAllSections && activeStep === 1}
          onClick={() => {
            setShowAllSections(false);
            handleSelectStep(1);
          }}
        >
          1. Story &amp; Concepts
        </button>
        <button
          type="button"
          className={`chapter-step-btn ${!showAllSections && activeStep === 2 ? 'active' : ''}`}
          aria-pressed={!showAllSections && activeStep === 2}
          onClick={() => {
            setShowAllSections(false);
            handleSelectStep(2);
          }}
        >
          2. Visuals &amp; Labs ({chapter.visuals.length})
        </button>
        <button
          type="button"
          className={`chapter-step-btn ${!showAllSections && activeStep === 3 ? 'active' : ''}`}
          aria-pressed={!showAllSections && activeStep === 3}
          onClick={() => {
            setShowAllSections(false);
            handleSelectStep(3);
          }}
        >
          3. Code &amp; Internals
        </button>
        <button
          type="button"
          className={`chapter-step-btn ${!showAllSections && activeStep === 4 ? 'active' : ''}`}
          aria-pressed={!showAllSections && activeStep === 4}
          onClick={() => {
            setShowAllSections(false);
            handleSelectStep(4);
          }}
        >
          4. Quiz &amp; Unlock {isCompleted ? '[OK]' : ''}
        </button>

        <span className="spacer" />

        <button
          type="button"
          className={`pill ${showAllSections ? 'active' : ''}`}
          aria-pressed={showAllSections}
          onClick={() => setShowAllSections((prev) => !prev)}
        >
          {showAllSections ? 'Step View' : 'Full Scroll'}
        </button>
      </nav>

      {/* Step 1: Pain-First Incident Hook + Core Sections */}
      {(showAllSections || activeStep === 1) && (
        <div className="chapter-step-pane">
          <section className="pain-first-card" aria-label="Production Failure Scenario">
            <span className="pain-first-kicker">PAIN-FIRST PRODUCTION FAILURE</span>
            <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{chapter.painFirst.headline}</h3>
            <p style={{ margin: 0, color: 'var(--text-primary)', lineHeight: 1.6 }}>
              {chapter.painFirst.scenario}
            </p>
            <div className="pain-first-cost">
              <strong>Failure Cost:</strong> {chapter.painFirst.failureCost}
            </div>
          </section>

          {chapter.sections.map((section, idx) => (
            <section key={`${section.heading}-${idx}`} className="lesson-section">
              <h3>{section.heading}</h3>
              {section.paragraphs.map((paragraph, pIdx) => (
                <p key={pIdx}>{paragraph}</p>
              ))}
              {section.bullets && section.bullets.length > 0 && (
                <ul className="lesson-bullets">
                  {section.bullets.map((bullet, bIdx) => (
                    <li key={bIdx}>{bullet}</li>
                  ))}
                </ul>
              )}
              {section.takeaway && (
                <div className="takeaway-callout">
                  <strong>Key Takeaway:</strong> {section.takeaway}
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {/* Step 2: Interactive Visualizations & Hands-On Lab Bridge */}
      {(showAllSections || activeStep === 2) && (
        <div className="chapter-step-pane">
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
                <h3 className="panel-title">Hands-On Lab &amp; Exercise Bridge</h3>
                <span className="spacer" />
                {chapter.relatedLabTrack && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onJumpToTrack(chapter.relatedLabTrack!)}
                  >
                    Open {TRACK_LABELS[chapter.relatedLabTrack]} -&gt;
                  </button>
                )}
                {chapter.relatedDrillIds.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onJumpToTrack('chaos')}
                  >
                    Practice Chaos Drills -&gt;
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
                        {drillId} {solved ? '[SOLVED]' : ''}
                      </span>
                    );
                  })}
                </div>
              )}

              {chapter.relatedExercisePath && (
                <div className="row-wrap">
                  <span className="field-label">Local Toolchain Kata:</span>
                  <code className="kbd-chip">{chapter.relatedExercisePath}</code>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Step 3: Code Comparisons, Deep Internals & GCP Guardrails */}
      {(showAllSections || activeStep === 3) && (
        <div className="chapter-step-pane">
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
                    <h3 className="panel-title">{cmp.title}</h3>
                    <span className="badge mono">{cmp.language}</span>
                  </div>
                  <div className="code-compare-grid">
                    <div className="code-compare-pane bad">
                      <div className="code-compare-head">
                        <span style={{ color: '#fecaca' }}>[NAIVE] {cmp.badLabel}</span>
                        <span className="badge badge-err">Avoid</span>
                      </div>
                      <pre className="code-block">{cmp.badCode}</pre>
                    </div>
                    <div className="code-compare-pane good">
                      <div className="code-compare-head">
                        <span style={{ color: '#bbf7d0' }}>[PRODUCTION] {cmp.goodLabel}</span>
                        <span className="badge badge-ok">Use</span>
                      </div>
                      <pre className="code-block">{cmp.goodCode}</pre>
                    </div>
                  </div>
                  <div className="callout">
                    <strong>Why this matters:</strong> {cmp.explanation}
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
                    <span>[DEEP INTERNALS] {callout.title}</span>
                    <span className="badge badge-accent">Expand Math &amp; Internals</span>
                  </summary>
                  <div className="internals-body">
                    <p style={{ margin: '10px 0 0', color: 'var(--text-secondary)' }}>
                      {callout.summary}
                    </p>
                    {callout.formula && <pre className="internals-formula">{callout.formula}</pre>}
                    <ul className="lesson-bullets">
                      {callout.deepDive.map((line, lIdx) => (
                        <li key={lIdx}>{line}</li>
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
                <strong>Architecture Pattern:</strong> {chapter.gcpNotes.pattern}
              </p>
              <div className="callout callout-warn">
                <strong>$300 Credit Guardrail:</strong> {chapter.gcpNotes.creditGuardrail}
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
            &lt;- Previous Step
          </button>
          <span className="badge mono">Step {activeStep} of 4</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => handleSelectStep((activeStep + 1) as 1 | 2 | 3 | 4)}
          >
            Continue to Step {activeStep + 1} -&gt;
          </button>
        </div>
      )}

      {/* Step 4: Interactive Quiz Gate & Refresh Callback Unlock + Chapter Footer */}
      {(showAllSections || activeStep === 4) && (
        <div className="chapter-step-pane">
          {!showAllSections && (
            <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleSelectStep(3)}
              >
                &lt;- Back to Code &amp; Internals
              </button>
              <span className="badge mono">Step 4 of 4</span>
            </div>
          )}

          <section className="quiz-panel" aria-label="Chapter Mastery Check">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">Chapter Mastery Quiz Gate</h3>
                <p className="panel-subtitle">
                  Score at least {passThreshold}/{Math.max(1, totalQuestions)} to mark{' '}
                  <code>{chapter.number}</code> complete and unlock {chapter.unlocksFlashcardIds.length}{' '}
                  [Refresh Callback] flashcards.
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
                          Q{qIdx + 1}. {q.question}
                        </strong>
                        {submitted && (
                          <span className={`badge ${isCorrect ? 'badge-ok' : 'badge-err'}`}>
                            {isCorrect ? '[CORRECT]' : '[INCORRECT]'}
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
                                <span className="kbd-chip">{opt.id.toUpperCase()}</span>
                                <span>{opt.label}</span>
                              </button>
                              {submitted && (isChosen || isRightOption) && (
                                <div className="quiz-explanation">
                                  <strong>{isRightOption ? 'Correct Answer:' : 'Your Choice:'}</strong>{' '}
                                  {opt.explanation}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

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
                        [Refresh Callback] Unlocked {chapter.unlocksFlashcardIds.length} Spaced-Repetition Cards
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
                      Review in Refresh Callback -&gt;
                    </button>
                  </div>
                )}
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
                  &lt;- {prevChapter.number}: {prevChapter.title}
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
                  Next: {nextChapter.number}: {nextChapter.title} -&gt;
                </button>
              )}
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
