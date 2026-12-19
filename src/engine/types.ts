export type NodeKind =
  | 'client'
  | 'cdn'
  | 'lb'
  | 'api'
  | 'cache'
  | 'queue'
  | 'worker'
  | 'db'
  | 'replica'
  | 'storage';

export interface AutoScalePolicy {
  enabled: boolean;
  minReplicas: number;
  maxReplicas: number;
  /** Target utilization ratio (0.4..0.95). */
  targetUtilization: number;
}

export interface InfraNodeData extends Record<string, unknown> {
  label: string;
  kind: NodeKind;
  replicas: number;
  /** Capacity per replica in requests/sec (or messages/sec for queue/worker). */
  capacityPerReplica: number;
  /** Base processing latency per request in ms (under light load). */
  baseLatencyMs: number;
  /** Cache/CDN hit rate 0..0.99 (used for cdn and cache). */
  hitRate?: number;
  /** Maximum queue buffer depth before dropping messages (used for queue). */
  maxQueueDepth?: number;
  /** Monthly USD cost per replica. */
  costPerReplica: number;
  /** Base traffic generated in RPS (only for client nodes). */
  rps?: number;
  /** Chaos: node is killed/offline. */
  failed?: boolean;
  /** Chaos: temporary latency multiplier (e.g. slow worker / network degradation). */
  latencyMultiplier?: number;
  /** Optional subtitle shown on the card. */
  subtitle?: string;
  /** Optional Kubernetes HPA / KEDA autoscaling policy (for api, lb, worker). */
  autoScale?: AutoScalePolicy;
}

export interface ArchNode {
  id: string;
  position: { x: number; y: number };
  data: InfraNodeData;
}

export interface ArchEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  /** Optional fixed routing fraction (0..1). Otherwise split evenly among active siblings. */
  weight?: number;
}

export interface NodeMetrics {
  id: string;
  incomingRps: number;
  outgoingRps: number;
  droppedRps: number;
  cacheHitRps: number;
  effectiveCapacity: number;
  utilization: number; // 0..2+
  latencyMs: number;
  errorRate: number; // 0..1
  queueDepth: number;
  queueCapacity: number;
  /** Effective downstream drain capacity for queue nodes (RPS). */
  drainCapacity?: number;
  status: 'healthy' | 'warning' | 'critical' | 'failed';
  costMonthly: number;
}

export interface EdgeMetrics {
  id: string;
  rps: number;
  droppedRps: number;
  status: 'idle' | 'healthy' | 'warning' | 'critical' | 'failed';
}

export type FindingSeverity = 'info' | 'warning' | 'critical';

export interface BottleneckFinding {
  id: string;
  severity: FindingSeverity;
  title: string;
  detail: string;
  recommendation: string;
  nodeId?: string;
}

export interface TelemetryPoint {
  t: number;
  throughputRps: number;
  errorRatePct: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  queueDepth: number;
  availabilityPct: number;
}

export interface SimulationResult {
  nodes: Record<string, NodeMetrics>;
  edges: Record<string, EdgeMetrics>;
  totalIncomingRps: number;
  throughputRps: number;
  errorRate: number; // 0..1
  availabilityPct: number; // 0..100
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  totalQueueDepth: number;
  totalCostMonthly: number;
  findings: BottleneckFinding[];
}

export interface ChaosState {
  trafficMultiplier: number;
  cacheWarmth: number; // 0..1 (drops on Redis flush, warms back up over time)
  slowWorkers: boolean;
}

export interface SimulationState {
  queueDepths: Record<string, number>;
  tick: number;
}

export interface SimTemplate {
  id: string;
  name: string;
  badge: string;
  description: string;
  defaultTrafficMultiplier: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
}

export interface ChallengeCheck {
  id: string;
  label: string;
  target: string;
  actual: string;
  passed: boolean;
}

export interface ChallengeSpec {
  id: string;
  title: string;
  difficulty: 'Starter' | 'Intermediate' | 'Hard';
  templateId: string;
  trafficMultiplier: number;
  prompt: string;
  hint: string;
  minThroughputRps: number;
  maxP95Ms: number;
  minAvailabilityPct: number;
  maxCostMonthly: number;
}

export interface ChallengeEvaluation {
  passedAll: boolean;
  checks: ChallengeCheck[];
}
