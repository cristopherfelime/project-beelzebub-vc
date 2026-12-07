import { useEffect, useId, useMemo, useState } from 'react';
import { AiStudioTip } from '../components/AiStudioTip';
import { useTablistKeyboardNav } from '../hooks/useTablistKeyboardNav';
import { AlertTriangleIcon, CheckIcon, XMarkIcon } from '../components/UiIcons';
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

const GIT_CLOUD_TABS: readonly GitCloudTab[] = ['git', 'gcp', 'net-iam', 'privacy'];

const BREACH_RECORD_PRESETS: readonly number[] = [100, 499, 500, 1000, 12500, 100000];

function formatBreachUrgencyLabel(urgency: string): string {
  switch (urgency) {
    case 'not-notifiable':
      return 'NOT NOTIFIABLE';
    case 'action-required':
      return 'ACTION REQUIRED';
    case 'exempt-encrypted':
      return 'EXEMPT-ENCRYPTED';
    default:
      return urgency.toUpperCase();
  }
}

function getBreachUrgencyCalloutClass(urgency: string): string {
  if (urgency === 'overdue') return 'callout-err';
  if (urgency === 'exempt-encrypted') return 'callout-ok';
  if (urgency === 'not-notifiable') return '';
  return 'callout-warn';
}

function getBreachUrgencyBadgeClass(urgency: string): string {
  if (urgency === 'overdue') return 'badge-err';
  if (urgency === 'exempt-encrypted') return 'badge-ok';
  if (urgency === 'not-notifiable') return '';
  return 'badge-warn';
}

