import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Fingerprint, Images, Users, Layers, Gauge, Search, MapPin, CalendarDays, BadgeCheck, Download, Eye, Clock, Copy,
  Crop, History, UserSearch, SlidersHorizontal, RotateCcw, Trash2, FolderOpen, AlertTriangle, SearchX, ScanFace,
  CheckCircle2, XCircle, MinusCircle, LayoutDashboard, ImageOff,
} from 'lucide-react';
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar, BarChart, Bar, XAxis, YAxis, Tooltip, Cell,
} from 'recharts';
import { PLATFORMS, SIGNAL_LABELS, SCORE_WEIGHTS, confidenceTier } from '../data/mockData.js';
import { ENGINES, MATCH_TYPE_LABELS } from '../services/searchService.js';
import { useScan } from '../context/ScanContext.jsx';
import { Avatar, ConfidenceBar, PlatformBadge, SectionTitle, StatCard } from './ui.jsx';
import GraphView from './GraphView.jsx';

const fmt = new Intl.NumberFormat('de-CH');
const fmtDate = (iso) => new Date(iso).toLocaleString('de-CH', { dateStyle: 'short', timeStyle: 'short' });

const DEFAULT_FILTERS = { platforms: [], minScore: 0, engine: 'all', query: '' };

// ---------------------------------------------------------------------------
// Kleine Bausteine
// ---------------------------------------------------------------------------
function EngineChip({ source, small }) {
  const e = ENGINES[source];
  return (
    <span
      className={`inline-flex items-center rounded border font-mono ${small ? 'px-1 text-[9px]' : 'px-1.5 py-0.5 text-[10px]'}`}
      style={{ color: e.color, borderColor: `${e.color}55`, background: `${e.color}12` }}
    >
      {e.short}
    </span>
  );
}

function StatusBanner({ result }) {
  const cfg = {
    match: { icon: CheckCircle2, cls: 'border-emerald-400/30 bg-emerald-400/5 text-emerald-200' },
    similar_only: { icon: AlertTriangle, cls: 'border-amber-400/30 bg-amber-400/5 text-amber-200' },
    no_match: { icon: SearchX, cls: 'border-slate-500/30 bg-slate-500/5 text-slate-300' },
  }[result.status];
  const Icon = cfg.icon;
  return (
    <div className={`animate-fade-up flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-sm ${cfg.cls}`}>
      <span className="flex items-center gap-2 font-medium"><Icon className="h-4 w-4" /> {result.message}</span>
      <span className="flex flex-wrap gap-2 text-xs">
        {result.engines.map((e) => {
          const I = e.status === 'ok' ? CheckCircle2 : e.status === 'error' ? XCircle : MinusCircle;
          return (
            <span key={e.source} className="flex items-center gap-1 text-slate-400" title={e.message}>
              <I className={`h-3.5 w-3.5 ${e.status === 'ok' ? 'text-neon' : e.status === 'error' ? 'text-red-400' : 'text-slate-500'}`} />
              {ENGINES[e.source].short}: {e.status === 'error' ? `Fehler ${e.code}` : `${e.hitCount}`}
            </span>
          );
        })}
      </span>
      {result.warning && <span className="w-full text-xs text-red-300/90">⚠ {result.warning}</span>}
    </div>
  );
}

