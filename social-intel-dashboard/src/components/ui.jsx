import { Camera, Music2, MessageSquare, Gamepad2, AtSign, Code2, Briefcase, PlayCircle } from 'lucide-react';
import { PLATFORMS, confidenceTier } from '../data/mockData.js';

export const PLATFORM_ICONS = {
  instagram: Camera,
  tiktok: Music2,
  reddit: MessageSquare,
  twitch: Gamepad2,
  x: AtSign,
  github: Code2,
  linkedin: Briefcase,
  youtube: PlayCircle,
};

export function PlatformBadge({ platform, size = 'sm' }) {
  const Icon = PLATFORM_ICONS[platform];
  const p = PLATFORMS[platform];
  const dims = size === 'sm' ? 'h-7 w-7' : 'h-9 w-9';
  return (
    <span
      className={`${dims} inline-flex shrink-0 items-center justify-center rounded-lg border`}
      style={{ color: p.color, borderColor: `${p.color}55`, background: `${p.color}14` }}
      title={p.label}
    >
      <Icon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </span>
  );
}

/** Synthetisches Avatar (keine echten Gesichter) */
export function Avatar({ hue = 190, label = '?', size = 40 }) {
  const initials = label
    .replace(/[^A-Za-zÄÖÜäöü ]/g, '')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-xl font-semibold text-white/90"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: `linear-gradient(135deg, hsl(${hue} 70% 45%), hsl(${(hue + 60) % 360} 70% 25%))`,
      }}
    >
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full opacity-25">
        <circle cx="20" cy="15" r="7" fill="white" />
        <path d="M6 40c2-9 8-13 14-13s12 4 14 13z" fill="white" />
      </svg>
      <span className="relative flex h-full w-full items-center justify-center">{initials}</span>
    </div>
  );
}

export function ConfidenceBar({ value }) {
  const tier = confidenceTier(value);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-700">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${value}%`, background: tier.color, boxShadow: `0 0 10px ${tier.color}` }}
        />
      </div>
      <span className="w-10 text-right font-mono text-xs" style={{ color: tier.color }}>
        {value}%
      </span>
    </div>
  );
}

export function StatCard({ icon: Icon, label, value, sub, accent = '#22d3ee' }) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wider text-slate-400">{label}</span>
        <Icon className="h-4 w-4" style={{ color: accent }} />
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold text-white">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function SectionTitle({ icon: Icon, title, right }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
        <Icon className="h-4 w-4 text-cyan-400" />
        {title}
      </h2>
      {right}
    </div>
  );
}
