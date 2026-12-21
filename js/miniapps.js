// App Store de la EFB: núcleo puro (sin DOM) de las apps de la tienda.
// Alcance de la zona horaria local de referencia (settings.localTimeZone, '' = la del dispositivo):
// la usa el reloj local de la cabecera y el de Inicio. El resto de horas de la EFB
// (OFP, METAR, logbook…) siguen en UTC o en la zona del dispositivo, como hasta ahora.

import { sunPos } from './sun.js';

// De momento la tienda tiene una sola app, Reloj, app entera con tres apartados.
export const MINI_APPS = [
  { id: 'reloj', label: 'Reloj', desc: 'Reloj mundial, cronómetro y temporizador en tres apartados, como la app Reloj del móvil.' },
];

export const CLOCK_TABS = [
  { id: 'mundial', label: 'Reloj mundial', desc: 'Horas de las ciudades que elijas y hora local de referencia de la EFB.' },
  { id: 'crono', label: 'Cronómetro', desc: 'Esfera de cabina con vueltas.' },
  { id: 'temporizador', label: 'Temporizador', desc: 'Cuenta atrás con aviso al terminar.' },
];

export const CITIES = [
  { id: 'madrid', name: 'Madrid', code: 'MAD', tz: 'Europe/Madrid', lat: 40.47, lon: -3.57 },
  { id: 'palma', name: 'Palma', code: 'PMI', tz: 'Europe/Madrid', lat: 39.55, lon: 2.73 },
  { id: 'laspalmas', name: 'Las Palmas', code: 'LPA', tz: 'Atlantic/Canary', lat: 28.93, lon: -15.39 },
  { id: 'londres', name: 'Londres', code: 'LHR', tz: 'Europe/London', lat: 51.47, lon: -0.45 },
  { id: 'paris', name: 'París', code: 'CDG', tz: 'Europe/Paris', lat: 49.01, lon: 2.55 },
  { id: 'francfort', name: 'Fráncfort', code: 'FRA', tz: 'Europe/Berlin', lat: 50.03, lon: 8.56 },
  { id: 'reikiavik', name: 'Reikiavik', code: 'KEF', tz: 'Atlantic/Reykjavik', lat: 63.99, lon: -22.61 },
  { id: 'estambul', name: 'Estambul', code: 'IST', tz: 'Europe/Istanbul', lat: 41.28, lon: 28.75 },
  { id: 'dubai', name: 'Dubái', code: 'DXB', tz: 'Asia/Dubai', lat: 25.25, lon: 55.36 },
  { id: 'tokio', name: 'Tokio', code: 'HND', tz: 'Asia/Tokyo', lat: 35.55, lon: 139.78 },
  { id: 'sidney', name: 'Sídney', code: 'SYD', tz: 'Australia/Sydney', lat: -33.95, lon: 151.18 },
  { id: 'nuevayork', name: 'Nueva York', code: 'JFK', tz: 'America/New_York', lat: 40.64, lon: -73.78 },
  { id: 'miami', name: 'Miami', code: 'MIA', tz: 'America/New_York', lat: 25.79, lon: -80.29 },
  { id: 'losangeles', name: 'Los Ángeles', code: 'LAX', tz: 'America/Los_Angeles', lat: 33.94, lon: -118.41 },
  { id: 'mexico', name: 'Ciudad de México', code: 'MEX', tz: 'America/Mexico_City', lat: 19.44, lon: -99.07 },
  { id: 'bogota', name: 'Bogotá', code: 'BOG', tz: 'America/Bogota', lat: 4.7, lon: -74.14 },
  { id: 'buenosaires', name: 'Buenos Aires', code: 'EZE', tz: 'America/Argentina/Buenos_Aires', lat: -34.82, lon: -58.54 },
  { id: 'johannesburgo', name: 'Johannesburgo', code: 'JNB', tz: 'Africa/Johannesburg', lat: -26.14, lon: 28.24 },
];

export const DEFAULT_CLOCK_CITIES = ['madrid', 'londres', 'nuevayork', 'dubai'];

