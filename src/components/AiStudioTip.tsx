import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon } from './UiIcons';

export interface AiStudioTipProps {
  title: string;
  why: string;
  prompt: string;
  guardrail?: string;
  badgeLabel?: string;
}

export function AiStudioTip({
  title,
  why,
  prompt,
  guardrail,
  badgeLabel = 'AI Studio | Save Quota',
}: AiStudioTipProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopyPrompt = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(prompt);
        setCopyStatus('copied');
      } else {
        setCopyStatus('fallback');
      }
    } catch {
      setCopyStatus('fallback');
    }
    timerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
    }, 2400);
  };

  return (
    <details className="ai-studio-tip">
      <summary className="ai-studio-tip-summary">
        <span className="ai-studio-tip-title">Google AI Studio Tip: {title}</span>
        <span className="badge ai-studio-badge">
          <span>{badgeLabel}</span>
          <ChevronDownIcon size={12} />
        </span>
      </summary>
      <div className="ai-studio-tip-body">
        <p className="ai-studio-tip-why">{why}</p>
        {guardrail && (
          <div className="callout callout-warn" style={{ fontSize: 12.5 }}>
            <strong>Guardrail:</strong> {guardrail}
          </div>
        )}
        <div className="ai-studio-tip-prompt-head">
          <span className="field-label">Ready-to-Paste AI Studio Prompt</span>
          <div className="row-wrap" style={{ gap: 8 }}>
            {copyStatus !== 'idle' && (
              <span
                className={`copy-toast ${copyStatus === 'fallback' ? 'warn' : ''}`}
                role="status"
                aria-live="polite"
              >
                {copyStatus === 'copied' && <CheckIcon size={12} />}
                <span>
                  {copyStatus === 'copied'
                    ? 'Prompt copied'
                    : 'Clipboard unavailable — select and copy below'}
                </span>
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleCopyPrompt()}
            >
              {copyStatus === 'copied' ? 'Copied Prompt' : 'Copy AI Studio Prompt'}
            </button>
          </div>
        </div>
        <pre className="code-block" style={{ whiteSpace: 'pre-wrap' }}>
          {prompt}
        </pre>
      </div>
    </details>
  );
}
