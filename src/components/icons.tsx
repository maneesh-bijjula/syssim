import {
  Activity,
  Cog,
  Database,
  Globe,
  HardDrive,
  Layers,
  Network,
  Server,
  Users,
  Zap,
} from 'lucide-react';
import type { NodeKind } from '../engine/types';

export function NodeIcon({ kind, className = 'h-4 w-4' }: { kind: NodeKind; className?: string }) {
  switch (kind) {
    case 'client':
      return <Users className={className} />;
    case 'cdn':
      return <Globe className={className} />;
    case 'lb':
      return <Network className={className} />;
    case 'api':
      return <Server className={className} />;
    case 'cache':
      return <Zap className={className} />;
    case 'queue':
      return <Layers className={className} />;
    case 'worker':
      return <Cog className={className} />;
    case 'db':
      return <Database className={className} />;
    case 'replica':
      return <Activity className={className} />;
    case 'storage':
      return <HardDrive className={className} />;
  }
}

export const ACCENT_CLASSES: Record<
  NodeKind,
  { bg: string; text: string; ring: string; badge: string }
> = {
  client: {
    bg: 'bg-sky-500/15',
    text: 'text-sky-400',
    ring: 'border-sky-500/30',
    badge: 'bg-sky-500/20 text-sky-300',
  },
  cdn: {
    bg: 'bg-cyan-500/15',
    text: 'text-cyan-400',
    ring: 'border-cyan-500/30',
    badge: 'bg-cyan-500/20 text-cyan-300',
  },
  lb: {
    bg: 'bg-indigo-500/15',
    text: 'text-indigo-400',
    ring: 'border-indigo-500/30',
    badge: 'bg-indigo-500/20 text-indigo-300',
  },
  api: {
    bg: 'bg-violet-500/15',
    text: 'text-violet-400',
    ring: 'border-violet-500/30',
    badge: 'bg-violet-500/20 text-violet-300',
  },
  cache: {
    bg: 'bg-rose-500/15',
    text: 'text-rose-400',
    ring: 'border-rose-500/30',
    badge: 'bg-rose-500/20 text-rose-300',
  },
  queue: {
    bg: 'bg-amber-500/15',
    text: 'text-amber-400',
    ring: 'border-amber-500/30',
    badge: 'bg-amber-500/20 text-amber-300',
  },
  worker: {
    bg: 'bg-orange-500/15',
    text: 'text-orange-400',
    ring: 'border-orange-500/30',
    badge: 'bg-orange-500/20 text-orange-300',
  },
  db: {
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-400',
    ring: 'border-emerald-500/30',
    badge: 'bg-emerald-500/20 text-emerald-300',
  },
  replica: {
    bg: 'bg-teal-500/15',
    text: 'text-teal-400',
    ring: 'border-teal-500/30',
    badge: 'bg-teal-500/20 text-teal-300',
  },
  storage: {
    bg: 'bg-slate-500/20',
    text: 'text-slate-300',
    ring: 'border-slate-500/35',
    badge: 'bg-slate-500/25 text-slate-200',
  },
};
