/**
 * Mock Data Generator – "Digital Footprint"
 *
 * Alle Daten sind FIKTIV und werden deterministisch aus einem Seed erzeugt
 * (gleiches Bild / gleiche URL => gleiches Ergebnis). Später kann
 * `services/searchService.js` diese Funktionen durch echte API-Calls ersetzen;
 * die Datenstruktur (Footprint-Objekt) bleibt dabei identisch.
 */

// ---------------------------------------------------------------------------
// Plattform-Definitionen
// ---------------------------------------------------------------------------
export const PLATFORMS = {
  instagram: { label: 'Instagram', color: '#e1306c', domain: 'instagram.com' },
  tiktok: { label: 'TikTok', color: '#25f4ee', domain: 'tiktok.com' },
  reddit: { label: 'Reddit', color: '#ff4500', domain: 'reddit.com/user' },
  twitch: { label: 'Twitch', color: '#9146ff', domain: 'twitch.tv' },
  x: { label: 'X / Twitter', color: '#e2e8f0', domain: 'x.com' },
  github: { label: 'GitHub', color: '#a3e635', domain: 'github.com' },
  linkedin: { label: 'LinkedIn', color: '#0a66c2', domain: 'linkedin.com/in' },
  youtube: { label: 'YouTube', color: '#ff0000', domain: 'youtube.com/@' },
};

export const SEARCH_ENGINES = [
  { id: 'reverse', label: 'Reverse Image Index', description: 'Exakte & beschnittene Bildkopien' },
  { id: 'face', label: 'Face Embedding Match', description: 'Ähnliche Gesichter (Vektor-Distanz)' },
  { id: 'lens', label: 'Visual Similarity', description: 'Szenen-, Objekt- & Hintergrundabgleich' },
];

// Gewichtung der Identity Resolution Engine
export const SCORE_WEIGHTS = {
  face: 0.5,
  username: 0.2,
  bio: 0.15,
  location: 0.15,
};

// ---------------------------------------------------------------------------
// Deterministischer Zufall
// ---------------------------------------------------------------------------
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => Math.floor(next() * (max - min + 1)) + min,
    float: (min, max) => next() * (max - min) + min,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    shuffle: (arr) => {
      const a2 = [...arr];
      for (let i = a2.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a2[i], a2[j]] = [a2[j], a2[i]];
      }
      return a2;
    },
    chance: (p) => next() < p,
  };
}

// ---------------------------------------------------------------------------
// Wortlisten (fiktiv)
// ---------------------------------------------------------------------------
const FIRST_NAMES = ['Alex', 'Jamie', 'Robin', 'Sascha', 'Kim', 'Luca', 'Noah', 'Mika', 'Jona', 'Elia', 'Toni', 'Charlie'];
const LAST_NAMES = ['Brenner', 'Vogt', 'Keller', 'Hartmann', 'Lindqvist', 'Moreau', 'Novak', 'Sommer', 'Frey', 'Albrecht'];
const CITIES = [
  { city: 'Zürich', country: 'CH', lat: 47.37, lon: 8.54 },
  { city: 'Berlin', country: 'DE', lat: 52.52, lon: 13.4 },
  { city: 'Wien', country: 'AT', lat: 48.21, lon: 16.37 },
  { city: 'München', country: 'DE', lat: 48.14, lon: 11.58 },
  { city: 'Hamburg', country: 'DE', lat: 53.55, lon: 9.99 },
  { city: 'Basel', country: 'CH', lat: 47.56, lon: 7.59 },
  { city: 'Köln', country: 'DE', lat: 50.94, lon: 6.96 },
];
const INTERESTS = ['dev', 'coffee', 'gaming', 'photography', 'travel', 'music', 'fitness', 'design', 'crypto', 'hiking', 'streaming', 'retro', 'synthwave', 'climbing', 'ai', 'cooking'];
const ROLES = ['Frontend Dev', 'UX Designer', 'Student', 'Data Analyst', 'Content Creator', 'Barista', 'Sound Engineer', 'Product Manager'];
const HANDLE_SUFFIXES = ['', '_', '.', '_dev', 'x', '_official', '93', '01', '_tv', '.jpg', 'irl', '_live'];
const BIO_TEMPLATES = [
  (p) => `${p.role} @ ${p.location.city} · ${p.interests[0]} & ${p.interests[1]} · ☕`,
  (p) => `${p.interests[0]} | ${p.interests[1]} | ${p.interests[2]} — ${p.location.city} based`,
  (p) => `just a ${p.role.toLowerCase()} who loves ${p.interests[0]}. ${p.location.country}`,
  (p) => `${p.interests[2]} nerd. ${p.role}. opinions are my own.`,
  (p) => `📍${p.location.city} · ${p.interests[1]} · links below`,
];

