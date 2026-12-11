// Pure, Node-safe teaching model for chapter 0.1 (Linux networking + cgroup memory).
// No React, no browser globals: every function here is deterministic and unit-tested.

import type { MemoryBudgetPreset } from '../curriculum/types';

export const LINUX_NET_VISUAL_ID = 'flow-ch-0-1-net-tls';
export const LINUX_MEMORY_VISUAL_ID = 'struct-0-1-cgroup-memory';

export function isLinuxVisualId(id: string): boolean {
  return id === LINUX_NET_VISUAL_ID || id === LINUX_MEMORY_VISUAL_ID;
}

export const LINUX_COPY = {
  net: {
    title: 'One HTTPS request, hop by hop',
    subtitle: 'DNS finds the address, TCP opens the socket, TLS proves who answered. Pick a scenario and step through it.',
  },
  memory: {
    title: 'cgroup memory: High throttles, Max kills',
    subtitle: 'Grow the heap, fill page cache, reclaim, and watch where the kernel stalls or sends SIGKILL.',
  },
} as const;

/* ------------------------------------------------------------------ */
/* Network sequence: DNS -> TCP -> TLS -> chain verification -> data   */
/* ------------------------------------------------------------------ */

export type NetActorId = 'app' | 'dns' | 'server' | 'trust';
export type NetPhase = 'dns' | 'tcp' | 'tls' | 'verify' | 'data';
export type NetOutcome = 'ok' | 'fail';

export interface NetActor {
  id: NetActorId;
  label: string;
  sublabel: string;
}

export interface NetMessage {
  id: string;
  from: NetActorId;
  to: NetActorId;
  label: string;
  phase: NetPhase;
  outcome: NetOutcome;
  title: string;
  detail: string;
  evidence?: string;
}

export interface NetScenario {
  id: string;
  label: string;
  result: 'success' | 'failure';
  resultLabel: string;
  resultDetail: string;
  serverLabel?: string;
  serverSublabel?: string;
  messages: NetMessage[];
}

export const NET_ACTORS: readonly NetActor[] = [
  { id: 'app', label: 'App', sublabel: 'python / node' },
  { id: 'dns', label: 'DNS', sublabel: 'resolv.conf' },
  { id: 'server', label: 'Server', sublabel: 'listener :443' },
  { id: 'trust', label: 'CA store', sublabel: 'root bundle' },
];

export const NET_PHASES: readonly { id: NetPhase; label: string }[] = [
  { id: 'dns', label: 'DNS' },
  { id: 'tcp', label: 'TCP' },
  { id: 'tls', label: 'TLS' },
  { id: 'verify', label: 'Verify' },
  { id: 'data', label: 'Data' },
];

const TCP_OK = (prefix: string, ip: string, port: number): NetMessage[] => [
  {
    id: `${prefix}-syn`,
    from: 'app',
    to: 'server',
    label: 'SYN',
    phase: 'tcp',
    outcome: 'ok',
    title: 'Open the socket',
    detail: `The kernel picks an ephemeral port and sends SYN to ${ip}:${port}.`,
    evidence: 'ss -tn state syn-sent',
  },
  {
    id: `${prefix}-synack`,
    from: 'server',
    to: 'app',
    label: 'SYN-ACK',
    phase: 'tcp',
    outcome: 'ok',
    title: 'A listener answers',
    detail: `Something is bound to 0.0.0.0:${port}, so the remote kernel replies SYN-ACK.`,
  },
  {
    id: `${prefix}-ack`,
    from: 'app',
    to: 'server',
    label: 'ACK',
    phase: 'tcp',
    outcome: 'ok',
    title: 'Handshake complete',
    detail: 'One round trip spent. The socket is now ESTABLISHED on both sides.',
  },
];

