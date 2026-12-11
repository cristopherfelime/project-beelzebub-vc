import type { AnimatedFlowVisualSpec } from '../curriculum/types';

// Keep the author's edge order, including back edges and parallel branches.
// An explicitly highlighted actor may have no edge in this particular step.
export function flowScene(spec: AnimatedFlowVisualSpec, step: number | 'all') {
  const byId = new Map(spec.nodes.map(node => [node.id, node]));
  const frame = step === 'all' ? null : spec.steps[step];
  const indices = frame ? frame.activeEdgeIndices ?? [] : spec.edges.map((_, i) => i);
  const connected = new Set<string>();
  const links = indices.map(index => {
    const edge = spec.edges[index];
    const source = byId.get(edge.from);
    const target = byId.get(edge.to);
    if (!source || !target) throw new Error(`Unknown node in ${spec.id} at edge ${index}`);
    connected.add(source.id);
    connected.add(target.id);
    return { source, target, edge, index };
  });
  const standalone = spec.nodes.filter(n => !connected.has(n.id) && (!frame || frame.activeNodeIds.includes(n.id)));
  return { links, standalone };
}
