/**
 * Zentraler App-State: Scan-Lebenszyklus, aktuelles Ergebnis,
 * ausgewähltes Profil und Scan-History (letzte 5, in localStorage).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { runSearch, ENGINES } from '../services/searchService.js';

const HISTORY_KEY = 'socialintel.history.v1';
const HISTORY_LIMIT = 5;

const ScanContext = createContext(null);

const initialEngines = () =>
  Object.fromEntries(Object.keys(ENGINES).map((k) => [k, { source: k, status: 'idle' }]));

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

const initialState = {
  status: 'idle', // idle | scanning | done | error
  progress: 0,
  stage: null,
  logs: [],
  engines: initialEngines(),
  error: null,
  query: null, // { label, preview, purpose }
  result: null,
  selectedId: null,
  revealTick: 0, // erhöht sich, wenn die Detailansicht in den Viewport scrollen soll
  history: loadHistory(),
};

function reducer(state, action) {
  switch (action.type) {
    case 'START':
      // Neuer Scan ersetzt das alte Ergebnis vollständig
      return {
        ...state,
        status: 'scanning',
        progress: 0,
        stage: 'upload',
        logs: [`> case opened · purpose="${action.query.purpose}"`],
        engines: initialEngines(),
        error: null,
        query: action.query,
        result: null,
        selectedId: null,
      };
    case 'PROGRESS': {
      const { progress, stage, log, engine } = action.payload;
      return {
        ...state,
        progress: progress ?? state.progress,
        stage: stage ?? state.stage,
        logs: log ? [...state.logs, stage && stage !== 'done' ? `[${stage}] ${log}` : log] : state.logs,
        engines: engine ? { ...state.engines, [engine.source]: { ...state.engines[engine.source], ...engine } } : state.engines,
      };
    }
    case 'DONE':
      return {
        ...state,
        status: 'done',
        progress: 100,
        result: action.result,
        selectedId: action.result.profiles[0]?.id ?? null,
        history: action.history,
      };
    case 'ERROR':
      return { ...state, status: 'error', error: action.error, logs: [...state.logs, `! ${action.error}`] };
    case 'CANCEL':
      return { ...state, status: state.result ? 'done' : 'idle', logs: [...state.logs, '! abgebrochen'] };
    case 'RESET':
      return { ...initialState, history: state.history };
    case 'SELECT':
      return { ...state, selectedId: action.id, revealTick: action.reveal ? state.revealTick + 1 : state.revealTick };
    case 'RESTORE':
      return {
        ...state,
        status: 'done',
        progress: 100,
        stage: 'done',
        logs: [`> case ${action.entry.result.caseId} aus History geladen`],
        engines: Object.fromEntries(action.entry.result.engines.map((e) => [e.source, e])),
        error: null,
        query: { label: action.entry.label, preview: action.entry.thumb, purpose: action.entry.purpose },
        result: action.entry.result,
        selectedId: action.entry.result.profiles[0]?.id ?? null,
      };
    case 'SET_HISTORY':
      return { ...state, history: action.history };
    default:
      return state;
  }
}

/** Verkleinertes Thumbnail (data-URL) für die History erzeugen */
function makeThumbnail(src, size = 72) {
  return new Promise((resolve) => {
    if (!src || src.startsWith('demo://')) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        resolve(c.toDataURL('image/jpeg', 0.7));
      } catch {
        resolve(src.startsWith('blob:') ? null : src); // CORS-geschützt → Original-URL
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function ScanProvider({ children }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const abortRef = useRef(null);
  const historyRef = useRef(state.history);
  historyRef.current = state.history;

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
    } catch {
      /* Quota überschritten → History nur im Speicher */
    }
  }, [state.history]);

  useEffect(() => () => abortRef.current?.abort(), []);

  /**
   * @param {{ file?: File, imageUrl: string, seedKey: string, label: string, purpose: string }} input
   */
  const startScan = useCallback(async (input) => {
    abortRef.current?.abort(); // laufenden Scan abbrechen, falls vorhanden
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    dispatch({ type: 'START', query: { label: input.label, preview: input.imageUrl, purpose: input.purpose } });

    try {
      const [result, thumb] = await Promise.all([
        runSearch(input, { signal: ctrl.signal, onProgress: (payload) => dispatch({ type: 'PROGRESS', payload }) }),
        makeThumbnail(input.imageUrl),
      ]);
      if (ctrl.signal.aborted) return;
      const full = { ...result, purpose: input.purpose };
      const entry = {
        id: `${full.caseId}-${Date.now()}`,
        date: new Date().toISOString(),
        label: input.label,
        thumb,
        purpose: input.purpose,
        result: full,
      };
      const history = [entry, ...historyRef.current.filter((h) => h.result.caseId !== full.caseId)].slice(0, HISTORY_LIMIT);
      dispatch({ type: 'DONE', result: full, history });
    } catch (e) {
      if (e.name === 'AbortError') return;
      dispatch({ type: 'ERROR', error: e.message || 'Unbekannter Fehler' });
    }
  }, []);

  const cancelScan = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'CANCEL' });
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: 'RESET' });
  }, []);

  const selectProfile = useCallback((id, { reveal = false } = {}) => dispatch({ type: 'SELECT', id, reveal }), []);
  const restoreFromHistory = useCallback((entry) => {
    abortRef.current?.abort();
    dispatch({ type: 'RESTORE', entry });
  }, []);
  const removeFromHistory = useCallback(
    (id) => dispatch({ type: 'SET_HISTORY', history: historyRef.current.filter((h) => h.id !== id) }),
    []
  );
  const clearHistory = useCallback(() => dispatch({ type: 'SET_HISTORY', history: [] }), []);

  const value = useMemo(
    () => ({ ...state, startScan, cancelScan, reset, selectProfile, restoreFromHistory, removeFromHistory, clearHistory }),
    [state, startScan, cancelScan, reset, selectProfile, restoreFromHistory, removeFromHistory, clearHistory]
  );

  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

export function useScan() {
  const ctx = useContext(ScanContext);
  if (!ctx) throw new Error('useScan() muss innerhalb von <ScanProvider> verwendet werden');
  return ctx;
}
