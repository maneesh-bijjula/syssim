# System Design Simulator

[![CI](https://github.com/maneesh-bijjula/system-design-simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/maneesh-bijjula/system-design-simulator/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/demo-live%20on%20GitHub%20Pages-0ea5e9)](https://maneesh-bijjula.github.io/system-design-simulator/)
[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)

An interactive browser-based **distributed system design and failure simulator** built with **TypeScript, React, React Flow, and Tailwind CSS**.

Static diagramming tools (Excalidraw, Lucidchart) draw boxes and arrows, but cannot show when a database saturates, how fast a message queue builds backlog under slow workers, or what happens when Redis is flushed during a 5× traffic spike. System Design Simulator lets you **build architectures and stress-test them live** with zero setup.

**[Launch Live Simulator →](https://maneesh-bijjula.github.io/system-design-simulator/)**

![System Design Simulator under 5x flash-sale load showing live bottlenecks, downstream queue drain analysis, and telemetry sparklines](docs/screenshots/simulator.png)

## Key Capabilities

- **Interactive Architecture Canvas:** Add, configure, and connect 10 infrastructure components — `Client Traffic`, `CDN`, `Load Balancer`, `API Server`, `Redis Cache`, `Message Queue`, `Worker Pool`, `Primary Database`, `Read Replica`, and `Object Storage`. Click any edge to edit its label or routing weight split.
- **Kubernetes HPA / KEDA Autoscaling:** Enable per-node autoscaling on stateless/scalable services (`API Server`, `Load Balancer`, `Worker Pool`) with configurable target utilization, min/max pods, cooldown lag, and live `HPA` badges.
- **System Design Challenge Mode:** 4 graded interview scenarios (*Startup Launch Spike*, *Viral URL Shortener*, *Flash Sale + Kubernetes HPA*, *Collaborative Editor Peak*) with a live pass/fail HUD checking throughput, p95 latency, availability, and monthly budget.
- **Real-Time Traffic & Queueing Engine:** Evaluates directed acyclic flows with M/M/c-inspired latency curves, parallel replica scaling, cache/CDN hit-miss offloading, queue backlog accumulation and overflow drops, and exact served-throughput accounting.
- **Chaos Lab:** Inject `Traffic Spikes (up to 6×)`, `Kill Primary DB`, `Flush Redis Cache` (cold-cache stampede with gradual warm-up), and `Slow Down Workers` to observe cascading saturation and latency spikes in real time.
- **Live Bottleneck Advisor:** Continuously flags offline nodes, single points of failure (SPOFs), broker vs. downstream queue drain bottlenecks, and saturated services with remediation suggestions and monthly infrastructure cost estimates.
- **Responsive UI & Live Telemetry:** Slide-over drawers for tablet/mobile, sparklines for **Throughput**, **Availability**, **p95 Latency**, **Error Rate**, **p50 / p99**, and **Estimated Monthly Cost**, plus zero-backend `#arch=` URL sharing and JSON export.

## Built-In Templates

| Template | Focus | Highlights |
| --- | --- | --- |
| **Distributed Job Platform** | Async processing | Spring Boot API, Postgres transactional outbox, RabbitMQ broker, leased worker pool, S3 storage |
| **Real-Time Collaborative Editor** | Stateful WebSockets | Edge CDN, sticky gateway, Hocuspocus/Yjs cluster, Redis Pub/Sub delta bus, Postgres + read replicas |
| **High-Traffic URL Shortener** | Read-heavy caching | CDN + Redis LRU offloading with 95% read traffic routed to read replicas |
| **Flash Sale API (Stress Test)** | Chaos & bottlenecks | Deliberately tight DB and worker pool for testing 5× spikes and cache stampedes |

## Architecture

```mermaid
flowchart LR
    UI["React + React Flow Canvas"] --> State["DAG Graph + Chaos Controls"]
    State --> Engine["Deterministic Simulation Engine (src/engine/)"]
    Engine --> Telemetry["Node/Edge Metrics, Sparklines & Bottleneck Advisor"]
    Telemetry --> UI
    State --> Codec["Validated URL Hash Codec / JSON Export"]
```

All simulation executes client-side, allowing static hosting with zero backend latency or infrastructure cost while keeping traffic propagation deterministic and unit-testable.

## Local Development

Requires Node.js 20+.

```bash
git clone https://github.com/maneesh-bijjula/system-design-simulator.git
cd system-design-simulator
npm install
npm run dev
```

### Verification Commands

```bash
npm run typecheck   # Strict TypeScript checking
npm test            # Vitest simulation engine & validation suite
npm run build       # Production build (dist/)
```

## Roadmap

- Drag-and-drop from component palette, undo/redo history, and PNG/SVG architecture export
- Circuit breaker and retry-storm chaos scenarios
- Playwright end-to-end visual and browser regression suite in CI

## License

Released under the [MIT License](LICENSE).
