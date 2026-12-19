/**
 * Search Service – Abstraktionsschicht zwischen UI und Backend.
 *
 *   USE_MOCK = true  → `smartFaceSearch` simuliert drei externe Quellen
 *                      (Google Lens, Yandex, TinEye) mit fiktiven Daten.
 *   USE_MOCK = false → Anfrage geht an das eigene Backend
 *                      (`POST ${API_BASE}/search`), das die Engines anspricht.
 *
 * API-Schlüssel gehören NIE ins Frontend – das Backend kapselt sie.
 * Beide Modi liefern dasselbe `SearchResult`-Objekt (siehe unten).
 */
import { createRng, generateFootprint, hashString, PLATFORMS } from '../data/mockData.js';

export const USE_MOCK = (import.meta.env?.VITE_USE_MOCK ?? 'true') !== 'false';
const API_BASE = import.meta.env?.VITE_API_BASE || '/api';

/**
 * @typedef {Object} EngineHit
 * @property {string} id
 * @property {'google_lens'|'yandex'|'tineye'} source
 * @property {number} confidence        0..1
 * @property {string} matchedProfile    z. B. '@alex_dev'
 * @property {string} platform          Schlüssel aus PLATFORMS
 * @property {string} profileId
 * @property {'exact'|'face'|'visual'} matchType
 * @property {boolean} cropped
 * @property {string} resolution
 *
 * @typedef {Object} EngineReport
 * @property {string} source
 * @property {'ok'|'empty'|'error'} status
 * @property {string} message
 * @property {number} latencyMs
 * @property {number} hitCount
 *
 * @typedef {Object} SearchResult
 * @property {'match'|'similar_only'|'no_match'} status
 * @property {string} message           Zusammenfassung für die UI
 * @property {EngineReport[]} engines
 * @property {EngineHit[]} hits
 * ...plus alle Felder des Footprints (persona, profiles, links, timeline, stats)
 */

// ---------------------------------------------------------------------------
// Engines (simuliert)
// ---------------------------------------------------------------------------
export const ENGINES = {
  google_lens: { label: 'Google Lens', short: 'Lens', color: '#4f8bf9', method: 'Visuelle Ähnlichkeit (Szene, Objekte)' },
  yandex: { label: 'Yandex Images', short: 'Yandex', color: '#fc3f1d', method: 'Gesichtsähnlichkeit' },
  tineye: { label: 'TinEye', short: 'TinEye', color: '#39ff9f', method: 'Exakte Bildkopien (Fingerprint)' },
};

export const MATCH_TYPE_LABELS = {
  exact: 'Exakte Kopie',
  face: 'Gesichtsmerkmale',
  visual: 'Visuell ähnlich',
};

export const SCAN_STAGES = [
  { id: 'upload', label: 'Bild normalisieren & Hash berechnen', duration: 600 },
  { id: 'detect', label: 'Gesichtserkennung & Landmarks', duration: 900 },
  { id: 'embed', label: 'Face-Embedding berechnen (512-D)', duration: 700 },
  { id: 'engines', label: 'Externe Quellen abfragen (Lens · Yandex · TinEye)', duration: 2400 },
  { id: 'resolve', label: 'Treffer korrelieren & Confidence Scoring', duration: 1000 },
  { id: 'graph', label: 'Netzwerk-Graph aufbauen', duration: 500 },
];

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });

/** Szenario aus Seed ableiten; Demo-URLs erzwingen ein Szenario. */
function pickScenario(seedKey, rng) {
  if (seedKey.startsWith('demo://match')) return 'match';
  if (seedKey.startsWith('demo://similar')) return 'similar';
  if (seedKey.startsWith('demo://none')) return 'none';
  const r = rng.next();
  return r < 0.7 ? 'match' : r < 0.9 ? 'similar' : 'none';
}

/**
 * Jede Engine "sieht" nur das, was ihre Methode finden kann:
 *  - TinEye: nur Profile, die dasselbe Bild wiederverwenden (exakte Kopien)
 *  - Yandex: Gesichtsähnlichkeit über einem Schwellwert
 *  - Lens:   visuelle Ähnlichkeit, etwas unschärfer, findet weniger
 */
