export type GitPresetId =
  | 'solo-linear'
  | 'rebase-vs-merge'
  | 'hotfix-cherry-pick'
  | 'safe-revert-main'
  | 'reflog-rescue';

export interface GitCommitNode {
  hash: string;
  parents: string[];
  message: string;
  branchHint: string;
  lane: number;
  order: number;
  isMerge?: boolean;
  isRevert?: boolean;
  replayedFrom?: string;
  cherryPickedFrom?: string;
}

export interface GitReflogEntry {
  index: number;
  headHash: string;
  headRef: string;
  action: string;
  detail: string;
}

export interface GitStashEntry {
  id: string;
  label: string;
  baseHash: string;
  changes: string[];
}

export interface GitPresetMeta {
  id: GitPresetId;
  title: string;
  subtitle: string;
  goal: string;
  recommendedCommand: string;
}

export interface GitSimState {
  presetId: GitPresetId;
  commits: Record<string, GitCommitNode>;
  commitOrder: string[];
  branches: Record<string, string>;
  branchLanes: Record<string, number>;
  head: { type: 'branch'; name: string } | { type: 'detached'; hash: string };
  reflog: GitReflogEntry[];
  stash: GitStashEntry[];
  workingTreeDirty: string[];
  stagedChanges: string[];
  nextSeq: number;
  lastCommand: string;
  lastOutput: string;
  lastError: string | null;
}

export type GitAction =
  | { type: 'commit'; message: string }
  | { type: 'branch'; name: string; checkout?: boolean }
  | { type: 'checkout'; target: string }
  | { type: 'merge'; sourceBranch: string; noFf?: boolean }
  | { type: 'rebase'; ontoBranch: string }
  | { type: 'cherry-pick'; targetHash: string }
  | { type: 'reset'; mode: 'soft' | 'mixed' | 'hard'; targetRef: string }
  | { type: 'revert'; targetHash: string }
  | { type: 'stash-push'; label?: string }
  | { type: 'stash-pop' };

export const GIT_PRESETS: GitPresetMeta[] = [
  {
    id: 'solo-linear',
    title: 'Solo Feature Branch & Fast-Forward',
    subtitle: 'Clean feature branch ahead of main with no concurrent divergence.',
    goal: 'Commit work on feat/pipeline, checkout main, and observe clean fast-forward merge.',
    recommendedCommand: 'git checkout main && git merge feat/pipeline',
  },
  {
    id: 'rebase-vs-merge',
    title: 'Rebase vs Merge on Diverged Branches',
    subtitle: 'main moved forward while feat/rag added two commits.',
    goal: 'Compare `git rebase main` (rewrites new hashes onto main) vs `git merge main` (3-way merge commit).',
    recommendedCommand: 'git rebase main',
  },
  {
    id: 'hotfix-cherry-pick',
    title: 'Cherry-Pick Production Hotfix',
    subtitle: 'Isolate one urgent fix from an unready feature branch onto release/v1.',
    goal: 'Switch to release/v1 and cherry-pick ONLY the critical bugfix commit without merging unfinished work.',
    recommendedCommand: 'git checkout release/v1 && git cherry-pick <hotfix-hash>',
  },
  {
    id: 'safe-revert-main',
    title: 'Safe Revert on Shared Main',
    subtitle: 'A broken schema migration was already pushed to shared main.',
    goal: 'Run `git revert <bad-hash>` instead of `git reset --hard` so teammates do not suffer history rewrite.',
    recommendedCommand: 'git revert HEAD',
  },
  {
    id: 'reflog-rescue',
    title: 'Reflog Rescue After Hard Reset',
    subtitle: 'Two feature commits were dropped via `git reset --hard HEAD~2`.',
    goal: 'Inspect `HEAD@{1}` in reflog and rescue the dangling commits with reset or branch.',
    recommendedCommand: 'git reset --hard HEAD@{1}',
  },
];

function shortHash(seed: string, seq: number): string {
  let h1 = 0x811c9dc5 ^ seq;
  let h2 = 0x9e3779b9 + seq * 37;
  const input = `${seq}:${seed}`;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b) >>> 0;
  }
  const combined = ((h1 ^ (h2 >>> 4)) >>> 0).toString(16).padStart(7, '0');
  return combined.slice(0, 7);
}

function getHeadLabel(state: Pick<GitSimState, 'head'>): string {
  return state.head.type === 'branch' ? state.head.name : `detached@${state.head.hash}`;
}

