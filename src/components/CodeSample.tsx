import { useRef, useState } from 'react';
import { codeTokens } from '../engines/codeTokens';

function highlight(line: string, language: string) {
  return codeTokens(line, language).map(({ text, kind }, i) =>
    kind ? <span className={`sample-${kind}`} key={i}>{text}</span> : text);
}

export function CodeSample({code, language, label}: {code: string; language: string; label: string}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState('Copy');
  const [wrap, setWrap] = useState(true);
  const lines = code.split('\n');
  const sample = <pre className={`sample-lines ${wrap ? 'wrap' : ''}`} tabIndex={0} aria-label={label}>
    <code>{lines.map((line,i) => (
      <span className="sample-line" key={i}>{highlight(line, language)}{i < lines.length - 1 ? '\n' : ''}</span>
    ))}</code>
  </pre>;
  const controls = (expanded: boolean) => <div className="sample-tools">
    <button onClick={async () => {
      try {
        await navigator.clipboard.writeText(code);
        setStatus('Copied');
      } catch { setStatus('Select text to copy'); }
    }} onBlur={() => setStatus('Copy')} aria-live="polite">{status}</button>
    <button onClick={() => setWrap(!wrap)} aria-pressed={wrap}>Wrap</button>
    <button onClick={() => expanded ? dialog.current?.close() : dialog.current?.showModal()}>
      {expanded ? 'Close' : 'Expand'}
    </button>
  </div>;
  return <>
    {controls(false)}
    {sample}
    <dialog ref={dialog} className="sample-dialog" aria-label={label}>
      <strong>{label}</strong>
      {controls(true)}
      {sample}
    </dialog>
  </>;
}
