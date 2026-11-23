/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { inferArchNodeKind } from '../components/ArchNodeGraphics';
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
  it('registers all 8 Acts, 42 Chapters, and 8 Capstones with unique IDs', () => {
    expect(CURRICULUM_ACTS).toHaveLength(8);
    expect(ALL_CHAPTERS).toHaveLength(42);
    expect(CAPSTONES).toHaveLength(8);

    const actIds = new Set(CURRICULUM_ACTS.map((a) => a.id));
    expect(actIds.size).toBe(8);

    const chapterIds = new Set(ALL_CHAPTERS.map((c) => c.id));
    expect(chapterIds.size).toBe(42);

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

  it('keeps unique flashcard and chaos drill IDs and avoids dangling chapter links', () => {
    const flashcardIds = new Set<string>();
    for (const card of FLASHCARDS) {
      expect(flashcardIds.has(card.id)).toBe(false);
      flashcardIds.add(card.id);
    }
    expect(flashcardIds.size).toBeGreaterThanOrEqual(115);

    const drillIds = new Set<string>();
    for (const drill of CHAOS_DRILLS) {
      expect(drillIds.has(drill.id)).toBe(false);
      drillIds.add(drill.id);
    }
    expect(drillIds.size).toBeGreaterThanOrEqual(30);

    for (const chapter of ALL_CHAPTERS) {
      for (const fcId of chapter.unlocksFlashcardIds) {
        expect(flashcardIds.has(fcId), `${chapter.id} unknown flashcard ${fcId}`).toBe(true);
      }
      for (const drId of chapter.relatedDrillIds) {
        expect(drillIds.has(drId), `${chapter.id} unknown drill ${drId}`).toBe(true);
      }
    }

    const allUnlocked = getUnlockedFlashcardIds(ALL_CHAPTERS.map((c) => c.id));
    expect(allUnlocked.size).toBeGreaterThanOrEqual(100);
  });

  it('validates chapter sections, visual specs, code diffs, internals drawers, and quizzes', () => {
    for (const chapter of ALL_CHAPTERS) {
      expect(chapter.painFirst.headline.trim().length).toBeGreaterThan(3);
      expect(chapter.painFirst.scenario.trim().length).toBeGreaterThan(10);
      expect(chapter.painFirst.failureCost.trim().length).toBeGreaterThan(5);
      expect(chapter.sections.length).toBeGreaterThanOrEqual(3);
      expect(chapter.visuals.length).toBeGreaterThanOrEqual(1);
      expect(chapter.codeComparisons.length).toBeGreaterThanOrEqual(1);
      expect(chapter.internalsCallouts.length).toBeGreaterThanOrEqual(1);
      expect(chapter.quiz).toHaveLength(3);

      for (const q of chapter.quiz) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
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

  it('validates all 8 Capstone rubrics sum to 100 and align with on-disk capstone packs', () => {
    for (const capstone of CAPSTONES) {
      const tsSum = capstone.rubric.reduce((acc, item) => acc + item.maxScore, 0);
      expect(tsSum, `${capstone.id} TS rubric sum`).toBe(100);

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
      const jsonCriteria = extractRubricCriteria(CAPSTONE_RUBRICS[rubricKey!]);
      const jsonSum = jsonCriteria.reduce((acc, item) => acc + item.maxScore, 0);
      expect(jsonSum, `${capstone.id} JSON rubric sum`).toBe(100);
      expect(jsonCriteria.length).toBe(capstone.rubric.length);
      for (let i = 0; i < capstone.rubric.length; i += 1) {
        expect(jsonCriteria[i].id).toBe(capstone.rubric[i].id);
        expect(jsonCriteria[i].maxScore).toBe(capstone.rubric[i].maxScore);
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
