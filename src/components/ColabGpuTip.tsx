import { useEffect, useRef, useState } from 'react';
import { CheckIcon, ChevronDownIcon } from './UiIcons';

export interface ColabGpuTipProps {
  title: string;
  gpuBadge: string;
  why: string;
  guardrail?: string;
  notebookPath: string;
  secondaryNotebookPaths?: string[];
  snippet: string;
  snippetLabel?: string;
  offlineNote?: string;
}

export function ColabGpuTip({
  title,
  gpuBadge,
  why,
  guardrail,
  notebookPath,
  secondaryNotebookPaths,
  snippet,
  snippetLabel,
  offlineNote,
}: ColabGpuTipProps) {
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'fallback'>('idle');
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopySnippet = async () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(snippet);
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
    <details className="colab-gpu-tip">
      <summary className="colab-gpu-tip-summary">
        <span className="colab-gpu-tip-title">Optional Colab GPU Burst: {title}</span>
        <span className="badge colab-badge">
          <span>{gpuBadge}</span>
          <ChevronDownIcon size={12} />
        </span>
      </summary>
      <div className="colab-gpu-tip-body">
        <p className="colab-gpu-tip-why">{why}</p>
        {offlineNote && (
          <div className="callout callout-ok" style={{ fontSize: 12.5 }}>
            <strong>100% Offline Tier-1 Note:</strong> {offlineNote}
          </div>
        )}
        {guardrail && (
          <div className="callout callout-warn" style={{ fontSize: 12.5 }}>
            <strong>200 CU/mo Pool Guardrail:</strong> {guardrail}
          </div>
        )}
        <div className="colab-gpu-tip-meta">
          <span className="field-label">Notebook Path:</span>
          <code className="inline-path-code">{notebookPath}</code>
          {secondaryNotebookPaths && secondaryNotebookPaths.length > 0 && (
            <>
              <span className="field-label">Also Related:</span>
              {secondaryNotebookPaths.map((path) => (
                <code key={path} className="inline-path-code">
                  {path}
                </code>
              ))}
            </>
          )}
        </div>
        <div className="colab-gpu-tip-snippet-head">
          <span className="field-label">
            {snippetLabel ?? 'Colab Quick-Launch & Teardown Steps'}
          </span>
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
                    ? 'Snippet copied'
                    : 'Clipboard unavailable -- select and copy below'}
                </span>
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void handleCopySnippet()}
            >
              {copyStatus === 'copied' ? 'Copied Snippet' : 'Copy Quick-Launch'}
            </button>
          </div>
        </div>
        <pre className="code-block" style={{ whiteSpace: 'pre-wrap' }}>
          {snippet}
        </pre>
      </div>
    </details>
  );
}
