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
import { ROLE_TRACKS, ROLE_TRACK_LIST } from '../engines/interviewEngine';

const CAPSTONE_RUBRICS = import.meta.glob<unknown>(
  '../../capstones/cap-0*/GRADING_RUBRIC.json',
  { eager: true, import: 'default' },
);
const CAPSTONE_DOCS = import.meta.glob<string>(
  '../../capstones/cap-0*/*.md',
  { eager: true, query: '?raw', import: 'default' },
);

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
  it('registers all 8 Acts, 52 Chapters, and 8 Capstones with unique IDs', () => {
    expect(CURRICULUM_ACTS).toHaveLength(8);
    expect(ALL_CHAPTERS).toHaveLength(52);
    expect(CAPSTONES).toHaveLength(8);

    const actIds = new Set(CURRICULUM_ACTS.map((a) => a.id));
    expect(actIds.size).toBe(8);

    const chapterIds = new Set(ALL_CHAPTERS.map((c) => c.id));
    expect(chapterIds.size).toBe(52);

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

  it('enforces unique IDs and 100% flashcard and chaos drill reachability across all 52 chapters', () => {
    const flashcardIds = new Set<string>();
    for (const card of FLASHCARDS) {
      expect(flashcardIds.has(card.id)).toBe(false);
      flashcardIds.add(card.id);
    }
    expect(flashcardIds.size).toBeGreaterThanOrEqual(164);

    const drillIds = new Set<string>();
    for (const drill of CHAOS_DRILLS) {
      expect(drillIds.has(drill.id)).toBe(false);
      drillIds.add(drill.id);
    }
    expect(drillIds.size).toBeGreaterThanOrEqual(52);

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
            for (const nid of step.activeNodeIds) {
              expect(nodeIds.has(nid), `${chapter.id} step node ${nid}`).toBe(true);
            }
            if (step.activeEdgeIndices) {
              for (const edgeIdx of step.activeEdgeIndices) {
                expect(edgeIdx).toBeGreaterThanOrEqual(0);
                expect(edgeIdx).toBeLessThan(visual.edges.length);
              }
            }
          }
        }
      }
    }
  });

  it('enforces anti-bias balance across all 260 quiz questions and 52 Chaos Drills', () => {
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

    expect(totalQuizQs).toBe(260);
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
        const expected = ALL_CHAPTERS.filter((ch) =>
          ch.roleCoreTracks?.includes(track.id as Exclude<typeof track.id, 'full-staff'>),
        ).map((ch) => ch.id);
        expect(track.coreChapterIds, `${track.id} coreChapterIds drift`).toEqual(expected);
      }
    }

    const incidentEntries = fs.readdirSync(path.resolve(cwd, 'incidents'), {
      withFileTypes: true,
    }) as NodeDirent[];
    const incidentDirs = incidentEntries
      .filter((entry) => entry.isDirectory() && entry.name.startsWith('inc-'))
      .map((entry) => entry.name)
      .sort();
    expect(incidentDirs.length).toBeGreaterThanOrEqual(10);
    for (const dir of incidentDirs) {
      expect(ROLE_TRACKS['full-staff'].keyIncidents).toContain(dir);
    }

    for (const pureDir of ['src/engines', 'src/state']) {
      const absDir = path.resolve(cwd, pureDir);
      const files = (fs.readdirSync(absDir) as string[]).filter((f) => f.endsWith('.ts'));
      for (const file of files) {
        const src = fs.readFileSync(path.join(absDir, file), 'utf8');
        expect(src, `${pureDir}/${file} must not import react`).not.toMatch(
          /from\s+['"]react['"]|require\(['"]react['"]\)/,
        );
      }
    }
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