function simulateEngine(source, profiles, rng) {
  const hits = [];
  const add = (p, confidence, matchType) =>
    hits.push({
      id: `${source}-${p.id}`,
      source,
      confidence: Math.min(0.999, Math.max(0, confidence)),
      matchedProfile: `@${p.handle}`,
      platform: p.platform,
      profileId: p.id,
      matchType,
      cropped: rng.chance(0.3),
      resolution: rng.pick(['1080×1080', '720×1280', '640×640', '1920×1080', '320×320']),
      firstSeen: p.createdAt,
    });

  profiles.forEach((p) => {
    const face = p.signals.faceSimilarity;
    if (source === 'tineye' && p.signals.imageReuse) add(p, rng.float(0.97, 0.995), 'exact');
    if (source === 'yandex' && face > 0.6 && rng.chance(0.9)) add(p, face + rng.float(-0.02, 0.02), 'face');
    if (source === 'google_lens' && face > 0.7 && rng.chance(0.6)) add(p, face * rng.float(0.85, 0.97), 'visual');
  });
  return hits.sort((a, b) => b.confidence - a.confidence);
}

function buildEngineReport(source, hits, rng, forceOk) {
  const latencyMs = rng.int(380, 2600);
  // Simulierte Störungen: Rate-Limit / Timeout (nie im erzwungenen Demo-Modus)
  if (!forceOk && rng.chance(0.12)) {
    const err = rng.pick([
      { code: 429, message: 'Rate limit erreicht (429) – Quelle übersprungen' },
      { code: 504, message: 'Timeout nach 8 s – Quelle übersprungen' },
    ]);
    return { report: { source, status: 'error', latencyMs, hitCount: 0, ...err }, hits: [] };
  }
  if (!hits.length) {
    return { report: { source, status: 'empty', latencyMs, hitCount: 0, message: 'Keine Treffer' }, hits };
  }
  return {
    report: { source, status: 'ok', latencyMs, hitCount: hits.length, message: `${hits.length} Treffer` },
    hits,
  };
}

/** Footprint + Engine-Treffer → einheitliches SearchResult */
function assembleResult(footprint, engines, hits) {
  const { profiles } = footprint;

  // Korrelation: welche Engines haben ein Profil bestätigt?
  const corroboration = {};
  hits.forEach((h) => {
    corroboration[h.profileId] ??= new Set();
    corroboration[h.profileId].add(h.source);
  });
  const enriched = profiles
    .filter((p) => corroboration[p.id] || p.score.total >= 50)
    .map((p) => ({ ...p, sources: [...(corroboration[p.id] || [])] }));
  const ids = new Set(enriched.map((p) => p.id));
  const links = footprint.links.filter((l) => ids.has(l.source) && ids.has(l.target));

  const strong = enriched.filter((p) => p.score.total >= 70);
  const status = strong.length ? 'match' : hits.length || enriched.length ? 'similar_only' : 'no_match';
  const similarCount = enriched.length - strong.length;
  const failed = engines.filter((e) => e.status === 'error').length;

  const message =
    status === 'match'
      ? `${strong.length} Identitäten aufgelöst · ${hits.length} Bildtreffer`
      : status === 'similar_only'
        ? `No exact match, but ${similarCount} similar ${similarCount === 1 ? 'face' : 'faces'} found`
        : 'Keine Treffer in den abgefragten Quellen';

  const byPlatform = Object.keys(PLATFORMS)
    .map((key) => ({
      platform: key,
      label: PLATFORMS[key].label,
      color: PLATFORMS[key].color,
      matches: hits.filter((h) => h.platform === key).length,
      strong: strong.filter((p) => p.platform === key).length,
    }))
    .filter((p) => p.matches > 0)
    .sort((a, b) => b.matches - a.matches);

  return {
    ...footprint,
    profiles: enriched,
    links,
    status,
    message,
    warning: failed ? `${failed} von ${engines.length} Quellen nicht erreichbar – Ergebnis evtl. unvollständig` : null,
    engines,
    hits,
    byPlatform,
    stats: {
      indexedImages: footprint.indexedImages,
      totalMatches: hits.length,
      strongIdentities: strong.length,
      similarFaces: similarCount,
      platforms: byPlatform.length,
      avgConfidence: enriched.length ? Math.round(enriched.reduce((s, p) => s + p.score.total, 0) / enriched.length) : 0,
    },
  };
}

