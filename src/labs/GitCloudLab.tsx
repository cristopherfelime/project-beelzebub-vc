import { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangleIcon, CheckIcon } from '../components/UiIcons';
import {
  ArchNodeGlyph,
  ArchNodeSilhouette,
  inferArchNodeKind,
} from '../components/ArchNodeGraphics';
import {
  GCP_TOPOLOGY_EDGES,
  GCP_TOPOLOGY_NODES,
  GCP_WORKLOAD_PRESETS,
  estimateGcpCost,
  type GcpServiceId,
  type GcpTopologyNode,
  type GcpWorkloadConfig,
  type GcpWorkloadPresetId,
} from '../engines/gcpEngine';
import {
  GIT_PRESETS,
  applyGitAction,
  createGitSim,
  getHeadHash,
  getReachableCommitHashes,
  type GitCommitNode,
  type GitPresetId,
  type GitSimState,
} from '../engines/gitEngine';

type GitCloudTab = 'git' | 'gcp';

const LANE_COLORS = ['#38bdf8', '#f97316', '#22c55e', '#a855f7', '#eab308'];

const LAYER_META: Record<GcpTopologyNode['layer'], { title: string; color: string; x: number }> = {
  'storage-ingest': { title: 'Ingest & Storage', color: '#38bdf8', x: 42 },
  'processing-orchestration': { title: 'ETL & Warehouse', color: '#f97316', x: 290 },
  'serving-compute': { title: 'Compute & K8s', color: '#22c55e', x: 538 },
  'vertex-ai': { title: 'Vertex AI Suite', color: '#a855f7', x: 786 },
};

function getLaneColor(lane: number): string {
  return LANE_COLORS[((lane % LANE_COLORS.length) + LANE_COLORS.length) % LANE_COLORS.length];
}