export const NET_SCENARIOS: readonly NetScenario[] = [
  {
    id: 'verified',
    label: 'Verified HTTPS',
    result: 'success',
    resultLabel: 'Encrypted and verified',
    resultDetail: 'Every hop succeeded and the chain ends at a root you trust. Nothing was weakened to get here.',
    messages: [
      {
        id: 'v-query',
        from: 'app',
        to: 'dns',
        label: 'A? api.corp.dev',
        phase: 'dns',
        outcome: 'ok',
        title: 'Ask the resolver',
        detail: 'glibc reads /etc/resolv.conf. Inside Docker that points at the embedded resolver, 127.0.0.11.',
        evidence: 'getent hosts api.corp.dev',
      },
      {
        id: 'v-answer',
        from: 'dns',
        to: 'app',
        label: 'A 10.20.0.15',
        phase: 'dns',
        outcome: 'ok',
        title: 'Address returned',
        detail: 'The name maps to an IP. Remember: localhost inside a container is the container, not the WSL2 host.',
      },
      ...TCP_OK('v', '10.20.0.15', 443),
      {
        id: 'v-hello',
        from: 'app',
        to: 'server',
        label: 'ClientHello + SNI',
        phase: 'tls',
        outcome: 'ok',
        title: 'Offer TLS 1.3',
        detail: 'The client sends ciphers, a key share, and the hostname it expects (SNI).',
      },
      {
        id: 'v-chain',
        from: 'server',
        to: 'app',
        label: 'ServerHello + cert chain',
        phase: 'tls',
        outcome: 'ok',
        title: 'Leaf plus intermediates',
        detail: 'The server returns its leaf and intermediate certificates and proves it holds the private key.',
        evidence: 'openssl s_client -connect api.corp.dev:443 -showcerts',
      },
      {
        id: 'v-check',
        from: 'app',
        to: 'trust',
        label: 'Who signed this?',
        phase: 'verify',
        outcome: 'ok',
        title: 'Walk the chain',
        detail: 'Signatures, hostname, and expiry are checked up to a root in the bundle (certifi, SSL_CERT_FILE, NODE_EXTRA_CA_CERTS).',
      },
      {
        id: 'v-trusted',
        from: 'trust',
        to: 'app',
        label: 'Root trusted',
        phase: 'verify',
        outcome: 'ok',
        title: 'Chain anchored',
        detail: 'A trusted root signs the chain, so the session keys are bound to the real server.',
      },
      {
        id: 'v-data',
        from: 'app',
        to: 'server',
        label: 'Encrypted request',
        phase: 'data',
        outcome: 'ok',
        title: 'Application data',
        detail: 'HTTP now flows over a verified, encrypted socket.',
      },
    ],
  },
  {
    id: 'nxdomain',
    label: 'DNS: unknown name',
    result: 'failure',
    resultLabel: 'Stops at DNS: ENOTFOUND',
    resultDetail: 'Advertise a host-reachable name (for example a localhost:9094 listener) or run the client on the same Docker network.',
    messages: [
      {
        id: 'n-query',
        from: 'app',
        to: 'dns',
        label: 'A? kafka',
        phase: 'dns',
        outcome: 'ok',
        title: 'Lookup from the host',
        detail: 'A process on the WSL2 host asks for `kafka`, a name that only exists on the Docker network.',
      },
      {
        id: 'n-nx',
        from: 'dns',
        to: 'app',
        label: 'NXDOMAIN',
        phase: 'dns',
        outcome: 'fail',
        title: 'Name not found',
        detail: 'The host resolver has never heard of it. No packet ever leaves for the broker.',
        evidence: 'getaddrinfo ENOTFOUND kafka',
      },
    ],
  },
  {
    id: 'refused',
    label: 'TCP: refused',
    result: 'failure',
    resultLabel: 'Stops at TCP: ECONNREFUSED',
    resultDetail: 'Bind the server to 0.0.0.0 and publish the port (-p 8443:8443). Confirm with ss -ltnp.',
    messages: [
      {
        id: 'r-query',
        from: 'app',
        to: 'dns',
        label: 'A? api.local',
        phase: 'dns',
        outcome: 'ok',
        title: 'Ask the resolver',
        detail: 'Docker DNS knows the service name, so this part works.',
      },
      {
        id: 'r-answer',
        from: 'dns',
        to: 'app',
        label: 'A 172.18.0.4',
        phase: 'dns',
        outcome: 'ok',
        title: 'Address returned',
        detail: 'A valid container IP comes back.',
      },
      {
        id: 'r-syn',
        from: 'app',
        to: 'server',
        label: 'SYN',
        phase: 'tcp',
        outcome: 'ok',
        title: 'Open the socket',
        detail: 'The client sends SYN to 172.18.0.4:8443.',
      },
      {
        id: 'r-rst',
        from: 'server',
        to: 'app',
        label: 'RST',
        phase: 'tcp',
        outcome: 'fail',
        title: 'Connection refused',
        detail: 'Nothing listens there: the server bound 127.0.0.1 inside its container, or the port is not published. The kernel answers RST.',
        evidence: 'ECONNREFUSED 172.18.0.4:8443',
      },
    ],
  },
  {
    id: 'proxy',
    label: 'TLS: corporate proxy',
    result: 'failure',
    resultLabel: 'Fails closed at verify',
    resultDetail: 'Export the corporate root PEM and point SSL_CERT_FILE, NODE_EXTRA_CA_CERTS, or pip --cert at it. Never set strict-ssl=false.',
    serverLabel: 'Proxy',
    serverSublabel: 're-signs TLS',
    messages: [
      {
        id: 'p-query',
        from: 'app',
        to: 'dns',
        label: 'A? pypi.org',
        phase: 'dns',
        outcome: 'ok',
        title: 'Ask the resolver',
        detail: 'Public name, normal lookup.',
      },
      {
        id: 'p-answer',
        from: 'dns',
        to: 'app',
        label: 'A 151.101.0.223',
        phase: 'dns',
        outcome: 'ok',
        title: 'Address returned',
        detail: 'Traffic to this IP is routed through the corporate VPN.',
      },
      ...TCP_OK('p', '151.101.0.223', 443),
      {
        id: 'p-hello',
        from: 'app',
        to: 'server',
        label: 'ClientHello + SNI',
        phase: 'tls',
        outcome: 'ok',
        title: 'Intercepted',
        detail: 'A TLS-inspecting proxy accepts the connection and answers in place of the real server.',
      },
      {
        id: 'p-chain',
        from: 'server',
        to: 'app',
        label: 'Cert signed by Corp CA',
        phase: 'tls',
        outcome: 'ok',
        title: 'Re-signed chain',
        detail: 'The proxy mints a certificate for pypi.org, signed by a private corporate root.',
      },
      {
        id: 'p-check',
        from: 'app',
        to: 'trust',
        label: 'Who signed this?',
        phase: 'verify',
        outcome: 'ok',
        title: 'Walk the chain',
        detail: 'The client looks for the corporate root in certifi or the Node bundle.',
      },
      {
        id: 'p-unknown',
        from: 'trust',
        to: 'app',
        label: 'Unknown issuer',
        phase: 'verify',
        outcome: 'fail',
        title: 'Fail closed',
        detail: 'The root is missing, so verification stops and the socket closes before any data is sent. This is the protection working.',
        evidence: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
      },
    ],
  },
];

