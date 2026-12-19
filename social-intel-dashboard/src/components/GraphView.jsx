import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Network, ZoomIn, ZoomOut, Maximize2, List, Share2, Move } from 'lucide-react';
import { PLATFORMS, createRng } from '../data/mockData.js';
import { ENGINES } from '../services/searchService.js';
import { useScan } from '../context/ScanContext.jsx';
import { PLATFORM_ICONS, PlatformBadge, SectionTitle, ConfidenceBar } from './ui.jsx';

const W = 760;
const H = 480;
const MIN_K = 0.5;
const MAX_K = 3;

export const LINK_TYPES = {
  'username-reuse': { color: '#22d3ee', label: 'Username' },
  'bio-link': { color: '#a78bfa', label: 'Bio-Link' },
  'image-reuse': { color: '#39ff9f', label: 'Bild-Reuse' },
  'cross-post': { color: '#facc15', label: 'Cross-Post' },
  'shared-email-hash': { color: '#fb7185', label: 'E-Mail-Hash' },
};

// ---------------------------------------------------------------------------
// Layout: kleiner deterministischer Force-Directed-Algorithmus
// ---------------------------------------------------------------------------
function computeLayout(profiles, links) {
  const rng = createRng(profiles.length * 7919 + links.length);
  const nodes = [
    { id: 'subject', x: W / 2, y: H / 2, fixed: true },
    ...profiles.map((p, i) => {
      const a = (i / Math.max(1, profiles.length)) * Math.PI * 2;
      const r = 150 + (100 - p.score.total) * 2;
      return { id: p.id, profile: p, x: W / 2 + Math.cos(a) * r + rng.float(-5, 5), y: H / 2 + Math.sin(a) * r * 0.7 + rng.float(-5, 5) };
    }),
  ];
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const edges = [
    ...profiles.map((p) => ({ source: 'subject', target: p.id, kind: 'identity', score: p.score.total, rest: 150 + (100 - p.score.total) * 2.6 })),
    ...links.map((l) => ({ ...l, kind: 'link', rest: 160 })),
  ];

  const ITER = 320;
  for (let iter = 0; iter < ITER; iter++) {
    const alpha = 1 - iter / ITER;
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
    edges.forEach((e) => {
      const a = byId[e.source];
      const b = byId[e.target];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - e.rest) * (e.kind === 'identity' ? 0.04 : 0.015) * alpha;
      if (!a.fixed) { a.x += (dx / d) * f; a.y += (dy / d) * f; }
      if (!b.fixed) { b.x -= (dx / d) * f; b.y -= (dy / d) * f; }
    });
    nodes.forEach((n) => {
      if (n.fixed) return;
      n.x = Math.min(W - 50, Math.max(50, n.x));
      n.y = Math.min(H - 40, Math.max(40, n.y));
    });
  }
  return { nodes, edges, byId };
}

// ---------------------------------------------------------------------------
// Hooks
// ---------------------------------------------------------------------------
function useMediaQuery(query) {
  const get = () => typeof window !== 'undefined' && window.matchMedia(query).matches;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatches(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return matches;
}

/** Zoom (Mausrad, Buttons) & Pan (Ziehen) über ein SVG-<g>-Transform */
function useZoomPan(svgRef) {
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const drag = useRef(null);

  const toSvg = useCallback(
    (clientX, clientY) => {
      const svg = svgRef.current;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      return pt.matrixTransform(svg.getScreenCTM().inverse());
    },
    [svgRef]
  );

  const zoomAt = useCallback((factor, px = W / 2, py = H / 2) => {
    setView((v) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor));
      const r = k / v.k;
      return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
    });
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return undefined;
    const onWheel = (e) => {
      e.preventDefault(); // Seite nicht scrollen, solange über dem Graph gezoomt wird
      const p = toSvg(e.clientX, e.clientY);
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, [svgRef, toSvg, zoomAt]);

  const handlers = {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      const p = toSvg(e.clientX, e.clientY);
      drag.current = { sx: p.x, sy: p.y, vx: view.x, vy: view.y, moved: false };
    },
    onPointerMove: (e) => {
      if (!drag.current) return;
      const p = toSvg(e.clientX, e.clientY);
      const dx = p.x - drag.current.sx;
      const dy = p.y - drag.current.sy;
      if (!drag.current.moved && Math.hypot(dx, dy) > 4) {
        drag.current.moved = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      if (drag.current.moved) setView((v) => ({ ...v, x: drag.current.vx + dx, y: drag.current.vy + dy }));
    },
    onPointerUp: () => {
      // Kurz merken, ob gezogen wurde → Klick auf Knoten danach ignorieren
      const wasDrag = drag.current?.moved;
      drag.current = null;
      if (wasDrag) {
        drag.justDragged = true;
        setTimeout(() => (drag.justDragged = false), 0);
      }
    },
  };

  return {
    view,
    handlers,
    dragging: () => drag.justDragged || drag.current?.moved,
    zoomIn: () => zoomAt(1.25),
    zoomOut: () => zoomAt(1 / 1.25),
    reset: () => setView({ k: 1, x: 0, y: 0 }),
  };
}

