import { Radar, ShieldAlert, Activity, Database, Cpu } from 'lucide-react';
import { ScanProvider, useScan } from './context/ScanContext.jsx';
import { USE_MOCK } from './services/searchService.js';
import FaceSearch from './components/FaceSearch.jsx';
import Dashboard from './components/Dashboard.jsx';

function Header() {
  const { status } = useScan();
  const scanning = status === 'scanning';
  return (
    <header className="sticky top-0 z-30 border-b border-ink-600/60 bg-ink-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <div className={`relative rounded-xl border border-cyan-400/40 bg-cyan-400/10 p-2 ${scanning ? 'animate-pulse-ring' : ''}`}>
            <Radar className={`h-5 w-5 text-cyan-300 ${scanning ? 'animate-spin [animation-duration:2.5s]' : ''}`} />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full bg-neon" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-wide text-white">SOCIAL<span className="text-cyan-400">INTEL</span></div>
            <div className="font-mono text-[10px] text-slate-500">Reverse Image & Identity Resolution</div>
          </div>
        </div>
        <div className="hidden items-center gap-5 font-mono text-[11px] text-slate-400 md:flex">
          <span className="flex items-center gap-1.5">
            <Activity className={`h-3.5 w-3.5 ${scanning ? 'animate-pulse text-cyan-300' : 'text-neon'}`} />
            {scanning ? 'Scan läuft…' : 'Engine bereit'}
          </span>
          <span className="flex items-center gap-1.5"><Database className="h-3.5 w-3.5 text-cyan-400" /> Lens · Yandex · TinEye</span>
          <span className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-violet-400" /> Mode: {USE_MOCK ? 'SIMULATION' : 'LIVE API'}
          </span>
        </div>
      </div>
    </header>
  );
}

function Shell() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-5">
        {USE_MOCK && (
          <div className="animate-fade-up flex items-start gap-3 rounded-xl border border-amber-400/30 bg-amber-400/5 px-4 py-3 text-xs leading-relaxed text-amber-200/90">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <p>
              <b>Simulationsmodus:</b> Treffer, Profile und Verknüpfungen werden lokal aus fiktiven Mock-Daten erzeugt. Es werden keine Bilder
              hochgeladen und keine echten Personen gesucht. Für den Echtbetrieb gelten DSGVO/DSG – biometrische Daten sind besonders schützenswert.
            </p>
          </div>
        )}
        <FaceSearch />
        <Dashboard />
      </main>
      <footer className="mx-auto max-w-7xl px-5 pb-8 font-mono text-[10px] text-slate-600">
        SOCIALINTEL v0.2 · frontend prototype · {USE_MOCK ? 'data source: mockData.js' : 'data source: backend API'}
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ScanProvider>
      <Shell />
    </ScanProvider>
  );
}