export function getHeadHash(state: Pick<GitSimState, 'head' | 'branches'>): string {
  if (state.head.type === 'detached') {
    return state.head.hash;
  }
  return state.branches[state.head.name];
}

function getCurrentLane(state: Pick<GitSimState, 'head' | 'branches' | 'branchLanes' | 'commits'>): number {
  if (state.head.type === 'branch') {
    return state.branchLanes[state.head.name] ?? 0;
  }
  return state.commits[state.head.hash]?.lane ?? 1;
}

function getAncestorSet(
  commits: Record<string, GitCommitNode>,
  startHash: string,
): Set<string> {
  const visited = new Set<string>();
  const stack = [startHash];
  while (stack.length > 0) {
    const curr = stack.pop()!;
    if (visited.has(curr)) {
      continue;
    }
    const node = commits[curr];
    if (!node) {
      continue;
    }
    visited.add(curr);
    for (const parent of node.parents) {
      if (!visited.has(parent)) {
        stack.push(parent);
      }
    }
  }
  return visited;
}

/**
 * Returns every commit hash currently reachable from any branch tip or HEAD.
 * Commits dropped by rebase or reset are absent here and only reachable via reflog.
 */
export function getReachableCommitHashes(state: GitSimState): Set<string> {
  const reachable = new Set<string>();
  const tips = new Set<string>([
    ...Object.values(state.branches),
    getHeadHash(state),
  ]);
  for (const tip of tips) {
    for (const h of getAncestorSet(state.commits, tip)) {
      reachable.add(h);
    }
  }
  return reachable;
}

function walkFirstParent(
  commits: Record<string, GitCommitNode>,
  startHash: string,
  steps: number,
): string | null {
  let curr: string | undefined = startHash;
  for (let i = 0; i < steps; i += 1) {
    if (!curr) {
      return null;
    }
    const node: GitCommitNode | undefined = commits[curr];
    if (!node || node.parents.length === 0) {
      return null;
    }
    curr = node.parents[0];
  }
  return curr ?? null;
}

/**
 * Resolves HEAD, HEAD@{n}, branch names, ~n / ^ ancestors, full hashes, or unique 4+ char prefixes.
 */
export function resolveGitRef(state: GitSimState, rawRef: string): string | null {
  const ref = rawRef.trim();
  if (!ref) {
    return null;
  }

  const reflogMatch = ref.match(/^HEAD@\{(\d+)\}$/i);
  if (reflogMatch) {
    const idx = Number(reflogMatch[1]);
    return state.reflog[idx]?.headHash ?? null;
  }

  const tildeMatch = ref.match(/^(.+?)~(\d*)$/);
  if (tildeMatch) {
    const base = resolveGitRef(state, tildeMatch[1]);
    if (!base) {
      return null;
    }
    const steps = tildeMatch[2] === '' ? 1 : Number(tildeMatch[2]);
    return walkFirstParent(state.commits, base, steps);
  }

  if (ref.endsWith('^')) {
    const base = resolveGitRef(state, ref.slice(0, -1));
    return base ? walkFirstParent(state.commits, base, 1) : null;
  }

  if (ref === 'HEAD') {
    return getHeadHash(state);
  }

  if (state.branches[ref]) {
    return state.branches[ref];
  }

  if (state.commits[ref]) {
    return ref;
  }

  if (ref.length >= 4) {
    const matches = state.commitOrder.filter((h) => h.startsWith(ref));
    if (matches.length === 1) {
      return matches[0];
    }
  }

  return null;
}

function prependReflog(
  prevReflog: GitReflogEntry[],
  headHash: string,
  headRef: string,
  action: string,
  detail: string,
): GitReflogEntry[] {
  const next: GitReflogEntry[] = [
    { index: 0, headHash, headRef, action, detail },
    ...prevReflog,
  ];
  return next.map((entry, idx) => ({ ...entry, index: idx }));
}

function cloneState(state: GitSimState): GitSimState {
  const commits: Record<string, GitCommitNode> = {};
  for (const [k, v] of Object.entries(state.commits)) {
    commits[k] = { ...v, parents: [...v.parents] };
  }
  return {
    ...state,
    commits,
    commitOrder: [...state.commitOrder],
    branches: { ...state.branches },
    branchLanes: { ...state.branchLanes },
    head: { ...state.head },
    reflog: state.reflog.map((r) => ({ ...r })),
    stash: state.stash.map((s) => ({ ...s, changes: [...s.changes] })),
    workingTreeDirty: [...state.workingTreeDirty],
    stagedChanges: [...state.stagedChanges],
  };
}