export function getNetScenario(id: string): NetScenario {
  return NET_SCENARIOS.find((s) => s.id === id) ?? NET_SCENARIOS[0];
}

export function getNetActors(scenario: NetScenario): NetActor[] {
  return NET_ACTORS.map((actor) =>
    actor.id === 'server'
      ? {
          ...actor,
          label: scenario.serverLabel ?? actor.label,
          sublabel: scenario.serverSublabel ?? actor.sublabel,
        }
      : { ...actor },
  );
}

export function actorIndex(id: NetActorId): number {
  return NET_ACTORS.findIndex((a) => a.id === id);
}

export function actorLabel(scenario: NetScenario, id: NetActorId): string {
  return getNetActors(scenario).find((a) => a.id === id)?.label ?? id;
}

export interface ArrowGeometry {
  leftPct: number;
  widthPct: number;
  direction: 'right' | 'left';
}

/** Center-to-center geometry between two lifelines, in percent of the row width. */
export function arrowGeometry(from: NetActorId, to: NetActorId, laneCount = NET_ACTORS.length): ArrowGeometry {
  const center = (idx: number) => ((idx + 0.5) / laneCount) * 100;
  const a = center(actorIndex(from));
  const b = center(actorIndex(to));
  return {
    leftPct: round2(Math.min(a, b)),
    widthPct: round2(Math.abs(b - a)),
    direction: b >= a ? 'right' : 'left',
  };
}

export function clampStep(step: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(step)) return 0;
  return Math.min(Math.max(Math.trunc(step), 0), length - 1);
}