// ---------------------------------------------------------------------------
// Öffentliche API
// ---------------------------------------------------------------------------

/**
 * Simulierte Multi-Engine-Gesichtssuche.
 * @param {string} imageUrl  Bild-URL, Object-URL oder demo://<szenario>
 * @param {{ seedKey?: string, onProgress?: Function, signal?: AbortSignal }} opts
 * @returns {Promise<SearchResult>}
 */
export async function smartFaceSearch(imageUrl, { seedKey, onProgress, signal } = {}) {
  const key = seedKey || imageUrl || 'demo';
  const rng = createRng(hashString(`engines:${key}`));
  const scenario = pickScenario(key, rng);
  const footprint = generateFootprint(key, { scenario });
  const isDemo = key.startsWith('demo://');

  const total = SCAN_STAGES.reduce((s, st) => s + st.duration, 0);
  let elapsed = 0;
  const tick = async (stage, ms, log, extra) => {
    await sleep(ms, signal);
    elapsed += ms;
    onProgress?.({ progress: Math.min(99, (elapsed / total) * 100), stage, log, ...extra });
  };

  // 1–3: lokale Vorverarbeitung
  await tick('upload', 300, 'normalize → 1024×1024 RGB · pHash 0x' + key.length.toString(16).padStart(4, '0') + 'a3f9');
  await tick('upload', 300, 'EXIF entfernt (nicht an Quellen übermittelt)');
  await tick('detect', 450, scenario === 'none' ? 'faces detected: 1 · quality 0.62 (low)' : 'faces detected: 1 · quality 0.91');
  await tick('detect', 450, 'pose: yaw −4.2° pitch 1.8°');
  await tick('embed', 700, 'L2-normalized embedding ready');

  // 4: Engines parallel "abfragen" – jede meldet sich einzeln zurück
  const engineIds = Object.keys(ENGINES);
  engineIds.forEach((src) => onProgress?.({ progress: (elapsed / total) * 100, stage: 'engines', engine: { source: src, status: 'running' } }));
  const results = engineIds.map((src) => ({ src, ...buildEngineReport(src, simulateEngine(src, footprint.profiles, rng), rng, isDemo) }));
  const order = [...results].sort((a, b) => a.report.latencyMs - b.report.latencyMs);
  const stageBudget = SCAN_STAGES.find((s) => s.id === 'engines').duration;
  for (const r of order) {
    await tick('engines', stageBudget / order.length, `[${ENGINES[r.src].short}] ${r.report.message} · ${r.report.latencyMs} ms`, {
      engine: r.report,
    });
  }

  // 5–6: Korrelation
  const hits = results.flatMap((r) => r.hits);
  await tick('resolve', 500, `${hits.length} Rohtreffer · Dedupe & Clustering`);
  await tick('resolve', 500, 'weights: face .50 · user .20 · bio .15 · loc .15');
  await tick('graph', 500, 'graph: nodes & edges berechnet');

  const result = assembleResult(footprint, results.map((r) => r.report), hits);
  onProgress?.({ progress: 100, stage: 'done', log: `> ${result.message}` });
  return result;
}

/** Echte Anbindung (Backend-Proxy). Erwartet dasselbe SearchResult-Format. */
async function realFaceSearch({ file, imageUrl, purpose }, { onProgress, signal } = {}) {
  const body = new FormData();
  if (file) body.append('image', file);
  if (imageUrl) body.append('url', imageUrl);
  body.append('purpose', purpose); // Zweckbindung serverseitig protokollieren
  onProgress?.({ progress: 10, stage: 'upload', log: `POST ${API_BASE}/search` });
  const res = await fetch(`${API_BASE}/search`, { method: 'POST', body, signal });
  if (!res.ok) throw new Error(`API-Fehler ${res.status}: ${await res.text().catch(() => '')}`);
  const data = await res.json();
  onProgress?.({ progress: 100, stage: 'done', log: `> ${data.message ?? 'fertig'}` });
  return data;
}

/**
 * Einstiegspunkt für die UI.
 * @param {{ file?: File, imageUrl?: string, seedKey?: string, purpose: string }} input
 */
export function runSearch(input, opts) {
  return USE_MOCK
    ? smartFaceSearch(input.imageUrl, { seedKey: input.seedKey, ...opts })
    : realFaceSearch(input, opts);
}
