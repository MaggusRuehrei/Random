import { useState } from 'react';
import { Radar, ShieldAlert, Activity, Database, Cpu } from 'lucide-react';
import FaceSearch from './components/FaceSearch.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [result, setResult] = useState(null);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-ink-600/60 bg-ink-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="relative rounded-xl border border-cyan-400/40 bg-cyan-400/10 p-2">
              <Radar className="h-5 w-5 text-cyan-300" />
              <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-neon" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-wide text-white">
                SOCIAL<span className="text-cyan-400">INTEL</span>
              </div>
              <div className="font-mono text-[10px] text-slate-500">Reverse Image & Identity Resolution</div>
            </div>
          </div>
          <div className="hidden items-center gap-5 font-mono text-[11px] text-slate-400 md:flex">
            <span className="flex items-center gap-1.5"><Activity className="h-3.5 w-3.5 text-neon" /> Engine online</span>
            <span className="flex items-center gap-1.5"><Database className="h-3.5 w-3.5 text-cyan-400" /> Index 2.1B</span>
            <span className="flex items-center gap-1.5"><Cpu className="h-3.5 w-3.5 text-violet-400" /> Mode: SIMULATION</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-5 py-6">
        <div className="flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p>
            <b>Simulationsmodus:</b> Alle Treffer, Profile und Verknüpfungen werden lokal aus fiktiven Mock-Daten erzeugt. Es werden keine Bilder hochgeladen
            und keine echten Personen gesucht. Für den Echtbetrieb gelten DSGVO/DSG – biometrische Daten sind besonders schützenswert.
          </p>
        </div>

        <FaceSearch onResult={setResult} onReset={() => setResult(null)} hasResult={!!result} />

        {result ? (
          <Dashboard key={result.caseId + result.generatedAt} data={result} />
        ) : (
          <div className="panel grid-bg flex flex-col items-center justify-center gap-2 py-16 text-center">
            <Radar className="h-10 w-10 text-ink-600" />
            <p className="text-sm text-slate-400">Noch keine Suche durchgeführt.</p>
            <p className="text-xs text-slate-600">Bild hochladen, URL einfügen oder das Demo-Subjekt laden.</p>
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-7xl px-5 pb-8 font-mono text-[10px] text-slate-600">
        SOCIALINTEL v0.1 · frontend prototype · data source: mockData.js
      </footer>
    </div>
  );
}