export type PhaseState = 'pending' | 'active' | 'done' | 'failed' | 'skipped';

export function phaseProgress(scenario: NetScenario, step: number): { id: NetPhase; label: string; state: PhaseState }[] {
  const current = clampStep(step, scenario.messages.length);
  const revealed = scenario.messages.slice(0, current + 1);
  const failed = revealed.some((m) => m.outcome === 'fail');
  const atEnd = current === scenario.messages.length - 1;
  const currentPhase = scenario.messages[current]?.phase;

  return NET_PHASES.map(({ id, label }) => {
    const all = scenario.messages.filter((m) => m.phase === id);
    const seen = revealed.filter((m) => m.phase === id);
    let state: PhaseState;
    if (seen.some((m) => m.outcome === 'fail')) state = 'failed';
    else if (seen.length === 0) state = failed || (atEnd && all.length === 0) ? 'skipped' : 'pending';
    else if ((id === currentPhase && !atEnd) || seen.length < all.length) state = 'active';
    else state = 'done';
    return { id, label, state };
  });
}

/* ------------------------------------------------------------------ */
/* cgroup v2 memory model: MemoryHigh reclaim/throttle, MemoryMax OOM  */
/* ------------------------------------------------------------------ */

export const MEM_STEP = 128;
export const CACHE_FLOOR = 32;
export const ANON_FLOOR = 96;

export interface MemLimits {
  unit: string;
  high: number;
  ceiling: number;
  ceilingKind: 'cgroup-max' | 'host-ram';
  highLabel: string;
  ceilingLabel: string;
}

export type MemEvent =
  | 'steady'
  | 'grew'
  | 'cache-grew'
  | 'high-reclaim'
  | 'throttled'
  | 'reclaimed'
  | 'freed'
  | 'oom'
  | 'restarted';

export type MemAction = 'grow-heap' | 'read-files' | 'reclaim' | 'free-heap' | 'restart';

export interface MemState {
  anon: number;
  cache: number;
  kernel: number;
  killed: boolean;
  event: MemEvent;
}

export type MemStatus = 'ok' | 'pressure' | 'oom';

function segmentValue(preset: MemoryBudgetPreset, key: 'anon' | 'cache' | 'kernel'): number {
  const seg = preset.segments.find((s) => s.id.includes(key));
  return Math.max(0, Math.round(seg?.value ?? 0));
}

export function memSegmentDetail(preset: MemoryBudgetPreset, key: 'anon' | 'cache' | 'kernel'): string | undefined {
  return preset.segments.find((s) => s.id.includes(key))?.detail;
}

export function limitsFromPreset(preset: MemoryBudgetPreset): MemLimits {
  const hasMax = typeof preset.hardThreshold === 'number' && preset.hardThreshold > 0;
  const ceiling = hasMax ? (preset.hardThreshold as number) : preset.totalCapacity;
  const high = Math.min(preset.softThreshold ?? ceiling, ceiling);
  return {
    unit: preset.unit,
    high,
    ceiling,
    ceilingKind: hasMax ? 'cgroup-max' : 'host-ram',
    highLabel: `MemoryHigh ${high}`,
    ceilingLabel: hasMax ? `MemoryMax ${ceiling}` : `Host RAM ${ceiling}`,
  };
}

export function memTotal(state: Pick<MemState, 'anon' | 'cache' | 'kernel'>): number {
  return state.anon + state.cache + state.kernel;
}

export function initMemState(preset: MemoryBudgetPreset, limits: MemLimits = limitsFromPreset(preset)): MemState {
  const base = {
    anon: segmentValue(preset, 'anon'),
    cache: segmentValue(preset, 'cache'),
    kernel: segmentValue(preset, 'kernel'),
  };
  const total = memTotal(base);
  const killed = total > limits.ceiling;
  return { ...base, killed, event: killed ? 'oom' : total > limits.high ? 'throttled' : 'steady' };
}