// ---------------------------------------------------------------------------
// Listen-Fallback (mobil oder per Umschalter)
// ---------------------------------------------------------------------------
function GraphList({ profiles, links, selectedId, onSelect }) {
  const linkMap = useMemo(() => {
    const m = {};
    links.forEach((l) => {
      (m[l.source] ??= []).push({ other: l.target, ...l });
      (m[l.target] ??= []).push({ other: l.source, ...l });
    });
    return m;
  }, [links]);
  const byId = Object.fromEntries(profiles.map((p) => [p.id, p]));

  if (!profiles.length) return <p className="py-8 text-center text-sm text-slate-500">Keine Knoten für die aktuellen Filter.</p>;

  return (
    <ul className="space-y-2">
      {profiles.map((p, i) => (
        <li key={p.id} className="animate-fade-up" style={{ animationDelay: `${i * 30}ms` }}>
          <button
            onClick={() => onSelect(p.id)}
            className={`w-full rounded-xl border p-3 text-left transition ${
              selectedId === p.id ? 'border-cyan-400/70 bg-cyan-400/5' : 'border-ink-700 bg-ink-800/50 hover:border-ink-600'
            }`}
          >
            <div className="flex items-center gap-3">
              <PlatformBadge platform={p.platform} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-mono text-sm text-white">@{p.handle}</div>
                <div className="text-[11px] text-slate-500">{PLATFORMS[p.platform].label}</div>
              </div>
              <div className="w-24"><ConfidenceBar value={p.score.total} /></div>
            </div>
            {linkMap[p.id]?.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-10">
                {linkMap[p.id].map((l) => byId[l.other] && (
                  <span
                    key={l.other + l.type}
                    className="flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px]"
                    style={{ borderColor: `${LINK_TYPES[l.type].color}55`, color: LINK_TYPES[l.type].color }}
                  >
                    <Share2 className="h-2.5 w-2.5" /> {LINK_TYPES[l.type].label} → @{byId[l.other].handle}
                  </span>
                ))}
              </div>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Hauptkomponente
// ---------------------------------------------------------------------------
export default function GraphView({ profiles, links }) {
  const { result, selectedId, selectProfile } = useScan();
  const persona = result.persona;
  const isMobile = useMediaQuery('(max-width: 767px)');
  const [mode, setMode] = useState(null); // null = automatisch
  const effectiveMode = mode ?? (isMobile ? 'list' : 'graph');

  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const { view, handlers, dragging, zoomIn, zoomOut, reset } = useZoomPan(svgRef);
  const [hover, setHover] = useState(null); // { id, x, y }

  const layout = useMemo(() => computeLayout(profiles, links), [profiles, links]);
  useEffect(reset, [profiles, links]); // eslint-disable-line react-hooks/exhaustive-deps

  const focus = hover?.id;
  const neighbors = useMemo(() => {
    if (!focus) return null;
    const s = new Set([focus]);
    layout.edges.forEach((e) => {
      if (e.source === focus) s.add(e.target);
      if (e.target === focus) s.add(e.source);
    });
    return s;
  }, [focus, layout]);

  const trackHover = (id) => (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    setHover({ id, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
  };

  const onNodeClick = (id) => {
    if (dragging()) return;
    selectProfile(id, { reveal: true });
  };

  const hovered = hover && hover.id !== 'subject' ? profiles.find((p) => p.id === hover.id) : null;

  return (
    <section className="panel p-5">
      <SectionTitle
        icon={Network}
        title="Network Graph"
        right={
          <div className="flex rounded-lg border border-ink-600 bg-ink-800 p-0.5 text-xs">
            {[['graph', 'Graph', Network], ['list', 'Liste', List]].map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${effectiveMode === id ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          </div>
        }
      />

      {effectiveMode === 'list' ? (
        <GraphList profiles={profiles} links={links} selectedId={selectedId} onSelect={(id) => selectProfile(id, { reveal: true })} />
      ) : (
        <>
          <div ref={wrapRef} className="grid-bg relative overflow-hidden rounded-xl border border-ink-600 bg-ink-950/80">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              className="h-auto w-full cursor-grab touch-none select-none active:cursor-grabbing"
              {...handlers}
            >
              <defs>
                <radialGradient id="subjectGlow">
                  <stop offset="0%" stopColor="#39ff9f" stopOpacity="0.5" />
                  <stop offset="100%" stopColor="#39ff9f" stopOpacity="0" />
                </radialGradient>
                <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
                  <feGaussianBlur stdDeviation="3" result="b" />
                  <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
                </filter>
              </defs>

              <g transform={`translate(${view.x},${view.y}) scale(${view.k})`} className="animate-fade-in">
                {/* Kanten */}
                {layout.edges.map((e, i) => {
                  const a = layout.byId[e.source];
                  const b = layout.byId[e.target];
                  const faded = neighbors && !(e.source === focus || e.target === focus);
                  if (e.kind === 'identity') {
                    const strong = e.score >= 70;
                    return (
                      <line
                        key={`i${i}`}
                        x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                        stroke={strong ? '#22d3ee' : '#475569'}
                        strokeWidth={(strong ? 1 + (e.score - 70) / 12 : 1) / view.k}
                        strokeDasharray={strong ? undefined : '4 4'}
                        opacity={faded ? 0.08 : strong ? 0.55 : 0.35}
                        className="transition-opacity"
                      />
                    );
                  }
                  const mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.15;
                  const my = (a.y + b.y) / 2 - (b.x - a.x) * 0.15;
                  return (
                    <path
                      key={`l${i}`}
                      d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`}
                      fill="none"
                      stroke={LINK_TYPES[e.type].color}
                      strokeWidth={1.5 / view.k}
                      strokeDasharray="6 4"
                      className="animate-dash transition-opacity"
                      opacity={faded ? 0.08 : 0.8}
                    />
                  );
                })}

                {/* Subjekt */}
                <g
                  transform={`translate(${W / 2},${H / 2})`}
                  onPointerEnter={trackHover('subject')}
                  onPointerMove={trackHover('subject')}
                  onPointerLeave={() => setHover(null)}
                >
                  <circle r="60" fill="url(#subjectGlow)" />
                  <circle r="26" fill="#0a1224" stroke="#39ff9f" strokeWidth="2" filter="url(#glow)" />
                  <circle cx="0" cy="-5" r="7" fill="#39ff9f" opacity="0.8" />
                  <path d="M-12 13c2-8 7-10 12-10s10 2 12 10z" fill="#39ff9f" opacity="0.8" />
                  <text y="44" textAnchor="middle" className="fill-white text-[12px] font-semibold">{persona.displayName}</text>
                  <text y="58" textAnchor="middle" className="fill-emerald-300 font-mono text-[10px]">SUBJECT</text>
                </g>

                {/* Profil-Knoten */}
                {layout.nodes.filter((n) => n.profile).map((n) => {
                  const p = n.profile;
                  const plat = PLATFORMS[p.platform];
                  const Icon = PLATFORM_ICONS[p.platform];
                  const r = 12 + p.score.total / 10;
                  const isSel = selectedId === p.id;
                  const dim = neighbors && !neighbors.has(p.id);
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x},${n.y})`}
                      onPointerEnter={trackHover(p.id)}
                      onPointerMove={trackHover(p.id)}
                      onPointerLeave={() => setHover(null)}
                      onClick={() => onNodeClick(p.id)}
                      className="cursor-pointer transition-opacity duration-200"
                      opacity={dim ? 0.2 : 1}
                      role="button"
                      aria-label={`${plat.label} @${p.handle}, ${p.score.total} Prozent`}
                    >
                      {isSel && <circle r={r + 7} fill="none" stroke="#39ff9f" strokeWidth="1.5" strokeDasharray="3 3" className="animate-dash" />}
                      {hover?.id === p.id && <circle r={r + 4} fill="none" stroke={plat.color} strokeWidth="1" opacity="0.6" />}
                      <circle r={r} fill="#0a1224" stroke={plat.color} strokeWidth={p.score.total >= 70 ? 2 : 1} filter={p.score.total >= 85 ? 'url(#glow)' : undefined} />
                      <circle r={r} fill={plat.color} opacity="0.12" />
                      <Icon x={-8} y={-8} width={16} height={16} color={plat.color} />
                      <text y={r + 14} textAnchor="middle" className="pointer-events-none fill-slate-300 font-mono text-[10px]">
                        @{p.handle.length > 16 ? `${p.handle.slice(0, 15)}…` : p.handle}
                      </text>
                      <text y={r + 26} textAnchor="middle" className="pointer-events-none font-mono text-[9px]" fill={p.score.total >= 70 ? '#39ff9f' : '#94a3b8'}>
                        {p.score.total}%
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>

            {/* Tooltip – folgt sofort dem Mauszeiger */}
            {hovered && (
              <div
                className="pointer-events-none absolute z-10 w-60 rounded-lg border border-ink-600 bg-ink-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur"
                style={{ left: Math.min(hover.x + 14, hover.w - 250), top: hover.y + 14 }}
              >
                <div className="flex items-center gap-2">
                  <PlatformBadge platform={hovered.platform} />
                  <div className="min-w-0">
                    <div className="truncate font-mono font-semibold text-white">@{hovered.handle}</div>
                    <div style={{ color: PLATFORMS[hovered.platform].color }}>{PLATFORMS[hovered.platform].label}</div>
                  </div>
                  <span className="ml-auto font-mono text-cyan-300">{hovered.score.total}%</span>
                </div>
                {hovered.sources?.length > 0 && (
                  <div className="mt-1.5 text-[10px] text-slate-400">
                    Gefunden via {hovered.sources.map((s) => ENGINES[s].short).join(' · ')}
                  </div>
                )}
                <div className="mt-1 text-[10px] text-slate-500">Klicken für Detailansicht</div>
              </div>
            )}
            {hover?.id === 'subject' && (
              <div className="pointer-events-none absolute z-10 rounded-lg border border-emerald-500/40 bg-ink-900/95 px-3 py-2 text-xs" style={{ left: hover.x + 14, top: hover.y + 14 }}>
                <div className="font-semibold text-white">{persona.displayName}</div>
                <div className="text-emerald-300">Suchsubjekt · {profiles.length} verknüpfte Konten</div>
              </div>
            )}

            {/* Zoom-Steuerung */}
            <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-lg border border-ink-600 bg-ink-900/90 text-slate-300">
              <button onClick={zoomIn} className="p-2 hover:bg-ink-700 hover:text-white" title="Hineinzoomen"><ZoomIn className="h-4 w-4" /></button>
              <button onClick={zoomOut} className="border-t border-ink-700 p-2 hover:bg-ink-700 hover:text-white" title="Herauszoomen"><ZoomOut className="h-4 w-4" /></button>
              <button onClick={reset} className="border-t border-ink-700 p-2 hover:bg-ink-700 hover:text-white" title="Ansicht zurücksetzen"><Maximize2 className="h-4 w-4" /></button>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5 rounded-md bg-ink-900/80 px-2 py-1 font-mono text-[10px] text-slate-500">
              <Move className="h-3 w-3" /> Ziehen · Mausrad zoomt · {Math.round(view.k * 100)}%
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-cyan-400" /> Starke Identität (≥70%)</span>
            <span className="flex items-center gap-1.5"><span className="h-0 w-5 border-t border-dashed border-slate-500" /> Ähnliches Gesicht</span>
            {Object.entries(LINK_TYPES).map(([k, t]) => (
              <span key={k} className="flex items-center gap-1.5">
                <span className="h-0 w-5 border-t-2 border-dashed" style={{ borderColor: t.color }} /> {t.label}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
