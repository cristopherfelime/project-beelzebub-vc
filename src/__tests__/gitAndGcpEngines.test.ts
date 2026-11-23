import { describe, it, expect } from 'vitest';
import {
  GIT_PRESETS,
  applyGitAction,
  createGitSim,
  getHeadHash,
  getReachableCommitHashes,
  resolveGitRef,
} from '../engines/gitEngine';
import {
  GCP_TOPOLOGY_EDGES,
  GCP_TOPOLOGY_NODES,
  GCP_WORKLOAD_PRESETS,
  estimateGcpCost,
} from '../engines/gcpEngine';

describe('gitEngine immutable DAG simulator', () => {
  it('initializes all 5 presets cleanly without errors', () => {
    expect(GIT_PRESETS).toHaveLength(5);
    for (const preset of GIT_PRESETS) {
      const sim = createGitSim(preset.id);
      expect(sim.presetId).toBe(preset.id);
      expect(sim.lastError).toBeNull();
      expect(sim.commitOrder.length).toBeGreaterThanOrEqual(2);
      expect(sim.reflog.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps state strictly immutable and supports branch, commit, checkout & fast-forward merge', () => {
    const initial = createGitSim('solo-linear');
    const beforeCount = initial.commitOrder.length;
    const featTipBefore = initial.branches['feat/pipeline'];

    const afterBranch = applyGitAction(initial, {
      type: 'checkout',
      target: 'main',
    });
    expect(initial.head).toEqual({ type: 'branch', name: 'feat/pipeline' });
    expect(afterBranch.head).toEqual({ type: 'branch', name: 'main' });

    const afterFf = applyGitAction(afterBranch, {
      type: 'merge',
      sourceBranch: 'feat/pipeline',
    });
    expect(afterFf.branches.main).toBe(featTipBefore);
    expect(afterFf.commitOrder.length).toBe(beforeCount);
    expect(afterFf.lastOutput).toContain('Fast-forward');

    // --no-ff creates an explicit 2-parent merge commit
    const afterNoFf = applyGitAction(afterBranch, {
      type: 'merge',
      sourceBranch: 'feat/pipeline',
      noFf: true,
    });
    const mergeTip = afterNoFf.commits[afterNoFf.branches.main];
    expect(mergeTip.isMerge).toBe(true);
    expect(mergeTip.parents).toHaveLength(2);
  });

  it('replays commits with new hashes on rebase while keeping old commits in reflog', () => {
    const sim = createGitSim('rebase-vs-merge');
    const oldFeatTip = sim.branches['feat/rag'];
    const mainTip = sim.branches.main;

    const rebased = applyGitAction(sim, { type: 'rebase', ontoBranch: 'main' });
    expect(rebased.lastError).toBeNull();
    const newFeatTip = rebased.branches['feat/rag'];
    expect(newFeatTip).not.toBe(oldFeatTip);

    const replayedHead = rebased.commits[newFeatTip];
    expect(replayedHead.replayedFrom).toBe(oldFeatTip);
    const parentOfHead = rebased.commits[replayedHead.parents[0]];
    expect(parentOfHead.parents[0]).toBe(mainTip);

    // Original pre-rebase commit node and reflog entry still exist
    expect(rebased.commits[oldFeatTip]).toBeDefined();
    expect(rebased.reflog.some((entry) => entry.headHash === oldFeatTip)).toBe(true);
  });

  it('supports cherry-pick, safe revert, reset modes, stash, and reflog rescue', () => {
    const cpSim = createGitSim('hotfix-cherry-pick');
    const hotfixHash = cpSim.commitOrder.find((h) =>
      cpSim.commits[h].message.includes('HOTFIX'),
    );
    expect(hotfixHash).toBeDefined();
    const releaseBefore = cpSim.branches['release/v1'];
    const cpAfter = applyGitAction(cpSim, {
      type: 'cherry-pick',
      targetHash: hotfixHash!,
    });
    const newReleaseTip = cpAfter.commits[cpAfter.branches['release/v1']];
    expect(newReleaseTip.cherryPickedFrom).toBe(hotfixHash);
    expect(newReleaseTip.parents[0]).toBe(releaseBefore);

    const revSim = createGitSim('safe-revert-main');
    const revBeforeCount = revSim.commitOrder.length;
    const revAfter = applyGitAction(revSim, {
      type: 'revert',
      targetHash: 'HEAD',
    });
    expect(revAfter.commitOrder.length).toBe(revBeforeCount + 1);
    const revTip = revAfter.commits[getHeadHash(revAfter)];
    expect(revTip.isRevert).toBe(true);

    // Stash push + pop + empty pop error
    const stashed = applyGitAction(revAfter, {
      type: 'stash-push',
      label: 'hotfix draft',
    });
    expect(stashed.stash).toHaveLength(1);
    const popped = applyGitAction(stashed, { type: 'stash-pop' });
    expect(popped.stash).toHaveLength(0);
    expect(popped.workingTreeDirty.length).toBeGreaterThan(0);
    const emptyPop = applyGitAction(popped, { type: 'stash-pop' });
    expect(emptyPop.lastError).not.toBeNull();

    // Soft/mixed reset tracking
    const softReset = applyGitAction(revAfter, {
      type: 'reset',
      mode: 'soft',
      targetRef: 'HEAD~1',
    });
    expect(softReset.stagedChanges.length).toBeGreaterThan(0);
    const mixedReset = applyGitAction(revAfter, {
      type: 'reset',
      mode: 'mixed',
      targetRef: 'HEAD~1',
    });
    expect(mixedReset.workingTreeDirty.length).toBeGreaterThan(0);

    // Reflog rescue preset: lost commits are unreachable until rescued via HEAD@{1}
    const rescueSim = createGitSim('reflog-rescue');
    const lostHash = resolveGitRef(rescueSim, 'HEAD@{1}');
    expect(lostHash).not.toBeNull();
    expect(getReachableCommitHashes(rescueSim).has(lostHash!)).toBe(false);

    const rescued = applyGitAction(rescueSim, {
      type: 'reset',
      mode: 'hard',
      targetRef: 'HEAD@{1}',
    });
    expect(getHeadHash(rescued)).toBe(lostHash);
    expect(getReachableCommitHashes(rescued).has(lostHash!)).toBe(true);
  });
});

describe('gcpEngine topology & $300 credit runway estimator', () => {
  it('defines all 11 core GCP + Vertex AI + GKE nodes with valid topology edges', () => {
    expect(GCP_TOPOLOGY_NODES).toHaveLength(11);
    const nodeIds = new Set(GCP_TOPOLOGY_NODES.map((n) => n.id));
    expect(nodeIds.has('bigquery')).toBe(true);
    expect(nodeIds.has('gke')).toBe(true);
    expect(nodeIds.has('vertex-endpoints')).toBe(true);

    for (const edge of GCP_TOPOLOGY_EDGES) {
      expect(nodeIds.has(edge.from)).toBe(true);
      expect(nodeIds.has(edge.to)).toBe(true);
    }
  });

  it('estimates $0 free-tier hobby runway as null and flags high-burn cloud traps', () => {
    const hobbyPreset = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'hobby-de-duckdb-bq')!;
    const hobbyEst = estimateGcpCost(hobbyPreset.config);
    expect(hobbyEst.totalMonthlyUsd).toBe(0);
    expect(hobbyEst.creditRunwayMonths).toBeNull();
    expect(hobbyEst.creditRunwayDays).toBeNull();
    expect(hobbyEst.riskLevel).toBe('safe');

    const streamPreset = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'streaming-pubsub-dataflow')!;
    const streamEst = estimateGcpCost(streamPreset.config);
    expect(streamEst.totalMonthlyUsd).toBeGreaterThan(0);
    expect(streamEst.warnings.some((w) => w.includes('Unpartitioned BigQuery'))).toBe(true);
    expect(streamEst.warnings.some((w) => w.includes('min-instances'))).toBe(true);

    const vertexPreset = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'vertex-training-eval')!;
    const vertexEst = estimateGcpCost(vertexPreset.config);
    expect(vertexEst.riskLevel).toBe('burn-alert');
    expect(vertexEst.totalMonthlyUsd).toBeGreaterThan(500);
    expect(vertexEst.creditRunwayMonths).not.toBeNull();
    expect(vertexEst.creditRunwayMonths!).toBeLessThan(1);
    expect(vertexEst.warnings.some((w) => w.includes('Vertex AI L4 Endpoint'))).toBe(true);

    const gkePreset = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'gke-gpu-overload')!;
    const gkeEst = estimateGcpCost(gkePreset.config);
    expect(gkeEst.riskLevel).toBe('burn-alert');
    expect(gkeEst.warnings.some((w) => w.includes('GKE Autopilot'))).toBe(true);
    expect(gkeEst.warnings.some((w) => w.includes('Cloud Composer'))).toBe(true);

    const shareSum = gkeEst.breakdown.reduce((acc, item) => acc + item.sharePct, 0);
    expect(shareSum).toBeCloseTo(100, 0);
  });
});
