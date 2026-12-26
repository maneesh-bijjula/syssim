# System Design Simulator

An interactive browser-based distributed system design and failure simulator built with TypeScript, React, React Flow, and Tailwind CSS. Model infrastructure graphs, push traffic spikes, trigger failures, and inspect queue buildup, latency curves, autoscaling, and bottlenecks in real time.

**[Open Live Demo →](https://maneesh-bijjula.github.io/system-design-simulator/)**

![System Design Simulator under 5x flash-sale load showing live bottlenecks, downstream queue drain analysis, and telemetry sparklines](docs/screenshots/simulator.png)

## Key Capabilities

- **Interactive Architecture Canvas:** Add, configure, and connect 10 infrastructure components — `Client Traffic`, `CDN`, `Load Balancer`, `API Server`, `Redis Cache`, `Message Queue`, `Worker Pool`, `Primary Database`, `Read Replica`, and `Object Storage`. Click any edge to edit its label or routing weight split.
- **Kubernetes HPA / KEDA Autoscaling:** Enable per-node autoscaling on `API Server`, `Load Balancer`, and `Worker Pool` with configurable target utilization, min/max pods, cooldown lag, and live `HPA` badges.
- **Challenge Mode:** 4 graded architecture scenarios (*Startup Launch Spike*, *Viral URL Shortener*, *Flash Sale + Kubernetes HPA*, *Collaborative Editor Peak*) evaluating throughput, p95 latency, availability, and monthly budget.
- **Traffic & Queueing Engine:** Evaluates directed acyclic flows with M/M/c-inspired latency curves, parallel replica scaling, cache and CDN offloading, queue backlog accumulation and overflow drops, and exact served-throughput accounting.
- **Chaos Lab:** Inject `Traffic Spikes (up to 6×)`, `Kill Primary DB`, `Flush Redis Cache`, and `Slow Down Workers` to observe cascading saturation and latency spikes live.
- **Bottleneck Advisor & Telemetry:** Flags offline nodes, single points of failure, broker vs. downstream queue drain bottlenecks, and saturated services alongside live sparklines for throughput, availability, p95 latency, error rate, p50/p99, and estimated monthly cost.
- **Shareable Architectures:** Zero-backend `#arch=` URL hash sharing and JSON export, with responsive slide-over drawers for tablet and mobile.

## Built-In Templates

| Template | Focus | Highlights |
| --- | --- | --- |
| **Distributed Job Platform** | Async processing | Spring Boot API, Postgres transactional outbox, RabbitMQ broker, leased worker pool, S3 storage |
| **Real-Time Collaborative Editor** | Stateful WebSockets | Edge CDN, sticky gateway, Hocuspocus/Yjs cluster, Redis Pub/Sub delta bus, Postgres + read replicas |
| **High-Traffic URL Shortener** | Read-heavy caching | CDN + Redis LRU offloading with 95% read traffic routed to read replicas |
| **Flash Sale API (Stress Test)** | Chaos & bottlenecks | Tight DB and worker pool for testing 5× spikes and cache stampedes |

## Architecture

```mermaid
flowchart TD
    UI["React + React Flow Canvas"] --> State["DAG Graph + Chaos Controls"]
    State --> Engine["Deterministic Simulation Engine"]
    Engine --> Telemetry["Node/Edge Metrics, Sparklines & Bottleneck Advisor"]
    Telemetry --> UI
    State --> Codec["URL Hash Codec / JSON Export"]
```

All simulation executes client-side for deterministic, unit-testable traffic propagation with no backend dependency.

## Run Locally

```bash
git clone https://github.com/maneesh-bijjula/system-design-simulator.git
cd system-design-simulator
npm install
npm run dev
```

```bash
npm run typecheck && npm test && npm run build
```

## License

MIT — see [LICENSE](LICENSE).
