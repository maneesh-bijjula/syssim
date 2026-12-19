# SysSim — Interactive System Design & Traffic Simulator

Draw distributed system architectures in the browser and **actually run traffic, queueing, latency spikes, and chaos failures against them in real time**.

Static diagramming tools (Excalidraw, Lucidchart) show boxes and arrows — they can't tell you when Postgres saturates, how fast a RabbitMQ backlog grows under slow workers, or what happens when Redis is flushed during a 5× traffic spike.

**[Launch Live Demo](https://maneesh-bijjula.github.io/syssim/)** *(enable GitHub Pages in repo settings after first push)*

## What It Does

- **Interactive Architecture Canvas** — Add and connect `Client`, `CDN`, `Load Balancer`, `API Server`, `Redis Cache`, `Message Queue`, `Worker Pool`, `Primary DB`, `Read Replica`, and `Object Storage` nodes.
- **Real-Time Queueing & Latency Engine** — M/M/c-inspired latency curves, queue backlog accumulation & overflow drops, cache hit/miss offloading, and live p50 / p95 / p99 + availability sparklines.
- **Chaos Lab** — One-click `Traffic Spike (5×)`, `Kill Primary DB`, `Flush Redis Cache` (simulates cold-cache stampede and gradual warm-up), and `Slow Down Workers`.
- **Live Bottleneck Advisor** — Detects offline nodes, single points of failure (SPOFs), rising queue depths, and saturated services with concrete remediation tips and estimated monthly cost.
- **Built-In Templates** — Start from:
  - **Distributed Job Platform** (Spring Boot API, Postgres outbox, RabbitMQ, Worker Pool, S3)
  - **Real-Time Collaborative Editor** (Yjs/Hocuspocus cluster, Redis Pub/Sub, Postgres + Read Replicas)
  - **High-Traffic URL Shortener** (CDN, Redis LRU cache, Read Replicas)
  - **Flash Sale API (Stress Test)** (deliberately tight DB & workers for chaos drills)
- **Zero-Backend Shareable Links** — Share any custom architecture via URL hash (`#arch=...`) or export it as JSON.

## Architecture

```mermaid
flowchart LR
    UI["React + React Flow Canvas"] --> State["Node/Edge Graph + Chaos Controls"]
    State --> Engine["Deterministic Simulation Engine (src/engine/)"]
    Engine --> Metrics["Node & Edge Telemetry + Bottleneck Advisor"]
    Metrics --> UI
    State --> Share["URL Hash Codec / JSON Export"]
```

Everything executes client-side with zero required backend, so the app can run statically at **$0 hosting cost** and never fails under traffic spikes.

## Run Locally

```bash
npm install
npm run dev
```

## Scripts

```bash
npm run typecheck   # TypeScript strict check
npm test            # Vitest simulation engine tests
npm run build       # Production bundle (dist/)
```

## License

MIT
