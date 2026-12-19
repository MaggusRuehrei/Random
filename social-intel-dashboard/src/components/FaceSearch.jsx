import { useEffect, useRef, useState } from 'react';
import {
  Upload, Link2, ScanFace, X, ShieldCheck, Loader2, CheckCircle2, Circle, Terminal, Sparkles, Square, XCircle, MinusCircle,
} from 'lucide-react';
import { SCAN_STAGES, ENGINES } from '../services/searchService.js';
import { useScan } from '../context/ScanContext.jsx';

const PURPOSES = [
  'Eigene Identität prüfen (Self-Audit)',
  'Fake-Profil / Catfish-Verdacht',
  'Autorisierte Untersuchung (Auftrag liegt vor)',
  'Demo / Schulung',
];

const DEMOS = [
  { key: 'demo://match/subject-01', label: 'Treffer', desc: 'Person auf mehreren Plattformen' },
  { key: 'demo://similar/subject-02', label: 'Nur ähnlich', desc: 'Kein exakter Treffer' },
  { key: 'demo://none/subject-03', label: 'Kein Treffer', desc: 'Nichts gefunden' },
];

/** Animiertes Radar für den Scan-Zustand */
function RadarSweep({ progress }) {
  return (
    <div className="relative h-20 w-20 shrink-0">
      <div className="absolute inset-0 rounded-full border border-cyan-400/30" />
      <div className="absolute inset-[18%] rounded-full border border-cyan-400/20" />
      <div className="absolute inset-[36%] rounded-full border border-cyan-400/15" />
      <div className="absolute left-1/2 top-0 h-full w-px bg-cyan-400/10" />
      <div className="absolute left-0 top-1/2 h-px w-full bg-cyan-400/10" />
      <div
        className="animate-radar absolute inset-0 rounded-full"
        style={{ background: 'conic-gradient(from 0deg, rgba(57,255,159,0.45), rgba(57,255,159,0) 25%, transparent 100%)' }}
      />
      <span className="animate-blip absolute left-[64%] top-[30%] h-1.5 w-1.5 rounded-full bg-neon" />
      <span className="animate-blip absolute left-[28%] top-[62%] h-1.5 w-1.5 rounded-full bg-cyan-300" style={{ animationDelay: '0.9s' }} />
      <div className="absolute inset-0 flex items-center justify-center font-mono text-sm font-bold text-white drop-shadow">
        {Math.round(progress)}%
      </div>
    </div>
  );
}

