# Social Intelligence Dashboard

Frontend-Prototyp für Reverse-Image-Search und Identity Resolution (React + Vite + Tailwind v4 + Recharts + Lucide).
Im Standardmodus ist **alles simuliert**: Treffer, Profile und Verknüpfungen sind fiktive, deterministisch erzeugte Mock-Daten.

## Schnellstart

```bash
cd social-intel-dashboard
npm install
npm run dev          # http://localhost:5173
npm run build        # Production-Build nach dist/
npm run preview      # Build lokal testen
```

Voraussetzung: Node.js ≥ 18.

**Demo:** Unter dem Upload-Feld gibt es drei Szenarien. *Treffer*: Person auf mehreren Plattformen. *Nur ähnlich*: „No exact match, but N similar faces found“. *Kein Treffer*: keine Übereinstimmung.
Hochgeladene Bilder werden nur lokal im Browser verarbeitet. Gleiches Bild ergibt immer dasselbe Ergebnis.

## Funktionen

- **Face Search**: Upload (Drag & Drop) oder URL, Abfrage von Zweck und Berechtigung, Radar-Animation, Fortschritt in Prozent, Status pro Quelle (Google Lens / Yandex / TinEye), Engine-Log, Scan abbrechen.
- **Smart Search Simulation**: Jede Quelle findet nur, was ihre Methode finden kann. TinEye findet exakte Bildkopien, Yandex Gesichtsähnlichkeit, Lens visuelle Ähnlichkeit. Treffer aus mehreren Quellen werden pro Profil zusammengeführt. Gelegentlich wird ein Ausfall einer Quelle simuliert (429/504), dann ist das Ergebnis als unvollständig markiert.
- **Identity Resolution**: Confidence Score = Face 50 % + Username-Muster 20 % + Bio 15 % + Standort 15 %.
- **Network Graph**: Force-Layout. Zoom per Mausrad oder Buttons, Verschieben per Ziehen, Tooltip sofort beim Hover. Klick auf einen Knoten öffnet die Detailansicht und scrollt dorthin. Auf Mobilgeräten (< 768 px) wird automatisch eine Listenansicht gezeigt.
- **Filter**: Plattform, Quelle, minimale Confidence und Freitext. Die Filter wirken auf Liste, Treffer, Graph, Chart und Timeline.
- **History**: Die letzten 5 Scans mit Datum, Thumbnail und Status, gespeichert in `localStorage` und wieder öffenbar.
- **Export**: Fallbericht als JSON.

## Architektur

```
src/
├── App.jsx                    # ScanProvider + Layout
├── context/ScanContext.jsx    # Zentraler State (useReducer): Scan, Ergebnis, Auswahl, History
├── services/searchService.js  # smartFaceSearch() (Mock) + realFaceSearch() (API) · USE_MOCK
├── data/mockData.js           # Seeded Generator, Scoring-Funktionen
└── components/
    ├── FaceSearch.jsx         # Eingabe & Scan-Visualisierung
    ├── Dashboard.jsx          # Tabs (Ergebnisse / History), Filter, Detailansicht, Charts
    ├── GraphView.jsx          # Interaktiver SVG-Graph + Listen-Fallback
    └── ui.jsx                 # Gemeinsame UI-Bausteine
```

Ein neuer Scan bricht einen laufenden Scan per `AbortController` ab und ersetzt das alte Ergebnis vollständig.

## Echte API anbinden

1. **Backend bereitstellen.** API-Schlüssel gehören nie ins Frontend. Das Backend nimmt `POST /search` (multipart: `image` oder `url` sowie `purpose`) entgegen, fragt die Anbieter ab und liefert ein `SearchResult` im selben Format wie `smartFaceSearch()`:

   ```jsonc
   {
     "status": "match | similar_only | no_match",
     "message": "No exact match, but 3 similar faces found",
     "engines": [{ "source": "tineye", "status": "ok", "hitCount": 2, "latencyMs": 812, "message": "2 Treffer" }],
     "hits": [{ "id": "…", "source": "tineye", "confidence": 0.98, "matchedProfile": "@username",
                "platform": "instagram", "profileId": "…", "matchType": "exact" }],
     "profiles": [/* siehe mockData.js → generateProfile, plus "sources": [...] */],
     "links": [{ "source": "…", "target": "…", "type": "username-reuse", "label": "…" }],
     "persona": { "displayName": "…" }, "timeline": [], "stats": { "totalMatches": 0, "strongIdentities": 0 },
     "caseId": "…", "generatedAt": "ISO-Datum"
   }
   ```

2. **Schalter umlegen**: entweder per Umgebungsvariable (`.env.example` → `.env`):
   ```
   VITE_USE_MOCK=false
   VITE_API_BASE=https://dein-backend.example/api
   ```
   oder direkt in `src/services/searchService.js` die Zeile `export const USE_MOCK = …` durch `export const USE_MOCK = false;` ersetzen.

3. **Hinweise zu den Anbietern:**
   - **TinEye** hat eine kommerzielle API, die exakte und bearbeitete Bildkopien findet, aber *keine* Gesichtssuche macht. Treffer eignen sich für `matchType: "exact"`.
   - **Google Lens** und **Yandex Images** haben keine offiziellen öffentlichen APIs für diese Art der Suche. Scraping verstößt in der Regel gegen deren Nutzungsbedingungen.
   - **Biometrische Daten** (Face-Embeddings) sind nach Art. 9 DSGVO bzw. Art. 5 DSG besonders schützenswert. Der Echtbetrieb braucht eine Rechtsgrundlage, Zweckbindung, Protokollierung (`purpose` wird deshalb mitgesendet) und Löschfristen.

## Deployment

`npm run build` erzeugt eine statische App in `dist/`, die auf jedem Static-Host läuft (Netlify, Vercel, nginx, S3). Bei echtem Backend muss `VITE_API_BASE` **zur Build-Zeit** gesetzt sein. Andernfalls `/api` per Reverse Proxy auf das Backend leiten.
