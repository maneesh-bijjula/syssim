import { NODE_CATALOG } from './catalog';
import type { ArchNode, SimTemplate } from './types';

function n(
  id: string,
  kind: ArchNode['data']['kind'],
  x: number,
  y: number,
  overrides: Partial<ArchNode['data']> = {},
): ArchNode {
  return {
    id,
    position: { x, y },
    data: { ...NODE_CATALOG[kind].defaults, ...overrides },
  };
}

export const SIM_TEMPLATES: SimTemplate[] = [
  {
    id: 'job-platform',
    name: 'Distributed Job Platform',
    badge: 'Featured',
    description:
      'Async job service with Spring Boot API, Postgres outbox, RabbitMQ queue, worker pool, and S3 artifacts.',
    defaultTrafficMultiplier: 1,
    nodes: [
      n('clients', 'client', 40, 210, {
        label: 'API Clients',
        rps: 620,
        subtitle: 'Batch & HTTP Submitters',
      }),
      n('lb', 'lb', 290, 210, {
        label: 'Load Balancer',
        replicas: 2,
        capacityPerReplica: 6000,
      }),
      n('api', 'api', 540, 210, {
        label: 'Spring Boot API',
        replicas: 3,
        capacityPerReplica: 450,
        baseLatencyMs: 14,
        subtitle: 'Auth, Quotas & Outbox',
      }),
      n('db', 'db', 820, 70, {
        label: 'Postgres Primary',
        replicas: 1,
        capacityPerReplica: 650,
        baseLatencyMs: 11,
        subtitle: 'Jobs + Outbox Table',
      }),
      n('queue', 'queue', 820, 290, {
        label: 'RabbitMQ Broker',
        replicas: 1,
        capacityPerReplica: 3000,
        maxQueueDepth: 2000,
        subtitle: 'Confirmed Outbox Relay',
      }),
      n('worker', 'worker', 1080, 290, {
        label: 'Worker Pool',
        replicas: 4,
        capacityPerReplica: 220,
        baseLatencyMs: 36,
        subtitle: 'Leased Job Executors',
      }),
      n('storage', 'storage', 1340, 290, {
        label: 'Object Storage',
        replicas: 1,
        capacityPerReplica: 8000,
        subtitle: 'Job Artifacts & Backups',
      }),
    ],
    edges: [
      { id: 'e-c-lb', source: 'clients', target: 'lb' },
      { id: 'e-lb-api', source: 'lb', target: 'api' },
      { id: 'e-api-db', source: 'api', target: 'db', label: 'tx outbox', weight: 0.55 },
      { id: 'e-api-q', source: 'api', target: 'queue', label: 'relay', weight: 0.45 },
      { id: 'e-q-w', source: 'queue', target: 'worker', label: 'consume' },
      { id: 'e-w-s3', source: 'worker', target: 'storage', label: 'results' },
    ],
  },
  {
    id: 'collab-workspace',
    name: 'Real-Time Collaborative Editor',
    badge: 'CRDT',
    description:
      'Yjs WebSocket cluster synced via Redis Pub/Sub with transactional Postgres persistence and read replicas.',
    defaultTrafficMultiplier: 1,
    nodes: [
      n('clients', 'client', 40, 200, {
        label: 'Active Editors',
        rps: 1100,
        subtitle: 'WebSocket CRDT Updates',
      }),
      n('cdn', 'cdn', 290, 200, {
        label: 'Edge CDN',
        hitRate: 0.35,
        subtitle: 'Static App + Assets',
      }),
      n('lb', 'lb', 530, 200, {
        label: 'WS Gateway',
        replicas: 2,
        capacityPerReplica: 5000,
        subtitle: 'Sticky nginx Ingress',
      }),
      n('api', 'api', 770, 200, {
        label: 'Hocuspocus Nodes',
        replicas: 4,
        capacityPerReplica: 380,
        baseLatencyMs: 12,
        subtitle: 'Yjs Sync & Awareness',
      }),
      n('cache', 'cache', 1040, 75, {
        label: 'Redis Pub/Sub',
        replicas: 2,
        capacityPerReplica: 8000,
        hitRate: 0.72,
        subtitle: 'Delta Broadcast Bus',
      }),
      n('db', 'db', 1040, 290, {
        label: 'Postgres Primary',
        replicas: 1,
        capacityPerReplica: 550,
        baseLatencyMs: 13,
        subtitle: 'CRDT Binary Snapshots',
      }),
      n('replica', 'replica', 1300, 290, {
        label: 'Read Replica',
        replicas: 2,
        capacityPerReplica: 850,
        subtitle: 'Snapshot Confirmations',
      }),
    ],
    edges: [
      { id: 'e-c-cdn', source: 'clients', target: 'cdn' },
      { id: 'e-cdn-lb', source: 'cdn', target: 'lb' },
      { id: 'e-lb-api', source: 'lb', target: 'api' },
      { id: 'e-api-redis', source: 'api', target: 'cache', label: 'deltas', weight: 0.6 },
      { id: 'e-api-db', source: 'api', target: 'db', label: 'persist', weight: 0.4 },
      { id: 'e-db-rep', source: 'db', target: 'replica', label: 'stream' },
    ],
  },
  {
    id: 'url-shortener',
    name: 'High-Traffic URL Shortener',
    badge: 'Read-Heavy',
    description:
      'Classic 95% read workload protected by CDN, Redis cache, and horizontally scaled read replicas.',
    defaultTrafficMultiplier: 1,
    nodes: [
      n('clients', 'client', 40, 200, {
        label: 'Global Users',
        rps: 3200,
        subtitle: '95% Redirects / 5% Creates',
      }),
      n('cdn', 'cdn', 290, 200, {
        label: 'Edge CDN',
        hitRate: 0.55,
        subtitle: 'Hot Short-Links',
      }),
      n('lb', 'lb', 530, 200, {
        label: 'Load Balancer',
        replicas: 2,
      }),
      n('api', 'api', 770, 200, {
        label: 'Redirect API',
        replicas: 3,
        capacityPerReplica: 900,
        baseLatencyMs: 6,
      }),
      n('cache', 'cache', 1030, 90, {
        label: 'Redis Cache',
        replicas: 2,
        capacityPerReplica: 7000,
        hitRate: 0.86,
        subtitle: 'LRU Hot Keys',
      }),
      n('db', 'db', 1030, 300, {
        label: 'Postgres Primary',
        replicas: 1,
        capacityPerReplica: 700,
        subtitle: 'Short-Code Writes',
      }),
      n('replica', 'replica', 1290, 90, {
        label: 'Read Replicas',
        replicas: 2,
        capacityPerReplica: 1000,
        subtitle: 'Cache-Miss Lookups',
      }),
    ],
    edges: [
      { id: 'e-c-cdn', source: 'clients', target: 'cdn' },
      { id: 'e-cdn-lb', source: 'cdn', target: 'lb' },
      { id: 'e-lb-api', source: 'lb', target: 'api' },
      { id: 'e-api-cache', source: 'api', target: 'cache', label: 'reads', weight: 0.85 },
      { id: 'e-api-db', source: 'api', target: 'db', label: 'writes', weight: 0.15 },
      { id: 'e-cache-rep', source: 'cache', target: 'replica', label: 'misses' },
    ],
  },
  {
    id: 'flash-sale',
    name: 'Flash Sale API (Stress Test)',
    badge: 'Chaos',
    description:
      'Deliberately tight DB & worker pool. Hit "Traffic Spike 5×" or "Flush Redis" to watch bottlenecks cascade.',
    defaultTrafficMultiplier: 1,
    nodes: [
      n('clients', 'client', 40, 200, {
        label: 'Shoppers',
        rps: 550,
        subtitle: 'Checkout Bursts',
      }),
      n('lb', 'lb', 280, 200, {
        label: 'API Gateway',
        replicas: 1,
        capacityPerReplica: 4500,
      }),
      n('api', 'api', 520, 200, {
        label: 'Checkout API',
        replicas: 2,
        capacityPerReplica: 420,
        baseLatencyMs: 18,
      }),
      n('cache', 'cache', 780, 80, {
        label: 'Inventory Cache',
        replicas: 1,
        capacityPerReplica: 2200,
        hitRate: 0.7,
      }),
      n('queue', 'queue', 780, 290, {
        label: 'Order Queue',
        replicas: 1,
        capacityPerReplica: 2200,
        maxQueueDepth: 900,
      }),
      n('db', 'db', 1050, 80, {
        label: 'Orders Primary',
        replicas: 1,
        capacityPerReplica: 320,
        baseLatencyMs: 16,
        subtitle: 'Hot Row Locks',
      }),
      n('worker', 'worker', 1050, 290, {
        label: 'Fulfillment Pool',
        replicas: 2,
        capacityPerReplica: 180,
        baseLatencyMs: 42,
      }),
    ],
    edges: [
      { id: 'e-c-lb', source: 'clients', target: 'lb' },
      { id: 'e-lb-api', source: 'lb', target: 'api' },
      { id: 'e-api-cache', source: 'api', target: 'cache', label: 'stock', weight: 0.55 },
      { id: 'e-api-q', source: 'api', target: 'queue', label: 'orders', weight: 0.45 },
      { id: 'e-cache-db', source: 'cache', target: 'db', label: 'misses' },
      { id: 'e-q-w', source: 'queue', target: 'worker', label: 'process' },
    ],
  },
];
