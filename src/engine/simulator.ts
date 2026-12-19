import type {
  ArchEdge,
  ArchNode,
  BottleneckFinding,
  ChaosState,
  EdgeMetrics,
  NodeMetrics,
  SimulationResult,
  SimulationState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Smooth M/M/c-inspired queuing delay curve.
 * Light load stays near baseLatency; approaching 100% causes rapid latency growth;
 * above capacity, requests queue/timeout and error rate ramps up.
 */
function computeLatencyAndError(
  baseLatencyMs: number,
  utilization: number,
  replicas: number,
  latencyMultiplier = 1,
): { latencyMs: number; errorRate: number } {
  const effectiveBase = baseLatencyMs * latencyMultiplier;
  if (utilization <= 0) {
    return { latencyMs: effectiveBase, errorRate: 0 };
  }
  const rho = clamp(utilization, 0, 0.99);
  // Parallel replicas soften the knee of the curve (Erlang-C intuition).
  const softness = 1 / Math.sqrt(Math.max(1, replicas));
  const queueingFactor = (rho / (1 - rho + 0.08 * softness)) * 0.65 * softness;
  const cappedQueueFactor = Math.min(queueingFactor, 18);
  const latencyMs = effectiveBase * (1 + cappedQueueFactor);

  if (utilization <= 0.92) {
    return { latencyMs, errorRate: 0 };
  }
  if (utilization <= 1.0) {
    return {
      latencyMs,
      errorRate: ((utilization - 0.92) / 0.08) * 0.06,
    };
  }
  // Above capacity: excess traffic cannot be served.
  const overloadError = (utilization - 1) / utilization;
  return {
    latencyMs: effectiveBase * 18,
    errorRate: clamp(0.06 + overloadError * 0.94, 0, 0.99),
  };
}

function getStatus(
  failed: boolean | undefined,
  utilization: number,
  errorRate: number,
  queueRatio = 0,
): NodeMetrics['status'] {
  if (failed) return 'failed';
  if (errorRate > 0.05 || utilization >= 0.98 || queueRatio >= 0.85) return 'critical';
  if (errorRate > 0.005 || utilization >= 0.75 || queueRatio >= 0.4) return 'warning';
  return 'healthy';
}

function topologicalOrder(
  nodes: ArchNode[],
  edges: ArchEdge[],
): { order: string[]; cyclic: boolean } {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    inDegree.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const e of edges) {
    if (!inDegree.has(e.source) || !inDegree.has(e.target)) continue;
    adj.get(e.source)!.push(e.target);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }
  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }
  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of adj.get(id) ?? []) {
      const nextDeg = (inDegree.get(next) ?? 1) - 1;
      inDegree.set(next, nextDeg);
      if (nextDeg === 0) queue.push(next);
    }
  }
  const cyclic = order.length < nodes.length;
  // Append any cycle participants so they still receive metrics deterministically.
  if (cyclic) {
    const seen = new Set(order);
    for (const n of nodes) {
      if (!seen.has(n.id)) order.push(n.id);
    }
  }
  return { order, cyclic };
}

export function hasCycle(nodes: ArchNode[], edges: ArchEdge[]): boolean {
  return topologicalOrder(nodes, edges).cyclic;
}

export function wouldCreateCycle(
  edges: Pick<ArchEdge, 'source' | 'target'>[],
  source: string,
  target: string,
): boolean {
  if (source === target) return true;
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    const list = adj.get(e.source);
    if (list) list.push(e.target);
    else adj.set(e.source, [e.target]);
  }
  const visited = new Set<string>([target]);
  const stack = [target];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    for (const next of adj.get(cur) ?? []) {
      if (next === source) return true;
      if (!visited.has(next)) {
        visited.add(next);
        stack.push(next);
      }
    }
  }
  return false;
}

export function createInitialSimState(): SimulationState {
  return { queueDepths: {}, tick: 0 };
}

