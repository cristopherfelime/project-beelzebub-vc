import { describe, it, expect } from 'vitest';
import { ALL_CHAPTERS } from '../curriculum/registry';
import { lessonGuides } from '../curriculum/lessonGuides';
import { practiceLabel, simTargets } from '../curriculum/simTargets';
import { codeTokens } from '../engines/codeTokens';
import { flowScene } from '../engines/flowScene';

describe('Lesson navigation and interactive scenes', () => {
  it('gives every section and experiment a unique label within the lesson', () => {
    expect(Object.keys(lessonGuides).sort()).toEqual(ALL_CHAPTERS.map(c => c.id).sort());
    for (const chapter of ALL_CHAPTERS) {
      const guide = lessonGuides[chapter.id];
      expect(guide.title).toBeTruthy();
      expect(guide.sections).toHaveLength(chapter.sections.length);
      expect(guide.experiments).toHaveLength(chapter.visuals.length);
      for (const labels of [guide.sections, guide.experiments]) {
        expect(new Set(labels.filter(Boolean)).size).toBe(labels.length);
      }
    }
  });

  it('preserves the source text of every example in the code reader', () => {
    for (const chapter of ALL_CHAPTERS) {
      for (const sample of chapter.codeComparisons) {
        for (const code of [sample.badCode, sample.goodCode]) {
          const highlighted = code.split('\n').map(line =>
            codeTokens(line, sample.language).map(t => t.text).join(''),
          );
          expect(highlighted.join('\n')).toBe(code);
        }
      }
    }
  });

  it('opens the correct lab family for every embedded experiment', () => {
    for (const visual of ALL_CHAPTERS.flatMap(c => c.visuals)) {
      if (visual.kind === 'embedded-sim') expect(simTargets[visual.simId].track).toBe(visual.targetTrack);
    }
  });

  it('routes every practice shortcut to a tab in the right track', () => {
    const targets = [
      ...Object.values(simTargets),
      { track: 'de', tab: 'crucible' },
      { track: 'rust-go', tab: 'memory' },
    ];
    for (const c of ALL_CHAPTERS) {
      expect(targets).toContainEqual({ track: c.relatedLabTrack, tab: c.relatedLabTab });
      expect(practiceLabel(c.relatedLabTab)).toBeTruthy();
      const firstLab = c.visuals.find(v => v.kind === 'embedded-sim');
      if (firstLab) expect(c.relatedLabTab).toBe(simTargets[firstLab.simId].tab);
    }
  });

  it('preserves every connection, its direction, and highlighted standalone nodes', () => {
    for (const visual of ALL_CHAPTERS.flatMap(c => c.visuals)) {
      if (visual.kind !== 'animated-flow') continue;
      expect(visual.steps.length).toBeGreaterThan(0);
      expect(flowScene(visual, 'all').links.map(link => link.edge)).toEqual(visual.edges);
      visual.steps.forEach((step, i) => {
        const { links, standalone } = flowScene(visual, i);
        expect(links.map(link => link.index)).toEqual(step.activeEdgeIndices ?? []);
        const actors = new Set(standalone.map(n => n.id));
        for (const { edge, source, target } of links) {
          expect([source.id, target.id]).toEqual([edge.from, edge.to]);
          actors.add(source.id);
          actors.add(target.id);
        }
        expect(step.activeNodeIds.every(id => actors.has(id))).toBe(true);
      });
    }
  });
});
