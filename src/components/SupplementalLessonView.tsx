import { useEffect, useMemo, useState } from 'react';
import {
  OPTIONAL_LOCAL_LAB_CARDS,
  SUPPLEMENTAL_LESSONS,
  type SupplementalLessonSpec,
} from '../curriculum/supplementalLessons';
import { AnalyticsReconciliationVisual } from './AnalyticsReconciliationVisual';
import { MathPracticeVisual } from './MathPracticeVisual';
import { ArrowLeftIcon, CheckIcon } from './UiIcons';

export function SupplementalLessonView({
  initialLessonId,
  completedSupplementalIds,
  onSelectLesson,
  onCompleteSupplemental,
  onBackToRoadmap,
  onOpenChapter,
}: {
  initialLessonId?: string;
  completedSupplementalIds: readonly string[];
  onSelectLesson?: (lessonId: string) => void;
  onCompleteSupplemental: (lessonId: string) => void;
  onBackToRoadmap: () => void;
  onOpenChapter?: (chapterId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(
    () =>
      initialLessonId && SUPPLEMENTAL_LESSONS.some((l) => l.id === initialLessonId)
        ? initialLessonId
        : SUPPLEMENTAL_LESSONS[0].id,
  );
  const [handInput, setHandInput] = useState<string>('');
  const [handSubmitted, setHandSubmitted] = useState<boolean>(false);
  const [transferChoice, setTransferChoice] = useState<string>('');
  const [transferSubmitted, setTransferSubmitted] = useState<boolean>(false);

  useEffect(() => {
    if (initialLessonId && SUPPLEMENTAL_LESSONS.some((l) => l.id === initialLessonId)) {
      setSelectedId(initialLessonId);
    }
  }, [initialLessonId]);

  const activeLesson: SupplementalLessonSpec = useMemo(
    () => SUPPLEMENTAL_LESSONS.find((l) => l.id === selectedId) ?? SUPPLEMENTAL_LESSONS[0],
    [selectedId],
  );

  const completedSet = useMemo(() => new Set(completedSupplementalIds), [completedSupplementalIds]);

  const handleSwitchLesson = (id: string) => {
    setSelectedId(id);
    setHandInput('');
    setHandSubmitted(false);
    setTransferChoice('');
    setTransferSubmitted(false);
    onSelectLesson?.(id);
  };

  const parsedHand = Number(handInput.trim());
  const handCorrect =
    handSubmitted &&
    handInput.trim().length > 0 &&
    Number.isFinite(parsedHand) &&
    Math.abs(parsedHand - activeLesson.handCheck.expectedNumber) <= activeLesson.handCheck.tolerance;

  const transferCorrect =
    transferSubmitted && transferChoice === activeLesson.transferQuestion.correctOptionId;

  const analyticsLessons = SUPPLEMENTAL_LESSONS.filter((l) => l.series === 'analytics-c2');
  const mathLessons = SUPPLEMENTAL_LESSONS.filter((l) => l.series === 'math-c3');

  return (
    <div className="stack">
      <div className="panel-header">
        <div className="row-wrap">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToRoadmap}>
            <ArrowLeftIcon />
            <span>Back to Roadmap</span>
          </button>
          <span className="badge badge-accent">
            Supplemental Practice · {completedSupplementalIds.length}/{SUPPLEMENTAL_LESSONS.length} checkpoints
          </span>
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          Tracked separately from the 54 core Academy chapters.
        </span>
      </div>

      <div className="panel stack">
        <div className="row-wrap">
          <strong style={{ fontSize: 13 }}>C2 Business Analytics &amp; Reconciliation:</strong>
          {analyticsLessons.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              className={`btn btn-sm ${lesson.id === activeLesson.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleSwitchLesson(lesson.id)}
            >
              {completedSet.has(lesson.id) && <CheckIcon size={12} />}
              <span>{lesson.order}. {lesson.title.split(':')[0]}</span>
            </button>
          ))}
        </div>
        <div className="row-wrap">
          <strong style={{ fontSize: 13 }}>C3 Mathematics for Engineering Decisions:</strong>
          {mathLessons.map((lesson) => (
            <button
              key={lesson.id}
              type="button"
              className={`btn btn-sm ${lesson.id === activeLesson.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => handleSwitchLesson(lesson.id)}
            >
              {completedSet.has(lesson.id) && <CheckIcon size={12} />}
              <span>{lesson.order - 4}. {lesson.title.split(',')[0]}</span>
            </button>
          ))}
        </div>
      </div>

      <article className="panel stack">
        <header className="stack" style={{ gap: 6 }}>
          <div className="row-wrap">
            <span className="badge badge-accent">
              {activeLesson.series === 'analytics-c2' ? 'C2 Business Analytics' : 'C3 Engineering Math'}
            </span>
            <span className="badge">~{activeLesson.estimatedMinutes} min</span>
            {completedSet.has(activeLesson.id) && (
              <span className="badge badge-ok">
                <CheckIcon size={12} /> Checkpoint Done
              </span>
            )}
          </div>
          <h1 className="chapter-title" style={{ margin: 0 }}>{activeLesson.title}</h1>
          <p className="panel-subtitle" style={{ margin: 0 }}>{activeLesson.subtitle}</p>
          <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            <span>Linked chapters:</span>
            {activeLesson.linkedChapters.map((chId) =>
              onOpenChapter ? (
                <button
                  key={chId}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onOpenChapter(chId)}
                >
                  {chId}
                </button>
              ) : (
                <span key={chId} className="badge mono">{chId}</span>
              ),
            )}
          </div>
        </header>

        <div className="callout">
          <strong>Assumptions &amp; Units:</strong> {activeLesson.assumptionsAndUnits}
          <br />
          <strong>Decision Rule:</strong> {activeLesson.decisionRule}
        </div>

        {activeLesson.sections.map((sec, idx) => (
          <section key={idx} className="stack" style={{ gap: 6 }}>
            <h2 className="panel-title">{sec.heading}</h2>
            <p style={{ margin: 0 }}>{sec.body}</p>
            {sec.bullets && (
              <ul className="lesson-bullets" style={{ margin: 0 }}>
                {sec.bullets.map((b, bIdx) => (
                  <li key={bIdx}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {activeLesson.visualKind === 'analytics-reconciliation' ? (
          <AnalyticsReconciliationVisual />
        ) : (
          <MathPracticeVisual kind={activeLesson.visualKind} />
        )}

        <div className="panel stack">
          <h3 className="panel-title">1. Hand Calculation Checkpoint</h3>
          <p style={{ margin: 0 }}>{activeLesson.handCheck.prompt}</p>
          <div className="row-wrap">
            <input
              type="number"
              step="any"
              aria-label={`Hand calculation answer (${activeLesson.handCheck.unitLabel})`}
              className="input mono"
              style={{ maxWidth: 200 }}
              placeholder={activeLesson.handCheck.unitLabel}
              value={handInput}
              onChange={(e) => {
                setHandInput(e.target.value);
                setHandSubmitted(false);
              }}
            />
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={handInput.trim().length === 0}
              onClick={() => setHandSubmitted(true)}
            >
              Check Calculation
            </button>
          </div>
          {handSubmitted && (
            <div className={`callout ${handCorrect ? 'callout-ok' : 'callout-warn'}`} role="status">
              <strong>{handCorrect ? 'Correct!' : 'Review worked steps:'}</strong>{' '}
              {activeLesson.handCheck.workedExplanation}
            </div>
          )}
        </div>

        <div className="panel stack">
          <h3 className="panel-title">2. Transfer Question (Unfamiliar Application)</h3>
          <p style={{ margin: 0 }}>{activeLesson.transferQuestion.prompt}</p>
          <div className="stack" style={{ gap: 6 }}>
            {activeLesson.transferQuestion.options.map((opt) => (
              <label key={opt.id} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13.5 }}>
                <input
                  type="radio"
                  name={`transfer-${activeLesson.id}`}
                  value={opt.id}
                  checked={transferChoice === opt.id}
                  onChange={() => {
                    setTransferChoice(opt.id);
                    setTransferSubmitted(false);
                  }}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
          <div className="row-wrap">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!transferChoice}
              onClick={() => {
                setTransferSubmitted(true);
                if (transferChoice === activeLesson.transferQuestion.correctOptionId && handCorrect) {
                  onCompleteSupplemental(activeLesson.id);
                }
              }}
            >
              Submit Transfer Answer
            </button>
            {handCorrect && transferCorrect && !completedSet.has(activeLesson.id) && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onCompleteSupplemental(activeLesson.id)}
              >
                Mark Supplemental Checkpoint Done
              </button>
            )}
          </div>
          {transferSubmitted && (
            <div className={`callout ${transferCorrect ? 'callout-ok' : 'callout-warn'}`} role="status">
              <strong>{transferCorrect ? 'Correct!' : 'Worked rationale:'}</strong>{' '}
              {activeLesson.transferQuestion.workedExplanation}
            </div>
          )}
        </div>

        <div className="panel stack">
          <h3 className="panel-title">3. Local Executable Practice &amp; Next Step</h3>
          <pre className="code-block">{activeLesson.exerciseCommand}</pre>
          <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
            Next action: {activeLesson.nextActionLabel}
          </p>
        </div>
      </article>

      <details className="internals-drawer">
        <summary className="internals-summary">
          <span>Optional Local Infrastructure Labs (C1 · 8 Docker/Service Profiles)</span>
          <span className="badge">Local CLI Only</span>
        </summary>
        <div className="internals-body stack" style={{ paddingTop: 10 }}>
          <p className="panel-subtitle" style={{ margin: 0 }}>
            Browsers never control Docker or initiate network pulls. Run these optional labs in your
            local terminal using <code>local-labs/labctl.py --offline</code> and import the emitted{' '}
            <code>beelzebub.local_lab_report.v1</code> JSON in the Roadmap Skills panel.
          </p>
          <div className="grid-2">
            {OPTIONAL_LOCAL_LAB_CARDS.map((card) => (
              <div key={card.profileId} className="git-action-group stack" style={{ gap: 4 }}>
                <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
                  <strong>{card.title}</strong>
                  <span className="badge mono">~{card.ramMb} MB RAM</span>
                </div>
                <p style={{ margin: 0, fontSize: 12.5 }}>{card.summary}</p>
                <pre className="code-block" style={{ fontSize: 11.5 }}>{card.checkCmd}</pre>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Offline alternative: {card.offlineAlternative}
                </span>
              </div>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
