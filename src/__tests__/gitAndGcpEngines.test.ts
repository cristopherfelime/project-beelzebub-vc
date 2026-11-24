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
  CLOUD_NETWORK_IAM_PRESETS,
  GCP_TOPOLOGY_EDGES,
  GCP_TOPOLOGY_NODES,
  GCP_WORKLOAD_PRESETS,
  compareMultiCloudWorkload,
  estimateGcpCost,
  traceCloudNetworkAndIam,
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

  it('models the $10/mo gdp-10-live-lab preset with ephemeral GKE burst, Artifact Registry, and US GCS free tier', () => {
    const gdpPreset = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'gdp-10-live-lab')!;
    expect(gdpPreset).toBeDefined();

    const est = estimateGcpCost(gdpPreset.config);
    expect(est.budgetMode).toBe('gdp-10-monthly');
    expect(est.creditBudgetUsd).toBe(10);
    expect(est.safetyBufferUsd).toBe(8);
    expect(est.riskLevel).toBe('safe');
    expect(est.withinSafetyBuffer).toBe(true);
    expect(est.totalMonthlyUsd).toBeGreaterThan(0);
    expect(est.totalMonthlyUsd).toBeLessThanOrEqual(8);

    const gkeRow = est.breakdown.find((item) => item.serviceId === 'gke')!;
    expect(gkeRow.monthlyUsd).toBeGreaterThan(0);
    expect(gkeRow.monthlyUsd).toBeLessThan(1);

    const arRow = est.breakdown.find((item) => item.serviceId === 'artifact-registry')!;
    expect(arRow.monthlyUsd).toBe(0.1);

    const arFree = estimateGcpCost({
      ...gdpPreset.config,
      artifactRegistryGb: 0.5,
    });
    expect(arFree.breakdown.find((item) => item.serviceId === 'artifact-registry')!.monthlyUsd).toBe(0);

    const arOver = estimateGcpCost({
      ...gdpPreset.config,
      artifactRegistryGb: 5.5,
    });
    expect(arOver.breakdown.find((item) => item.serviceId === 'artifact-registry')!.monthlyUsd).toBe(0.5);

    const usGcs = estimateGcpCost({
      ...gdpPreset.config,
      gcsStorageGb: 4,
      nonUsGcsRegion: false,
    });
    expect(usGcs.breakdown.find((item) => item.serviceId === 'gcs')!.monthlyUsd).toBe(0);

    const nonUsGcs = estimateGcpCost({
      ...gdpPreset.config,
      gcsStorageGb: 4,
      nonUsGcsRegion: true,
    });
    expect(nonUsGcs.breakdown.find((item) => item.serviceId === 'gcs')!.monthlyUsd).toBe(0.08);
    expect(nonUsGcs.warnings.some((w) => w.includes('Non-US GCS'))).toBe(true);
  });

  it('triggers budget-relative burn-alert in $10/mo mode on $9/$20 spend and always-on cloud traps', () => {
    const baseMicro = {
      ...GCP_WORKLOAD_PRESETS.find((p) => p.id === 'gdp-10-live-lab')!.config,
      gkeMonthlyHours: 0,
      artifactRegistryGb: 0,
      vertexPipelinesRunsPerMonth: 0,
      vertexGenAiMillionTokens: 0,
    };

    const watchEst = estimateGcpCost({
      ...baseMicro,
      vertexGenAiMillionTokens: 18, // $6.30/mo (>50% and <=80% of $10)
    });
    expect(watchEst.totalMonthlyUsd).toBe(6.3);
    expect(watchEst.withinSafetyBuffer).toBe(true);
    expect(watchEst.riskLevel).toBe('watch');

    const nineDollarEst = estimateGcpCost({
      ...baseMicro,
      vertexGenAiMillionTokens: 26, // $9.10/mo (>80% of $10)
    });
    expect(nineDollarEst.totalMonthlyUsd).toBeGreaterThan(8);
    expect(nineDollarEst.withinSafetyBuffer).toBe(false);
    expect(nineDollarEst.riskLevel).toBe('burn-alert');

    const twentyDollarEst = estimateGcpCost({
      ...baseMicro,
      bqMonthlyScanTb: 4.5,
      bqPartitionedAndClustered: false,
    });
    expect(twentyDollarEst.totalMonthlyUsd).toBeGreaterThan(20);
    expect(twentyDollarEst.withinSafetyBuffer).toBe(false);
    expect(twentyDollarEst.riskLevel).toBe('burn-alert');

    const lbTrap = estimateGcpCost({
      ...baseMicro,
      loadBalancerEnabled: true,
    });
    expect(lbTrap.riskLevel).toBe('burn-alert');
    expect(lbTrap.withinSafetyBuffer).toBe(false);
    expect(lbTrap.breakdown.some((b) => b.serviceId === 'cloud-lb' && b.monthlyUsd === 18)).toBe(true);

    const natTrap = estimateGcpCost({
      ...baseMicro,
      vpcConnectorOrNatEnabled: true,
    });
    expect(natTrap.riskLevel).toBe('burn-alert');
    expect(natTrap.withinSafetyBuffer).toBe(false);
    expect(natTrap.breakdown.some((b) => b.serviceId === 'vpc-nat' && b.monthlyUsd === 15)).toBe(true);

    const minInstTrap = estimateGcpCost({
      ...baseMicro,
      cloudRunMinInstances: 1,
    });
    expect(minInstTrap.riskLevel).toBe('burn-alert');
    expect(minInstTrap.withinSafetyBuffer).toBe(false);
  });

  it('traces VPC CIDR conflicts, CoreDNS UDP/53 blocks, Cloud NAT exhaustion, and WIF OIDC impersonation', () => {
    const hardened = CLOUD_NETWORK_IAM_PRESETS.find((p) => p.id === 'secure-zero-idle-pga')!;
    const okTrace = traceCloudNetworkAndIam(hardened.input);
    expect(okTrace.overallAllowed).toBe(true);
    expect(okTrace.tokenAccepted).toBe(true);
    expect(okTrace.cidrConflict).toBe(false);
    expect(okTrace.dnsReachable).toBe(true);
    expect(okTrace.estimatedNetworkIdleUsd).toBe(0);
    expect(okTrace.hops.every((h) => h.status === 'pass')).toBe(true);

    const broken = CLOUD_NETWORK_IAM_PRESETS.find((p) => p.id === 'broken-dns-and-overlap')!;
    const brokenTrace = traceCloudNetworkAndIam(broken.input);
    expect(brokenTrace.overallAllowed).toBe(false);
    expect(brokenTrace.cidrConflict).toBe(true);
    expect(brokenTrace.dnsReachable).toBe(false);
    expect(brokenTrace.tokenAccepted).toBe(false);
    expect(brokenTrace.estimatedNetworkIdleUsd).toBe(15);

    const blockedDns = traceCloudNetworkAndIam({
      ...hardened.input,
      allowCoreDnsUdp53: false,
    });
    expect(blockedDns.dnsReachable).toBe(false);
    expect(blockedDns.overallAllowed).toBe(false);
    expect(blockedDns.hops.find((h) => h.hopId === 'k8s-dns-egress')!.status).toBe('fail');

    const natExhaustion = traceCloudNetworkAndIam({
      ...hardened.input,
      googleApiEgressMode: 'cloud-nat',
      budgetMode: 'gdp-10-monthly',
    });
    expect(natExhaustion.estimatedNetworkIdleUsd).toBe(15);
    expect(natExhaustion.hops.find((h) => h.hopId === 'gcp-api-egress')!.status).toBe('fail');
    expect(natExhaustion.overallAllowed).toBe(false);

    const wildcardWif = traceCloudNetworkAndIam({
      ...hardened.input,
      wifAttributeCondition: '',
    });
    expect(wildcardWif.tokenAccepted).toBe(false);
    expect(wildcardWif.overallAllowed).toBe(false);

    const ownerOnlyWif = traceCloudNetworkAndIam({
      ...hardened.input,
      wifAttributeCondition: "assertion.repository_owner == 'acme'",
    });
    expect(ownerOnlyWif.tokenAccepted).toBe(false);
    expect(ownerOnlyWif.overallAllowed).toBe(false);

    const forkImpersonation = traceCloudNetworkAndIam({
      ...hardened.input,
      tokenRepo: 'attacker-fork/beelzebub-prod',
    });
    expect(forkImpersonation.tokenAccepted).toBe(false);
    expect(forkImpersonation.overallAllowed).toBe(false);
    expect(forkImpersonation.hops.find((h) => h.hopId === 'iam-oidc-wif')!.detail).toContain(
      'STS rejected OIDC token',
    );

    for (const bypassCel of [
      "assertion.repository == 'acme/beelzebub-prod' || true",
      "assertion.repository != 'evil/repo'",
      "assertion.repository.matches('.*')",
    ]) {
      const bypassTrace = traceCloudNetworkAndIam({
        ...hardened.input,
        wifAttributeCondition: bypassCel,
      });
      expect(bypassTrace.tokenAccepted, `bypass CEL must fail: ${bypassCel}`).toBe(false);
      expect(bypassTrace.overallAllowed, `bypass CEL must block: ${bypassCel}`).toBe(false);
    }
  });

  it('compares multi-cloud GCP, AWS, and Azure workloads with non-negative costs', () => {
    const hobby = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'hobby-de-duckdb-bq')!;
    const hobbyCompare = compareMultiCloudWorkload(hobby.config);
    expect(hobbyCompare.rows).toHaveLength(8);
    expect(hobbyCompare.gcpTotalUsd).toBe(0);
    expect(hobbyCompare.awsTotalUsd).toBeGreaterThan(0);
    expect(hobbyCompare.azureTotalUsd).toBeGreaterThanOrEqual(0);
    expect(hobbyCompare.cheapestProvider).toBe('GCP');

    const gdp = GCP_WORKLOAD_PRESETS.find((p) => p.id === 'gdp-10-live-lab')!;
    const gdpCompare = compareMultiCloudWorkload(gdp.config);
    expect(gdpCompare.rows).toHaveLength(8);
    for (const row of gdpCompare.rows) {
      expect(row.gcpService.length).toBeGreaterThan(0);
      expect(row.awsService.length).toBeGreaterThan(0);
      expect(row.azureService.length).toBeGreaterThan(0);
      expect(row.gcpUsd).toBeGreaterThanOrEqual(0);
      expect(row.awsUsd).toBeGreaterThanOrEqual(0);
      expect(row.azureUsd).toBeGreaterThanOrEqual(0);
    }
    expect(gdpCompare.gcpTotalUsd).toBeCloseTo(
      gdpCompare.rows.reduce((s, r) => s + r.gcpUsd, 0),
      2,
    );
    expect(gdpCompare.awsTotalUsd).toBeCloseTo(
      gdpCompare.rows.reduce((s, r) => s + r.awsUsd, 0),
      2,
    );
    expect(gdpCompare.azureTotalUsd).toBeCloseTo(
      gdpCompare.rows.reduce((s, r) => s + r.azureUsd, 0),
      2,
    );
    expect(['GCP', 'AWS', 'Azure']).toContain(gdpCompare.cheapestProvider);
  });
});
