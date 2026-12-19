# Social Intelligence Dashboard (Frontend-Prototyp)

Reverse-Image-Search & Identity-Resolution-Oberfläche. **Reine Simulation** – alle Treffer sind fiktive Mock-Daten.

```bash
npm install
npm run dev
```

## Struktur
| Datei | Inhalt |
|---|---|
| `src/App.jsx` | App-Shell, Header, Simulationshinweis |
| `src/components/FaceSearch.jsx` | Upload / URL, Zweck-Abfrage, Scan-Animation, Fortschritt, Engine-Log |
| `src/components/Dashboard.jsx` | KPIs, Identity Resolution, Profil-Analyse (Radar), Visual Matches, Charts, Timeline, JSON-Export |
| `src/components/GraphView.jsx` | SVG-Netzwerkgraph mit eigenem Force-Layout, Hover-Highlight, Confidence-Filter |
| `src/components/ui.jsx` | Badges, Avatare, Score-Balken, Karten |
| `src/data/mockData.js` | Seeded Mock-Generator + Scoring (Face 50 %, Username 20 %, Bio 15 %, Standort 15 %) |
| `src/services/searchService.js` | API-Schicht: `USE_MOCK = false` → `POST {VITE_API_BASE}/search` |

Gleiches Bild → gleiches Ergebnis (Seed = Dateiname + Größe bzw. URL).