export function stepSimulation(
  nodes: ArchNode[],
  edges: ArchEdge[],
  chaos: ChaosState,
  prevState: SimulationState,
  dtSeconds = 0.5,
): { result: SimulationResult; nextState: SimulationState } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const outEdges = new Map<string, ArchEdge[]>();
  for (const n of nodes) outEdges.set(n.id, []);
  for (const e of edges) {
    if (nodeMap.has(e.source) && nodeMap.has(e.target)) {
      outEdges.get(e.source)!.push(e);
    }
  }

  const incoming = new Map<string, number>();
  const pathLatency = new Map<string, number>();
  for (const n of nodes) {
    incoming.set(n.id, 0);
    pathLatency.set(n.id, 0);
  }

  const nodeMetrics: Record<string, NodeMetrics> = {};
  const edgeMetrics: Record<string, EdgeMetrics> = {};
  const nextQueueDepths: Record<string, number> = {};

  let totalIncomingRps = 0;
  for (const n of nodes) {
    if (n.data.kind === 'client' && !n.data.failed) {
      const generated = Math.max(0, (n.data.rps ?? 0) * chaos.trafficMultiplier);
      incoming.set(n.id, generated);
      totalIncomingRps += generated;
    }
  }

  const { order, cyclic } = topologicalOrder(nodes, edges);

  // Compute downstream drain capacity per queue (sum of healthy directly-connected workers).
  const queueDrainCapacity = new Map<string, number>();
  for (const n of nodes) {
    if (n.data.kind !== 'queue') continue;
    const downstream = (outEdges.get(n.id) ?? []).map((e) => nodeMap.get(e.target)!);
    const workers = downstream.filter((d) => !d.data.failed && Math.round(d.data.replicas) > 0);
    const drain = workers.reduce((sum, w) => {
      const slow = w.data.kind === 'worker' && chaos.slowWorkers ? 0.35 : 1;
      const mult = (w.data.latencyMultiplier ?? 1) > 1 ? 1 / (w.data.latencyMultiplier ?? 1) : 1;
      return sum + Math.round(w.data.replicas) * w.data.capacityPerReplica * slow * mult;
    }, 0);
    queueDrainCapacity.set(n.id, drain);
  }

  let totalDroppedRps = 0;
  let totalServedRps = 0;
  let totalQueueDepth = 0;
  let totalCostMonthly = 0;
  const processed = new Set<string>();

  for (const id of order) {
    processed.add(id);
    const node = nodeMap.get(id)!;
    const d = node.data;
    const replicas = Math.max(0, Math.round(d.replicas));
    const costMonthly = replicas * d.costPerReplica;
    totalCostMonthly += costMonthly;

    const rpsIn = incoming.get(id) ?? 0;
    const slowFactor = d.kind === 'worker' && chaos.slowWorkers ? 2.8 : 1;
    const effectiveLatencyMult = (d.latencyMultiplier ?? 1) * slowFactor;
    const effectiveCapacity = d.failed
      ? 0
      : Math.max(1, replicas) *
        d.capacityPerReplica *
        (d.kind === 'worker' && chaos.slowWorkers ? 0.35 : 1) *
        ((d.latencyMultiplier ?? 1) > 1 ? 1 / (d.latencyMultiplier ?? 1) : 1);

    let outgoingRps = 0;
    let droppedRps = 0;
    let cacheHitRps = 0;
    let utilization = 0;
    let latencyMs = 0;
    let errorRate = 0;
    let queueDepth = 0;
    let drainCapacity: number | undefined;
    const queueCapacity = d.maxQueueDepth ?? 0;

    if (d.failed || replicas === 0) {
      droppedRps = rpsIn;
      errorRate = rpsIn > 0 ? 1 : 0;
      utilization = rpsIn > 0 ? 2 : 0;
      latencyMs = 0;
    } else if (d.kind === 'client') {
      outgoingRps = rpsIn;
      utilization = 0;
      latencyMs = 0;
    } else if (d.kind === 'queue') {
      const prevDepth = prevState.queueDepths[id] ?? 0;
      const drainCap = queueDrainCapacity.get(id) ?? effectiveCapacity;
      const maxPull = Math.min(effectiveCapacity, Math.max(drainCap, 0));
      drainCapacity = drainCap;

      if (dtSeconds <= 0) {
        queueDepth = Math.min(prevDepth, queueCapacity);
        outgoingRps = Math.min(rpsIn, maxPull);
        droppedRps = queueDepth >= queueCapacity ? Math.max(0, rpsIn - outgoingRps) : 0;
      } else {
        const available = prevDepth + rpsIn * dtSeconds;
        const drained = Math.min(available, maxPull * dtSeconds);
        const rawNextDepth = available - drained;

        if (rawNextDepth > queueCapacity) {
          const overflow = rawNextDepth - queueCapacity;
          droppedRps = overflow / dtSeconds;
          queueDepth = queueCapacity;
        } else {
          queueDepth = rawNextDepth;
        }
        outgoingRps = drained / dtSeconds;
      }

      nextQueueDepths[id] = queueDepth;
      totalQueueDepth += queueDepth;

      utilization = maxPull > 0 ? rpsIn / maxPull : rpsIn > 0 ? 2 : 0;
      const queueWaitMs =
        maxPull > 0 ? (queueDepth / maxPull) * 1000 : queueDepth > 0 ? 5000 : 0;
      latencyMs = d.baseLatencyMs * effectiveLatencyMult + Math.min(queueWaitMs, 15000);
      errorRate = rpsIn > 0 ? clamp(droppedRps / rpsIn, 0, 1) : 0;
    } else {
      utilization = effectiveCapacity > 0 ? rpsIn / effectiveCapacity : rpsIn > 0 ? 2 : 0;
      const computed = computeLatencyAndError(
        d.baseLatencyMs,
        utilization,
        replicas,
        effectiveLatencyMult,
      );
      latencyMs = computed.latencyMs;
      errorRate = computed.errorRate;
      droppedRps = rpsIn * errorRate;
      const served = rpsIn - droppedRps;

      if (d.kind === 'cdn' || d.kind === 'cache') {
        const warmth = d.kind === 'cache' ? clamp(chaos.cacheWarmth, 0.05, 1) : 1;
        const effectiveHitRate = clamp((d.hitRate ?? 0) * warmth, 0, 0.99);
        cacheHitRps = served * effectiveHitRate;
        outgoingRps = served - cacheHitRps;
      } else {
        outgoingRps = served;
      }
    }

    totalDroppedRps += droppedRps;

    const myPathLatency = (pathLatency.get(id) ?? 0) + latencyMs;
    const queueRatio = queueCapacity > 0 ? queueDepth / queueCapacity : 0;
    const status = getStatus(d.failed || replicas === 0, utilization, errorRate, queueRatio);

    nodeMetrics[id] = {
      id,
      incomingRps: rpsIn,
      outgoingRps,
      droppedRps,
      cacheHitRps,
      effectiveCapacity,
      utilization,
      latencyMs,
      errorRate,
      queueDepth,
      queueCapacity,
      drainCapacity,
      status,
      costMonthly,
    };

    // Route outgoing traffic along outgoing edges.
    const children = outEdges.get(id) ?? [];

    // Count actually completed work: cache/CDN hits plus outgoing traffic leaving sink nodes.
    // (Disconnected client nodes with no outgoing edges do not count as served throughput.)
    if (d.kind === 'cdn' || d.kind === 'cache') {
      totalServedRps += cacheHitRps;
    }
    if (children.length === 0) {
      if (d.kind !== 'client') totalServedRps += outgoingRps;
      continue;
    }

    // Assign weights:
    // - No explicit weights: split evenly across all siblings.
    // - All weighted: use explicit weights (falling back to even split if sum is 0).
    // - Mixed weighted/unweighted: allocate remaining (1 - explicitSum) evenly when explicitSum < 1,
    //   otherwise give each unweighted sibling the average explicit weight (or 1 if explicitSum is 0).
    const explicitWeights = children.map((e) =>
      typeof e.weight === 'number' ? Math.max(0, e.weight) : null,
    );
    const explicitCount = explicitWeights.filter((w) => w !== null).length;
    const implicitCount = children.length - explicitCount;
    const explicitSum = explicitWeights.reduce<number>((sum, w) => sum + (w ?? 0), 0);

    let rawWeights: number[];
    if (explicitCount === 0) {
      rawWeights = children.map(() => 1);
    } else if (implicitCount === 0) {
      rawWeights = explicitSum > 0 ? explicitWeights.map((w) => w ?? 0) : children.map(() => 1);
    } else {
      const implicitWeight =
        explicitSum > 0 && explicitSum < 1
          ? (1 - explicitSum) / implicitCount
          : explicitSum > 0
            ? explicitSum / explicitCount
            : 1;
      rawWeights = explicitWeights.map((w) => (w === null ? implicitWeight : w));
    }
    const weightSum = rawWeights.reduce((a, b) => a + b, 0) || children.length;

    for (let i = 0; i < children.length; i++) {
      const edge = children[i];
      const frac = rawWeights[i] / weightSum;
      const edgeRps = outgoingRps * frac;
      const edgeDrop = droppedRps * frac;
      const targetNode = nodeMap.get(edge.target)!;

      // Do not mutate already-evaluated nodes when a caller passes a cyclic graph directly.
      if (!processed.has(edge.target)) {
        incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + edgeRps);
        pathLatency.set(
          edge.target,
          Math.max(pathLatency.get(edge.target) ?? 0, myPathLatency),
        );
      }

      let edgeStatus: EdgeMetrics['status'] = 'idle';
      if (d.failed || targetNode.data.failed) edgeStatus = 'failed';
      else if (edgeRps < 0.5 && edgeDrop < 0.5) edgeStatus = 'idle';
      else if (status === 'critical' || edgeDrop > edgeRps * 0.05) edgeStatus = 'critical';
      else if (status === 'warning') edgeStatus = 'warning';
      else edgeStatus = 'healthy';

      edgeMetrics[edge.id] = {
        id: edge.id,
        rps: edgeRps,
        droppedRps: edgeDrop,
        status: edgeStatus,
      };
    }
  }

  const effectiveDropped = Math.min(totalIncomingRps, totalDroppedRps);
  const throughputRps = Math.max(0, totalServedRps);
  const errorRate = totalIncomingRps > 0 ? clamp(effectiveDropped / totalIncomingRps, 0, 1) : 0;
  const availabilityPct = clamp((1 - errorRate) * 100, 0, 100);

  // End-to-end latency taken from the slowest active request path (sink or hottest node).
  let maxPathLatency = 0;
  for (const n of nodes) {
    const m = nodeMetrics[n.id];
    if (!m || m.incomingRps <= 0.1) continue;
    const total = (pathLatency.get(n.id) ?? 0) + m.latencyMs;
    if (total > maxPathLatency) maxPathLatency = total;
  }

  const p50Ms = maxPathLatency > 0 ? Math.max(1, maxPathLatency * 0.78) : 0;
  const p95Ms =
    maxPathLatency > 0
      ? Math.max(p50Ms, maxPathLatency * (1.28 + errorRate * 1.4))
      : 0;
  const p99Ms =
    maxPathLatency > 0
      ? Math.max(p95Ms, maxPathLatency * (1.75 + errorRate * 2.1))
      : 0;

  const findings = generateFindings(nodes, edges, nodeMetrics, chaos, cyclic);

  return {
    result: {
      nodes: nodeMetrics,
      edges: edgeMetrics,
      totalIncomingRps,
      throughputRps,
      errorRate,
      availabilityPct,
      p50Ms,
      p95Ms,
      p99Ms,
      totalQueueDepth,
      totalCostMonthly,
      findings,
    },
    nextState: {
      queueDepths: nextQueueDepths,
      tick: prevState.tick + 1,
    },
  };
}

