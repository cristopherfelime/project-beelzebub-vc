import { useMemo, useState } from 'react';
import { FLASHCARDS } from '../data/flashcards';
import { getDueCards } from '../state/progressStore';
import type { FlashcardTag, ProgressSnapshot, ReviewRating } from '../types/sandbox';

type TagFilter = 'all' | FlashcardTag;
type QueueMode = 'due' | 'all';

const TAG_FILTERS: { id: TagFilter; label: string }[] = [
  { id: 'all', label: 'All Tags' },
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
  btnClass: string;
}[] = [
  { rating: 'again', label: 'Again', sub: 'Reset interval', btnClass: 'btn-danger' },
  { rating: 'hard', label: 'Hard', sub: 'Short step', btnClass: 'btn-secondary' },
  { rating: 'good', label: 'Good', sub: 'Standard SM-2', btnClass: 'btn-primary' },
  { rating: 'easy', label: 'Easy', sub: 'Boost ease', btnClass: 'btn-secondary' },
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

  const resetRevealState = () => {
    setShowHint(false);
    setShowAnswer(false);
  };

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
    resetRevealState();
    if (queueMode === 'all' && activeQueue.length > 0) {
      setCardIndex((prev) => (prev + 1) % activeQueue.length);
    } else {
      setCardIndex(0);
    }
  };

  const activeReview = activeCard ? cardReviews[activeCard.id] : undefined;

  return (
    <div className="stack">
      <div className="panel stack">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">[Refresh Callback] Spaced Repetition Flashcards</h2>
            <p className="panel-subtitle">
              Active-recall drills across DE, MLOps, GenAI, Rust, Go, Scala, Git, GCP, K8s, and
              Distributed Systems Theory using SM-2 scheduling.
            </p>
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className={`pill ${queueMode === 'due' ? 'active' : ''}`}
              onClick={() => handleQueueModeChange('due')}
            >
              Due Now ({dueCards.length})
            </button>
            <button
              type="button"
              className={`pill ${queueMode === 'all' ? 'active' : ''}`}
              onClick={() => handleQueueModeChange('all')}
            >
              All Cards ({filteredAllCards.length})
            </button>
          </div>
        </div>

        {progressiveMode && (
          <div className="row-wrap">
            <span className="badge badge-accent">
              {unlockedCount} / {FLASHCARDS.length} unlocked by chapters
            </span>
            {unlockAllCards && (
              <span className="badge badge-warn">Free Review Mode (All Cards)</span>
            )}
            {onToggleUnlockAll && (
              <button
                type="button"
                className={`btn btn-sm ${unlockAllCards ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => {
                  setCardIndex(0);
                  resetRevealState();
                  onToggleUnlockAll();
                }}
              >
                {unlockAllCards
                  ? 'Use Chapter-Unlocked Cards Only'
                  : 'Unlock All Cards (Free Review Mode)'}
              </button>
            )}
          </div>
        )}

        <div className="row-wrap">
          {TAG_FILTERS.map((tag) => (
            <button
              key={tag.id}
              type="button"
              className={`pill ${tagFilter === tag.id ? 'active' : ''}`}
              onClick={() => handleTagChange(tag.id)}
            >
              {tag.label}
            </button>
          ))}
        </div>
      </div>

      <div className="metric-grid">
        <div className="metric-card">
          <div className="metric-value">{dueCards.length}</div>
          <div className="metric-label">Due Now</div>
        </div>
        <div className="metric-card">
          <div className="metric-value">{reviewedCount}</div>
          <div className="metric-label">Reviewed</div>
        </div>
        <div className="metric-card">
          <div className="metric-value">{masteredCount}</div>
          <div className="metric-label">Mastered (6d+)</div>
        </div>
        <div className="metric-card">
          <div className="metric-value">{filteredAllCards.length}</div>
          <div className="metric-label">Cards in Filter</div>
        </div>
      </div>

      {!activeCard ? (
        progressiveMode && !unlockAllCards && availableCards.length === 0 ? (
          <div className="panel stack">
            <div className="callout callout-warn">
              <strong>0 / {FLASHCARDS.length} flashcards unlocked yet.</strong> Pass chapter quiz
              gates in the Academy Roadmap to progressively unlock cards, or unlock the full deck
              below for free review.
            </div>
            {onToggleUnlockAll && (
              <div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setCardIndex(0);
                    resetRevealState();
                    onToggleUnlockAll();
                  }}
                >
                  Unlock All Cards (Sandbox Override)
                </button>
              </div>
            )}
          </div>
        ) : progressiveMode && !unlockAllCards && filteredAllCards.length === 0 ? (
          <div className="panel stack">
            <div className="callout">
              <strong>No unlocked cards in this tag yet.</strong> Switch to All Tags, clear more
              chapters in this track, or enable Free Review Mode.
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleTagChange('all')}
              >
                Show All Tags
              </button>
              {onToggleUnlockAll && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setCardIndex(0);
                    resetRevealState();
                    onToggleUnlockAll();
                  }}
                >
                  Unlock All Cards (Sandbox Override)
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="panel stack">
            <div className="callout callout-ok">
              <strong>Queue caught up!</strong> Zero cards are currently due in this filter. Switch to
              &ldquo;All Cards&rdquo; for extra cramming or choose another tag above.
            </div>
            <div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleQueueModeChange('all')}
              >
                Browse All {filteredAllCards.length} Cards
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="panel stack">
          <div className="panel-header">
            <div className="row-wrap">
              <span className="badge badge-accent">
                {activeCard.tag.toUpperCase()}
              </span>
              <span className="badge">
                Card {clampedIndex + 1} / {activeQueue.length}
              </span>
              {activeReview ? (
                <span className="badge badge-ok">
                  Reps: {activeReview.repetitions} · Interval: {activeReview.intervalDays}d · Ease:{' '}
                  {activeReview.easeFactor.toFixed(2)}
                </span>
              ) : (
                <span className="badge badge-warn">New Card</span>
              )}
            </div>
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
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
              <button
                type="button"
                className="btn btn-secondary btn-sm"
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

          <div className="callout">
            <h3 className="panel-title" style={{ marginBottom: 0 }}>
              {activeCard.prompt}
            </h3>
          </div>

          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowHint((prev) => !prev)}
            >
              {showHint ? 'Hide Hint' : 'Show Hint'}
            </button>
            {!showAnswer && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowAnswer(true)}
              >
                Reveal Answer
              </button>
            )}
          </div>

          {showHint && (
            <div className="callout">
              <strong>Hint:</strong> {activeCard.hint}
            </div>
          )}

          {showAnswer && (
            <div className="stack">
              <div className="callout callout-ok">
                <strong>Answer:</strong> {activeCard.answer}
              </div>

              <div className="callout callout-warn">
                <strong>Common Pitfall:</strong> {activeCard.pitfall}
              </div>

              <div>
                <strong>Rate Recall (SM-2 Schedule):</strong>
                <div className="row-wrap" style={{ marginTop: 8 }}>
                  {RATING_BUTTONS.map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      className={`btn ${btn.btnClass}`}
                      onClick={() => handleRate(activeCard.id, btn.rating)}
                    >
                      {btn.label} ({btn.sub})
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
