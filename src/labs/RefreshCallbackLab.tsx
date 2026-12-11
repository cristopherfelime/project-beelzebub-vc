import { useEffect, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { FLASHCARDS } from '../data/flashcards';
import { getDueCards } from '../state/progressStore';
import type { FlashcardTag, ProgressSnapshot, ReviewRating } from '../types/sandbox';

type TagFilter = 'all' | FlashcardTag;
type QueueMode = 'due' | 'all';

const TAG_FILTERS: { id: TagFilter; label: string }[] = [
  { id: 'all', label: 'All tags' },
  { id: 'de', label: 'DE' },
  { id: 'mlops', label: 'MLOps' },
  { id: 'genai', label: 'GenAI' },
  { id: 'rust', label: 'Rust' },
  { id: 'go', label: 'Go' },
  { id: 'scala', label: 'Scala' },
  { id: 'theory', label: 'Theory' },
  { id: 'git', label: 'Git' },
  { id: 'gcp', label: 'GCP' },
  { id: 'k8s', label: 'K8s' },
];

const RATING_BUTTONS: {
  rating: ReviewRating;
  label: string;
  sub: string;
  tone: string;
}[] = [
  { rating: 'again', label: 'Again', sub: 'Reset interval', tone: 'tone-err' },
  { rating: 'hard', label: 'Hard', sub: 'Short step', tone: 'tone-warn' },
  { rating: 'good', label: 'Good', sub: 'Standard SM-2', tone: 'tone-ok' },
  { rating: 'easy', label: 'Easy', sub: 'Boost ease', tone: 'tone-info' },
];

export function RefreshCallbackLab({
  cardReviews,
  onRateCard,
  unlockedCardIds,
  unlockAllCards = false,
  onToggleUnlockAll,
  hasCurriculumChapters = false,
}: {
  cardReviews: ProgressSnapshot['cardReviews'];
  onRateCard: (cardId: string, rating: ReviewRating) => void;
  unlockedCardIds?: Set<string>;
  unlockAllCards?: boolean;
  onToggleUnlockAll?: () => void;
  hasCurriculumChapters?: boolean;
}) {
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [queueMode, setQueueMode] = useState<QueueMode>('due');
  const [cardIndex, setCardIndex] = useState<number>(0);
  const [showHint, setShowHint] = useState<boolean>(false);
  const [showAnswer, setShowAnswer] = useState<boolean>(false);
  const [requireRecallTyping, setRequireRecallTyping] = useState<boolean>(true);
  const [recallDraft, setRecallDraft] = useState<string>('');
  const [sessionRated, setSessionRated] = useState<number>(0);

  const progressiveMode = Boolean(hasCurriculumChapters && unlockedCardIds);

  const unlockedCount = useMemo(() => {
    if (!unlockedCardIds) {
      return FLASHCARDS.length;
    }
    return FLASHCARDS.filter((card) => unlockedCardIds.has(card.id)).length;
  }, [unlockedCardIds]);

  const availableCards = useMemo(() => {
    if (!progressiveMode || unlockAllCards || !unlockedCardIds) {
      return FLASHCARDS;
    }
    return FLASHCARDS.filter((card) => unlockedCardIds.has(card.id));
  }, [progressiveMode, unlockAllCards, unlockedCardIds]);

  const filteredAllCards = useMemo(
    () =>
      tagFilter === 'all'
        ? availableCards
        : availableCards.filter((card) => card.tag === tagFilter),
    [availableCards, tagFilter],
  );

  const dueCards = useMemo(
    () => getDueCards(filteredAllCards, cardReviews),
    [filteredAllCards, cardReviews],
  );

  const activeQueue = queueMode === 'due' ? dueCards : filteredAllCards;
  const clampedIndex =
    activeQueue.length === 0 ? 0 : Math.min(cardIndex, activeQueue.length - 1);
  const activeCard = activeQueue[clampedIndex];

  const reviewedCount = useMemo(
    () =>
      filteredAllCards.filter((card) => cardReviews[card.id] !== undefined).length,
    [filteredAllCards, cardReviews],
  );

  const masteredCount = useMemo(
    () =>
      filteredAllCards.filter((card) => {
        const rev = cardReviews[card.id];
        return rev !== undefined && rev.repetitions >= 2 && rev.intervalDays >= 6;
      }).length,
    [filteredAllCards, cardReviews],
  );

  const masteredPct =
    filteredAllCards.length > 0
      ? Math.round((masteredCount / filteredAllCards.length) * 100)
      : 0;

  const resetRevealState = () => {
    setShowHint(false);
    setShowAnswer(false);
    setRecallDraft('');
  };

  useEffect(() => {
    setShowHint(false);
    setShowAnswer(false);
    setRecallDraft('');
  }, [activeCard?.id]);

  const handleTagChange = (nextTag: TagFilter) => {
    setTagFilter(nextTag);
    setCardIndex(0);
    resetRevealState();
  };

  const handleQueueModeChange = (nextMode: QueueMode) => {
    setQueueMode(nextMode);
    setCardIndex(0);
    resetRevealState();
  };

  const handleRate = (cardId: string, rating: ReviewRating) => {
    onRateCard(cardId, rating);
    setSessionRated((prev) => prev + 1);
    resetRevealState();
    if (queueMode === 'all' && activeQueue.length > 0) {
      setCardIndex((prev) => (prev + 1) % activeQueue.length);
    } else {
      setCardIndex(0);
    }
  };

  const handleToggleUnlockAll = () => {
    if (!onToggleUnlockAll) {
      return;
    }
    setCardIndex(0);
    resetRevealState();
    onToggleUnlockAll();
  };

  const activeReview = activeCard ? cardReviews[activeCard.id] : undefined;
  const trimmedRecall = recallDraft.trim();
  const settingsSummary = [
    tagFilter === 'all' ? 'All tags' : (TAG_FILTERS.find((t) => t.id === tagFilter)?.label ?? tagFilter),
    requireRecallTyping ? 'typed recall' : 'quick flip',
    progressiveMode ? (unlockAllCards ? 'full deck' : `${unlockedCount} unlocked`) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="stack ax-page">
      <section className="panel lx ax-hero" aria-labelledby="flashcards-title">
        <div className="ax-hero-head">
          <div>
            <h2 id="flashcards-title" className="lx-title">Review queue</h2>
            <p className="lx-lede">
              Recall from memory, compare with the canonical answer, then rate yourself. SM-2
              schedules the next review.
            </p>
          </div>
          <dl className="ax-score" aria-label="Due now">
            <dt>Due now</dt>
            <dd>{dueCards.length}</dd>
          </dl>
        </div>

        <dl className="lx-stats ax-stats">
          <div className="lx-stat">
            <dt>Reviewed</dt>
            <dd>{reviewedCount}</dd>
          </div>
          <div className="lx-stat">
            <dt>Mastered (6d+)</dt>
            <dd>{masteredCount}</dd>
          </div>
          <div className="lx-stat">
            <dt>In this deck</dt>
            <dd>{filteredAllCards.length}</dd>
          </div>
          <div className="lx-stat">
            <dt>Rated this session</dt>
            <dd>{sessionRated}</dd>
          </div>
        </dl>
        <div
          className="ax-meter tone-ok"
          role="progressbar"
          aria-label="Cards mastered"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={masteredPct}
          aria-valuetext={`${masteredCount} of ${filteredAllCards.length} mastered`}
        >
          <span style={{ width: `${masteredPct}%` }} />
        </div>

        <div className="ax-toolbar">
          <div className="lx-segmented ax-segmented" role="group" aria-label="Flashcard queue mode">
            <button
              type="button"
              aria-pressed={queueMode === 'due'}
              className="lx-seg"
              onClick={() => handleQueueModeChange('due')}
            >
              Due now ({dueCards.length})
            </button>
            <button
              type="button"
              aria-pressed={queueMode === 'all'}
              className="lx-seg"
              onClick={() => handleQueueModeChange('all')}
            >
              All cards ({filteredAllCards.length})
            </button>
          </div>
        </div>

        <details className="ax-disclosure">
          <summary>
            <span className="ax-disclosure-title">Deck settings</span>
            <span className="ax-disclosure-meta">{settingsSummary}</span>
          </summary>
          <div className="ax-disclosure-body">
            <div className="ax-field">
              <span className="ax-field-label" id="flashcard-tag-label">Tag</span>
              <div
                className="lx-segmented ax-chips"
                role="group"
                aria-labelledby="flashcard-tag-label"
              >
                {TAG_FILTERS.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={tagFilter === tag.id}
                    className="lx-chip"
                    onClick={() => handleTagChange(tag.id)}
                  >
                    {tag.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="ax-check">
              <input
                type="checkbox"
                checked={requireRecallTyping}
                onChange={(e) => setRequireRecallTyping(e.target.checked)}
              />
              Require typed recall before revealing
            </label>
            {progressiveMode && (
              <div className="ax-inline-actions">
                <span className="lx-hint">
                  {unlockedCount} / {FLASHCARDS.length} unlocked by chapters
                  {unlockAllCards ? ' · free review mode is on' : ''}
                </span>
                {onToggleUnlockAll && (
                  <button
                    type="button"
                    className={`lx-btn ${unlockAllCards ? '' : 'lx-btn-go'}`}
                    onClick={handleToggleUnlockAll}
                  >
                    {unlockAllCards
                      ? 'Use chapter-unlocked cards only'
                      : 'Unlock all cards (free review)'}
                  </button>
                )}
              </div>
            )}
          </div>
        </details>
      </section>

      {!activeCard ? (
        progressiveMode && !unlockAllCards && availableCards.length === 0 ? (
          <section className="panel lx">
            <div className="lx-verdict tone-warn">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">
                  0 / {FLASHCARDS.length} flashcards unlocked yet
                </p>
                <p className="lx-verdict-body">
                  Pass chapter quiz gates in the Academy Roadmap to unlock cards, or open the full
                  deck for free review.
                </p>
              </div>
              {onToggleUnlockAll && (
                <button type="button" className="lx-btn lx-btn-go" onClick={handleToggleUnlockAll}>
                  Unlock all cards
                </button>
              )}
            </div>
          </section>
        ) : progressiveMode && !unlockAllCards && filteredAllCards.length === 0 ? (
          <section className="panel lx">
            <div className="lx-verdict tone-info">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">No unlocked cards in this tag yet</p>
                <p className="lx-verdict-body">
                  Switch to all tags, clear more chapters in this track, or enable free review.
                </p>
              </div>
              <div className="ax-actions">
                <button type="button" className="lx-btn" onClick={() => handleTagChange('all')}>
                  Show all tags
                </button>
                {onToggleUnlockAll && (
                  <button type="button" className="lx-btn lx-btn-go" onClick={handleToggleUnlockAll}>
                    Unlock all cards
                  </button>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section className="panel lx">
            <div className="lx-verdict tone-ok">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">Queue caught up</p>
                <p className="lx-verdict-body">
                  Nothing is due in this deck. Browse all cards for extra practice or pick another
                  tag in deck settings.
                </p>
              </div>
              <button
                type="button"
                className="lx-btn lx-btn-go"
                onClick={() => handleQueueModeChange('all')}
              >
                Browse all {filteredAllCards.length} cards
              </button>
            </div>
          </section>
        )
      ) : (
        <article className="panel lx ax-task ax-flashcard" aria-labelledby="flashcard-prompt">
          <div className="ax-card-top">
            <div className="ax-tags">
              <span className="ax-tag">{activeCard.tag.toUpperCase()}</span>
              {activeReview ? (
                <span className="ax-tag tone-ok">
                  {activeReview.repetitions} reps · {activeReview.intervalDays}d · ease{' '}
                  {activeReview.easeFactor.toFixed(2)}
                </span>
              ) : (
                <span className="ax-tag tone-warn">New card</span>
              )}
            </div>
            <div className="ax-nav" role="group" aria-label="Card navigation">
              <button
                type="button"
                className="lx-btn"
                disabled={activeQueue.length <= 1}
                onClick={() => {
                  resetRevealState();
                  setCardIndex((prev) =>
                    (prev - 1 + activeQueue.length) % activeQueue.length,
                  );
                }}
              >
                Prev
              </button>
              <span className="ax-nav-count" aria-live="polite">
                {clampedIndex + 1} / {activeQueue.length}
              </span>
              <button
                type="button"
                className="lx-btn"
                disabled={activeQueue.length <= 1}
                onClick={() => {
                  resetRevealState();
                  setCardIndex((prev) => (prev + 1) % activeQueue.length);
                }}
              >
                Skip
              </button>
            </div>
          </div>

          <div className="ax-prompt-card">
            <p className="ax-eyebrow">{showAnswer ? 'Prompt' : 'Recall this'}</p>
            <h3 id="flashcard-prompt" className="ax-prompt">
              {activeCard.prompt}
            </h3>
          </div>

          {!showAnswer && (
            <div className="ax-work">
              {requireRecallTyping && (
                <>
                  <label className="ax-field-label" htmlFor="flashcard-recall-input">
                    Your answer, from memory
                  </label>
                  <textarea
                    id="flashcard-recall-input"
                    className="input ax-textarea"
                    rows={4}
                    aria-describedby="flashcard-recall-hint"
                    placeholder="Write what you remember..."
                    value={recallDraft}
                    onChange={(e) => setRecallDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && trimmedRecall.length > 0) {
                        e.preventDefault();
                        setShowAnswer(true);
                      }
                    }}
                  />
                  <p className="lx-hint" id="flashcard-recall-hint">
                    Ctrl/Cmd + Enter reveals the answer once you have written something.
                  </p>
                </>
              )}
              <div className="ax-actions">
                <button
                  type="button"
                  className="lx-btn lx-btn-go"
                  disabled={requireRecallTyping && trimmedRecall.length === 0}
                  onClick={() => setShowAnswer(true)}
                >
                  Reveal answer
                </button>
                {requireRecallTyping && trimmedRecall.length === 0 && (
                  <button type="button" className="lx-btn" onClick={() => setShowAnswer(true)}>
                    Draw a blank &mdash; reveal anyway
                  </button>
                )}
                <button
                  type="button"
                  className="lx-btn"
                  aria-expanded={showHint}
                  aria-controls="flashcard-hint"
                  onClick={() => setShowHint((prev) => !prev)}
                >
                  {showHint ? 'Hide hint' : 'Show hint'}
                </button>
              </div>
            </div>
          )}

          {showHint && (
            <div id="flashcard-hint" className="lx-verdict tone-info">
              <div className="lx-verdict-text">
                <p className="lx-verdict-title">Hint</p>
                <p className="lx-verdict-body">{activeCard.hint}</p>
              </div>
            </div>
          )}

          {showAnswer && (
            <div className="ax-reveal">
              <div className={`ax-compare ${trimmedRecall.length > 0 ? 'has-recall' : ''}`}>
                {trimmedRecall.length > 0 && (
                  <section className="ax-compare-pane">
                    <p className="ax-eyebrow">Your recall</p>
                    <p className="ax-compare-body ax-prewrap">{trimmedRecall}</p>
                  </section>
                )}
                <section className="ax-compare-pane tone-ok">
                  <p className="ax-eyebrow">Canonical answer</p>
                  <p className="ax-compare-body">{activeCard.answer}</p>
                </section>
              </div>
              <div className="lx-verdict tone-warn">
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">Production pitfall</p>
                  <p className="lx-verdict-body">{activeCard.pitfall}</p>
                </div>
              </div>
              {!showHint && (
                <button
                  type="button"
                  className="lx-btn ax-self-start"
                  aria-expanded={showHint}
                  aria-controls="flashcard-hint"
                  onClick={() => setShowHint(true)}
                >
                  Show hint
                </button>
              )}

              <fieldset className="ax-rating">
                <legend className="ax-field-label">How well did you recall it?</legend>
                <div className="ax-rating-grid">
                  {RATING_BUTTONS.map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      className={`ax-rate ${btn.tone}`}
                      onClick={() => handleRate(activeCard.id, btn.rating)}
                    >
                      <span className="ax-rate-label">{btn.label}</span>
                      <span className="ax-rate-sub">{btn.sub}</span>
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
        </article>
      )}

      {activeCard && (
        <AiStudioTip
          title={`Verbal Active-Recall & Curveball Sparring (${activeCard.tag.toUpperCase()} Card)`}
          why="Go beyond passive flipping: paste this flashcard topic into Google AI Studio to defend your recall out loud and handle follow-up interview curveballs at zero Antigravity quota cost."
          guardrail="Ask AI Studio to wait for your explanation before revealing activeCard.answer from src/data/flashcards.ts."
          prompt={`I am reviewing Beelzebub flashcard ${activeCard.id} (${activeCard.tag}): "${activeCard.prompt}".\nDo NOT reveal activeCard.answer yet. Read my typed recall below, tell me if I missed any critical nuance or production pitfall, and hit me with 1 hard follow-up interview question:\n\nMy recall: [paste your explanation here]`}
        />
      )}
    </div>
  );
}