// ---------------------------------------------------------------------------
// Ähnlichkeitsfunktionen (Identity Resolution Engine)
// ---------------------------------------------------------------------------
export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

const normalizeHandle = (h) => h.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Username-Muster: normalisierte Levenshtein-Ähnlichkeit + Bonus für gemeinsamen Präfix */
export function usernameSimilarity(handle, baseHandle) {
  const a = normalizeHandle(handle);
  const b = normalizeHandle(baseHandle);
  if (!a || !b) return 0;
  const dist = levenshtein(a, b);
  const ratio = 1 - dist / Math.max(a.length, b.length);
  const prefixBonus = a.startsWith(b.slice(0, 4)) ? 0.1 : 0;
  return Math.max(0, Math.min(1, ratio + prefixBonus));
}

const tokenize = (text) =>
  new Set(
    text
      .toLowerCase()
      .replace(/[^a-zäöüß0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2)
  );

/** Bio-Text: Jaccard-Ähnlichkeit der Tokens gegen das Interessen-Profil */
export function bioSimilarity(bio, persona) {
  const a = tokenize(bio);
  const b = tokenize([...persona.interests, persona.role, persona.location.city].join(' '));
  const inter = [...a].filter((t) => b.has(t)).length;
  const union = new Set([...a, ...b]).size;
  return union ? Math.min(1, (inter / union) * 2.2) : 0;
}

/** Standort: Haversine-Distanz, 0 km => 1.0, >= 800 km => 0 */
export function locationSimilarity(loc, personaLoc) {
  if (!loc) return 0.2; // unbekannter Standort => schwaches Signal
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(loc.lat - personaLoc.lat);
  const dLon = toRad(loc.lon - personaLoc.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(loc.lat)) * Math.cos(toRad(personaLoc.lat)) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(h));
  return Math.max(0, 1 - km / 800);
}

/** Gewichteter Confidence Score (0–100) inkl. Aufschlüsselung */
export function scoreProfile(profile, persona) {
  const breakdown = {
    face: profile.signals.faceSimilarity,
    username: usernameSimilarity(profile.handle, persona.baseHandle),
    bio: bioSimilarity(profile.bio, persona),
    location: locationSimilarity(profile.location, persona.location),
  };
  const total = Object.entries(SCORE_WEIGHTS).reduce((sum, [k, w]) => sum + breakdown[k] * w, 0);
  const dominant = Object.entries(breakdown)
    .map(([k, v]) => [k, v * SCORE_WEIGHTS[k]])
    .sort((x, y) => y[1] - x[1])[0][0];
  return { total: Math.round(total * 100), breakdown, dominant };
}

export const SIGNAL_LABELS = {
  face: 'Facial Features',
  username: 'Username Pattern',
  bio: 'Bio Text',
  location: 'Location',
};

export function confidenceTier(score) {
  if (score >= 85) return { label: 'Sehr hoch', color: '#39ff9f' };
  if (score >= 70) return { label: 'Hoch', color: '#22d3ee' };
  if (score >= 50) return { label: 'Mittel', color: '#facc15' };
  return { label: 'Niedrig', color: '#f87171' };
}

