import { Flame, RotateCcw, Skull, Snowflake, TrendingUp, X } from 'lucide-react';
import { NODE_CATALOG, PALETTE_ORDER } from '../engine/catalog';
import type { ChaosState, NodeKind } from '../engine/types';
import { ACCENT_CLASSES, NodeIcon } from './icons';

interface LeftPaletteProps {
  onAddNode: (kind: NodeKind) => void;
  chaos: ChaosState;
  onSetTrafficMultiplier: (val: number) => void;
  onKillPrimaryDb: () => void;
  onFlushCache: () => void;
  onToggleSlowWorkers: () => void;
  onClearChaos: () => void;
  hasKilledDb: boolean;
  hasActiveCache: boolean;
  onCloseMobile?: () => void;
}

export function LeftPalette({
  onAddNode,
  chaos,
  onSetTrafficMultiplier,
  onKillPrimaryDb,
  onFlushCache,
  onToggleSlowWorkers,
  onClearChaos,
  hasKilledDb,
  hasActiveCache,
  onCloseMobile,
}: LeftPaletteProps) {
  return (
    <aside className="flex h-full w-60 shrink-0 select-none flex-col overflow-y-auto border-r border-slate-800/90 bg-slate-950/95 p-3 backdrop-blur">
      {onCloseMobile && (
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <span className="text-xs font-semibold text-white">Components &amp; Chaos</span>
          <button
            onClick={onCloseMobile}
            className="rounded-md border border-slate-800 p-1 text-slate-400 hover:text-white"
            aria-label="Close palette"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Compact 2-column Component Palette so Chaos Lab fits above the fold */}
      <div className="mb-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Components
          </h2>
          <span className="text-[10px] text-slate-500">Click to add</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {PALETTE_ORDER.map((kind) => {
            const entry = NODE_CATALOG[kind];
            const accent = ACCENT_CLASSES[kind];
            return (
              <button
                key={kind}
                onClick={() => onAddNode(kind)}
                title={entry.description}
                className="group flex flex-col items-start gap-1 rounded-lg border border-slate-800/80 bg-slate-900/60 px-2 py-1.5 text-left transition hover:border-slate-600 hover:bg-slate-800/80"
              >
                <div className="flex w-full items-center justify-between">
                  <div
                    className={`flex h-6 w-6 items-center justify-center rounded-md ${accent.bg} ${accent.text}`}
                  >
                    <NodeIcon kind={kind} className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-600 transition group-hover:text-sky-400">
                    +
                  </span>
                </div>
                <span className="w-full truncate text-[11px] font-medium text-slate-200">
                  {entry.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Traffic & Chaos Controls */}
      <div className="border-t border-slate-800/80 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-rose-400">
            <Flame className="h-3.5 w-3.5" />
            Chaos Lab
          </h2>
          <button
            onClick={onClearChaos}
            className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
            title="Clear all faults"
          >
            <RotateCcw className="h-2.5 w-2.5" />
            Reset
          </button>
        </div>

        {/* Traffic Slider */}
        <div className="mb-2.5 rounded-lg border border-slate-800 bg-slate-900/70 p-2.5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-300">Traffic Load</span>
            <span className="font-mono font-semibold text-sky-400">
              {chaos.trafficMultiplier.toFixed(1)}×
            </span>
          </div>
          <input
            type="range"
            min={0.2}
            max={6}
            step={0.1}
            value={chaos.trafficMultiplier}
            onChange={(e) => onSetTrafficMultiplier(parseFloat(e.target.value))}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-700 accent-sky-500"
          />
          <div className="mt-2 flex gap-1">
            {[1, 2, 5].map((mult) => (
              <button
                key={mult}
                onClick={() => onSetTrafficMultiplier(mult)}
                className={`flex-1 rounded border py-0.5 font-mono text-[10px] font-medium transition ${
                  Math.abs(chaos.trafficMultiplier - mult) < 0.05
                    ? 'border-sky-500/60 bg-sky-500/20 text-sky-300'
                    : 'border-slate-700 bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {mult}×
              </button>
            ))}
          </div>
        </div>

        {/* Fault Buttons */}
        <div className="space-y-1.5">
          <button
            onClick={onKillPrimaryDb}
            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
              hasKilledDb
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
            }`}
          >
            <Skull className="h-3.5 w-3.5 shrink-0" />
            <span>{hasKilledDb ? 'Revive Primary DB' : 'Kill Primary DB'}</span>
          </button>

          <button
            onClick={onFlushCache}
            disabled={!hasActiveCache}
            title={
              hasActiveCache
                ? 'Drop cache warmth to simulate a cold-cache stampede'
                : 'Add an active Redis Cache node to simulate a cache flush'
            }
            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
              hasActiveCache
                ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                : 'cursor-not-allowed border-slate-800 bg-slate-900/50 text-slate-500'
            }`}
          >
            <Snowflake className="h-3.5 w-3.5 shrink-0" />
            <span>
              Flush Redis Cache{' '}
              {hasActiveCache && chaos.cacheWarmth < 0.99 && (
                <span className="font-mono text-[10px] opacity-80">
                  ({Math.round(chaos.cacheWarmth * 100)}%)
                </span>
              )}
            </span>
          </button>

          <button
            onClick={onToggleSlowWorkers}
            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition ${
              chaos.slowWorkers
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <TrendingUp className="h-3.5 w-3.5 shrink-0" />
            <span>{chaos.slowWorkers ? 'Restore Worker Speed' : 'Slow Down Workers'}</span>
          </button>
        </div>
      </div>

      <p className="mt-auto pt-3 text-[10px] leading-relaxed text-slate-500">
        Drag between dots to connect. Click an edge to edit its label or traffic split.
      </p>
    </aside>
  );
}
