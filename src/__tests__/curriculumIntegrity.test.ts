/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { inferArchNodeKind } from '../components/ArchNodeGraphics';
import {
  ACT_INDEX,
  ALL_CHAPTER_INDEX,
  CAPSTONE_INDEX,
  getUnlockedFlashcardIdsFromIndex,
} from '../curriculum/actIndex';
import {
  COLAB_LABS,
  getColabLabsForCapstone,
  getColabLabsForChapter,
  getColabLabsForMlOpsTab,
} from '../curriculum/colabLabsIndex';
import {
  ALL_CHAPTERS,
  CAPSTONES,
  CURRICULUM_ACTS,
  getActById,
  getCapstoneById,
  getChapterById,
  getUnlockedFlashcardIds,
} from '../curriculum/registry';
import { CHAOS_DRILLS } from '../data/chaosDrills';
import { FLASHCARDS } from '../data/flashcards';
import { GLOSSARY_BY_ID } from '../engines/glossaryEngine';
import {
  CAPSTONE_PREREQUISITES,
  CHAPTER_PREREQUISITES,
  ROLE_TRACKS,
  ROLE_TRACK_LIST,
  detectPrerequisiteCycles,
  generateRecommendedRoleOrder,
  validatePrerequisiteGraph,
} from '../engines/interviewEngine';

const CAPSTONE_RUBRICS = import.meta.glob<unknown>(
  '../../capstones/cap-0*/GRADING_RUBRIC.json',
  { eager: true, import: 'default' },
);
const CAPSTONE_DOCS = import.meta.glob<string>(
  '../../capstones/cap-0*/*.md',
  { eager: true, query: '?raw', import: 'default' },
);

type RoleId = (typeof ROLE_TRACK_LIST)[number]['id'];

/** Chapters demanded by a role's core capstones (incl. chosen alternative track) plus transitive chapter prerequisites. */
function roleRequiredChapterClosure(roleId: RoleId): Set<string> {
  const role = ROLE_TRACKS[roleId];
  const owned = new Set(role.coreChapterIds);
  const closure = new Set<string>();
  const queue: string[] = [];
  const push = (id: string): void => {
    if (!closure.has(id)) {
      closure.add(id);
      queue.push(id);
    }
  };
  for (const capId of role.coreCapstones) {
    const spec = CAPSTONE_PREREQUISITES[capId];
    spec.requiredChapters.forEach(push);
    const track = (spec.alternativeTracks ?? []).find((alt) => alt.chapterIds.every((id) => owned.has(id)));
    track?.chapterIds.forEach(push);
  }
  while (queue.length > 0) {
    const id = queue.pop()!;
    const spec = CHAPTER_PREREQUISITES[id];
    spec?.required.forEach(push);
    const alt = (spec?.alternatives ?? []).find((set) => set.every((dep) => owned.has(dep)));
    alt?.forEach(push);
  }
  return closure;
}

interface ParsedRubricCriterion {
  id?: string;
  maxScore: number;
}

function extractRubricCriteria(rawParsed: unknown): ParsedRubricCriterion[] {
  if (Array.isArray(rawParsed)) {
    return rawParsed as ParsedRubricCriterion[];
  }
  if (rawParsed && typeof rawParsed === 'object') {
    const record = rawParsed as Record<string, unknown>;
    if (Array.isArray(record.criteria)) {
      return record.criteria as ParsedRubricCriterion[];
    }
    if (Array.isArray(record.rubric)) {
      return record.rubric as ParsedRubricCriterion[];
    }
  }
  throw new Error('Unsupported GRADING_RUBRIC.json structure');
}

function findCapstoneDoc(capstoneId: string, filename: string): string | undefined {
  const suffix = `/${capstoneId}/${filename}`;
  const key = Object.keys(CAPSTONE_DOCS).find((entry) => entry.endsWith(suffix));
  return key ? CAPSTONE_DOCS[key] : undefined;
}

