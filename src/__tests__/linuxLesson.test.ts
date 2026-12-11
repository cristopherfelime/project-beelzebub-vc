import { describe, it, expect } from 'vitest';
import type { MemoryBudgetPreset } from '../curriculum/types';
import {
  ANON_FLOOR,
  CACHE_FLOOR,
  LINUX_MEMORY_VISUAL_ID,
  LINUX_NET_VISUAL_ID,
  MEM_STEP,
  NET_ACTORS,
  NET_SCENARIOS,
  applyMemAction,
  arrowGeometry,
  clampStep,
  classifyMem,
  describeMemEvent,
  getNetActors,
  getNetScenario,
  initMemState,
  isLinuxVisualId,
  limitsFromPreset,
  memPct,
  memScaleMax,
  memTotal,
  phaseProgress,
  type MemState,
} from '../engines/linuxLesson';

function preset(over: Partial<MemoryBudgetPreset> & { anon: number; cache: number; kernel: number }): MemoryBudgetPreset {
  const { anon, cache, kernel, ...rest } = over;
  return {
    id: 'p',
    label: 'P',
    totalCapacity: 1536,
    unit: 'MiB',
    softThreshold: 1200,
    hardThreshold: 1536,
    status: 'nominal',
    statusLabel: 'ok',
    caption: 'c',
    segments: [
      { id: 'anon-heap', label: 'Anon', value: anon },
      { id: 'page-cache', label: 'Cache', value: cache },
      { id: 'kernel-slab', label: 'Kernel', value: kernel },
    ],
    ...rest,
  };
}

const HEALTHY = preset({ anon: 580, cache: 310, kernel: 140 });
const LEAKING = preset({ anon: 1380, cache: 220, kernel: 260, status: 'critical' });
const NO_MAX = preset({ anon: 1020, cache: 210, kernel: 170, hardThreshold: undefined, status: 'watch' });

describe('linuxLesson visual ids', () => {
  it('recognises both chapter 0.1 visuals only', () => {
    expect(isLinuxVisualId(LINUX_NET_VISUAL_ID)).toBe(true);
    expect(isLinuxVisualId(LINUX_MEMORY_VISUAL_ID)).toBe(true);
    expect(isLinuxVisualId('flow-ch-0-2-anything')).toBe(false);
  });
});

describe('linuxLesson network sequence', () => {
  it('every message is a real directed hop between two distinct known actors', () => {
    const ids = new Set(NET_ACTORS.map((a) => a.id));
    for (const scenario of NET_SCENARIOS) {
      expect(scenario.messages.length).toBeGreaterThan(1);
      for (const m of scenario.messages) {
        expect(ids.has(m.from)).toBe(true);
        expect(ids.has(m.to)).toBe(true);
        expect(m.from).not.toBe(m.to);
        expect(m.label.length).toBeLessThanOrEqual(26);
      }
      expect(new Set(scenario.messages.map((m) => m.id)).size).toBe(scenario.messages.length);
    }
  });

  it('includes one success and DNS / TCP / TLS failure scenarios that stop at the failing hop', () => {
    const success = NET_SCENARIOS.filter((s) => s.result === 'success');
    expect(success).toHaveLength(1);
    expect(success[0].messages.every((m) => m.outcome === 'ok')).toBe(true);

    const failures = NET_SCENARIOS.filter((s) => s.result === 'failure');
    expect(failures.map((s) => s.messages[s.messages.length - 1].phase).sort()).toEqual(['dns', 'tcp', 'verify']);
    for (const s of failures) {
      const failIdx = s.messages.findIndex((m) => m.outcome === 'fail');
      expect(failIdx).toBe(s.messages.length - 1);
    }
  });

  it('TCP handshakes are SYN -> SYN-ACK -> ACK with correct direction', () => {
    const verified = getNetScenario('verified');
    const tcp = verified.messages.filter((m) => m.phase === 'tcp');
    expect(tcp.map((m) => m.label)).toEqual(['SYN', 'SYN-ACK', 'ACK']);
    expect(tcp.map((m) => `${m.from}>${m.to}`)).toEqual(['app>server', 'server>app', 'app>server']);
  });

  it('computes center-to-center arrow geometry and direction', () => {
    expect(arrowGeometry('app', 'dns')).toEqual({ leftPct: 12.5, widthPct: 25, direction: 'right' });
    expect(arrowGeometry('trust', 'app')).toEqual({ leftPct: 12.5, widthPct: 75, direction: 'left' });
    expect(arrowGeometry('server', 'app').direction).toBe('left');
  });

  it('relabels the server lane for the proxy scenario and falls back to the first scenario', () => {
    expect(getNetActors(getNetScenario('proxy')).find((a) => a.id === 'server')?.label).toBe('Proxy');
    expect(getNetActors(getNetScenario('verified')).find((a) => a.id === 'server')?.label).toBe('Server');
    expect(getNetScenario('nope').id).toBe(NET_SCENARIOS[0].id);
  });

  it('clamps steps safely', () => {
    expect(clampStep(-3, 5)).toBe(0);
    expect(clampStep(9, 5)).toBe(4);
    expect(clampStep(Number.NaN, 5)).toBe(0);
    expect(clampStep(2, 0)).toBe(0);
  });

  it('tracks phase progress for success and failure', () => {
    const verified = getNetScenario('verified');
    const start = phaseProgress(verified, 0);
    expect(start.map((p) => p.state)).toEqual(['active', 'pending', 'pending', 'pending', 'pending']);
    const end = phaseProgress(verified, verified.messages.length - 1);
    expect(end.every((p) => p.state === 'done')).toBe(true);

    const refused = getNetScenario('refused');
    const failed = phaseProgress(refused, refused.messages.length - 1);
    expect(failed.map((p) => p.state)).toEqual(['done', 'failed', 'skipped', 'skipped', 'skipped']);
  });
});

