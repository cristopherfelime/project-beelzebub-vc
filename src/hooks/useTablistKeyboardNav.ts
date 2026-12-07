import { useCallback, useRef, type KeyboardEvent } from 'react';

export interface TabButtonNavProps {
  ref: (el: HTMLButtonElement | null) => void;
  tabIndex: number;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

/**
 * WAI-ARIA 1.2 horizontal tablist keyboard navigation:
 * roving tabIndex (0 for active tab, -1 for inactive tabs) plus
 * ArrowRight / ArrowLeft (wrapping), Home, and End with focus movement.
 */
export function useTablistKeyboardNav<T extends string>(
  tabs: readonly T[],
  activeTab: T,
  onSelect: (tab: T) => void,
): { getTabProps: (tabId: T) => TabButtonNavProps } {
  const tabRefs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, currentTab: T) => {
      if (tabs.length === 0) {
        return;
      }
      const currentIdx = tabs.indexOf(currentTab);
      if (currentIdx === -1) {
        return;
      }

      let nextIdx: number | null = null;
      if (event.key === 'ArrowRight') {
        nextIdx = (currentIdx + 1) % tabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
      } else if (event.key === 'Home') {
        nextIdx = 0;
      } else if (event.key === 'End') {
        nextIdx = tabs.length - 1;
      } else {
        return;
      }

      event.preventDefault();
      const nextTab = tabs[nextIdx];
      onSelect(nextTab);
      tabRefs.current[nextTab]?.focus();
    },
    [tabs, onSelect],
  );

  const getTabProps = useCallback(
    (tabId: T): TabButtonNavProps => ({
      ref: (el: HTMLButtonElement | null) => {
        tabRefs.current[tabId] = el;
      },
      tabIndex: activeTab === tabId ? 0 : -1,
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => handleKeyDown(event, tabId),
    }),
    [activeTab, handleKeyDown],
  );

  return { getTabProps };
}
