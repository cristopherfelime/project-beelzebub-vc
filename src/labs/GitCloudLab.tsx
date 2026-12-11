import { useEffect, useId, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import { AlertTriangleIcon, ArrowRightIcon, CheckIcon, XMarkIcon } from '../components/UiIcons';
import {
  ArchNodeGlyph,
  ArchNodeSilhouette,
  inferArchNodeKind,
} from '../components/ArchNodeGraphics';
import {
  CLOUD_NETWORK_IAM_PRESETS,
  GCP_TOPOLOGY_EDGES,
  GCP_TOPOLOGY_NODES,
  GCP_WORKLOAD_PRESETS,
  compareMultiCloudWorkload,
  estimateGcpCost,
  traceCloudNetworkAndIam,
  type CloudNetworkIamInput,
  type GcpBudgetMode,
  type GcpServiceId,
  type GcpTopologyNode,
  type GcpWorkloadConfig,
  type GcpWorkloadPresetId,
  type GoogleApiEgressMode,
  type IamAuthMode,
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
import {
  PRIVACY_JURISDICTIONS,
  evaluateBreachTriage,
  evaluateCrossBorderTransfer,
  scrubSeaAndGlobalPii,
  simulateDsarErasure,
  type BreachTriageInput,
  type CloudRegionTarget,
  type CrossBorderSourceId,
  type CrossBorderTransferInput,
  type DataSensitivityLevel,
  type ErasureStoreId,
  type ErasureStrategy,
  type PrivacyJurisdictionId,
  type PrivacySector,
} from '../engines/privacyEngine';

export type GitCloudTab = 'git' | 'gcp' | 'net-iam' | 'privacy';
type GitCommandGroup = 'commit-branch' | 'merge-rebase' | 'pick-revert' | 'reset-stash';
type GcpView = 'blueprint' | 'estimator';
type GcpControlGroup = 'storage' | 'runtime' | 'compute';
type NetIamView = 'trace' | 'multi-cloud';
type NetPolicyGroup = 'vpc' | 'egress' | 'wif';
type PrivacyTool = 'jurisdictions' | 'residency' | 'breach' | 'dsar';

const GIT_CLOUD_TABS: readonly GitCloudTab[] = ['git', 'gcp', 'net-iam', 'privacy'];
const GIT_CMD_GROUPS: readonly GitCommandGroup[] = [
  'commit-branch',
  'merge-rebase',
  'pick-revert',
  'reset-stash',
];
const GCP_VIEWS: readonly GcpView[] = ['blueprint', 'estimator'];
const GCP_CONTROL_GROUPS: readonly GcpControlGroup[] = ['storage', 'runtime', 'compute'];
const NET_IAM_VIEWS: readonly NetIamView[] = ['trace', 'multi-cloud'];
const NET_POLICY_GROUPS: readonly NetPolicyGroup[] = ['vpc', 'egress', 'wif'];
const PRIVACY_TOOLS: readonly PrivacyTool[] = ['jurisdictions', 'residency', 'breach', 'dsar'];

const BREACH_RECORD_PRESETS: readonly number[] = [100, 499, 500, 1000, 12500, 100000];

const GIT_PRESET_DEFAULT_GROUP: Record<GitPresetId, GitCommandGroup> = {
  'solo-linear': 'merge-rebase',
  'rebase-vs-merge': 'merge-rebase',
  'hotfix-cherry-pick': 'pick-revert',
  'safe-revert-main': 'pick-revert',
  'reflog-rescue': 'reset-stash',
};

function formatBreachUrgencyLabel(urgency: string): string {
  switch (urgency) {
    case 'not-notifiable':
      return 'Not Notifiable';
    case 'action-required':
      return 'Action Required';
    case 'exempt-encrypted':
      return 'Exempt (Encrypted)';
    case 'overdue':
      return 'Overdue';
    default:
      return urgency.toUpperCase();
  }
}

function getBreachTone(urgency: string): 'ok' | 'warn' | 'err' | 'info' {
  if (urgency === 'overdue') return 'err';
  if (urgency === 'exempt-encrypted') return 'ok';
  if (urgency === 'not-notifiable') return 'info';
  return 'warn';
}

function formatBreachRemainingText(urgency: string, hoursRemaining: number | null): string {
  if (urgency === 'not-notifiable') {
    return 'Below statutory filing threshold';
  }
  if (urgency === 'exempt-encrypted') {
    return 'Safe Harbor Exempt';
  }
  if (hoursRemaining !== null) {
    if (hoursRemaining < 0) {
      return `${Math.abs(hoursRemaining)}h overdue`;
    }
    if (hoursRemaining === 0) {
      return 'Deadline elapsed (0h left)';
    }
    return `${hoursRemaining}h left`;
  }
  return 'Assess immediately';
}

const CROSS_BORDER_SOURCES: ReadonlyArray<{ id: CrossBorderSourceId; label: string }> = [
  { id: 'id-uu-pdp', label: 'Indonesia (UU PDP + PP 33/2026)' },
  { id: 'my-pdpa-2024', label: 'Malaysia (PDPA 2024)' },
  { id: 'eu-gdpr', label: 'EU (GDPR)' },
  { id: 'sg-pdpa', label: 'Singapore (PDPA)' },
  { id: 'us-ccpa-cpra', label: 'US California (CCPA/CPRA)' },
];

const CLOUD_REGION_TARGETS: ReadonlyArray<{ id: CloudRegionTarget; label: string }> = [
  { id: 'asia-southeast2', label: 'asia-southeast2 (Jakarta)' },
  { id: 'asia-southeast1', label: 'asia-southeast1 (Singapore)' },
  { id: 'europe-west1', label: 'europe-west1 (Belgium)' },
  { id: 'us-central1', label: 'us-central1 (Iowa)' },
];

const PRIVACY_SECTORS: ReadonlyArray<{ id: PrivacySector; label: string }> = [
  { id: 'general-saas', label: 'General SaaS' },
  { id: 'fintech-ojk-bi', label: 'Fintech (OJK/BI)' },
  { id: 'public-pse', label: 'Public PSE (PP 71/2019)' },
  { id: 'healthcare-phi', label: 'Healthcare (PHI)' },
];

const DATA_SENSITIVITY_LEVELS: ReadonlyArray<{ id: DataSensitivityLevel; label: string }> = [
  { id: 'general', label: 'General Personal Data' },
  { id: 'biometric-ekyc', label: 'Biometric / eKYC' },
  { id: 'financial-payment', label: 'Financial / Payment' },
  { id: 'minors', label: 'Minors / Children' },
];

const BREACH_TRIAGE_JURISDICTIONS: ReadonlyArray<{ id: PrivacyJurisdictionId; label: string }> = [
  { id: 'id-uu-pdp', label: 'Indonesia UU PDP' },
  { id: 'my-pdpa-2024', label: 'Malaysia PDPA 2024' },
  { id: 'eu-gdpr', label: 'EU GDPR' },
  { id: 'sg-pdpa', label: 'Singapore PDPA' },
  { id: 'us-ccpa-cpra', label: 'US CA CCPA/CPRA' },
  { id: 'us-hipaa', label: 'US HIPAA' },
  { id: 'eu-ai-act', label: 'EU AI Act' },
];

const ERASURE_STORE_OPTIONS: ReadonlyArray<{ id: ErasureStoreId; label: string }> = [
  { id: 'oltp-postgres', label: 'OLTP Postgres' },
  { id: 'iceberg-lakehouse', label: 'Iceberg Lakehouse' },
  { id: 'kafka-stream', label: 'Kafka Stream' },
  { id: 'rag-vector-db', label: 'RAG Vector DB' },
  { id: 'immutable-backups', label: 'Immutable Backups' },
];

const ERASURE_STRATEGY_OPTIONS: ReadonlyArray<{ id: ErasureStrategy; label: string }> = [
  { id: 'naive-delete', label: 'Naive DELETE' },
  { id: 'crypto-shredding-envelope', label: 'Crypto-Shredding (Envelope DEK)' },
  { id: 'tombstone-plus-kms', label: 'Tombstone + KMS Crypto-Shredding' },
];

const PII_SCRUB_SAMPLES: ReadonlyArray<{ id: string; label: string; text: string }> = [
  {
    id: 'sea-mixed-support',
    label: 'ID NIK + NPWP + MY MyKad + Luhn PAN',
    text:
      'ticket=INC-4091 region=asia-southeast2 customer_id_nik=3171234501990001 ' +
      'npwp=12.345.678.9-012.000 mykad=950412-14-5678 card=4111-1111-1111-1111 ' +
      'phone=+62-812-3456-7890 email=budi.santoso@example.id',
  },
  {
    id: 'my-ekyc-log',
    label: 'MY eKYC (Hyphen & Raw MyKad + Card)',
    text:
      'ekyc_audit user=aisyah.rahman@example.my ic_formatted=920815-10-5432 ' +
      'ic_raw=920815105432 backup_pan=5500000000000004 contact=+60-12-345-6789',
  },
  {
    id: 'id-fintech-payload',
    label: 'ID Fintech Payload (NIK + NPWP + Phone)',
    text:
      'ojk_kyc_retry nik=3273011508950003 npwp=09.876.543.2-109.000 ' +
      'phone=+6281199887766 email=siti.rahma@fintech.example.id',
  },
];

const LANE_COLORS = [
  'var(--cx-lane-0)',
  'var(--cx-lane-1)',
  'var(--cx-lane-2)',
  'var(--cx-lane-3)',
  'var(--cx-lane-4)',
];

const LAYER_META: Record<
  GcpTopologyNode['layer'],
  { title: string; color: string; segClass: string; x: number }
> = {
  'storage-ingest': {
    title: 'Ingest & Storage',
    color: 'var(--cx-lane-0)',
    segClass: 'cx-seg-storage',
    x: 42,
  },
  'processing-orchestration': {
    title: 'ETL & Warehouse',
    color: 'var(--cx-lane-1)',
    segClass: 'cx-seg-etl',
    x: 290,
  },
  'serving-compute': {
    title: 'Compute & K8s',
    color: 'var(--cx-lane-2)',
    segClass: 'cx-seg-compute',
    x: 538,
  },
  'vertex-ai': {
    title: 'Vertex AI Suite',
    color: 'var(--cx-lane-3)',
    segClass: 'cx-seg-vertex',
    x: 786,
  },
};

function getLaneColor(lane: number): string {
  return LANE_COLORS[((lane % LANE_COLORS.length) + LANE_COLORS.length) % LANE_COLORS.length];
}

function getInitialPresetForBudget(mode?: GcpBudgetMode): GcpWorkloadPresetId {
  return mode === 'gdp-10-monthly' ? 'gdp-10-live-lab' : 'hobby-de-duckdb-bq';
}

function getPresetConfig(id: GcpWorkloadPresetId): GcpWorkloadConfig {
  const found = GCP_WORKLOAD_PRESETS.find((p) => p.id === id) ?? GCP_WORKLOAD_PRESETS[0];
  return { ...found.config };
}

function mapHopToPolicyGroup(
  hopId: 'vpc-cidr' | 'k8s-dns-egress' | 'k8s-https-egress' | 'gcp-api-egress' | 'iam-oidc-wif',
): NetPolicyGroup {
  if (hopId === 'vpc-cidr') return 'vpc';
  if (hopId === 'iam-oidc-wif') return 'wif';
  return 'egress';
}

export function GitCloudLab({
  completedActivities,
  onCompleteActivity,
  initialTab = 'git',
  initialBudgetMode,
  onBudgetModeChange,
}: {
  completedActivities: string[];
  onCompleteActivity: (id: string) => void;
  initialTab?: GitCloudTab;
  initialBudgetMode?: GcpBudgetMode;
  onBudgetModeChange?: (mode: GcpBudgetMode) => void;
}) {
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  const [tab, setTab] = useState<GitCloudTab>(initialTab);
  const { getTabProps } = useTablistKeyboardNav(GIT_CLOUD_TABS, tab, setTab);

  const [gitCmdGroup, setGitCmdGroup] = useState<GitCommandGroup>('merge-rebase');
  const gitCmdNav = useTablistKeyboardNav(GIT_CMD_GROUPS, gitCmdGroup, setGitCmdGroup);
  const [reflogOpen, setReflogOpen] = useState<boolean>(false);

  const [gcpView, setGcpView] = useState<GcpView>('blueprint');
  const gcpViewNav = useTablistKeyboardNav(GCP_VIEWS, gcpView, setGcpView);
  const [gcpControlGroup, setGcpControlGroup] = useState<GcpControlGroup>('storage');
  const gcpControlNav = useTablistKeyboardNav(
    GCP_CONTROL_GROUPS,
    gcpControlGroup,
    setGcpControlGroup,
  );

  const [netIamView, setNetIamView] = useState<NetIamView>('trace');
  const netIamViewNav = useTablistKeyboardNav(NET_IAM_VIEWS, netIamView, setNetIamView);
  const [netPolicyGroup, setNetPolicyGroup] = useState<NetPolicyGroup>('vpc');
  const netPolicyNav = useTablistKeyboardNav(NET_POLICY_GROUPS, netPolicyGroup, setNetPolicyGroup);

  const [privacyTool, setPrivacyTool] = useState<PrivacyTool>('jurisdictions');
  const privacyToolNav = useTablistKeyboardNav(PRIVACY_TOOLS, privacyTool, setPrivacyTool);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setPrefersReducedMotion(mql.matches);
    update();
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', update);
      return () => mql.removeEventListener('change', update);
    }
    return undefined;
  }, []);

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
    setGitCmdGroup(GIT_PRESET_DEFAULT_GROUP[nextPreset]);
    if (nextPreset === 'reflog-rescue') {
      setReflogOpen(true);
    }
  };

  const activePresetMeta = GIT_PRESETS.find((p) => p.id === presetId) ?? GIT_PRESETS[0];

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
    const width = Math.max(720, padX * 2 + Math.max(1, orderedCommits.length - 1) * colSpacing);
    const height = Math.max(230, padY + maxLane * rowSpacing + 54);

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
  // GCP Topology & Budget Estimator State ($10/mo GDP vs $300 Trial)
  // ============================================================================
  const [gcpPresetId, setGcpPresetId] = useState<GcpWorkloadPresetId>(() =>
    getInitialPresetForBudget(initialBudgetMode),
  );
  const [gcpConfig, setGcpConfig] = useState<GcpWorkloadConfig>(() =>
    getPresetConfig(getInitialPresetForBudget(initialBudgetMode)),
  );
  const [selectedGcpNodeId, setSelectedGcpNodeId] = useState<GcpServiceId>('bigquery');

  // ============================================================================
  // Tab 3: Cloud Network, K8s NetworkPolicy, WIF OIDC & Multi-Cloud State
  // ============================================================================
  const [netIamPresetId, setNetIamPresetId] = useState<string>(CLOUD_NETWORK_IAM_PRESETS[0].id);
  const [netIamInput, setNetIamInput] = useState<CloudNetworkIamInput>(() => ({
    ...CLOUD_NETWORK_IAM_PRESETS[0].input,
    budgetMode: initialBudgetMode ?? CLOUD_NETWORK_IAM_PRESETS[0].input.budgetMode,
  }));

  useEffect(() => {
    if (!initialBudgetMode) {
      return;
    }
    setGcpConfig((prev) => ({
      ...prev,
      budgetMode: initialBudgetMode,
      creditBudgetUsd: initialBudgetMode === 'gdp-10-monthly' ? 10 : 300,
    }));
    setNetIamInput((prev) => ({
      ...prev,
      budgetMode: initialBudgetMode,
    }));
  }, [initialBudgetMode]);

  // ============================================================================
  // Tab 4: Privacy Laws, Data Residency, Breach Triage, DSAR & SEA PII Scrubber
  // ============================================================================
  const [selectedJurisdictionId, setSelectedJurisdictionId] =
    useState<PrivacyJurisdictionId>('id-uu-pdp');
  const [transferInput, setTransferInput] = useState<CrossBorderTransferInput>({
    sourceJurisdiction: 'id-uu-pdp',
    targetCloudRegion: 'us-central1',
    sector: 'fintech-ojk-bi',
    dataSensitivity: 'biometric-ekyc',
    hasAdequacyOrScc: false,
    hasExplicitConsent: false,
    hasDpiaAndTia: false,
    usesCustomerManagedKms: true,
  });
  const [breachInput, setBreachInput] = useState<BreachTriageInput>({
    jurisdictions: ['id-uu-pdp', 'my-pdpa-2024', 'eu-gdpr'],
    hoursSinceDiscovery: 18,
    affectedRecords: 12500,
    includesSensitiveOrBiometric: true,
    encryptedWithUncompromisedKey: false,
    isProcessorNotController: false,
  });
  const [erasureStores, setErasureStores] = useState<ErasureStoreId[]>([
    'oltp-postgres',
    'iceberg-lakehouse',
    'kafka-stream',
    'rag-vector-db',
    'immutable-backups',
  ]);
  const [erasureStrategy, setErasureStrategy] = useState<ErasureStrategy>('naive-delete');
  const [hasAuditRetentionLaw, setHasAuditRetentionLaw] = useState<boolean>(true);
  const [rawPiiLog, setRawPiiLog] = useState<string>(PII_SCRUB_SAMPLES[0].text);

  const gcpEstimate = useMemo(() => estimateGcpCost(gcpConfig), [gcpConfig]);
  const netIamTrace = useMemo(() => traceCloudNetworkAndIam(netIamInput), [netIamInput]);
  const multiCloud = useMemo(() => compareMultiCloudWorkload(gcpConfig), [gcpConfig]);
  const transferVerdict = useMemo(
    () => evaluateCrossBorderTransfer(transferInput),
    [transferInput],
  );
  const breachReport = useMemo(() => evaluateBreachTriage(breachInput), [breachInput]);
  const erasureResult = useMemo(
    () =>
      simulateDsarErasure({
        stores: erasureStores,
        strategy: erasureStrategy,
        hasAuditRetentionLaw,
      }),
    [erasureStores, erasureStrategy, hasAuditRetentionLaw],
  );
  const piiScrubResult = useMemo(() => scrubSeaAndGlobalPii(rawPiiLog), [rawPiiLog]);
  const selectedJurisdiction = useMemo(
    () =>
      PRIVACY_JURISDICTIONS.find((j) => j.id === selectedJurisdictionId) ??
      PRIVACY_JURISDICTIONS[0],
    [selectedJurisdictionId],
  );

  const toggleBreachJurisdiction = (id: PrivacyJurisdictionId) => {
    setBreachInput((prev) => {
      const exists = prev.jurisdictions.includes(id);
      if (exists && prev.jurisdictions.length === 1) {
        return prev;
      }
      const next = exists
        ? prev.jurisdictions.filter((item) => item !== id)
        : [...prev.jurisdictions, id];
      return { ...prev, jurisdictions: next };
    });
  };

  const toggleErasureStore = (store: ErasureStoreId) => {
    setErasureStores((prev) => {
      const exists = prev.includes(store);
      if (exists && prev.length === 1) {
        return prev;
      }
      return exists ? prev.filter((item) => item !== store) : [...prev, store];
    });
  };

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

  const gcpActiveBreakdown = useMemo(
    () => gcpEstimate.breakdown.filter((row) => row.monthlyUsd > 0),
    [gcpEstimate.breakdown],
  );

  const gcpGroupTotals = useMemo(() => {
    const storageIds = new Set<GcpServiceId>(['gcs', 'bigquery', 'artifact-registry']);
    const runtimeIds = new Set<GcpServiceId>([
      'pubsub',
      'dataflow',
      'composer',
      'cloudrun',
      'cloud-lb',
      'vpc-nat',
    ]);
    let storage = 0;
    let runtime = 0;
    let compute = 0;
    for (const row of gcpEstimate.breakdown) {
      if (storageIds.has(row.serviceId)) {
        storage += row.monthlyUsd;
      } else if (runtimeIds.has(row.serviceId)) {
        runtime += row.monthlyUsd;
      } else {
        compute += row.monthlyUsd;
      }
    }
    return { storage, runtime, compute };
  }, [gcpEstimate.breakdown]);

  const netPolicyStatus = useMemo(() => {
    const byGroup: Record<NetPolicyGroup, 'ok' | 'warn' | 'err'> = {
      vpc: 'ok',
      egress: 'ok',
      wif: 'ok',
    };
    const rank = { ok: 0, warn: 1, err: 2 };
    for (const hop of netIamTrace.hops) {
      const grp = mapHopToPolicyGroup(hop.hopId);
      const tone: 'ok' | 'warn' | 'err' =
        hop.status === 'fail' ? 'err' : hop.status === 'warn' ? 'warn' : 'ok';
      if (rank[tone] > rank[byGroup[grp]]) {
        byGroup[grp] = tone;
      }
    }
    return byGroup;
  }, [netIamTrace.hops]);

  const handleSelectBudgetMode = (mode: GcpBudgetMode) => {
    setGcpConfig((prev) => ({
      ...prev,
      budgetMode: mode,
      creditBudgetUsd: mode === 'gdp-10-monthly' ? 10 : 300,
    }));
    setNetIamInput((prev) => ({
      ...prev,
      budgetMode: mode,
    }));
    onBudgetModeChange?.(mode);
  };

  const handleLoadGcpPreset = (id: GcpWorkloadPresetId) => {
    const found = GCP_WORKLOAD_PRESETS.find((p) => p.id === id);
    if (found) {
      setGcpPresetId(id);
      setGcpConfig({ ...found.config });
      const nextMode: GcpBudgetMode =
        found.config.budgetMode ??
        (found.config.creditBudgetUsd !== undefined && found.config.creditBudgetUsd <= 25
          ? 'gdp-10-monthly'
          : 'trial-300-onetime');
      setNetIamInput((prev) => ({
        ...prev,
        budgetMode: nextMode,
      }));
      onBudgetModeChange?.(nextMode);
    }
  };

  const handleLoadNetIamPreset = (id: string) => {
    const found = CLOUD_NETWORK_IAM_PRESETS.find((p) => p.id === id);
    if (found) {
      setNetIamPresetId(id);
      setNetIamInput({
        ...found.input,
        budgetMode: gcpEstimate.budgetMode,
      });
    }
  };

  const isDone = (id: string) => completedActivities.includes(id);

  const gitMarkerMuted = `git-arrow-muted-${uid}`;
  const gitMarkerActive = `git-arrow-active-${uid}`;
  const gcpMarkerMuted = `gcp-arrow-muted-${uid}`;
  const gcpMarkerActive = `gcp-arrow-active-${uid}`;

  const isGdp10Mode = gcpEstimate.budgetMode === 'gdp-10-monthly';
  const budgetHeadlineLabel = isGdp10Mode
    ? '$10/mo GDP Recurring (Safe Cap $8)'
    : '$300 90-Day Trial';
  const safeBufferRemainingUsd = Number(
    (gcpEstimate.safetyBufferUsd - gcpEstimate.totalMonthlyUsd).toFixed(2),
  );
  const monthlySpendPct = Math.round(
    (gcpEstimate.totalMonthlyUsd / Math.max(1, gcpEstimate.creditBudgetUsd)) * 100,
  );
  const effectiveGkeMonthlyHours =
    gcpConfig.gkeMonthlyHours ?? gcpConfig.gkeHoursPerDay * 30;

  const costScaleMax = Math.max(gcpEstimate.creditBudgetUsd, gcpEstimate.totalMonthlyUsd, 1);
  const costPct = (usd: number) => Math.max(0, (usd / costScaleMax) * 100);
  const safeCapPct = costPct(gcpEstimate.safetyBufferUsd);
  const budgetLinePct = costPct(gcpEstimate.creditBudgetUsd);
  const costHeadroomUsd = Math.max(0, gcpEstimate.creditBudgetUsd - gcpEstimate.totalMonthlyUsd);
  const costOverflowUsd = Math.max(0, gcpEstimate.totalMonthlyUsd - gcpEstimate.creditBudgetUsd);
  const gcpRiskTone =
    gcpEstimate.riskLevel === 'safe'
      ? 'ok'
      : gcpEstimate.riskLevel === 'watch'
        ? 'warn'
        : 'err';

  const multiCloudMax = Math.max(
    multiCloud.gcpTotalUsd,
    multiCloud.awsTotalUsd,
    multiCloud.azureTotalUsd,
    1,
  );

  const transferTone =
    transferVerdict.status === 'compliant'
      ? 'ok'
      : transferVerdict.status === 'conditional'
        ? 'warn'
        : 'err';
  const breachOverallTone = getBreachTone(breachReport.overallUrgency);
  const sourceLabel =
    CROSS_BORDER_SOURCES.find((s) => s.id === transferInput.sourceJurisdiction)?.label ??
    transferInput.sourceJurisdiction;
  const targetRegionLabel =
    CLOUD_REGION_TARGETS.find((r) => r.id === transferInput.targetCloudRegion)?.label ??
    transferInput.targetCloudRegion;

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Git, GCP, and Privacy Labs">
        <button
          id="git-cloud-tab-git"
          type="button"
          role="tab"
          aria-selected={tab === 'git'}
          aria-controls="git-cloud-panel-git"
          className={`tab-btn ${tab === 'git' ? 'active' : ''}`}
          onClick={() => setTab('git')}
          {...getTabProps('git')}
        >
          <span>1. Interactive Git DAG &amp; Reflog</span>
          {isDone('git-dag-visualizer') && <CheckIcon size={12} />}
        </button>
        <button
          id="git-cloud-tab-gcp"
          type="button"
          role="tab"
          aria-selected={tab === 'gcp'}
          aria-controls="git-cloud-panel-gcp"
          className={`tab-btn ${tab === 'gcp' ? 'active' : ''}`}
          onClick={() => setTab('gcp')}
          {...getTabProps('gcp')}
        >
          <span>
            2. GCP, Vertex AI &amp; GKE Topology (
            {isGdp10Mode ? '$10/mo GDP' : '$300 Trial'} Estimator)
          </span>
          {isDone('gcp-cloud-blueprint') && <CheckIcon size={12} />}
        </button>
        <button
          id="git-cloud-tab-net-iam"
          type="button"
          role="tab"
          aria-selected={tab === 'net-iam'}
          aria-controls="git-cloud-panel-net-iam"
          className={`tab-btn ${tab === 'net-iam' ? 'active' : ''}`}
          onClick={() => setTab('net-iam')}
          {...getTabProps('net-iam')}
        >
          <span>3. VPC, NetworkPolicy, IAM WIF Tracer &amp; Multi-Cloud Cost</span>
          {isDone('gcp-net-iam') && <CheckIcon size={12} />}
        </button>
        <button
          id="git-cloud-tab-privacy"
          type="button"
          role="tab"
          aria-selected={tab === 'privacy'}
          aria-controls="git-cloud-panel-privacy"
          className={`tab-btn ${tab === 'privacy' ? 'active' : ''}`}
          onClick={() => setTab('privacy')}
          {...getTabProps('privacy')}
        >
          <span>4. Privacy Laws &amp; Residency (ID/MY/GDPR)</span>
          {isDone('privacy-residency-lab') && <CheckIcon size={12} />}
        </button>
      </div>

      {/* ====================================================================
          TAB 1: INTERACTIVE GIT DAG SIMULATOR
         ==================================================================== */}
      {tab === 'git' && (
        <div
          id="git-cloud-panel-git"
          role="tabpanel"
          aria-labelledby="git-cloud-tab-git"
          className="panel lx cx-lab"
        >
          <div className="lx-head">
            <h2 className="lx-title">Git commit graph &amp; reflog</h2>
            <p className="lx-lede">
              Practice branching, 3-way merge vs rebase, cherry-pick, safe revert, reset, stash, and
              reflog rescue on a live immutable commit graph.
            </p>
          </div>

          <section className="lx-control" aria-label="Git scenarios">
            <div className="cx-bar-between">
              <span className="lx-step-label" id={`git-scenarios-${uid}`}>
                <span className="lx-step-num" aria-hidden="true">1</span> Choose a scenario
              </span>
              <button
                type="button"
                className="lx-btn"
                onClick={() => handleLoadPreset(presetId)}
              >
                Reset scenario
              </button>
            </div>
            <div className="cx-chip-list" role="group" aria-labelledby={`git-scenarios-${uid}`}>
              {GIT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={presetId === preset.id}
                  className="lx-chip cx-pill"
                  onClick={() => handleLoadPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
            </div>
            <div className="cx-goal-strip">
              <strong>Goal:</strong>
              <span>{activePresetMeta.goal}</span>
              <code className="cx-cmd-code">{activePresetMeta.recommendedCommand}</code>
            </div>
          </section>

          <section
            className={`lx-verdict ${sim.lastError ? 'tone-err' : 'tone-ok'}`}
            aria-live="polite"
          >
            <div className="lx-verdict-text">
              <p className="lx-verdict-title mono">$ {sim.lastCommand}</p>
              <p className="lx-verdict-body">
                {sim.lastError ? sim.lastError : sim.lastOutput}
              </p>
            </div>
            <dl className="lx-stats">
              <div className="lx-stat">
                <dt>HEAD</dt>
                <dd className="mono">
                  {sim.head.type === 'branch' ? sim.head.name : `detached@${headHash.slice(0, 5)}`}
                </dd>
              </div>
              <div className="lx-stat">
                <dt>Commits</dt>
                <dd>{orderedCommits.length}</dd>
              </div>
              <div className="lx-stat">
                <dt>Reachable</dt>
                <dd>{reachableHashes.size}</dd>
              </div>
              <div className="lx-stat">
                <dt>Stashes</dt>
                <dd>{sim.stash.length}</dd>
              </div>
            </dl>
          </section>

          {(sim.stagedChanges.length > 0 ||
            sim.workingTreeDirty.length > 0 ||
            sim.stash.length > 0) && (
            <div className="cx-status-chips" aria-label="Working tree and stash status">
              {sim.stagedChanges.length > 0 && (
                <span className="cx-tag-pill tone-ok">
                  Staged: {sim.stagedChanges.join('; ')}
                </span>
              )}
              {sim.workingTreeDirty.length > 0 && (
                <span className="cx-tag-pill tone-warn">
                  Dirty tree: {sim.workingTreeDirty.join('; ')}
                </span>
              )}
              {sim.stash.map((entry) => (
                <span key={entry.id} className="cx-tag-pill tone-info mono">
                  {entry.id}: {entry.label} (@{entry.baseHash})
                </span>
              ))}
            </div>
          )}

          <section className="cx-svg-stage" aria-labelledby={`git-dag-title-${uid}`}>
            <div className="lx-section-head">
              <h3 className="lx-section-title" id={`git-dag-title-${uid}`}>
                Commit DAG
              </h3>
              <ul className="cx-legend" aria-label="DAG legend">
                <li>
                  <span className="cx-swatch" style={{ background: 'var(--accent)' }} aria-hidden="true" />
                  HEAD
                </li>
                <li>
                  <span className="cx-swatch" style={{ background: 'var(--cx-lane-0)' }} aria-hidden="true" />
                  main / lane
                </li>
                <li>
                  <span className="cx-swatch" style={{ background: 'var(--cx-lane-3)' }} aria-hidden="true" />
                  merge parent
                </li>
                <li>
                  <span className="cx-swatch cx-swatch-dashed" aria-hidden="true" />
                  orphaned (reflog)
                </li>
              </ul>
            </div>

            <p className="cx-svg-scroll-cue">Scroll across to inspect every commit node.</p>

            <div className="cx-svg-scroll" tabIndex={0} aria-label="Scrollable Git commit graph">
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
                    <path d="M0,1 L6,3.5 L0,6 Z" fill="var(--text-muted)" />
                  </marker>
                  <marker
                    id={gitMarkerActive}
                    markerWidth="7"
                    markerHeight="7"
                    refX="6"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,1 L6,3.5 L0,6 Z" fill="var(--accent)" />
                  </marker>
                </defs>

                {orderedCommits.map((node) => {
                  const childPos = dagLayout.coords.get(node.hash);
                  if (!childPos) return null;
                  const isReachable = reachableHashes.has(node.hash);
                  const touchesHead = node.hash === headHash;

                  return node.parents.map((parentHash, pIdx) => {
                    const parentPos = dagLayout.coords.get(parentHash);
                    if (!parentPos) return null;
                    const x1 = parentPos.x;
                    const y1 = parentPos.y;
                    const x2 = childPos.x;
                    const y2 = childPos.y;
                    const midX = (x1 + x2) / 2;
                    const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
                    const edgeColor = !isReachable
                      ? 'var(--border-strong)'
                      : pIdx > 0
                        ? 'var(--cx-lane-3)'
                        : getLaneColor(node.lane);

                    return (
                      <g key={`${parentHash}->${node.hash}`}>
                        <path
                          d={d}
                          fill="none"
                          stroke={edgeColor}
                          strokeWidth={touchesHead ? 2.8 : 2}
                          strokeDasharray={!isReachable ? '4 4' : undefined}
                          strokeOpacity={isReachable ? 0.9 : 0.45}
                          markerEnd={`url(#${touchesHead ? gitMarkerActive : gitMarkerMuted})`}
                        />
                        {touchesHead && isReachable && !prefersReducedMotion && (
                          <path
                            d={d}
                            fill="none"
                            stroke="var(--accent)"
                            strokeWidth={2.4}
                            className="svg-edge-active"
                          />
                        )}
                      </g>
                    );
                  });
                })}

                {orderedCommits.map((node) => {
                  const pos = dagLayout.coords.get(node.hash);
                  if (!pos) return null;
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
                      aria-label={`Commit ${node.hash}: ${node.message}${isHead ? ' (HEAD)' : ''}${!isReachable ? ' (orphaned)' : ''}`}
                      aria-pressed={isSelected}
                      style={{ opacity: isReachable ? 1 : 0.58 }}
                      onClick={() => setSelectedCommitHash(node.hash)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedCommitHash(node.hash);
                        }
                      }}
                    >
                      {refs.map((branchName, bIdx) => {
                        const isCurrentBranch =
                          sim.head.type === 'branch' && sim.head.name === branchName;
                        const labelText = isCurrentBranch ? `HEAD -> ${branchName}` : branchName;
                        const tagW = Math.min(144, Math.max(62, labelText.length * 6.8 + 14));
                        const tagY = pos.y - 45 - bIdx * 21;
                        return (
                          <g key={branchName} transform={`translate(${pos.x - tagW / 2}, ${tagY})`}>
                            <rect
                              width={tagW}
                              height={18}
                              rx={5}
                              fill="var(--bg-surface)"
                            />
                            <rect
                              width={tagW}
                              height={18}
                              rx={5}
                              fill={isCurrentBranch ? 'var(--accent-soft)' : 'var(--sky-soft)'}
                              stroke={isCurrentBranch ? 'var(--accent)' : 'var(--sky)'}
                              strokeWidth={1.2}
                            />
                            <text
                              x={tagW / 2}
                              y={12}
                              textAnchor="middle"
                              fill={isCurrentBranch ? 'var(--accent-text)' : 'var(--sky)'}
                              fontSize="9.5"
                              fontWeight="700"
                              fontFamily="var(--font-mono)"
                            >
                              {labelText.length > 19 ? `${labelText.slice(0, 16)}..` : labelText}
                            </text>
                          </g>
                        );
                      })}

                      {isHead && sim.head.type === 'detached' && (
                        <g transform={`translate(${pos.x - 44}, ${pos.y - 45 - refs.length * 21})`}>
                          <rect width={88} height={18} rx={5} fill="var(--bg-surface)" />
                          <rect
                            width={88}
                            height={18}
                            rx={5}
                            fill="var(--err-soft)"
                            stroke="var(--err)"
                            strokeWidth={1.2}
                          />
                          <text
                            x={44}
                            y={12}
                            textAnchor="middle"
                            fill="var(--err-text)"
                            fontSize="9.5"
                            fontWeight="700"
                            fontFamily="var(--font-mono)"
                          >
                            detached HEAD
                          </text>
                        </g>
                      )}

                      {isHead && (
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={23}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth={1.6}
                          className="cx-head-pulse"
                        />
                      )}

                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isHead ? 18 : 15}
                        fill={isReachable ? 'var(--bg-surface)' : 'var(--bg-code)'}
                        stroke={
                          isSelected
                            ? 'var(--text-primary)'
                            : isHead
                              ? 'var(--accent)'
                              : laneColor
                        }
                        strokeWidth={isSelected || isHead ? 3 : 2}
                        strokeDasharray={!isReachable ? '3 3' : undefined}
                      />
                      <text
                        x={pos.x}
                        y={pos.y + 3.5}
                        textAnchor="middle"
                        fill="var(--text-primary)"
                        fontSize="9.5"
                        fontWeight="700"
                        fontFamily="var(--font-mono)"
                      >
                        {node.hash.slice(0, 5)}
                      </text>
                      <text
                        x={pos.x}
                        y={pos.y + 31}
                        textAnchor="middle"
                        fill={isReachable ? 'var(--text-secondary)' : 'var(--text-muted)'}
                        fontSize="10"
                      >
                        {node.message.length > 18 ? `${node.message.slice(0, 16)}..` : node.message}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {inspectedCommit && (
              <div className="cx-inspector" aria-label="Selected commit details">
                <div className="cx-bar-between">
                  <div className="cx-bar">
                    <strong className="mono">{inspectedCommit.hash}</strong>
                    <span>{inspectedCommit.message}</span>
                  </div>
                  <div className="cx-status-chips">
                    {!reachableHashes.has(inspectedCommit.hash) && (
                      <span className="cx-tag-pill tone-warn">Orphaned (Reflog only)</span>
                    )}
                    {inspectedCommit.isMerge && (
                      <span className="cx-tag-pill tone-info">Merge</span>
                    )}
                    {inspectedCommit.isRevert && (
                      <span className="cx-tag-pill tone-ok">Revert</span>
                    )}
                    {inspectedCommit.replayedFrom && (
                      <span className="cx-tag-pill">
                        replayed from {inspectedCommit.replayedFrom}
                      </span>
                    )}
                    {inspectedCommit.cherryPickedFrom && (
                      <span className="cx-tag-pill">
                        cherry-picked from {inspectedCommit.cherryPickedFrom}
                      </span>
                    )}
                  </div>
                </div>
                <div className="cx-inspector-meta">
                  <span>
                    Parents:{' '}
                    <code className="mono">
                      {inspectedCommit.parents.length > 0
                        ? inspectedCommit.parents.join(', ')
                        : '(root commit)'}
                    </code>
                  </span>
                  <span>Origin branch: {inspectedCommit.branchHint}</span>
                </div>
                <div className="cx-bar">
                  <button
                    type="button"
                    className="lx-btn"
                    onClick={() =>
                      setSim((prev) =>
                        applyGitAction(prev, { type: 'checkout', target: inspectedCommit.hash }),
                      )
                    }
                  >
                    Checkout commit
                  </button>
                  <button
                    type="button"
                    className="lx-btn"
                    onClick={() =>
                      setSim((prev) =>
                        applyGitAction(prev, {
                          type: 'cherry-pick',
                          targetHash: inspectedCommit.hash,
                        }),
                      )
                    }
                  >
                    Cherry-pick here
                  </button>
                  <button
                    type="button"
                    className="lx-btn"
                    onClick={() =>
                      setSim((prev) =>
                        applyGitAction(prev, { type: 'revert', targetHash: inspectedCommit.hash }),
                      )
                    }
                  >
                    Revert here
                  </button>
                  <button
                    type="button"
                    className="lx-btn cx-btn-danger"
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
                    Reset --hard here
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="lx-section" aria-labelledby={`git-cmd-heading-${uid}`}>
            <span className="lx-step-label" id={`git-cmd-heading-${uid}`}>
              <span className="lx-step-num" aria-hidden="true">2</span> Run Git commands
            </span>

            <div
              className="cx-subtabs"
              role="tablist"
              aria-label="Git command categories"
            >
              {[
                { id: 'commit-branch' as const, label: 'Commit & Branch', meta: `${branchNames.length} br` },
                { id: 'merge-rebase' as const, label: 'Merge & Rebase', meta: 'DAG' },
                { id: 'pick-revert' as const, label: 'Cherry-Pick & Revert', meta: 'Safe' },
                { id: 'reset-stash' as const, label: 'Reset & Stash', meta: `${sim.stash.length} stash` },
              ].map((item) => (
                <button
                  key={item.id}
                  id={`cx-git-cmd-tab-${item.id}-${uid}`}
                  type="button"
                  role="tab"
                  aria-selected={gitCmdGroup === item.id}
                  aria-controls={`cx-git-cmd-panel-${item.id}-${uid}`}
                  className="cx-subtab"
                  onClick={() => setGitCmdGroup(item.id)}
                  {...gitCmdNav.getTabProps(item.id)}
                >
                  <span className="cx-subtab-main">{item.label}</span>
                  <span className="cx-subtab-meta">{item.meta}</span>
                </button>
              ))}
            </div>

            {gitCmdGroup === 'commit-branch' && (
              <div
                id={`cx-git-cmd-panel-commit-branch-${uid}`}
                role="tabpanel"
                aria-labelledby={`cx-git-cmd-tab-commit-branch-${uid}`}
                className="cx-deck cx-deck-grid"
              >
                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-commit-msg-${uid}`}>
                    Create Commit
                  </label>
                  <div className="cx-cmd-row">
                    <input
                      id={`git-commit-msg-${uid}`}
                      aria-label="Commit message"
                      className="input"
                      value={commitMsg}
                      placeholder="commit message"
                      onChange={(e) => setCommitMsg(e.target.value)}
                    />
                    <button
                      type="button"
                      className="lx-btn lx-btn-go"
                      onClick={() =>
                        setSim((prev) =>
                          applyGitAction(prev, { type: 'commit', message: commitMsg }),
                        )
                      }
                    >
                      git commit
                    </button>
                  </div>
                </div>

                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-new-branch-${uid}`}>
                    Create or Switch Branch
                  </label>
                  <div className="cx-cmd-row">
                    <input
                      id={`git-new-branch-${uid}`}
                      aria-label="New branch name"
                      className="input"
                      value={newBranchName}
                      placeholder="new branch name"
                      onChange={(e) => setNewBranchName(e.target.value)}
                    />
                    <button
                      type="button"
                      className="lx-btn"
                      onClick={() =>
                        setSim((prev) =>
                          applyGitAction(prev, {
                            type: 'branch',
                            name: newBranchName,
                            checkout: false,
                          }),
                        )
                      }
                    >
                      git branch
                    </button>
                    <button
                      type="button"
                      className="lx-btn"
                      onClick={() =>
                        setSim((prev) =>
                          applyGitAction(prev, {
                            type: 'branch',
                            name: newBranchName,
                            checkout: true,
                          }),
                        )
                      }
                    >
                      checkout -b
                    </button>
                  </div>
                </div>
              </div>
            )}

            {gitCmdGroup === 'merge-rebase' && (
              <div
                id={`cx-git-cmd-panel-merge-rebase-${uid}`}
                role="tabpanel"
                aria-labelledby={`cx-git-cmd-tab-merge-rebase-${uid}`}
                className="cx-deck cx-deck-grid"
              >
                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-checkout-target-${uid}`}>
                    Switch Branch or Detached Commit
                  </label>
                  <div className="cx-cmd-row">
                    <select
                      id={`git-checkout-target-${uid}`}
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
                      className="lx-btn"
                      onClick={() =>
                        setSim((prev) =>
                          applyGitAction(prev, { type: 'checkout', target: checkoutTarget }),
                        )
                      }
                    >
                      git checkout
                    </button>
                  </div>
                </div>

                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-merge-source-${uid}`}>
                    Integrate Branch (Merge vs Rebase)
                  </label>
                  <div className="cx-cmd-row">
                    <select
                      id={`git-merge-source-${uid}`}
                      aria-label="Merge or rebase target branch"
                      className="select"
                      value={mergeSource}
                      onChange={(e) => setMergeSource(e.target.value)}
                    >
                      {branchNames.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <label className="ax-check" htmlFor={`git-merge-noff-${uid}`}>
                      <input
                        id={`git-merge-noff-${uid}`}
                        type="checkbox"
                        checked={mergeNoFf}
                        onChange={(e) => setMergeNoFf(e.target.checked)}
                      />
                      --no-ff
                    </label>
                  </div>
                  <div className="cx-bar">
                    <button
                      type="button"
                      className="lx-btn"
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
                      className="lx-btn lx-btn-go"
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
              </div>
            )}

            {gitCmdGroup === 'pick-revert' && (
              <div
                id={`cx-git-cmd-panel-pick-revert-${uid}`}
                role="tabpanel"
                aria-labelledby={`cx-git-cmd-tab-pick-revert-${uid}`}
                className="cx-deck cx-deck-grid"
              >
                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-cherry-hash-${uid}`}>
                    Cherry-Pick Commit onto HEAD
                  </label>
                  <div className="cx-cmd-row">
                    <select
                      id={`git-cherry-hash-${uid}`}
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
                      className="lx-btn lx-btn-go"
                      onClick={() =>
                        setSim((prev) =>
                          applyGitAction(prev, { type: 'cherry-pick', targetHash: cherryHash }),
                        )
                      }
                    >
                      cherry-pick
                    </button>
                  </div>
                </div>

                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-revert-hash-${uid}`}>
                    Safe Inverse Commit (No History Rewrite)
                  </label>
                  <div className="cx-cmd-row">
                    <select
                      id={`git-revert-hash-${uid}`}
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
                      className="lx-btn"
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
              </div>
            )}

            {gitCmdGroup === 'reset-stash' && (
              <div
                id={`cx-git-cmd-panel-reset-stash-${uid}`}
                role="tabpanel"
                aria-labelledby={`cx-git-cmd-tab-reset-stash-${uid}`}
                className="cx-deck cx-deck-grid"
              >
                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-reset-ref-${uid}`}>
                    Reset HEAD (--soft / --mixed / --hard)
                  </label>
                  <div className="cx-cmd-row">
                    <input
                      id={`git-reset-ref-${uid}`}
                      aria-label="Reset target ref"
                      className="input mono"
                      value={resetRef}
                      placeholder="HEAD~1 or HEAD@{1}"
                      onChange={(e) => setResetRef(e.target.value)}
                    />
                  </div>
                  <div className="cx-bar">
                    {(['HEAD~1', 'HEAD@{1}'] as const).map((refQuick) => (
                      <button
                        key={refQuick}
                        type="button"
                        className="lx-chip mono"
                        aria-pressed={resetRef === refQuick}
                        onClick={() => setResetRef(refQuick)}
                      >
                        {refQuick}
                      </button>
                    ))}
                    {(['soft', 'mixed', 'hard'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`lx-btn ${mode === 'hard' ? 'cx-btn-danger' : ''}`}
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
                </div>

                <div className="cx-field-card">
                  <label className="ax-field-label" htmlFor={`git-stash-label-${uid}`}>
                    Stash Local Work
                  </label>
                  <div className="cx-cmd-row">
                    <input
                      id={`git-stash-label-${uid}`}
                      aria-label="Stash label"
                      className="input"
                      value={stashLabel}
                      placeholder="stash label"
                      onChange={(e) => setStashLabel(e.target.value)}
                    />
                  </div>
                  <div className="cx-bar">
                    <button
                      type="button"
                      className="lx-btn"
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
                      className="lx-btn"
                      disabled={sim.stash.length === 0}
                      onClick={() =>
                        setSim((prev) => applyGitAction(prev, { type: 'stash-pop' }))
                      }
                    >
                      stash pop ({sim.stash.length})
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          <details
            className="ax-disclosure"
            open={reflogOpen}
            onToggle={(e) => setReflogOpen((e.currentTarget as HTMLDetailsElement).open)}
          >
            <summary>
              <span className="ax-disclosure-title">
                Live Reflog (<code>git reflog</code>)
              </span>
              <span className="ax-disclosure-meta">
                {sim.reflog.length} HEAD movement{sim.reflog.length === 1 ? '' : 's'}
              </span>
            </summary>
            <div className="ax-disclosure-body">
              <p className="lx-hint">
                Every local HEAD move is recorded here even after a destructive{' '}
                <code>reset --hard</code>. Click Rescue to jump back to any entry.
              </p>
              <div className="table-scroll">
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
                            className="lx-btn"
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
          </details>

          <div className="lx-complete">
            <p>
              Compared merge vs rebase and rescued an orphaned commit from reflog? Mark this lab
              complete.
            </p>
            <button
              type="button"
              className={`lx-btn ${isDone('git-dag-visualizer') ? 'lx-btn-done' : 'lx-btn-go'}`}
              onClick={() => onCompleteActivity('git-dag-visualizer')}
            >
              {isDone('git-dag-visualizer') ? (
                <>
                  <CheckIcon size={14} /> Git DAG lab complete
                </>
              ) : (
                'Mark Git DAG lab complete'
              )}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 2: GCP + VERTEX AI + GKE TOPOLOGY & DYNAMIC BUDGET ESTIMATOR
         ==================================================================== */}
      {tab === 'gcp' && (
        <div
          id="git-cloud-panel-gcp"
          role="tabpanel"
          aria-labelledby="git-cloud-tab-gcp"
          className="panel lx cx-lab"
        >
          <div className="lx-head">
            <h2 className="lx-title">GCP blueprint &amp; budget estimator</h2>
            <p className="lx-lede">
              Inspect GCP data, Kubernetes, and Vertex AI services alongside a live{' '}
              {budgetHeadlineLabel} cost chart so idle traps never burn your credits.
            </p>
          </div>

          <section className="lx-control" aria-label="Budget profile and workload presets">
            <div className="cx-bar-between">
              <span className="lx-step-label" id={`gcp-budget-mode-${uid}`}>
                <span className="lx-step-num" aria-hidden="true">1</span> Budget profile &amp;
                workload preset
              </span>
              <div
                className="lx-segmented"
                role="group"
                aria-labelledby={`gcp-budget-mode-${uid}`}
              >
                <button
                  type="button"
                  aria-pressed={isGdp10Mode}
                  className="lx-seg"
                  onClick={() => handleSelectBudgetMode('gdp-10-monthly')}
                >
                  $10/mo GDP Recurring
                  <span className="lx-seg-sub">Safe cap $8.00</span>
                </button>
                <button
                  type="button"
                  aria-pressed={!isGdp10Mode}
                  className="lx-seg"
                  onClick={() => handleSelectBudgetMode('trial-300-onetime')}
                >
                  $300 90-Day Trial
                  <span className="lx-seg-sub">Safe cap $240</span>
                </button>
              </div>
            </div>

            <div className="cx-chip-list" role="group" aria-label="GCP Workload Presets">
              {GCP_WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={gcpPresetId === preset.id}
                  className="lx-chip cx-pill"
                  onClick={() => handleLoadGcpPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
            </div>
          </section>

          {/* Always-visible Stacked Cost Stage */}
          <section
            className={`cx-cost-stage tone-${gcpRiskTone}`}
            aria-labelledby={`gcp-cost-stage-title-${uid}`}
            aria-live="polite"
          >
            <div className="cx-cost-head">
              <div>
                <p className="vx-eyebrow" id={`gcp-cost-stage-title-${uid}`}>
                  {isGdp10Mode
                    ? '$10/mo GDP Recurring Spend (80% safe cap $8.00)'
                    : `$${gcpEstimate.creditBudgetUsd} 90-Day Trial Monthly Burn`}
                </p>
                <p className="cx-cost-figure">
                  <strong>${gcpEstimate.totalMonthlyUsd.toFixed(2)}</strong>
                  <span>
                    {' '}
                    of ${gcpEstimate.creditBudgetUsd.toFixed(2)}
                    {isGdp10Mode ? '/mo' : ' trial'} ({monthlySpendPct}%)
                  </span>
                </p>
              </div>

              <span className={`cx-tag-pill tone-${gcpRiskTone}`}>
                {gcpEstimate.riskLevel === 'safe' ? (
                  <>
                    <CheckIcon size={12} /> Safe
                  </>
                ) : gcpEstimate.riskLevel === 'watch' ? (
                  <>
                    <AlertTriangleIcon size={12} /> Watch
                  </>
                ) : (
                  <>
                    <AlertTriangleIcon size={12} /> Burn Alert
                  </>
                )}
              </span>
            </div>

            <div className="cx-cost-bar-wrap">
              <div
                className="cx-cost-bar"
                role="progressbar"
                aria-label={`Monthly burn $${gcpEstimate.totalMonthlyUsd.toFixed(2)} vs $${gcpEstimate.creditBudgetUsd} budget (${monthlySpendPct}%)`}
                aria-valuenow={Math.min(100, Math.max(0, monthlySpendPct))}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                {gcpActiveBreakdown.map((row) => {
                  const node = gcpNodeById.get(row.serviceId);
                  const segClass = node ? LAYER_META[node.layer].segClass : 'cx-seg-other';
                  return (
                    <span
                      key={row.serviceId}
                      className={`cx-cost-seg ${segClass}`}
                      style={{ width: `${costPct(row.monthlyUsd)}%` }}
                      title={`${row.serviceName}: $${row.monthlyUsd.toFixed(2)}/mo (${row.sharePct}%)`}
                    />
                  );
                })}
                {costHeadroomUsd > 0 && (
                  <span
                    className="cx-cost-seg cx-seg-free"
                    style={{ width: `${costPct(costHeadroomUsd)}%` }}
                  />
                )}
                {costOverflowUsd > 0 && (
                  <span
                    className="cx-cost-overflow"
                    style={{ left: `${budgetLinePct}%` }}
                  />
                )}
                <span
                  className={`cx-cost-cap ${safeCapPct < 36 ? 'is-left' : ''}`}
                  style={{ left: `${safeCapPct}%` }}
                >
                  <span className="cx-cost-cap-tag">
                    80% cap ${gcpEstimate.safetyBufferUsd.toFixed(2)}
                  </span>
                </span>
                {costOverflowUsd > 0 && (
                  <span
                    className="cx-cost-budget-line"
                    style={{ left: `${budgetLinePct}%` }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <div className="cx-cost-scale" aria-hidden="true">
                <span>$0.00</span>
                <span>
                  {gcpEstimate.withinSafetyBuffer
                    ? `Within $${gcpEstimate.safetyBufferUsd.toFixed(2)} buffer`
                    : `Buffer exceeded by $${Math.abs(safeBufferRemainingUsd).toFixed(2)}`}
                </span>
                <span>
                  {costOverflowUsd > 0
                    ? `$${gcpEstimate.totalMonthlyUsd.toFixed(2)}/mo`
                    : `$${gcpEstimate.creditBudgetUsd.toFixed(2)}`}
                </span>
              </div>
            </div>

            <dl className="lx-stats">
              <div className="lx-stat">
                <dt>Daily burn</dt>
                <dd>${gcpEstimate.dailyUsd.toFixed(2)}</dd>
              </div>
              {isGdp10Mode ? (
                <div className={`lx-stat ${safeBufferRemainingUsd < 0 ? 'is-bad' : ''}`}>
                  <dt>Safe buffer left</dt>
                  <dd>
                    {safeBufferRemainingUsd >= 0
                      ? `$${safeBufferRemainingUsd.toFixed(2)}`
                      : `-$${Math.abs(safeBufferRemainingUsd).toFixed(2)}`}
                  </dd>
                </div>
              ) : (
                <div className="lx-stat">
                  <dt>Credit runway</dt>
                  <dd>
                    {gcpEstimate.creditRunwayDays === null
                      ? 'Infinite'
                      : `${gcpEstimate.creditRunwayDays}d`}
                  </dd>
                </div>
              )}
              <div className="lx-stat">
                <dt>Active billed services</dt>
                <dd>{gcpActiveBreakdown.length}</dd>
              </div>
            </dl>

            {gcpActiveBreakdown.length > 0 ? (
              <div className="cx-cost-legend" role="group" aria-label="Billed services breakdown">
                {gcpActiveBreakdown.map((row) => {
                  const node = gcpNodeById.get(row.serviceId);
                  const swatchColor = node ? LAYER_META[node.layer].color : 'var(--cx-lane-4)';
                  const clickableNode = Boolean(node);
                  return (
                    <button
                      key={row.serviceId}
                      type="button"
                      className="cx-legend-btn"
                      aria-pressed={clickableNode && selectedGcpNodeId === row.serviceId}
                      onClick={() => {
                        if (node) {
                          setSelectedGcpNodeId(node.id);
                          setGcpView('blueprint');
                        } else {
                          const targetGroup: GcpControlGroup =
                            row.serviceId === 'artifact-registry'
                              ? 'storage'
                              : row.serviceId === 'cloud-lb' || row.serviceId === 'vpc-nat'
                                ? 'runtime'
                                : 'compute';
                          setGcpControlGroup(targetGroup);
                          setGcpView('estimator');
                        }
                      }}
                    >
                      <span
                        className="cx-swatch"
                        style={{ background: swatchColor }}
                        aria-hidden="true"
                      />
                      <span>{row.serviceName}</span>
                      <strong>${row.monthlyUsd.toFixed(2)}</strong>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="lx-hint">
                Every service fits inside GCP Always Free allowances ($0.00/mo estimated).
              </p>
            )}
          </section>

          {/* Focused 2-View Switcher: Service Blueprint vs Cost Controls */}
          <div className="cx-subtabs" role="tablist" aria-label="GCP workspace views">
            <button
              id={`cx-gcp-subtab-blueprint-${uid}`}
              type="button"
              role="tab"
              aria-selected={gcpView === 'blueprint'}
              aria-controls={`cx-gcp-panel-blueprint-${uid}`}
              className="cx-subtab"
              onClick={() => setGcpView('blueprint')}
              {...gcpViewNav.getTabProps('blueprint')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">A</span>
                Service Blueprint &amp; Inspector
              </span>
              <span className="cx-subtab-meta">{GCP_TOPOLOGY_NODES.length} services</span>
            </button>
            <button
              id={`cx-gcp-subtab-estimator-${uid}`}
              type="button"
              role="tab"
              aria-selected={gcpView === 'estimator'}
              aria-controls={`cx-gcp-panel-estimator-${uid}`}
              className="cx-subtab"
              onClick={() => setGcpView('estimator')}
              {...gcpViewNav.getTabProps('estimator')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">B</span>
                Tune Workload &amp; Cost Table
              </span>
              <span className={`cx-subtab-meta tone-${gcpRiskTone}`}>
                ${gcpEstimate.totalMonthlyUsd.toFixed(2)}/mo
              </span>
            </button>
          </div>

          {gcpView === 'blueprint' && (
            <div
              id={`cx-gcp-panel-blueprint-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-gcp-subtab-blueprint-${uid}`}
              className="lx-section"
            >
              <div className="cx-svg-stage">
                <div className="lx-section-head">
                  <h3 className="lx-section-title">End-to-end architecture</h3>
                  <ul className="cx-legend" aria-label="Architecture legend">
                    {Object.values(LAYER_META).map((layer) => (
                      <li key={layer.title}>
                        <span
                          className="cx-swatch"
                          style={{ background: layer.color }}
                          aria-hidden="true"
                        />
                        {layer.title}
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="cx-svg-scroll-cue">
                  Scroll diagram or pick a service chip below to inspect quotas and traps.
                </p>

                <div
                  className="cx-svg-scroll"
                  tabIndex={0}
                  aria-label="Scrollable GCP architecture diagram"
                >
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
                        <path d="M0,1 L6,3.5 L0,6 Z" fill="var(--text-muted)" />
                      </marker>
                      <marker
                        id={gcpMarkerActive}
                        markerWidth="7"
                        markerHeight="7"
                        refX="6"
                        refY="3.5"
                        orient="auto"
                      >
                        <path d="M0,1 L6,3.5 L0,6 Z" fill="var(--sky)" />
                      </marker>
                    </defs>

                    {Object.values(LAYER_META).map((col) => (
                      <g key={col.title}>
                        <rect
                          x={col.x}
                          y={12}
                          width={200}
                          height={26}
                          rx={6}
                          fill="var(--bg-surface)"
                          stroke={col.color}
                          strokeOpacity={0.65}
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

                    {GCP_TOPOLOGY_EDGES.map((edge, idx) => {
                      const fromNode = gcpNodeById.get(edge.from);
                      const toNode = gcpNodeById.get(edge.to);
                      if (!fromNode || !toNode) return null;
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
                            stroke={isHighlighted ? 'var(--sky)' : 'var(--border-strong)'}
                            strokeWidth={isHighlighted ? 2.2 : 1.3}
                            strokeOpacity={isHighlighted ? 0.92 : 0.55}
                            markerEnd={`url(#${isHighlighted ? gcpMarkerActive : gcpMarkerMuted})`}
                          />
                          {isHighlighted && !prefersReducedMotion && (
                            <>
                              <path
                                d={d}
                                fill="none"
                                stroke="var(--sky)"
                                strokeWidth={2.2}
                                strokeOpacity={0.65}
                                className="svg-edge-active"
                              />
                              <circle r="3.6" fill="var(--sky)">
                                <animateMotion dur="2s" repeatCount="indefinite" path={d} />
                              </circle>
                            </>
                          )}
                        </g>
                      );
                    })}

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
                        ? 'var(--text-primary)'
                        : isSpending
                          ? 'var(--accent)'
                          : layerStyle.color;

                      return (
                        <g
                          key={node.id}
                          role="button"
                          tabIndex={0}
                          aria-label={`Inspect ${node.name}${isSpending ? ' (active spend)' : ''}`}
                          aria-pressed={isSelected}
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
                            fill={isSelected ? 'var(--bg-elevated)' : 'var(--bg-surface)'}
                            stroke={strokeColor}
                            strokeWidth={isSelected ? 2.4 : isSpending ? 1.9 : 1.3}
                            accent={isSelected || isSpending ? layerStyle.color : 'var(--border-strong)'}
                            isActive={true}
                          />

                          <circle
                            cx={boxX + 24}
                            cy={boxY + boxH / 2 + 2}
                            r={13}
                            fill="var(--bg-code)"
                            stroke={strokeColor}
                            strokeOpacity={0.8}
                            strokeWidth={1.1}
                          />
                          <ArchNodeGlyph
                            kind={shapeKind}
                            cx={boxX + 24}
                            cy={boxY + boxH / 2 + 2}
                            size={14}
                            color={isSelected ? 'var(--accent-text)' : layerStyle.color}
                          />

                          {isSpending && (
                            <circle
                              cx={boxX + boxW - 14}
                              cy={boxY + 14}
                              r={4}
                              fill="var(--accent)"
                            />
                          )}

                          <text
                            x={boxX + 44}
                            y={boxY + 32}
                            textAnchor="start"
                            fill="var(--text-primary)"
                            fontSize="11"
                            fontWeight="700"
                          >
                            {node.name.length > 20 ? `${node.name.slice(0, 18)}..` : node.name}
                          </text>
                          <text
                            x={boxX + 44}
                            y={boxY + 50}
                            textAnchor="start"
                            fill="var(--text-muted)"
                            fontSize="9.2"
                          >
                            {node.localEquivalent.length > 22
                              ? `${node.localEquivalent.slice(0, 20)}..`
                              : node.localEquivalent}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Quick keyboard & mobile-friendly service selector */}
                <div className="cx-chip-list" role="group" aria-label="Select GCP service to inspect">
                  {GCP_TOPOLOGY_NODES.map((node) => {
                    const isSpending = activeSpendServices.has(node.id);
                    return (
                      <button
                        key={`chip-${node.id}`}
                        type="button"
                        aria-pressed={selectedGcpNodeId === node.id}
                        className="lx-chip cx-pill"
                        onClick={() => setSelectedGcpNodeId(node.id)}
                      >
                        {isSpending && (
                          <span
                            className="cx-status-dot"
                            style={{ background: 'var(--accent)' }}
                            aria-hidden="true"
                          />
                        )}
                        {node.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="cx-inspector" aria-label="Selected GCP service details">
                <div className="cx-bar-between">
                  <strong className="lx-section-title">{selectedGcpNode.name}</strong>
                  <div className="cx-status-chips">
                    <span className="cx-tag-pill tone-info">{selectedGcpNode.pricingModel}</span>
                    <span className="cx-tag-pill">
                      Local: {selectedGcpNode.localEquivalent}
                    </span>
                  </div>
                </div>
                <p className="lx-lede">{selectedGcpNode.summary}</p>
                <div className="cx-note-grid">
                  <div className="cx-note-box tone-ok">
                    <strong>Always Free / Tier Note</strong>
                    <span>{selectedGcpNode.freeTierNote}</span>
                  </div>
                  <div className="cx-note-box tone-warn">
                    <strong>Credit Burn Trap ({isGdp10Mode ? '$10/mo GDP' : '$300 Trial'})</strong>
                    <span>{selectedGcpNode.creditTrap}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {gcpView === 'estimator' && (
            <div
              id={`cx-gcp-panel-estimator-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-gcp-subtab-estimator-${uid}`}
              className="lx-section"
            >
              <div className="cx-subtabs" role="tablist" aria-label="GCP cost tuning categories">
                <button
                  id={`cx-gcp-ctrl-tab-storage-${uid}`}
                  type="button"
                  role="tab"
                  aria-selected={gcpControlGroup === 'storage'}
                  aria-controls={`cx-gcp-ctrl-panel-storage-${uid}`}
                  className="cx-subtab"
                  onClick={() => setGcpControlGroup('storage')}
                  {...gcpControlNav.getTabProps('storage')}
                >
                  <span className="cx-subtab-main">Storage &amp; BigQuery</span>
                  <span className="cx-subtab-meta">${gcpGroupTotals.storage.toFixed(2)}</span>
                </button>
                <button
                  id={`cx-gcp-ctrl-tab-runtime-${uid}`}
                  type="button"
                  role="tab"
                  aria-selected={gcpControlGroup === 'runtime'}
                  aria-controls={`cx-gcp-ctrl-panel-runtime-${uid}`}
                  className="cx-subtab"
                  onClick={() => setGcpControlGroup('runtime')}
                  {...gcpControlNav.getTabProps('runtime')}
                >
                  <span className="cx-subtab-main">Dataflow, Run &amp; Traps</span>
                  <span className="cx-subtab-meta">${gcpGroupTotals.runtime.toFixed(2)}</span>
                </button>
                <button
                  id={`cx-gcp-ctrl-tab-compute-${uid}`}
                  type="button"
                  role="tab"
                  aria-selected={gcpControlGroup === 'compute'}
                  aria-controls={`cx-gcp-ctrl-panel-compute-${uid}`}
                  className="cx-subtab"
                  onClick={() => setGcpControlGroup('compute')}
                  {...gcpControlNav.getTabProps('compute')}
                >
                  <span className="cx-subtab-main">GKE, Cloud SQL &amp; Vertex</span>
                  <span className="cx-subtab-meta">${gcpGroupTotals.compute.toFixed(2)}</span>
                </button>
              </div>

              {gcpControlGroup === 'storage' && (
                <div
                  id={`cx-gcp-ctrl-panel-storage-${uid}`}
                  role="tabpanel"
                  aria-labelledby={`cx-gcp-ctrl-tab-storage-${uid}`}
                  className="cx-deck cx-deck-grid"
                >
                  <div className="cx-field-card">
                    <label className="lx-step-label" htmlFor={`gcp-bq-scan-${uid}`}>
                      BigQuery Monthly Scan
                      <output className="lx-value" htmlFor={`gcp-bq-scan-${uid}`}>
                        {gcpConfig.bqMonthlyScanTb} TB
                      </output>
                    </label>
                    <input
                      id={`gcp-bq-scan-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={25}
                      step={0.5}
                      value={gcpConfig.bqMonthlyScanTb}
                      onChange={(e) =>
                        setGcpConfig((prev) => ({
                          ...prev,
                          bqMonthlyScanTb: Number(e.target.value),
                        }))
                      }
                    />
                    <label className="ax-check" htmlFor={`gcp-bq-partition-${uid}`}>
                      <input
                        id={`gcp-bq-partition-${uid}`}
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
                  </div>

                  <div className="cx-field-card">
                    <label className="lx-step-label" htmlFor={`gcp-gcs-gb-${uid}`}>
                      GCS Storage
                      <output className="lx-value" htmlFor={`gcp-gcs-gb-${uid}`}>
                        {gcpConfig.gcsStorageGb} GB
                      </output>
                    </label>
                    <input
                      id={`gcp-gcs-gb-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={500}
                      step={5}
                      value={gcpConfig.gcsStorageGb}
                      onChange={(e) =>
                        setGcpConfig((prev) => ({ ...prev, gcsStorageGb: Number(e.target.value) }))
                      }
                    />
                    <label className="ax-check" htmlFor={`gcp-non-us-gcs-${uid}`}>
                      <input
                        id={`gcp-non-us-gcs-${uid}`}
                        type="checkbox"
                        checked={Boolean(gcpConfig.nonUsGcsRegion)}
                        onChange={(e) =>
                          setGcpConfig((prev) => ({ ...prev, nonUsGcsRegion: e.target.checked }))
                        }
                      />
                      Non-US GCS Region (forfeits 5 GB US Always Free)
                    </label>
                    <label className="lx-step-label" htmlFor={`gcp-ar-gb-${uid}`}>
                      Artifact Registry (0.5 GB free)
                      <output className="lx-value" htmlFor={`gcp-ar-gb-${uid}`}>
                        {gcpConfig.artifactRegistryGb ?? 0} GB
                      </output>
                    </label>
                    <input
                      id={`gcp-ar-gb-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={20}
                      step={0.5}
                      value={gcpConfig.artifactRegistryGb ?? 0}
                      onChange={(e) =>
                        setGcpConfig((prev) => ({
                          ...prev,
                          artifactRegistryGb: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                </div>
              )}

              {gcpControlGroup === 'runtime' && (
                <div
                  id={`cx-gcp-ctrl-panel-runtime-${uid}`}
                  role="tabpanel"
                  aria-labelledby={`cx-gcp-ctrl-tab-runtime-${uid}`}
                  className="cx-deck cx-deck-grid"
                >
                  <div className="cx-field-card">
                    <label className="lx-step-label" htmlFor={`gcp-df-hours-${uid}`}>
                      Dataflow Hours / Day ({gcpConfig.dataflowWorkers} workers)
                      <output className="lx-value" htmlFor={`gcp-df-hours-${uid}`}>
                        {gcpConfig.dataflowStreamingHoursPerDay}h
                      </output>
                    </label>
                    <input
                      id={`gcp-df-hours-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={24}
                      value={gcpConfig.dataflowStreamingHoursPerDay}
                      onChange={(e) => {
                        const hrs = Number(e.target.value);
                        setGcpConfig((prev) => ({
                          ...prev,
                          dataflowStreamingHoursPerDay: hrs,
                          dataflowWorkers:
                            hrs > 0 && prev.dataflowWorkers === 0 ? 2 : prev.dataflowWorkers,
                        }));
                      }}
                    />
                    <label className="lx-step-label" htmlFor={`gcp-cr-min-${uid}`}>
                      Cloud Run min-instances
                      <output className="lx-value" htmlFor={`gcp-cr-min-${uid}`}>
                        {gcpConfig.cloudRunMinInstances}
                      </output>
                    </label>
                    <input
                      id={`gcp-cr-min-${uid}`}
                      className="lx-range"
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

                  <div className="cx-field-card">
                    <span className="ax-field-label">Always-On Cost Traps</span>
                    <label className="ax-check" htmlFor={`gcp-composer-enabled-${uid}`}>
                      <input
                        id={`gcp-composer-enabled-${uid}`}
                        type="checkbox"
                        checked={gcpConfig.composerEnabled}
                        onChange={(e) =>
                          setGcpConfig((prev) => ({ ...prev, composerEnabled: e.target.checked }))
                        }
                      />
                      Enable Cloud Composer (~$265/mo baseline)
                    </label>
                    <label className="ax-check" htmlFor={`gcp-lb-enabled-${uid}`}>
                      <input
                        id={`gcp-lb-enabled-${uid}`}
                        type="checkbox"
                        checked={Boolean(gcpConfig.loadBalancerEnabled)}
                        onChange={(e) =>
                          setGcpConfig((prev) => ({
                            ...prev,
                            loadBalancerEnabled: e.target.checked,
                          }))
                        }
                      />
                      Global HTTP(S) Load Balancer (+$18/mo trap)
                    </label>
                    <label className="ax-check" htmlFor={`gcp-nat-enabled-${uid}`}>
                      <input
                        id={`gcp-nat-enabled-${uid}`}
                        type="checkbox"
                        checked={Boolean(gcpConfig.vpcConnectorOrNatEnabled)}
                        onChange={(e) =>
                          setGcpConfig((prev) => ({
                            ...prev,
                            vpcConnectorOrNatEnabled: e.target.checked,
                          }))
                        }
                      />
                      VPC Connector / Cloud NAT (+$15/mo trap)
                    </label>
                  </div>
                </div>
              )}

              {gcpControlGroup === 'compute' && (
                <div
                  id={`cx-gcp-ctrl-panel-compute-${uid}`}
                  role="tabpanel"
                  aria-labelledby={`cx-gcp-ctrl-tab-compute-${uid}`}
                  className="cx-deck cx-deck-grid"
                >
                  <div className="cx-field-card">
                    <label className="ax-field-label" htmlFor={`gcp-gke-mode-${uid}`}>
                      GKE Mode
                    </label>
                    <select
                      id={`gcp-gke-mode-${uid}`}
                      className="select"
                      value={gcpConfig.gkeMode}
                      onChange={(e) => {
                        const mode = e.target.value as GcpWorkloadConfig['gkeMode'];
                        setGcpConfig((prev) => ({
                          ...prev,
                          gkeMode: mode,
                          gkeNodes: mode !== 'none' && prev.gkeNodes === 0 ? 2 : prev.gkeNodes,
                          gkeMonthlyHours:
                            mode === 'none'
                              ? 0
                              : prev.gkeMonthlyHours !== undefined
                                ? prev.gkeMonthlyHours
                                : prev.gkeHoursPerDay === 0
                                  ? 2
                                  : undefined,
                        }));
                      }}
                    >
                      <option value="none">None (use Cloud Run)</option>
                      <option value="autopilot">GKE Autopilot</option>
                      <option value="standard">GKE Standard</option>
                    </select>
                    <label className="lx-step-label" htmlFor={`gcp-gke-monthly-hrs-${uid}`}>
                      {effectiveGkeMonthlyHours > 40
                        ? `Always-On GKE (${gcpConfig.gkeHoursPerDay}h/day)`
                        : 'Ephemeral GKE Burst Hours/Mo'}
                      <output className="lx-value" htmlFor={`gcp-gke-monthly-hrs-${uid}`}>
                        {effectiveGkeMonthlyHours}h/mo
                      </output>
                    </label>
                    <input
                      id={`gcp-gke-monthly-hrs-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={40}
                      step={1}
                      value={Math.min(40, effectiveGkeMonthlyHours)}
                      onChange={(e) => {
                        const hrs = Number(e.target.value);
                        setGcpConfig((prev) => ({
                          ...prev,
                          gkeMonthlyHours: hrs,
                          gkeHoursPerDay: 0,
                          gkeMode: hrs > 0 && prev.gkeMode === 'none' ? 'autopilot' : prev.gkeMode,
                          gkeNodes: hrs > 0 && prev.gkeNodes === 0 ? 2 : prev.gkeNodes,
                        }));
                      }}
                    />
                    <label className="lx-step-label" htmlFor={`gcp-sql-hours-${uid}`}>
                      Cloud SQL (db-f1-micro) Hours/Mo
                      <output className="lx-value" htmlFor={`gcp-sql-hours-${uid}`}>
                        {gcpConfig.cloudSqlHoursPerMonth ?? 0}h
                      </output>
                    </label>
                    <input
                      id={`gcp-sql-hours-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={720}
                      step={2}
                      value={gcpConfig.cloudSqlHoursPerMonth ?? 0}
                      onChange={(e) =>
                        setGcpConfig((prev) => ({
                          ...prev,
                          cloudSqlHoursPerMonth: Number(e.target.value),
                        }))
                      }
                    />
                  </div>

                  <div className="cx-field-card">
                    <label className="lx-step-label" htmlFor={`gcp-vtx-ep-${uid}`}>
                      Vertex Endpoint L4 Hours/Day
                      <output className="lx-value" htmlFor={`gcp-vtx-ep-${uid}`}>
                        {gcpConfig.vertexEndpointGpuHoursPerDay}h
                      </output>
                    </label>
                    <input
                      id={`gcp-vtx-ep-${uid}`}
                      className="lx-range"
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
                    <label className="lx-step-label" htmlFor={`gcp-vtx-fs-${uid}`}>
                      Vertex Online Feature Store GB
                      <output className="lx-value" htmlFor={`gcp-vtx-fs-${uid}`}>
                        {gcpConfig.vertexFeatureStoreGb} GB
                      </output>
                    </label>
                    <input
                      id={`gcp-vtx-fs-${uid}`}
                      className="lx-range"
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
              )}

              <div className="cx-note-grid">
                {gcpEstimate.warnings.length > 0 && (
                  <div className="cx-note-box tone-err">
                    <strong>Credit Burn Warnings</strong>
                    <ul className="ax-bullets">
                      {gcpEstimate.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div
                  className="cx-note-box tone-ok"
                  style={gcpEstimate.warnings.length === 0 ? { gridColumn: '1 / -1' } : undefined}
                >
                  <strong>Recommended Optimizations</strong>
                  <ul className="ax-bullets">
                    {gcpEstimate.optimizations.map((opt, idx) => (
                      <li key={idx}>{opt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <details className="ax-disclosure" open>
                <summary>
                  <span className="ax-disclosure-title">Service Cost Breakdown</span>
                  <span className="ax-disclosure-meta">
                    {gcpEstimate.breakdown.length} line items
                  </span>
                </summary>
                <div className="ax-disclosure-body">
                  <div className="table-scroll">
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
              </details>
            </div>
          )}

          <div className="lx-complete">
            <p>
              Found the idle cost traps and sized a workload within your{' '}
              {isGdp10Mode ? '$8.00 safe cap' : '$300 trial'}?
            </p>
            <button
              type="button"
              className={`lx-btn ${isDone('gcp-cloud-blueprint') ? 'lx-btn-done' : 'lx-btn-go'}`}
              onClick={() => onCompleteActivity('gcp-cloud-blueprint')}
            >
              {isDone('gcp-cloud-blueprint') ? (
                <>
                  <CheckIcon size={14} /> GCP blueprint complete
                </>
              ) : (
                'Mark GCP blueprint complete'
              )}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: VPC, K8S NETWORKPOLICY, IAM WIF TRACER & MULTI-CLOUD COST
         ==================================================================== */}
      {tab === 'net-iam' && (
        <div
          id="git-cloud-panel-net-iam"
          role="tabpanel"
          aria-labelledby="git-cloud-tab-net-iam"
          className="panel lx cx-lab"
        >
          <div className="lx-head">
            <h2 className="lx-title">VPC, IAM WIF trace &amp; multi-cloud cost</h2>
            <p className="lx-lede">
              Trace pod egress across Alias IP CIDRs, default-deny CoreDNS/TLS policies, and GitHub
              OIDC WIF CEL rules, or compare your workload spend across GCP, AWS, and Azure.
            </p>
          </div>

          <div className="cx-subtabs" role="tablist" aria-label="Network and multi-cloud tools">
            <button
              id={`cx-net-subtab-trace-${uid}`}
              type="button"
              role="tab"
              aria-selected={netIamView === 'trace'}
              aria-controls={`cx-net-panel-trace-${uid}`}
              className="cx-subtab"
              onClick={() => setNetIamView('trace')}
              {...netIamViewNav.getTabProps('trace')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">1</span>
                VPC &amp; IAM WIF Trace
              </span>
              <span
                className={`cx-subtab-meta ${netIamTrace.overallAllowed ? 'tone-ok' : 'tone-err'}`}
              >
                {netIamTrace.overallAllowed ? 'ALLOW' : 'DROP'}
              </span>
            </button>
            <button
              id={`cx-net-subtab-multi-${uid}`}
              type="button"
              role="tab"
              aria-selected={netIamView === 'multi-cloud'}
              aria-controls={`cx-net-panel-multi-${uid}`}
              className="cx-subtab"
              onClick={() => setNetIamView('multi-cloud')}
              {...netIamViewNav.getTabProps('multi-cloud')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">2</span>
                Multi-Cloud Cost Crosswalk
              </span>
              <span className="cx-subtab-meta tone-ok">
                Best: {multiCloud.cheapestProvider}
              </span>
            </button>
          </div>

          {netIamView === 'trace' && (
            <div
              id={`cx-net-panel-trace-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-net-subtab-trace-${uid}`}
              className="lx-section"
            >
              <div className="lx-control">
                <span className="lx-step-label" id={`net-presets-${uid}`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Scenario presets &amp;
                  OIDC token tests
                </span>
                <div className="cx-chip-list" role="group" aria-labelledby={`net-presets-${uid}`}>
                  {CLOUD_NETWORK_IAM_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={netIamPresetId === preset.id}
                      className="lx-chip cx-pill"
                      onClick={() => handleLoadNetIamPreset(preset.id)}
                    >
                      {preset.title}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="lx-chip cx-pill"
                    onClick={() => {
                      setNetIamInput((prev) => ({
                        ...prev,
                        tokenRepo: 'fork-attacker/beelzebub-prod',
                        tokenRef: 'refs/heads/main',
                      }));
                      setNetPolicyGroup('wif');
                    }}
                  >
                    Simulate Untrusted Fork OIDC Token
                  </button>
                  <button
                    type="button"
                    className="lx-chip cx-pill"
                    onClick={() =>
                      setNetIamInput((prev) => ({
                        ...prev,
                        tokenRepo: prev.expectedRepo,
                        tokenRef: prev.expectedRef,
                      }))
                    }
                  >
                    Restore Expected Token
                  </button>
                </div>
              </div>

              <section
                className={`lx-verdict ${netIamTrace.overallAllowed ? 'tone-ok' : 'tone-err'}`}
                aria-live="polite"
              >
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    {netIamTrace.overallAllowed ? 'PATH ALLOW' : 'PATH DROP'}
                  </p>
                  <p className="lx-verdict-body">
                    {netIamTrace.overallAllowed
                      ? 'Pod egress, DNS resolution, Google API transport, and OIDC STS federation all pass.'
                      : 'At least one network or identity hop dropped the request. Click a failing hop below to inspect its layer.'}
                  </p>
                </div>
                <dl className="lx-stats">
                  <div className={`lx-stat ${!netIamTrace.dnsReachable ? 'is-bad' : ''}`}>
                    <dt>CoreDNS UDP/53</dt>
                    <dd>{netIamTrace.dnsReachable ? 'REACHABLE' : 'BLOCKED'}</dd>
                  </div>
                  <div className={`lx-stat ${!netIamTrace.tokenAccepted ? 'is-bad' : ''}`}>
                    <dt>OIDC STS</dt>
                    <dd>{netIamTrace.tokenAccepted ? 'ACCEPTED' : 'REJECTED'}</dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Gateway Idle Fee</dt>
                    <dd>${netIamTrace.estimatedNetworkIdleUsd.toFixed(2)}/mo</dd>
                  </div>
                </dl>
              </section>

              <section className="lx-section" aria-labelledby={`net-hops-title-${uid}`}>
                <div className="lx-section-head">
                  <h3 className="lx-section-title" id={`net-hops-title-${uid}`}>
                    Hop-by-hop packet &amp; identity trace
                  </h3>
                  <span className="lx-hint">Click any hop to jump to its config controls.</span>
                </div>
                <div className="cx-hop-rail">
                  {netIamTrace.hops.map((hop, idx) => {
                    const tone =
                      hop.status === 'pass' ? 'ok' : hop.status === 'warn' ? 'warn' : 'err';
                    const targetGrp = mapHopToPolicyGroup(hop.hopId);
                    return (
                      <button
                        key={hop.hopId}
                        type="button"
                        className={`cx-hop-card tone-${tone}`}
                        aria-pressed={netPolicyGroup === targetGrp}
                        onClick={() => setNetPolicyGroup(targetGrp)}
                      >
                        <div className="cx-hop-head">
                          <span className="cx-step-dot" aria-hidden="true">
                            {idx + 1}
                          </span>
                          <span className={`cx-tag-pill tone-${tone}`}>
                            {hop.status === 'pass'
                              ? 'ALLOW'
                              : hop.status === 'warn'
                                ? 'WARN'
                                : 'DROP'}
                          </span>
                        </div>
                        <span className="cx-hop-title">{hop.title}</span>
                        <span className="cx-hop-detail">{hop.detail}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {(netIamTrace.warnings.length > 0 || netIamTrace.remediations.length > 0) && (
                <div className="cx-note-grid">
                  {netIamTrace.warnings.length > 0 && (
                    <div
                      className="cx-note-box tone-warn"
                      style={
                        netIamTrace.remediations.length === 0 ? { gridColumn: '1 / -1' } : undefined
                      }
                    >
                      <strong>Network &amp; FinOps Warnings</strong>
                      <ul className="ax-bullets">
                        {netIamTrace.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {netIamTrace.remediations.length > 0 && (
                    <div
                      className="cx-note-box tone-err"
                      style={
                        netIamTrace.warnings.length === 0 ? { gridColumn: '1 / -1' } : undefined
                      }
                    >
                      <strong>Required Remediations</strong>
                      <ul className="ax-bullets">
                        {netIamTrace.remediations.map((rem, idx) => (
                          <li key={idx}>{rem}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <section className="lx-section" aria-labelledby={`net-policy-heading-${uid}`}>
                <span className="lx-step-label" id={`net-policy-heading-${uid}`}>
                  <span className="lx-step-num" aria-hidden="true">2</span> Edit policy &amp; CIDR
                  layers
                </span>
                <div className="cx-subtabs" role="tablist" aria-label="Network and IAM layers">
                  {[
                    { id: 'vpc' as const, label: 'VPC & Alias CIDRs', tone: netPolicyStatus.vpc },
                    {
                      id: 'egress' as const,
                      label: 'K8s Egress & Google APIs',
                      tone: netPolicyStatus.egress,
                    },
                    { id: 'wif' as const, label: 'GitHub OIDC WIF', tone: netPolicyStatus.wif },
                  ].map((layer) => (
                    <button
                      key={layer.id}
                      id={`cx-net-layer-tab-${layer.id}-${uid}`}
                      type="button"
                      role="tab"
                      aria-selected={netPolicyGroup === layer.id}
                      aria-controls={`cx-net-layer-panel-${layer.id}-${uid}`}
                      className="cx-subtab"
                      onClick={() => setNetPolicyGroup(layer.id)}
                      {...netPolicyNav.getTabProps(layer.id)}
                    >
                      <span className="cx-subtab-main">
                        <span className={`cx-status-dot tone-${layer.tone}`} aria-hidden="true" />
                        {layer.label}
                      </span>
                      <span className={`cx-subtab-meta tone-${layer.tone}`}>
                        {layer.tone === 'ok' ? 'OK' : layer.tone === 'warn' ? 'WARN' : 'DROP'}
                      </span>
                    </button>
                  ))}
                </div>

                {netPolicyGroup === 'vpc' && (
                  <div
                    id={`cx-net-layer-panel-vpc-${uid}`}
                    role="tabpanel"
                    aria-labelledby={`cx-net-layer-tab-vpc-${uid}`}
                    className="cx-deck cx-deck-grid"
                  >
                    <div className="cx-field-card">
                      <label className="ax-field-label" htmlFor={`net-vpc-cidr-${uid}`}>
                        VPC Primary Subnet CIDR
                      </label>
                      <input
                        id={`net-vpc-cidr-${uid}`}
                        className="input mono ax-input"
                        value={netIamInput.vpcPrimaryCidr}
                        onChange={(e) =>
                          setNetIamInput((prev) => ({ ...prev, vpcPrimaryCidr: e.target.value }))
                        }
                      />
                    </div>
                    <div className="cx-field-card">
                      <label className="ax-field-label" htmlFor={`net-pod-cidr-${uid}`}>
                        GKE Pod Secondary CIDR
                      </label>
                      <input
                        id={`net-pod-cidr-${uid}`}
                        className="input mono ax-input"
                        value={netIamInput.gkePodCidr}
                        onChange={(e) =>
                          setNetIamInput((prev) => ({ ...prev, gkePodCidr: e.target.value }))
                        }
                      />
                    </div>
                    <div className="cx-field-card" style={{ gridColumn: '1 / -1' }}>
                      <label className="ax-field-label" htmlFor={`net-svc-cidr-${uid}`}>
                        GKE Service Secondary CIDR
                      </label>
                      <input
                        id={`net-svc-cidr-${uid}`}
                        className="input mono ax-input"
                        value={netIamInput.gkeServiceCidr}
                        onChange={(e) =>
                          setNetIamInput((prev) => ({ ...prev, gkeServiceCidr: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                )}

                {netPolicyGroup === 'egress' && (
                  <div
                    id={`cx-net-layer-panel-egress-${uid}`}
                    role="tabpanel"
                    aria-labelledby={`cx-net-layer-tab-egress-${uid}`}
                    className="cx-deck cx-deck-grid"
                  >
                    <div className="cx-field-card">
                      <span className="ax-field-label">K8s NetworkPolicy Rules</span>
                      <label className="ax-check" htmlFor={`net-default-deny-${uid}`}>
                        <input
                          id={`net-default-deny-${uid}`}
                          type="checkbox"
                          checked={netIamInput.k8sDefaultDenyEgress}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({
                              ...prev,
                              k8sDefaultDenyEgress: e.target.checked,
                            }))
                          }
                        />
                        Default-Deny Egress NetworkPolicy
                      </label>
                      <label className="ax-check" htmlFor={`net-coredns-53-${uid}`}>
                        <input
                          id={`net-coredns-53-${uid}`}
                          type="checkbox"
                          checked={netIamInput.allowCoreDnsUdp53}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({
                              ...prev,
                              allowCoreDnsUdp53: e.target.checked,
                            }))
                          }
                        />
                        Allow CoreDNS / kube-dns (UDP/TCP 53)
                      </label>
                      <label className="ax-check" htmlFor={`net-https-443-${uid}`}>
                        <input
                          id={`net-https-443-${uid}`}
                          type="checkbox"
                          checked={netIamInput.allowHttps443Egress}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({
                              ...prev,
                              allowHttps443Egress: e.target.checked,
                            }))
                          }
                        />
                        Allow Outbound TLS (TCP 443)
                      </label>
                    </div>

                    <div className="cx-field-card">
                      <label className="ax-field-label" htmlFor={`net-api-egress-${uid}`}>
                        Google API Egress Mode
                      </label>
                      <select
                        id={`net-api-egress-${uid}`}
                        className="select ax-input"
                        value={netIamInput.googleApiEgressMode}
                        onChange={(e) =>
                          setNetIamInput((prev) => ({
                            ...prev,
                            googleApiEgressMode: e.target.value as GoogleApiEgressMode,
                          }))
                        }
                      >
                        <option value="private-google-access">
                          Private Google Access ($0/mo)
                        </option>
                        <option value="private-service-connect">
                          Private Service Connect (~$7/mo)
                        </option>
                        <option value="cloud-nat">Cloud NAT Gateway (~$15/mo trap)</option>
                        <option value="public-internet">Public Internet Egress</option>
                      </select>
                      <p className="lx-hint">
                        Private Google Access routes <code>*.googleapis.com</code> internally at
                        $0/mo idle cost instead of paying for Cloud NAT.
                      </p>
                    </div>
                  </div>
                )}

                {netPolicyGroup === 'wif' && (
                  <div
                    id={`cx-net-layer-panel-wif-${uid}`}
                    role="tabpanel"
                    aria-labelledby={`cx-net-layer-tab-wif-${uid}`}
                    className="cx-deck cx-deck-grid"
                  >
                    <div className="cx-field-card">
                      <label className="ax-field-label" htmlFor={`net-iam-mode-${uid}`}>
                        CI/CD IAM Auth Mode
                      </label>
                      <select
                        id={`net-iam-mode-${uid}`}
                        className="select ax-input"
                        value={netIamInput.iamAuthMode}
                        onChange={(e) =>
                          setNetIamInput((prev) => ({
                            ...prev,
                            iamAuthMode: e.target.value as IamAuthMode,
                          }))
                        }
                      >
                        <option value="github-oidc-wif">
                          GitHub OIDC Workload Identity Federation
                        </option>
                        <option value="static-sa-json-key">
                          Static SA JSON Key (Legacy Anti-Pattern)
                        </option>
                      </select>
                      <label className="ax-field-label" htmlFor={`net-expected-repo-${uid}`}>
                        Expected Repo vs Incoming Token Repo
                      </label>
                      <div className="cx-cmd-row">
                        <input
                          id={`net-expected-repo-${uid}`}
                          aria-label="Expected repository"
                          className="input mono"
                          value={netIamInput.expectedRepo}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({ ...prev, expectedRepo: e.target.value }))
                          }
                        />
                        <input
                          id={`net-token-repo-${uid}`}
                          aria-label="Incoming OIDC token repository"
                          className="input mono"
                          value={netIamInput.tokenRepo}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({ ...prev, tokenRepo: e.target.value }))
                          }
                        />
                      </div>
                    </div>

                    <div className="cx-field-card">
                      <label className="ax-field-label" htmlFor={`net-expected-ref-${uid}`}>
                        Expected Branch Ref vs Incoming Token Ref
                      </label>
                      <div className="cx-cmd-row">
                        <input
                          id={`net-expected-ref-${uid}`}
                          aria-label="Expected branch ref"
                          className="input mono"
                          value={netIamInput.expectedRef ?? ''}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({ ...prev, expectedRef: e.target.value }))
                          }
                        />
                        <input
                          id={`net-token-ref-${uid}`}
                          aria-label="Incoming OIDC token ref"
                          className="input mono"
                          value={netIamInput.tokenRef ?? ''}
                          onChange={(e) =>
                            setNetIamInput((prev) => ({ ...prev, tokenRef: e.target.value }))
                          }
                        />
                      </div>
                      <label className="ax-field-label" htmlFor={`net-wif-cond-${uid}`}>
                        WIF Provider CEL <code>attribute_condition</code>
                      </label>
                      <input
                        id={`net-wif-cond-${uid}`}
                        className="input mono ax-input"
                        value={netIamInput.wifAttributeCondition}
                        placeholder="assertion.repository == 'acme/beelzebub-prod' && assertion.ref == 'refs/heads/main'"
                        onChange={(e) =>
                          setNetIamInput((prev) => ({
                            ...prev,
                            wifAttributeCondition: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {netIamView === 'multi-cloud' && (
            <div
              id={`cx-net-panel-multi-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-net-subtab-multi-${uid}`}
              className="lx-section"
            >
              <div className="lx-control">
                <span className="lx-step-label" id={`mc-presets-${uid}`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Workload preset (synced
                  with GCP Estimator)
                </span>
                <div className="cx-chip-list" role="group" aria-labelledby={`mc-presets-${uid}`}>
                  {GCP_WORKLOAD_PRESETS.map((preset) => (
                    <button
                      key={`mc-${preset.id}`}
                      type="button"
                      aria-pressed={gcpPresetId === preset.id}
                      className="lx-chip cx-pill"
                      onClick={() => handleLoadGcpPreset(preset.id)}
                    >
                      {preset.title}
                    </button>
                  ))}
                </div>
              </div>

              <section className="cx-provider-bars" aria-label="Provider monthly spend comparison">
                <div className="lx-section-head">
                  <h3 className="lx-section-title">Monthly spend by cloud provider</h3>
                  <span className="cx-tag-pill tone-ok">
                    Lowest spend: {multiCloud.cheapestProvider}
                  </span>
                </div>

                {[
                  { name: 'GCP' as const, usd: multiCloud.gcpTotalUsd, color: 'var(--cx-lane-0)' },
                  { name: 'AWS' as const, usd: multiCloud.awsTotalUsd, color: 'var(--cx-lane-1)' },
                  {
                    name: 'Azure' as const,
                    usd: multiCloud.azureTotalUsd,
                    color: 'var(--cx-lane-3)',
                  },
                ].map((provider) => {
                  const isCheapest = multiCloud.cheapestProvider === provider.name;
                  const widthPct =
                    provider.usd <= 0 ? 0 : Math.max(3, (provider.usd / multiCloudMax) * 100);
                  return (
                    <div key={provider.name} className="cx-provider-row">
                      <span className="cx-provider-name">
                        {provider.name}
                        {isCheapest && <CheckIcon size={13} />}
                      </span>
                      <div className="cx-provider-track" aria-hidden="true">
                        <span
                          className="cx-provider-fill"
                          style={{
                            width: `${widthPct}%`,
                            background: isCheapest ? 'var(--ok)' : provider.color,
                          }}
                        />
                      </div>
                      <span className="cx-provider-val">${provider.usd.toFixed(2)}/mo</span>
                    </div>
                  );
                })}
              </section>

              <div className="cx-note-box tone-ok">
                <strong>Multi-Cloud FinOps Takeaways</strong>
                <ul className="ax-bullets">
                  {multiCloud.takeaways.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <details className="ax-disclosure" open>
                <summary>
                  <span className="ax-disclosure-title">Domain-by-Domain Service Crosswalk</span>
                  <span className="ax-disclosure-meta">{multiCloud.rows.length} domains</span>
                </summary>
                <div className="ax-disclosure-body">
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Domain</th>
                          <th>GCP Service</th>
                          <th>GCP $/mo</th>
                          <th>AWS Equivalent</th>
                          <th>AWS $/mo</th>
                          <th>Azure Equivalent</th>
                          <th>Azure $/mo</th>
                          <th>FinOps Note</th>
                        </tr>
                      </thead>
                      <tbody>
                        {multiCloud.rows.map((row) => (
                          <tr key={row.domain}>
                            <td>
                              <strong>{row.domain}</strong>
                            </td>
                            <td>{row.gcpService}</td>
                            <td className="mono">${row.gcpUsd.toFixed(2)}</td>
                            <td>{row.awsService}</td>
                            <td className="mono">${row.awsUsd.toFixed(2)}</td>
                            <td>{row.azureService}</td>
                            <td className="mono">${row.azureUsd.toFixed(2)}</td>
                            <td>{row.note}</td>
                          </tr>
                        ))}
                        <tr>
                          <td>
                            <strong>Total</strong>
                          </td>
                          <td />
                          <td className="mono">
                            <strong>${multiCloud.gcpTotalUsd.toFixed(2)}</strong>
                          </td>
                          <td />
                          <td className="mono">
                            <strong>${multiCloud.awsTotalUsd.toFixed(2)}</strong>
                          </td>
                          <td />
                          <td className="mono">
                            <strong>${multiCloud.azureTotalUsd.toFixed(2)}</strong>
                          </td>
                          <td>
                            <strong>Cheapest: {multiCloud.cheapestProvider}</strong>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            </div>
          )}

          <div className="lx-complete">
            <p>
              Traced a blocked CoreDNS/WIF path back to ALLOW and compared provider costs? Mark this
              lab complete.
            </p>
            <button
              type="button"
              className={`lx-btn ${isDone('gcp-net-iam') ? 'lx-btn-done' : 'lx-btn-go'}`}
              onClick={() => onCompleteActivity('gcp-net-iam')}
            >
              {isDone('gcp-net-iam') ? (
                <>
                  <CheckIcon size={14} /> Network &amp; IAM complete
                </>
              ) : (
                'Mark Network & IAM complete'
              )}
            </button>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 4: DATA PRIVACY LAWS, RESIDENCY, BREACH TRIAGE, DSAR & PII SCRUBBER
         ==================================================================== */}
      {tab === 'privacy' && (
        <div
          id="git-cloud-panel-privacy"
          role="tabpanel"
          aria-labelledby="git-cloud-tab-privacy"
          className="panel lx cx-lab"
        >
          <div className="lx-head">
            <h2 className="lx-title">Privacy laws, residency &amp; erasure</h2>
            <p className="lx-lede">
              Switch between four focused privacy engineering tools covering Indonesia UU PDP + PP
              33/2026 (eff. Jan 16, 2027), Malaysia PDPA 2024, EU GDPR, Singapore PDPA, CCPA/CPRA,
              HIPAA, and the EU AI Act.
            </p>
          </div>

          <div className="cx-subtabs" role="tablist" aria-label="Privacy engineering tools">
            <button
              id={`cx-priv-subtab-jurisdictions-${uid}`}
              type="button"
              role="tab"
              aria-selected={privacyTool === 'jurisdictions'}
              aria-controls={`cx-priv-panel-jurisdictions-${uid}`}
              className="cx-subtab"
              onClick={() => setPrivacyTool('jurisdictions')}
              {...privacyToolNav.getTabProps('jurisdictions')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">A</span>
                Jurisdictions
              </span>
              <span className="cx-subtab-meta">{PRIVACY_JURISDICTIONS.length} laws</span>
            </button>

            <button
              id={`cx-priv-subtab-residency-${uid}`}
              type="button"
              role="tab"
              aria-selected={privacyTool === 'residency'}
              aria-controls={`cx-priv-panel-residency-${uid}`}
              className="cx-subtab"
              onClick={() => setPrivacyTool('residency')}
              {...privacyToolNav.getTabProps('residency')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">B</span>
                Cross-Border
              </span>
              <span className={`cx-subtab-meta tone-${transferTone}`}>
                {transferVerdict.status.toUpperCase()}
              </span>
            </button>

            <button
              id={`cx-priv-subtab-breach-${uid}`}
              type="button"
              role="tab"
              aria-selected={privacyTool === 'breach'}
              aria-controls={`cx-priv-panel-breach-${uid}`}
              className="cx-subtab"
              onClick={() => setPrivacyTool('breach')}
              {...privacyToolNav.getTabProps('breach')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">C</span>
                72h Breach Triage
              </span>
              <span className={`cx-subtab-meta tone-${breachOverallTone}`}>
                {breachReport.tightestDeadlineHours !== null
                  ? `${breachReport.tightestDeadlineHours}h SLA`
                  : formatBreachUrgencyLabel(breachReport.overallUrgency)}
              </span>
            </button>

            <button
              id={`cx-priv-subtab-dsar-${uid}`}
              type="button"
              role="tab"
              aria-selected={privacyTool === 'dsar'}
              aria-controls={`cx-priv-panel-dsar-${uid}`}
              className="cx-subtab"
              onClick={() => setPrivacyTool('dsar')}
              {...privacyToolNav.getTabProps('dsar')}
            >
              <span className="cx-subtab-main">
                <span className="cx-step-dot" aria-hidden="true">D</span>
                DSAR &amp; Scrubber
              </span>
              <span
                className={`cx-subtab-meta ${erasureResult.overallCompliant ? 'tone-ok' : 'tone-err'}`}
              >
                {erasureResult.overallCompliant ? 'PASS' : 'LEAK'}
              </span>
            </button>
          </div>

          {/* Tool A: Jurisdiction Reference Matrix & Controls Spotlight */}
          {privacyTool === 'jurisdictions' && (
            <div
              id={`cx-priv-panel-jurisdictions-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-priv-subtab-jurisdictions-${uid}`}
              className="lx-section"
            >
              <div className="lx-control">
                <span className="lx-step-label" id={`priv-juris-select-${uid}`}>
                  <span className="lx-step-num" aria-hidden="true">1</span> Select a legal framework
                  to inspect engineering controls
                </span>
                <div
                  className="cx-chip-list"
                  role="group"
                  aria-labelledby={`priv-juris-select-${uid}`}
                >
                  {PRIVACY_JURISDICTIONS.map((item) => (
                    <button
                      key={`detail-${item.id}`}
                      type="button"
                      aria-pressed={selectedJurisdiction.id === item.id}
                      className="lx-chip cx-pill"
                      onClick={() => setSelectedJurisdictionId(item.id)}
                    >
                      {item.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cx-inspector" aria-live="polite">
                <div className="cx-bar-between">
                  <div>
                    <strong className="lx-section-title">{selectedJurisdiction.name}</strong>
                    <p className="lx-hint">
                      {selectedJurisdiction.region} {'\u00b7'} {selectedJurisdiction.effectiveNote}
                    </p>
                  </div>
                  <div className="cx-status-chips">
                    <span className="cx-tag-pill tone-info">{selectedJurisdiction.regulator}</span>
                    <span className="cx-tag-pill tone-warn">
                      Breach SLA:{' '}
                      {selectedJurisdiction.breachNotifyRegulatorHours !== null
                        ? `${selectedJurisdiction.breachNotifyRegulatorHours}h`
                        : 'No fixed h'}
                    </span>
                  </div>
                </div>

                <dl className="cx-facts-grid">
                  <div className="cx-fact-item">
                    <dt>Subject Notification</dt>
                    <dd>{selectedJurisdiction.breachNotifySubjectRule}</dd>
                  </div>
                  <div className="cx-fact-item">
                    <dt>DPO Requirement</dt>
                    <dd>{selectedJurisdiction.dpoRequirement}</dd>
                  </div>
                  <div className="cx-fact-item">
                    <dt>Cross-Border Transfer Rule</dt>
                    <dd>{selectedJurisdiction.crossBorderRule}</dd>
                  </div>
                  <div className="cx-fact-item">
                    <dt>Max Statutory Penalty</dt>
                    <dd>{selectedJurisdiction.maxPenaltySummary}</dd>
                  </div>
                  <div className="cx-fact-item">
                    <dt>AI &amp; Automated Profiling</dt>
                    <dd>{selectedJurisdiction.aiProfilingRule}</dd>
                  </div>
                  <div className="cx-fact-item">
                    <dt>Sensitive Data Examples</dt>
                    <dd>{selectedJurisdiction.sensitiveDataExamples.join(', ')}</dd>
                  </div>
                </dl>

                <div className="cx-note-box tone-ok">
                  <strong>Key Engineering Controls</strong>
                  <ul className="ax-bullets">
                    {selectedJurisdiction.keyEngineeringControls.map((ctrl, idx) => (
                      <li key={idx}>{ctrl}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <details className="ax-disclosure">
                <summary>
                  <span className="ax-disclosure-title">
                    Compare All {PRIVACY_JURISDICTIONS.length} Jurisdictions Side-by-Side
                  </span>
                  <span className="ax-disclosure-meta">Full statutory table</span>
                </summary>
                <div className="ax-disclosure-body">
                  <div className="table-scroll">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>Jurisdiction &amp; Effective Date</th>
                          <th>Regulator</th>
                          <th>Breach SLA</th>
                          <th>DPO Requirement</th>
                          <th>Cross-Border Rule</th>
                          <th>Max Penalty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {PRIVACY_JURISDICTIONS.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.name}</strong>
                              <div className="lx-hint">
                                {item.region} | {item.effectiveNote}
                              </div>
                            </td>
                            <td>{item.regulator}</td>
                            <td>
                              <span className="cx-tag-pill tone-warn">
                                {item.breachNotifyRegulatorHours !== null
                                  ? `${item.breachNotifyRegulatorHours}h`
                                  : 'No fixed h'}
                              </span>
                            </td>
                            <td>{item.dpoRequirement}</td>
                            <td>{item.crossBorderRule}</td>
                            <td>{item.maxPenaltySummary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>
            </div>
          )}

          {/* Tool B: Cross-Border Residency & Transfer Evaluator */}
          {privacyTool === 'residency' && (
            <div
              id={`cx-priv-panel-residency-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-priv-subtab-residency-${uid}`}
              className="lx-section"
            >
              <section className={`lx-verdict tone-${transferTone}`} aria-live="polite">
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    {transferVerdict.status === 'compliant'
                      ? 'COMPLIANT TRANSFER'
                      : transferVerdict.status === 'conditional'
                        ? 'CONDITIONAL SAFEGUARDS REQUIRED'
                        : 'TRANSFER BLOCKED'}
                  </p>
                  <p className="lx-verdict-body">{transferVerdict.headline}</p>
                </div>
                <dl className="lx-stats">
                  <div className="lx-stat">
                    <dt>Recommended GCP Region</dt>
                    <dd className="mono">{transferVerdict.recommendedGcpRegion}</dd>
                  </div>
                </dl>
              </section>

              <div className="cx-flow-strip" aria-label="Configured transfer path">
                <span className="cx-flow-node">{sourceLabel}</span>
                <span className={`cx-flow-arrow tone-${transferTone}`} aria-hidden="true">
                  <ArrowRightIcon size={16} />
                </span>
                <span className="cx-flow-node mono">{targetRegionLabel}</span>
                <span className={`cx-tag-pill tone-${transferTone}`}>
                  {transferVerdict.status === 'blocked' ? (
                    <XMarkIcon size={12} />
                  ) : transferVerdict.status === 'conditional' ? (
                    <AlertTriangleIcon size={12} />
                  ) : (
                    <CheckIcon size={12} />
                  )}
                  {transferVerdict.status.toUpperCase()}
                </span>
              </div>

              <div className="cx-deck">
                <div className="lx-control">
                  <span className="lx-step-label" id={`priv-src-label-${uid}`}>
                    <span className="lx-step-num" aria-hidden="true">1</span> Source Jurisdiction
                  </span>
                  <div className="cx-chip-list" role="group" aria-labelledby={`priv-src-label-${uid}`}>
                    {CROSS_BORDER_SOURCES.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={transferInput.sourceJurisdiction === opt.id}
                        className="lx-chip cx-pill"
                        onClick={() =>
                          setTransferInput((prev) => ({ ...prev, sourceJurisdiction: opt.id }))
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lx-control">
                  <span className="lx-step-label" id={`priv-region-label-${uid}`}>
                    <span className="lx-step-num" aria-hidden="true">2</span> Target GCP Region
                  </span>
                  <div
                    className="cx-chip-list"
                    role="group"
                    aria-labelledby={`priv-region-label-${uid}`}
                  >
                    {CLOUD_REGION_TARGETS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={transferInput.targetCloudRegion === opt.id}
                        className="lx-chip cx-pill mono"
                        onClick={() =>
                          setTransferInput((prev) => ({ ...prev, targetCloudRegion: opt.id }))
                        }
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cx-deck-grid">
                  <div className="cx-field-card">
                    <span className="lx-step-label" id={`priv-sector-label-${uid}`}>
                      <span className="lx-step-num" aria-hidden="true">3</span> Industry Sector
                    </span>
                    <div
                      className="cx-chip-list"
                      role="group"
                      aria-labelledby={`priv-sector-label-${uid}`}
                    >
                      {PRIVACY_SECTORS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={transferInput.sector === opt.id}
                          className="lx-chip cx-pill"
                          onClick={() => setTransferInput((prev) => ({ ...prev, sector: opt.id }))}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="cx-field-card">
                    <span className="lx-step-label" id={`priv-sens-label-${uid}`}>
                      <span className="lx-step-num" aria-hidden="true">4</span> Data Sensitivity
                    </span>
                    <div
                      className="cx-chip-list"
                      role="group"
                      aria-labelledby={`priv-sens-label-${uid}`}
                    >
                      {DATA_SENSITIVITY_LEVELS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={transferInput.dataSensitivity === opt.id}
                          className="lx-chip cx-pill"
                          onClick={() =>
                            setTransferInput((prev) => ({ ...prev, dataSensitivity: opt.id }))
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="cx-field-card">
                  <span className="ax-field-label">Legal &amp; Technical Safeguards</span>
                  <div className="cx-deck-grid">
                    <label className="ax-check" htmlFor={`priv-cb-scc-${uid}`}>
                      <input
                        id={`priv-cb-scc-${uid}`}
                        type="checkbox"
                        checked={transferInput.hasAdequacyOrScc}
                        onChange={(e) =>
                          setTransferInput((prev) => ({
                            ...prev,
                            hasAdequacyOrScc: e.target.checked,
                          }))
                        }
                      />
                      Adequacy Decision / Standard Contractual Clauses (SCCs)
                    </label>
                    <label className="ax-check" htmlFor={`priv-cb-consent-${uid}`}>
                      <input
                        id={`priv-cb-consent-${uid}`}
                        type="checkbox"
                        checked={transferInput.hasExplicitConsent}
                        onChange={(e) =>
                          setTransferInput((prev) => ({
                            ...prev,
                            hasExplicitConsent: e.target.checked,
                          }))
                        }
                      />
                      Explicit Data Subject Cross-Border Consent
                    </label>
                    <label className="ax-check" htmlFor={`priv-cb-dpia-${uid}`}>
                      <input
                        id={`priv-cb-dpia-${uid}`}
                        type="checkbox"
                        checked={transferInput.hasDpiaAndTia}
                        onChange={(e) =>
                          setTransferInput((prev) => ({
                            ...prev,
                            hasDpiaAndTia: e.target.checked,
                          }))
                        }
                      />
                      Completed DPIA &amp; Transfer Impact Assessment (TIA)
                    </label>
                    <label className="ax-check" htmlFor={`priv-cb-cmek-${uid}`}>
                      <input
                        id={`priv-cb-cmek-${uid}`}
                        type="checkbox"
                        checked={transferInput.usesCustomerManagedKms}
                        onChange={(e) =>
                          setTransferInput((prev) => ({
                            ...prev,
                            usesCustomerManagedKms: e.target.checked,
                          }))
                        }
                      />
                      Customer-Managed Encryption Keys (Cloud KMS CMEK)
                    </label>
                  </div>
                </div>
              </div>

              <div className="cx-note-box tone-info">
                <strong>FinOps Residency Trade-off</strong>
                <span>{transferVerdict.finopsTradeoffNote}</span>
              </div>

              {(transferVerdict.violations.length > 0 ||
                transferVerdict.requiredControls.length > 0) && (
                <div className="cx-note-grid">
                  {transferVerdict.violations.length > 0 && (
                    <div
                      className="cx-note-box tone-err"
                      style={
                        transferVerdict.requiredControls.length === 0
                          ? { gridColumn: '1 / -1' }
                          : undefined
                      }
                    >
                      <strong>Compliance Violations &amp; Blockers</strong>
                      <ul className="ax-bullets">
                        {transferVerdict.violations.map((v, idx) => (
                          <li key={idx}>{v}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {transferVerdict.requiredControls.length > 0 && (
                    <div
                      className="cx-note-box tone-info"
                      style={
                        transferVerdict.violations.length === 0
                          ? { gridColumn: '1 / -1' }
                          : undefined
                      }
                    >
                      <strong>Required Engineering &amp; Governance Controls</strong>
                      <ul className="ax-bullets">
                        {transferVerdict.requiredControls.map((ctrl, idx) => (
                          <li key={idx}>{ctrl}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tool C: 72-Hour Multi-Jurisdiction Breach Triage Simulator */}
          {privacyTool === 'breach' && (
            <div
              id={`cx-priv-panel-breach-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-priv-subtab-breach-${uid}`}
              className="lx-section"
            >
              <section className={`lx-verdict tone-${breachOverallTone}`} aria-live="polite">
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    {formatBreachUrgencyLabel(breachReport.overallUrgency)}
                  </p>
                  <p className="lx-verdict-body">{breachReport.processorObligationNote}</p>
                </div>
                <dl className="lx-stats">
                  <div className="lx-stat">
                    <dt>Tightest SLA</dt>
                    <dd>
                      {breachReport.tightestDeadlineHours !== null
                        ? `${breachReport.tightestDeadlineHours}h`
                        : 'N/A'}
                    </dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Elapsed</dt>
                    <dd>{breachInput.hoursSinceDiscovery}h</dd>
                  </div>
                  <div className="lx-stat">
                    <dt>Jurisdictions</dt>
                    <dd>{breachReport.deadlines.length}</dd>
                  </div>
                </dl>
              </section>

              <div className="cx-deck">
                <div className="lx-control">
                  <span className="lx-step-label" id={`priv-breach-juris-${uid}`}>
                    <span className="lx-step-num" aria-hidden="true">1</span> Impacted Jurisdictions
                    (multi-select)
                  </span>
                  <div
                    className="cx-chip-list"
                    role="group"
                    aria-labelledby={`priv-breach-juris-${uid}`}
                  >
                    {BREACH_TRIAGE_JURISDICTIONS.map((opt) => {
                      const active = breachInput.jurisdictions.includes(opt.id);
                      return (
                        <button
                          key={`breach-${opt.id}`}
                          type="button"
                          aria-pressed={active}
                          className="lx-chip cx-pill"
                          onClick={() => toggleBreachJurisdiction(opt.id)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="cx-deck-grid">
                  <div className="cx-field-card">
                    <label className="lx-step-label" htmlFor={`priv-breach-hours-${uid}`}>
                      Hours Since Discovery
                      <output className="lx-value" htmlFor={`priv-breach-hours-${uid}`}>
                        {breachInput.hoursSinceDiscovery}h / 96h
                      </output>
                    </label>
                    <input
                      id={`priv-breach-hours-${uid}`}
                      className="lx-range"
                      type="range"
                      min={0}
                      max={96}
                      step={1}
                      value={breachInput.hoursSinceDiscovery}
                      onChange={(e) =>
                        setBreachInput((prev) => ({
                          ...prev,
                          hoursSinceDiscovery: Number(e.target.value),
                        }))
                      }
                    />
                    <label className="ax-field-label" htmlFor={`privacy-affected-records-${uid}`}>
                      Affected Records: {breachInput.affectedRecords.toLocaleString()}
                    </label>
                    <div className="cx-chip-list" role="group" aria-label="Affected Records Presets">
                      {BREACH_RECORD_PRESETS.map((presetCount) => (
                        <button
                          key={`breach-records-${presetCount}`}
                          type="button"
                          aria-pressed={breachInput.affectedRecords === presetCount}
                          className="lx-chip"
                          onClick={() =>
                            setBreachInput((prev) => ({
                              ...prev,
                              affectedRecords: presetCount,
                            }))
                          }
                        >
                          {presetCount.toLocaleString()}
                        </button>
                      ))}
                    </div>
                    <input
                      id={`privacy-affected-records-${uid}`}
                      className="input mono ax-input"
                      type="number"
                      min={1}
                      max={10000000}
                      step={1}
                      value={breachInput.affectedRecords}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed)) {
                          const clamped = Math.min(10000000, Math.max(1, parsed));
                          setBreachInput((prev) => ({
                            ...prev,
                            affectedRecords: clamped,
                          }));
                        }
                      }}
                    />
                  </div>

                  <div className="cx-field-card">
                    <span className="ax-field-label">Incident Risk Modifiers</span>
                    <label className="ax-check" htmlFor={`priv-breach-sensitive-${uid}`}>
                      <input
                        id={`priv-breach-sensitive-${uid}`}
                        type="checkbox"
                        checked={breachInput.includesSensitiveOrBiometric}
                        onChange={(e) =>
                          setBreachInput((prev) => ({
                            ...prev,
                            includesSensitiveOrBiometric: e.target.checked,
                          }))
                        }
                      />
                      Includes sensitive, financial, health, or biometric data
                    </label>
                    <label className="ax-check" htmlFor={`priv-breach-encrypted-${uid}`}>
                      <input
                        id={`priv-breach-encrypted-${uid}`}
                        type="checkbox"
                        checked={breachInput.encryptedWithUncompromisedKey}
                        onChange={(e) =>
                          setBreachInput((prev) => ({
                            ...prev,
                            encryptedWithUncompromisedKey: e.target.checked,
                          }))
                        }
                      />
                      Encrypted with uncompromised KMS key (Safe Harbor test)
                    </label>
                    <label className="ax-check" htmlFor={`priv-breach-processor-${uid}`}>
                      <input
                        id={`priv-breach-processor-${uid}`}
                        type="checkbox"
                        checked={breachInput.isProcessorNotController}
                        onChange={(e) =>
                          setBreachInput((prev) => ({
                            ...prev,
                            isProcessorNotController: e.target.checked,
                          }))
                        }
                      />
                      Acting as Data Processor (not Data Controller)
                    </label>
                  </div>
                </div>
              </div>

              <div className="cx-sla-grid" aria-label="Per-jurisdiction breach clocks">
                {breachReport.deadlines.map((item) => {
                  const tone = getBreachTone(item.urgency);
                  const meterPct =
                    item.deadlineHours && item.deadlineHours > 0
                      ? Math.min(
                          100,
                          Math.round((breachInput.hoursSinceDiscovery / item.deadlineHours) * 100),
                        )
                      : item.urgency === 'exempt-encrypted' || item.urgency === 'not-notifiable'
                        ? 0
                        : 100;
                  return (
                    <article key={item.jurisdictionId} className={`cx-sla-card tone-${tone}`}>
                      <div className="cx-bar-between">
                        <strong>{item.jurisdictionName}</strong>
                        <span className={`cx-tag-pill tone-${tone}`}>
                          {formatBreachUrgencyLabel(item.urgency)}
                        </span>
                      </div>
                      <div className="cx-sla-meta">
                        {item.regulator} {'\u00b7'} SLA:{' '}
                        {item.deadlineHours !== null
                          ? `${item.deadlineHours}h`
                          : item.urgency === 'not-notifiable'
                            ? 'Below threshold'
                            : 'Unreasonable delay'}{' '}
                        {'\u00b7'} {formatBreachRemainingText(item.urgency, item.hoursRemaining)}
                      </div>
                      <div className="cx-sla-meter" aria-hidden="true">
                        <span className="cx-sla-fill" style={{ width: `${meterPct}%` }} />
                      </div>
                      <div className="cx-status-chips">
                        <span
                          className={`cx-tag-pill ${item.mustNotifyRegulator ? 'tone-warn' : 'tone-ok'}`}
                        >
                          Regulator: {item.mustNotifyRegulator ? 'REQUIRED' : 'NOT REQUIRED'}
                        </span>
                        <span
                          className={`cx-tag-pill ${item.mustNotifySubjects ? 'tone-warn' : 'tone-ok'}`}
                        >
                          Subjects: {item.mustNotifySubjects ? 'REQUIRED' : 'ASSESS/EXEMPT'}
                        </span>
                      </div>
                      <p className="cx-sla-summary">{item.actionSummary}</p>
                    </article>
                  );
                })}
              </div>

              {breachReport.immediatePlaybook.length > 0 && (
                <details className="ax-disclosure" open>
                  <summary>
                    <span className="ax-disclosure-title">Immediate Incident Response Playbook</span>
                    <span className="ax-disclosure-meta">
                      {breachReport.immediatePlaybook.length} steps
                    </span>
                  </summary>
                  <div className="ax-disclosure-body">
                    <ul className="ax-bullets">
                      {breachReport.immediatePlaybook.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  </div>
                </details>
              )}
            </div>
          )}

          {/* Tool D: DSAR Crypto-Shredding & Multi-Country SEA PII Scrubber */}
          {privacyTool === 'dsar' && (
            <div
              id={`cx-priv-panel-dsar-${uid}`}
              role="tabpanel"
              aria-labelledby={`cx-priv-subtab-dsar-${uid}`}
              className="lx-section"
            >
              <section
                className={`lx-verdict ${erasureResult.overallCompliant ? 'tone-ok' : 'tone-err'}`}
                aria-live="polite"
              >
                <div className="lx-verdict-text">
                  <p className="lx-verdict-title">
                    DSAR: {erasureResult.overallCompliant ? 'COMPLIANT' : 'RESIDUAL PII LEAK'}
                  </p>
                  <p className="lx-verdict-body">{erasureResult.engineeringVerdict}</p>
                </div>
                <dl className="lx-stats">
                  <div className="lx-stat">
                    <dt>Stores checked</dt>
                    <dd>{erasureResult.outcomes.length}</dd>
                  </div>
                  <div
                    className={`lx-stat ${erasureResult.residualLeakStores.length > 0 ? 'is-bad' : ''}`}
                  >
                    <dt>Residual leaks</dt>
                    <dd>{erasureResult.residualLeakStores.length}</dd>
                  </div>
                </dl>
              </section>

              <div className="cx-deck">
                <div className="lx-control">
                  <span className="lx-step-label" id={`priv-dsar-strat-${uid}`}>
                    <span className="lx-step-num" aria-hidden="true">1</span> Erasure Strategy
                  </span>
                  <div
                    className="lx-segmented"
                    role="group"
                    aria-labelledby={`priv-dsar-strat-${uid}`}
                  >
                    {ERASURE_STRATEGY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={erasureStrategy === opt.id}
                        className="lx-seg"
                        onClick={() => setErasureStrategy(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="lx-control">
                  <span className="lx-step-label" id={`priv-dsar-stores-${uid}`}>
                    <span className="lx-step-num" aria-hidden="true">2</span> Data Stores in DSAR
                    Scope
                  </span>
                  <div
                    className="cx-chip-list"
                    role="group"
                    aria-labelledby={`priv-dsar-stores-${uid}`}
                  >
                    {ERASURE_STORE_OPTIONS.map((opt) => {
                      const active = erasureStores.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          className="lx-chip cx-pill"
                          onClick={() => toggleErasureStore(opt.id)}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="ax-check" htmlFor={`priv-audit-retention-${uid}`}>
                  <input
                    id={`priv-audit-retention-${uid}`}
                    type="checkbox"
                    checked={hasAuditRetentionLaw}
                    onChange={(e) => setHasAuditRetentionLaw(e.target.checked)}
                  />
                  Statutory Tax / AML Financial Audit Retention Law Applies (decouple ledger keys
                  from profile PII)
                </label>
              </div>

              <div className="cx-store-grid" aria-label="DSAR store-by-store outcomes">
                {erasureResult.outcomes.map((row) => (
                  <article
                    key={row.store}
                    className={`cx-store-card ${row.compliant ? 'tone-ok' : 'tone-err'}`}
                  >
                    <div className="cx-bar-between">
                      <strong>{row.label}</strong>
                      <div className="cx-status-chips">
                        <span className={`cx-tag-pill ${row.erased ? 'tone-ok' : 'tone-err'}`}>
                          {row.erased ? 'ERASED' : 'RETAINED'}
                        </span>
                        <span className={`cx-tag-pill ${row.compliant ? 'tone-ok' : 'tone-err'}`}>
                          {row.compliant ? 'PASS' : 'LEAK'}
                        </span>
                      </div>
                    </div>
                    <p className="cx-store-detail">{row.detail}</p>
                  </article>
                ))}
              </div>

              <section className="cx-deck" aria-labelledby={`priv-scrubber-title-${uid}`}>
                <div className="lx-section-head">
                  <h3 className="lx-section-title" id={`priv-scrubber-title-${uid}`}>
                    Multi-Country SEA &amp; Global PII Scrubber
                  </h3>
                  <span
                    className={`cx-tag-pill ${piiScrubResult.totalRedacted > 0 ? 'tone-ok' : 'tone-warn'}`}
                  >
                    Total Redacted: {piiScrubResult.totalRedacted}
                  </span>
                </div>

                <div className="cx-chip-list" role="group" aria-label="SEA PII Sample Payloads">
                  {PII_SCRUB_SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className="lx-chip cx-pill"
                      onClick={() => setRawPiiLog(sample.text)}
                    >
                      Load: {sample.label}
                    </button>
                  ))}
                </div>

                <div className="ax-field">
                  <label className="ax-field-label" htmlFor={`priv-pii-raw-${uid}`}>
                    Raw Log / Support Ticket Input (Precedence: Luhn PAN -&gt; ID NIK -&gt; ID NPWP
                    -&gt; MY MyKad -&gt; Phone -&gt; Email)
                  </label>
                  <textarea
                    id={`priv-pii-raw-${uid}`}
                    className="input mono ax-textarea"
                    rows={3}
                    value={rawPiiLog}
                    onChange={(e) => setRawPiiLog(e.target.value)}
                    placeholder="Paste synthetic support log with NIK, NPWP, MyKad, PAN, phone, or email..."
                  />
                </div>

                {piiScrubResult.matches.length > 0 && (
                  <div className="cx-status-chips" aria-label="Redacted match types">
                    {piiScrubResult.matches.map((match) => (
                      <span key={match.kind} className="cx-tag-pill tone-info mono">
                        {match.kind}: {match.count} ({match.maskedToken})
                      </span>
                    ))}
                  </div>
                )}

                <pre className="cx-code-out" aria-label="Redacted output">
                  {piiScrubResult.redactedText}
                </pre>

                {piiScrubResult.warnings.length > 0 && (
                  <div className="cx-note-box tone-warn">
                    <strong>Scrubber Notes</strong>
                    <ul className="ax-bullets">
                      {piiScrubResult.warnings.map((warn, idx) => (
                        <li key={idx}>{warn}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            </div>
          )}

          <div className="lx-complete">
            <p>
              Evaluated cross-border residency, 72h breach clocks, and DSAR crypto-shredding? Mark
              this lab complete.
            </p>
            <button
              type="button"
              className={`lx-btn ${isDone('privacy-residency-lab') ? 'lx-btn-done' : 'lx-btn-go'}`}
              onClick={() => onCompleteActivity('privacy-residency-lab')}
            >
              {isDone('privacy-residency-lab') ? (
                <>
                  <CheckIcon size={14} /> Privacy &amp; Residency complete
                </>
              ) : (
                'Mark Privacy & Residency complete'
              )}
            </button>
          </div>
        </div>
      )}

      <AiStudioTip
        key={tab}
        title={
          tab === 'git'
            ? 'Git Recovery & Reflog Coach (Live DAG)'
            : tab === 'gcp'
              ? `GCP FinOps & ${isGdp10Mode ? '$10/mo GDP' : '$300 Trial'} Architecture Review`
              : tab === 'net-iam'
                ? 'VPC, Split-Horizon DNS & WIF CEL Policy Debugger'
                : 'Data Privacy Laws, Residency & Crypto-Shredding Reviewer'
        }
        why={
          tab === 'git'
            ? 'Use Google AI Studio to rehearse tricky interactive rebases, git revert -m 1 merge topology rescues, or git bisect recovery drills without burning Antigravity quota.'
            : tab === 'gcp'
              ? 'Google AI Studio sees every Terraform/script in cloud-labs/ -- have it sanity-check billing caps, Always Free limits, and cold-start vs minScale tradeoffs before you provision anything in GCP.'
              : tab === 'net-iam'
                ? 'Have AI Studio review your GitHub OIDC Workload Identity Federation CEL clauses, VPC Private Service Connect paths, and least-privilege IAM bindings across cloud-labs/ and exercises/iac/.'
                : 'Use Google AI Studio to review your DPIA, Transfer Impact Assessment (TIA), Indonesia UU PDP + PP 33/2026 and Malaysia PDPA 2024 checklists, and crypto-shredding KMS designs alongside exercises/privacy.'
        }
        guardrail={
          tab === 'git'
            ? 'Practice commits/reverts safely in Beelzebub DAG or local tmp repos; remember Jeremie executes real git commit/tag/push manually.'
            : tab === 'privacy'
              ? 'NEVER paste real customer NIK, NPWP, MyKad, payment PANs, or live breach logs into any AI prompt; scrub inputs locally first and test only synthetic records in exercises/privacy.'
              : 'NEVER paste real project_id, billing_account, or OIDC repo secrets into prompts; always run terraform, cloud_audit.py, and teardown_lab.sh locally in WSL2 so no billable resources stay idle.'
        }
        prompt={
          tab === 'git'
            ? 'Act as a Git Internals mentor using Beelzebub (src/engines/gitEngine.ts & capstones/tools/git_audit.py). Give me a realistic detached-HEAD / bad merge / force-push recovery scenario (requiring git revert -m 1 and reflog intuition), let me type the Git commands, and verify my sequence.'
            : tab === 'gcp'
              ? `Review my GCP architecture against Beelzebub's ${isGdp10Mode ? '$10/mo GDP Monthly Budget + Always Free' : '$300 Free-Trial'} rules (cloud-labs/README.md, src/engines/gcpEngine.ts).\nCheck for idle hourly leaks (NAT Gateway, Cloud SQL 24/7, GKE Standard control plane, minScale >= 1, VPC Flow Logs, bigquery_mb_billed risk) and verify my teardown plan before I touch live GCP:\n\n[Paste your Terraform diff or sizing notes here]`
              : tab === 'net-iam'
                ? 'Audit my VPC, Private Google Access, and GitHub Actions OIDC Workload Identity Federation CEL condition against exercises/iac/test_iac_offline.py and src/engines/gcpEngine.ts (must strictly verify assertion.repository or assertion.repository_owner with == and avoid weak prefixes, ||, or static keys):\n\n[Paste your WIF / Terraform snippet here]'
                : 'Act as a Privacy Engineering architect using Beelzebub (src/engines/privacyEngine.ts and exercises/privacy/). Review my synthetic architecture for Indonesia UU PDP (Law 27/2022 + PP 33/2026 eff. Jan 16, 2027), Malaysia PDPA Amendment 2024, EU GDPR, cross-border residency, 72h breach triage, and per-subject KMS crypto-shredding across Postgres, Iceberg, Kafka, RAG vectors, and immutable backups:\n\n[Paste your synthetic schema or DPIA notes here]'
        }
      />
    </div>
  );
}
