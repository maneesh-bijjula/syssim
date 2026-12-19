import { AlertTriangle, CheckCircle2, Info, Lightbulb, Skull, Trash2 } from 'lucide-react';
import { NODE_CATALOG } from '../engine/catalog';
import type { ArchNode, InfraNodeData, SimulationResult } from '../engine/types';
import { ACCENT_CLASSES, NodeIcon } from './icons';

interface RightInspectorProps {
  selectedNode: ArchNode | null;
  simulation: SimulationResult;
  onUpdateNode: (id: string, patch: Partial<InfraNodeData>) => void;
  onDeleteNode: (id: string) => void;
  onFocusNode: (id: string) => void;
}

export function RightInspector({
  selectedNode,
  simulation,
  onUpdateNode,
  onDeleteNode,
  onFocusNode,
}: RightInspectorProps) {
  if (!selectedNode) {
    return (
      <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-l border-slate-800/90 bg-slate-950/80 p-3.5">
        <div className="mb-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Live Bottleneck Advisor
          </h2>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Click any node on the canvas to tune capacity, replicas, or inject faults.
          </p>
        </div>

        {simulation.findings.length === 0 ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              All systems healthy
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-emerald-200/80">
              No saturated nodes or backlogs detected at the current traffic level. Try bumping the traffic multiplier or killing the primary DB!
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
              Scale replicas down to optimize spend while keeping p95 latency under target.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const d = selectedNode.data;
  const entry = NODE_CATALOG[d.kind];
  const accent = ACCENT_CLASSES[d.kind];
  const m = simulation.nodes[selectedNode.id];

  return (
    <aside className="flex w-72 shrink-0 flex-col overflow-y-auto border-l border-slate-800/90 bg-slate-950/80 p-3.5">
      {/* Header */}
      <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accent.bg} ${accent.text}`}>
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
            <div className="text-[10px] text-slate-400">Capacity</div>
            <div className="font-mono text-xs font-semibold text-white">
              {d.kind === 'client' ? '∞' : `${Math.round(m.effectiveCapacity)} rps`}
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
              step={50}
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
                max={12}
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
                step={50}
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
