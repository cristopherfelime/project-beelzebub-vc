import { tokenizeInlineMarkdown } from '../engines/inlineMarkdown';

export function InlineText({ text }: { text: string }) {
  const tokens = tokenizeInlineMarkdown(text);

  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.kind === 'code') {
          return (
            <code key={idx} className="inline-code">
              {tok.value}
            </code>
          );
        }
        if (tok.kind === 'strong') {
          return <strong key={idx}>{tok.value}</strong>;
        }
        return <span key={idx}>{tok.value}</span>;
      })}
    </>
  );
}
