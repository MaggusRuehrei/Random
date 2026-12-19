import { useEffect, useRef, useState } from 'react';
import { Upload, Link2, ScanFace, X, ShieldCheck, Loader2, CheckCircle2, Circle, Terminal, Sparkles } from 'lucide-react';
import { runSearch, SCAN_STAGES } from '../services/searchService.js';

const PURPOSES = [
  'Eigene Identität prüfen (Self-Audit)',
  'Fake-Profil / Catfish-Verdacht',
  'Autorisierte Untersuchung (Auftrag liegt vor)',
  'Demo / Schulung',
];

export default function FaceSearch({ onResult, onReset, hasResult }) {
  const [mode, setMode] = useState('upload');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [url, setUrl] = useState('');
  const [purpose, setPurpose] = useState(PURPOSES[0]);
  const [consent, setConsent] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState(null);
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);
  const abortRef = useRef(null);
  const inputRef = useRef(null);
  const logRef = useRef(null);

  useEffect(() => () => preview?.startsWith('blob:') && URL.revokeObjectURL(preview), [preview]);
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [logs]);

  const acceptFile = (f) => {
    if (!f || !f.type.startsWith('image/')) {
      setError('Bitte eine Bilddatei (JPG, PNG, WEBP) wählen.');
      return;
    }
    setError(null);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const applyUrl = () => {
    if (!/^https?:\/\/.+/i.test(url)) {
      setError('Ungültige URL – muss mit http(s):// beginnen.');
      return;
    }
    setError(null);
    setFile(null);
    setPreview(url);
  };

  const loadDemo = () => {
    setFile(null);
    setUrl('demo://sample-subject-01');
    setPreview('demo');
    setError(null);
  };

  const clear = () => {
    abortRef.current?.abort();
    setFile(null);
    setPreview(null);
    setUrl('');
    setScanning(false);
    setProgress(0);
    setStage(null);
    setLogs([]);
    onReset?.();
  };

  const start = async () => {
    if (!preview || !consent) return;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setScanning(true);
    setProgress(0);
    setLogs([`> case opened · purpose="${purpose}"`]);
    try {
      const result = await runSearch(
        { file, url: file ? null : url },
        ({ progress: p, stage: s, log }) => {
          setProgress(p);
          setStage(s);
          if (log) setLogs((l) => [...l, `[${s}] ${log}`]);
        },
        ctrl.signal
      );
      setLogs((l) => [...l, `> ${result.stats.totalMatches} matches · ${result.stats.strongIdentities} resolved identities`]);
      onResult({ ...result, purpose, sourcePreview: preview === 'demo' ? null : preview });
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
    } finally {
      setScanning(false);
    }
  };

  const stageIndex = SCAN_STAGES.findIndex((s) => s.id === stage);

  return (
    <section className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-ink-600/60 px-5 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-slate-200">
          <ScanFace className="h-4 w-4 text-cyan-400" /> Face Search
        </h2>
        <div className="flex rounded-lg border border-ink-600 bg-ink-800 p-0.5 text-xs">
          {[
            ['upload', 'Upload', Upload],
            ['url', 'URL', Link2],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              disabled={scanning}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                mode === id ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        {/* --- Bildbereich --------------------------------------------------- */}
        <div>
          {!preview ? (
            mode === 'upload' ? (
              <div
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  acceptFile(e.dataTransfer.files[0]);
                }}
                className={`grid-bg flex aspect-square cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed transition ${
                  dragOver ? 'border-neon bg-neon/5' : 'border-ink-600 hover:border-cyan-500/60'
                }`}
              >
                <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 p-4">
                  <Upload className="h-7 w-7 text-cyan-300" />
                </div>
                <p className="text-sm text-slate-300">Foto hierher ziehen oder klicken</p>
                <p className="text-xs text-slate-500">JPG · PNG · WEBP · max. 20 MB · Verarbeitung lokal (Simulation)</p>
                <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => acceptFile(e.target.files[0])} />
              </div>
            ) : (
              <div className="grid-bg flex aspect-square flex-col justify-center gap-3 rounded-xl border border-ink-600 p-6">
                <label className="text-xs uppercase tracking-wider text-slate-400">Bild-URL</label>
                <div className="flex gap-2">
                  <input
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && applyUrl()}
                    placeholder="https://example.com/photo.jpg"
                    className="w-full rounded-lg border border-ink-600 bg-ink-950 px-3 py-2 font-mono text-sm text-slate-200 outline-none focus:border-cyan-400"
                  />
                  <button onClick={applyUrl} className="rounded-lg bg-cyan-500/20 px-4 text-sm text-cyan-300 hover:bg-cyan-500/30">
                    Laden
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="relative aspect-square overflow-hidden rounded-xl border border-ink-600 bg-ink-950">
              {preview === 'demo' ? (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyan-900/40 to-emerald-900/30">
                  <svg viewBox="0 0 100 100" className="h-2/3 w-2/3 text-cyan-200/40">
                    <circle cx="50" cy="38" r="18" fill="currentColor" />
                    <path d="M18 100c4-22 18-32 32-32s28 10 32 32z" fill="currentColor" />
                  </svg>
                </div>
              ) : (
                <img src={preview} alt="Suchbild" className="h-full w-full object-cover" onError={() => setError('Bild konnte nicht geladen werden (CORS?). Simulation läuft trotzdem.')} />
              )}

              {/* Face bounding box + landmarks */}
              <div
                className={`pointer-events-none absolute left-[28%] top-[14%] h-[48%] w-[44%] rounded-lg border-2 transition-all duration-700 ${
                  scanning || hasResult ? 'border-neon opacity-100 shadow-[0_0_25px_rgba(57,255,159,0.35)]' : 'border-transparent opacity-0'
                }`}
              >
                <span className="absolute -top-6 left-0 rounded bg-neon px-1.5 py-0.5 font-mono text-[10px] font-bold text-ink-950">
                  FACE 0.97
                </span>
                {stageIndex >= 1 &&
                  [
                    [30, 38], [70, 38], [50, 55], [36, 72], [50, 76], [64, 72], [22, 30], [78, 30],
                  ].map(([x, y], i) => (
                    <span key={i} className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-cyan-300 shadow-[0_0_6px_#22d3ee]" style={{ left: `${x}%`, top: `${y}%` }} />
                  ))}
              </div>

              {scanning && (
                <>
                  <div className="absolute inset-0 bg-cyan-500/5" />
                  <div className="animate-scanline absolute left-0 h-0.5 w-full bg-gradient-to-r from-transparent via-neon to-transparent shadow-[0_0_20px_#39ff9f]" />
                </>
              )}

              {!scanning && (
                <button onClick={clear} className="absolute right-2 top-2 rounded-lg bg-ink-950/80 p-1.5 text-slate-300 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
          {!preview && (
            <button onClick={loadDemo} className="mt-3 flex items-center gap-1.5 text-xs text-cyan-400 hover:text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" /> Demo-Subjekt laden (fiktive Daten)
            </button>
          )}
        </div>

        {/* --- Steuerung & Fortschritt -------------------------------------- */}
        <div className="flex flex-col gap-4">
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
              {PURPOSES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-slate-400">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={scanning} className="mt-0.5 accent-emerald-400" />
              Ich bestätige, dass ich zur Suche berechtigt bin (eigenes Bild, Einwilligung oder rechtliche Grundlage) und die Ergebnisse nicht zur Belästigung oder Bloßstellung von Personen nutze.
            </label>
          </div>

          <button
            onClick={start}
            disabled={!preview || !consent || scanning}
            className="group flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-5 py-3 font-semibold text-ink-950 shadow-[0_0_30px_-5px_rgba(34,211,238,0.6)] transition enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
          >
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanFace className="h-4 w-4" />}
            {scanning ? 'Scanne…' : hasResult ? 'Erneut scannen' : 'Scan starten'}
          </button>

          {error && <p className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{error}</p>}

          {(scanning || logs.length > 0) && (
            <>
              <div>
                <div className="mb-1.5 flex justify-between font-mono text-xs">
                  <span className="text-slate-400">{scanning ? SCAN_STAGES[Math.max(0, stageIndex)]?.label : 'Abgeschlossen'}</span>
                  <span className="text-neon">{Math.round(progress)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-ink-700">
                  <div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-neon transition-all duration-150" style={{ width: `${progress}%` }} />
                </div>
              </div>

              <ol className="space-y-1.5">
                {SCAN_STAGES.map((s, i) => {
                  const done = i < stageIndex || (!scanning && progress >= 100);
                  const active = i === stageIndex && scanning;
                  return (
                    <li key={s.id} className={`flex items-center gap-2 text-xs ${done ? 'text-slate-300' : active ? 'text-cyan-300' : 'text-slate-600'}`}>
                      {done ? <CheckCircle2 className="h-3.5 w-3.5 text-neon" /> : active ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Circle className="h-3.5 w-3.5" />}
                      {s.label}
                    </li>
                  );
                })}
              </ol>

              <div className="rounded-lg border border-ink-600 bg-ink-950">
                <div className="flex items-center gap-1.5 border-b border-ink-700 px-3 py-1.5 text-[10px] uppercase tracking-wider text-slate-500">
                  <Terminal className="h-3 w-3" /> engine log
                </div>
                <div ref={logRef} className="h-28 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed text-emerald-300/80">
                  {logs.map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