export function normalizeMiniApps(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const ids = new Set(MINI_APPS.map((a) => a.id));
  const tabIds = new Set(['reloj', ...CLOCK_TABS.map((a) => a.id)]);
  const cityIds = new Set(CITIES.map((c) => c.id));
  // Migración local: antes crono/temporizador eran apps sueltas; ahora son apartados del Reloj.
  const rawInstalled = Array.isArray(r.installed) ? r.installed : [];
  const installed = rawInstalled.some((x) => ids.has(x) || CLOCK_TABS.some((a) => a.id === x)) ? ['reloj'] : [];
  const names = {};
  if (r.names && typeof r.names === 'object') {
    for (const id of tabIds) {
      const n = String(r.names[id] || '').trim().slice(0, 40);
      if (n) names[id] = n;
    }
  }
  let clockCities = Array.isArray(r.clockCities) ? [...new Set(r.clockCities.filter((x) => cityIds.has(x)))] : [...DEFAULT_CLOCK_CITIES];
  if (!clockCities.length) clockCities = [...DEFAULT_CLOCK_CITIES];
  const clockTab = CLOCK_TABS.some((a) => a.id === r.clockTab) ? r.clockTab : 'mundial';
  const clockFavorites = Array.isArray(r.clockFavorites) ? [...new Set(r.clockFavorites.filter((x) => cityIds.has(x)))] : [];
  const timers = normalizeTimers(r.timers);
  const clockRefCity = cityIds.has(r.clockRefCity) ? r.clockRefCity : '';
  // «Mostrar en ventana»: apagado por defecto, uno para el crono y uno por
  // cada temporizador. Migración: el interruptor único de temporizadores
  // (showWindow.temporizador) pasa a ser el valor de los que no tengan el suyo.
  const rawWin = r.showWindow && typeof r.showWindow === 'object' ? r.showWindow : {};
  const timerWins = {};
  for (const t of timers) {
    timerWins[t.id] = rawWin.timers && typeof rawWin.timers === 'object' && t.id in rawWin.timers
      ? !!rawWin.timers[t.id]
      : !!rawWin.temporizador;
  }
  const showWindow = { crono: !!rawWin.crono, timers: timerWins };
  return { installed, names, clockCities, clockTab, clockFavorites, clockRefCity, timers, showWindow };
}

export function miniAppName(settings, id) {
  const app = MINI_APPS.find((a) => a.id === id) || CLOCK_TABS.find((a) => a.id === id);
  return normalizeMiniApps(settings?.miniApps).names[id] || app?.label || id;
}

export function validTimeZone(tz) {
  if (!tz) return true; // '' = zona del dispositivo
  try { new Intl.DateTimeFormat('es-ES', { timeZone: tz }); return true; } catch { return false; }
}

/** Hora HH:MM[:SS] en una zona IANA; '' o zona inválida = dispositivo. */
export function timeInZone(ms, tz, { seconds = false } = {}) {
  const opts = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  if (seconds) opts.second = '2-digit';
  try {
    return new Intl.DateTimeFormat('es-ES', { ...opts, ...(tz ? { timeZone: tz } : {}) }).format(new Date(ms));
  } catch {
    return new Intl.DateTimeFormat('es-ES', opts).format(new Date(ms));
  }
}

export function hourInZone(ms, tz) {
  return Number(timeInZone(ms, tz).slice(0, 2)) % 24;
}

