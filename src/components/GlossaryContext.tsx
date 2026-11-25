import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { getGlossaryEntry, type GlossaryEntry } from '../engines/glossaryEngine';
import { XMarkIcon } from './UiIcons';

interface GlossaryContextValue {
  activeTermId: string | null;
  openTerm: (termId: string, triggerEl?: HTMLElement | null) => void;
  closeGlossary: () => void;
}

const GlossaryContext = createContext<GlossaryContextValue | null>(null);

export function useGlossary(): GlossaryContextValue | null {
  return useContext(GlossaryContext);
}

export function GlossaryProvider({
  children,
  currentChapterId,
  onOpenChapter,
}: {
  children: ReactNode;
  currentChapterId?: string;
  onOpenChapter?: (chapterId: string) => void;
}) {
  const [activeTermId, setActiveTermId] = useState<string | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const popoverRef = useRef<HTMLElement | null>(null);

  const closeGlossary = useCallback((restoreFocus = true) => {
    setActiveTermId(null);
    if (restoreFocus && triggerRef.current && triggerRef.current.isConnected) {
      triggerRef.current.focus();
    }
    triggerRef.current = null;
  }, []);

  const openTerm = useCallback((termId: string, triggerEl?: HTMLElement | null) => {
    setActiveTermId((prev) => {
      if (prev === termId) {
        triggerRef.current = null;
        return null;
      }
      triggerRef.current = triggerEl ?? (document.activeElement as HTMLElement | null);
      return termId;
    });
  }, []);

  // Reset popover on chapter navigation
  useEffect(() => {
    setActiveTermId(null);
    triggerRef.current = null;
  }, [currentChapterId]);

  useEffect(() => {
    if (!activeTermId) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeGlossary(true);
      }
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (popoverRef.current?.contains(target)) return;
      if (target.closest('[data-glossary-trigger="true"]')) return;
      closeGlossary(false);
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [activeTermId, closeGlossary]);

  const entry: GlossaryEntry | undefined = activeTermId
    ? getGlossaryEntry(activeTermId)
    : undefined;

  return (
    <GlossaryContext.Provider
      value={{
        activeTermId,
        openTerm,
        closeGlossary: () => closeGlossary(true),
      }}
    >
      {children}
      {entry && (
        <aside
          ref={popoverRef}
          className="glossary-popover"
          role="dialog"
          aria-modal="false"
          aria-labelledby="glossary-popover-title"
        >
          <div className="glossary-popover-head">
            <div className="row-wrap" style={{ gap: 8 }}>
              <strong id="glossary-popover-title" className="glossary-popover-title">
                {entry.term}
              </strong>
              <span className="badge">{entry.domain.toUpperCase()}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              aria-label="Close glossary definition"
              onClick={() => closeGlossary(true)}
            >
              <XMarkIcon size={14} />
            </button>
          </div>

          <p className="glossary-popover-def">{entry.oneLiner}</p>

          <div className="glossary-popover-intuition">
            <strong>Mental Model:</strong> {entry.intuition}
          </div>

          {entry.seeChapterId &&
            entry.seeChapterId !== currentChapterId &&
            onOpenChapter && (
              <div className="row-wrap" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    const targetChapter = entry.seeChapterId!;
                    closeGlossary(false);
                    onOpenChapter(targetChapter);
                  }}
                >
                  Open {entry.seeChapterId.toUpperCase()}
                </button>
              </div>
            )}
        </aside>
      )}
    </GlossaryContext.Provider>
  );
}
