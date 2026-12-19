/**
 * Search Service – Abstraktionsschicht zwischen UI und Backend.
 *
 * Aktuell: Simulation mit Mock-Daten.
 * Später: `USE_MOCK = false` setzen und `realSearch` an eine echte API
 * anbinden. Die UI erwartet nur:
 *   - onProgress({ progress: 0..100, stage, log })
 *   - Promise<Footprint> (siehe data/mockData.js)
 */
import { generateFootprint } from '../data/mockData.js';

const USE_MOCK = true;
const API_BASE = import.meta.env?.VITE_API_BASE || '/api';

export const SCAN_STAGES = [
  { id: 'upload', label: 'Bild wird vorbereitet', duration: 700 },
  { id: 'detect', label: 'Gesichtserkennung & Landmarks (68 Punkte)', duration: 1100 },
  { id: 'embed', label: 'Face-Embedding berechnen (512-D Vektor)', duration: 900 },
  { id: 'reverse', label: 'Reverse Image Index durchsuchen', duration: 1500 },
  { id: 'social', label: 'Social-Plattformen abgleichen', duration: 1600 },
  { id: 'resolve', label: 'Identity Resolution & Confidence Scoring', duration: 1000 },
  { id: 'graph', label: 'Netzwerk-Graph aufbauen', duration: 600 },
];

const LOG_LINES = {
  upload: ['normalize: 1024×1024 RGB', 'strip EXIF → stored separately'],
  detect: ['faces detected: 1', 'pose: yaw −4.2° pitch 1.8°', 'quality score: 0.91'],
  embed: ['model: arcface-r100 (simulated)', 'L2-normalized vector ready'],
  reverse: ['shards queried: 128/128', 'pHash candidates: 2.341', 'dedupe → 37 unique'],
  social: ['instagram ✓  tiktok ✓  reddit ✓', 'twitch ✓  x ✓  github ✓  linkedin ✓  youtube ✓'],
  resolve: ['weights: face .50 · user .20 · bio .15 · loc .15', 'clustering identities…'],
  graph: ['edges computed', 'layout: force-directed'],
};

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

async function mockSearch({ file, url }, onProgress, signal) {
  const seed = file ? `${file.name}:${file.size}:${file.lastModified}` : url || 'demo';
  const total = SCAN_STAGES.reduce((s, st) => s + st.duration, 0);
  let elapsed = 0;

  for (const stage of SCAN_STAGES) {
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      await sleep(stage.duration / steps, signal);
      elapsed += stage.duration / steps;
      const lines = LOG_LINES[stage.id];
      const log = i % Math.ceil(steps / lines.length) === 0 ? lines[Math.floor(i / Math.ceil(steps / lines.length))] : null;
      onProgress?.({ progress: Math.min(100, (elapsed / total) * 100), stage: stage.id, log });
    }
  }
  return generateFootprint(seed);
}

async function realSearch({ file, url }, onProgress, signal) {
  const body = new FormData();
  if (file) body.append('image', file);
  if (url) body.append('url', url);
  onProgress?.({ progress: 5, stage: 'upload', log: 'POST /search' });
  const res = await fetch(`${API_BASE}/search`, { method: 'POST', body, signal });
  if (!res.ok) throw new Error(`API error ${res.status}`);
  onProgress?.({ progress: 100, stage: 'graph', log: 'done' });
  return res.json();
}

export function runSearch(input, onProgress, signal) {
  return USE_MOCK ? mockSearch(input, onProgress, signal) : realSearch(input, onProgress, signal);
}
