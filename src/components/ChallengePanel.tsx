import { CheckCircle2, Circle, Trophy, X } from 'lucide-react';
import { SYSTEM_CHALLENGES } from '../engine/challenges';
import type { ChallengeEvaluation, ChallengeSpec } from '../engine/types';

interface ChallengeModalProps {
  open: boolean;
  activeChallengeId: string | null;
  onClose: () => void;
  onStartChallenge: (challenge: ChallengeSpec) => void;
}

export function ChallengeModal({
  open,
  activeChallengeId,
  onClose,
  onStartChallenge,
}: ChallengeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="System Design Challenges"
        className="w-full max-w-2xl rounded-2xl border border-slate-800 bg-slate-950 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <Trophy className="h-5 w-5 text-amber-400" />
              System Design Challenges
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Pick an interview scenario and tune caching, replicas, routing weights, or Kubernetes
              HPA until every SLA target turns green.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-400 hover:border-slate-700 hover:text-white"
            aria-label="Close challenges"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {SYSTEM_CHALLENGES.map((c) => {
            const active = c.id === activeChallengeId;
            const badgeStyle =
              c.difficulty === 'Starter'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : c.difficulty === 'Intermediate'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30';
            return (
              <div
                key={c.id}
                className={`flex flex-col rounded-xl border p-3.5 transition ${
                  active
                    ? 'border-sky-500/60 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-white">{c.title}</span>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${badgeStyle}`}
                  >
                    {c.difficulty}
                  </span>
                </div>
                <p className="mb-3 flex-1 text-[11.5px] leading-relaxed text-slate-300">
                  {c.prompt}
                </p>
                <div className="mb-3 grid grid-cols-2 gap-1.5 font-mono text-[10px] text-slate-300">
                  <div className="rounded bg-slate-950/70 px-2 py-1">
                    ≥ {c.minThroughputRps.toLocaleString()} rps
                  </div>
                  <div className="rounded bg-slate-950/70 px-2 py-1">≤ {c.maxP95Ms} ms p95</div>
                  <div className="rounded bg-slate-950/70 px-2 py-1">
                    ≥ {c.minAvailabilityPct}% avail
                  </div>
                  <div className="rounded bg-slate-950/70 px-2 py-1">
                    ≤ ${c.maxCostMonthly.toLocaleString()}/mo
                  </div>
                </div>
                <button
                  onClick={() => onStartChallenge(c)}
                  className="w-full rounded-lg bg-sky-600 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500"
                >
                  {active ? 'Restart Challenge' : 'Start Challenge'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ChallengeHudProps {
  challenge: ChallengeSpec;
  evaluation: ChallengeEvaluation;
  onExit: () => void;
}

export function ChallengeHud({ challenge, evaluation, onExit }: ChallengeHudProps) {
  return (
    <div
      className={`pointer-events-auto absolute left-3 right-3 top-3 z-20 mx-auto max-w-xl rounded-xl border p-2.5 shadow-xl backdrop-blur ${
        evaluation.passedAll
          ? 'border-emerald-500/60 bg-emerald-950/90'
          : 'border-slate-700/90 bg-slate-950/90'
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Trophy
            className={`h-4 w-4 shrink-0 ${
              evaluation.passedAll ? 'text-emerald-300' : 'text-amber-400'
            }`}
          />
          <span className="truncate text-xs font-bold text-white">{challenge.title}</span>
          {evaluation.passedAll && (
            <span className="shrink-0 rounded-full bg-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
              PASSED
            </span>
          )}
        </div>
        <button
          onClick={onExit}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          title="Exit challenge"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {evaluation.checks.map((ck) => (
          <div
            key={ck.id}
            className={`flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[10px] ${
              ck.passed
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-300'
            }`}
          >
            {ck.passed ? (
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
            ) : (
              <Circle className="mt-0.5 h-3 w-3 shrink-0 text-slate-500" />
            )}
            <div className="min-w-0">
              <div className="truncate font-semibold">{ck.label}</div>
              <div className="truncate font-mono text-[9.5px] opacity-90">{ck.actual}</div>
              <div className="truncate text-[9px] text-slate-400">{ck.target}</div>
            </div>
          </div>
        ))}
      </div>
      {!evaluation.passedAll && (
        <p className="mt-1.5 truncate text-[10px] text-slate-400">
          Hint: <span className="text-slate-300">{challenge.hint}</span>
        </p>
      )}
    </div>
  );
}