function generateFindings(
  nodes: ArchNode[],
  edges: ArchEdge[],
  metrics: Record<string, NodeMetrics>,
  chaos: ChaosState,
  cyclic: boolean,
): BottleneckFinding[] {
  const findings: BottleneckFinding[] = [];

  for (const n of nodes) {
    const m = metrics[n.id];
    if (!m) continue;

    if (n.data.failed) {
      findings.push({
        id: `failed-${n.id}`,
        severity: 'critical',
        title: `${n.data.label} is offline`,
        detail: `Node is dropping ${Math.round(m.droppedRps)} RPS of downstream traffic.`,
        recommendation:
          n.data.kind === 'db'
            ? 'Promote a Read Replica or deploy multi-AZ failover for Postgres.'
            : 'Click Revive or route traffic through redundant replicas.',
        nodeId: n.id,
      });
      continue;
    }

    if (n.data.kind === 'queue' && m.queueCapacity > 0 && m.queueDepth / m.queueCapacity > 0.45) {
      const pct = Math.round((m.queueDepth / m.queueCapacity) * 100);
      findings.push({
        id: `queue-${n.id}`,
        severity: pct >= 85 ? 'critical' : 'warning',
        title: `${n.data.label} backlog rising (${pct}%)`,
        detail: `Buffered ${Math.round(m.queueDepth)} / ${m.queueCapacity} messages. Wait latency is growing.`,
        recommendation:
          'Scale up the downstream Worker Pool replicas or increase per-worker capacity.',
        nodeId: n.id,
      });
      continue;
    }

    if (m.utilization >= 0.95 && m.incomingRps > 0) {
      const isQueue = n.data.kind === 'queue';
      const downstreamCap = m.drainCapacity ?? m.effectiveCapacity;
      const brokerLimited = isQueue && m.effectiveCapacity < downstreamCap;
      const capShown = isQueue ? (brokerLimited ? m.effectiveCapacity : downstreamCap) : m.effectiveCapacity;
      const downConsumers = isQueue
        ? edges
            .filter((e) => e.source === n.id)
            .map((e) => nodes.find((node) => node.id === e.target)?.data.label)
            .filter((lbl): lbl is string => Boolean(lbl))
        : [];
      const queueHint =
        isQueue && brokerLimited
          ? `Scale ${n.data.label} replicas or increase broker capacity per replica.`
          : isQueue && downConsumers.length > 0
            ? `Scale downstream ${downConsumers.join(', ')} (or enable KEDA/HPA) to increase drain rate.`
            : isQueue
              ? 'Connect or scale downstream consumers to drain the queue.'
              : n.data.kind === 'db'
                ? 'Add a Redis Cache in front of Postgres or offload reads to a Read Replica.'
                : `Scale ${n.data.label} from ${n.data.replicas} to ${Math.ceil(n.data.replicas * 1.6)} replicas (or enable HPA).`;

      findings.push({
        id: `sat-${n.id}`,
        severity: 'critical',
        title: isQueue
          ? brokerLimited
            ? `${n.data.label} broker saturated (${Math.round(m.utilization * 100)}%)`
            : `${n.data.label} drain bottleneck (${Math.round(m.utilization * 100)}%)`
          : `${n.data.label} is saturated (${Math.round(m.utilization * 100)}%)`,
        detail: isQueue
          ? brokerLimited
            ? `Receiving ${Math.round(m.incomingRps)} RPS against ${Math.round(capShown)} RPS broker capacity (downstream drain capacity: ${Math.round(downstreamCap)} RPS).`
            : `Receiving ${Math.round(m.incomingRps)} RPS against ${Math.round(capShown)} RPS downstream drain capacity (broker limit: ${Math.round(m.effectiveCapacity)} RPS).`
          : `Receiving ${Math.round(m.incomingRps)} RPS against ${Math.round(capShown)} RPS capacity.`,
        recommendation: queueHint,
        nodeId: n.id,
      });
    } else if (m.utilization >= 0.75 && m.incomingRps > 0) {
      findings.push({
        id: `warn-${n.id}`,
        severity: 'warning',
        title: `${n.data.label} nearing capacity (${Math.round(m.utilization * 100)}%)`,
        detail: `Latency is rising (${Math.round(m.latencyMs)} ms) as utilization passes 75%.`,
        recommendation: 'Add headroom before the next traffic spike (autoscale or cache).',
        nodeId: n.id,
      });
    }

    if (n.data.kind === 'db' && n.data.replicas === 1 && m.incomingRps > 150) {
      const hasReplica = nodes.some((other) => other.data.kind === 'replica' && !other.data.failed);
      if (!hasReplica) {
        findings.push({
          id: `spof-${n.id}`,
          severity: 'info',
          title: `Single point of failure: ${n.data.label}`,
          detail: 'All database traffic depends on one primary node with no read replica.',
          recommendation: 'Add a Read Replica node and split read traffic to survive primary load spikes.',
          nodeId: n.id,
        });
      }
    }
  }

  if (cyclic) {
    findings.push({
      id: 'cycle-detected',
      severity: 'warning',
      title: 'Feedback cycle detected',
      detail:
        'The simulator evaluates directed acyclic flows in a single pass, so traffic looping back to an earlier node is not re-evaluated.',
      recommendation: 'Remove the back-edge to restore accurate traffic propagation.',
    });
  }

  const hasActiveCache = nodes.some(
    (n) => n.data.kind === 'cache' && !n.data.failed && n.data.replicas > 0,
  );
  if (hasActiveCache && chaos.cacheWarmth < 0.7) {
    findings.push({
      id: 'cache-cold',
      severity: 'warning',
      title: 'Cold cache / stampede in progress',
      detail: `Redis cache warmth is ${Math.round(chaos.cacheWarmth * 100)}%, forwarding miss traffic directly to downstream DBs.`,
      recommendation: 'Use request coalescing (singleflight) and jittered TTLs in production.',
    });
  }

  if (edges.length === 0) {
    findings.push({
      id: 'no-edges',
      severity: 'info',
      title: 'No connections yet',
      detail: 'Drag from a node handle to connect components and start simulating traffic.',
      recommendation: 'Or pick a built-in architecture template from the top bar.',
    });
  }

  // Sort critical first, then warning, then info.
  const rank = { critical: 0, warning: 1, info: 2 };
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 6);
}

