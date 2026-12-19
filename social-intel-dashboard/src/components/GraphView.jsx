import { useMemo, useState } from 'react';
import { Network } from 'lucide-react';
import { PLATFORMS, createRng } from '../data/mockData.js';
import { PLATFORM_ICONS, SectionTitle } from './ui.jsx';

const W = 760;
const H = 480;

const LINK_COLORS = {
  'username-reuse': '#22d3ee',
  'bio-link': '#a78bfa',
  'image-reuse': '#39ff9f',
  'cross-post': '#facc15',
  'shared-email-hash': '#fb7185',
};

/** Kleiner, deterministischer Force-Directed-Layout-Algorithmus (ohne Abhängigkeiten) */
function computeLayout(persona, profiles, links) {
  const rng = createRng(profiles.length * 7919);
  const nodes = [
    { id: 'subject', x: W / 2, y: H / 2, fixed: true },
    ...profiles.map((p, i) => {
      const a = (i / profiles.length) * Math.PI * 2;
      const r = 150 + (100 - p.score.total) * 2;
      return { id: p.id, profile: p, x: W / 2 + Math.cos(a) * r + rng.float(-5, 5), y: H / 2 + Math.sin(a) * r * 0.7 + rng.float(-5, 5) };
    }),
  ];
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const edges = [
    ...profiles.map((p) => ({ source: 'subject', target: p.id, kind: 'identity', score: p.score.total, rest: 150 + (100 - p.score.total) * 2.6 })),
    ...links.map((l) => ({ ...l, kind: 'link', rest: 160 })),
  ];

  for (let iter = 0; iter < 320; iter++) {
    const alpha = 1 - iter / 320;
    // Abstoßung
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d2 = Math.max(dx * dx + dy * dy, 25);
        const f = (9000 / d2) * alpha;
        const d = Math.sqrt(d2);
        dx /= d;
        dy /= d;
        if (!a.fixed) { a.x -= dx * f; a.y -= dy * f; }
        if (!b.fixed) { b.x += dx * f; b.y += dy * f; }
      }
    }
    // Federn
    edges.forEach((e) => {
      const a = byId[e.source];
      const b = byId[e.target];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = e.kind === 'identity' ? 0.04 : 0.015;
      const f = (d - e.rest) * k * alpha;
      if (!a.fixed) { a.x += (dx / d) * f; a.y += (dy / d) * f; }
      if (!b.fixed) { b.x -= (dx / d) * f; b.y -= (dy / d) * f; }
    });
    // Begrenzung
    nodes.forEach((n) => {
      if (n.fixed) return;
      n.x = Math.min(W - 50, Math.max(50, n.x));
      n.y = Math.min(H - 40, Math.max(40, n.y));
    });
  }
  return { nodes, edges, byId };
}