function errorState(
  state: GitSimState,
  command: string,
  message: string,
): GitSimState {
  const next = cloneState(state);
  next.lastCommand = command;
  next.lastOutput = '';
  next.lastError = message;
  return next;
}

function allocateLane(branchLanes: Record<string, number>, branchName: string): number {
  if (branchLanes[branchName] !== undefined) {
    return branchLanes[branchName];
  }
  const used = new Set(Object.values(branchLanes));
  let candidate = 1;
  while (used.has(candidate)) {
    candidate += 1;
  }
  return candidate;
}

function makeBaseRepo(presetId: GitPresetId): GitSimState {
  const rootHash = shortHash(`${presetId}:root`, 1);
  const c2Hash = shortHash(`${presetId}:schema`, 2);
  const rootNode: GitCommitNode = {
    hash: rootHash,
    parents: [],
    message: 'chore: init repo & ci workflow',
    branchHint: 'main',
    lane: 0,
    order: 0,
  };
  const c2Node: GitCommitNode = {
    hash: c2Hash,
    parents: [rootHash],
    message: 'feat: add baseline ingestion config',
    branchHint: 'main',
    lane: 0,
    order: 1,
  };
  return {
    presetId,
    commits: {
      [rootHash]: rootNode,
      [c2Hash]: c2Node,
    },
    commitOrder: [rootHash, c2Hash],
    branches: { main: c2Hash },
    branchLanes: { main: 0 },
    head: { type: 'branch', name: 'main' },
    reflog: [
      {
        index: 0,
        headHash: c2Hash,
        headRef: 'main',
        action: 'commit',
        detail: c2Node.message,
      },
      {
        index: 1,
        headHash: rootHash,
        headRef: 'main',
        action: 'commit (initial)',
        detail: rootNode.message,
      },
    ],
    stash: [],
    workingTreeDirty: [],
    stagedChanges: [],
    nextSeq: 3,
    lastCommand: `preset:${presetId}`,
    lastOutput: 'Initialized repository on main.',
    lastError: null,
  };
}

function runSequence(initial: GitSimState, actions: GitAction[]): GitSimState {
  return actions.reduce((acc, action) => applyGitAction(acc, action), initial);
}

/**
 * Creates a fresh deterministic Git DAG simulator initialized to one of 5 curriculum presets.
 */
export function createGitSim(preset: GitPresetId = 'solo-linear'): GitSimState {
  const base = makeBaseRepo(preset);

  switch (preset) {
    case 'solo-linear': {
      const state = runSequence(base, [
        { type: 'branch', name: 'feat/pipeline', checkout: true },
        { type: 'commit', message: 'feat: stream events to dlq handler' },
        { type: 'commit', message: 'test: add contract tests for batch consumer' },
      ]);
      return {
        ...state,
        lastCommand: 'preset:solo-linear',
        lastOutput:
          'Ready on feat/pipeline (2 commits ahead of main). Switch to main and merge to observe fast-forward.',
        lastError: null,
      };
    }

    case 'rebase-vs-merge': {
      const state = runSequence(base, [
        { type: 'branch', name: 'feat/rag', checkout: true },
        { type: 'commit', message: 'feat: add hybrid bm25 + dense scorer' },
        { type: 'checkout', target: 'main' },
        { type: 'commit', message: 'fix: enforce bq partition filter guard' },
        { type: 'checkout', target: 'feat/rag' },
        { type: 'commit', message: 'feat: wire rrf fusion ranker' },
      ]);
      return {
        ...state,
        lastCommand: 'preset:rebase-vs-merge',
        lastOutput:
          'main and feat/rag have diverged. Compare `rebase` onto main vs `merge` main.',
        lastError: null,
      };
    }

    case 'hotfix-cherry-pick': {
      const state = runSequence(base, [
        { type: 'branch', name: 'release/v1', checkout: false },
        { type: 'branch', name: 'feat/payments', checkout: true },
        { type: 'commit', message: 'wip: experimental ledger table' },
        { type: 'commit', message: 'fix: guard null currency code (HOTFIX)' },
        { type: 'commit', message: 'wip: unfinished ui checkout modal' },
        { type: 'checkout', target: 'release/v1' },
      ]);
      return {
        ...state,
        lastCommand: 'preset:hotfix-cherry-pick',
        lastOutput:
          'Checked out release/v1. Cherry-pick ONLY the HOTFIX commit from feat/payments.',
        lastError: null,
      };
    }

    case 'safe-revert-main': {
      const state = runSequence(base, [
        { type: 'commit', message: 'feat: deploy worker batching' },
        { type: 'commit', message: 'chore: drop partition key (BREAKS PROD)' },
      ]);
      return {
        ...state,
        lastCommand: 'preset:safe-revert-main',
        lastOutput:
          'Shared main has a broken top commit. Use `revert` so history stays append-only.',
        lastError: null,
      };
    }

    case 'reflog-rescue': {
      const state = runSequence(base, [
        { type: 'branch', name: 'feat/rescue-me', checkout: true },
        { type: 'commit', message: 'feat: implement exactly-once outbox' },
        { type: 'commit', message: 'test: verify idempotent upsert replay' },
        { type: 'reset', mode: 'hard', targetRef: 'HEAD~2' },
      ]);
      return {
        ...state,
        lastCommand: 'preset:reflog-rescue',
        lastOutput:
          'Oops! `git reset --hard HEAD~2` dropped 2 commits from feat/rescue-me. Inspect HEAD@{1} in reflog to rescue.',
        lastError: null,
      };
    }
  }
}