/**
 * Simulates Kubernetes HPA / KEDA horizontal pod autoscaling with realistic cooldown ticks.
 * Only applies to stateless/scalable components (api, lb, worker).
 */
export function isAutoScalableKind(kind: ArchNode['data']['kind']): boolean {
  return kind === 'api' || kind === 'lb' || kind === 'worker';
}

export function stepAutoScaling(
  nodes: ArchNode[],
  metrics: Record<string, NodeMetrics>,
  cooldowns: Record<string, number>,
): {
  replicaChanges: Record<string, number>;
  nextCooldowns: Record<string, number>;
  events: { nodeId: string; label: string; from: number; to: number }[];
} {
  const replicaChanges: Record<string, number> = {};
  const nextCooldowns: Record<string, number> = {};
  const events: { nodeId: string; label: string; from: number; to: number }[] = [];

  for (const n of nodes) {
    const policy = n.data.autoScale;
    if (!policy?.enabled || !isAutoScalableKind(n.data.kind) || n.data.failed) continue;
    const m = metrics[n.id];
    if (!m) continue;

    const rem = cooldowns[n.id] ?? 0;
    if (rem > 0) {
      nextCooldowns[n.id] = rem - 1;
      continue;
    }

    const cur = Math.max(1, Math.round(n.data.replicas));
    const min = Math.max(1, Math.round(policy.minReplicas));
    const max = Math.max(min, Math.round(policy.maxReplicas));
    const target = clamp(policy.targetUtilization, 0.4, 0.95);

    // Reconcile replicas into configured [min, max] bounds first.
    if (cur < min) {
      replicaChanges[n.id] = min;
      nextCooldowns[n.id] = 1;
      events.push({ nodeId: n.id, label: n.data.label, from: cur, to: min });
      continue;
    }
    if (cur > max) {
      replicaChanges[n.id] = max;
      nextCooldowns[n.id] = 1;
      events.push({ nodeId: n.id, label: n.data.label, from: cur, to: max });
      continue;
    }

    if (m.utilization > target + 0.08 && cur < max) {
      // Scale up faster when severely saturated, simulating HPA desiredReplicas math.
      const desired = Math.min(max, Math.ceil(cur * (m.utilization / target)));
      const next = Math.max(cur + 1, Math.min(max, desired > cur + 2 ? cur + 2 : desired));
      replicaChanges[n.id] = next;
      nextCooldowns[n.id] = 2; // Pod startup / stabilization delay
      events.push({ nodeId: n.id, label: n.data.label, from: cur, to: next });
    } else if (m.utilization < target * 0.55 && cur > min) {
      const next = Math.max(min, cur - 1);
      replicaChanges[n.id] = next;
      nextCooldowns[n.id] = 4; // Longer scale-down stabilization window
      events.push({ nodeId: n.id, label: n.data.label, from: cur, to: next });
    }
  }

  return { replicaChanges, nextCooldowns, events };
}
