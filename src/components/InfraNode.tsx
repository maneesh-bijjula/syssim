import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Skull } from 'lucide-react';
import type { InfraNodeData, NodeMetrics } from '../engine/types';
import { ACCENT_CLASSES, NodeIcon } from './icons';

export interface FlowNodeData extends InfraNodeData {
  metrics?: NodeMetrics;
}

function fmtRps(val: number): string {
  if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return `${Math.round(val)}`;
}

export function InfraNode({ data, selected }: NodeProps) {
  const d = data as FlowNodeData;
  const m = d.metrics;
  const accent = ACCENT_CLASSES[d.kind];
  const status = m?.status ?? (d.failed ? 'failed' : 'healthy');

  const borderClass =
    status === 'failed'
      ? 'border-rose-500 shadow-[0_0_24px_rgba(244,63,94,0.35)]'
      : status === 'critical'
        ? 'border-rose-500/90 shadow-[0_0_20px_rgba(244,63,94,0.28)]'
        : status === 'warning'
          ? 'border-amber-400/80 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
          : selected
            ? 'border-sky-400 shadow-[0_0_18px_rgba(56,189,248,0.28)]'
            : 'border-slate-800 hover:border-slate-600';

  const utilPct = Math.min(100, Math.round((m?.utilization ?? 0) * 100));
  const barColor =
    status === 'failed' || status === 'critical'
      ? 'bg-rose-500'
      : status === 'warning'
        ? 'bg-amber-400'
        : 'bg-emerald-400';

  const queuePct =
    m && m.queueCapacity > 0
      ? Math.min(100, Math.round((m.queueDepth / m.queueCapacity) * 100))
      : 0;

  return (
    <div
      className={`relative w-[206px] rounded-xl border bg-slate-900/95 backdrop-blur transition-all ${borderClass} ${
        d.failed ? 'opacity-85' : ''
      }`}
    >
      {d.kind !== 'client' && (
        <Handle
          type="target"
          position={Position.Left}
          className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-slate-400 hover:!bg-sky-400"
        />
      )}

      {/* Header */}
      <div className="flex items-center gap-2.5 border-b border-slate-800/80 px-3 py-2.5">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accent.bg} ${accent.text}`}>
          {d.failed ? <Skull className="h-4 w-4 text-rose-400" /> : <NodeIcon kind={d.kind} className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold leading-tight text-slate-100">
            {d.label}
          </div>
          <div className="truncate text-[11px] text-slate-400">{d.subtitle ?? d.kind.toUpperCase()}</div>
        </div>
        {d.kind !== 'client' && (
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className="rounded-md border border-slate-700 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-300">
              ×{d.replicas}
            </span>
            {d.autoScale?.enabled && (
              <span className="rounded bg-indigo-500/20 px-1 py-[1px] font-mono text-[8.5px] font-semibold tracking-wide text-indigo-300">
                HPA
              </span>
            )}
          </div>
        )}
      </div>

      {/* Live Metrics Body */}
      <div className="space-y-2 px-3 py-2.5">
        {d.failed ? (
          <div className="flex items-center justify-between rounded-md bg-rose-500/15 px-2 py-1 text-[11px] font-semibold text-rose-300">
            <span>OFFLINE</span>
            <span className="font-mono">{fmtRps(m?.droppedRps ?? 0)} drop/s</span>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">
                {d.kind === 'client' ? 'Generating' : 'Traffic'}
              </span>
              <span className="font-mono font-medium text-slate-100">
                {fmtRps(d.kind === 'client' ? (m?.outgoingRps ?? d.rps ?? 0) : (m?.incomingRps ?? 0))} rps
              </span>
            </div>

            {d.kind !== 'client' && (
              <>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Latency</span>
                  <span
                    className={`font-mono font-medium ${
                      (m?.latencyMs ?? 0) > 120
                        ? 'text-rose-400'
                        : (m?.latencyMs ?? 0) > 50
                          ? 'text-amber-300'
                          : 'text-emerald-300'
                    }`}
                  >
                    {m ? `${Math.round(m.latencyMs)} ms` : `${d.baseLatencyMs} ms`}
                  </span>
                </div>

                {(d.kind === 'cache' || d.kind === 'cdn') && m && m.incomingRps > 0 && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-400">Cache Hits</span>
                    <span className="font-mono font-medium text-cyan-300">
                      {fmtRps(m.cacheHitRps)} rps
                    </span>
                  </div>
                )}

                {d.kind === 'queue' ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400">Queue Depth</span>
                      <span className="font-mono text-slate-200">
                        {Math.round(m?.queueDepth ?? 0)} / {m?.queueCapacity ?? d.maxQueueDepth ?? 0}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${queuePct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-400">Utilization</span>
                      <span
                        className={`font-mono font-medium ${
                          utilPct >= 95
                            ? 'text-rose-400'
                            : utilPct >= 75
                              ? 'text-amber-300'
                              : 'text-slate-300'
                        }`}
                      >
                        {Math.round((m?.utilization ?? 0) * 100)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${utilPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {m && m.errorRate > 0.005 && (
                  <div className="flex items-center justify-between rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-rose-300">
                    <span>ERR</span>
                    <span>{(m.errorRate * 100).toFixed(1)}%</span>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-slate-400 hover:!bg-sky-400"
      />
    </div>
  );
}