/**
 * Pure, immutable state transition for Git DAG commands.
 */
export function applyGitAction(state: GitSimState, action: GitAction): GitSimState {
  switch (action.type) {
    case 'commit': {
      const msg = action.message.trim() || 'chore: update workspace';
      const parentHash = getHeadHash(state);
      const next = cloneState(state);
      const seq = next.nextSeq;
      const hash = shortHash(`${msg}:${parentHash}:${getHeadLabel(next)}`, seq);
      const lane = getCurrentLane(next);
      const branchHint =
        next.head.type === 'branch' ? next.head.name : `detached-${hash}`;

      next.commits[hash] = {
        hash,
        parents: [parentHash],
        message: msg,
        branchHint,
        lane,
        order: next.commitOrder.length,
      };
      next.commitOrder.push(hash);
      if (next.head.type === 'branch') {
        next.branches[next.head.name] = hash;
      } else {
        next.head = { type: 'detached', hash };
      }
      next.stagedChanges = [];
      next.workingTreeDirty = [];
      next.nextSeq = seq + 1;
      next.reflog = prependReflog(
        next.reflog,
        hash,
        getHeadLabel(next),
        'commit',
        msg,
      );
      next.lastCommand = `git commit -m "${msg}"`;
      next.lastOutput = `[${getHeadLabel(next)} ${hash}] ${msg}`;
      next.lastError = null;
      return next;
    }

    case 'branch': {
      const name = action.name.trim();
      const cmd = action.checkout
        ? `git checkout -b ${name}`
        : `git branch ${name}`;
      if (!name || /\s/.test(name)) {
        return errorState(state, cmd, 'Branch name must be non-empty without spaces.');
      }
      if (state.branches[name]) {
        return errorState(state, cmd, `Branch "${name}" already exists.`);
      }
      const next = cloneState(state);
      const headHash = getHeadHash(next);
      next.branches[name] = headHash;
      next.branchLanes[name] = allocateLane(next.branchLanes, name);
      if (action.checkout) {
        const prevLabel = getHeadLabel(next);
        next.head = { type: 'branch', name };
        next.reflog = prependReflog(
          next.reflog,
          headHash,
          name,
          'checkout',
          `moving from ${prevLabel} to ${name}`,
        );
        next.lastOutput = `Switched to a new branch '${name}' at ${headHash}.`;
      } else {
        next.lastOutput = `Created branch '${name}' at ${headHash}.`;
      }
      next.lastCommand = cmd;
      next.lastError = null;
      return next;
    }

    case 'checkout': {
      const target = action.target.trim();
      const cmd = `git checkout ${target}`;
      const prevLabel = getHeadLabel(state);

      if (state.branches[target]) {
        const next = cloneState(state);
        const hash = next.branches[target];
        next.head = { type: 'branch', name: target };
        next.reflog = prependReflog(
          next.reflog,
          hash,
          target,
          'checkout',
          `moving from ${prevLabel} to ${target}`,
        );
        next.lastCommand = cmd;
        next.lastOutput = `Switched to branch '${target}' (${hash}).`;
        next.lastError = null;
        return next;
      }

      const resolved = resolveGitRef(state, target);
      if (!resolved) {
        return errorState(state, cmd, `pathspec '${target}' did not match any branch or commit.`);
      }

      const next = cloneState(state);
      next.head = { type: 'detached', hash: resolved };
      next.reflog = prependReflog(
        next.reflog,
        resolved,
        `detached@${resolved}`,
        'checkout',
        `moving from ${prevLabel} to ${resolved} (detached HEAD)`,
      );
      next.lastCommand = cmd;
      next.lastOutput = `Note: switching to '${resolved}'. You are in 'detached HEAD' state.`;
      next.lastError = null;
      return next;
    }

    case 'merge': {
      const source = action.sourceBranch.trim();
      const cmd = action.noFf ? `git merge --no-ff ${source}` : `git merge ${source}`;
      const sourceHash = state.branches[source];
      if (!sourceHash) {
        return errorState(state, cmd, `merge: ${source} - not something we can merge.`);
      }

      const targetHash = getHeadHash(state);
      if (targetHash === sourceHash) {
        const next = cloneState(state);
        next.lastCommand = cmd;
        next.lastOutput = 'Already up to date.';
        next.lastError = null;
        return next;
      }

      const targetAncestors = getAncestorSet(state.commits, targetHash);
      if (targetAncestors.has(sourceHash)) {
        const next = cloneState(state);
        next.lastCommand = cmd;
        next.lastOutput = 'Already up to date.';
        next.lastError = null;
        return next;
      }

      const sourceAncestors = getAncestorSet(state.commits, sourceHash);
      const canFastForward = !action.noFf && sourceAncestors.has(targetHash);
      const next = cloneState(state);

      if (canFastForward) {
        if (next.head.type === 'branch') {
          next.branches[next.head.name] = sourceHash;
        } else {
          next.head = { type: 'detached', hash: sourceHash };
        }
        next.reflog = prependReflog(
          next.reflog,
          sourceHash,
          getHeadLabel(next),
          'merge (fast-forward)',
          `Fast-forward ${targetHash}..${sourceHash}`,
        );
        next.lastCommand = cmd;
        next.lastOutput = `Updating ${targetHash}..${sourceHash} (Fast-forward).`;
        next.lastError = null;
        return next;
      }

      const seq = next.nextSeq;
      const msg = `Merge branch '${source}' into ${getHeadLabel(next)}`;
      const mergeHash = shortHash(`merge:${targetHash}:${sourceHash}:${msg}`, seq);
      const lane = getCurrentLane(next);

      next.commits[mergeHash] = {
        hash: mergeHash,
        parents: [targetHash, sourceHash],
        message: msg,
        branchHint: next.head.type === 'branch' ? next.head.name : 'detached',
        lane,
        order: next.commitOrder.length,
        isMerge: true,
      };
      next.commitOrder.push(mergeHash);
      if (next.head.type === 'branch') {
        next.branches[next.head.name] = mergeHash;
      } else {
        next.head = { type: 'detached', hash: mergeHash };
      }
      next.nextSeq = seq + 1;
      next.reflog = prependReflog(
        next.reflog,
        mergeHash,
        getHeadLabel(next),
        'merge',
        msg,
      );
      next.lastCommand = cmd;
      next.lastOutput = `Merge made by the 'ort' strategy (${mergeHash}).`;
      next.lastError = null;
      return next;
    }

    case 'rebase': {
      const ontoBranch = action.ontoBranch.trim();
      const cmd = `git rebase ${ontoBranch}`;
      if (state.head.type !== 'branch') {
        return errorState(
          state,
          cmd,
          'Checkout a named branch before rebasing so the branch pointer moves cleanly.',
        );
      }

      const ontoHash = state.branches[ontoBranch];
      if (!ontoHash) {
        return errorState(state, cmd, `invalid upstream '${ontoBranch}'.`);
      }

      const currentBranch = state.head.name;
      const currentTip = state.branches[currentBranch];
      if (currentTip === ontoHash) {
        const next = cloneState(state);
        next.lastCommand = cmd;
        next.lastOutput = `Current branch ${currentBranch} is up to date.`;
        next.lastError = null;
        return next;
      }

      const ontoAncestors = getAncestorSet(state.commits, ontoHash);
      if (ontoAncestors.has(currentTip)) {
        const next = cloneState(state);
        next.branches[currentBranch] = ontoHash;
        next.reflog = prependReflog(
          next.reflog,
          ontoHash,
          currentBranch,
          'rebase (fast-forward)',
          `Fast-forwarded ${currentBranch} to ${ontoBranch} (${ontoHash})`,
        );
        next.lastCommand = cmd;
        next.lastOutput = `Fast-forwarded ${currentBranch} to ${ontoHash}.`;
        next.lastError = null;
        return next;
      }

      const currentAncestors = getAncestorSet(state.commits, currentTip);
      if (currentAncestors.has(ontoHash)) {
        const next = cloneState(state);
        next.lastCommand = cmd;
        next.lastOutput = `Current branch ${currentBranch} is already up to date with ${ontoBranch}.`;
        next.lastError = null;
        return next;
      }

      // Collect unique first-parent commits on currentBranch not reachable from ontoBranch.
      const toReplayOldestFirst: GitCommitNode[] = [];
      let cursor: string | undefined = currentTip;
      while (cursor && !ontoAncestors.has(cursor)) {
        const node: GitCommitNode | undefined = state.commits[cursor];
        if (!node) {
          break;
        }
        toReplayOldestFirst.unshift(node);
        cursor = node.parents[0];
      }

      const next = cloneState(state);
      let newParent = ontoHash;
      let seq = next.nextSeq;
      const lane = next.branchLanes[currentBranch] ?? 1;
      const replayedHashes: string[] = [];

      for (const orig of toReplayOldestFirst) {
        const newHash = shortHash(
          `rebase:${newParent}:${orig.hash}:${orig.message}`,
          seq,
        );
        next.commits[newHash] = {
          hash: newHash,
          parents: [newParent],
          message: orig.message,
          branchHint: currentBranch,
          lane,
          order: next.commitOrder.length,
          replayedFrom: orig.hash,
        };
        next.commitOrder.push(newHash);
        replayedHashes.push(`${orig.hash} -> ${newHash}`);
        newParent = newHash;
        seq += 1;
      }

      next.branches[currentBranch] = newParent;
      next.nextSeq = seq;
      next.reflog = prependReflog(
        next.reflog,
        newParent,
        currentBranch,
        'rebase (finish)',
        `returning to refs/heads/${currentBranch} onto ${ontoBranch} (${replayedHashes.length} replayed)`,
      );
      next.lastCommand = cmd;
      next.lastOutput = `Successfully rebased ${replayedHashes.length} commit(s) onto ${ontoBranch}: ${replayedHashes.join(', ')}.`;
      next.lastError = null;
      return next;
    }

    case 'cherry-pick': {
      const cmd = `git cherry-pick ${action.targetHash}`;
      const resolved = resolveGitRef(state, action.targetHash);
      if (!resolved) {
        return errorState(state, cmd, `bad revision '${action.targetHash}'.`);
      }
      const orig = state.commits[resolved];
      if (!orig) {
        return errorState(state, cmd, `commit '${action.targetHash}' not found.`);
      }

      const next = cloneState(state);
      const parentHash = getHeadHash(next);
      const seq = next.nextSeq;
      const newHash = shortHash(`cherry:${parentHash}:${orig.hash}:${orig.message}`, seq);
      const lane = getCurrentLane(next);

      next.commits[newHash] = {
        hash: newHash,
        parents: [parentHash],
        message: orig.message,
        branchHint: next.head.type === 'branch' ? next.head.name : 'detached',
        lane,
        order: next.commitOrder.length,
        cherryPickedFrom: orig.hash,
      };
      next.commitOrder.push(newHash);
      if (next.head.type === 'branch') {
        next.branches[next.head.name] = newHash;
      } else {
        next.head = { type: 'detached', hash: newHash };
      }
      next.nextSeq = seq + 1;
      next.reflog = prependReflog(
        next.reflog,
        newHash,
        getHeadLabel(next),
        'cherry-pick',
        `${orig.message} (from ${orig.hash})`,
      );
      next.lastCommand = cmd;
      next.lastOutput = `[${getHeadLabel(next)} ${newHash}] ${orig.message} (cherry-picked from ${orig.hash})`;
      next.lastError = null;
      return next;
    }

    case 'reset': {
      const cmd = `git reset --${action.mode} ${action.targetRef}`;
      const targetHash = resolveGitRef(state, action.targetRef);
      if (!targetHash || !state.commits[targetHash]) {
        return errorState(
          state,
          cmd,
          `ambiguous argument '${action.targetRef}': unknown revision.`,
        );
      }

      const next = cloneState(state);
      const prevHash = getHeadHash(next);
      if (next.head.type === 'branch') {
        next.branches[next.head.name] = targetHash;
      } else {
        next.head = { type: 'detached', hash: targetHash };
      }

      if (action.mode === 'soft') {
        next.stagedChanges = [
          ...next.stagedChanges,
          `changes from ${prevHash}..${targetHash}`,
        ];
      } else if (action.mode === 'mixed') {
        next.workingTreeDirty = [
          ...next.workingTreeDirty,
          ...next.stagedChanges,
          `unstaged diff from ${prevHash}`,
        ];
        next.stagedChanges = [];
      } else {
        next.stagedChanges = [];
        next.workingTreeDirty = [];
      }

      next.reflog = prependReflog(
        next.reflog,
        targetHash,
        getHeadLabel(next),
        'reset',
        `moving to ${action.targetRef} (--${action.mode})`,
      );
      next.lastCommand = cmd;
      next.lastOutput = `HEAD is now at ${targetHash} (${next.commits[targetHash].message}).`;
      next.lastError = null;
      return next;
    }

    case 'revert': {
      const cmd = `git revert ${action.targetHash}`;
      const resolved = resolveGitRef(state, action.targetHash);
      if (!resolved || !state.commits[resolved]) {
        return errorState(state, cmd, `bad revision '${action.targetHash}'.`);
      }
      const targetNode = state.commits[resolved];
      const next = cloneState(state);
      const parentHash = getHeadHash(next);
      const seq = next.nextSeq;
      const revertMsg = `Revert "${targetNode.message}"`;
      const newHash = shortHash(`revert:${parentHash}:${targetNode.hash}`, seq);
      const lane = getCurrentLane(next);

      next.commits[newHash] = {
        hash: newHash,
        parents: [parentHash],
        message: revertMsg,
        branchHint: next.head.type === 'branch' ? next.head.name : 'detached',
        lane,
        order: next.commitOrder.length,
        isRevert: true,
      };
      next.commitOrder.push(newHash);
      if (next.head.type === 'branch') {
        next.branches[next.head.name] = newHash;
      } else {
        next.head = { type: 'detached', hash: newHash };
      }
      next.nextSeq = seq + 1;
      next.reflog = prependReflog(
        next.reflog,
        newHash,
        getHeadLabel(next),
        'revert',
        revertMsg,
      );
      next.lastCommand = cmd;
      next.lastOutput = `[${getHeadLabel(next)} ${newHash}] ${revertMsg} (history preserved).`;
      next.lastError = null;
      return next;
    }

    case 'stash-push': {
      const label = action.label?.trim() || 'WIP on workspace';
      const cmd = action.label
        ? `git stash push -m "${label}"`
        : 'git stash push';
      const next = cloneState(state);
      const changes =
        next.workingTreeDirty.length > 0 || next.stagedChanges.length > 0
          ? [...next.stagedChanges, ...next.workingTreeDirty]
          : [`wip: ${label}`];
      const stashId = `stash@{${next.stash.length}}`;
      const headHash = getHeadHash(next);
      next.stash.unshift({
        id: stashId,
        label,
        baseHash: headHash,
        changes,
      });
      next.stash = next.stash.map((entry, idx) => ({
        ...entry,
        id: `stash@{${idx}}`,
      }));
      next.workingTreeDirty = [];
      next.stagedChanges = [];
      next.lastCommand = cmd;
      next.lastOutput = `Saved working directory and index state "${label}" at ${headHash}.`;
      next.lastError = null;
      return next;
    }

    case 'stash-pop': {
      const cmd = 'git stash pop';
      if (state.stash.length === 0) {
        return errorState(state, cmd, 'No stash entries found.');
      }
      const next = cloneState(state);
      const popped = next.stash.shift()!;
      next.stash = next.stash.map((entry, idx) => ({
        ...entry,
        id: `stash@{${idx}}`,
      }));
      next.workingTreeDirty = [...next.workingTreeDirty, ...popped.changes];
      next.lastCommand = cmd;
      next.lastOutput = `Dropped ${popped.id} ("${popped.label}") and restored changes to working tree.`;
      next.lastError = null;
      return next;
    }
  }
}
