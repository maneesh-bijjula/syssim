import {
  Check,
  ChevronDown,
  Download,
  Github,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Trophy,
  Zap,
} from 'lucide-react';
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
  onOpenChallenges: () => void;
  hasActiveChallenge: boolean;
  onTogglePalette: () => void;
  onToggleInspector: () => void;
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
  onOpenChallenges,
  hasActiveChallenge,
  onTogglePalette,
  onToggleInspector,
}: TopBarProps) {
  return (
    <header className="flex h-13 shrink-0 select-none items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-950/95 px-2.5 sm:px-4 backdrop-blur">
      {/* Left: Drawer toggle (mobile/tablet) + Brand + Template */}
      <div className="flex min-w-0 items-center gap-2">
        <button
          onClick={onTogglePalette}
          className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-700 hover:text-white lg:hidden"
          title="Toggle components & chaos drawer"
          aria-label="Toggle components drawer"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-500 to-violet-600 shadow-lg shadow-sky-500/20 sm:h-8 sm:w-8">
          <Zap className="h-3.5 w-3.5 text-white sm:h-4 sm:w-4" />
        </div>

        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-bold tracking-tight text-white sm:text-sm">
              <span className="sm:hidden">System Design</span>
              <span className="hidden sm:inline">System Design Simulator</span>
            </span>
          </div>
          <p className="hidden truncate text-[10.5px] text-slate-400 xl:block">
            Architecture, Traffic &amp; Chaos Lab
          </p>
        </div>

        {/* Template Selector */}
        <div className="relative ml-1 hidden md:block">
          <select
            aria-label="Architecture template"
            value={activeTemplateId}
            onChange={(e) => onSelectTemplate(e.target.value)}
            className="w-auto max-w-[250px] appearance-none whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 py-1 pl-2.5 pr-7 text-xs font-medium text-slate-100 outline-none transition hover:border-slate-600 focus:border-sky-500"
          >
            {activeTemplateId === CUSTOM_TEMPLATE_ID && (
              <option value={CUSTOM_TEMPLATE_ID}>
                {customLabel ? `${customLabel} (Shared)` : 'Shared Architecture'}
              </option>
            )}
            {SIM_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          onClick={onOpenChallenges}
          className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
            hasActiveChallenge
              ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
              : 'border-slate-800 bg-slate-900 text-amber-300 hover:border-amber-500/40 hover:bg-amber-500/10'
          }`}
          title="Open System Design Challenges"
        >
          <Trophy className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Challenges</span>
        </button>

        {/* Playback */}
        <div className="flex items-center rounded-lg border border-slate-800 bg-slate-900 p-0.5">
          <button
            onClick={onToggleRunning}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition ${
              running
                ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
            }`}
            title={running ? 'Pause simulation' : 'Resume simulation'}
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">{running ? 'Running' : 'Paused'}</span>
          </button>
          <div className="mx-0.5 hidden h-4 w-px bg-slate-800 sm:block" />
          {[0.5, 1, 2].map((s) => (
            <button
              key={s}
              onClick={() => onChangeSpeed(s)}
              className={`hidden rounded px-1.5 py-1 font-mono text-[10px] font-medium transition sm:block ${
                speed === s ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {s}×
            </button>
          ))}
        </div>

        <button
          onClick={onReset}
          className="hidden rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white sm:flex"
          title="Reset template & chaos"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onExportJson}
          className="hidden items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-300 transition hover:border-slate-700 hover:text-white xl:flex"
          title="Download JSON snapshot"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>

        <button
          onClick={onShare}
          className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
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
          <span className="hidden sm:inline">
            {shareStatus === 'copied'
              ? 'Copied!'
              : shareStatus === 'updated'
                ? 'URL updated'
                : 'Share'}
          </span>
        </button>

        <a
          href="https://github.com/maneesh-bijjula/system-design-simulator"
          target="_blank"
          rel="noreferrer"
          className="hidden rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white xl:flex"
          title="View source on GitHub"
        >
          <Github className="h-4 w-4" />
        </a>

        <button
          onClick={onToggleInspector}
          className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-700 hover:text-white lg:hidden"
          title="Toggle inspector & advisor drawer"
          aria-label="Toggle inspector drawer"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