// ---------------------------------------------------------------------------
// Generatoren
// ---------------------------------------------------------------------------
function generatePersona(rng) {
  const first = rng.pick(FIRST_NAMES);
  const last = rng.pick(LAST_NAMES);
  const interests = rng.shuffle(INTERESTS).slice(0, 4);
  const baseHandle = rng.pick([
    `${first}_${interests[0]}`,
    `${first}${last.slice(0, 3)}`,
    `${first}.${last}`,
    `${interests[0]}${first}`,
  ]).toLowerCase();
  return {
    id: 'subject',
    displayName: `${first} ${last.charAt(0)}.`,
    baseHandle,
    role: rng.pick(ROLES),
    location: rng.pick(CITIES),
    interests,
    hue: rng.int(160, 280),
  };
}

function mutateHandle(rng, base, strength) {
  if (strength === 0) return base + rng.pick(HANDLE_SUFFIXES.slice(0, 4));
  if (strength === 1) return base.replace(/[._]/g, rng.pick(['', '_', '.'])) + rng.pick(HANDLE_SUFFIXES);
  // stark abweichend (vermutlich anderes Konto / Ähnliches Gesicht)
  return rng.pick(FIRST_NAMES).toLowerCase() + rng.pick(['_', '.', '']) + rng.pick(INTERESTS) + rng.int(1, 99);
}

function generateProfile(rng, persona, platformKey, index, isLikelySame) {
  const strength = isLikelySame ? (rng.chance(0.6) ? 0 : 1) : 2;
  const handle = mutateHandle(rng, persona.baseHandle, strength);
  const location = isLikelySame
    ? rng.chance(0.75) ? persona.location : rng.chance(0.5) ? rng.pick(CITIES) : null
    : rng.chance(0.4) ? rng.pick(CITIES) : null;
  const bioPersona = isLikelySame
    ? persona
    : { ...persona, interests: rng.shuffle(INTERESTS).slice(0, 4), role: rng.pick(ROLES), location: location || rng.pick(CITIES) };
  const bio = rng.pick(BIO_TEMPLATES)(bioPersona);
  const faceSimilarity = isLikelySame ? rng.float(0.86, 0.99) : rng.float(0.55, 0.8);

  const followers = Math.round(Math.pow(10, rng.float(1.8, 4.6)));
  const created = new Date(2026, 11, 1);
  created.setDate(created.getDate() - rng.int(120, 3600));

  const profile = {
    id: `${platformKey}-${index}`,
    platform: platformKey,
    handle,
    displayName: isLikelySame ? persona.displayName : `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES).charAt(0)}.`,
    url: `https://${PLATFORMS[platformKey].domain}/${handle}`,
    bio,
    location,
    followers,
    following: Math.round(followers * rng.float(0.1, 1.4)),
    posts: rng.int(4, 1800),
    createdAt: created.toISOString().slice(0, 10),
    lastActive: `${rng.int(1, 47)}h`,
    verified: rng.chance(0.08),
    avatarHue: isLikelySame ? persona.hue + rng.int(-10, 10) : rng.int(0, 360),
    signals: {
      faceSimilarity,
      imageReuse: isLikelySame && rng.chance(0.5),
      exif: rng.chance(0.2) ? { device: rng.pick(['Pixel 8', 'iPhone 15', 'Galaxy S24', 'Sony A7 IV']) } : null,
    },
  };
  profile.score = scoreProfile(profile, persona);
  return profile;
}

function generateLinks(rng, profiles) {
  const LINK_TYPES = [
    { type: 'username-reuse', label: 'Gleiches Username-Muster' },
    { type: 'bio-link', label: 'Verlinkung in Bio' },
    { type: 'image-reuse', label: 'Identisches Profilbild' },
    { type: 'cross-post', label: 'Cross-Posting erkannt' },
    { type: 'shared-email-hash', label: 'Gleicher E-Mail-Hash (Breach-Daten)' },
  ];
  const strong = profiles.filter((p) => p.score.total >= 70);
  const links = [];
  for (let i = 0; i < strong.length; i++) {
    for (let j = i + 1; j < strong.length; j++) {
      const a = strong[i];
      const b = strong[j];
      let lt = null;
      if (a.signals.imageReuse && b.signals.imageReuse) lt = LINK_TYPES[2];
      else if (usernameSimilarity(a.handle, b.handle) > 0.8) lt = LINK_TYPES[0];
      else if (rng.chance(0.3)) lt = rng.pick([LINK_TYPES[1], LINK_TYPES[3], LINK_TYPES[4]]);
      if (lt) links.push({ source: a.id, target: b.id, ...lt, strength: rng.float(0.5, 1) });
    }
  }
  return links;
}

