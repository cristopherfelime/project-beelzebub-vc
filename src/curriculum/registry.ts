import { ACT_0, CAPSTONE_0 } from './acts/act0';
import { ACT_1, CAPSTONE_1 } from './acts/act1';
import { ACT_2, CAPSTONE_2 } from './acts/act2';
import { ACT_3, CAPSTONE_3 } from './acts/act3';
import { ACT_4, CAPSTONE_4 } from './acts/act4';
import { ACT_5, CAPSTONE_5 } from './acts/act5';
import { ACT_6, CAPSTONE_6 } from './acts/act6';
import { ACT_7, CAPSTONE_7 } from './acts/act7';
import type { ActDefinition, CapstoneDefinition, ChapterDefinition } from './types';

export const CURRICULUM_ACTS: ActDefinition[] = [
  ACT_0,
  ACT_1,
  ACT_2,
  ACT_3,
  ACT_4,
  ACT_5,
  ACT_6,
  ACT_7,
];

export const CAPSTONES: CapstoneDefinition[] = [
  CAPSTONE_0,
  CAPSTONE_1,
  CAPSTONE_2,
  CAPSTONE_3,
  CAPSTONE_4,
  CAPSTONE_5,
  CAPSTONE_6,
  CAPSTONE_7,
];

export const ALL_CHAPTERS: ChapterDefinition[] = CURRICULUM_ACTS.flatMap(
  (act) => act.chapters,
);

export function getActById(actId: string): ActDefinition | undefined {
  return CURRICULUM_ACTS.find((act) => act.id === actId);
}

export function getChapterById(
  chapterId: string,
): { act: ActDefinition; chapter: ChapterDefinition } | undefined {
  for (const act of CURRICULUM_ACTS) {
    const chapter = act.chapters.find((item) => item.id === chapterId);
    if (chapter) {
      return { act, chapter };
    }
  }
  return undefined;
}

export function getCapstoneById(capstoneId: string): CapstoneDefinition | undefined {
  return CAPSTONES.find((capstone) => capstone.id === capstoneId);
}

export function getUnlockedFlashcardIds(completedChapters: string[]): Set<string> {
  const completedSet = new Set(completedChapters);
  const unlocked = new Set<string>();

  for (const chapter of ALL_CHAPTERS) {
    if (!completedSet.has(chapter.id)) {
      continue;
    }
    for (const cardId of chapter.unlocksFlashcardIds) {
      unlocked.add(cardId);
    }
  }

  return unlocked;
}
