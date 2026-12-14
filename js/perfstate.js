// Persistencia de Performance: entradas de cada pantalla y si el resultado estaba calculado.
// El resultado no se guarda como objeto: al volver se rellenan las entradas y se recalcula,
// así lo que se ve es el mismo cálculo con las tablas cargadas en ese momento.
export const PERF_KINDS = ['takeoff', 'dispatch', 'enroute'];

const strMap = (v) => {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string' || typeof x === 'number') out[k] = String(x);
  return out;
};

export function sanitizePerfScreen(v) {
  if (!v || typeof v !== 'object') return null;
  const units = v.units && typeof v.units === 'object' ? {
    wind: v.units.wind === 'ms' ? 'ms' : 'kt',
    temp: v.units.temp === 'f' ? 'f' : 'c',
    press: v.units.press === 'inhg' || v.units.press === 'hpa' ? v.units.press : null,
  } : { wind: 'kt', temp: 'c', press: null };
  return {
    inputs: strMap(v.inputs),
    selects: strMap(v.selects),
    calculated: !!v.calculated,
    extra: v.extra && typeof v.extra === 'object' ? { ...v.extra } : {},
    units,
    weightUnit: v.weightUnit === 'lb' ? 'lb' : 'kg',
    at: Number.isFinite(v.at) ? v.at : 0,
  };
}

export function normalizePerf(v) {
  const screens = {};
  if (v?.screens && typeof v.screens === 'object') {
    for (const [k, s] of Object.entries(v.screens)) {
      const clean = sanitizePerfScreen(s);
      if (clean) screens[k] = clean;
    }
  }
  return { active: PERF_KINDS.includes(v?.active) ? v.active : 'takeoff', screens };
}

export const perfScreenKey = (flightKeyValue, kind) => `${flightKeyValue || 'sin-vuelo'}|${kind}`;

export function getPerfScreen(perf, key) {
  return normalizePerf(perf).screens[key] || null;
}

export function putPerfScreen(perf, key, data) {
  const base = normalizePerf(perf);
  const clean = sanitizePerfScreen({ ...data, at: Date.now() });
  if (!clean) return base;
  // Solo se conserva el vuelo actual y el anterior: no acumular pantallas de vuelos viejos.
  const flightPart = key.split('|').slice(0, -1).join('|');
  const others = Object.entries(base.screens).filter(([k]) => !k.startsWith(`${flightPart}|`));
  const keepFlights = [...new Set(others.map(([k]) => k.split('|').slice(0, -1).join('|')))].slice(-1);
  const screens = Object.fromEntries([
    ...others.filter(([k]) => keepFlights.includes(k.split('|').slice(0, -1).join('|'))),
    ...Object.entries(base.screens).filter(([k]) => k.startsWith(`${flightPart}|`)),
    [key, clean],
  ]);
  return { ...base, screens };
}

export function putPerfActive(perf, active) {
  const base = normalizePerf(perf);
  return { ...base, active: PERF_KINDS.includes(active) ? active : base.active };
}