describe('linuxLesson cgroup memory model', () => {
  it('derives limits, including host RAM when MemoryMax is absent', () => {
    expect(limitsFromPreset(HEALTHY)).toMatchObject({ high: 1200, ceiling: 1536, ceilingKind: 'cgroup-max' });
    expect(limitsFromPreset(NO_MAX)).toMatchObject({ high: 1200, ceiling: 1536, ceilingKind: 'host-ram' });
  });

  it('initialises existing scenarios faithfully', () => {
    const healthy = initMemState(HEALTHY);
    expect(memTotal(healthy)).toBe(1030);
    expect(classifyMem(healthy, limitsFromPreset(HEALTHY))).toBe('ok');

    const leak = initMemState(LEAKING);
    expect(leak.killed).toBe(true);
    expect(classifyMem(leak, limitsFromPreset(LEAKING))).toBe('oom');

    const stall = initMemState(NO_MAX);
    expect(stall.event).toBe('throttled');
    expect(classifyMem(stall, limitsFromPreset(NO_MAX))).toBe('pressure');
  });

  it('page cache is reclaimed before anything is killed', () => {
    const limits = limitsFromPreset(HEALTHY);
    const initial = initMemState(HEALTHY);
    let s: MemState = initial;
    for (let i = 0; i < 20; i += 1) s = applyMemAction(s, 'read-files', limits, initial);
    expect(s.killed).toBe(false);
    expect(memTotal(s)).toBeLessThanOrEqual(limits.high);
    expect(s.event).toBe('high-reclaim');
  });

  it('heap growth throttles above High, then OOM-kills past Max', () => {
    const limits = limitsFromPreset(HEALTHY);
    const initial = initMemState(HEALTHY);
    let s: MemState = initial;
    const events: string[] = [];
    for (let i = 0; i < 20 && !s.killed; i += 1) {
      s = applyMemAction(s, 'grow-heap', limits, initial);
      events.push(s.event);
    }
    expect(events).toContain('throttled');
    expect(s.killed).toBe(true);
    expect(s.event).toBe('oom');
    expect(s.cache).toBe(CACHE_FLOOR);
    expect(describeMemEvent(s, limits)).toContain('Exit 137');
    // killed workers ignore further actions until restarted
    expect(applyMemAction(s, 'grow-heap', limits, initial)).toBe(s);
  });

  it('reclaim, free and restart behave predictably', () => {
    const limits = limitsFromPreset(HEALTHY);
    const initial = initMemState(HEALTHY);
    const reclaimed = applyMemAction(initial, 'reclaim', limits, initial);
    expect(reclaimed.cache).toBe(CACHE_FLOOR);
    expect(reclaimed.event).toBe('reclaimed');

    const freed = applyMemAction(initial, 'free-heap', limits, initial);
    expect(freed.anon).toBe(initial.anon - MEM_STEP);
    let floor: MemState = freed;
    for (let i = 0; i < 10; i += 1) floor = applyMemAction(floor, 'free-heap', limits, initial);
    expect(floor.anon).toBe(ANON_FLOOR);

    const leakLimits = limitsFromPreset(LEAKING);
    const leakInitial = initMemState(LEAKING);
    const revived = applyMemAction(leakInitial, 'restart', leakLimits, leakInitial);
    expect(revived.killed).toBe(false);
    expect(revived.event).toBe('restarted');
    expect(memTotal(revived)).toBeLessThanOrEqual(leakLimits.ceiling);
  });

  it('global OOM wording when no MemoryMax exists', () => {
    const limits = limitsFromPreset(NO_MAX);
    const initial = initMemState(NO_MAX);
    let s: MemState = initial;
    for (let i = 0; i < 10 && !s.killed; i += 1) s = applyMemAction(s, 'grow-heap', limits, initial);
    expect(s.killed).toBe(true);
    expect(describeMemEvent(s, limits)).toContain('global OOM');
  });

  it('uses a fixed chart scale that keeps thresholds and kills on screen', () => {
    const limits = limitsFromPreset(LEAKING);
    const initial = initMemState(LEAKING);
    const scale = memScaleMax(limits, initial);
    expect(scale % 64).toBe(0);
    expect(scale).toBeGreaterThan(memTotal(initial));
    expect(scale).toBeGreaterThanOrEqual(limits.ceiling + 2 * MEM_STEP);
    expect(memPct(limits.ceiling, scale)).toBeLessThan(90);
    expect(memPct(-5, scale)).toBe(0);
    expect(memPct(scale * 2, scale)).toBe(100);
    expect(memPct(10, 0)).toBe(0);
  });
});
