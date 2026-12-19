import { Check, Download, Github, Pause, Play, RotateCcw, Share2, Zap } from 'lucide-react';
import { SIM_TEMPLATES } from '../engine/templates';

export const CUSTOM_TEMPLATE_ID = 'custom';

interface TopBarProps {
  activeTemplateId: string;
  customLabel?: string;
  onSelectTemplate: (id: string) => void;
  running: boolean;
  onToggleRunning: () => void;
  speed: number;
  onChangeSpeed: (s: number) => void;
  onShare: () => void;
  shareStatus: 'idle' | 'copied' | 'updated';
  onExportJson: () => void;
  onReset: () => void;
}

export function TopBar({
  activeTemplateId,
  customLabel,
  onSelectTemplate,
  running,
  onToggleRunning,
  speed,
  onChangeSpeed,
  onShare,
  shareStatus,
  onExportJson,
  onReset,
}: TopBarProps) {
  return (
    <header className="flex h-13 shrink-0 items-center justify-between border-b border-slate-800/90 bg-slate-950/95 px-4 backdrop-blur">
      {/* Brand */}
      <div className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-violet-600 shadow-lg shadow-sky-500/20">
          <Zap className="h-4 w-4 text-white" />
        </div>
        <div className="leading-tight">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-white">
              System Design Simulator
            </span>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
              Live
            </span>
          </div>
          <p className="hidden text-[11px] text-slate-400 sm:block">
            Architecture, Traffic &amp; Chaos Lab
          </p>
        </div>

        <div className="mx-1 hidden h-6 w-px bg-slate-800 md:block" />

        {/* Template Selector */}
        <div className="hidden items-center gap-2 md:flex">
          <label htmlFor="tpl-select" className="text-[11px] font-medium text-slate-400">
            Template
          </label>
          <select
            id="tpl-select"
            value={activeTemplateId}
            onChange={(e) => onSelectTemplate(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 outline-none transition hover:border-slate-600 focus:border-sky-500"
          >
            {activeTemplateId === CUSTOM_TEMPLATE_ID && (
              <option value={CUSTOM_TEMPLATE_ID}>
                {customLabel ? `${customLabel} (Shared)` : 'Shared Architecture'}
              </option>
            )}
            {SIM_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.badge})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Center / Right Controls */}
      <div className="flex items-center gap-2">
        {/* Simulation playback */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
          <button
            onClick={onToggleRunning}
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              running
                ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
            title={running ? 'Pause simulation' : 'Resume simulation'}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{running ? 'Running' : 'Paused'}</span>
          </button>
          <div className="mx-1 h-4 w-px bg-slate-800" />
          {[0.5, 1, 2].map((s) => (
            <button
              key={s}
              onClick={() => onChangeSpeed(s)}
              className={`rounded px-1.5 py-1 font-mono text-[10px] font-medium transition ${
                speed === s
                  ? 'bg-slate-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <button
          onClick={onReset}
          className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
          title="Reset template & chaos"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onExportJson}
          className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white sm:flex"
          title="Download JSON snapshot"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>

        <button
          onClick={onShare}
          className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
          title={
            shareStatus === 'updated'
              ? 'Clipboard unavailable — link added to your address bar'
              : 'Copy shareable link'
          }
        >
          {shareStatus === 'copied' ? (
            <Check className="h-3.5 w-3.5" />
          ) : (
            <Share2 className="h-3.5 w-3.5" />
          )}
          {shareStatus === 'copied'
            ? 'Copied!'
            : shareStatus === 'updated'
              ? 'URL updated'
              : 'Share'}
        </button>

        <a
          href="https://github.com/maneesh-bijjula/system-design-simulator"
          target="_blank"
          rel="noreferrer"
          className="hidden rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white md:flex"
          title="View source on GitHub"
        >
          <Github className="h-4 w-4" />
        </a>
      </div>
    </header>
  );
}