export default function GraphView({ data, selectedId, onSelect }) {
  const { persona, profiles, links } = data;
  const [hover, setHover] = useState(null);
  const [minScore, setMinScore] = useState(0);

  const visibleProfiles = useMemo(() => profiles.filter((p) => p.score.total >= minScore), [profiles, minScore]);
  const visibleLinks = useMemo(() => {
    const ids = new Set(visibleProfiles.map((p) => p.id));
    return links.filter((l) => ids.has(l.source) && ids.has(l.target));
  }, [links, visibleProfiles]);
  const layout = useMemo(() => computeLayout(persona, visibleProfiles, visibleLinks), [persona, visibleProfiles, visibleLinks]);

  const focus = hover;
  const neighbors = useMemo(() => {
    if (!focus) return null;
    const s = new Set([focus]);
    layout.edges.forEach((e) => {
      if (e.source === focus) s.add(e.target);
      if (e.target === focus) s.add(e.source);
    });
    return s;
  }, [focus, layout]);

  const dim = (id) => neighbors && !neighbors.has(id);

  return (
    <section className="panel p-5">
      <SectionTitle
        icon={Network}
        title="Network Graph · Account-Verknüpfungen"
        right={
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Min. Confidence
            <input type="range" min="0" max="90" step="5" value={minScore} onChange={(e) => setMinScore(+e.target.value)} className="accent-cyan-400" />
            <span className="w-8 font-mono text-cyan-300">{minScore}%</span>
          </label>
        }
      />

      <div className="grid-bg relative overflow-hidden rounded-xl border border-ink-600 bg-ink-950/80">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full select-none">
          <defs>
            <radialGradient id="subjectGlow">
              <stop offset="0%" stopColor="#39ff9f" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#39ff9f" stopOpacity="0" />
            </radialGradient>
            <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="3" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Kanten */}
          {layout.edges.map((e, i) => {
            const a = layout.byId[e.source];
            const b = layout.byId[e.target];
            const faded = neighbors && !(neighbors.has(e.source) && neighbors.has(e.target) && (e.source === focus || e.target === focus));
            if (e.kind === 'identity') {
              const strong = e.score >= 70;
              return (
                <line
                  key={i}
                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={strong ? '#22d3ee' : '#475569'}
                  strokeWidth={strong ? 1 + (e.score - 70) / 12 : 1}
                  strokeDasharray={strong ? undefined : '4 4'}
                  opacity={faded ? 0.08 : strong ? 0.55 : 0.35}
                />
              );
            }
            const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.15;
            const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.15;
            return (
              <path
                key={i}
                d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`}
                fill="none"
                stroke={LINK_COLORS[e.type]}
                strokeWidth={1.5}
                strokeDasharray="6 4"
                className="animate-dash"
                opacity={faded ? 0.08 : 0.8}
              >
                <title>{e.label}</title>
              </path>
            );
          })}

          {/* Subjekt */}
          <g
            transform={`translate(${W / 2},${H / 2})`}
            onMouseEnter={() => setHover('subject')}
            onMouseLeave={() => setHover(null)}
            className="cursor-pointer"
          >
            <circle r="60" fill="url(#subjectGlow)" />
            <circle r="26" fill="#0a1224" stroke="#39ff9f" strokeWidth="2" filter="url(#glow)" />
            <circle cx="0" cy="-5" r="7" fill="#39ff9f" opacity="0.8" />
            <path d="M-12 13c2-8 7-10 12-10s10 2 12 10z" fill="#39ff9f" opacity="0.8" />
            <text y="44" textAnchor="middle" className="fill-white text-[12px] font-semibold">{persona.displayName}</text>
            <text y="58" textAnchor="middle" className="fill-emerald-300 font-mono text-[10px]">SUBJECT</text>
          </g>

          {/* Profil-Knoten */}
          {layout.nodes
            .filter((n) => n.profile)
            .map((n) => {
              const p = n.profile;
              const plat = PLATFORMS[p.platform];
              const Icon = PLATFORM_ICONS[p.platform];
              const r = 12 + p.score.total / 10;
              const isSel = selectedId === p.id;
              return (
                <g
                  key={n.id}
                  transform={`translate(${n.x},${n.y})`}
                  onMouseEnter={() => setHover(p.id)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => onSelect(p.id)}
                  className="cursor-pointer transition-opacity"
                  opacity={dim(p.id) ? 0.2 : 1}
                >
                  {isSel && <circle r={r + 7} fill="none" stroke="#39ff9f" strokeWidth="1.5" strokeDasharray="3 3" className="animate-dash" />}
                  <circle r={r} fill="#0a1224" stroke={plat.color} strokeWidth={p.score.total >= 70 ? 2 : 1} filter={p.score.total >= 85 ? 'url(#glow)' : undefined} />
                  <circle r={r} fill={plat.color} opacity="0.12" />
                  <Icon x={-8} y={-8} width={16} height={16} color={plat.color} />
                  <text y={r + 14} textAnchor="middle" className="fill-slate-300 font-mono text-[10px]">@{p.handle.length > 16 ? p.handle.slice(0, 15) + '…' : p.handle}</text>
                  <text y={r + 26} textAnchor="middle" className="font-mono text-[9px]" fill={p.score.total >= 70 ? '#39ff9f' : '#94a3b8'}>{p.score.total}%</text>
                </g>
              );
            })}
        </svg>

        {hover && hover !== 'subject' && (() => {
          const p = profiles.find((x) => x.id === hover);
          if (!p) return null;
          return (
            <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-ink-600 bg-ink-900/95 px-3 py-2 text-xs shadow-xl">
              <div className="font-semibold text-white">{PLATFORMS[p.platform].label} · @{p.handle}</div>
              <div className="mt-0.5 text-slate-400">{p.bio}</div>
              <div className="mt-1 font-mono text-cyan-300">Confidence {p.score.total}%</div>
            </div>
          );
        })()}
      </div>

      {/* Legende */}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-cyan-400" /> Starke Identität (≥70%)</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t border-dashed border-slate-500" /> Ähnliches Gesicht</span>
        {Object.entries(LINK_COLORS).map(([k, c]) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className="h-0 w-5 border-t-2 border-dashed" style={{ borderColor: c }} />
            {{ 'username-reuse': 'Username', 'bio-link': 'Bio-Link', 'image-reuse': 'Bild-Reuse', 'cross-post': 'Cross-Post', 'shared-email-hash': 'E-Mail-Hash' }[k]}
          </span>
        ))}
      </div>
    </section>
  );
}