function formatBreachRemainingText(urgency: string, hoursRemaining: number | null): string {
  if (urgency === 'not-notifiable') {
    return 'No mandatory filing threshold met';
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

function getInitialPresetForBudget(mode?: GcpBudgetMode): GcpWorkloadPresetId {
  return mode === 'gdp-10-monthly' ? 'gdp-10-live-lab' : 'hobby-de-duckdb-bq';
}

function getPresetConfig(id: GcpWorkloadPresetId): GcpWorkloadConfig {
  const found = GCP_WORKLOAD_PRESETS.find((p) => p.id === id) ?? GCP_WORKLOAD_PRESETS[0];
  return { ...found.config };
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
  const monthlySpendPct = Math.min(
    100,
    Math.round((gcpEstimate.totalMonthlyUsd / gcpEstimate.creditBudgetUsd) * 100),
  );
  const effectiveGkeMonthlyHours =
    gcpConfig.gkeMonthlyHours ?? gcpConfig.gkeHoursPerDay * 30;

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
          className="panel"
        >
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

          <div className="row-wrap" role="group" aria-label="Git Scenarios">
            <span className="field-label">Scenarios:</span>
            {GIT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                aria-pressed={presetId === preset.id}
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
              <div className="row-wrap">
                <input
                  aria-label="Commit message"
                  className="input"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
              <div className="row-wrap">
                <input
                  aria-label="New branch name"
                  className="input"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
              <div className="row-wrap">
                <select
                  aria-label="Checkout target branch or commit"
                  className="select"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
                  style={{ flex: '1 1 140px', minWidth: 0 }}
                  value={mergeSource}
                  onChange={(e) => setMergeSource(e.target.value)}
                >
                  {branchNames.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <label className="row" htmlFor="git-merge-noff" style={{ fontSize: 12 }}>
                  <input
                    id="git-merge-noff"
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
              <div className="row-wrap">
                <select
                  aria-label="Cherry-pick commit hash"
                  className="select"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
              <div className="row-wrap">
                <select
                  aria-label="Revert commit hash"
                  className="select"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
                  style={{ flex: '1 1 120px', minWidth: 0 }}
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
              <div className="row-wrap">
                <input
                  aria-label="Stash label"
                  className="input"
                  style={{ flex: '1 1 160px', minWidth: 0 }}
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
              <strong style={{ fontSize: 13.5 }}>
                Live Reflog (<code>git reflog</code>)
              </strong>
              <span className="badge">Every HEAD movement is recorded locally</span>
            </div>
            <div className="reflog-table-wrap table-scroll">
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
          TAB 2: GCP + VERTEX AI + GKE TOPOLOGY & DYNAMIC BUDGET ESTIMATOR
         ==================================================================== */}
      {tab === 'gcp' && (
        <div
          id="git-cloud-panel-gcp"
          role="tabpanel"
          aria-labelledby="git-cloud-tab-gcp"
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">GCP, Vertex AI &amp; GKE End-to-End Blueprint</h2>
                <p className="panel-subtitle">
                  Click any GCP service node to inspect free-tier quotas, local open-source
                  equivalents, and {budgetHeadlineLabel} credit-burn traps.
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
                          {!prefersReducedMotion && (
                            <circle r="3.6" fill="#38bdf8">
                              <animateMotion dur="2s" repeatCount="indefinite" path={d} />
                            </circle>
                          )}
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
                <strong>Credit Burn Trap ({isGdp10Mode ? '$10/mo GDP' : '$300 Trial'}):</strong>{' '}
                {selectedGcpNode.creditTrap}
              </div>
            </div>
          </div>

          {/* Dynamic Budget Workload Estimator */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">
                  {isGdp10Mode
                    ? '$10/mo GDP Recurring Budget Estimator (Safe Cap $8.00)'
                    : `$${gcpEstimate.creditBudgetUsd} GCP 90-Day Trial Credit Cost Estimator`}
                </h3>
                <p className="panel-subtitle">
                  Tune BigQuery scans, GCS region, Artifact Registry, ephemeral GKE bursts, Cloud
                  SQL, LB/NAT traps, and Vertex AI endpoints against your{' '}
                  {isGdp10Mode ? '$10/mo GDP ($8.00 safe cap)' : `$${gcpEstimate.creditBudgetUsd} trial`}{' '}
                  ceiling.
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

            <div className="row-wrap" role="group" aria-label="GCP Budget Profile Switcher">
              <span className="field-label">Budget Profile:</span>
              <button
                type="button"
                aria-pressed={isGdp10Mode}
                className={`pill ${isGdp10Mode ? 'active' : ''}`}
                onClick={() => handleSelectBudgetMode('gdp-10-monthly')}
              >
                $10/mo GDP Recurring (Safe Cap $8)
              </button>
              <button
                type="button"
                aria-pressed={!isGdp10Mode}
                className={`pill ${!isGdp10Mode ? 'active' : ''}`}
                onClick={() => handleSelectBudgetMode('trial-300-onetime')}
              >
                $300 90-Day Trial
              </button>
            </div>

            <div className="row-wrap" role="group" aria-label="GCP Workload Presets">
              <span className="field-label">Workload Presets:</span>
              {GCP_WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={gcpPresetId === preset.id}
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
              {isGdp10Mode ? (
                <div className="metric-card">
                  <span className="metric-value">
                    {safeBufferRemainingUsd >= 0
                      ? `$${safeBufferRemainingUsd.toFixed(2)}`
                      : `-$${Math.abs(safeBufferRemainingUsd).toFixed(2)}`}
                  </span>
                  <span className="metric-label">
                    Safe Buffer Remaining (${gcpEstimate.safetyBufferUsd.toFixed(2)} Cap)
                  </span>
                </div>
              ) : (
                <div className="metric-card">
                  <span className="metric-value">
                    {gcpEstimate.creditRunwayDays === null
                      ? 'Infinite'
                      : `${gcpEstimate.creditRunwayDays}d`}
                  </span>
                  <span className="metric-label">${gcpEstimate.creditBudgetUsd} Credit Runway</span>
                </div>
              )}
              <div className="metric-card">
                <span className="metric-value">{monthlySpendPct}%</span>
                <span className="metric-label">
                  Monthly Share of ${gcpEstimate.creditBudgetUsd} Budget
                </span>
              </div>
            </div>

            <div className="stack" style={{ gap: 6 }}>
              <div style={{ position: 'relative' }}>
                <div
                  className="gcp-cost-gauge"
                  role="progressbar"
                  aria-label={`Monthly Burn vs $${gcpEstimate.creditBudgetUsd} Budget (${monthlySpendPct}%)`}
                  aria-valuenow={Math.min(100, Math.max(0, Math.round(monthlySpendPct)))}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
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
                <div
                  aria-hidden="true"
                  title={`80% Safety Buffer ($${gcpEstimate.safetyBufferUsd.toFixed(2)})`}
                  style={{
                    position: 'absolute',
                    left: '80%',
                    top: -3,
                    bottom: -3,
                    width: 2,
                    background: 'var(--warn)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
              <div
                className="row-wrap mono"
                style={{ fontSize: 11.5, color: 'var(--text-muted)', justifyContent: 'space-between' }}
              >
                <span>$0.00</span>
                <span
                  style={{
                    color: gcpEstimate.withinSafetyBuffer ? 'var(--ok-text)' : 'var(--err-text)',
                  }}
                >
                  Safe Cap (80%): ${gcpEstimate.safetyBufferUsd.toFixed(2)}{' '}
                  {gcpEstimate.withinSafetyBuffer ? '(Within Buffer)' : '(Exceeded)'}
                </span>
                <span>
                  ${gcpEstimate.creditBudgetUsd.toFixed(2)}
                  {isGdp10Mode ? '/mo' : ' Trial'}
                </span>
              </div>
            </div>

            <div className="grid-3">
              <div className="git-action-group">
                <span className="field-label">Storage, Registry &amp; BigQuery</span>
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
                <label className="row" htmlFor="gcp-bq-partition" style={{ fontSize: 12.5 }}>
                  <input
                    id="gcp-bq-partition"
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
                <label className="row" htmlFor="gcp-non-us-gcs" style={{ fontSize: 12.5 }}>
                  <input
                    id="gcp-non-us-gcs"
                    type="checkbox"
                    checked={Boolean(gcpConfig.nonUsGcsRegion)}
                    onChange={(e) =>
                      setGcpConfig((prev) => ({ ...prev, nonUsGcsRegion: e.target.checked }))
                    }
                  />
                  Non-US GCS Region (forfeits 5 GB US Always Free)
                </label>
                <label className="field-label" htmlFor="gcp-ar-gb">
                  Artifact Registry: {gcpConfig.artifactRegistryGb ?? 0} GB (0.5 GB free)
                </label>
                <input
                  id="gcp-ar-gb"
                  className="slider"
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

              <div className="git-action-group">
                <span className="field-label">Dataflow, Composer, Cloud Run &amp; Traps</span>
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
                <label className="row" htmlFor="gcp-composer-enabled" style={{ fontSize: 12.5 }}>
                  <input
                    id="gcp-composer-enabled"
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
                <label className="row" htmlFor="gcp-lb-enabled" style={{ fontSize: 12.5 }}>
                  <input
                    id="gcp-lb-enabled"
                    type="checkbox"
                    checked={Boolean(gcpConfig.loadBalancerEnabled)}
                    onChange={(e) =>
                      setGcpConfig((prev) => ({ ...prev, loadBalancerEnabled: e.target.checked }))
                    }
                  />
                  Global HTTP(S) Load Balancer (+$18/mo trap)
                </label>
                <label className="row" htmlFor="gcp-nat-enabled" style={{ fontSize: 12.5 }}>
                  <input
                    id="gcp-nat-enabled"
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

              <div className="git-action-group">
                <span className="field-label">Ephemeral GKE, Cloud SQL &amp; Vertex AI</span>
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
                <label className="field-label" htmlFor="gcp-gke-monthly-hrs">
                  {effectiveGkeMonthlyHours > 40
                    ? `Always-On GKE: ${effectiveGkeMonthlyHours}h/mo (${gcpConfig.gkeHoursPerDay}h/day; drag slider to cap 0-40h burst)`
                    : `Ephemeral GKE Burst Hours/Mo: ${effectiveGkeMonthlyHours}h (${
                        gcpConfig.gkeMonthlyHours !== undefined
                          ? `${gcpConfig.gkeMonthlyHours}h/mo burst`
                          : `${gcpConfig.gkeHoursPerDay}h/day`
                      })`}
                </label>
                <input
                  id="gcp-gke-monthly-hrs"
                  className="slider"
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
                <label className="field-label" htmlFor="gcp-sql-hours">
                  Cloud SQL (db-f1-micro) Hours/Mo: {gcpConfig.cloudSqlHoursPerMonth ?? 0}h
                </label>
                <input
                  id="gcp-sql-hours"
                  className="slider"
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
          className="stack"
        >
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  VPC CIDR, K8s NetworkPolicy CoreDNS &amp; GitHub OIDC WIF Tracer
                </h2>
                <p className="panel-subtitle">
                  Trace pod egress across Alias IP CIDRs, default-deny UDP/53 DNS &amp; TCP/443
                  rules, Private Google Access vs Cloud NAT, and WIF <code>attribute_condition</code>.
                </p>
              </div>
              <div className="row-wrap">
                <span className={`badge ${netIamTrace.overallAllowed ? 'badge-ok' : 'badge-err'}`}>
                  {netIamTrace.overallAllowed ? (
                    <>
                      <CheckIcon size={12} />
                      <span>PATH ALLOW</span>
                    </>
                  ) : (
                    <>
                      <XMarkIcon size={12} />
                      <span>PATH DROP</span>
                    </>
                  )}
                </span>
                <button
                  type="button"
                  className={`btn btn-sm ${isDone('gcp-net-iam') ? 'btn-secondary' : 'btn-primary'}`}
                  onClick={() => onCompleteActivity('gcp-net-iam')}
                >
                  {isDone('gcp-net-iam')
                    ? 'Completed: VPC & IAM Tracer'
                    : 'Mark Network & IAM Complete'}
                </button>
              </div>
            </div>

            <div className="row-wrap" role="group" aria-label="Network and IAM Presets">
              <span className="field-label">Network &amp; IAM Presets:</span>
              {CLOUD_NETWORK_IAM_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={netIamPresetId === preset.id}
                  className={`pill ${netIamPresetId === preset.id ? 'active' : ''}`}
                  onClick={() => handleLoadNetIamPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
              <button
                type="button"
                className="pill"
                onClick={() =>
                  setNetIamInput((prev) => ({
                    ...prev,
                    tokenRepo: 'fork-attacker/beelzebub-prod',
                    tokenRef: 'refs/heads/main',
                  }))
                }
              >
                Simulate Untrusted Fork OIDC Token
              </button>
              <button
                type="button"
                className="pill"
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

            <div className="grid-3">
              <div className="git-action-group">
                <span className="field-label">VPC &amp; GKE Alias IP CIDRs</span>
                <label className="field-label" htmlFor="net-vpc-cidr">
                  VPC Primary Subnet CIDR
                </label>
                <input
                  id="net-vpc-cidr"
                  className="input mono"
                  value={netIamInput.vpcPrimaryCidr}
                  onChange={(e) =>
                    setNetIamInput((prev) => ({ ...prev, vpcPrimaryCidr: e.target.value }))
                  }
                />
                <label className="field-label" htmlFor="net-pod-cidr">
                  GKE Pod Secondary CIDR
                </label>
                <input
                  id="net-pod-cidr"
                  className="input mono"
                  value={netIamInput.gkePodCidr}
                  onChange={(e) =>
                    setNetIamInput((prev) => ({ ...prev, gkePodCidr: e.target.value }))
                  }
                />
                <label className="field-label" htmlFor="net-svc-cidr">
                  GKE Service Secondary CIDR
                </label>
                <input
                  id="net-svc-cidr"
                  className="input mono"
                  value={netIamInput.gkeServiceCidr}
                  onChange={(e) =>
                    setNetIamInput((prev) => ({ ...prev, gkeServiceCidr: e.target.value }))
                  }
                />
              </div>

              <div className="git-action-group">
                <span className="field-label">K8s NetworkPolicy &amp; Google API Egress</span>
                <label className="row" htmlFor="net-default-deny" style={{ fontSize: 12.5 }}>
                  <input
                    id="net-default-deny"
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
                <label className="row" htmlFor="net-coredns-53" style={{ fontSize: 12.5 }}>
                  <input
                    id="net-coredns-53"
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
                <label className="row" htmlFor="net-https-443" style={{ fontSize: 12.5 }}>
                  <input
                    id="net-https-443"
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
                <label className="field-label" htmlFor="net-api-egress">
                  Google API Egress Mode
                </label>
                <select
                  id="net-api-egress"
                  className="select"
                  value={netIamInput.googleApiEgressMode}
                  onChange={(e) =>
                    setNetIamInput((prev) => ({
                      ...prev,
                      googleApiEgressMode: e.target.value as GoogleApiEgressMode,
                    }))
                  }
                >
                  <option value="private-google-access">Private Google Access ($0/mo)</option>
                  <option value="private-service-connect">Private Service Connect (~$7/mo)</option>
                  <option value="cloud-nat">Cloud NAT Gateway (~$15/mo trap)</option>
                  <option value="public-internet">Public Internet Egress</option>
                </select>
              </div>

              <div className="git-action-group">
                <span className="field-label">GitHub Actions OIDC WIF Policy</span>
                <label className="field-label" htmlFor="net-iam-mode">
                  CI/CD IAM Auth Mode
                </label>
                <select
                  id="net-iam-mode"
                  className="select"
                  value={netIamInput.iamAuthMode}
                  onChange={(e) =>
                    setNetIamInput((prev) => ({
                      ...prev,
                      iamAuthMode: e.target.value as IamAuthMode,
                    }))
                  }
                >
                  <option value="github-oidc-wif">GitHub OIDC Workload Identity Federation</option>
                  <option value="static-sa-json-key">Static SA JSON Key (Legacy Anti-Pattern)</option>
                </select>
                <label className="field-label" htmlFor="net-expected-repo">
                  Expected Repo / Token Repo
                </label>
                <div className="row-wrap">
                  <input
                    id="net-expected-repo"
                    aria-label="Expected repository"
                    className="input mono"
                    style={{ flex: '1 1 160px', minWidth: 0 }}
                    value={netIamInput.expectedRepo}
                    onChange={(e) =>
                      setNetIamInput((prev) => ({ ...prev, expectedRepo: e.target.value }))
                    }
                  />
                  <input
                    id="net-token-repo"
                    aria-label="Incoming OIDC token repository"
                    className="input mono"
                    style={{ flex: '1 1 160px', minWidth: 0 }}
                    value={netIamInput.tokenRepo}
                    onChange={(e) =>
                      setNetIamInput((prev) => ({ ...prev, tokenRepo: e.target.value }))
                    }
                  />
                </div>
                <label className="field-label" htmlFor="net-expected-ref">
                  Expected Branch Ref / Token Ref
                </label>
                <div className="row-wrap">
                  <input
                    id="net-expected-ref"
                    aria-label="Expected branch ref"
                    className="input mono"
                    style={{ flex: '1 1 160px', minWidth: 0 }}
                    value={netIamInput.expectedRef ?? ''}
                    onChange={(e) =>
                      setNetIamInput((prev) => ({ ...prev, expectedRef: e.target.value }))
                    }
                  />
                  <input
                    id="net-token-ref"
                    aria-label="Incoming OIDC token ref"
                    className="input mono"
                    style={{ flex: '1 1 160px', minWidth: 0 }}
                    value={netIamInput.tokenRef ?? ''}
                    onChange={(e) =>
                      setNetIamInput((prev) => ({ ...prev, tokenRef: e.target.value }))
                    }
                  />
                </div>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="net-wif-cond">
                WIF Provider CEL <code>attribute_condition</code>
              </label>
              <input
                id="net-wif-cond"
                className="input mono"
                value={netIamInput.wifAttributeCondition}
                placeholder="assertion.repository == 'acme/beelzebub-prod' && assertion.ref == 'refs/heads/main'"
                onChange={(e) =>
                  setNetIamInput((prev) => ({ ...prev, wifAttributeCondition: e.target.value }))
                }
              />
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">
                  {netIamTrace.overallAllowed ? 'ALLOW' : 'DROP'}
                </span>
                <span className="metric-label">End-to-End Trace Verdict</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  {netIamTrace.dnsReachable ? 'REACHABLE' : 'BLOCKED'}
                </span>
                <span className="metric-label">CoreDNS UDP/53 Resolution</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  {netIamTrace.tokenAccepted ? 'ACCEPTED' : 'REJECTED'}
                </span>
                <span className="metric-label">OIDC STS Token Exchange</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  ${netIamTrace.estimatedNetworkIdleUsd.toFixed(2)}/mo
                </span>
                <span className="metric-label">Network Gateway Idle Fee</span>
              </div>
            </div>

            <div className="stack">
              {netIamTrace.hops.map((hop) => (
                <div
                  key={hop.hopId}
                  className={`callout ${
                    hop.status === 'pass'
                      ? 'callout-ok'
                      : hop.status === 'warn'
                        ? 'callout-warn'
                        : 'callout-err'
                  }`}
                >
                  <div className="row-wrap">
                    <strong>{hop.title}</strong>
                    <span
                      className={`badge ${
                        hop.status === 'pass'
                          ? 'badge-ok'
                          : hop.status === 'warn'
                            ? 'badge-warn'
                            : 'badge-err'
                      }`}
                    >
                      {hop.status === 'pass'
                        ? 'ALLOW'
                        : hop.status === 'warn'
                          ? 'WARN'
                          : 'DROP'}
                    </span>
                  </div>
                  <div style={{ marginTop: 4, fontSize: 12.5 }}>{hop.detail}</div>
                </div>
              ))}
            </div>

            {netIamTrace.warnings.length > 0 && (
              <div className="callout callout-warn">
                <strong>Network &amp; FinOps Warnings:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {netIamTrace.warnings.map((w, idx) => (
                    <li key={idx}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            {netIamTrace.remediations.length > 0 && (
              <div className="callout callout-err">
                <strong>Required Remediations:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {netIamTrace.remediations.map((rem, idx) => (
                    <li key={idx}>{rem}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Multi-Cloud Cost Crosswalk Panel */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  Multi-Cloud Workload Crosswalk (GCP vs AWS vs Azure)
                </h2>
                <p className="panel-subtitle">
                  Compare service equivalents and monthly spend for your current GCP workload
                  configuration across AWS and Azure.
                </p>
              </div>
              <span className="badge badge-ok">Cheapest: {multiCloud.cheapestProvider}</span>
            </div>

            <div className="row-wrap" role="group" aria-label="Multi-Cloud Compare Presets">
              <span className="field-label">Compare Preset:</span>
              {GCP_WORKLOAD_PRESETS.map((preset) => (
                <button
                  key={`mc-${preset.id}`}
                  type="button"
                  aria-pressed={gcpPresetId === preset.id}
                  className={`pill ${gcpPresetId === preset.id ? 'active' : ''}`}
                  onClick={() => handleLoadGcpPreset(preset.id)}
                >
                  {preset.title}
                </button>
              ))}
            </div>

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">${multiCloud.gcpTotalUsd.toFixed(2)}</span>
                <span className="metric-label">GCP Monthly Total</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">${multiCloud.awsTotalUsd.toFixed(2)}</span>
                <span className="metric-label">AWS Monthly Total</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">${multiCloud.azureTotalUsd.toFixed(2)}</span>
                <span className="metric-label">Azure Monthly Total</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{multiCloud.cheapestProvider}</span>
                <span className="metric-label">Lowest Monthly Spend</span>
              </div>
            </div>

            <div className="callout callout-ok">
              <strong>Multi-Cloud FinOps Takeaways:</strong>
              <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                {multiCloud.takeaways.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>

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
          className="stack"
        >
          {/* A. Global & SEA Jurisdiction Reference Matrix */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  A. Global &amp; SEA Data Privacy Jurisdiction Matrix
                </h2>
                <p className="panel-subtitle">
                  Compare statutory breach SLAs, DPO rules, cross-border safeguards, and penalties
                  across Indonesia UU PDP + PP 33/2026 (eff. Jan 16, 2027), Malaysia PDPA Amendment
                  2024, EU GDPR, Singapore PDPA, US CCPA/CPRA, US HIPAA, and EU AI Act.
                </p>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${isDone('privacy-residency-lab') ? 'btn-secondary' : 'btn-primary'}`}
                onClick={() => onCompleteActivity('privacy-residency-lab')}
              >
                {isDone('privacy-residency-lab')
                  ? 'Completed: Privacy & Residency Lab'
                  : 'Mark Privacy Lab Complete'}
              </button>
            </div>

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
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                          {item.region} | {item.effectiveNote}
                        </div>
                      </td>
                      <td>{item.regulator}</td>
                      <td>
                        <span className="badge badge-accent">
                          {item.breachNotifyRegulatorHours !== null
                            ? `${item.breachNotifyRegulatorHours}h`
                            : 'No fixed h'}
                        </span>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                          {item.breachNotifySubjectRule}
                        </div>
                      </td>
                      <td>{item.dpoRequirement}</td>
                      <td>{item.crossBorderRule}</td>
                      <td>{item.maxPenaltySummary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="row-wrap" role="group" aria-label="Inspect Jurisdiction Engineering Controls">
              <span className="field-label">Inspect Controls:</span>
              {PRIVACY_JURISDICTIONS.map((item) => (
                <button
                  key={`detail-${item.id}`}
                  type="button"
                  aria-pressed={selectedJurisdiction.id === item.id}
                  className={`pill ${selectedJurisdiction.id === item.id ? 'active' : ''}`}
                  onClick={() => setSelectedJurisdictionId(item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <div className="callout">
              <div className="row-wrap">
                <strong>{selectedJurisdiction.name}</strong>
                <span className="badge">{selectedJurisdiction.regulator}</span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12.5 }}>
                <strong>AI &amp; Profiling Rule:</strong> {selectedJurisdiction.aiProfilingRule}
              </div>
              <div style={{ marginTop: 4, fontSize: 12.5 }}>
                <strong>Sensitive Data Examples:</strong>{' '}
                {selectedJurisdiction.sensitiveDataExamples.join(', ')}
              </div>
              <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                {selectedJurisdiction.keyEngineeringControls.map((ctrl, idx) => (
                  <li key={idx}>{ctrl}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* B. Cross-Border Residency & Transfer Evaluator */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  B. Cross-Border Data Residency &amp; Transfer Evaluator
                </h2>
                <p className="panel-subtitle">
                  Test cloud region placement (Jakarta vs Singapore vs Belgium vs Iowa) against
                  Indonesia PP 71/2019 PSE, OJK/BI fintech rules, Malaysia PDPA 2024 TIAs, and EU
                  GDPR Chapter V safeguards.
                </p>
              </div>
              <span
                className={`badge ${
                  transferVerdict.status === 'compliant'
                    ? 'badge-ok'
                    : transferVerdict.status === 'conditional'
                      ? 'badge-warn'
                      : 'badge-err'
                }`}
              >
                {transferVerdict.status === 'compliant'
                  ? 'COMPLIANT'
                  : transferVerdict.status === 'conditional'
                    ? 'CONDITIONAL'
                    : 'BLOCKED'}
              </span>
            </div>

            <div className="stack">
              <div className="row-wrap" role="group" aria-label="Source Privacy Jurisdiction">
                <span className="field-label">Source Jurisdiction:</span>
                {CROSS_BORDER_SOURCES.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={transferInput.sourceJurisdiction === opt.id}
                    className={`pill ${transferInput.sourceJurisdiction === opt.id ? 'active' : ''}`}
                    onClick={() =>
                      setTransferInput((prev) => ({ ...prev, sourceJurisdiction: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="row-wrap" role="group" aria-label="Target Cloud Region">
                <span className="field-label">Target GCP Region:</span>
                {CLOUD_REGION_TARGETS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={transferInput.targetCloudRegion === opt.id}
                    className={`pill ${transferInput.targetCloudRegion === opt.id ? 'active' : ''}`}
                    onClick={() =>
                      setTransferInput((prev) => ({ ...prev, targetCloudRegion: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="row-wrap" role="group" aria-label="Industry Sector">
                <span className="field-label">Sector:</span>
                {PRIVACY_SECTORS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={transferInput.sector === opt.id}
                    className={`pill ${transferInput.sector === opt.id ? 'active' : ''}`}
                    onClick={() => setTransferInput((prev) => ({ ...prev, sector: opt.id }))}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="row-wrap" role="group" aria-label="Data Sensitivity Level">
                <span className="field-label">Data Sensitivity:</span>
                {DATA_SENSITIVITY_LEVELS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={transferInput.dataSensitivity === opt.id}
                    className={`pill ${transferInput.dataSensitivity === opt.id ? 'active' : ''}`}
                    onClick={() =>
                      setTransferInput((prev) => ({ ...prev, dataSensitivity: opt.id }))
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid-2">
                <label className="row" htmlFor="priv-cb-scc" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-cb-scc"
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
                <label className="row" htmlFor="priv-cb-consent" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-cb-consent"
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
                <label className="row" htmlFor="priv-cb-dpia" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-cb-dpia"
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
                <label className="row" htmlFor="priv-cb-cmek" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-cb-cmek"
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

            <div
              className={`callout ${
                transferVerdict.status === 'compliant'
                  ? 'callout-ok'
                  : transferVerdict.status === 'conditional'
                    ? 'callout-warn'
                    : 'callout-err'
              }`}
            >
              <div className="row-wrap">
                {transferVerdict.status === 'blocked' ? (
                  <XMarkIcon size={14} />
                ) : transferVerdict.status === 'conditional' ? (
                  <AlertTriangleIcon size={14} />
                ) : (
                  <CheckIcon size={14} />
                )}
                <strong>{transferVerdict.headline}</strong>
                <span className="spacer" />
                <span className="badge badge-accent">
                  Recommended Region: {transferVerdict.recommendedGcpRegion}
                </span>
              </div>
              <div style={{ marginTop: 6, fontSize: 12.5 }}>
                <strong>FinOps Residency Trade-off:</strong> {transferVerdict.finopsTradeoffNote}
              </div>
            </div>

            {transferVerdict.violations.length > 0 && (
              <div className="callout callout-err">
                <strong>Compliance Violations &amp; Blockers:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {transferVerdict.violations.map((v, idx) => (
                    <li key={idx}>{v}</li>
                  ))}
                </ul>
              </div>
            )}

            {transferVerdict.requiredControls.length > 0 && (
              <div className="callout">
                <strong>Required Engineering &amp; Governance Controls:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {transferVerdict.requiredControls.map((ctrl, idx) => (
                    <li key={idx}>{ctrl}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* C. 72-Hour Multi-Jurisdiction Breach Triage Simulator */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  C. 72-Hour Multi-Jurisdiction Breach Triage Simulator
                </h2>
                <p className="panel-subtitle">
                  Compute overlapping regulator &amp; data-subject notification clocks, encryption
                  safe harbors, and controller vs processor escalation duties.
                </p>
              </div>
              <span
                className={`badge ${
                  breachReport.overallUrgency === 'overdue'
                    ? 'badge-err'
                    : breachReport.overallUrgency === 'exempt-encrypted'
                      ? 'badge-ok'
                      : 'badge-warn'
                }`}
              >
                {breachReport.overallUrgency.toUpperCase()}
              </span>
            </div>

            <div className="row-wrap" role="group" aria-label="Breach Impacted Jurisdictions">
              <span className="field-label">Impacted Jurisdictions (Multi-Select):</span>
              {BREACH_TRIAGE_JURISDICTIONS.map((opt) => {
                const active = breachInput.jurisdictions.includes(opt.id);
                return (
                  <button
                    key={`breach-${opt.id}`}
                    type="button"
                    aria-pressed={active}
                    className={`pill ${active ? 'active' : ''}`}
                    onClick={() => toggleBreachJurisdiction(opt.id)}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="grid-2">
              <div className="git-action-group">
                <label className="field-label" htmlFor="priv-breach-hours">
                  Hours Since Discovery: {breachInput.hoursSinceDiscovery}h (0-96h)
                </label>
                <input
                  id="priv-breach-hours"
                  className="slider"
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
                <label className="field-label" htmlFor="privacy-affected-records">
                  Affected Records: {breachInput.affectedRecords.toLocaleString()}
                </label>
                <div className="row-wrap" role="group" aria-label="Affected Records Presets">
                  {BREACH_RECORD_PRESETS.map((presetCount) => {
                    const active = breachInput.affectedRecords === presetCount;
                    return (
                      <button
                        key={`breach-records-${presetCount}`}
                        type="button"
                        aria-pressed={active}
                        className={`pill ${active ? 'active' : ''}`}
                        onClick={() =>
                          setBreachInput((prev) => ({
                            ...prev,
                            affectedRecords: presetCount,
                          }))
                        }
                      >
                        {presetCount.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="privacy-affected-records"
                  className="input mono"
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

              <div className="git-action-group">
                <span className="field-label">Incident Risk Modifiers</span>
                <label className="row" htmlFor="priv-breach-sensitive" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-breach-sensitive"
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
                <label className="row" htmlFor="priv-breach-encrypted" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-breach-encrypted"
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
                <label className="row" htmlFor="priv-breach-processor" style={{ fontSize: 12.5 }}>
                  <input
                    id="priv-breach-processor"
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

            <div className="metric-grid">
              <div className="metric-card">
                <span className="metric-value">
                  {formatBreachUrgencyLabel(breachReport.overallUrgency)}
                </span>
                <span className="metric-label">Overall Breach Status</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">
                  {breachReport.tightestDeadlineHours !== null
                    ? `${breachReport.tightestDeadlineHours}h`
                    : 'N/A'}
                </span>
                <span className="metric-label">Tightest Regulator SLA</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{breachInput.hoursSinceDiscovery}h</span>
                <span className="metric-label">Elapsed Since Discovery</span>
              </div>
              <div className="metric-card">
                <span className="metric-value">{breachReport.deadlines.length}</span>
                <span className="metric-label">Active Jurisdictions</span>
              </div>
            </div>

            <div className="callout">
              <strong>Controller vs Processor Obligation:</strong>{' '}
              {breachReport.processorObligationNote}
            </div>

            <div className="grid-2">
              {breachReport.deadlines.map((item) => {
                const urgencyStr: string = item.urgency;
                const calloutTone = getBreachUrgencyCalloutClass(urgencyStr);
                const badgeTone = getBreachUrgencyBadgeClass(urgencyStr);
                return (
                  <div
                    key={item.jurisdictionId}
                    className={calloutTone ? `callout ${calloutTone}` : 'callout'}
                  >
                    <div className="row-wrap">
                      <strong>{item.jurisdictionName}</strong>
                      <span className={badgeTone ? `badge ${badgeTone}` : 'badge'}>
                        {formatBreachUrgencyLabel(urgencyStr)}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Regulator: {item.regulator} | SLA:{' '}
                      {item.deadlineHours !== null
                        ? `${item.deadlineHours}h`
                        : urgencyStr === 'not-notifiable'
                          ? 'Below threshold'
                          : 'Unreasonable delay'}{' '}
                      | Remaining: {formatBreachRemainingText(urgencyStr, item.hoursRemaining)}
                    </div>
                    <div className="row-wrap" style={{ marginTop: 6 }}>
                      <span
                        className={`badge ${item.mustNotifyRegulator ? 'badge-warn' : 'badge-ok'}`}
                      >
                        Regulator Notice: {item.mustNotifyRegulator ? 'REQUIRED' : 'NOT REQUIRED'}
                      </span>
                      <span
                        className={`badge ${item.mustNotifySubjects ? 'badge-warn' : 'badge-ok'}`}
                      >
                        Subject Notice: {item.mustNotifySubjects ? 'REQUIRED' : 'ASSESS/EXEMPT'}
                      </span>
                    </div>
                    <div style={{ marginTop: 6, fontSize: 12.5 }}>{item.actionSummary}</div>
                  </div>
                );
              })}
            </div>

            {breachReport.immediatePlaybook.length > 0 && (
              <div className="callout callout-warn">
                <strong>Immediate Incident Response Playbook:</strong>
                <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                  {breachReport.immediatePlaybook.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* D. DSAR Erasure / Crypto-Shredding & Multi-Country SEA PII Scrubber */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">
                  D. DSAR Erasure / Crypto-Shredding &amp; SEA Ingress PII Scrubber
                </h2>
                <p className="panel-subtitle">
                  Simulate Right-to-Erasure compliance across immutable data stores (Iceberg, Kafka,
                  RAG vectors, backups) and test local ingress PII redaction precedence.
                </p>
              </div>
              <span className={`badge ${erasureResult.overallCompliant ? 'badge-ok' : 'badge-err'}`}>
                DSAR: {erasureResult.overallCompliant ? 'COMPLIANT' : 'RESIDUAL PII LEAK'}
              </span>
            </div>

            <div className="stack">
              <div className="row-wrap" role="group" aria-label="DSAR Erasure Strategy">
                <span className="field-label">Erasure Strategy:</span>
                {ERASURE_STRATEGY_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={erasureStrategy === opt.id}
                    className={`pill ${erasureStrategy === opt.id ? 'active' : ''}`}
                    onClick={() => setErasureStrategy(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="row-wrap" role="group" aria-label="Data Stores in DSAR Scope">
                <span className="field-label">Stores in Scope:</span>
                {ERASURE_STORE_OPTIONS.map((opt) => {
                  const active = erasureStores.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      className={`pill ${active ? 'active' : ''}`}
                      onClick={() => toggleErasureStore(opt.id)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <label className="row" htmlFor="priv-audit-retention" style={{ fontSize: 12.5 }}>
                <input
                  id="priv-audit-retention"
                  type="checkbox"
                  checked={hasAuditRetentionLaw}
                  onChange={(e) => setHasAuditRetentionLaw(e.target.checked)}
                />
                Statutory Tax / AML Financial Audit Retention Law Applies (decouple ledger keys
                from profile PII)
              </label>

              <div className={`callout ${erasureResult.overallCompliant ? 'callout-ok' : 'callout-err'}`}>
                <div className="row-wrap">
                  <strong>{erasureResult.engineeringVerdict}</strong>
                  {erasureResult.residualLeakStores.length > 0 && (
                    <span className="badge badge-err">
                      Leaks: {erasureResult.residualLeakStores.join(', ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="table-scroll">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Data Store</th>
                      <th>Erased</th>
                      <th>DSAR Status</th>
                      <th>Architecture Outcome</th>
                    </tr>
                  </thead>
                  <tbody>
                    {erasureResult.outcomes.map((row) => (
                      <tr key={row.store}>
                        <td>
                          <strong>{row.label}</strong>
                        </td>
                        <td>
                          <span className={`badge ${row.erased ? 'badge-ok' : 'badge-err'}`}>
                            {row.erased ? 'ERASED' : 'RETAINED'}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${row.compliant ? 'badge-ok' : 'badge-err'}`}>
                            {row.compliant ? 'PASS' : 'LEAK'}
                          </span>
                        </td>
                        <td>{row.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Multi-Country SEA & Global PII Scrubber */}
              <div className="git-action-group">
                <div className="row-wrap" role="group" aria-label="SEA PII Sample Payloads">
                  <span className="field-label">Multi-Country SEA &amp; Global PII Scrubber:</span>
                  {PII_SCRUB_SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      className="pill"
                      onClick={() => setRawPiiLog(sample.text)}
                    >
                      Load: {sample.label}
                    </button>
                  ))}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="priv-pii-raw">
                    Raw Log / Support Ticket Input (Precedence: Luhn PAN -&gt; ID NIK -&gt; ID NPWP
                    -&gt; MY MyKad -&gt; Phone -&gt; Email)
                  </label>
                  <textarea
                    id="priv-pii-raw"
                    className="input mono"
                    rows={3}
                    value={rawPiiLog}
                    onChange={(e) => setRawPiiLog(e.target.value)}
                    placeholder="Paste synthetic support log with NIK, NPWP, MyKad, PAN, phone, or email..."
                  />
                </div>

                <div className="row-wrap">
                  <span
                    className={`badge ${piiScrubResult.totalRedacted > 0 ? 'badge-ok' : 'badge-warn'}`}
                  >
                    Total Redacted: {piiScrubResult.totalRedacted}
                  </span>
                  {piiScrubResult.matches.map((match) => (
                    <span key={match.kind} className="badge badge-accent">
                      {match.kind}: {match.count} ({match.maskedToken})
                    </span>
                  ))}
                </div>

                <pre className="code-block">{piiScrubResult.redactedText}</pre>

                {piiScrubResult.warnings.length > 0 && (
                  <div className="callout callout-warn">
                    <strong>Scrubber Notes:</strong>
                    <ul className="lesson-bullets" style={{ marginTop: 6 }}>
                      {piiScrubResult.warnings.map((warn, idx) => (
                        <li key={idx}>{warn}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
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