export function GitCloudLab({
  completedActivities,
  onCompleteActivity,
  initialTab = 'git',
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: GitCloudTab;
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  const [tab, setTab] = useState<GitCloudTab>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // ============================================================================
  // Git DAG Simulator State
  // ============================================================================
  const [presetId, setPresetId] = useState<GitPresetId>('rebase-vs-merge');
  const [sim, setSim] = useState<GitSimState>(() => createGitSim('rebase-vs-merge'));
  const [selectedCommitHash, setSelectedCommitHash] = useState<string | null>(null);

  const [commitMsg, setCommitMsg] = useState<string>('feat: validate partition filter');
  const [newBranchName, setNewBranchName] = useState<string>('feat/telemetry');
  const [checkoutTarget, setCheckoutTarget] = useState<string>('main');
  const [mergeSource, setMergeSource] = useState<string>('main');
  const [mergeNoFf, setMergeNoFf] = useState<boolean>(false);
  const [cherryHash, setCherryHash] = useState<string>('');
  const [resetRef, setResetRef] = useState<string>('HEAD~1');
  const [revertHash, setRevertHash] = useState<string>('');
  const [stashLabel, setStashLabel] = useState<string>('wip local refactor');

  const branchNames = useMemo(() => Object.keys(sim.branches), [sim.branches]);
  const headHash = useMemo(() => getHeadHash(sim), [sim]);
  const reachableHashes = useMemo(() => getReachableCommitHashes(sim), [sim]);

  useEffect(() => {
    if (branchNames.length > 0 && !branchNames.includes(mergeSource)) {
      setMergeSource(branchNames[0]);
    }
    if (
      branchNames.length > 0 &&
      !branchNames.includes(checkoutTarget) &&
      !sim.commits[checkoutTarget]
    ) {
      setCheckoutTarget(branchNames[0]);
    }
    if (sim.commitOrder.length > 0 && !sim.commits[cherryHash]) {
      setCherryHash(sim.commitOrder[sim.commitOrder.length - 1]);
    }
    if (sim.commitOrder.length > 0 && !sim.commits[revertHash]) {
      setRevertHash(headHash);
    }
  }, [
    branchNames,
    mergeSource,
    checkoutTarget,
    sim.commitOrder,
    sim.commits,
    cherryHash,
    revertHash,
    headHash,
  ]);

  const handleLoadPreset = (nextPreset: GitPresetId) => {
    const fresh = createGitSim(nextPreset);
    setPresetId(nextPreset);
    setSim(fresh);
    setSelectedCommitHash(getHeadHash(fresh));
  };

  const activePresetMeta =
    GIT_PRESETS.find((p) => p.id === presetId) ?? GIT_PRESETS[0];

  const orderedCommits = useMemo(
    () =>
      sim.commitOrder
        .map((h) => sim.commits[h])
        .filter((node): node is GitCommitNode => Boolean(node)),
    [sim.commitOrder, sim.commits],
  );

  const branchesAtCommit = useMemo(() => {
    const grouped = new Map<string, string[]>();
    for (const [bName, bHash] of Object.entries(sim.branches)) {
      const list = grouped.get(bHash) ?? [];
      list.push(bName);
      grouped.set(bHash, list);
    }
    return grouped;
  }, [sim.branches]);

  const dagLayout = useMemo(() => {
    const colSpacing = 122;
    const padX = 72;

    let maxTagsLane0 = 1;
    let maxTagsLowerLanes = 1;
    for (const node of orderedCommits) {
      const tagCount =
        (branchesAtCommit.get(node.hash)?.length ?? 0) +
        (node.hash === headHash && sim.head.type === 'detached' ? 1 : 0);
      if (node.lane === 0) {
        maxTagsLane0 = Math.max(maxTagsLane0, tagCount);
      } else {
        maxTagsLowerLanes = Math.max(maxTagsLowerLanes, tagCount);
      }
    }

    const padY = Math.max(74, 48 + maxTagsLane0 * 21);
    const rowSpacing = Math.max(84, 72 + maxTagsLowerLanes * 21);

    const maxLane = Math.max(1, ...orderedCommits.map((c) => c.lane));
    const width = Math.max(760, padX * 2 + Math.max(1, orderedCommits.length - 1) * colSpacing);
    const height = Math.max(240, padY + maxLane * rowSpacing + 56);

    const coords = new Map<string, { x: number; y: number; node: GitCommitNode }>();
    orderedCommits.forEach((node, idx) => {
      coords.set(node.hash, {
        x: padX + idx * colSpacing,
        y: padY + node.lane * rowSpacing,
        node,
      });
    });

    return { width, height, coords };
  }, [orderedCommits, branchesAtCommit, headHash, sim.head.type]);

  const inspectedCommit =
    (selectedCommitHash ? sim.commits[selectedCommitHash] : undefined) ?? sim.commits[headHash];

  // ============================================================================
  // GCP Topology & $300 Credit Estimator State
  // ============================================================================
  const [gcpPresetId, setGcpPresetId] = useState<GcpWorkloadPresetId>('hobby-de-duckdb-bq');
  const [gcpConfig, setGcpConfig] = useState<GcpWorkloadConfig>(
    () => GCP_WORKLOAD_PRESETS[0].config,
  );
  const [selectedGcpNodeId, setSelectedGcpNodeId] = useState<GcpServiceId>('bigquery');

  const gcpEstimate = useMemo(() => estimateGcpCost(gcpConfig), [gcpConfig]);

  const gcpNodeById = useMemo(() => {
    const map = new Map<GcpServiceId, GcpTopologyNode>();
    for (const node of GCP_TOPOLOGY_NODES) {
      map.set(node.id, node);
    }
    return map;
  }, []);

  const selectedGcpNode = gcpNodeById.get(selectedGcpNodeId) ?? GCP_TOPOLOGY_NODES[0];

  const activeSpendServices = useMemo(() => {
    const set = new Set<GcpServiceId>();
    for (const item of gcpEstimate.breakdown) {
      if (item.monthlyUsd > 0) {
        set.add(item.serviceId);
      }
    }
    return set;
  }, [gcpEstimate.breakdown]);

  const handleLoadGcpPreset = (id: GcpWorkloadPresetId) => {
    const found = GCP_WORKLOAD_PRESETS.find((p) => p.id === id);
    if (found) {
      setGcpPresetId(id);
      setGcpConfig({ ...found.config });
    }
  };

  const isDone = (id: string) => completedActivities.includes(id);

  const gitMarkerMuted = `git-arrow-muted-${uid}`;
  const gitMarkerActive = `git-arrow-active-${uid}`;
  const gcpMarkerMuted = `gcp-arrow-muted-${uid}`;
  const gcpMarkerActive = `gcp-arrow-active-${uid}`;

  const monthlySpendPct = Math.min(
    100,
    Math.round((gcpEstimate.totalMonthlyUsd / gcpEstimate.creditBudgetUsd) * 100),
  );

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Git and GCP Labs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'git'}
          className={`tab-btn ${tab === 'git' ? 'active' : ''}`}
          onClick={() => setTab('git')}
        >
          <span>1. Interactive Git DAG &amp; Reflog</span>
          {isDone('git-dag-visualizer') && <CheckIcon size={12} />}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'gcp'}
          className={`tab-btn ${tab === 'gcp' ? 'active' : ''}`}
          onClick={() => setTab('gcp')}
        >
          <span>2. GCP + Vertex AI + GKE Topology &amp; $300 Estimator</span>
          {isDone('gcp-cloud-blueprint') && <CheckIcon size={12} />}
        </button>
      </div>

      {/* ====================================================================
          TAB 1: INTERACTIVE GIT DAG SIMULATOR
         ==================================================================== */}
      {tab === 'git' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Interactive Git Commit-Graph DAG &amp; Reflog Lab</h2>
              <p className="panel-subtitle">
                Practice branching, 3-way merge vs rebase, cherry-pick, revert, reset, stash, and
                reflog rescue on a live immutable commit graph.
              </p>
            </div>
            <button
              type="button"
              className={`btn btn-sm ${isDone('git-dag-visualizer') ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => onCompleteActivity('git-dag-visualizer')}
            >
              {isDone('git-dag-visualizer')
                ? 'Completed: Git DAG Lab'
                : 'Mark Git DAG Lab Complete'}
            </button>
          </div>

          <div className="row-wrap">
            <span className="field-label">Scenarios:</span>
            {GIT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`pill ${presetId === preset.id ? 'active' : ''}`}
                onClick={() => handleLoadPreset(preset.id)}
              >
                {preset.title}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleLoadPreset(presetId)}
            >
              Reset Scenario
            </button>
          </div>

          <div className="callout">
            <div className="row-wrap">
              <strong>Goal:</strong>
              <span>{activePresetMeta.goal}</span>
              <span className="spacer" />
              <code className="kbd-chip">{activePresetMeta.recommendedCommand}</code>
            </div>
          </div>

          <div className={`callout ${sim.lastError ? 'callout-err' : 'callout-ok'}`}>
            <div className="row-wrap">
              <code className="kbd-chip">$ {sim.lastCommand}</code>
              <span>{sim.lastError ? sim.lastError : sim.lastOutput}</span>
              <span className="spacer" />
              <span className="badge badge-accent">
                HEAD -&gt;{' '}
                {sim.head.type === 'branch' ? `${sim.head.name} (${headHash})` : `detached @ ${headHash}`}
              </span>
            </div>
          </div>

          {(sim.stagedChanges.length > 0 || sim.workingTreeDirty.length > 0 || sim.stash.length > 0) && (
            <div className="row-wrap">
              {sim.stagedChanges.length > 0 && (
                <span className="badge badge-ok">
                  Staged: {sim.stagedChanges.join('; ')}
                </span>
              )}
              {sim.workingTreeDirty.length > 0 && (
                <span className="badge badge-warn">
                  Working Tree Dirty: {sim.workingTreeDirty.join('; ')}
                </span>
              )}
              {sim.stash.map((entry) => (
                <span key={entry.id} className="stash-chip">
                  {entry.id}: {entry.label} (@{entry.baseHash})
                </span>
              ))}
            </div>
          )}

          {/* Animated SVG Commit-Graph DAG */}
          <div className="git-dag-stage">
            <svg
              width={dagLayout.width}
              height={dagLayout.height}
              viewBox={`0 0 ${dagLayout.width} ${dagLayout.height}`}
              role="img"
              aria-label="Interactive Git commit DAG visualization"
            >
              <defs>
                <marker
                  id={gitMarkerMuted}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,1 L6,3.5 L0,6 Z" fill="#475569" />
                </marker>
                <marker
                  id={gitMarkerActive}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0,1 L6,3.5 L0,6 Z" fill="#f97316" />
                </marker>
              </defs>

              {/* Edges from parent -> child */}
              {orderedCommits.map((node) => {
                const childPos = dagLayout.coords.get(node.hash);
                if (!childPos) {
                  return null;
                }
                const isReachable = reachableHashes.has(node.hash);
                const touchesHead = node.hash === headHash;

                return node.parents.map((parentHash, pIdx) => {
                  const parentPos = dagLayout.coords.get(parentHash);
                  if (!parentPos) {
                    return null;
                  }
                  const x1 = parentPos.x;
                  const y1 = parentPos.y;
                  const x2 = childPos.x;
                  const y2 = childPos.y;
                  const midX = (x1 + x2) / 2;
                  const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
                  const edgeColor = !isReachable
                    ? '#475569'
                    : pIdx > 0
                      ? '#a855f7'
                      : getLaneColor(node.lane);

                  return (
                    <g key={`${parentHash}->${node.hash}`}>
                      <path
                        d={d}
                        fill="none"
                        stroke={edgeColor}
                        strokeWidth={touchesHead ? 2.8 : 2}
                        strokeDasharray={!isReachable ? '4 4' : undefined}
                        strokeOpacity={isReachable ? 0.9 : 0.42}
                        markerEnd={`url(#${touchesHead ? gitMarkerActive : gitMarkerMuted})`}
                      />
                      {touchesHead && isReachable && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#fb923c"
                          strokeWidth={2.5}
                          className="svg-edge-active"
                        />
                      )}
                    </g>
                  );
                });
              })}

              {/* Commit Nodes & Ref Pointers */}
              {orderedCommits.map((node) => {
                const pos = dagLayout.coords.get(node.hash);
                if (!pos) {
                  return null;
                }
                const isHead = node.hash === headHash;
                const isSelected = inspectedCommit?.hash === node.hash;
                const isReachable = reachableHashes.has(node.hash);
                const laneColor = getLaneColor(node.lane);
                const refs = branchesAtCommit.get(node.hash) ?? [];

                return (
                  <g
                    key={node.hash}
                    role="button"
                    tabIndex={0}
                    aria-label={`Commit ${node.hash}: ${node.message}`}
                    style={{ cursor: 'pointer', opacity: isReachable ? 1 : 0.5 }}
                    onClick={() => setSelectedCommitHash(node.hash)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedCommitHash(node.hash);
                      }
                    }}
                  >
                    {/* Branch labels above node */}
                    {refs.map((branchName, bIdx) => {
                      const isCurrentBranch =
                        sim.head.type === 'branch' && sim.head.name === branchName;
                      const labelText = isCurrentBranch ? `HEAD -> ${branchName}` : branchName;
                      const tagW = Math.min(138, Math.max(58, labelText.length * 6.8 + 14));
                      const tagY = pos.y - 44 - bIdx * 21;
                      return (
                        <g key={branchName} transform={`translate(${pos.x - tagW / 2}, ${tagY})`}>
                          <rect
                            width={tagW}
                            height={18}
                            rx={5}
                            fill={isCurrentBranch ? '#3a2011' : '#122c3f'}
                            stroke={isCurrentBranch ? '#f97316' : '#38bdf8'}
                            strokeWidth={1.2}
                          />
                          <text
                            x={tagW / 2}
                            y={12}
                            textAnchor="middle"
                            fill={isCurrentBranch ? '#fed7aa' : '#bae6fd'}
                            fontSize="9.5"
                            fontWeight="700"
                            fontFamily="ui-monospace, monospace"
                          >
                            {labelText.length > 19 ? `${labelText.slice(0, 16)}..` : labelText}
                          </text>
                        </g>
                      );
                    })}

                    {isHead && sim.head.type === 'detached' && (
                      <g transform={`translate(${pos.x - 42}, ${pos.y - 44 - refs.length * 21})`}>
                        <rect
                          width={84}
                          height={18}
                          rx={5}
                          fill="#3d171c"
                          stroke="#ef4444"
                          strokeWidth={1.2}
                        />
                        <text
                          x={42}
                          y={12}
                          textAnchor="middle"
                          fill="#fecaca"
                          fontSize="9.5"
                          fontWeight="700"
                          fontFamily="ui-monospace, monospace"
                        >
                          detached HEAD
                        </text>
                      </g>
                    )}

                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r={isHead ? 18 : 15}
                      fill={isReachable ? '#121722' : '#0b0e14'}
                      stroke={isSelected ? '#eef2f8' : isHead ? '#f97316' : laneColor}
                      strokeWidth={isSelected || isHead ? 3 : 2}
                      strokeDasharray={!isReachable ? '3 3' : undefined}
                    />
                    <text
                      x={pos.x}
                      y={pos.y + 3.5}
                      textAnchor="middle"
                      fill="#eef2f8"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="ui-monospace, monospace"
                    >
                      {node.hash.slice(0, 5)}
                    </text>

                    <text
                      x={pos.x}
                      y={pos.y + 30}
                      textAnchor="middle"
                      fill={isReachable ? '#cbd5e1' : '#7b89a2'}
                      fontSize="10"
                    >
                      {node.message.length > 18
                        ? `${node.message.slice(0, 16)}..`
                        : node.message}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Commit Inspector */}
          {inspectedCommit && (
            <div className="git-inspector">
              <div className="row-wrap">
                <strong className="mono">{inspectedCommit.hash}</strong>
                <span>{inspectedCommit.message}</span>
                {!reachableHashes.has(inspectedCommit.hash) && (
                  <span className="badge badge-warn">Orphaned (Reflog Only)</span>
                )}
                {inspectedCommit.isMerge && <span className="badge badge-accent">Merge</span>}
                {inspectedCommit.isRevert && <span className="badge badge-ok">Revert</span>}
                {inspectedCommit.replayedFrom && (
                  <span className="badge">replayed from {inspectedCommit.replayedFrom}</span>
                )}
                {inspectedCommit.cherryPickedFrom && (
                  <span className="badge">cherry-picked from {inspectedCommit.cherryPickedFrom}</span>
                )}
              </div>
              <div className="row-wrap" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                <span>
                  Parents:{' '}
                  {inspectedCommit.parents.length > 0
                    ? inspectedCommit.parents.join(', ')
                    : '(root commit)'}
                </span>
                <span>| Originated on: {inspectedCommit.branchHint}</span>
                <span className="spacer" />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'checkout', target: inspectedCommit.hash }),
                    )
                  }
                >
                  Checkout Commit
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, {
                        type: 'cherry-pick',
                        targetHash: inspectedCommit.hash,
                      }),
                    )
                  }
                >
                  Cherry-Pick Here
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'revert', targetHash: inspectedCommit.hash }),
                    )
                  }
                >
                  Revert Here
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, {
                        type: 'reset',
                        mode: 'hard',
                        targetRef: inspectedCommit.hash,
                      }),
                    )
                  }
                >
                  Reset --hard Here
                </button>
              </div>
            </div>
          )}

          {/* Git Command Workbench */}
          <div className="git-cmd-grid">
            <div className="git-action-group">
              <span className="field-label">Commit &amp; Branch</span>
              <div className="row">
                <input
                  aria-label="Commit message"
                  className="input"
                  value={commitMsg}
                  placeholder="commit message"
                  onChange={(e) => setCommitMsg(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setSim((prev) => applyGitAction(prev, { type: 'commit', message: commitMsg }))
                  }
                >
                  git commit
                </button>
              </div>
              <div className="row">
                <input
                  aria-label="New branch name"
                  className="input"
                  value={newBranchName}
                  placeholder="new branch name"
                  onChange={(e) => setNewBranchName(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'branch', name: newBranchName, checkout: false }),
                    )
                  }
                >
                  git branch
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'branch', name: newBranchName, checkout: true }),
                    )
                  }
                >
                  checkout -b
                </button>
              </div>
            </div>

            <div className="git-action-group">
              <span className="field-label">Checkout, Merge &amp; Rebase</span>
              <div className="row">
                <select
                  aria-label="Checkout target branch or commit"
                  className="select"
                  value={checkoutTarget}
                  onChange={(e) => setCheckoutTarget(e.target.value)}
                >
                  {branchNames.map((b) => (
                    <option key={b} value={b}>
                      branch: {b}
                    </option>
                  ))}
                  {orderedCommits.map((c) => (
                    <option key={c.hash} value={c.hash}>
                      {c.hash} ({c.message.slice(0, 24)})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'checkout', target: checkoutTarget }),
                    )
                  }
                >
                  git checkout
                </button>
              </div>
              <div className="row-wrap">
                <select
                  aria-label="Merge or rebase target branch"
                  className="select"
                  style={{ flex: 1 }}
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                >
                  {branchNames.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <label className="row" style={{ fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={mergeNoFf}
                    onChange={(e) => setMergeNoFf(e.target.checked)}
                  />
                  --no-ff
                </label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, {
                        type: 'merge',
                        sourceBranch: mergeSource,
                        noFf: mergeNoFf,
                      }),
                    )
                  }
                >
                  git merge
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'rebase', ontoBranch: mergeSource }),
                    )
                  }
                >
                  git rebase
                </button>
              </div>
            </div>

            <div className="git-action-group">
              <span className="field-label">Cherry-Pick &amp; Safe Revert</span>
              <div className="row">
                <select
                  aria-label="Cherry-pick commit hash"
                  className="select"
                  value={cherryHash}
                  onChange={(e) => setCherryHash(e.target.value)}
                >
                  {orderedCommits.map((c) => (
                    <option key={c.hash} value={c.hash}>
                      {c.hash}: {c.message.slice(0, 32)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'cherry-pick', targetHash: cherryHash }),
                    )
                  }
                >
                  cherry-pick
                </button>
              </div>
              <div className="row">
                <select
                  aria-label="Revert commit hash"
                  className="select"
                  value={revertHash}
                  onChange={(e) => setRevertHash(e.target.value)}
                >
                  {orderedCommits.map((c) => (
                    <option key={c.hash} value={c.hash}>
                      {c.hash}: {c.message.slice(0, 32)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'revert', targetHash: revertHash }),
                    )
                  }
                >
                  git revert
                </button>
              </div>
            </div>

            <div className="git-action-group">
              <span className="field-label">Reset (--soft / --mixed / --hard) &amp; Stash</span>
              <div className="row-wrap">
                <input
                  aria-label="Reset target ref"
                  className="input mono"
                  style={{ flex: 1, minWidth: 120 }}
                  value={resetRef}
                  placeholder="HEAD~1 or HEAD@{1}"
                  onChange={(e) => setResetRef(e.target.value)}
                />
                {(['soft', 'mixed', 'hard'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`btn btn-sm ${mode === 'hard' ? 'btn-danger' : 'btn-secondary'}`}
                    onClick={() =>
                      setSim((prev) =>
                        applyGitAction(prev, { type: 'reset', mode, targetRef: resetRef }),
                      )
                    }
                  >
                    --{mode}
                  </button>
                ))}
              </div>
              <div className="row">
                <input
                  aria-label="Stash label"
                  className="input"
                  value={stashLabel}
                  placeholder="stash label"
                  onChange={(e) => setStashLabel(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    setSim((prev) =>
                      applyGitAction(prev, { type: 'stash-push', label: stashLabel }),
                    )
                  }
                >
                  stash push
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={sim.stash.length === 0}
                  onClick={() => setSim((prev) => applyGitAction(prev, { type: 'stash-pop' }))}
                >
                  stash pop ({sim.stash.length})
                </button>
              </div>
            </div>
          </div>

          {/* Live Reflog Drawer */}
          <div className="stack">
            <div className="row-wrap">
              <strong style={{ fontSize: 13.5 }}>Live Reflog (`git reflog`)</strong>
              <span className="badge">Every HEAD movement is recorded locally</span>
            </div>
            <div className="reflog-table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Selector</th>
                    <th>Commit</th>
                    <th>Ref</th>
                    <th>Action</th>
                    <th>Detail</th>
                    <th>Rescue</th>
                  </tr>
                </thead>
                <tbody>
                  {sim.reflog.map((entry) => (
                    <tr key={`${entry.index}-${entry.headHash}-${entry.action}`}>
                      <td className="mono">HEAD@&#123;{entry.index}&#125;</td>
                      <td className="mono">{entry.headHash}</td>
                      <td className="mono">{entry.headRef}</td>
                      <td>{entry.action}</td>
                      <td>{entry.detail}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            setSim((prev) =>
                              applyGitAction(prev, {
                                type: 'reset',
                                mode: 'hard',
                                targetRef: `HEAD@{${entry.index}}`,
                              }),
                            )
                          }
                        >
                          Rescue
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: GCP + VERTEX AI + GKE TOPOLOGY & $300 COST ESTIMATOR
         ==================================================================== */}
      {tab === 'gcp' && (
        <div className="stack">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">GCP, Vertex AI &amp; GKE End-to-End Blueprint</h2>
                <p className="panel-subtitle">
                  Click any GCP service node to inspect free-tier quotas, local open-source
                  equivalents, and $300 credit-burn traps.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('gcp-cloud-blueprint') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('gcp-cloud-blueprint')}
              >
                {isDone('gcp-cloud-blueprint')
                  ? 'Completed: GCP Blueprint'
                  : 'Mark GCP Blueprint Complete'}
              </button>
            </div>

            <div className="gcp-topology-stage">
              <svg
                width="1030"
                height="492"
                viewBox="0 0 1030 492"
                role="img"
                aria-label="GCP Data, Kubernetes, and Vertex AI service architecture"
              >
                <defs>
                  <marker
                    id={gcpMarkerMuted}
                    markerWidth="7"
                    markerHeight="7"
                    refX="6"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,1 L6,3.5 L0,6 Z" fill="#475569" />
                  </marker>
                  <marker
                    id={gcpMarkerActive}
                    markerWidth="7"
                    markerHeight="7"
                    refX="6"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,1 L6,3.5 L0,6 Z" fill="#38bdf8" />
                  </marker>
                </defs>

                {/* Column Layer Headers */}
                {Object.values(LAYER_META).map((col) => (
                  <g key={col.title}>
                    <rect
                      x={col.x}
                      y={12}
                      width={200}
                      height={26}
                      rx={6}
                      fill="#121722"
                      stroke={col.color}
                      strokeOpacity={0.55}
                    />
                    <text
                      x={col.x + 100}
                      y={29}
                      textAnchor="middle"
                      fill={col.color}
                      fontSize="11"
                      fontWeight="700"
                    >
                      {col.title}
                    </text>
                  </g>
                ))}

                {/* Edges */}
                {GCP_TOPOLOGY_EDGES.map((edge, idx) => {
                  const fromNode = gcpNodeById.get(edge.from);
                  const toNode = gcpNodeById.get(edge.to);
                  if (!fromNode || !toNode) {
                    return null;
                  }
                  const boxW = 200;
                  const boxH = 74;
                  const fromBoxX = LAYER_META[fromNode.layer].x;
                  const toBoxX = LAYER_META[toNode.layer].x;
                  const fromCy = fromNode.y + 8 + boxH / 2;
                  const toCy = toNode.y + 8 + boxH / 2;

                  let d: string;
                  if (fromNode.lane === toNode.lane) {
                    const sideX = fromBoxX + boxW;
                    const archOffset = Math.abs(toCy - fromCy) > 150 ? 34 : 22;
                    d = `M ${sideX} ${fromCy} C ${sideX + archOffset} ${fromCy}, ${sideX + archOffset} ${toCy}, ${sideX} ${toCy}`;
                  } else {
                    const goingRight = toNode.lane > fromNode.lane;
                    const x1 = goingRight ? fromBoxX + boxW : fromBoxX;
                    const x2 = goingRight ? toBoxX : toBoxX + boxW;
                    const midX = (x1 + x2) / 2;
                    d = `M ${x1} ${fromCy} C ${midX} ${fromCy}, ${midX} ${toCy}, ${x2} ${toCy}`;
                  }

                  const isHighlighted =
                    edge.from === selectedGcpNodeId ||
                    edge.to === selectedGcpNodeId ||
                    (activeSpendServices.has(edge.from) && activeSpendServices.has(edge.to));

                  return (
                    <g key={`${edge.from}-${edge.to}-${idx}`}>
                      <path
                        d={d}
                        fill="none"
                        stroke={isHighlighted ? '#38bdf8' : '#334155'}
                        strokeWidth={isHighlighted ? 2.2 : 1.3}
                        strokeOpacity={isHighlighted ? 0.92 : 0.6}
                        markerEnd={`url(#${isHighlighted ? gcpMarkerActive : gcpMarkerMuted})`}
                      />
                      {isHighlighted && (
                        <>
                          <path
                            d={d}
                            fill="none"
                            stroke="#7dd3fc"
                            strokeWidth={2.4}
                            className="svg-edge-active"
                          />
                          <circle r="3.6" fill="#38bdf8">
                            <animateMotion dur="2s" repeatCount="indefinite" path={d} />
                          </circle>
                        </>
                      )}
                    </g>
                  );
                })}

                {/* Semantic Service Nodes */}
                {GCP_TOPOLOGY_NODES.map((node) => {
                  const isSelected = node.id === selectedGcpNodeId;
                  const isSpending = activeSpendServices.has(node.id);
                  const layerStyle = LAYER_META[node.layer];
                  const boxX = layerStyle.x;
                  const boxY = node.y + 8;
                  const boxW = 200;
                  const boxH = 74;
                  const shapeKind = inferArchNodeKind(node.name);
                  const strokeColor = isSelected
                    ? '#eef2f8'
                    : isSpending
                      ? '#f97316'
                      : layerStyle.color;

                  return (
                    <g
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect ${node.name}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedGcpNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedGcpNodeId(node.id);
                        }
                      }}
                    >
                      <ArchNodeSilhouette
                        kind={shapeKind}
                        x={boxX}
                        y={boxY}
                        w={boxW}
                        h={boxH}
                        fill={isSelected ? '#172536' : '#121722'}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 2.4 : isSpending ? 1.85 : 1.25}
                        accent={layerStyle.color}
                        isActive={isSelected || isSpending}
                      />

                      <circle
                        cx={boxX + 24}
                        cy={boxY + boxH / 2 + 2}
                        r={13}
                        fill="#0b1019"
                        stroke={strokeColor}
                        strokeOpacity={0.75}
                        strokeWidth={1.1}
                      />
                      <ArchNodeGlyph
                        kind={shapeKind}
                        cx={boxX + 24}
                        cy={boxY + boxH / 2 + 2}
                        size={14}
                        color={isSelected ? '#eef2f8' : layerStyle.color}
                      />

                      <text
                        x={boxX + 44}
                        y={boxY + 32}
                        textAnchor="start"
                        fill="#eef2f8"
                        fontSize="11"
                        fontWeight="700"
                      >
                        {node.name.length > 21 ? `${node.name.slice(0, 19)}..` : node.name}
                      </text>
                      <text
                        x={boxX + 44}
                        y={boxY + 50}
                        textAnchor="start"
                        fill="#94a3b8"
                        fontSize="9.2"
                      >
                        {node.localEquivalent.length > 23
                          ? `${node.localEquivalent.slice(0, 21)}..`
                          : node.localEquivalent}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="gcp-node-inspector">
              <div className="row-wrap">
                <strong style={{ fontSize: 15 }}>{selectedGcpNode.name}</strong>
                <span className="badge badge-accent">{selectedGcpNode.pricingModel}</span>
                <span className="badge">Local Equivalent: {selectedGcpNode.localEquivalent}</span>
              </div>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
                {selectedGcpNode.summary}
              </p>
              <div className="callout callout-ok">
                <strong>Always Free / Tier Note:</strong> {selectedGcpNode.freeTierNote}
              </div>
              <div className="callout callout-warn">
                <strong>$300 Credit Burn Trap:</strong> {selectedGcpNode.creditTrap}
              </div>
            </div>
          </div>

          {/* $300 Free-Credit Workload Estimator */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">$300 GCP Free-Trial Credit Cost Estimator</h3>
                <p className="panel-subtitle">
                  Tune BigQuery scans, Dataflow workers, Cloud Composer, GKE GPUs, and Vertex AI
                  endpoints to model burn rate before deploying.
                </p>
              </div>
              <span
                className={`badge ${
                  gcpEstimate.riskLevel === 'safe'
                    ? 'badge-ok'
                    : gcpEstimate.riskLevel === 'watch'
                      ? 'badge-warn'
                      : 'badge-err'
                }`}
              >
                {gcpEstimate.riskLevel === 'safe' ? (
                  <>
                    <CheckIcon size={12} />
                    <span>Safe</span>
                  </>
                ) : gcpEstimate.riskLevel === 'watch' ? (
                  <>
                    <AlertTriangleIcon size={12} />
                    <span>Watch</span>
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon size={12} />
                    <span>Burn Alert</span>
                  </>
                )}
              </span>
            </div>

            <div className="row-wrap">
              <span className="field-label">Workload Presets:</span>
              {GCP_WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`pill ${gcpPresetId === preset.id ? 'active' : ''}`}
                  onClick={() => handleLoadGcpPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">${gcpEstimate.totalMonthlyUsd.toFixed(2)}</span>
                <span className="metric-label">Estimated Monthly Spend</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">${gcpEstimate.dailyUsd.toFixed(2)}</span>
                <span className="metric-label">Daily Burn Rate</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  {gcpEstimate.creditRunwayDays === null
                    ? 'Infinite'
                    : `${gcpEstimate.creditRunwayDays}d`}
                </span>
                <span className="metric-label">$300 Credit Runway</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{monthlySpendPct}%</span>
                <span className="metric-label">Monthly Share of $300 Budget</span>
              </div>
            </div>

            <div className="gcp-cost-gauge" aria-label="Monthly Burn vs $300 Budget">
              <div
                className={`gcp-gauge-fill ${
                  gcpEstimate.riskLevel === 'burn-alert'
                    ? 'err'
                    : gcpEstimate.riskLevel === 'watch'
                      ? 'warn'
                      : ''
                }`}
                style={{ width: `${monthlySpendPct}%` }}
              />
            </div>

            <div className="grid-3">
              <div className="git-action-group">
                <span className="field-label">Storage, BigQuery &amp; Pub/Sub</span>
                <label className="field-label" htmlFor="gcp-bq-scan">
                  BigQuery Monthly Scan: {gcpConfig.bqMonthlyScanTb} TB
                </label>
                <input
                  id="gcp-bq-scan"
                  className="slider"
                  type="range"
                  min={0}
                  max={25}
                  step={0.5}
                  value={gcpConfig.bqMonthlyScanTb}
                  onChange={(e) =>
                    setGcpConfig((prev) => ({ ...prev, bqMonthlyScanTb: Number(e.target.value) }))
                  }
                />
                <label className="row" style={{ fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={gcpConfig.bqPartitionedAndClustered}
                    onChange={(e) =>
                      setGcpConfig((prev) => ({
                        ...prev,
                        bqPartitionedAndClustered: e.target.checked,
                      }))
                    }
                  />
                  Partitioned + Clustered (~75% scan reduction)
                </label>
                <label className="field-label" htmlFor="gcp-gcs-gb">
                  GCS Storage: {gcpConfig.gcsStorageGb} GB
                </label>
                <input
                  id="gcp-gcs-gb"
                  className="slider"
                  type="range"
                  min={0}
                  max={500}
                  step={5}
                  value={gcpConfig.gcsStorageGb}
                  onChange={(e) =>
                    setGcpConfig((prev) => ({ ...prev, gcsStorageGb: Number(e.target.value) }))
                  }
                />
              </div>

              <div className="git-action-group">
                <span className="field-label">Dataflow, Composer &amp; Cloud Run</span>
                <label className="field-label" htmlFor="gcp-df-hours">
                  Dataflow Hours / Day: {gcpConfig.dataflowStreamingHoursPerDay}h ({gcpConfig.dataflowWorkers}{' '}
                  workers)
                </label>
                <input
                  id="gcp-df-hours"
                  className="slider"
                  type="range"
                  min={0}
                  max={24}
                  value={gcpConfig.dataflowStreamingHoursPerDay}
                  onChange={(e) => {
                    const hrs = Number(e.target.value);
                    setGcpConfig((prev) => ({
                      ...prev,
                      dataflowStreamingHoursPerDay: hrs,
                      dataflowWorkers: hrs > 0 && prev.dataflowWorkers === 0 ? 2 : prev.dataflowWorkers,
                    }));
                  }}
                />
                <label className="row" style={{ fontSize: 12.5 }}>
                  <input
                    type="checkbox"
                    checked={gcpConfig.composerEnabled}
                    onChange={(e) =>
                      setGcpConfig((prev) => ({ ...prev, composerEnabled: e.target.checked }))
                    }
                  />
                  Enable Cloud Composer (~$265/mo baseline)
                </label>
                <label className="field-label" htmlFor="gcp-cr-min">
                  Cloud Run min-instances: {gcpConfig.cloudRunMinInstances}
                </label>
                <input
                  id="gcp-cr-min"
                  className="slider"
                  type="range"
                  min={0}
                  max={4}
                  value={gcpConfig.cloudRunMinInstances}
                  onChange={(e) =>
                    setGcpConfig((prev) => ({
                      ...prev,
                      cloudRunMinInstances: Number(e.target.value),
                    }))
                  }
                />
              </div>

              <div className="git-action-group">
                <span className="field-label">GKE &amp; Vertex AI GPUs</span>
                <label className="field-label" htmlFor="gcp-gke-mode">
                  GKE Mode
                </label>
                <select
                  id="gcp-gke-mode"
                  className="select"
                  value={gcpConfig.gkeMode}
                  onChange={(e) => {
                    const mode = e.target.value as GcpWorkloadConfig['gkeMode'];
                    setGcpConfig((prev) => ({
                      ...prev,
                      gkeMode: mode,
                      gkeNodes: mode !== 'none' && prev.gkeNodes === 0 ? 2 : prev.gkeNodes,
                      gkeHoursPerDay:
                        mode !== 'none' && prev.gkeHoursPerDay === 0 ? 8 : prev.gkeHoursPerDay,
                    }));
                  }}
                >
                  <option value="none">None (use Cloud Run)</option>
                  <option value="autopilot">GKE Autopilot</option>
                  <option value="standard">GKE Standard</option>
                </select>
                <label className="field-label" htmlFor="gcp-vtx-ep">
                  Vertex Endpoint L4 Hours/Day: {gcpConfig.vertexEndpointGpuHoursPerDay}h
                </label>
                <input
                  id="gcp-vtx-ep"
                  className="slider"
                  type="range"
                  min={0}
                  max={24}
                  value={gcpConfig.vertexEndpointGpuHoursPerDay}
                  onChange={(e) =>
                    setGcpConfig((prev) => ({
                      ...prev,
                      vertexEndpointGpuHoursPerDay: Number(e.target.value),
                    }))
                  }
                />
                <label className="field-label" htmlFor="gcp-vtx-fs">
                  Vertex Online Feature Store GB: {gcpConfig.vertexFeatureStoreGb} GB
                </label>
                <input
                  id="gcp-vtx-fs"
                  className="slider"
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={gcpConfig.vertexFeatureStoreGb}
                  onChange={(e) =>
                    setGcpConfig((prev) => ({
                      ...prev,
                      vertexFeatureStoreGb: Number(e.target.value),
                    }))
                  }
                />
              </div>
            </div>

            {gcpEstimate.warnings.length > 0 && (
              <div className="callout callout-err">
                <strong>Credit Burn Warnings:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {gcpEstimate.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="callout callout-ok">
              <strong>Recommended Optimizations:</strong>
              <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                {gcpEstimate.optimizations.map((opt, idx) => (
                  <li key={idx}>{opt}</li>
                ))}
              </ul>
            </div>

            <table className="table">
              <thead>
                <tr>
                  <th>GCP Service</th>
                  <th>Monthly Cost</th>
                  <th>Share</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {gcpEstimate.breakdown.map((row) => (
                  <tr key={row.serviceId}>
                    <td>
                      <strong>{row.serviceName}</strong>
                    </td>
                    <td className="mono">${row.monthlyUsd.toFixed(2)}</td>
                    <td className="mono">{row.sharePct}%</td>
                    <td>{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
