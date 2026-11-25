import { tokenizeInlineMarkdown } from '../engines/inlineMarkdown';
import { tokenizeWithGlossary } from '../engines/glossaryEngine';
import { useGlossary } from './GlossaryContext';

export function InlineText({
  text,
  disableGlossary = false,
}: {
  text: string;
  disableGlossary?: boolean;
}) {
  const glossary = useGlossary();

  if (!glossary || disableGlossary) {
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

  const tokens = tokenizeWithGlossary(text, { maxMentionsPerTerm: 1 });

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
        if (tok.kind === 'glossary') {
          const isOpen = glossary.activeTermId === tok.termId;
          return (
            <button
              key={idx}
              type="button"
              data-glossary-trigger="true"
              className={`glossary-term-btn ${isOpen ? 'active' : ''}`}
              aria-expanded={isOpen}
              onClick={(e) => glossary.openTerm(tok.termId, e.currentTarget)}
            >
              {tok.value}
            </button>
          );
        }
        return <span key={idx}>{tok.value}</span>;
      })}
    </>
  );
}
