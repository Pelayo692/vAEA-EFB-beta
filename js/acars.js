// ACARS propio de Virtual Air Europa (sin Hoppie). Fase 1: bandeja local persistente en la EFB;
// el mensaje de hoja de carga se genera al acabar el embarque en Ground. El envío compañía→piloto
// por servidor y la escritura en la MCDU del Zibo quedan para fases siguientes.
const num = (v) => (Number.isFinite(Number(v)) && v != null ? Number(v) : null);
const kg = (v) => (v == null ? null : Math.round(v));

/** ¿Acaba de terminar el embarque? Transición activo→parado con los objetivos alcanzados y algo embarcado. */
export function boardingFinished(prev, next) {
  if (!prev?.active || !next || next.active) return false;
  const paxT = num(next.paxTarget) ?? num(prev.paxTarget) ?? 0;
  const cargoT = num(next.cargoTarget) ?? num(prev.cargoTarget) ?? 0;
  if (paxT <= 0 && cargoT <= 0) return false; // vaciar el avión no genera hoja de carga
  return (num(next.pax) ?? 0) >= paxT && (num(next.cargo) ?? 0) >= cargoT - 1;
}

/**
 * Mensaje FINAL LOADSHEET con los datos reales del avión al acabar el embarque.
 * weightKg/fuelKg vienen del plugin (peso bruto y combustible a bordo, kg);
 * cgMac es el CG real del avión en %MAC (dataref cg_offset_z_mac vía plugin);
 * el trim solo se incluye si consta en el vuelo/plan.
 */
/**
 * Formato para la CDU del Zibo: ignora los saltos de línea y junta los espacios, y parte el texto a ~24 columnas.
 * Por eso cada «línea» mide justo 22 caracteres y se rellena con puntos (o rayas), no con espacios: así cada una cae en su renglón.
 */
const W = 22;
const rule = () => '-'.repeat(W);
const row = (label, value) => `${label} ${'.'.repeat(Math.max(1, W - label.length - value.length - 2))} ${value}`;
const bar = (title) => `= ${title} ${'='.repeat(Math.max(2, W - title.length - 3))}`;

/** Hoja de carga PRELIMINAR: lo previsto en el plan de SimBrief (pesos y combustible), antes de que acabe el embarque. Sin CG: aún no se conoce. */
export function buildPrelim({ flight = null, key = '', at = Date.now(), cgTow = null } = {}) {
  const o = flight?.ofp;
  if (!o) return null;
  const uk = o.units === 'lb' ? 0.45359237 : 1, kgv = (v) => (num(v) == null ? null : num(v) * uk);
  const w = o.weights || {}, fu = o.fuel || {};
  const callsign = String(flight?.callsign || '').trim(), dep = flight?.dep?.icao || '', arr = flight?.arr?.icao || '';
  const k = (label, v) => (v != null ? [row(label, `${kg(v)} KG`)] : []);
  const cont = kgv(fu.contingency), res = kgv(fu.reserve);
  const alt = o.alternate?.icao || flight?.alt?.icao || '';
  const group = (...rows) => { const r = rows.flat(); return r.length ? [...r, rule()] : []; };
  const lines = [
    bar('PRELIM LOADSHEET'),
    ...(callsign && dep && arr ? [row(callsign, `${dep}-${arr}`)] : callsign || dep ? [`${callsign} ${dep}`.trim()] : []),
    rule(),
    ...group(
      num(o.times?.schedOut) != null ? [row('ETD', hhmmZ(o.times.schedOut))] : [],
      num(o.times?.schedIn) != null ? [row('ETA', hhmmZ(o.times.schedIn))] : []),
    ...group(k('ZFW', kgv(w.zfw)), k('MZFW', kgv(w.maxZfw)), k('TOW', kgv(w.tow)), k('MTOW', kgv(w.maxTowLimit ?? w.maxTow)), k('LDW', kgv(w.ldw)), k('MLW', kgv(w.maxLdw))),
    ...group(k('BLOCK FUEL', kgv(fu.ramp)), k('TAXI', kgv(fu.taxi)), k('TRIP', kgv(fu.trip)), k('CONT', cont), k('RESERVE', res), k('ALTN FUEL', kgv(fu.alternate)), alt ? [row('ALTN ARPT', alt)] : []),
    ...group(num(w.pax ?? flight?.pax) != null ? [row('PAX', String(Math.round(num(w.pax ?? flight?.pax))))] : [], k('CARGO', kgv(w.cargo))),
    ...group(num(cgTow) != null ? [row('TOW CG EST', `${Number(cgTow).toFixed(1)} %`)] : []),
    'PLAN VALUES',
    'FINAL TO FOLLOW',
  ];
  return { id: `pls-${key}`, kind: 'loadsheet', from: 'OPS', title: 'PRELIM LOADSHEET', at, read: false, callsign, dep, arr, text: lines.join('\n') };
}

