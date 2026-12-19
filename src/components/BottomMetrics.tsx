import type { SimulationResult, TelemetryPoint } from '../engine/types';

function Sparkline({
  values,
  color,
  height = 24,
}: {
  values: number[];
  color: string;
  height?: number;
}) {
  const width = 76;
  // Seed a clean flat baseline when only 1 sample exists (initial load or paused).
  const series = values.length === 0 ? [0, 0] : values.length === 1 ? [values[0], values[0]] : values;
  const max = Math.max(...series, 1);
  const min = Math.min(...series, 0);
  const span = max - min || 1;
  const pts = series
    .map((v, i) => {
      const x = (i / (series.length - 1)) * width;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg width={width} height={height} className="shrink-0 overflow-visible">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
}

interface BottomMetricsProps {
  simulation: SimulationResult;
  history: TelemetryPoint[];
}

export function BottomMetrics({ simulation, history }: BottomMetricsProps) {
  const errPct = simulation.errorRate * 100;
  const availColor =
    simulation.availabilityPct >= 99
      ? 'text-emerald-400'
      : simulation.availabilityPct >= 95
        ? 'text-amber-300'
        : 'text-rose-400';

  const latColor =
    simulation.p95Ms > 250
      ? 'text-rose-400'
      : simulation.p95Ms > 100
        ? 'text-amber-300'
        : 'text-sky-300';

  return (
    <footer className="flex h-16 shrink-0 select-none items-center gap-2.5 overflow-x-auto border-t border-slate-800/90 bg-slate-950/95 px-3">
      <div className="flex shrink-0 items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div>
          <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
            Throughput
          </div>
          <div className="font-mono text-sm font-bold text-white">
            {Math.round(simulation.throughputRps).toLocaleString()}{' '}
            <span className="text-[10px] font-normal text-slate-400">rps</span>
          </div>
        </div>
        <Sparkline values={history.map((h) => h.throughputRps)} color="#38bdf8" />
      </div>

      <div className="flex shrink-0 items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div>
          <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
            Availability
          </div>
          <div className={`font-mono text-sm font-bold ${availColor}`}>
            {simulation.availabilityPct.toFixed(1)}%
          </div>
        </div>
        <Sparkline values={history.map((h) => h.availabilityPct)} color="#34d399" />
      </div>

      <div className="flex shrink-0 items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div>
          <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
            p95 Latency
          </div>
          <div className={`font-mono text-sm font-bold ${latColor}`}>
            {Math.round(simulation.p95Ms)}{' '}
            <span className="text-[10px] font-normal text-slate-400">ms</span>
          </div>
        </div>
        <Sparkline values={history.map((h) => h.p95Ms)} color="#a78bfa" />
      </div>

      <div className="flex shrink-0 items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div>
          <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
            Error Rate
          </div>
          <div
            className={`font-mono text-sm font-bold ${
              errPct > 5 ? 'text-rose-400' : errPct > 0.5 ? 'text-amber-300' : 'text-slate-200'
            }`}
          >
            {errPct.toFixed(1)}%
          </div>
        </div>
        <Sparkline values={history.map((h) => h.errorRatePct)} color="#fb7185" />
      </div>

      <div className="shrink-0 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
          p50 / p99
        </div>
        <div className="font-mono text-sm font-bold text-slate-200">
          {Math.round(simulation.p50Ms)} / {Math.round(simulation.p99Ms)}{' '}
          <span className="text-[10px] font-normal text-slate-400">ms</span>
        </div>
      </div>

      <div className="ml-auto shrink-0 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2.5 py-1.5">
        <div className="text-[9.5px] font-medium uppercase tracking-wider text-slate-400">
          Est. Cost
        </div>
        <div className="font-mono text-sm font-bold text-emerald-300">
          ${simulation.totalCostMonthly.toLocaleString()}
          <span className="text-[10px] font-normal text-slate-400">/mo</span>
        </div>
      </div>
    </footer>
  );
}
