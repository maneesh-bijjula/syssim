import { describe, expect, it } from 'vitest';
import { createInitialSimState, stepSimulation } from './simulator';
import { SIM_TEMPLATES } from './templates';
import { decodeArchitectureFromHash, encodeArchitectureToHash } from './share';
import type { ArchEdge, ArchNode, ChaosState } from './types';

const baseChaos: ChaosState = {
  trafficMultiplier: 1,
  cacheWarmth: 1,
  slowWorkers: false,
};

describe('SysSim simulation engine', () => {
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
    const decoded = decodeArchitectureFromHash(hash);
    expect(decoded).not.toBeNull();
    expect(decoded!.name).toBe(tpl.name);
    expect(decoded!.trafficMultiplier).toBe(2.5);
    expect(decoded!.nodes.length).toBe(tpl.nodes.length);
    expect(decoded!.edges.length).toBe(tpl.edges.length);
  });
});