export function buildLoadsheet({ flight = null, board = {}, weightKg = null, fuelKg = null, cgMac = null, cgZ = null, tanks = null, at = Date.now() } = {}) {
  const gross = num(weightKg), fuel = num(fuelKg);
  const zfw = gross != null && fuel != null ? gross - fuel : null;
  const taxiRaw = num(flight?.ofp?.fuel?.taxi);
  const taxi = taxiRaw == null ? null : (flight?.ofp?.units === 'lb' ? taxiRaw * 0.45359237 : taxiRaw);
  const tow = gross == null ? null : gross - (taxi ?? 0);
  // TOW CG real: CG actual del avión (%MAC) menos el combustible de rodaje.
  // Se quita el taxi fuel del momento longitudinal (centro primero, luego alas a partes iguales,
  // como quema en rodaje) y el desplazamiento en metros se pasa a %MAC (MAC 737NG = 3,957 m).
  // Sin datos de depósitos/brazos no se inventa: no sale CG.
  // cgBurn(kg): CG tras quemar esos kg (centro primero, luego alas a partes iguales)
  const cgBurn = (tx) => {
    const cg = num(cgMac), z = num(cgZ);
    if (cg == null || gross == null || tx == null) return null;
    if (tx <= 0) return cg;
    if (z == null || !Array.isArray(tanks) || tanks.some((t) => num(t?.z) == null)) return null;
    let rest = tx, moment = 0;
    const order = [1, 0, 2]; // centro, izquierda, derecha
    const avail = order.map((i) => Math.max(0, num(tanks[i]?.kg) ?? 0));
    const take = [0, 0, 0];
    take[0] = Math.min(rest, avail[0]); rest -= take[0];
    const wing = Math.min(rest, avail[1] + avail[2]);
    take[1] = Math.min(avail[1], wing / 2); take[2] = Math.min(avail[2], wing - take[1]);
    rest -= take[1] + take[2];
    if (rest > 1) return null; // no hay combustible bastante en los depósitos leídos
    order.forEach((ti, k) => { moment += take[k] * num(tanks[ti].z); });
    const zTow = (gross * z - moment) / (gross - tx);
    return cg + ((zTow - z) / 3.957) * 100;
  };
  const towCg = cgBurn(taxi ?? 0);
  // CG de crucero (CRZ CG del PERF INIT): a mitad del trip, es decir tras quemar taxi + la mitad del combustible de ruta del plan
  const tripRaw = num(flight?.ofp?.fuel?.trip), trip = tripRaw == null ? null : (flight?.ofp?.units === 'lb' ? tripRaw * 0.45359237 : tripRaw);
  const crzCg = trip == null ? null : cgBurn((taxi ?? 0) + trip / 2);
  const zfwCgV = zfwCg({ cgMac, cgZ, tanks, weightKg: gross, fuelKg: fuel });
  const trim = num(flight?.trim) ?? num(flight?.ofp?.trim) ?? num(flight?.ofp?.weights?.trim);
  const callsign = String(flight?.callsign || '').trim();
  const dep = flight?.dep?.icao || '', arr = flight?.arr?.icao || '';
  const lines = [
    bar('FINAL LOADSHEET'),
    ...(callsign && dep && arr ? [row(callsign, `${dep}-${arr}`)] : callsign || dep ? [`${callsign} ${dep}`.trim()] : []),
    rule(),
    ...(zfw != null ? [row('ZFW', `${kg(zfw)} KG`)] : []),
    ...(tow != null ? [row('TOW', `${kg(tow)} KG`)] : []),
    ...(fuel != null ? [row('FUEL', `${kg(fuel)} KG`)] : []),
    ...(zfwCgV != null ? [row('ZFW CG', `${zfwCgV.toFixed(1)} %`)] : []),
    ...(towCg != null ? [row('TOW CG', `${towCg.toFixed(1)} %`)] : []),
    ...(crzCg != null ? [row('CRZ CG', `${crzCg.toFixed(1)} %`)] : []),
    ...(trim != null ? [row('TRIM', trim.toFixed(1))] : []),
    row('PAX', String(Math.round(num(board.pax) ?? 0))),
    row('CARGO', `${kg(num(board.cargo) ?? 0)} KG`),
    rule(),
    'BOARDING COMPLETE',
  ];
  return {
    id: `ls-${at}`,
    kind: 'loadsheet',
    from: 'OPS',
    title: 'FINAL LOADSHEET',
    at,
    read: false,
    callsign, dep, arr,
    zfwKg: kg(zfw), towKg: kg(tow), fuelKg: kg(fuel), trim, towCg, zfwCg: zfwCgV, crzCg,
    pax: Math.round(num(board.pax) ?? 0), cargoKg: kg(num(board.cargo) ?? 0),
    text: lines.join('\n'),
  };
}

