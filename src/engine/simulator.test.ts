import { describe, expect, it } from 'vitest';
import {
  createInitialSimState,
  hasCycle,
  stepAutoScaling,
  stepSimulation,
  wouldCreateCycle,
} from './simulator';
import { evaluateChallenge, SYSTEM_CHALLENGES } from './challenges';
import { SIM_TEMPLATES } from './templates';
import { decodeArchitectureFromHash, encodeArchitectureToHash } from './share';
import type { ArchEdge, ArchNode, ChaosState } from './types';

const baseChaos: ChaosState = {
  trafficMultiplier: 1,
  cacheWarmth: 1,
  slowWorkers: false,
};

describe('System Design Simulator engine', () => {
  it('routes traffic through all built-in templates cleanly under baseline load', () => {
    for (const tpl of SIM_TEMPLATES) {
      const { result } = stepSimulation(
        tpl.nodes,
        tpl.edges,
        { ...baseChaos, trafficMultiplier: tpl.defaultTrafficMultiplier },
        createInitialSimState(),
      );
      expect(result.totalIncomingRps).toBeGreaterThan(0);
      expect(result.throughputRps).toBeGreaterThan(0);
      expect(result.availabilityPct).toBeGreaterThan(90);
      expect(result.p95Ms).toBeGreaterThan(result.p50Ms - 1);
      expect(result.totalCostMonthly).toBeGreaterThan(0);
    }
  });

  it('offloads downstream DB load when Redis cache hit rate is high', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 1000,
        },
      },
      {
        id: 'cache',
        position: { x: 200, y: 0 },
        data: {
          label: 'Redis',
          kind: 'cache',
          replicas: 1,
          capacityPerReplica: 5000,
          baseLatencyMs: 2,
          hitRate: 0.8,
          costPerReplica: 50,
        },
      },
      {
        id: 'db',
        position: { x: 400, y: 0 },
        data: {
          label: 'DB',
          kind: 'db',
          replicas: 1,
          capacityPerReplica: 500,
          baseLatencyMs: 12,
          costPerReplica: 150,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'cache' },
      { id: 'e2', source: 'cache', target: 'db' },
    ];

    const warm = stepSimulation(nodes, edges, baseChaos, createInitialSimState()).result;
    const cold = stepSimulation(
      nodes,
      edges,
      { ...baseChaos, cacheWarmth: 0.1 },
      createInitialSimState(),
    ).result;

    expect(warm.nodes.db.incomingRps).toBeCloseTo(200, 0);
    expect(cold.nodes.db.incomingRps).toBeGreaterThan(warm.nodes.db.incomingRps * 3);
    expect(cold.errorRate).toBeGreaterThan(warm.errorRate);
  });

  it('accumulates queue backlog and drops overflow when workers cannot keep up', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 500,
        },
      },
      {
        id: 'q',
        position: { x: 200, y: 0 },
        data: {
          label: 'Queue',
          kind: 'queue',
          replicas: 1,
          capacityPerReplica: 2000,
          baseLatencyMs: 2,
          maxQueueDepth: 200,
          costPerReplica: 50,
        },
      },
      {
        id: 'w',
        position: { x: 400, y: 0 },
        data: {
          label: 'Worker',
          kind: 'worker',
          replicas: 1,
          capacityPerReplica: 100,
          baseLatencyMs: 20,
          costPerReplica: 40,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'q' },
      { id: 'e2', source: 'q', target: 'w' },
    ];

    let state = createInitialSimState();
    let lastResult;
    for (let i = 0; i < 6; i++) {
      const step = stepSimulation(nodes, edges, baseChaos, state, 0.5);
      state = step.nextState;
      lastResult = step.result;
    }

    expect(lastResult!.nodes.q.queueDepth).toBe(200);
    expect(lastResult!.nodes.q.droppedRps).toBeGreaterThan(0);
    expect(lastResult!.findings.some((f) => f.severity === 'critical')).toBe(true);
  });

  it('drops traffic and emits critical finding when primary DB is killed', () => {
    const tpl = SIM_TEMPLATES[0];
    const killedNodes = tpl.nodes.map((node) =>
      node.id === 'db' ? { ...node, data: { ...node.data, failed: true } } : node,
    );
    const { result } = stepSimulation(killedNodes, tpl.edges, baseChaos, createInitialSimState());
    expect(result.nodes.db.status).toBe('failed');
    expect(result.errorRate).toBeGreaterThan(0.3);
    expect(result.findings.some((f) => f.title.includes('offline'))).toBe(true);
  });

  it('round-trips architectures through shareable URL hashes', () => {
    const tpl = SIM_TEMPLATES[0];
    const hash = encodeArchitectureToHash({
      v: 1,
      name: tpl.name,
      trafficMultiplier: 2.5,
      nodes: tpl.nodes,
      edges: tpl.edges,
    });
    expect(hash).not.toBeNull();
    const decoded = decodeArchitectureFromHash(hash!);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe(tpl.name);
    expect(decoded!.trafficMultiplier).toBe(2.5);
    expect(decoded!.nodes.length).toBe(tpl.nodes.length);
    expect(decoded!.edges.length).toBe(tpl.edges.length);
  });

  it('rejects malformed, non-finite, dangling, or cyclic share URL payloads', () => {
    const encodeRaw = (obj: unknown) => {
      const b64 = btoa(JSON.stringify(obj))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      return `#arch=${b64}`;
    };

    // Malformed node missing data/position
    expect(decodeArchitectureFromHash(encodeRaw({ v: 1, nodes: [{}], edges: [] }))).toBeNull();
    // Invalid node kind
    expect(
      decodeArchitectureFromHash(
        encodeRaw({
          v: 1,
          nodes: [
            {
              id: 'a',
              position: { x: 0, y: 0 },
              data: {
                label: 'Bad',
                kind: 'not-a-kind',
                replicas: 1,
                capacityPerReplica: 100,
                baseLatencyMs: 10,
                costPerReplica: 10,
              },
            },
          ],
          edges: [],
        }),
      ),
    ).toBeNull();
    // Non-finite numeric field (serialized via null/string or invalid range)
    expect(
      decodeArchitectureFromHash(
        encodeRaw({
          v: 1,
          nodes: [
            {
              id: 'a',
              position: { x: 0, y: 0 },
              data: {
                label: 'API',
                kind: 'api',
                replicas: -2,
                capacityPerReplica: 100,
                baseLatencyMs: 10,
                costPerReplica: 10,
              },
            },
          ],
          edges: [],
        }),
      ),
    ).toBeNull();
    // Dangling edge target
    expect(
      decodeArchitectureFromHash(
        encodeRaw({
          v: 1,
          nodes: [
            {
              id: 'a',
              position: { x: 0, y: 0 },
              data: {
                label: 'API',
                kind: 'api',
                replicas: 1,
                capacityPerReplica: 100,
                baseLatencyMs: 10,
                costPerReplica: 10,
              },
            },
          ],
          edges: [{ id: 'e1', source: 'a', target: 'missing' }],
        }),
      ),
    ).toBeNull();
    // Cyclic graph
    expect(
      decodeArchitectureFromHash(
        encodeRaw({
          v: 1,
          nodes: [
            {
              id: 'a',
              position: { x: 0, y: 0 },
              data: {
                label: 'A',
                kind: 'api',
                replicas: 1,
                capacityPerReplica: 100,
                baseLatencyMs: 10,
                costPerReplica: 10,
              },
            },
            {
              id: 'b',
              position: { x: 100, y: 0 },
              data: {
                label: 'B',
                kind: 'api',
                replicas: 1,
                capacityPerReplica: 100,
                baseLatencyMs: 10,
                costPerReplica: 10,
              },
            },
          ],
          edges: [
            { id: 'e1', source: 'a', target: 'b' },
            { id: 'e2', source: 'b', target: 'a' },
          ],
        }),
      ),
    ).toBeNull();
  });

  it('detects cycles and emits a warning finding when simulation receives a cyclic graph', () => {
    const nodes: ArchNode[] = [
      {
        id: 'a',
        position: { x: 0, y: 0 },
        data: {
          label: 'A',
          kind: 'api',
          replicas: 1,
          capacityPerReplica: 500,
          baseLatencyMs: 10,
          costPerReplica: 50,
        },
      },
      {
        id: 'b',
        position: { x: 200, y: 0 },
        data: {
          label: 'B',
          kind: 'api',
          replicas: 1,
          capacityPerReplica: 500,
          baseLatencyMs: 10,
          costPerReplica: 50,
        },
      },
    ];
    const dagEdges: ArchEdge[] = [{ id: 'e1', source: 'a', target: 'b' }];
    expect(wouldCreateCycle(dagEdges, 'b', 'a')).toBe(true);
    expect(wouldCreateCycle(dagEdges, 'a', 'b')).toBe(false);
    expect(hasCycle(nodes, dagEdges)).toBe(false);

    const cyclicEdges: ArchEdge[] = [...dagEdges, { id: 'e2', source: 'b', target: 'a' }];
    expect(hasCycle(nodes, cyclicEdges)).toBe(true);
    const { result } = stepSimulation(nodes, cyclicEdges, baseChaos, createInitialSimState());
    expect(result.findings.some((f) => f.id === 'cycle-detected')).toBe(true);
  });

  it('does not emit cold-cache stampede finding when no active cache node exists', () => {
    const jobPlatform = SIM_TEMPLATES.find((t) => t.id === 'job-platform')!;
    expect(jobPlatform.nodes.some((n) => n.data.kind === 'cache')).toBe(false);

    const { result: jobResult } = stepSimulation(
      jobPlatform.nodes,
      jobPlatform.edges,
      { ...baseChaos, cacheWarmth: 0.1 },
      createInitialSimState(),
    );
    expect(jobResult.findings.some((f) => f.id === 'cache-cold')).toBe(false);

    const urlShortener = SIM_TEMPLATES.find((t) => t.id === 'url-shortener')!;
    const { result: shortenerResult } = stepSimulation(
      urlShortener.nodes,
      urlShortener.edges,
      { ...baseChaos, cacheWarmth: 0.1 },
      createInitialSimState(),
    );
    expect(shortenerResult.findings.some((f) => f.id === 'cache-cold')).toBe(true);
  });

  it('returns zero drain capacity for zero-replica downstream nodes and avoids NaN at dt=0', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 200,
        },
      },
      {
        id: 'q',
        position: { x: 200, y: 0 },
        data: {
          label: 'Queue',
          kind: 'queue',
          replicas: 1,
          capacityPerReplica: 1000,
          baseLatencyMs: 2,
          maxQueueDepth: 500,
          costPerReplica: 40,
        },
      },
      {
        id: 'w',
        position: { x: 400, y: 0 },
        data: {
          label: 'Worker',
          kind: 'worker',
          replicas: 0,
          capacityPerReplica: 500,
          baseLatencyMs: 20,
          costPerReplica: 30,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'q' },
      { id: 'e2', source: 'q', target: 'w' },
    ];

    const { result, nextState } = stepSimulation(nodes, edges, baseChaos, createInitialSimState(), 0.5);
    expect(result.nodes.q.outgoingRps).toBe(0);
    expect(nextState.queueDepths.q).toBeCloseTo(100, 0);

    const paused = stepSimulation(nodes, edges, baseChaos, nextState, 0).result;
    expect(Number.isFinite(paused.nodes.q.outgoingRps)).toBe(true);
    expect(Number.isFinite(paused.nodes.q.droppedRps)).toBe(true);
    expect(Number.isFinite(paused.p95Ms)).toBe(true);
    expect(paused.nodes.q.queueDepth).toBeCloseTo(100, 0);
  });

  it('returns null from encodeArchitectureToHash when payload exceeds the decoder limit', () => {
    const nodes: ArchNode[] = Array.from({ length: 100 }, (_, i) => ({
      id: `n-${i}-${'x'.repeat(80)}`,
      position: { x: i * 10, y: 0 },
      data: {
        label: `Node ${i} ${'L'.repeat(100)}`,
        kind: 'api' as const,
        replicas: 1,
        capacityPerReplica: 100,
        baseLatencyMs: 10,
        costPerReplica: 50,
        subtitle: 'S'.repeat(150),
      },
    }));
    const oversized = encodeArchitectureToHash({
      v: 1,
      name: 'Oversized',
      trafficMultiplier: 1,
      nodes,
      edges: [],
    });
    expect(oversized).toBeNull();
  });

  it('falls back to even splitting when explicit outgoing edge weights sum to zero', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 400,
        },
      },
      {
        id: 'a1',
        position: { x: 200, y: 0 },
        data: {
          label: 'API 1',
          kind: 'api',
          replicas: 1,
          capacityPerReplica: 500,
          baseLatencyMs: 10,
          costPerReplica: 50,
        },
      },
      {
        id: 'a2',
        position: { x: 200, y: 120 },
        data: {
          label: 'API 2',
          kind: 'api',
          replicas: 1,
          capacityPerReplica: 500,
          baseLatencyMs: 10,
          costPerReplica: 50,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'a1', weight: 0 },
      { id: 'e2', source: 'c', target: 'a2', weight: 0 },
    ];

    const { result } = stepSimulation(nodes, edges, baseChaos, createInitialSimState());
    expect(result.nodes.a1.incomingRps).toBeCloseTo(200, 0);
    expect(result.nodes.a2.incomingRps).toBeCloseTo(200, 0);
  });

  it('allocates remaining traffic across unweighted siblings when weights are mixed', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 1000,
        },
      },
      {
        id: 'a1',
        position: { x: 200, y: 0 },
        data: {
          label: 'Weighted',
          kind: 'api',
          replicas: 2,
          capacityPerReplica: 1000,
          baseLatencyMs: 5,
          costPerReplica: 50,
        },
      },
      {
        id: 'a2',
        position: { x: 200, y: 120 },
        data: {
          label: 'Unweighted 1',
          kind: 'api',
          replicas: 2,
          capacityPerReplica: 1000,
          baseLatencyMs: 5,
          costPerReplica: 50,
        },
      },
      {
        id: 'a3',
        position: { x: 200, y: 240 },
        data: {
          label: 'Unweighted 2',
          kind: 'api',
          replicas: 2,
          capacityPerReplica: 1000,
          baseLatencyMs: 5,
          costPerReplica: 50,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'a1', weight: 0.6 },
      { id: 'e2', source: 'c', target: 'a2' },
      { id: 'e3', source: 'c', target: 'a3' },
    ];

    const { result } = stepSimulation(nodes, edges, baseChaos, createInitialSimState());
    expect(result.nodes.a1.incomingRps).toBeCloseTo(600, 0);
    expect(result.nodes.a2.incomingRps).toBeCloseTo(200, 0);
    expect(result.nodes.a3.incomingRps).toBeCloseTo(200, 0);
    expect(result.throughputRps).toBeCloseTo(1000, 0);
  });

  it('reports drained sink traffic rather than accepted ingress when a queue is backlogged', () => {
    const nodes: ArchNode[] = [
      {
        id: 'c',
        position: { x: 0, y: 0 },
        data: {
          label: 'Client',
          kind: 'client',
          replicas: 1,
          capacityPerReplica: 10000,
          baseLatencyMs: 0,
          costPerReplica: 0,
          rps: 500,
        },
      },
      {
        id: 'q',
        position: { x: 200, y: 0 },
        data: {
          label: 'Queue',
          kind: 'queue',
          replicas: 1,
          capacityPerReplica: 2000,
          baseLatencyMs: 2,
          maxQueueDepth: 5000,
          costPerReplica: 50,
        },
      },
      {
        id: 'w',
        position: { x: 400, y: 0 },
        data: {
          label: 'Worker',
          kind: 'worker',
          replicas: 1,
          capacityPerReplica: 100,
          baseLatencyMs: 20,
          costPerReplica: 40,
        },
      },
    ];
    const edges: ArchEdge[] = [
      { id: 'e1', source: 'c', target: 'q' },
      { id: 'e2', source: 'q', target: 'w' },
    ];

    const { result } = stepSimulation(nodes, edges, baseChaos, createInitialSimState(), 0.5);
    expect(result.nodes.q.queueDepth).toBeCloseTo(200, 0);
    expect(result.nodes.q.droppedRps).toBe(0);
    expect(result.nodes.q.outgoingRps).toBeCloseTo(100, 0);
    // Worker is at 100% utilization (6% timeout error at saturation), so actual completed throughput is 94 RPS (not 500).
    expect(result.throughputRps).toBeCloseTo(result.nodes.w.outgoingRps, 2);
    expect(result.throughputRps).toBeLessThanOrEqual(100);
  });

  it('reports downstream drain capacity for saturated queues instead of raw broker capacity', () => {
    const flash = SIM_TEMPLATES.find((t) => t.id === 'flash-sale')!;
    const { result } = stepSimulation(
      flash.nodes,
      flash.edges,
      { ...baseChaos, trafficMultiplier: 5 },
      createInitialSimState(),
    );
    const qMetric = result.nodes.queue;
    expect(qMetric.drainCapacity).toBeDefined();
    expect(qMetric.drainCapacity!).toBeLessThan(qMetric.effectiveCapacity);
    const finding = result.findings.find((f) => f.id === 'sat-queue');
    if (finding) {
      expect(finding.detail).toContain('downstream drain capacity');
    }
  });

  it('scales HPA-enabled nodes up under load and down when idle respecting cooldowns and bounds', () => {
    const apiNode: ArchNode = {
      id: 'api',
      position: { x: 0, y: 0 },
      data: {
        label: 'API',
        kind: 'api',
        replicas: 2,
        capacityPerReplica: 500,
        baseLatencyMs: 10,
        costPerReplica: 50,
        autoScale: {
          enabled: true,
          minReplicas: 2,
          maxReplicas: 6,
          targetUtilization: 0.7,
        },
      },
    };
    const dbNode: ArchNode = {
      id: 'db',
      position: { x: 200, y: 0 },
      data: {
        label: 'Primary DB',
        kind: 'db',
        replicas: 1,
        capacityPerReplica: 500,
        baseLatencyMs: 10,
        costPerReplica: 150,
        autoScale: {
          enabled: true,
          minReplicas: 1,
          maxReplicas: 5,
          targetUtilization: 0.7,
        },
      },
    };

    const hotMetrics = {
      api: {
        id: 'api',
        incomingRps: 1800,
        outgoingRps: 1000,
        droppedRps: 800,
        cacheHitRps: 0,
        effectiveCapacity: 1000,
        utilization: 1.8,
        latencyMs: 120,
        errorRate: 0.4,
        queueDepth: 0,
        queueCapacity: 0,
        status: 'critical' as const,
        costMonthly: 100,
      },
      db: {
        id: 'db',
        incomingRps: 1000,
        outgoingRps: 500,
        droppedRps: 500,
        cacheHitRps: 0,
        effectiveCapacity: 500,
        utilization: 2,
        latencyMs: 180,
        errorRate: 0.5,
        queueDepth: 0,
        queueCapacity: 0,
        status: 'critical' as const,
        costMonthly: 150,
      },
    };

    const up = stepAutoScaling([apiNode, dbNode], hotMetrics, {});
    expect(up.replicaChanges.api).toBeGreaterThan(2);
    expect(up.replicaChanges.api).toBeLessThanOrEqual(6);
    // Stateful DB primary must not be auto-scaled by HPA.
    expect(up.replicaChanges.db).toBeUndefined();
    // Respect cooldown on the next tick.
    const cool = stepAutoScaling([apiNode], hotMetrics, up.nextCooldowns);
    expect(cool.replicaChanges.api).toBeUndefined();

    // Scale down when idle and above minReplicas.
    const scaledNode = { ...apiNode, data: { ...apiNode.data, replicas: 4 } };
    const idleMetrics = {
      api: { ...hotMetrics.api, utilization: 0.1, incomingRps: 100 },
    };
    const down = stepAutoScaling([scaledNode], idleMetrics, {});
    expect(down.replicaChanges.api).toBe(3);

    // Reconcile immediately into [min, max] bounds when out of range.
    const belowMin = { ...apiNode, data: { ...apiNode.data, replicas: 1 } };
    expect(stepAutoScaling([belowMin], idleMetrics, {}).replicaChanges.api).toBe(2);
    const aboveMax = { ...apiNode, data: { ...apiNode.data, replicas: 9 } };
    expect(stepAutoScaling([aboveMax], hotMetrics, {}).replicaChanges.api).toBe(6);
  });

  it('evaluates System Design Challenge SLAs and validates autoScale in share URLs', () => {
    const ch = SYSTEM_CHALLENGES[0];
    const tpl = SIM_TEMPLATES.find((t) => t.id === ch.templateId)!;
    const { result } = stepSimulation(
      tpl.nodes,
      tpl.edges,
      { ...baseChaos, trafficMultiplier: ch.trafficMultiplier },
      createInitialSimState(),
    );
    const evalRes = evaluateChallenge(ch, result);
    expect(evalRes.checks).toHaveLength(4);
    expect(evalRes.checks.every((c) => typeof c.passed === 'boolean')).toBe(true);

    // Valid autoScale round-trips
    const withHpa = tpl.nodes.map((n) =>
      n.id === 'api'
        ? {
            ...n,
            data: {
              ...n.data,
              autoScale: { enabled: true, minReplicas: 2, maxReplicas: 8, targetUtilization: 0.7 },
            },
          }
        : n,
    );
    const hash = encodeArchitectureToHash({
      v: 1,
      name: 'HPA Test',
      trafficMultiplier: 1,
      nodes: withHpa,
      edges: tpl.edges,
    });
    expect(hash).not.toBeNull();
    const decoded = decodeArchitectureFromHash(hash!);
    expect(decoded?.nodes.find((n) => n.id === 'api')?.data.autoScale?.enabled).toBe(true);

    // Invalid autoScale bounds rejected
    const badHash = encodeArchitectureToHash({
      v: 1,
      name: 'Bad HPA',
      trafficMultiplier: 1,
      nodes: tpl.nodes.map((n) =>
        n.id === 'api'
          ? {
              ...n,
              data: {
                ...n.data,
                autoScale: {
                  enabled: true,
                  minReplicas: 10,
                  maxReplicas: 2,
                  targetUtilization: 0.7,
                },
              },
            }
          : n,
      ),
      edges: tpl.edges,
    });
    expect(decodeArchitectureFromHash(badHash!)).toBeNull();
  });
});
