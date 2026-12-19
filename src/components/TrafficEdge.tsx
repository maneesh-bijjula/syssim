import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, type EdgeProps } from '@xyflow/react';
import type { CSSProperties } from 'react';
import type { EdgeMetrics } from '../engine/types';

export interface FlowEdgeData extends Record<string, unknown> {
  label?: string;
  metrics?: EdgeMetrics;
  running?: boolean;
}

export function TrafficEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const d = (data ?? {}) as FlowEdgeData;
  const m = d.metrics;
  const status = m?.status ?? 'idle';

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 14,
  });

  const stroke =
    status === 'failed'
      ? '#f43f5e'
      : status === 'critical'
        ? '#fb7185'
        : status === 'warning'
          ? '#fbbf24'
          : status === 'healthy'
            ? '#38bdf8'
            : '#334155';

  const rps = m?.rps ?? 0;
  const speedSec = rps > 1500 ? 0.45 : rps > 500 ? 0.7 : rps > 100 ? 1.05 : 1.5;
  const strokeWidth = status === 'idle' ? 1.75 : Math.min(3.6, 2 + Math.log10(Math.max(10, rps)) * 0.45);

  const animated = d.running !== false && status !== 'idle' && status !== 'failed';

  return (
    <>
      {/* Subtle base track / selection halo */}
      <BaseEdge
        id={`${id}-bg`}
        path={edgePath}
        interactionWidth={22}
        style={{
          stroke: selected
            ? 'rgba(56,189,248,0.48)'
            : status === 'failed'
              ? 'rgba(244,63,94,0.25)'
              : 'rgba(148,163,184,0.18)',
          strokeWidth: selected ? strokeWidth + 5 : strokeWidth + 2,
        }}
      />
      {/* Animated traffic dash */}
      <BaseEdge
        id={id}
        path={edgePath}
        className={animated ? 'animate-traffic-dash' : undefined}
        style={
          {
            stroke,
            strokeWidth,
            strokeDasharray: animated ? '7 7' : status === 'failed' ? '4 6' : undefined,
            '--dash-duration': `${speedSec}s`,
          } as CSSProperties
        }
      />
      {(d.label || rps >= 1) && (
        <EdgeLabelRenderer>
          <div
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
            className="pointer-events-none absolute rounded-md border border-slate-800 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-slate-300 shadow"
          >
            {d.label ? `${d.label} · ` : ''}
            <span className={status === 'critical' || status === 'failed' ? 'text-rose-300' : 'text-sky-300'}>
              {rps >= 1000 ? `${(rps / 1000).toFixed(1)}k` : Math.round(rps)}/s
            </span>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
