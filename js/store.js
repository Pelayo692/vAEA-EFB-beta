import { isDesktopDevice } from './device.js';
import { normalizePerf } from './perfstate.js';
// Estado de la app + persistencia en localStorage (siempre protegida con try/catch:
// puede estar bloqueado o vacío en ventanas privadas).

const KEY = 'efb.v1';

const DEFAULTS = {
  settings: {
    lang: 'es',             // es | en
    theme: 'auto',          // auto | night | day
    weight: 'kg',           // kg | lb
    pressure: 'hpa',        // hpa | inhg
    simbriefUser: '',
    hoppieCode: '',         // código de acceso a Hoppie's ACARS (solo en este dispositivo)
    hoppieCall: '',         // indicativo para Hoppie; vacío = el del vuelo
    landingN: '10',         // media de aterrizajes en el perfil: 5 | 10 | 20 | all
    telemetryMode: isDesktopDevice() ? 'off' : 'cloud',   // off | demo | cloud | bridge (en móvil y tablet, por defecto la nube)
    bridgeUrl: '',
    demoSpeed: 20,
    groundBoardSpeed: 'real',   // real | fast | instant (Ajustes › Ground)
    groundFuelSpeed: 'real',    // real | long
    groundCateringSpeed: 'real', // real | fast | instant
    mapFollow: true,
    hiddenBookings: [], dismissedNewer: 0,     // reservas de vAMSYS que el piloto ha quitado de la EFB (la reserva sigue en vAMSYS)
    dismissedOfp: 0,        // plan de SimBrief (fecha de generación) que el piloto ha quitado: no se vuelve a cargar solo
    mapNight: true,
    localTimeZone: '',      // '' = zona del dispositivo; la fija el Reloj mundial (cabecera e Inicio)
    miniApps: { installed: [], names: {}, clockTab: 'mundial', clockCities: ['madrid', 'londres', 'nuevayork', 'dubai'] },
    netLayers: { atc: false, app: false, ctr: false, pilots: false }, // red online (VATSIM) que se ve en el mapa
    logbookAnim: true,      // giro de letras y de páginas en el Logbook
    alertSounds: false,     // tonos de aviso (atención y actúa ya)
    streamer: false,        // modo streamer: oculta el nombre del piloto en pantalla
    flightView: 'widgets',   // widgets | classic (página Flight)
    homeApps: null,          // ids de las apps de la pantalla de inicio, en orden; null = todas
    flightWidgets: null,     // [{ id, size }] pantalla de widgets del piloto; null = la de por defecto
  },
  flight: null,             // vuelo actual normalizado (ver vamsys.js / simbrief.js)
  checklist: {},            // { [flightKey]: { [listId]: { [itemId]: true } } }
  cgLimits: {},             // { [tipoAeronave]: {fwd, aft} } límites de CG introducidos por el piloto
  signs: {},                // { [flightKey|plan]: { at, name, img } } firmas del briefing
  rwyPick: {},              // { [flightKey|plan]: { [icao]: pista } } pista que el piloto elige en Pistas
  acars: [],                // bandeja ACARS: mensajes de compañía (hoja de carga al acabar el embarque…)
  perf: { active: 'takeoff', screens: {} }, // Performance: últimas entradas por vuelo/pestaña y si estaba calculado
  demo: false,
};

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch { return {}; }
}

const saved = read();
const state = {
  settings: { ...DEFAULTS.settings, ...(saved.settings || {}) },
  flight: saved.flight || null,
  checklist: saved.checklist || {},
  cgLimits: saved.cgLimits || {},
  signs: saved.signs || {},
  rwyPick: saved.rwyPick || {},
  acars: Array.isArray(saved.acars) ? saved.acars : [],
  perf: normalizePerf(saved.perf),
  demo: !!saved.demo,
  pilot: null,        // no se persiste (se vuelve a pedir a vAMSYS)
  bookings: [],       // idem
};

const subs = new Set();
let pending = null;

function flush() {
  clearTimeout(pending);
  pending = null;
  try {
    const { settings, flight, checklist, cgLimits, signs, rwyPick, acars, perf, demo } = state;
    localStorage.setItem(KEY, JSON.stringify({ settings, flight, checklist, cgLimits, signs, rwyPick, acars, perf, demo }));
  } catch { /* sin almacenamiento: la app sigue funcionando en memoria */ }
}

function persist() {
  clearTimeout(pending);
  pending = setTimeout(flush, 150);
}

// Si la pestaña se cierra, se recarga o pasa a segundo plano dentro de ese margen, se guarda al momento.
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { if (pending) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && pending) flush(); });
}

export const store = {
  get: () => state,
  set(patch) {
    Object.assign(state, patch);
    persist();
    subs.forEach((fn) => fn(state, Object.keys(patch)));
  },
  setSettings(patch) { this.set({ settings: { ...state.settings, ...patch } }); },
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  clearAll() {
    try { localStorage.removeItem(KEY); } catch { /* nada */ }
  },
};

/** Clave estable de un vuelo para guardar progreso (checklists…). */
export function flightKey(f) {
  if (!f) return 'sin-vuelo';
  return [f.id || '', f.callsign || '', f.dep?.icao || '', f.arr?.icao || ''].join('|');
}