function FilterBar({ filters, setFilters, available }) {
  const togglePlatform = (k) =>
    setFilters((f) => ({ ...f, platforms: f.platforms.includes(k) ? f.platforms.filter((x) => x !== k) : [...f.platforms, k] }));
  const active = filters.platforms.length || filters.minScore || filters.engine !== 'all' || filters.query;

  return (
    <div className="panel animate-fade-up flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
        <SlidersHorizontal className="h-4 w-4 text-cyan-400" /> Filter
      </div>
      <div className="relative lg:w-52">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
        <input
          value={filters.query}
          onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
          placeholder="Handle, Bio…"
          className="w-full rounded-lg border border-ink-600 bg-ink-950 py-2 pl-8 pr-3 text-xs text-slate-200 outline-none focus:border-cyan-400"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {available.map((k) => {
          const on = filters.platforms.includes(k);
          return (
            <button
              key={k}
              onClick={() => togglePlatform(k)}
              className={`rounded-md border px-2 py-1 text-[11px] transition ${on ? '' : 'border-ink-600 text-slate-400 hover:text-slate-200'}`}
              style={on ? { color: PLATFORMS[k].color, borderColor: `${PLATFORMS[k].color}88`, background: `${PLATFORMS[k].color}14` } : undefined}
            >
              {PLATFORMS[k].label}
            </button>
          );
        })}
      </div>
      <select
        value={filters.engine}
        onChange={(e) => setFilters((f) => ({ ...f, engine: e.target.value }))}
        className="rounded-lg border border-ink-600 bg-ink-950 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-400"
      >
        <option value="all">Alle Quellen</option>
        {Object.entries(ENGINES).map(([k, e]) => <option key={k} value={k}>{e.label}</option>)}
      </select>
      <label className="flex items-center gap-2 text-xs text-slate-400 lg:ml-auto">
        ≥
        <input type="range" min="0" max="95" step="5" value={filters.minScore} onChange={(e) => setFilters((f) => ({ ...f, minScore: +e.target.value }))} className="w-24 accent-cyan-400" />
        <span className="w-8 font-mono text-cyan-300">{filters.minScore}%</span>
      </label>
      {active ? (
        <button onClick={() => setFilters(DEFAULT_FILTERS)} className="flex items-center gap-1 text-xs text-slate-400 hover:text-white">
          <RotateCcw className="h-3.5 w-3.5" /> Zurücksetzen
        </button>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Ergebnis-Bereiche
// ---------------------------------------------------------------------------
function HitGrid({ hits, profilesById }) {
  const { selectProfile } = useScan();
  const grouped = useMemo(() => {
    const m = {};
    hits.forEach((h) => (m[h.platform] = (m[h.platform] || 0) + 1));
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [hits]);

  return (
    <section className="panel animate-fade-up p-5">
      <SectionTitle icon={Images} title="Visual Matches" right={<span className="font-mono text-xs text-slate-500">{hits.length} Treffer</span>} />
      {hits.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-slate-500">
          <ImageOff className="h-6 w-6" /> Keine Bildtreffer für die aktuellen Filter.
        </div>
      ) : (
        <>
          <div className="mb-4 space-y-1.5">
            {grouped.slice(0, 4).map(([platform, n]) => (
              <div key={platform} className="flex items-center gap-2 text-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-neon shadow-[0_0_6px_#39ff9f]" />
                <span className="text-slate-300">
                  Found <b className="text-white">{n}</b> {n === 1 ? 'match' : 'matches'} on <b style={{ color: PLATFORMS[platform].color }}>{PLATFORMS[platform].label}</b>
                </span>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
            {hits.map((h, i) => {
              const p = profilesById[h.profileId];
              const hue = p?.avatarHue ?? 200;
              return (
                <button
                  key={h.id}
                  onClick={() => p && selectProfile(p.id, { reveal: true })}
                  className="animate-fade-up group relative overflow-hidden rounded-lg border border-ink-600 bg-ink-800 text-left transition hover:-translate-y-0.5 hover:border-cyan-400/60"
                  style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}
                >
                  <div className="aspect-square" style={{ background: `linear-gradient(160deg, hsl(${hue} 55% 35%), hsl(${(hue + 40) % 360} 60% 14%))` }}>
                    <svg viewBox="0 0 40 40" className="h-full w-full opacity-30" style={{ filter: h.matchType === 'visual' ? 'blur(1.5px)' : undefined }}>
                      <circle cx="20" cy="15" r="7" fill="white" />
                      <path d="M6 40c2-9 8-13 14-13s12 4 14 13z" fill="white" />
                    </svg>
                  </div>
                  <div className="absolute left-1 top-1"><PlatformBadge platform={h.platform} /></div>
                  <div className="absolute right-1 top-1"><EngineChip source={h.source} small /></div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950 via-ink-950/80 to-transparent p-1.5 pt-6">
                    <div className="truncate font-mono text-[10px] text-slate-200">{h.matchedProfile}</div>
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="text-neon">{(h.confidence * 100).toFixed(1)}%</span>
                      <span className="flex items-center gap-1 text-slate-400">
                        {h.cropped && <Crop className="h-3 w-3" />}
                        {MATCH_TYPE_LABELS[h.matchType]}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function ProfileList({ profiles }) {
  const { selectedId, selectProfile } = useScan();
  return (
    <section className="panel animate-fade-up flex flex-col p-5">
      <SectionTitle icon={UserSearch} title="Identity Resolution" right={<span className="font-mono text-xs text-slate-500">{profiles.length} Profile</span>} />
      {profiles.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Keine Profile für die aktuellen Filter.</p>}
      <ul className="-mx-1 max-h-[560px] flex-1 space-y-1.5 overflow-y-auto px-1">
        {profiles.map((p, i) => (
          <li key={p.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(i, 10) * 30}ms` }}>
            <button
              onClick={() => selectProfile(p.id)}
              className={`w-full rounded-xl border p-3 text-left transition ${selectedId === p.id ? 'border-cyan-400/70 bg-cyan-400/5' : 'border-ink-700 bg-ink-800/50 hover:border-ink-600'}`}
            >
              <div className="flex items-center gap-3">
                <Avatar hue={p.avatarHue} label={p.displayName} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-mono text-sm text-white">@{p.handle}</span>
                    {p.verified && <BadgeCheck className="h-3.5 w-3.5 text-cyan-400" />}
                  </div>
                  <div className="truncate text-[11px] text-slate-500">
                    {p.score.total}% Match based on {SIGNAL_LABELS[p.score.dominant]}
                  </div>
                </div>
                <PlatformBadge platform={p.platform} />
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="flex-1"><ConfidenceBar value={p.score.total} /></div>
              </div>
              {p.sources.length > 0 && (
                <div className="mt-1.5 flex gap-1">{p.sources.map((s) => <EngineChip key={s} source={s} small />)}</div>
              )}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProfileDetail({ profile, hits }) {
  const { revealTick } = useScan();
  const ref = useRef(null);

  // Wird ein Knoten im Graph / ein Bildtreffer angeklickt → Detailansicht in den Blick holen
  useEffect(() => {
    if (revealTick && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ref.current.animate?.([{ boxShadow: '0 0 0 2px #39ff9f' }, { boxShadow: '0 0 0 0 transparent' }], { duration: 1200 });
    }
  }, [revealTick]);

  if (!profile) {
    return <section ref={ref} className="panel flex min-h-40 items-center justify-center p-5 text-sm text-slate-500">Profil auswählen…</section>;
  }
  const tier = confidenceTier(profile.score.total);
  const radar = Object.entries(profile.score.breakdown).map(([k, v]) => ({ signal: SIGNAL_LABELS[k], value: Math.round(v * 100) }));
  const ownHits = hits.filter((h) => h.profileId === profile.id);

  return (
    <section ref={ref} key={profile.id} className="panel animate-fade-up scroll-mt-24 p-5">
      <SectionTitle
        icon={Fingerprint}
        title="Profil-Analyse"
        right={<span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ color: tier.color, background: `${tier.color}1a` }}>{tier.label}</span>}
      />
      <div className="flex flex-wrap items-start gap-4">
        <Avatar hue={profile.avatarHue} label={profile.displayName} size={64} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <PlatformBadge platform={profile.platform} size="md" />
            <div className="min-w-0">
              <div className="truncate font-mono text-base text-white">@{profile.handle}</div>
              <div className="truncate font-mono text-[11px] text-slate-500">{profile.url}</div>
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-300">{profile.bio}</p>
        </div>
        <div className="text-right">
          <div className="font-mono text-3xl font-bold" style={{ color: tier.color, textShadow: `0 0 20px ${tier.color}66` }}>{profile.score.total}%</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">Confidence</div>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {[
          [Users, 'Follower', fmt.format(profile.followers)],
          [Layers, 'Posts', fmt.format(profile.posts)],
          [CalendarDays, 'Erstellt', profile.createdAt],
          [Clock, 'Zuletzt aktiv', `vor ${profile.lastActive}`],
          [MapPin, 'Standort', profile.location ? `${profile.location.city}, ${profile.location.country}` : 'unbekannt'],
          [Copy, 'Bild-Reuse', profile.signals.imageReuse ? 'Ja – identisch' : 'Nein'],
          [Eye, 'EXIF', profile.signals.exif ? profile.signals.exif.device : '—'],
          [Gauge, 'Face Sim.', `${(profile.signals.faceSimilarity * 100).toFixed(1)}%`],
        ].map(([Icon, label, value]) => (
          <div key={label} className="rounded-lg border border-ink-700 bg-ink-800/50 p-2">
            <div className="flex items-center gap-1 text-slate-500"><Icon className="h-3 w-3" /> {label}</div>
            <div className="mt-0.5 truncate font-mono text-slate-200">{value}</div>
          </div>
        ))}
      </div>

      {ownHits.length > 0 && (
        <div className="mt-4 rounded-lg border border-ink-700 bg-ink-800/40 p-3">
          <div className="mb-2 text-[11px] uppercase tracking-wider text-slate-500">Quellen-Treffer</div>
          <div className="space-y-1.5">
            {ownHits.map((h) => (
              <div key={h.id} className="flex items-center gap-2 font-mono text-xs">
                <EngineChip source={h.source} />
                <span className="text-slate-300">{MATCH_TYPE_LABELS[h.matchType]}</span>
                <span className="ml-auto text-neon">{(h.confidence * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 grid items-center gap-4 sm:grid-cols-2">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="70%">
              <PolarGrid stroke="#22345c" />
              <PolarAngleAxis dataKey="signal" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Radar dataKey="value" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.25} strokeWidth={2} isAnimationActive />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="space-y-2.5">
          {Object.entries(profile.score.breakdown).map(([k, v]) => (
            <div key={k}>
              <div className="mb-1 flex justify-between text-[11px]">
                <span className="text-slate-400">{SIGNAL_LABELS[k]} <span className="text-slate-600">× {SCORE_WEIGHTS[k]}</span></span>
                <span className="font-mono text-slate-300">+{(v * SCORE_WEIGHTS[k] * 100).toFixed(1)}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-ink-700">
                <div className="h-full bg-cyan-400 transition-all duration-700" style={{ width: `${v * 100}%` }} />
              </div>
            </div>
          ))}
          <p className="pt-1 text-[11px] leading-relaxed text-slate-500">
            Score = Σ (Signal × Gewicht). Gesichtsähnlichkeit allein ist kein Identitätsbeweis – Ergebnisse immer manuell verifizieren.
          </p>
        </div>
      </div>
    </section>
  );
}

function PlatformChart({ hits }) {
  const data = useMemo(
    () =>
      Object.keys(PLATFORMS)
        .map((k) => ({ platform: k, label: PLATFORMS[k].label, color: PLATFORMS[k].color, matches: hits.filter((h) => h.platform === k).length }))
        .filter((d) => d.matches)
        .sort((a, b) => b.matches - a.matches),
    [hits]
  );
  return (
    <section className="panel animate-fade-up p-5">
      <SectionTitle icon={Layers} title="Treffer pro Plattform" />
      <div className="h-56">
        {data.length ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ left: 10, right: 10 }}>
              <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="label" width={80} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip
                cursor={{ fill: 'rgba(34,211,238,0.05)' }}
                contentStyle={{ background: '#0a1224', border: '1px solid #22345c', borderRadius: 8, fontSize: 12 }}
                labelStyle={{ color: '#e2e8f0' }}
              />
              <Bar dataKey="matches" name="Treffer" radius={[0, 4, 4, 0]} barSize={12}>
                {data.map((d) => <Cell key={d.platform} fill={d.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="flex h-full items-center justify-center text-sm text-slate-500">Keine Daten</p>
        )}
      </div>
    </section>
  );
}

function Timeline({ events }) {
  return (
    <section className="panel animate-fade-up p-5">
      <SectionTitle icon={History} title="Footprint Timeline" />
      {events.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">Keine Ereignisse</p>
      ) : (
        <ol className="relative space-y-3 border-l border-ink-600 pl-4">
          {events.map((e, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-ink-900" style={{ background: PLATFORMS[e.platform].color }} />
              <div className="font-mono text-[11px] text-slate-500">{e.date}</div>
              <div className="text-xs text-slate-300">
                <span style={{ color: PLATFORMS[e.platform].color }}>{PLATFORMS[e.platform].label}</span> · {e.label}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function ScanningPlaceholder() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="panel h-24 animate-pulse" style={{ animationDelay: `${i * 120}ms` }} />)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div className="panel h-80 animate-pulse" />
        <div className="panel h-80 animate-pulse" />
      </div>
    </div>
  );
}

function Results({ result }) {
  const { selectedId } = useScan();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  useEffect(() => setFilters(DEFAULT_FILTERS), [result.caseId, result.generatedAt]);

  const available = useMemo(() => [...new Set(result.profiles.map((p) => p.platform))], [result]);

  const { profiles, hits, links } = useMemo(() => {
    const q = filters.query.toLowerCase();
    const okPlatform = (k) => !filters.platforms.length || filters.platforms.includes(k);
    const okEngine = (srcs) => filters.engine === 'all' || srcs.includes(filters.engine);
    const ps = result.profiles.filter(
      (p) =>
        okPlatform(p.platform) &&
        p.score.total >= filters.minScore &&
        okEngine(p.sources) &&
        (!q || `${p.handle} ${p.bio}`.toLowerCase().includes(q))
    );
    const ids = new Set(ps.map((p) => p.id));
    return {
      profiles: ps,
      hits: result.hits.filter((h) => ids.has(h.profileId) && (filters.engine === 'all' || h.source === filters.engine)),
      links: result.links.filter((l) => ids.has(l.source) && ids.has(l.target)),
    };
  }, [result, filters]);

  const profilesById = useMemo(() => Object.fromEntries(result.profiles.map((p) => [p.id, p])), [result]);
  const selected = profilesById[selectedId];

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${result.caseId}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-5">
      <div className="animate-fade-up flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-xs text-cyan-400">CASE {result.caseId}</div>
          <h1 className="text-xl font-semibold text-white">
            Digital Footprint{result.status === 'match' ? ` · ${result.persona.displayName}` : ''}
          </h1>
          <div className="text-xs text-slate-500">Zweck: {result.purpose} · {fmtDate(result.generatedAt)}</div>
        </div>
        <button onClick={exportJson} className="flex items-center gap-2 rounded-lg border border-ink-600 bg-ink-800 px-3 py-2 text-xs text-slate-300 transition hover:border-cyan-400/60 hover:text-white">
          <Download className="h-3.5 w-3.5" /> Report exportieren (JSON)
        </button>
      </div>

      <StatusBanner result={result} />

      {result.status === 'no_match' ? (
        <div className="panel animate-fade-up flex flex-col items-center gap-3 px-6 py-14 text-center">
          <SearchX className="h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-300">Keine Übereinstimmung in Google Lens, Yandex oder TinEye.</p>
          <ul className="max-w-md space-y-1 text-xs text-slate-500">
            <li>• Ein schärferes, frontales Foto verwenden (Gesichtsqualität war niedrig)</li>
            <li>• Ausschnitt nur mit dem Gesicht versuchen</li>
            <li>• Das Bild ist evtl. nirgends öffentlich indexiert</li>
          </ul>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={Images} label="Bildtreffer" value={hits.length} sub={`von ${result.stats.totalMatches} gesamt`} />
            <StatCard icon={Fingerprint} label="Identitäten" value={profiles.filter((p) => p.score.total >= 70).length} sub="Confidence ≥ 70%" accent="#39ff9f" />
            <StatCard icon={ScanFace} label="Ähnliche Gesichter" value={profiles.filter((p) => p.score.total < 70).length} sub="vermutlich andere Personen" accent="#facc15" />
            <StatCard icon={Gauge} label="Ø Confidence" value={`${profiles.length ? Math.round(profiles.reduce((s, p) => s + p.score.total, 0) / profiles.length) : 0}%`} sub="gefilterte Kandidaten" accent="#a78bfa" />
          </div>

          <FilterBar filters={filters} setFilters={setFilters} available={available} />

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
            <ProfileList profiles={profiles} />
            <div className="space-y-5">
              <ProfileDetail profile={selected} hits={result.hits} />
              <HitGrid hits={hits} profilesById={profilesById} />
            </div>
          </div>

          <GraphView profiles={profiles} links={links} />

          <div className="grid gap-5 lg:grid-cols-2">
            <PlatformChart hits={hits} />
            <Timeline events={result.timeline.filter((e) => !filters.platforms.length || filters.platforms.includes(e.platform))} />
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// History-Tab
// ---------------------------------------------------------------------------
function HistoryTab({ onOpen }) {
  const { history, result, restoreFromHistory, removeFromHistory, clearHistory } = useScan();
  const STATUS = {
    match: ['Treffer', 'text-neon border-neon/40'],
    similar_only: ['Nur ähnlich', 'text-amber-300 border-amber-300/40'],
    no_match: ['Kein Treffer', 'text-slate-400 border-slate-500/40'],
  };

  if (!history.length) {
    return (
      <div className="panel animate-fade-up flex flex-col items-center gap-2 py-16 text-center">
        <History className="h-8 w-8 text-ink-600" />
        <p className="text-sm text-slate-400">Noch keine Scans gespeichert.</p>
        <p className="text-xs text-slate-600">Die letzten 5 Scans erscheinen hier (lokal im Browser gespeichert).</p>
      </div>
    );
  }

  return (
    <section className="panel animate-fade-up p-5">
      <SectionTitle
        icon={History}
        title={`Letzte Scans (${history.length}/5)`}
        right={
          <button onClick={clearHistory} className="flex items-center gap-1 text-xs text-slate-400 hover:text-red-300">
            <Trash2 className="h-3.5 w-3.5" /> Alle löschen
          </button>
        }
      />
      <ul className="space-y-2">
        {history.map((h, i) => {
          const [label, cls] = STATUS[h.result.status];
          const isCurrent = result?.caseId === h.result.caseId && result?.generatedAt === h.result.generatedAt;
          return (
            <li
              key={h.id}
              className={`animate-fade-up flex flex-wrap items-center gap-4 rounded-xl border p-3 sm:flex-nowrap ${isCurrent ? 'border-cyan-400/60 bg-cyan-400/5' : 'border-ink-700 bg-ink-800/50'}`}
              style={{ animationDelay: `${i * 50}ms` }}
            >
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-ink-600 bg-ink-950">
                {h.thumb ? (
                  <img src={h.thumb} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-900/40 to-emerald-900/30">
                    <ScanFace className="h-6 w-6 text-cyan-300/50" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate font-mono text-sm text-white">{h.label}</span>
                  <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] ${cls}`}>{label}</span>
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {fmtDate(h.date)} · {h.result.caseId} · {h.result.stats.totalMatches} Treffer · {h.result.stats.strongIdentities} Identitäten
                </div>
                <div className="truncate text-[11px] text-slate-600">{h.purpose}</div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => { restoreFromHistory(h); onOpen(); }}
                  className="flex items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-400/10 px-3 py-1.5 text-xs text-cyan-300 hover:bg-cyan-400/20"
                >
                  <FolderOpen className="h-3.5 w-3.5" /> Öffnen
                </button>
                <button onClick={() => removeFromHistory(h.id)} className="rounded-lg border border-ink-600 p-1.5 text-slate-500 hover:text-red-300" title="Entfernen">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
export default function Dashboard() {
  const { status, result, history } = useScan();
  const [tab, setTab] = useState('results');

  // Neuer Scan → automatisch auf Ergebnisse wechseln
  useEffect(() => {
    if (status === 'scanning') setTab('results');
  }, [status]);

  const tabs = [
    { id: 'results', label: 'Ergebnisse', icon: LayoutDashboard },
    { id: 'history', label: 'History', icon: History, badge: history.length },
  ];

  return (
    <div className="space-y-5">
      <div className="flex gap-1 border-b border-ink-600/60">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`relative flex items-center gap-2 px-4 py-2.5 text-sm transition ${tab === t.id ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <t.icon className="h-4 w-4" /> {t.label}
            {t.badge ? <span className="rounded-full bg-ink-700 px-1.5 font-mono text-[10px] text-slate-300">{t.badge}</span> : null}
            {tab === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-gradient-to-r from-cyan-400 to-neon" />}
          </button>
        ))}
      </div>

      {tab === 'history' ? (
        <HistoryTab onOpen={() => setTab('results')} />
      ) : status === 'scanning' ? (
        <ScanningPlaceholder />
      ) : result ? (
        <Results key={result.caseId + result.generatedAt} result={result} />
      ) : (
        <div className="panel grid-bg animate-fade-up flex flex-col items-center justify-center gap-2 py-16 text-center">
          <ScanFace className="h-10 w-10 text-ink-600" />
          <p className="text-sm text-slate-400">Noch keine Suche durchgeführt.</p>
          <p className="text-xs text-slate-600">Bild hochladen, URL einfügen oder ein Demo-Szenario laden.</p>
        </div>
      )}
    </div>
  );
}
