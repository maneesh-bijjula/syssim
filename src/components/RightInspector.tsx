import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Cpu,
  Info,
  Lightbulb,
  Skull,
  Trash2,
  X,
} from 'lucide-react';
import { NODE_CATALOG } from '../engine/catalog';
import { isAutoScalableKind } from '../engine/simulator';
import type { ArchEdge, ArchNode, AutoScalePolicy, InfraNodeData, SimulationResult } from '../engine/types';
import { ACCENT_CLASSES, NodeIcon } from './icons';

interface RightInspectorProps {
  selectedNode: ArchNode | null;
  selectedEdge: ArchEdge | null;
  nodeLabels: Record<string, string>;
  simulation: SimulationResult;
  onUpdateNode: (id: string, patch: Partial<InfraNodeData>) => void;
  onDeleteNode: (id: string) => void;
  onUpdateEdge: (id: string, patch: { label?: string; weight?: number | undefined }) => void;
  onDeleteEdge: (id: string) => void;
  onFocusNode: (id: string) => void;
  onCloseMobile?: () => void;
}

export function RightInspector({
  selectedNode,
  selectedEdge,
  nodeLabels,
  simulation,
  onUpdateNode,
  onDeleteNode,
  onUpdateEdge,
  onDeleteEdge,
  onFocusNode,
  onCloseMobile,
}: RightInspectorProps) {
  const mobileHeader = onCloseMobile ? (
    <div className="mb-2 flex items-center justify-between lg:hidden">
      <span className="text-xs font-semibold text-white">
        {selectedNode ? 'Node Inspector' : selectedEdge ? 'Edge Inspector' : 'Bottleneck Advisor'}
      </span>
      <button
        onClick={onCloseMobile}
        className="rounded-md border border-slate-800 p-1 text-slate-400 hover:text-white"
        aria-label="Close inspector"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  ) : null;

  // --- Edge Inspector ---
  if (!selectedNode && selectedEdge) {
    const em = simulation.edges[selectedEdge.id];
    const sourceLabel = nodeLabels[selectedEdge.source] ?? selectedEdge.source;
    const targetLabel = nodeLabels[selectedEdge.target] ?? selectedEdge.target;
    const hasWeight = typeof selectedEdge.weight === 'number';

    return (
      <aside className="flex h-full w-72 shrink-0 select-none flex-col overflow-y-auto border-l border-slate-800/90 bg-slate-950/95 p-3.5 backdrop-blur">
        {mobileHeader}
        <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <ArrowRightLeft className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">Connection</div>
              <div className="truncate text-[11px] text-slate-400">
                {sourceLabel} → {targetLabel}
              </div>
            </div>
          </div>
          <button
            onClick={() => onDeleteEdge(selectedEdge.id)}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
            title="Delete connection"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {em && (
          <div className="mb-3 grid grid-cols-2 gap-1.5">
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
              <div className="text-[10px] text-slate-400">Flow Rate</div>
              <div className="font-mono text-xs font-semibold text-sky-300">
                {Math.round(em.rps)} rps
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
              <div className="text-[10px] text-slate-400">Dropped</div>
              <div className="font-mono text-xs font-semibold text-rose-300">
                {Math.round(em.droppedRps)} rps
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-300">Edge Label</label>
            <input
              value={selectedEdge.label ?? ''}
              maxLength={80}
              placeholder="e.g. reads, tx outbox, relay"
              onChange={(e) => onUpdateEdge(selectedEdge.id, { label: e.target.value })}
              className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
            />
          </div>

          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-300">Routing Weight</span>
              <span className="font-mono font-semibold text-sky-400">
                {hasWeight ? `${Math.round((selectedEdge.weight ?? 0) * 100)}%` : 'Auto split'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={hasWeight ? (selectedEdge.weight ?? 0.5) : 0.5}
              onChange={(e) =>
                onUpdateEdge(selectedEdge.id, { weight: parseFloat(e.target.value) })
              }
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
            />
            {hasWeight && (
              <button
                onClick={() => onUpdateEdge(selectedEdge.id, { weight: undefined })}
                className="mt-2 text-[10.5px] font-medium text-slate-400 hover:text-sky-300"
              >
                Reset to automatic even split
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  // --- Bottleneck Advisor (default) ---
  if (!selectedNode) {
    return (
      <aside className="flex h-full w-72 shrink-0 select-none flex-col overflow-y-auto border-l border-slate-800/90 bg-slate-950/95 p-3.5 backdrop-blur">
        {mobileHeader}
        <div className="mb-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Live Bottleneck Advisor
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Click any node or edge to tune capacity, routing splits, or Kubernetes HPA.
          </p>
        </div>

        {simulation.findings.length === 0 ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              All systems healthy
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/80">
              No saturated nodes or backlogs detected at the current traffic level. Try bumping the
              traffic multiplier, starting a Challenge, or killing the primary DB!
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {simulation.findings.map((f) => {
              const isCrit = f.severity === 'critical';
              const isWarn = f.severity === 'warning';
              return (
                <button
                  key={f.id}
                  onClick={() => f.nodeId && onFocusNode(f.nodeId)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    isCrit
                      ? 'border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15'
                      : isWarn
                        ? 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15'
                        : 'border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/15'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {isCrit || isWarn ? (
                      <AlertTriangle
                        className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                          isCrit ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      />
                    ) : (
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100">{f.title}</div>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-300">{f.detail}</p>
                      <p className="mt-1.5 text-[10.5px] font-medium text-sky-300">
                        Fix: {f.recommendation}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="mt-auto pt-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Cost Summary
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="font-mono text-lg font-bold text-white">
                ${simulation.totalCostMonthly.toLocaleString()}
              </span>
              <span className="text-[11px] text-slate-400">est. / month</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">
              Scale replicas down or use HPA to balance spend with p95 latency.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  // --- Node Inspector ---
  const d = selectedNode.data;
  const entry = NODE_CATALOG[d.kind];
  const accent = ACCENT_CLASSES[d.kind];
  const m = simulation.nodes[selectedNode.id];
  const canAutoScale = isAutoScalableKind(d.kind);
  const autoScale: AutoScalePolicy = d.autoScale ?? {
    enabled: false,
    minReplicas: Math.max(1, d.replicas),
    maxReplicas: Math.max(d.replicas + 4, 8),
    targetUtilization: 0.7,
  };

  return (
    <aside className="flex h-full w-72 shrink-0 select-none flex-col overflow-y-auto border-l border-slate-800/90 bg-slate-950/95 p-3.5 backdrop-blur">
      {mobileHeader}
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accent.bg} ${accent.text}`}
          >
            <NodeIcon kind={d.kind} className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <input
              value={d.label}
              maxLength={120}
              onChange={(e) => onUpdateNode(selectedNode.id, { label: e.target.value })}
              onBlur={() => {
                if (!d.label.trim()) onUpdateNode(selectedNode.id, { label: entry.name });
              }}
              className="w-full rounded bg-transparent text-sm font-semibold text-white outline-none focus:bg-slate-900 focus:px-1"
            />
            <div className="text-[11px] text-slate-400">{entry.name}</div>
          </div>
        </div>
        <button
          onClick={() => onDeleteNode(selectedNode.id)}
          className="rounded-lg border border-slate-800 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-400"
          title="Delete node"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Snapshot */}
      {m && (
        <div className="mb-3 grid grid-cols-2 gap-1.5">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-[10px] text-slate-400">Incoming</div>
            <div className="font-mono text-xs font-semibold text-white">
              {Math.round(m.incomingRps)} rps
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-[10px] text-slate-400">
              {d.kind === 'queue' ? 'Drain Cap' : 'Capacity'}
            </div>
            <div className="font-mono text-xs font-semibold text-white">
              {d.kind === 'client'
                ? '∞'
                : `${Math.round(d.kind === 'queue' ? (m.drainCapacity ?? 0) : m.effectiveCapacity)} rps`}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-[10px] text-slate-400">Latency</div>
            <div className="font-mono text-xs font-semibold text-emerald-300">
              {Math.round(m.latencyMs)} ms
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-2">
            <div className="text-[10px] text-slate-400">Node Cost</div>
            <div className="font-mono text-xs font-semibold text-slate-200">
              ${m.costMonthly}/mo
            </div>
          </div>
        </div>
      )}

      {/* Tuning Controls */}
      <div className="space-y-3">
        {d.kind === 'client' ? (
          <div>
            <div className="mb-1 flex justify-between text-[11px]">
              <span className="text-slate-300">Base Traffic (RPS)</span>
              <span className="font-mono font-semibold text-sky-400">{d.rps ?? 0}</span>
            </div>
            <input
              type="range"
              min={50}
              max={6000}
              step={10}
              value={d.rps ?? 500}
              onChange={(e) => onUpdateNode(selectedNode.id, { rps: parseInt(e.target.value, 10) })}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
            />
          </div>
        ) : (
          <>
            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">Replicas</span>
                <span className="font-mono font-semibold text-white">×{d.replicas}</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={d.replicas}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { replicas: parseInt(e.target.value, 10) })
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">Capacity / Replica</span>
                <span className="font-mono font-semibold text-white">
                  {d.capacityPerReplica} rps
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={8000}
                step={10}
                value={d.capacityPerReplica}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, {
                    capacityPerReplica: parseInt(e.target.value, 10),
                  })
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-300">Base Latency</span>
                <span className="font-mono font-semibold text-white">{d.baseLatencyMs} ms</span>
              </div>
              <input
                type="range"
                min={1}
                max={120}
                step={1}
                value={d.baseLatencyMs}
                onChange={(e) =>
                  onUpdateNode(selectedNode.id, { baseLatencyMs: parseInt(e.target.value, 10) })
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
              />
            </div>

            {(d.kind === 'cache' || d.kind === 'cdn') && (
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-300">Cache Hit Rate</span>
                  <span className="font-mono font-semibold text-cyan-300">
                    {Math.round((d.hitRate ?? 0) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={0.98}
                  step={0.01}
                  value={d.hitRate ?? 0.75}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, { hitRate: parseFloat(e.target.value) })
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-cyan-400"
                />
              </div>
            )}

            {d.kind === 'queue' && (
              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-300">Max Queue Depth</span>
                  <span className="font-mono font-semibold text-amber-300">
                    {d.maxQueueDepth ?? 1000}
                  </span>
                </div>
                <input
                  type="range"
                  min={200}
                  max={10000}
                  step={100}
                  value={d.maxQueueDepth ?? 1000}
                  onChange={(e) =>
                    onUpdateNode(selectedNode.id, {
                      maxQueueDepth: parseInt(e.target.value, 10),
                    })
                  }
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-amber-400"
                />
              </div>
            )}

            {/* Kubernetes HPA / KEDA Auto-Scale */}
            {canAutoScale ? (
              <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/5 p-2.5">
                <label className="flex cursor-pointer items-center justify-between text-[11px] font-semibold text-indigo-200">
                  <span className="flex items-center gap-1.5">
                    <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                    Auto-Scale ({d.kind === 'worker' ? 'KEDA' : 'K8s HPA'})
                  </span>
                  <input
                    type="checkbox"
                    checked={autoScale.enabled}
                    onChange={(e) =>
                      onUpdateNode(selectedNode.id, {
                        autoScale: { ...autoScale, enabled: e.target.checked },
                      })
                    }
                    className="h-3.5 w-3.5 accent-indigo-500"
                  />
                </label>
                {autoScale.enabled && (
                  <div className="mt-2 space-y-2 border-t border-indigo-500/20 pt-2">
                    <div>
                      <div className="mb-0.5 flex justify-between text-[10px] text-slate-300">
                        <span>Target Utilization</span>
                        <span className="font-mono text-indigo-300">
                          {Math.round(autoScale.targetUtilization * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={0.9}
                        step={0.05}
                        value={autoScale.targetUtilization}
                        onChange={(e) =>
                          onUpdateNode(selectedNode.id, {
                            autoScale: {
                              ...autoScale,
                              targetUtilization: parseFloat(e.target.value),
                            },
                          })
                        }
                        className="h-1 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-indigo-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <div>
                        <div className="mb-0.5 text-slate-400">Min Pods</div>
                        <input
                          type="number"
                          min={1}
                          max={autoScale.maxReplicas}
                          value={autoScale.minReplicas}
                          onChange={(e) => {
                            const raw = parseInt(e.target.value || '1', 10);
                            const min = Number.isNaN(raw) ? 1 : Math.min(20, Math.max(1, raw));
                            onUpdateNode(selectedNode.id, {
                              autoScale: {
                                ...autoScale,
                                minReplicas: min,
                                maxReplicas: Math.max(min, autoScale.maxReplicas),
                              },
                            });
                          }}
                          className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-white outline-none focus:border-indigo-400"
                        />
                      </div>
                      <div>
                        <div className="mb-0.5 text-slate-400">Max Pods</div>
                        <input
                          type="number"
                          min={autoScale.minReplicas}
                          max={20}
                          value={autoScale.maxReplicas}
                          onChange={(e) => {
                            const max = Math.min(
                              20,
                              Math.max(autoScale.minReplicas, parseInt(e.target.value || '1', 10)),
                            );
                            onUpdateNode(selectedNode.id, {
                              autoScale: { ...autoScale, maxReplicas: max },
                            });
                          }}
                          className="w-full rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono text-white outline-none focus:border-indigo-400"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : d.kind === 'db' ? (
              <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-2.5 py-1.5 text-[10px] leading-snug text-slate-400">
                Stateful leader: horizontal pod autoscaling (HPA) does not apply to a single write
                primary. Scale vertically or add Read Replicas + Redis.
              </div>
            ) : null}

            <button
              onClick={() => onUpdateNode(selectedNode.id, { failed: !d.failed })}
              className={`flex w-full items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                d.failed
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25'
              }`}
            >
              <Skull className="h-3.5 w-3.5" />
              {d.failed ? 'Revive Node' : 'Kill Node (Simulate Crash)'}
            </button>
          </>
        )}
      </div>

      {/* Interview Note */}
      <div className="mt-auto pt-4">
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
            <Lightbulb className="h-3.5 w-3.5" />
            Design Tradeoff
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{entry.interviewTip}</p>
        </div>
      </div>
    </aside>
  );
}