/** CG en %MAC sin combustible (ZFW): se quita el momento de los depósitos del CG actual. Sin datos de depósitos no se inventa: null. */
export function zfwCg({ cgMac = null, cgZ = null, tanks = null, weightKg = null, fuelKg = null } = {}) {
  const cg = num(cgMac), z = num(cgZ), gross = num(weightKg), fuel = num(fuelKg);
  if (cg == null || z == null || gross == null || fuel == null || gross - fuel < 1000) return null;
  if (!Array.isArray(tanks) || tanks.length < 3 || tanks.some((t) => num(t?.z) == null || num(t?.kg) == null)) return null;
  const tankKg = tanks.reduce((a, t) => a + Math.max(0, num(t.kg)), 0);
  if (Math.abs(tankKg - fuel) > Math.max(150, fuel * 0.03)) return null; // los depósitos leídos no cuadran con el combustible
  const moment = tanks.reduce((a, t) => a + Math.max(0, num(t.kg)) * num(t.z), 0);
  const zZfw = (gross * z - moment) / (gross - tankKg);
  return cg + ((zZfw - z) / 3.957) * 100;
}

/** Añade un mensaje a la bandeja (más reciente primero, máximo 50, sin duplicar id). */
export function addMessage(inbox, msg) {
  const list = Array.isArray(inbox) ? inbox : [];
  if (list.some((m) => m.id === msg.id)) return list;
  return [msg, ...list].slice(0, 50);
}

export const unreadCount = (inbox) => (Array.isArray(inbox) ? inbox.filter((m) => !m.read).length : 0);

const pad2 = (n) => String(n).padStart(2, '0');
/** Hora UTC en formato aeronáutico: 1432Z. */
export const hhmmZ = (ms) => { const d = new Date(ms); return `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}Z`; };

export const OOOI = {
  OUT: { es: 'Salida de puerta', en: 'Out of gate' },
  OFF: { es: 'Despegue', en: 'Takeoff' },
  ON: { es: 'Aterrizaje', en: 'Landing' },
  IN: { es: 'En puerta', en: 'In gate' },
};

/** Mensaje OOOI (OUT salida de puerta, OFF despegue, ON aterrizaje, IN llegada a puerta) con su hora real en UTC. */
export function buildOooi({ kind, key = '', flight = null, at = Date.now(), fuelKg = null } = {}) {
  const callsign = String(flight?.callsign || '').trim();
  const dep = flight?.dep?.icao || '', arr = flight?.arr?.icao || '';
  const fuel = num(fuelKg);
  const lines = [
    bar(`OOOI ${kind}`),
    ...(callsign && dep && arr ? [row(callsign, `${dep}-${arr}`)] : callsign || dep ? [`${callsign} ${dep}`.trim()] : []),
    row(kind, hhmmZ(at)),
    ...(fuel != null ? [row('FUEL', `${kg(fuel)} KG`)] : []),
  ];
  return { id: `oooi-${kind}-${key}`, kind: 'oooi', from: 'OPS', title: `${kind} ${hhmmZ(at)}`, at, read: false, callsign, dep, arr, text: lines.join('\n') };
}

/** Mensaje de tiempo con el METAR y/o el TAF de un aeropuerto. */
export function buildWeather({ icao, metar = null, taf = null, flight = null, at = Date.now() } = {}) {
  const lines = [bar(`WX ${icao} ${hhmmZ(at)}`), ...(metar ? [String(metar).trim()] : []), ...(metar && taf ? [rule()] : []), ...(taf ? [String(taf).trim()] : [])];
  if (!metar && !taf) lines.push('NO DATA');
  return { id: `wx-${icao}-${at}`, kind: 'weather', from: 'WX', title: `WX ${icao}`, at, read: false, callsign: String(flight?.callsign || '').trim(), text: lines.join('\n') };
}

/** Mensaje de la aerolínea (texto libre). */
export function buildCompany({ title = 'VAEA', text = '', flight = null, at = Date.now(), id = null } = {}) {
  return { id: id || `co-${at}`, kind: 'company', from: 'VAEA', title: String(title).slice(0, 40), at, read: false, callsign: String(flight?.callsign || '').trim(), text: String(text) };
}

export const markAllRead = (inbox) => (Array.isArray(inbox) ? inbox.map((m) => (m.read ? m : { ...m, read: true })) : []);