/** Kernel response after usage changes: reclaim cache above High, kill above the ceiling. */
function settle(next: Omit<MemState, 'event' | 'killed'>, limits: MemLimits, base: MemEvent): MemState {
  let { cache } = next;
  let reclaimed = 0;
  const over = memTotal(next) - limits.high;
  if (over > 0) {
    reclaimed = Math.min(Math.max(cache - CACHE_FLOOR, 0), over);
    cache -= reclaimed;
  }
  const settled = { ...next, cache };
  const total = memTotal(settled);
  if (total > limits.ceiling) return { ...settled, killed: true, event: 'oom' };
  if (total > limits.high) return { ...settled, killed: false, event: 'throttled' };
  if (reclaimed > 0) return { ...settled, killed: false, event: 'high-reclaim' };
  return { ...settled, killed: false, event: base };
}

export function restartMemState(initial: MemState, limits: MemLimits): MemState {
  if (memTotal(initial) <= limits.ceiling) return { ...initial, killed: false, event: 'restarted' };
  const anon = Math.max(ANON_FLOOR, limits.ceiling - initial.cache - initial.kernel - 2 * MEM_STEP);
  const settled = settle({ anon, cache: initial.cache, kernel: initial.kernel }, limits, 'restarted');
  if (settled.killed) {
    return { anon: ANON_FLOOR, cache: CACHE_FLOOR, kernel: initial.kernel, killed: false, event: 'restarted' };
  }
  return { ...settled, event: 'restarted' };
}

export function applyMemAction(state: MemState, action: MemAction, limits: MemLimits, initial: MemState): MemState {
  if (action === 'restart') return restartMemState(initial, limits);
  if (state.killed) return state;
  const { anon, cache, kernel } = state;
  switch (action) {
    case 'grow-heap':
      return settle({ anon: anon + MEM_STEP, cache, kernel }, limits, 'grew');
    case 'read-files':
      return settle({ anon, cache: cache + MEM_STEP, kernel }, limits, 'cache-grew');
    case 'reclaim': {
      const next = settle({ anon, cache: Math.min(cache, CACHE_FLOOR), kernel }, limits, 'reclaimed');
      return next.event === 'throttled' ? next : { ...next, event: 'reclaimed' };
    }
    case 'free-heap':
      return settle({ anon: Math.max(ANON_FLOOR, anon - MEM_STEP), cache, kernel }, limits, 'freed');
    default:
      return state;
  }
}

export function classifyMem(state: MemState, limits: MemLimits): MemStatus {
  if (state.killed) return 'oom';
  return memTotal(state) > limits.high ? 'pressure' : 'ok';
}

/** Fixed chart scale per scenario so threshold lines never move while you interact. */
export function memScaleMax(limits: MemLimits, initial: MemState): number {
  const raw = Math.max(limits.ceiling * 1.22, memTotal(initial) * 1.05, limits.ceiling + MEM_STEP * 2);
  return Math.ceil(raw / 64) * 64;
}

export function memPct(value: number, scale: number): number {
  if (!(scale > 0) || !Number.isFinite(value)) return 0;
  return round2(Math.min(Math.max(value / scale, 0), 1) * 100);
}

export function describeMemEvent(state: MemState, limits: MemLimits): string {
  const u = limits.unit;
  switch (state.event) {
    case 'grew':
      return `Heap grew by ${MEM_STEP} ${u}. Anonymous pages cannot be reclaimed without swap.`;
    case 'cache-grew':
      return 'File reads filled page cache. These clean pages can be dropped at any time.';
    case 'high-reclaim':
      return 'Crossed MemoryHigh, so the kernel reclaimed page cache to get back under it. No stall yet.';
    case 'throttled':
      return 'Above MemoryHigh with little left to reclaim: allocations are throttled and latency stalls.';
    case 'reclaimed':
      return 'Clean page cache dropped down to the active working set.';
    case 'freed':
      return `Heap released ${MEM_STEP} ${u}. Streaming in chunks keeps anon memory flat.`;
    case 'oom':
      return limits.ceilingKind === 'cgroup-max'
        ? 'MemoryMax reached and reclaim could not cover it. The cgroup OOM killer sent SIGKILL: Exit 137 (128 + 9).'
        : 'No MemoryMax, so usage reached host RAM. The global OOM killer picks the highest oom_score, which may be Postgres.';
    case 'restarted':
      return 'Fresh worker started. Grow the heap to find the limit.';
    case 'steady':
    default:
      return 'memory.current sits below MemoryHigh. Page cache is a free cushion.';
  }
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