function generateVisualMatches(rng, profiles) {
  return profiles
    .map((p) => {
      const engine = p.signals.imageReuse ? 'reverse' : p.score.breakdown.face > 0.85 ? 'face' : rng.pick(['face', 'lens']);
      return {
        id: `vm-${p.id}`,
        profileId: p.id,
        platform: p.platform,
        engine,
        similarity: p.score.breakdown.face,
        cropped: rng.chance(0.3),
        resolution: rng.pick(['1080×1080', '720×1280', '640×640', '1920×1080', '320×320']),
        firstSeen: p.createdAt,
      };
    })
    .sort((a, b) => b.similarity - a.similarity);
}

function generateTimeline(rng, profiles) {
  const events = [];
  profiles
    .filter((p) => p.score.total >= 50)
    .forEach((p) => {
      events.push({ date: p.createdAt, platform: p.platform, label: `Konto @${p.handle} erstellt` });
      if (rng.chance(0.5)) {
        const d = new Date(p.createdAt);
        d.setDate(d.getDate() + rng.int(10, 400));
        events.push({ date: d.toISOString().slice(0, 10), platform: p.platform, label: 'Profilbild aktualisiert (Match)' });
      }
    });
  return events.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
}

/**
 * Hauptfunktion: erzeugt einen kompletten Digital Footprint.
 * @param {string} seedInput  z. B. Dateiname+Größe oder Bild-URL
 */
export function generateFootprint(seedInput = 'demo') {
  const seed = hashString(seedInput);
  const rng = createRng(seed);
  const persona = generatePersona(rng);

  const platformKeys = rng.shuffle(Object.keys(PLATFORMS));
  const profiles = [];
  // 5–7 Plattformen mit wahrscheinlich gleicher Person, Rest = "Similar faces"
  const sameCount = rng.int(5, 7);
  platformKeys.forEach((key, i) => {
    const isLikelySame = i < sameCount;
    profiles.push(generateProfile(rng, persona, key, 0, isLikelySame));
    if (rng.chance(0.35)) profiles.push(generateProfile(rng, persona, key, 1, false));
  });
  profiles.sort((a, b) => b.score.total - a.score.total);

  const links = generateLinks(rng, profiles);
  const visualMatches = generateVisualMatches(rng, profiles);
  const timeline = generateTimeline(rng, profiles);

  const byPlatform = Object.keys(PLATFORMS)
    .map((key) => ({
      platform: key,
      label: PLATFORMS[key].label,
      color: PLATFORMS[key].color,
      matches: visualMatches.filter((m) => m.platform === key).length,
      strong: profiles.filter((p) => p.platform === key && p.score.total >= 70).length,
    }))
    .filter((p) => p.matches > 0)
    .sort((a, b) => b.matches - a.matches);

  return {
    caseId: `SIQ-${seed.toString(16).toUpperCase().slice(0, 6)}`,
    generatedAt: new Date().toISOString(),
    persona,
    profiles,
    links,
    visualMatches,
    timeline,
    byPlatform,
    stats: {
      indexedImages: rng.int(1_200_000_000, 2_400_000_000),
      totalMatches: visualMatches.length,
      strongIdentities: profiles.filter((p) => p.score.total >= 70).length,
      platforms: byPlatform.length,
      avgConfidence: Math.round(profiles.reduce((s, p) => s + p.score.total, 0) / profiles.length),
    },
  };
}
