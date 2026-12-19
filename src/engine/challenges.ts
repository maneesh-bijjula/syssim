import type { ChallengeEvaluation, ChallengeSpec, SimulationResult } from './types';

export const SYSTEM_CHALLENGES: ChallengeSpec[] = [
  {
    id: 'startup-launch',
    title: 'Startup Launch Spike',
    difficulty: 'Starter',
    templateId: 'job-platform',
    trafficMultiplier: 2,
    prompt:
      'Traffic doubled on launch day. Keep the job platform fast and reliable without overspending.',
    hint: 'Enable HPA Auto-Scale on Spring Boot API & Worker Pool or add a Redis Cache in front of Postgres.',
    minThroughputRps: 1180,
    maxP95Ms: 180,
    minAvailabilityPct: 98.5,
    maxCostMonthly: 950,
  },
  {
    id: 'url-shortener-scale',
    title: 'Viral URL Shortener',
    difficulty: 'Intermediate',
    templateId: 'url-shortener',
    trafficMultiplier: 2.5,
    prompt:
      'A viral link drives 8,000 RPS. Maintain low p95 latency and high availability on a tight budget.',
    hint: 'Tune CDN/Redis hit rates and enable HPA on the Redirect API instead of over-provisioning Postgres.',
    minThroughputRps: 7800,
    maxP95Ms: 65,
    minAvailabilityPct: 99,
    maxCostMonthly: 1100,
  },
  {
    id: 'flash-sale-hpa',
    title: 'Flash Sale + Kubernetes HPA',
    difficulty: 'Intermediate',
    templateId: 'flash-sale',
    trafficMultiplier: 3,
    prompt:
      'Checkout traffic surges 3×! Absorb the spike with autoscaling & caching while keeping monthly spend capped.',
    hint: 'Enable HPA (target 70%) on Checkout API and Fulfillment Pool, and tune Inventory Cache hit rate.',
    minThroughputRps: 1550,
    maxP95Ms: 220,
    minAvailabilityPct: 97,
    maxCostMonthly: 1200,
  },
  {
    id: 'collab-peak',
    title: 'Collaborative Editor Peak',
    difficulty: 'Hard',
    templateId: 'collab-workspace',
    trafficMultiplier: 3,
    prompt:
      '3,300 RPS of concurrent CRDT edits hit your WebSocket cluster. Hit strict latency & availability SLAs.',
    hint: 'Scale Hocuspocus Nodes (or enable HPA), boost Redis Pub/Sub headroom, and protect Postgres Primary.',
    minThroughputRps: 3150,
    maxP95Ms: 95,
    minAvailabilityPct: 99,
    maxCostMonthly: 1550,
  },
];

export function evaluateChallenge(
  challenge: ChallengeSpec,
  result: SimulationResult,
): ChallengeEvaluation {
  const checks = [
    {
      id: 'throughput',
      label: 'Throughput',
      target: `≥ ${challenge.minThroughputRps.toLocaleString()} rps`,
      actual: `${Math.round(result.throughputRps).toLocaleString()} rps`,
      passed: result.throughputRps >= challenge.minThroughputRps,
    },
    {
      id: 'p95',
      label: 'p95 Latency',
      target: `≤ ${challenge.maxP95Ms} ms`,
      actual: `${Math.round(result.p95Ms)} ms`,
      passed: result.p95Ms > 0 && result.p95Ms <= challenge.maxP95Ms,
    },
    {
      id: 'availability',
      label: 'Availability',
      target: `≥ ${challenge.minAvailabilityPct}%`,
      actual: `${result.availabilityPct.toFixed(1)}%`,
      passed: result.availabilityPct >= challenge.minAvailabilityPct,
    },
    {
      id: 'cost',
      label: 'Est. Cost',
      target: `≤ $${challenge.maxCostMonthly.toLocaleString()}/mo`,
      actual: `$${result.totalCostMonthly.toLocaleString()}/mo`,
      passed: result.totalCostMonthly <= challenge.maxCostMonthly,
    },
  ];

  return {
    passedAll: checks.every((c) => c.passed),
    checks,
  };
}