/** Diferencia en horas (con signo) de una zona respecto a UTC en ese instante. */
export function offsetHours(ms, tz) {
  if (!tz || tz === 'UTC') return 0;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ms));
  const p = Object.fromEntries(parts.map((x) => [x.type, Number(x.value)]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
  return Math.round(((asUtc - ms) / 3600000) * 4) / 4;
}

export function fmtOffset(h) {
  if (!h) return 'UTC';
  const sign = h > 0 ? '+' : '−';
  const abs = Math.abs(h);
  const hh = Math.floor(abs), mm = Math.round((abs - hh) * 60);
  return `UTC${sign}${hh}${mm ? ':' + String(mm).padStart(2, '0') : ''}`;
}

export function fmtDuration(totalSec) {
  const s = Math.max(0, Math.ceil(totalSec));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  const p = (n) => String(n).padStart(2, '0');
  return hh ? `${p(hh)}:${p(mm)}:${p(ss)}` : `${p(mm)}:${p(ss)}`;
}

/** Nuevo miniApps con el interruptor de ventana cambiado; no toca ningún tiempo. */
export function withShowWindow(miniRaw, type, id, on) {
  const cur = normalizeMiniApps(miniRaw);
  const showWindow = type === 'crono'
    ? { ...cur.showWindow, crono: !!on }
    : { ...cur.showWindow, timers: { ...cur.showWindow.timers, [id]: !!on } };
  return { ...cur, showWindow };
}

/**
 * Lo que la pastilla/ventana puede enseñar: crono empezado y temporizadores
 * empezados (en marcha, en pausa o terminados sin reiniciar).
 * `chrono` es el estado en memoria { acc, startedAt, laps }.
 */
export function clockOverlayItems(miniRaw, chrono, now = Date.now()) {
  const mini = normalizeMiniApps(miniRaw);
  const items = [];
  const elapsedMs = chrono ? (chrono.acc || 0) + (chrono.startedAt ? now - chrono.startedAt : 0) : 0;
  if (elapsedMs > 0) {
    items.push({
      key: 'crono', type: 'crono', id: 'crono', tab: 'crono',
      name: mini.names.crono || 'Cronómetro',
      running: !!chrono.startedAt, done: false, elapsedMs,
      showWindow: mini.showWindow.crono,
    });
  }
  for (const x of mini.timers) {
    const started = !!x.endsAt || x.done || (x.remaining > 0 && x.remaining < x.total);
    if (!started) continue;
    items.push({
      key: `timer:${x.id}`, type: 'temporizador', id: x.id, tab: 'temporizador',
      name: x.name, running: !!x.endsAt, done: x.done, endsAt: x.endsAt,
      remainingSec: timerRemaining({ running: !!x.endsAt, endsAt: x.endsAt, remainingSec: x.remaining }, now),
      showWindow: !!mini.showWindow.timers[x.id],
    });
  }
  return items;
}

/**
 * Cómo se ve un elemento fuera de su apartado: 'window' si el piloto activó
 * su ventana (también dentro de su apartado, para ver el efecto al tocar el
 * interruptor), 'pill' si está empezado (en marcha, en pausa o terminado,
 * para poder seguir o quitarlo desde la pastilla) o minimizado a mano, y
 * null solo en su propio apartado.
 */
export function clockItemDisplay(item, { tab = '', minimized = false } = {}) {
  if (item.showWindow && !minimized) return 'window';
  if (minimized) return 'pill';
  if (tab === item.tab) return null;
  return 'pill';
}

/** Temporizador puro: estado serializable, el aviso lo da la UI al llegar a cero. */
export function timerRemaining(state, now = Date.now()) {
  if (!state) return 0;
  if (state.running && state.endsAt) return Math.max(0, (state.endsAt - now) / 1000);
  return Math.max(0, state.remainingSec || 0);
}

/** Temporizadores guardados: varios, con nombre, repetir y fin si están en marcha. */
export function normalizeTimers(raw) {
  const list = Array.isArray(raw) ? raw : [];
  const out = list.slice(0, 6).map((x, i) => {
    const total = Math.min(12 * 3600, Math.max(1, Math.round(Number(x?.total) || 240)));
    const endsAt = Number(x?.endsAt) > 0 ? Number(x.endsAt) : null;
    return {
      id: String(x?.id || `t${i + 1}`).slice(0, 24),
      name: String(x?.name || `Temporizador ${i + 1}`).trim().slice(0, 40) || `Temporizador ${i + 1}`,
      total,
      remaining: Math.min(total, Math.max(0, Number(x?.remaining ?? total))),
      endsAt,
      done: !!x?.done && !endsAt,
      repeat: !!x?.repeat,
    };
  });
  return out.length ? out : [{ id: 't1', name: 'Temporizador 1', total: 240, remaining: 240, endsAt: null, done: false, repeat: false }];
}

/**
 * Fase del día de una ciudad según la altura real del sol en sus coordenadas
 * (no según la hora local: en diciembre a las 20:15 en Nueva York es noche
 * cerrada, no atardecer). Devuelve [etiqueta, clase]: el crepúsculo civil
 * (sol entre 0° y −6°) cuenta como amanecer/atardecer según suba o baje.
 */
export function cityPhase(city, ms) {
  const alt = sunPos(city.lat, city.lon, ms).alt;
  if (alt > 6) return ['Día', 'day'];
  if (alt <= -6) return ['Noche', 'night'];
  const rising = sunPos(city.lat, city.lon, ms + 600e3).alt > alt;
  return rising ? ['Amanecer', 'dawn'] : ['Atardecer', 'dusk'];
}

/** Color del cielo de la banda según la altura del sol en grados. */
export function skyColorForAlt(alt) {
  const stops = [[-18, '#0a1730'], [-12, '#1d2a4d'], [-6, '#5a3a63'], [-2, '#c96f4a'], [0, '#f2a65a'], [6, '#a8d8f0'], [15, '#7ec8f7']];
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  if (alt <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    if (alt <= stops[i][0]) {
      const [a0, c0] = stops[i - 1], [a1, c1] = stops[i];
      const t = (alt - a0) / (a1 - a0), a = rgb(c0), b = rgb(c1);
      return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * t)).join(',')})`;
    }
  }
  return stops.at(-1)[1];
}
