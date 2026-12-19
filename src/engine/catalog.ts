import type { InfraNodeData, NodeKind } from './types';

export interface CatalogEntry {
  kind: NodeKind;
  name: string;
  shortLabel: string;
  accent: string;
  description: string;
  interviewTip: string;
  defaults: InfraNodeData;
}

export const NODE_CATALOG: Record<NodeKind, CatalogEntry> = {
  client: {
    kind: 'client',
    name: 'Client Traffic',
    shortLabel: 'Clients',
    accent: 'sky',
    description: 'Inbound HTTP, WebSocket, or mobile traffic source.',
    interviewTip:
      'Always clarify peak vs average RPS, read/write ratio, and burstiness (e.g. 5× flash sale spikes).',
    defaults: {
      label: 'Client Traffic',
      kind: 'client',
      replicas: 1,
      capacityPerReplica: 100000,
      baseLatencyMs: 0,
      costPerReplica: 0,
      rps: 800,
      subtitle: 'Web & Mobile Users',
    },
  },
  cdn: {
    kind: 'cdn',
    name: 'CDN / Edge Cache',
    shortLabel: 'CDN',
    accent: 'cyan',
    description: 'Serves static assets and cacheable reads at the edge before hitting origin.',
    interviewTip:
      'CDNs slash origin load and global RTT, but watch cache invalidation (TTLs, versioned asset URLs).',
    defaults: {
      label: 'Edge CDN',
      kind: 'cdn',
      replicas: 1,
      capacityPerReplica: 25000,
      baseLatencyMs: 8,
      hitRate: 0.65,
      costPerReplica: 45,
      subtitle: 'Global PoP Cache',
    },
  },
  lb: {
    kind: 'lb',
    name: 'Load Balancer',
    shortLabel: 'LB',
    accent: 'indigo',
    description: 'Distributes inbound requests across healthy backend instances with health checks.',
    interviewTip:
      'Discuss L4 vs L7 routing, sticky sessions for WebSockets, and active health checks to evict dead nodes.',
    defaults: {
      label: 'Load Balancer',
      kind: 'lb',
      replicas: 2,
      capacityPerReplica: 8000,
      baseLatencyMs: 2,
      costPerReplica: 25,
      subtitle: 'L7 Reverse Proxy',
    },
  },
  api: {
    kind: 'api',
    name: 'API Server',
    shortLabel: 'API',
    accent: 'violet',
    description: 'Stateless application servers handling auth, validation, and orchestration.',
    interviewTip:
      'Keep API servers stateless so horizontal autoscaling works cleanly. Watch connection-pool limits to Postgres.',
    defaults: {
      label: 'API Service',
      kind: 'api',
      replicas: 3,
      capacityPerReplica: 500,
      baseLatencyMs: 14,
      costPerReplica: 60,
      subtitle: 'Stateless REST / WS',
    },
  },
  cache: {
    kind: 'cache',
    name: 'Redis Cache',
    shortLabel: 'Cache',
    accent: 'rose',
    description: 'In-memory key-value cache absorbing hot reads and protecting databases.',
    interviewTip:
      'Flushing Redis causes a cache stampede straight onto Postgres. Mitigate with request coalescing and jittered TTLs.',
    defaults: {
      label: 'Redis Cache',
      kind: 'cache',
      replicas: 2,
      capacityPerReplica: 6000,
      baseLatencyMs: 1.5,
      hitRate: 0.82,
      costPerReplica: 55,
      subtitle: 'In-Memory LRU',
    },
  },
  queue: {
    kind: 'queue',
    name: 'Message Queue',
    shortLabel: 'Queue',
    accent: 'amber',
    description: 'Durable broker decoupling async jobs from request latency and smoothing bursts.',
    interviewTip:
      'Pair with a transactional outbox + dead-letter queue (DLQ) so broker outages never drop accepted work.',
    defaults: {
      label: 'Job Queue',
      kind: 'queue',
      replicas: 1,
      capacityPerReplica: 4500,
      baseLatencyMs: 3,
      maxQueueDepth: 2500,
      costPerReplica: 70,
      subtitle: 'RabbitMQ / Kafka',
    },
  },
  worker: {
    kind: 'worker',
    name: 'Worker Pool',
    shortLabel: 'Worker',
    accent: 'orange',
    description: 'Background consumers draining queued work with leases and idempotent retries.',
    interviewTip:
      'Workers need renewable leases, generation fencing, and bounded prefetch so slow jobs do not starve fast ones.',
    defaults: {
      label: 'Worker Pool',
      kind: 'worker',
      replicas: 4,
      capacityPerReplica: 250,
      baseLatencyMs: 38,
      costPerReplica: 45,
      subtitle: 'Async Consumers',
    },
  },
  db: {
    kind: 'db',
    name: 'Primary Database',
    shortLabel: 'Primary DB',
    accent: 'emerald',
    description: 'Authoritative relational store handling writes, transactions, and locks.',
    interviewTip:
      'The primary DB is the most common single point of failure (SPOF). Offload reads to replicas and hot lookups to Redis.',
    defaults: {
      label: 'Postgres Primary',
      kind: 'db',
      replicas: 1,
      capacityPerReplica: 750,
      baseLatencyMs: 12,
      costPerReplica: 180,
      subtitle: 'Read / Write Leader',
    },
  },
  replica: {
    kind: 'replica',
    name: 'Read Replica',
    shortLabel: 'Replica',
    accent: 'teal',
    description: 'Streaming replica absorbing read-heavy queries with slight replication lag.',
    interviewTip:
      'Explain read-after-write consistency: route critical user reads to Primary or track replica LSN.',
    defaults: {
      label: 'Read Replica',
      kind: 'replica',
      replicas: 2,
      capacityPerReplica: 900,
      baseLatencyMs: 10,
      costPerReplica: 120,
      subtitle: 'Async Read Pool',
    },
  },
  storage: {
    kind: 'storage',
    name: 'Object Storage',
    shortLabel: 'S3',
    accent: 'slate',
    description: 'Durable blob storage for uploads, media, snapshots, and backups.',
    interviewTip:
      'Use presigned multipart URLs so browsers upload bytes straight to S3 instead of saturating API servers.',
    defaults: {
      label: 'Object Storage',
      kind: 'storage',
      replicas: 1,
      capacityPerReplica: 10000,
      baseLatencyMs: 28,
      costPerReplica: 35,
      subtitle: 'S3-Compatible Blobs',
    },
  },
};

export const PALETTE_ORDER: NodeKind[] = [
  'client',
  'cdn',
  'lb',
  'api',
  'cache',
  'queue',
  'worker',
  'db',
  'replica',
  'storage',
];