describe('Beelzebub v2 Curriculum, Visual Specs & Capstone Integrity', () => {
  it('registers all 8 Acts, 54 Chapters, and 8 Capstones with unique IDs', () => {
    expect(CURRICULUM_ACTS).toHaveLength(8);
    expect(ALL_CHAPTERS).toHaveLength(54);
    expect(CAPSTONES).toHaveLength(8);

    const actIds = new Set(CURRICULUM_ACTS.map((a) => a.id));
    expect(actIds.size).toBe(8);

    const chapterIds = new Set(ALL_CHAPTERS.map((c) => c.id));
    expect(chapterIds.size).toBe(54);

    const capstoneIds = new Set(CAPSTONES.map((c) => c.id));
    expect(capstoneIds.size).toBe(8);

    for (let i = 0; i < CURRICULUM_ACTS.length; i += 1) {
      const act = CURRICULUM_ACTS[i];
      expect(act.number).toBe(i);
      expect(getActById(act.id)).toBe(act);
      expect(getCapstoneById(act.capstoneId)).toBeDefined();
      for (const ch of act.chapters) {
        expect(ch.actId).toBe(act.id);
        expect(getChapterById(ch.id)?.chapter.id).toBe(ch.id);
      }
    }
  });

  it('enforces unique IDs and 100% flashcard and chaos drill reachability across all 54 chapters', () => {
    const flashcardIds = new Set<string>();
    for (const card of FLASHCARDS) {
      expect(flashcardIds.has(card.id)).toBe(false);
      flashcardIds.add(card.id);
    }
    expect(flashcardIds.size).toBeGreaterThanOrEqual(174);

    const drillIds = new Set<string>();
    for (const drill of CHAOS_DRILLS) {
      expect(drillIds.has(drill.id)).toBe(false);
      drillIds.add(drill.id);
    }
    expect(drillIds.size).toBeGreaterThanOrEqual(56);

    const linkedDrills = new Set<string>();
    for (const chapter of ALL_CHAPTERS) {
      for (const fcId of chapter.unlocksFlashcardIds) {
        expect(flashcardIds.has(fcId), `${chapter.id} unknown flashcard ${fcId}`).toBe(true);
      }
      for (const drId of chapter.relatedDrillIds) {
        expect(drillIds.has(drId), `${chapter.id} unknown drill ${drId}`).toBe(true);
        linkedDrills.add(drId);
      }
    }

    const allUnlocked = getUnlockedFlashcardIds(ALL_CHAPTERS.map((c) => c.id));
    const unlinkedCards = FLASHCARDS.filter((c) => !allUnlocked.has(c.id)).map((c) => c.id);
    expect(unlinkedCards, `Orphaned flashcards: ${unlinkedCards.join(', ')}`).toEqual([]);
    expect(allUnlocked.size).toBe(FLASHCARDS.length);

    const unlinkedDrills = CHAOS_DRILLS.filter((d) => !linkedDrills.has(d.id)).map((d) => d.id);
    expect(unlinkedDrills, `Orphaned drills: ${unlinkedDrills.join(', ')}`).toEqual([]);
    expect(linkedDrills.size).toBe(CHAOS_DRILLS.length);
  });

  it('validates roleCoreTracks, incident directory links, and exercise directory links on disk', async () => {
    interface NodeFsSubset {
      existsSync(target: string): boolean;
      statSync(target: string): { isDirectory(): boolean };
    }
    interface NodePathSubset {
      resolve(...segments: string[]): string;
    }

    const fsSpec: string = 'node:fs';
    const pathSpec: string = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsSpec)) as NodeFsSubset;
    const path = (await import(/* @vite-ignore */ pathSpec)) as NodePathSubset;
    const cwd = (globalThis as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';

    const validRoleCoreTracks = new Set([
      'data-engineer',
      'mlops',
      'applied-genai',
      'platform-sre',
    ]);

    let checkedIncidentPaths = 0;
    let checkedExercisePaths = 0;

    for (const chapter of ALL_CHAPTERS) {
      expect(
        Array.isArray(chapter.roleCoreTracks),
        `${chapter.id} roleCoreTracks must be an array`,
      ).toBe(true);
      expect(
        chapter.roleCoreTracks!.length,
        `${chapter.id} roleCoreTracks must be non-empty`,
      ).toBeGreaterThan(0);

      for (const trackId of chapter.roleCoreTracks!) {
        expect(
          validRoleCoreTracks.has(trackId),
          `${chapter.id} invalid roleCoreTrack "${trackId}"`,
        ).toBe(true);
      }

      if (chapter.relatedIncidentPaths !== undefined) {
        expect(
          Array.isArray(chapter.relatedIncidentPaths),
          `${chapter.id} relatedIncidentPaths must be an array`,
        ).toBe(true);
        for (const relPath of chapter.relatedIncidentPaths) {
          expect(
            relPath,
            `${chapter.id} incident path "${relPath}" must match incidents/inc-..`,
          ).toMatch(/^incidents\/inc-/);
          const absPath = path.resolve(cwd, relPath);
          expect(
            fs.existsSync(absPath),
            `${chapter.id} missing incident directory ${relPath}`,
          ).toBe(true);
          expect(
            fs.statSync(absPath).isDirectory(),
            `${chapter.id} incident path ${relPath} must be a directory`,
          ).toBe(true);
          checkedIncidentPaths += 1;
        }
      }

      if (chapter.relatedExercisePath !== undefined) {
        const absPath = path.resolve(cwd, chapter.relatedExercisePath);
        expect(
          fs.existsSync(absPath),
          `${chapter.id} missing exercise directory ${chapter.relatedExercisePath}`,
        ).toBe(true);
        expect(
          fs.statSync(absPath).isDirectory(),
          `${chapter.id} exercise path ${chapter.relatedExercisePath} must be a directory`,
        ).toBe(true);
        checkedExercisePaths += 1;
      }
    }

    expect(checkedIncidentPaths).toBeGreaterThanOrEqual(20);
    expect(checkedExercisePaths).toBeGreaterThanOrEqual(40);
  });

  it('validates chapter sections, visual specs, code diffs, internals drawers, and hardened quizzes', () => {
    for (const chapter of ALL_CHAPTERS) {
      expect(chapter.painFirst.headline.trim().length).toBeGreaterThan(3);
      expect(chapter.painFirst.scenario.trim().length).toBeGreaterThan(10);
      expect(chapter.painFirst.failureCost.trim().length).toBeGreaterThan(5);
      expect(chapter.sections.length).toBeGreaterThanOrEqual(3);
      expect(chapter.visuals.length).toBeGreaterThanOrEqual(1);
      expect(chapter.codeComparisons.length).toBeGreaterThanOrEqual(1);
      expect(chapter.internalsCallouts.length).toBeGreaterThanOrEqual(1);
      expect(chapter.quiz).toHaveLength(5);

      const codeSnippetCount = chapter.quiz.filter(
        (q) => typeof q.codeSnippet === 'string' && q.codeSnippet.trim().length > 0,
      ).length;
      expect(codeSnippetCount, `${chapter.id} codeSnippet quiz count`).toBeGreaterThanOrEqual(2);

      for (const q of chapter.quiz) {
        expect(q.options.length).toBeGreaterThanOrEqual(4);
        const optionIds = new Set(q.options.map((o) => o.id));
        expect(optionIds.has(q.correctOptionId), `${chapter.id} quiz ${q.id}`).toBe(true);
      }

      expect(chapter.intuition, `${chapter.id} intuition must be defined`).toBeDefined();
      const intuition = chapter.intuition!;
      expect(intuition.analogy.trim().length, `${chapter.id} intuition.analogy`).toBeGreaterThan(5);
      expect(intuition.plainEnglish.trim().length, `${chapter.id} intuition.plainEnglish`).toBeGreaterThan(5);
      expect(intuition.keyTermIds.length, `${chapter.id} intuition.keyTermIds`).toBeGreaterThanOrEqual(3);
      for (const termId of intuition.keyTermIds) {
        expect(GLOSSARY_BY_ID[termId], `${chapter.id} unknown glossary termId ${termId}`).toBeDefined();
      }
      if (chapter.step1AnchorVisualId !== undefined) {
        const visualIds = new Set(chapter.visuals.map((v) => v.id));
        expect(
          visualIds.has(chapter.step1AnchorVisualId),
          `${chapter.id} step1AnchorVisualId ${chapter.step1AnchorVisualId}`,
        ).toBe(true);
      }

      for (const visual of chapter.visuals) {
        if (visual.kind === 'animated-flow') {
          expect(visual.nodes.length, `${chapter.id} flow nodes`).toBeGreaterThanOrEqual(4);
          expect(visual.steps.length, `${chapter.id} flow steps`).toBeGreaterThanOrEqual(3);
          const nodeIds = new Set(visual.nodes.map((n) => n.id));
          expect(nodeIds.size).toBe(visual.nodes.length);

          for (const edge of visual.edges) {
            expect(nodeIds.has(edge.from), `${chapter.id} edge from ${edge.from}`).toBe(true);
            expect(nodeIds.has(edge.to), `${chapter.id} edge to ${edge.to}`).toBe(true);
          }

          for (const step of visual.steps) {
            const activeNodeSet = new Set(step.activeNodeIds);
            for (const nid of step.activeNodeIds) {
              expect(nodeIds.has(nid), `${chapter.id} step node ${nid}`).toBe(true);
            }
            if (step.activeEdgeIndices) {
              for (const edgeIdx of step.activeEdgeIndices) {
                expect(edgeIdx).toBeGreaterThanOrEqual(0);
                expect(edgeIdx).toBeLessThan(visual.edges.length);
                const edge = visual.edges[edgeIdx];
                expect(
                  activeNodeSet.has(edge.from),
                  `${chapter.id} ${visual.id} step "${step.title}" active edge[${edgeIdx}] from "${edge.from}" missing from activeNodeIds`,
                ).toBe(true);
                expect(
                  activeNodeSet.has(edge.to),
                  `${chapter.id} ${visual.id} step "${step.title}" active edge[${edgeIdx}] to "${edge.to}" missing from activeNodeIds`,
                ).toBe(true);
              }
            }
          }
        } else if (visual.kind === 'structural-diagram') {
          expect(visual.presets.length, `${chapter.id} ${visual.id} presets`).toBeGreaterThanOrEqual(1);
          const presetIds = new Set(visual.presets.map((p) => p.id));
          expect(presetIds.size, `${chapter.id} ${visual.id} unique preset ids`).toBe(visual.presets.length);

          if (visual.variant === 'memory-budget') {
            for (const preset of visual.presets) {
              expect(preset.segments.length, `${chapter.id} ${visual.id}:${preset.id} segments`).toBeGreaterThanOrEqual(1);
              expect(preset.totalCapacity, `${chapter.id} ${visual.id}:${preset.id} totalCapacity`).toBeGreaterThan(0);
            }
          } else if (visual.variant === 'ring-quorum') {
            for (const preset of visual.presets) {
              expect(preset.nodes.length, `${chapter.id} ${visual.id}:${preset.id} nodes`).toBeGreaterThanOrEqual(1);
            }
          } else if (visual.variant === 'timeline-lanes') {
            for (const preset of visual.presets) {
              expect(preset.lanes.length, `${chapter.id} ${visual.id}:${preset.id} lanes`).toBeGreaterThanOrEqual(1);
              expect(preset.events.length, `${chapter.id} ${visual.id}:${preset.id} events`).toBeGreaterThanOrEqual(1);
            }
          } else if (visual.variant === 'response-curve') {
            for (const preset of visual.presets) {
              expect(preset.points.length, `${chapter.id} ${visual.id}:${preset.id} points`).toBeGreaterThanOrEqual(1);
            }
          } else if (visual.variant === 'matrix-grid') {
            for (const preset of visual.presets) {
              expect(preset.rowLabels.length, `${chapter.id} ${visual.id}:${preset.id} rowLabels`).toBeGreaterThanOrEqual(1);
              expect(preset.colLabels.length, `${chapter.id} ${visual.id}:${preset.id} colLabels`).toBeGreaterThanOrEqual(1);
              expect(preset.cells.length, `${chapter.id} ${visual.id}:${preset.id} cells`).toBeGreaterThanOrEqual(1);
            }
          }
        }
      }
    }
  });

  it('enforces Beelzebub v3.1 structural diagram coverage across all 8 Acts and all 5 primitives', () => {
    const requiredVariants = [
      'memory-budget',
      'ring-quorum',
      'timeline-lanes',
      'response-curve',
      'matrix-grid',
    ] as const;
    const variantCounts: Record<string, number> = Object.fromEntries(
      requiredVariants.map((variant) => [variant, 0]),
    );
    let totalStructuralDiagrams = 0;

    for (const act of CURRICULUM_ACTS) {
      let actStructuralCount = 0;
      for (const chapter of act.chapters) {
        for (const visual of chapter.visuals) {
          if (visual.kind === 'structural-diagram') {
            actStructuralCount += 1;
            totalStructuralDiagrams += 1;
            variantCounts[visual.variant] = (variantCounts[visual.variant] ?? 0) + 1;
          }
        }
      }
      expect(
        actStructuralCount,
        `${act.id} structural-diagram count must be >= 2`,
      ).toBeGreaterThanOrEqual(2);
    }

    expect(
      totalStructuralDiagrams,
      'total structural-diagram count across all 54 chapters must be >= 20',
    ).toBeGreaterThanOrEqual(20);

    for (const variant of requiredVariants) {
      expect(
        variantCounts[variant],
        `structural-diagram variant "${variant}" count must be >= 2`,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('enforces anti-bias balance across all 270 quiz questions and 56 Chaos Drills', () => {
    const letterCounts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
    let totalQuizQs = 0;
    let strictlyLongestQuizCount = 0;

    for (const act of CURRICULUM_ACTS) {
      const actLetters: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
      let actTotal = 0;
      for (const chapter of act.chapters) {
        for (const q of chapter.quiz) {
          totalQuizQs += 1;
          actTotal += 1;
          letterCounts[q.correctOptionId] = (letterCounts[q.correctOptionId] ?? 0) + 1;
          actLetters[q.correctOptionId] = (actLetters[q.correctOptionId] ?? 0) + 1;

          const correctOpt = q.options.find((o) => o.id === q.correctOptionId)!;
          const maxOtherLen = Math.max(
            ...q.options.filter((o) => o.id !== q.correctOptionId).map((o) => o.label.length),
          );
          if (correctOpt.label.length > maxOtherLen) {
            strictlyLongestQuizCount += 1;
          }
        }
      }
      for (const letter of ['a', 'b', 'c', 'd']) {
        expect(
          actLetters[letter] / actTotal,
          `${act.id} quiz letter '${letter}' share`,
        ).toBeLessThanOrEqual(0.45);
      }
    }

    expect(totalQuizQs).toBe(270);
    for (const letter of ['a', 'b', 'c', 'd']) {
      const share = letterCounts[letter] / totalQuizQs;
      expect(share, `global quiz letter '${letter}' share`).toBeGreaterThanOrEqual(0.15);
      expect(share, `global quiz letter '${letter}' share`).toBeLessThanOrEqual(0.35);
    }
    expect(strictlyLongestQuizCount / totalQuizQs).toBeLessThanOrEqual(0.38);

    const drillLetters: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
    let strictlyLongestDrillCount = 0;
    for (const drill of CHAOS_DRILLS) {
      expect(drill.diagnosticKeywords?.length ?? 0, `${drill.id} diagnosticKeywords`).toBeGreaterThanOrEqual(2);
      drillLetters[drill.correctOptionId] = (drillLetters[drill.correctOptionId] ?? 0) + 1;
      const correctOpt = drill.options.find((o) => o.id === drill.correctOptionId)!;
      const maxOtherLen = Math.max(
        ...drill.options.filter((o) => o.id !== drill.correctOptionId).map((o) => o.label.length),
      );
      if (correctOpt.label.length > maxOtherLen) {
        strictlyLongestDrillCount += 1;
      }
    }

    for (const letter of ['a', 'b', 'c', 'd']) {
      const share = drillLetters[letter] / CHAOS_DRILLS.length;
      expect(share, `drill letter '${letter}' share`).toBeGreaterThanOrEqual(0.15);
      expect(share, `drill letter '${letter}' share`).toBeLessThanOrEqual(0.35);
    }
    expect(strictlyLongestDrillCount / CHAOS_DRILLS.length).toBeLessThanOrEqual(0.38);
  });

  it('validates all 8 Capstone rubrics sum to 100 and align with on-disk capstone packs', () => {
    for (const capstone of CAPSTONES) {
      const tsSum = capstone.rubric.reduce((acc, item) => acc + item.maxScore, 0);
      expect(tsSum, `${capstone.id} TS rubric sum`).toBe(100);
      expect(capstone.passingScore ?? 80, `${capstone.id} passingScore`).toBe(80);

      expect(findCapstoneDoc(capstone.id, 'SPEC.md')?.length ?? 0, `${capstone.id} SPEC.md`).toBeGreaterThan(50);
      expect(findCapstoneDoc(capstone.id, 'GRADER_PROMPT.md')?.length ?? 0, `${capstone.id} GRADER_PROMPT.md`).toBeGreaterThan(50);

      if (capstone.mode !== 'solo') {
        expect(findCapstoneDoc(capstone.id, 'TEAMMATE_PROMPT.md')?.length ?? 0, `${capstone.id} TEAMMATE_PROMPT.md`).toBeGreaterThan(50);
        expect(findCapstoneDoc(capstone.id, 'GITHUB_MODE.md')?.length ?? 0, `${capstone.id} GITHUB_MODE.md`).toBeGreaterThan(50);
      }

      const rubricKey = Object.keys(CAPSTONE_RUBRICS).find((entry) =>
        entry.endsWith(`/${capstone.id}/GRADING_RUBRIC.json`),
      );
      expect(rubricKey, `${capstone.id} GRADING_RUBRIC.json`).toBeDefined();
      const rawRubric = CAPSTONE_RUBRICS[rubricKey!] as Record<string, unknown>;
      expect(rawRubric.passingScore, `${capstone.id} JSON passingScore`).toBe(80);
      const jsonCriteria = extractRubricCriteria(rawRubric);
      const jsonSum = jsonCriteria.reduce((acc, item) => acc + item.maxScore, 0);
      expect(jsonSum, `${capstone.id} JSON rubric sum`).toBe(100);
      expect(jsonCriteria.length).toBe(capstone.rubric.length);
      for (let i = 0; i < capstone.rubric.length; i += 1) {
        expect(jsonCriteria[i].id).toBe(capstone.rubric[i].id);
        expect(jsonCriteria[i].maxScore).toBe(capstone.rubric[i].maxScore);
      }
    }
  });

  it('keeps actIndex.ts 1:1 synchronized with full curriculum modules and free of static act imports', async () => {
    interface NodeFsSubset {
      readFileSync(target: string, encoding: 'utf8'): string;
    }
    interface NodePathSubset {
      resolve(...segments: string[]): string;
    }
    const fsSpec: string = 'node:fs';
    const pathSpec: string = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsSpec)) as NodeFsSubset;
    const path = (await import(/* @vite-ignore */ pathSpec)) as NodePathSubset;
    const cwd = (globalThis as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';

    expect(ACT_INDEX).toHaveLength(CURRICULUM_ACTS.length);
    expect(ALL_CHAPTER_INDEX).toHaveLength(ALL_CHAPTERS.length);
    expect(CAPSTONE_INDEX).toHaveLength(CAPSTONES.length);

    for (let i = 0; i < CURRICULUM_ACTS.length; i += 1) {
      const fullAct = CURRICULUM_ACTS[i];
      const idxAct = ACT_INDEX[i];
      expect(idxAct.id).toBe(fullAct.id);
      expect(idxAct.number).toBe(fullAct.number);
      expect(idxAct.title).toBe(fullAct.title);
      expect(idxAct.capstoneId).toBe(fullAct.capstoneId);
      expect(idxAct.chapters.map((c) => c.id)).toEqual(fullAct.chapters.map((c) => c.id));
    }

    for (let i = 0; i < ALL_CHAPTERS.length; i += 1) {
      const fullCh = ALL_CHAPTERS[i];
      const idxCh = ALL_CHAPTER_INDEX[i];
      expect(idxCh.id).toBe(fullCh.id);
      expect(idxCh.actId).toBe(fullCh.actId);
      expect(idxCh.number).toBe(fullCh.number);
      expect(idxCh.title).toBe(fullCh.title);
      expect(idxCh.estimatedMinutes).toBe(fullCh.estimatedMinutes);
      expect(idxCh.painFirst.headline).toBe(fullCh.painFirst.headline);
      expect(idxCh.sectionsCount).toBe(fullCh.sections.length);
      expect(idxCh.visualsCount).toBe(fullCh.visuals.length);
      expect(idxCh.quizCount).toBe(fullCh.quiz.length);
      expect(idxCh.unlocksFlashcardIds).toEqual(fullCh.unlocksFlashcardIds);
      expect(idxCh.relatedDrillIds).toEqual(fullCh.relatedDrillIds);
      expect(idxCh.relatedLabTrack).toBe(fullCh.relatedLabTrack);
      expect(idxCh.relatedLabTab).toBe(fullCh.relatedLabTab);
      expect(idxCh.relatedExercisePath).toBe(fullCh.relatedExercisePath);
      expect(idxCh.relatedIncidentPaths).toEqual(fullCh.relatedIncidentPaths);
      expect(idxCh.relatedDsaKatas).toEqual(fullCh.relatedDsaKatas);
      expect(idxCh.roleCoreTracks).toEqual(fullCh.roleCoreTracks);
    }

    const cloudLabIds = new Set<string>();
    for (let i = 0; i < CAPSTONES.length; i += 1) {
      const fullCap = CAPSTONES[i];
      const idxCap = CAPSTONE_INDEX[i];
      expect(idxCap.id).toBe(fullCap.id);
      expect(idxCap.actId).toBe(fullCap.actId);
      expect(idxCap.title).toBe(fullCap.title);
      expect(idxCap.mode).toBe(fullCap.mode);
      expect(idxCap.specPath).toBe(fullCap.specPath);
      expect(idxCap.passingScore).toBe(fullCap.passingScore);
      expect(idxCap.localSimCommand).toBe(fullCap.localSimCommand);
      expect(idxCap.verifierCmd).toBe(fullCap.verifierCmd);
      expect(idxCap.asmodeusScaffoldCmd).toBe(fullCap.asmodeusScaffoldCmd);
      expect(idxCap.cloudLabMode).toEqual(fullCap.cloudLabMode);
      if (fullCap.cloudLabMode) {
        expect(cloudLabIds.has(fullCap.cloudLabMode.labId)).toBe(false);
        cloudLabIds.add(fullCap.cloudLabMode.labId);
      }
    }

    const allIds = ALL_CHAPTERS.map((c) => c.id);
    expect([...getUnlockedFlashcardIdsFromIndex(allIds)].sort()).toEqual(
      [...getUnlockedFlashcardIds(allIds)].sort(),
    );

    const actIndexSrc = fs.readFileSync(
      path.resolve(cwd, 'src/curriculum/actIndex.ts'),
      'utf8',
    );
    expect(actIndexSrc).not.toMatch(/^\s*import\s+.*from\s+['"]\.\/(?:acts\/|registry)['"]/m);
  });

  it('keeps ROLE_TRACKS synced with chapter roleCoreTracks, covers all incidents on disk, and enforces pure engines', async () => {
    interface NodeDirent {
      name: string;
      isDirectory(): boolean;
    }
    interface NodeFsSubset {
      readdirSync(target: string, options?: { withFileTypes?: boolean }): (string | NodeDirent)[];
      readFileSync(target: string, encoding: 'utf8'): string;
    }
    interface NodePathSubset {
      resolve(...segments: string[]): string;
      join(...segments: string[]): string;
    }
    const fsSpec: string = 'node:fs';
    const pathSpec: string = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsSpec)) as NodeFsSubset;
    const path = (await import(/* @vite-ignore */ pathSpec)) as NodePathSubset;
    const cwd = (globalThis as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';

    for (const track of ROLE_TRACK_LIST) {
      if (track.id === 'full-staff') {
        expect(track.coreChapterIds).toEqual(ALL_CHAPTERS.map((ch) => ch.id));
      } else {
        const tagged = ALL_CHAPTERS.filter((ch) =>
          ch.roleCoreTracks?.includes(track.id as Exclude<typeof track.id, 'full-staff'>),
        ).map((ch) => ch.id);
        expect(track.coreChapterIds, `${track.id} coreChapterIds 1:1 parity with roleCoreTracks`).toEqual(
          tagged,
        );
      }
    }

    const incidentEntries = fs.readdirSync(path.resolve(cwd, 'incidents'), {
      withFileTypes: true,
    }) as NodeDirent[];
    const incidentDirs = incidentEntries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('inc-'))
      .map((entry) => entry.name)
      .sort();
    expect(incidentDirs.length).toBeGreaterThanOrEqual(11);
    for (const dir of incidentDirs) {
      expect(ROLE_TRACKS['full-staff'].keyIncidents).toContain(dir);
    }

    for (const pureDir of ['src/engines', 'src/state']) {
      const absDir = path.resolve(cwd, pureDir);
      const files = (fs.readdirSync(absDir) as string[]).filter((f) => f.endsWith('.ts'));
      if (pureDir === 'src/engines') {
        expect(files).toContain('mathAstEngine.ts');
        expect(files).toContain('glossaryEngine.ts');
        expect(files).toContain('structuralVisualEngine.ts');
        expect(files).toContain('privacyEngine.ts');
      }
      for (const file of files) {
        const src = fs.readFileSync(path.join(absDir, file), 'utf8');
        expect(src, `${pureDir}/${file} must not import react`).not.toMatch(
          /from\s+['"]react['"]|require\(['"]react['"]\)/,
        );
      }
    }
  });

  it('validates Tier-2B Colab GPU Burst lab metadata, on-disk notebooks, mappings, and static offline/emoji hygiene', async () => {
    interface NodeStatSubset {
      isFile(): boolean;
    }
    interface NodeFsSubset {
      existsSync(target: string): boolean;
      statSync(target: string): NodeStatSubset;
      readFileSync(target: string, encoding: 'utf8'): string;
    }
    interface NodePathSubset {
      resolve(...segments: string[]): string;
    }
    const fsSpec: string = 'node:fs';
    const pathSpec: string = 'node:path';
    const fs = (await import(/* @vite-ignore */ fsSpec)) as NodeFsSubset;
    const path = (await import(/* @vite-ignore */ pathSpec)) as NodePathSubset;
    const cwd = (globalThis as { process?: { cwd?: () => string } }).process?.cwd?.() ?? '.';

    expect(COLAB_LABS).toHaveLength(5);

    const chapterIndexIds = new Set(ALL_CHAPTER_INDEX.map((c) => c.id));
    const capstoneIndexIds = new Set(CAPSTONE_INDEX.map((c) => c.id));
    const labIds = new Set<string>();
    const notebookPaths = new Set<string>();

    for (const lab of COLAB_LABS) {
      expect(labIds.has(lab.id), `duplicate Colab lab id: ${lab.id}`).toBe(false);
      labIds.add(lab.id);

      expect(lab.notebookPath.trim().length, `${lab.id} notebookPath must be non-empty`).toBeGreaterThan(0);
      expect(lab.notebookPath, `${lab.id} notebookPath pattern`).toMatch(
        /^colab-labs\/colab-0[1-5]-.*\/lab\.ipynb$/,
      );
      expect(notebookPaths.has(lab.notebookPath), `duplicate notebookPath: ${lab.notebookPath}`).toBe(false);
      notebookPaths.add(lab.notebookPath);

      const absNotebookPath = path.resolve(cwd, lab.notebookPath);
      expect(fs.existsSync(absNotebookPath), `${lab.id} notebook missing on disk: ${lab.notebookPath}`).toBe(true);
      expect(fs.statSync(absNotebookPath).isFile(), `${lab.id} notebookPath must be a regular file`).toBe(true);

      expect(lab.mappedChapterIds.length, `${lab.id} mappedChapterIds non-empty`).toBeGreaterThan(0);
      for (const chapterId of lab.mappedChapterIds) {
        expect(chapterIndexIds.has(chapterId), `${lab.id} unknown chapter id: ${chapterId}`).toBe(true);
      }

      expect(lab.mappedCapstoneIds.length, `${lab.id} mappedCapstoneIds non-empty`).toBeGreaterThan(0);
      for (const capstoneId of lab.mappedCapstoneIds) {
        expect(capstoneIndexIds.has(capstoneId), `${lab.id} unknown capstone id: ${capstoneId}`).toBe(true);
      }
    }

    expect([...labIds].sort()).toEqual(['colab-01', 'colab-02', 'colab-03', 'colab-04', 'colab-05']);
    expect(notebookPaths.size).toBe(5);

    const requiredChapters = [
      'ch-4-2',
      'ch-4-3',
      'ch-4-5',
      'ch-4-6',
      'ch-4-7',
      'ch-5-2',
      'ch-6-1',
      'ch-6-2',
      'ch-6-3',
      'ch-6-5',
      'ch-6-6',
    ];
    for (const chapterId of requiredChapters) {
      expect(
        getColabLabsForChapter(chapterId).length,
        `chapter ${chapterId} must map to at least one Colab lab`,
      ).toBeGreaterThanOrEqual(1);
    }

    for (const targetCap of ['cap-04', 'cap-05', 'cap-06', 'cap-07']) {
      expect(
        getColabLabsForCapstone(targetCap).length,
        `capstone ${targetCap} must map to at least one Colab lab`,
      ).toBeGreaterThanOrEqual(1);
    }
    for (const nonColabCap of ['cap-00', 'cap-01', 'cap-02', 'cap-03']) {
      expect(getColabLabsForCapstone(nonColabCap), `capstone ${nonColabCap} must have no Colab labs`).toEqual([]);
    }

    const requiredMlOpsTabs = ['vram', 'rag', 'eval-pit', 'ab-cuped', 'drift-slo', 'rag-eval'] as const;
    for (const tab of requiredMlOpsTabs) {
      expect(
        getColabLabsForMlOpsTab(tab).length,
        `MLOps tab ${tab} must map to at least one Colab lab`,
      ).toBeGreaterThanOrEqual(1);
    }
    expect(getColabLabsForMlOpsTab('vram')[0]?.id).toBe('colab-04');
    expect(getColabLabsForMlOpsTab('rag').map((l) => l.id)).toContain('colab-05');
    expect(getColabLabsForMlOpsTab('rag-eval').map((l) => l.id)).toContain('colab-05');
    expect(getColabLabsForMlOpsTab('ab-cuped').map((l) => l.id)).toContain('colab-01');
    expect(getColabLabsForMlOpsTab('drift-slo').map((l) => l.id)).toContain('colab-01');

    const unicodeEmojiRe = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/u;

    const colabIndexSrc = fs.readFileSync(path.resolve(cwd, 'src/curriculum/colabLabsIndex.ts'), 'utf8');
    expect(colabIndexSrc, 'colabLabsIndex.ts must not import react').not.toMatch(
      /from\s+['"]react['"]|require\(['"]react['"]\)/,
    );
    expect(
      colabIndexSrc,
      'colabLabsIndex.ts must not statically import acts, registry, labs, or components',
    ).not.toMatch(/(?:from|import)\s+['"](?:\.\/(?:acts\/|registry)|\.\.\/(?:labs\/|components\/))/);
    expect(colabIndexSrc, 'colabLabsIndex.ts must not contain external URLs').not.toMatch(/https?:\/\//i);
    expect(colabIndexSrc, 'colabLabsIndex.ts must not access browser globals').not.toMatch(
      /\b(?:window\.|document\.|localStorage\b)/,
    );
    expect(colabIndexSrc, 'colabLabsIndex.ts must contain zero Unicode emojis').not.toMatch(unicodeEmojiRe);

    for (const relComponentPath of ['src/components/ColabGpuTip.tsx', 'src/components/AiStudioTip.tsx']) {
      const componentSrc = fs.readFileSync(path.resolve(cwd, relComponentPath), 'utf8');
      expect(componentSrc, `${relComponentPath} must not contain external URLs`).not.toMatch(/https?:\/\//i);
      expect(componentSrc, `${relComponentPath} must contain zero Unicode emojis`).not.toMatch(unicodeEmojiRe);
    }
  });
});

describe('Role Track & Prerequisite Graph Audit', () => {
  const ALL_IDS = ALL_CHAPTERS.map((ch) => ch.id);
  const CAPSTONE_IDS = CAPSTONES.map((cap) => cap.id);

  function expectNoDuplicates(values: readonly string[], label: string): void {
    const dupes = values.filter((value, idx) => values.indexOf(value) !== idx);
    expect(dupes, `${label} has duplicates`).toEqual([]);
  }

  it('covers all 54 chapters and 8 capstones in the prerequisite map with known ids only', () => {
    expect(Object.keys(CHAPTER_PREREQUISITES).sort()).toEqual([...ALL_IDS].sort());
    expect(Object.keys(CAPSTONE_PREREQUISITES).sort()).toEqual([...CAPSTONE_IDS].sort());
    expect(CAPSTONE_IDS).toHaveLength(8);
  });

  it('reports zero cycles, zero missing ids and zero role gaps for the real graph', () => {
    const report = validatePrerequisiteGraph(ALL_IDS);
    expect(report.cycles).toEqual([]);
    expect(report.missingIds).toEqual([]);
    expect(report.roleGaps).toEqual([]);
    expect(report.valid).toBe(true);
  });

  it('detects cycles, unknown ids and role gaps when the inputs are broken', () => {
    expect(detectPrerequisiteCycles({ a: ['b'], b: ['c'], c: ['a'], d: ['a'] })).toHaveLength(1);
    expect(detectPrerequisiteCycles({ a: ['a'] })).toEqual([['a', 'a']]);
    expect(detectPrerequisiteCycles({ a: ['b'], b: [], c: ['a', 'b'] })).toEqual([]);

    const subset = validatePrerequisiteGraph(ALL_IDS.filter((id) => id !== 'ch-5-3'));
    expect(subset.valid).toBe(false);
    expect(subset.missingIds).toContain('ch-5-3');
  });

  it('keeps every role plan duplicate-free, known-id-only and prerequisite-closed', () => {
    const chapterSet = new Set(ALL_IDS);
    const capSet = new Set(CAPSTONE_IDS);
    const incidents = new Set(ROLE_TRACKS['full-staff'].keyIncidents);
    for (const role of ROLE_TRACK_LIST) {
      expectNoDuplicates(role.coreChapterIds, `${role.id} coreChapterIds`);
      expectNoDuplicates(role.coreCapstones, `${role.id} coreCapstones`);
      expectNoDuplicates(role.electiveCapstones ?? [], `${role.id} electiveCapstones`);
      expectNoDuplicates(role.keyIncidents, `${role.id} keyIncidents`);
      for (const id of role.coreChapterIds) {
        expect(chapterSet.has(id), `${role.id} unknown chapter ${id}`).toBe(true);
      }
      for (const id of [...role.coreCapstones, ...(role.electiveCapstones ?? [])]) {
        expect(capSet.has(id), `${role.id} unknown capstone ${id}`).toBe(true);
      }
      for (const id of role.keyIncidents) {
        expect(incidents.has(id), `${role.id} unknown incident ${id}`).toBe(true);
      }
      const electiveOverlap = (role.electiveCapstones ?? []).filter((id) => role.coreCapstones.includes(id));
      expect(electiveOverlap, `${role.id} lists a capstone as both core and elective`).toEqual([]);

      // Every in-role chapter has its required prerequisites (and one alternative set) in the role too.
      const owned = new Set(role.coreChapterIds);
      for (const id of role.coreChapterIds) {
        const spec = CHAPTER_PREREQUISITES[id];
        for (const dep of spec.required) {
          expect(owned.has(dep), `${role.id}: ${id} requires ${dep}`).toBe(true);
        }
        if (spec.alternatives && spec.alternatives.length > 0) {
          expect(
            spec.alternatives.some((set) => set.every((dep) => owned.has(dep))),
            `${role.id}: ${id} has no satisfiable alternative prerequisite set`,
          ).toBe(true);
        }
      }
    }
  });

  it('makes every role coreCapstone fully reachable from that role\'s coreChapterIds', () => {
    expect(ROLE_TRACK_LIST).toHaveLength(5);
    for (const role of ROLE_TRACK_LIST) {
      const owned = new Set(role.coreChapterIds);
      for (const capId of role.coreCapstones) {
        const spec = CAPSTONE_PREREQUISITES[capId];
        for (const id of spec.requiredChapters) {
          expect(owned.has(id), `${role.id}/${capId} missing ${id}`).toBe(true);
        }
        if (spec.alternativeTracks) {
          expect(
            spec.alternativeTracks.some((track) => track.chapterIds.every((id) => owned.has(id))),
            `${role.id}/${capId} lacks a complete alternative track`,
          ).toBe(true);
        }
      }
    }
  });

  it('moves cap-03 to elective for applied-genai and adds cap-01 with its data/container/serving/deploy path', () => {
    const genai = ROLE_TRACKS['applied-genai'];
    expect(genai.coreCapstones).toEqual(['cap-01', 'cap-05', 'cap-06', 'cap-07']);
    expect(genai.electiveCapstones).toEqual(['cap-03']);
    expect(genai.coreCapstones).not.toContain('cap-03');
    for (const id of [
      'ch-1-1', 'ch-1-2', 'ch-1-3', 'ch-1-4',
      'ch-5-1', 'ch-5-2', 'ch-5-3', 'ch-5-4', 'ch-5-5', 'ch-5-6',
      'ch-4-4', 'ch-6-3', 'ch-6-4',
    ]) {
      expect(genai.coreChapterIds, `applied-genai missing ${id}`).toContain(id);
    }
    // Go/Rust chapters stay optional for GenAI, with unrestricted browsing intact.
    for (const id of ['ch-3-1', 'ch-3-2', 'ch-3-3', 'ch-3-4', 'ch-3-5']) {
      expect(genai.coreChapterIds).not.toContain(id);
    }
    // Platform/SRE still requires cap-03 and therefore owns the Go/Rust path.
    expect(ROLE_TRACKS['platform-sre'].coreCapstones).toContain('cap-03');
    expect(ROLE_TRACKS['platform-sre'].electiveCapstones).toBeUndefined();
  });

  it('orders every role so each in-scope prerequisite precedes its dependents', () => {
    for (const role of ROLE_TRACK_LIST) {
      const ordered = generateRecommendedRoleOrder(role.id, ALL_CHAPTERS);
      const orderedIds = ordered.map((ch) => ch.id);
      expect(orderedIds.length, `${role.id} order length`).toBe(role.coreChapterIds.length);
      expect([...orderedIds].sort(), `${role.id} order is a permutation`).toEqual(
        [...role.coreChapterIds].sort(),
      );
      expectNoDuplicates(orderedIds, `${role.id} recommended order`);
      const index = new Map(orderedIds.map((id, idx) => [id, idx]));
      for (const id of orderedIds) {
        const spec = CHAPTER_PREREQUISITES[id];
        for (const dep of spec.required) {
          expect(index.has(dep), `${role.id}: ${id} prerequisite ${dep} absent`).toBe(true);
          expect(index.get(dep)!, `${role.id}: ${dep} must precede ${id}`).toBeLessThan(index.get(id)!);
        }
        const chosen = (spec.alternatives ?? []).find((set) => set.every((dep) => index.has(dep)));
        for (const dep of chosen ?? []) {
          expect(index.get(dep)!, `${role.id}: ${dep} must precede ${id}`).toBeLessThan(index.get(id)!);
        }
      }
    }
  });

  it('degrades cleanly when only a subset of chapters is loaded', () => {
    const subset = ALL_CHAPTERS.filter((ch) => ['ch-0-3', 'ch-1-1', 'ch-1-3', 'ch-3-1'].includes(ch.id));
    const ordered = generateRecommendedRoleOrder('data-engineer', subset).map((ch) => ch.id);
    expect(ordered).toEqual(['ch-0-3', 'ch-1-1', 'ch-1-3']);
    expect(generateRecommendedRoleOrder('full-staff', [])).toEqual([]);
  });
});

describe('Semantic Architecture Node Shape Inference', () => {
  it('maps engineering component descriptions to distinct visual silhouettes', () => {
    expect(inferArchNodeKind('Primary Postgres Cloud SQL WAL')).toBe('database');
    expect(inferArchNodeKind('BigQuery Partitioned Warehouse')).toBe('database');
    expect(inferArchNodeKind('Redis Stampede Singleflight Cache')).toBe('cache');
    expect(inferArchNodeKind('GCS Cloud Storage Bronze Parquet Bucket')).toBe('cloud-storage');
    expect(inferArchNodeKind('Regional HA Cloud Run Edge CDN')).toBe('cdn-region');
    expect(inferArchNodeKind('Kafka Dead-Letter Queue Broker Topic')).toBe('stream');
    expect(inferArchNodeKind('GKE Kubernetes Worker Pod Container')).toBe('container');
    expect(inferArchNodeKind('Workload Identity IAM & PII Guardrail')).toBe('shield');
    expect(inferArchNodeKind('Vertex AI Gemini LLM Judge & L4 GPU')).toBe('ai-chip');
    expect(inferArchNodeKind('GitHub Actions PR Gate & Airflow DAG')).toBe('git-pipeline');
    expect(inferArchNodeKind('User Mobile App Client Browser')).toBe('client');
  });
});
