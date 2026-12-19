import { NODE_CATALOG } from './catalog';
import { hasCycle } from './simulator';
import type { ArchEdge, ArchNode, InfraNodeData, NodeKind } from './types';

export interface SharedArchitecture {
  v: 1;
  name: string;
  trafficMultiplier: number;
  nodes: ArchNode[];
  edges: ArchEdge[];
}

export const MAX_ENCODED_LENGTH = 65_536;
export const MAX_LABEL_LENGTH = 120;
const MAX_NODES = 100;
const MAX_EDGES = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidNodeKind(value: unknown): value is NodeKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(NODE_CATALOG, value);
}

function validateNode(raw: unknown): ArchNode | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 100) return null;

  if (!isRecord(raw.position) || !isFiniteNumber(raw.position.x) || !isFiniteNumber(raw.position.y)) {
    return null;
  }

  if (!isRecord(raw.data)) return null;
  const d = raw.data;
  if (!isValidNodeKind(d.kind)) return null;
  if (typeof d.label !== 'string' || d.label.length === 0 || d.label.length > MAX_LABEL_LENGTH) {
    return null;
  }
  if (!isFiniteNumber(d.replicas) || d.replicas < 0 || d.replicas > 1000) return null;
  if (!isFiniteNumber(d.capacityPerReplica) || d.capacityPerReplica < 0 || d.capacityPerReplica > 1_000_000) {
    return null;
  }
  if (!isFiniteNumber(d.baseLatencyMs) || d.baseLatencyMs < 0 || d.baseLatencyMs > 60_000) {
    return null;
  }
  if (!isFiniteNumber(d.costPerReplica) || d.costPerReplica < 0 || d.costPerReplica > 1_000_000) {
    return null;
  }

  const data: InfraNodeData = {
    label: d.label,
    kind: d.kind,
    replicas: Math.round(d.replicas),
    capacityPerReplica: d.capacityPerReplica,
    baseLatencyMs: d.baseLatencyMs,
    costPerReplica: d.costPerReplica,
  };

  if (d.hitRate !== undefined) {
    if (!isFiniteNumber(d.hitRate) || d.hitRate < 0 || d.hitRate > 0.99) return null;
    data.hitRate = d.hitRate;
  }
  if (d.maxQueueDepth !== undefined) {
    if (!isFiniteNumber(d.maxQueueDepth) || d.maxQueueDepth < 0 || d.maxQueueDepth > 1_000_000) {
      return null;
    }
    data.maxQueueDepth = d.maxQueueDepth;
  }
  if (d.rps !== undefined) {
    if (!isFiniteNumber(d.rps) || d.rps < 0 || d.rps > 1_000_000) return null;
    data.rps = d.rps;
  }
  if (d.failed !== undefined) {
    if (typeof d.failed !== 'boolean') return null;
    data.failed = d.failed;
  }
  if (d.latencyMultiplier !== undefined) {
    if (!isFiniteNumber(d.latencyMultiplier) || d.latencyMultiplier <= 0 || d.latencyMultiplier > 100) {
      return null;
    }
    data.latencyMultiplier = d.latencyMultiplier;
  }
  if (d.subtitle !== undefined) {
    if (typeof d.subtitle !== 'string' || d.subtitle.length > 160) return null;
    data.subtitle = d.subtitle;
  }
  if (d.autoScale !== undefined) {
    if (!isRecord(d.autoScale)) return null;
    const as = d.autoScale;
    if (
      typeof as.enabled !== 'boolean' ||
      !isFiniteNumber(as.minReplicas) ||
      as.minReplicas < 1 ||
      as.minReplicas > 50 ||
      !isFiniteNumber(as.maxReplicas) ||
      as.maxReplicas < as.minReplicas ||
      as.maxReplicas > 50 ||
      !isFiniteNumber(as.targetUtilization) ||
      as.targetUtilization < 0.4 ||
      as.targetUtilization > 0.95
    ) {
      return null;
    }
    data.autoScale = {
      enabled: as.enabled,
      minReplicas: Math.round(as.minReplicas),
      maxReplicas: Math.round(as.maxReplicas),
      targetUtilization: as.targetUtilization,
    };
  }

  return {
    id: raw.id,
    position: { x: raw.position.x, y: raw.position.y },
    data,
  };
}

function validateEdge(raw: unknown, nodeIds: Set<string>): ArchEdge | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0 || raw.id.length > 120) return null;
  if (typeof raw.source !== 'string' || !nodeIds.has(raw.source)) return null;
  if (typeof raw.target !== 'string' || !nodeIds.has(raw.target)) return null;
  if (raw.source === raw.target) return null;

  const edge: ArchEdge = {
    id: raw.id,
    source: raw.source,
    target: raw.target,
  };
  if (raw.label !== undefined) {
    if (typeof raw.label !== 'string' || raw.label.length > 80) return null;
    edge.label = raw.label;
  }
  if (raw.weight !== undefined) {
    if (!isFiniteNumber(raw.weight) || raw.weight < 0 || raw.weight > 100) return null;
    edge.weight = raw.weight;
  }
  return edge;
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeArchitectureToHash(payload: SharedArchitecture): string | null {
  const json = JSON.stringify(payload);
  const encoded = toBase64Url(json);
  if (encoded.length > MAX_ENCODED_LENGTH) return null;
  return `#arch=${encoded}`;
}

export function decodeArchitectureFromHash(hash: string): SharedArchitecture | null {
  try {
    if (!hash || !hash.includes('arch=')) return null;
    const match = hash.match(/arch=([A-Za-z0-9\-_]+)/);
    if (!match || match[1].length > MAX_ENCODED_LENGTH) return null;

    const parsed: unknown = JSON.parse(fromBase64Url(match[1]));
    if (!isRecord(parsed) || parsed.v !== 1) return null;
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) return null;
    if (parsed.nodes.length === 0 || parsed.nodes.length > MAX_NODES) return null;
    if (parsed.edges.length > MAX_EDGES) return null;

    const nodes: ArchNode[] = [];
    const nodeIds = new Set<string>();
    for (const rawNode of parsed.nodes) {
      const node = validateNode(rawNode);
      if (!node || nodeIds.has(node.id)) return null;
      nodeIds.add(node.id);
      nodes.push(node);
    }

    const edges: ArchEdge[] = [];
    const edgeIds = new Set<string>();
    for (const rawEdge of parsed.edges) {
      const edge = validateEdge(rawEdge, nodeIds);
      if (!edge || edgeIds.has(edge.id)) return null;
      edgeIds.add(edge.id);
      edges.push(edge);
    }

    if (hasCycle(nodes, edges)) return null;

    let trafficMultiplier = 1;
    if (parsed.trafficMultiplier !== undefined) {
      if (!isFiniteNumber(parsed.trafficMultiplier)) return null;
      trafficMultiplier = Math.max(0.2, Math.min(6, parsed.trafficMultiplier));
    }

    return {
      v: 1,
      name:
        typeof parsed.name === 'string' && parsed.name.length <= 120
          ? parsed.name
          : 'Shared Architecture',
      trafficMultiplier,
      nodes,
      edges,
    };
  } catch {
    return null;
  }
}