function EngineStatus({ engines }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {Object.entries(ENGINES).map(([k, e]) => {
        const s = engines[k] || { status: 'idle' };
        const Icon = { idle: Circle, running: Loader2, ok: CheckCircle2, empty: MinusCircle, error: XCircle }[s.status];
        return (
          <div
            key={k}
            className={`rounded-lg border px-2 py-1.5 text-[11px] transition ${s.status === 'running' ? 'animate-pulse border-cyan-400/50' : 'border-ink-600'}`}
            title={s.message || e.method}
          >
            <div className="flex items-center gap-1.5">
              <Icon
                className={`h-3.5 w-3.5 ${s.status === 'running' ? 'animate-spin text-cyan-300' : s.status === 'ok' ? 'text-neon' : s.status === 'error' ? 'text-red-400' : 'text-slate-600'}`}
              />
              <span className="font-medium" style={{ color: s.status === 'idle' ? '#64748b' : e.color }}>{e.short}</span>
            </div>
            <div className="mt-0.5 truncate font-mono text-[10px] text-slate-500">
              {s.status === 'idle' ? 'wartet' : s.status === 'running' ? 'abfragen…' : s.status === 'error' ? `Fehler ${s.code}` : `${s.hitCount} · ${s.latencyMs} ms`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function FaceSearch() {
  const { status, progress, stage, logs, engines, error: scanError, result, startScan, cancelScan, reset } = useScan();
  const scanning = status === 'scanning';

  const [mode, setMode] = useState('upload');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [seedKey, setSeedKey] = useState(null);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [consent, setConsent] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState(null);
  const inputRef = useRef(null);
  const logRef = useRef(null);

  useEffect(() => () => preview?.startsWith('blob:') && URL.revokeObjectURL(preview), [preview]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' });
  }, [logs]);

  const acceptFile = (f) => {
    if (!f || !f.type.startsWith('image/')) return setError('Bitte eine Bilddatei (JPG, PNG, WEBP) wählen.');
    if (f.size > 20 * 1024 * 1024) return setError('Datei ist größer als 20 MB.');
    setError(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setSeedKey(`${f.name}:${f.size}:${f.lastModified}`);
    setLabel(f.name);
  };

  const applyUrl = () => {
    if (!/^https?:\/\/.+/i.test(url)) return setError('Ungültige URL – muss mit http(s):// beginnen.');
    setError(null);
    setFile(null);
    setPreview(url);
    setSeedKey(url);
    setLabel(url.replace(/^https?:\/\//, ''));
  };

  const loadDemo = (d) => {
    setFile(null);
    setPreview(d.key);
    setSeedKey(d.key);
    setLabel(`Demo · ${d.label}`);
    setError(null);
  };

  const clear = () => {
    setFile(null);
    setPreview(null);
    setSeedKey(null);
    setUrl('');
    reset();
  };

  const start = () => {
    if (!preview || !consent) return;
    startScan({ file, imageUrl: preview, seedKey, label, purpose });
  };

  const stageIndex = stage === 'done' ? SCAN_STAGES.length : SCAN_STAGES.findIndex((s) => s.id === stage);
  const isDemo = preview?.startsWith('demo://');
  const showProgress = scanning || logs.length > 0;
  const shownError = error || scanError;

  return (
    <section className={`panel overflow-hidden transition-shadow duration-500 ${scanning ? 'shadow-[0_0_0_1px_rgba(34,211,238,0.35),0_0_60px_-10px_rgba(34,211,238,0.35)]' : ''}`}>
      <div className="flex items-center justify-between border-b border-ink-600/60 px-5 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
          <ScanFace className={`h-4 w-4 text-cyan-400 ${scanning ? 'animate-pulse' : ''}`} /> Face Search
        </h2>
        <div className="flex rounded-lg border border-ink-600 bg-ink-800 p-0.5 text-xs">
          {[['upload', 'Upload', Upload], ['url', 'URL', Link2]].map(([id, lbl, Icon]) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              disabled={scanning}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${mode === id ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <Icon className="h-3.5 w-3.5" /> {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* --- Bildbereich --- */}
        <div>
          {!preview ? (
            mode === 'upload' ? (
              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); acceptFile(e.dataTransfer.files[0]); }}
                className={`grid-bg flex aspect-square max-h-[420px] w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed transition ${
                  dragOver ? 'scale-[1.01] border-neon bg-neon/5' : 'border-ink-600 hover:border-cyan-500/60'
                }`}
              >
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                  <Upload className="h-7 w-7 text-cyan-300" />
                </div>
                <p className="text-sm text-slate-300">Foto hierher ziehen oder klicken</p>
                <p className="px-4 text-center text-xs text-slate-500">JPG · PNG · WEBP · max. 20 MB · Verarbeitung lokal (Simulation)</p>
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => acceptFile(e.target.files[0])} />
              </div>
            ) : (
              <div className="grid-bg flex aspect-square max-h-[420px] w-full flex-col justify-center gap-3 rounded-xl border border-ink-600 p-6">
                <label className="text-xs uppercase tracking-wider text-slate-400">Bild-URL</label>
                <div className="flex gap-2">
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && applyUrl()}
                    placeholder="https://example.com/photo.jpg"
                    className="w-full min-w-0 rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-sm text-slate-200 outline-none focus:border-cyan-400"
                  />
                  <button onClick={applyUrl} className="rounded-lg bg-cyan-500/20 px-4 text-sm text-cyan-300 hover:bg-cyan-500/30">Laden</button>
                </div>
              </div>
            )
          ) : (
            <div className="animate-fade-in relative aspect-square max-h-[420px] w-full overflow-hidden rounded-xl border border-ink-600 bg-ink-950">
              {isDemo ? (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-900/40 to-emerald-900/30">
                  <svg viewBox="0 0 100 100" className="h-2/3 w-2/3 text-cyan-200/40">
                    <circle cx="50" cy="38" r="18" fill="currentColor" />
                    <path d="M18 100c4-22 18-32 32-32s28 10 32 32z" fill="currentColor" />
                  </svg>
                </div>
              ) : (
                <img src={preview} alt="Suchbild" className="h-full w-full object-cover" onError={() => setError('Bild konnte nicht geladen werden (CORS?). Die Simulation läuft trotzdem.')} />
              )}

              {/* Gesichtsrahmen + Landmarks */}
              <div
                className={`pointer-events-none absolute left-[28%] top-[14%] h-[48%] w-[44%] rounded-lg border-2 transition-all duration-700 ${
                  stageIndex >= 1 ? 'border-neon opacity-100 shadow-[0_0_25px_rgba(57,255,159,0.35)]' : 'scale-110 border-transparent opacity-0'
                }`}
              >
                <span className="absolute -top-6 left-0 rounded bg-neon px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-950">FACE 0.97</span>
                {stageIndex >= 1 &&
                  [[30, 38], [70, 38], [50, 55], [36, 72], [50, 76], [64, 72], [22, 30], [78, 30]].map(([x, y], i) => (
                    <span
                      key={i}
                      className="animate-fade-in absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]"
                      style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${i * 80}ms` }}
                    />
                  ))}
              </div>

              {scanning && (
                <>
                  <div className="absolute inset-0 animate-pulse bg-cyan-500/5" />
                  <div className="animate-scanline absolute left-0 h-0.5 w-full bg-gradient-to-r from-transparent via-neon to-transparent shadow-[0_0_20px_#39ff9f]" />
                </>
              )}

              {!scanning && (
                <button onClick={clear} className="absolute right-2 top-2 rounded-lg bg-ink-950/80 p-1.5 text-slate-300 hover:text-white" title="Bild entfernen">
                  <X className="h-4 w-4" />
                </button>
              )}
              <div className="absolute bottom-2 left-2 max-w-[80%] truncate rounded bg-ink-950/80 px-2 py-0.5 font-mono text-[10px] text-slate-300">{label}</div>
            </div>
          )}

          {!preview && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" /> Demo-Szenarien (fiktive Daten)
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DEMOS.map((d) => (
                  <button
                    key={d.key}
                    onClick={() => loadDemo(d)}
                    className="rounded-lg border border-ink-600 bg-ink-800/60 px-2 py-1.5 text-left transition hover:border-cyan-400/50"
                  >
                    <div className="text-xs text-cyan-300">{d.label}</div>
                    <div className="truncate text-[10px] text-slate-500">{d.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* --- Steuerung & Fortschritt --- */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="rounded-xl border border-ink-600 bg-ink-800/60 p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <ShieldCheck className="h-4 w-4 text-neon" /> Zweck & Berechtigung
            </div>
            <select
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              disabled={scanning}
              className="mb-3 w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-400"
            >
              {PURPOSES.map((p) => <option key={p}>{p}</option>)}
            </select>
            <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-400">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={scanning} className="mt-0.5 accent-emerald-400" />
              Ich bestätige, dass ich zur Suche berechtigt bin (eigenes Bild, Einwilligung oder rechtliche Grundlage) und die Ergebnisse nicht zur Belästigung oder Bloßstellung von Personen nutze.
            </label>
          </div>

          <div className="flex gap-2">
            <button
              onClick={start}
              disabled={!preview || !consent || scanning}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-5 py-3 font-semibold text-ink-950 shadow-[0_0_30px_-5px_rgba(34,211,238,0.6)] transition enabled:hover:brightness-110 enabled:active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-30"
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanFace className="h-4 w-4" />}
              {scanning ? 'Scanne…' : result ? 'Neuer Scan' : 'Scan starten'}
            </button>
            {scanning && (
              <button onClick={cancelScan} className="flex items-center gap-1.5 rounded-xl border border-red-400/40 px-4 text-sm text-red-300 hover:bg-red-400/10">
                <Square className="h-3.5 w-3.5" /> Stopp
              </button>
            )}
          </div>
          {!consent && preview && !scanning && <p className="-mt-2 text-[11px] text-amber-300/80">Bitte Berechtigung bestätigen, um den Scan zu starten.</p>}

          {shownError && <p className="animate-fade-in rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{shownError}</p>}

          {showProgress && (
            <div className="animate-fade-up space-y-4">
              <div className="flex items-center gap-4">
                {scanning ? <RadarSweep progress={progress} /> : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full border border-neon/40 bg-neon/5">
                    <CheckCircle2 className="h-8 w-8 text-neon" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="mb-1.5 flex justify-between gap-2 font-mono text-xs">
                    <span className="truncate text-slate-400">{scanning ? SCAN_STAGES[Math.max(0, stageIndex)]?.label : status === 'error' ? 'Fehler' : 'Abgeschlossen'}</span>
                    <span className="text-neon">{Math.round(progress)}%</span>
                  </div>
                  <div className="relative h-2 overflow-hidden rounded-full bg-ink-700">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-neon transition-all duration-300" style={{ width: `${progress}%` }} />
                    {scanning && <div className="animate-shimmer absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent" />}
                  </div>
                  <ol className="mt-3 grid gap-1 sm:grid-cols-2">
                    {SCAN_STAGES.map((s, i) => {
                      const done = i < stageIndex;
                      const active = i === stageIndex && scanning;
                      return (
                        <li key={s.id} className={`flex items-center gap-1.5 text-[11px] ${done ? 'text-slate-300' : active ? 'text-cyan-300' : 'text-slate-600'}`}>
                          {done ? <CheckCircle2 className="h-3 w-3 shrink-0 text-neon" /> : active ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" /> : <Circle className="h-3 w-3 shrink-0" />}
                          <span className="truncate">{s.label}</span>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>

              <EngineStatus engines={engines} />

              <div className="rounded-lg border border-ink-600 bg-ink-950">
                <div className="flex items-center gap-1.5 border-b border-ink-700 px-3 py-1.5 text-[10px] uppercase tracking-wider text-slate-500">
                  <Terminal className="h-3 w-3" /> engine log
                  {scanning && <span className="ml-auto h-1.5 w-1.5 animate-pulse rounded-full bg-neon" />}
                </div>
                <div ref={logRef} className="h-28 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed text-emerald-300/80">
                  {logs.map((l, i) => (
                    <div key={i} className={`animate-fade-in ${l.startsWith('!') ? 'text-red-300' : ''}`}>{l}</div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
