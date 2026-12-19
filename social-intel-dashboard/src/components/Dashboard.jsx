import { useMemo, useState } from 'react';
import {
  Fingerprint, Images, Users, Layers, Gauge, Search, MapPin, CalendarDays, BadgeCheck, Download,
  Eye, Clock, Copy, Crop, History, UserSearch, Filter,
} from 'lucide-react';
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar, BarChart, Bar, XAxis, YAxis, Tooltip, Cell,
} from 'recharts';
import { PLATFORMS, SEARCH_ENGINES, SIGNAL_LABELS, SCORE_WEIGHTS, confidenceTier } from '../data/mockData.js';
import { Avatar, ConfidenceBar, PlatformBadge, SectionTitle, StatCard } from './ui.jsx';
import GraphView from './GraphView.jsx';

const fmt = new Intl.NumberFormat('de-CH');

function MatchSummary({ data, onSelect }) {
  const [engine, setEngine] = useState('all');
  const matches = engine === 'all' ? data.visualMatches : data.visualMatches.filter((m) => m.engine === engine);
  const grouped = data.byPlatform.filter((b) => b.matches > 0);

  return (
    <section className="panel p-5">
      <SectionTitle
        icon={Images}
        title="Visual Matches"
        right={<span className="font-mono text-xs text-slate-500">{fmt.format(data.stats.indexedImages)} Bilder durchsucht</span>}
      />

      <div className="mb-4 space-y-1.5">
        {grouped.slice(0, 4).map((g) => (
          <div key={g.platform} className="flex items-center gap-2 text-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-neon shadow-[0_0_6px_#39ff9f]" />
            <span className="text-slate-300">
              Found <b className="text-white">{g.matches}</b> {g.matches === 1 ? 'match' : 'matches'} on{' '}
              <b style={{ color: g.color }}>{g.label}</b>
            </span>
          </div>
        ))}
        <div className="flex items-center gap-2 text-sm">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
          <span className="text-slate-300">
            <b className="text-white">{data.profiles.filter((p) => p.score.total < 70).length}</b> similar faces found (andere Personen möglich)
          </span>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {[{ id: 'all', label: 'Alle' }, ...SEARCH_ENGINES].map((e) => (
          <button
            key={e.id}
            onClick={() => setEngine(e.id)}
            title={e.description}
            className={`rounded-md border px-2.5 py-1 text-xs transition ${
              engine === e.id ? 'border-cyan-400/60 bg-cyan-400/10 text-cyan-300' : 'border-ink-600 text-slate-400 hover:text-slate-200'
            }`}
          >
            {e.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {matches.map((m) => {
          const p = data.profiles.find((x) => x.id === m.profileId);
          return (
            <button
              key={m.id}
              onClick={() => onSelect(p.id)}
              className="group relative overflow-hidden rounded-lg border border-ink-600 bg-ink-800 text-left transition hover:border-cyan-400/60"
            >
              <div className="aspect-square">
                <div className="h-full w-full" style={{ background: `linear-gradient(160deg, hsl(${p.avatarHue} 55% 35%), hsl(${(p.avatarHue + 40) % 360} 60% 14%))` }}>
                  <svg viewBox="0 0 40 40" className="h-full w-full opacity-30" style={{ filter: m.engine === 'lens' ? 'blur(1.5px)' : undefined }}>
                    <circle cx="20" cy="15" r="7" fill="white" />
                    <path d="M6 40c2-9 8-13 14-13s12 4 14 13z" fill="white" />
                  </svg>
                </div>
              </div>
              <div className="absolute left-1 top-1"><PlatformBadge platform={m.platform} /></div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950 to-transparent p-1.5 pt-5">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-neon">{(m.similarity * 100).toFixed(1)}%</span>
                  {m.cropped && <Crop className="h-3 w-3 text-slate-400" />}
                </div>
                <div className="truncate font-mono text-[9px] text-slate-400">{m.resolution}</div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ProfileList({ profiles, selectedId, onSelect }) {
  const [query, setQuery] = useState('');
  const [onlyStrong, setOnlyStrong] = useState(false);
  const list = profiles.filter(
    (p) => (!onlyStrong || p.score.total >= 70) && (p.handle + p.bio + PLATFORMS[p.platform].label).toLowerCase().includes(query.toLowerCase())
  );

  return (
    <section className="panel flex flex-col p-5">
      <SectionTitle icon={UserSearch} title="Identity Resolution" right={<span className="font-mono text-xs text-slate-500">{list.length} Profile</span>} />
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Handle, Bio, Plattform…"
            className="w-full rounded-lg border border-ink-600 bg-ink-950 py-2 pl-8 pr-3 text-xs text-slate-200 outline-none focus:border-cyan-400"
          />
        </div>
        <button
          onClick={() => setOnlyStrong((v) => !v)}
          className={`flex items-center gap-1 rounded-lg border px-2.5 text-xs ${onlyStrong ? 'border-neon/60 text-neon' : 'border-ink-600 text-slate-400'}`}
        >
          <Filter className="h-3.5 w-3.5" /> ≥70%
        </button>
      </div>
      <ul className="-mx-1 max-h-[520px] flex-1 space-y-1.5 overflow-y-auto px-1">
        {list.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => onSelect(p.id)}
              className={`w-full rounded-xl border p-3 text-left transition ${
                selectedId === p.id ? 'border-cyan-400/70 bg-cyan-400/5' : 'border-ink-700 bg-ink-800/50 hover:border-ink-600'
              }`}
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
              <div className="mt-2"><ConfidenceBar value={p.score.total} /></div>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProfileDetail({ profile }) {
  if (!profile) {
    return (
      <section className="panel flex items-center justify-center p-5 text-sm text-slate-500">Profil auswählen…</section>
    );
  }
  const tier = confidenceTier(profile.score.total);
  const radar = Object.entries(profile.score.breakdown).map(([k, v]) => ({ signal: SIGNAL_LABELS[k], value: Math.round(v * 100) }));

  return (
    <section className="panel p-5">
      <SectionTitle icon={Fingerprint} title="Profil-Analyse" right={<span className="rounded-md px-2 py-0.5 text-xs font-semibold" style={{ color: tier.color, background: `${tier.color}1a` }}>{tier.label}</span>} />

      <div className="flex items-start gap-4">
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

      <div className="mt-4 grid items-center gap-4 sm:grid-cols-2">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radar} outerRadius="72%">
              <PolarGrid stroke="#22345c" />
              <PolarAngleAxis dataKey="signal" tick={{ fill: '#94a3b8', fontSize: 10 }} />
              <Radar dataKey="value" stroke="#22d3ee" fill="#22d3ee" fillOpacity={0.25} strokeWidth={2} />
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
                <div className="h-full bg-cyan-400" style={{ width: `${v * 100}%` }} />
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

function PlatformChart({ data }) {
  return (
    <section className="panel p-5">
      <SectionTitle icon={Layers} title="Treffer pro Plattform" />
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data.byPlatform} layout="vertical" margin={{ left: 10, right: 10 }}>
            <XAxis type="number" allowDecimals={false} tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={80} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'rgba(34,211,238,0.05)' }}
              contentStyle={{ background: '#0a1224', border: '1px solid #22345c', borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: '#e2e8f0' }}
            />
            <Bar dataKey="matches" name="Matches" radius={[0, 4, 4, 0]} barSize={12}>
              {data.byPlatform.map((d) => <Cell key={d.platform} fill={d.color} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

function Timeline({ events }) {
  return (
    <section className="panel p-5">
      <SectionTitle icon={History} title="Footprint Timeline" />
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
    </section>
  );
}

export default function Dashboard({ data }) {
  const [selectedId, setSelectedId] = useState(data.profiles[0]?.id);
  const selected = useMemo(() => data.profiles.find((p) => p.id === selectedId), [data, selectedId]);

  const exportJson = () => {
    const { sourcePreview, ...rest } = data;
    const blob = new Blob([JSON.stringify(rest, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${data.caseId}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="font-mono text-xs text-cyan-400">CASE {data.caseId}</div>
          <h1 className="text-xl font-semibold text-white">Digital Footprint · {data.persona.displayName}</h1>
          <div className="text-xs text-slate-500">Zweck: {data.purpose} · {new Date(data.generatedAt).toLocaleString('de-CH')}</div>
        </div>
        <button onClick={exportJson} className="flex items-center gap-2 rounded-lg border border-ink-600 bg-ink-800 px-3 py-2 text-xs text-slate-300 hover:border-cyan-400/60 hover:text-white">
          <Download className="h-3.5 w-3.5" /> Report exportieren (JSON)
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={Images} label="Visual Matches" value={data.stats.totalMatches} sub="über 3 Such-Engines" />
        <StatCard icon={Fingerprint} label="Aufgelöste Identitäten" value={data.stats.strongIdentities} sub="Confidence ≥ 70%" accent="#39ff9f" />
        <StatCard icon={Layers} label="Plattformen" value={data.stats.platforms} sub="mit mindestens 1 Treffer" accent="#a78bfa" />
        <StatCard icon={Gauge} label="Ø Confidence" value={`${data.stats.avgConfidence}%`} sub="alle Kandidaten" accent="#facc15" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <ProfileList profiles={data.profiles} selectedId={selectedId} onSelect={setSelectedId} />
        <div className="space-y-5">
          <ProfileDetail profile={selected} />
          <MatchSummary data={data} onSelect={setSelectedId} />
        </div>
      </div>

      <GraphView data={data} selectedId={selectedId} onSelect={setSelectedId} />

      <div className="grid gap-5 lg:grid-cols-2">
        <PlatformChart data={data} />
        <Timeline events={data.timeline} />
      </div>
    </div>
  );
}
