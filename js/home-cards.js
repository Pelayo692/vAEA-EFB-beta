// Las cuatro tarjetas de la pantalla de inicio: Flight Info, Performance, Weather y Ground Operations.
// Solo leen lo que la EFB ya tiene (plan, Performance guardado, METAR, plugin de Ground); lo que falta se deja en blanco, nunca se inventa.
import { h, clear } from './util.js';
import { lang, locale } from './i18n.js';
import { weightOut, wUnit, fmtNum } from './fmt.js';
import { flightKey } from './store.js';
import { buildRoute, progress } from './nav.js';
import { getPerfScreen, perfScreenKey } from './perfstate.js';
import { parseMetar, coverText } from './metar.js';
import { fetchMetars } from './wx.js';
import { watchXPlane, sendXPlane, acarsState } from './xplane.js';
import { boardingFinished, buildLoadsheet, zfwCg } from './acars.js';
import { checkTakeoff } from './limits.js';
import { loadSimbrief } from './session.js';

const T = (es, en) => (lang === 'en' ? en : es);
const DASH = '–';
const isNum = (v) => Number.isFinite(v);
const hhmmZ = (ms) => (ms ? `${new Date(ms).toISOString().slice(11, 16)} UTC` : DASH);
const hm = (s) => (isNum(s) && s >= 0 ? `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}` : DASH);
const CAT = { VFR: '#2fa86b', MVFR: '#3a86e0', IFR: '#d9363e', LIFR: '#9a43c9', UNK: '#6b7488' };

const put = (el, ...kids) => { clear(el); for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.append(k); return el; };
const cell = (label, value, cls = '') => h('div', { class: `hc-c ${cls}` }, h('small', {}, label), h('b', {}, value));
const num = (v, u) => [v, u ? h('u', {}, u) : null];


export function buildCards({ store, telemetry }) {
  const root = h('div', { class: 'hc-cards' });
  // Pestañas elegidas (despegue/aterrizaje y aeropuerto del tiempo): se recuerdan para este vuelo al salir y volver
  const TK = 'efb.homeTabs';
  const tabsGet = () => { try { const r = JSON.parse(localStorage.getItem(TK) || 'null'); return r && r.k === flightKey(store.get().flight) ? r : {}; } catch { return {}; } };
  const tabsSet = (o) => { try { localStorage.setItem(TK, JSON.stringify({ ...tabsGet(), ...o, k: flightKey(store.get().flight) })); } catch { /* sin almacenamiento */ } };
  let ptab = tabsGet().p === 'ld' ? 'ld' : 'to', wtab = 0, wIcao = tabsGet().w || null, destroyed = false;
  const g = { xp: null, cg: null, board: null }; // estado del plugin de Ground y CG real
  const metars = {};

  // ── tarjetas vacías
  const mk = (id, cls, title, right) => {
    const hd = h('div', { class: 'hc-hd' }, h('span', { class: 'hc-t' }, title), right || null);
    const bd = h('div', { class: 'hc-bd' });
    const card = h('section', { class: `hc-card ${cls}`, 'aria-label': title }, hd, bd);
    return { card, hd, bd, id };
  };
  const fi = mk('fi', 'c-f', 'Flight Info', h('a', { class: 'hc-pill', href: 'https://dispatch.simbrief.com/options/custom', target: '_blank', rel: 'noopener' }, 'SimBrief'));
  const pf = mk('pf', 'c-p', 'Performance Calculator', null);
  const wx = mk('wx', 'c-w', 'Weather', null);
  const go = mk('go', 'c-g', 'Ground Operations', null);
  root.append(fi.card, pf.card, wx.card, go.card);

  const flight = () => store.get().flight;
  const ofp = () => flight()?.ofp || null;
  const airports = () => {
    const f = flight(), o = ofp();
    return [f?.dep?.icao, f?.arr?.icao, o?.alternate?.icao].filter(Boolean).map((icao, i) => ({ icao, role: ['dep', 'arr', 'alt'][i === 2 ? 2 : i], name: [o?.origin?.name, o?.destination?.name, o?.alternate?.name][i] || '' }));
  };
  const planMetar = (icao) => { const o = ofp(); return [o?.origin, o?.destination, o?.alternate].find((a) => a?.icao === icao)?.metar || ''; };

  // ── estado de Ground: pesos reales, embarque y calzos
  const ground = () => {
    const s = g.xp?.online ? g.xp.state : null;
    if (!s) return { online: false };
    const gw = isNum(s.weight) ? s.weight : null, fuel = isNum(s.fuel?.total) ? s.fuel.total : null;
    const b = s.board || null;
    const finished = !!b && !b.active && (b.paxTarget > 0 || b.cargoTarget > 0) && (b.pax ?? 0) >= (b.paxTarget ?? 0) && (b.cargo ?? 0) >= (b.cargoTarget ?? 0) - 1;
    const pct = b ? Math.round(100 * Math.min(1, b.paxTarget > 0 ? (b.pax ?? 0) / b.paxTarget : 1, b.cargoTarget > 0 ? (b.cargo ?? 0) / b.cargoTarget : 1)) : null;
    const zfw = gw != null && fuel != null ? gw - fuel : null;
    const a = g.cg;
    const macGw = isNum(a?.cg) ? a.cg : null;
    const macZfw = zfwCg({ cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks, weightKg: gw, fuelKg: fuel });
    let towKg = null, towCg = null, lim = null;
    if (gw != null && fuel != null && isNum(a?.cg)) {
      // CG de despegue (peso bruto menos el combustible de rodaje): se estima con lo cargado hasta ahora y se afina al terminar
      const ls = buildLoadsheet({ flight: flight(), board: b || {}, weightKg: gw, fuelKg: fuel, cgMac: a.cg, cgZ: a.cgZ, tanks: a.tanks });
      towKg = ls.towKg; towCg = ls.towCg;
      if (finished) lim = checkTakeoff({ wKg: towKg, cg: towCg });
    }
    const planFuelKg = isNum(flight()?.ofp?.fuel?.ramp) ? flight().ofp.fuel.ramp * (flight().ofp.units === 'lb' ? 0.45359237 : 1) : null;
    const fuelDone = fuel != null && ((planFuelKg != null && Math.abs(fuel - planFuelKg) <= Math.max(50, planFuelKg * 0.01)) || (s.fuel?.req > 0 && !s.fuel?.truck && fuel >= s.fuel.req - 20));
    const paxDone = !!b && b.paxTarget > 0 && (b.pax ?? 0) >= b.paxTarget && !b.active;
    return { online: true, fuelDone, paxDone, s, gw, fuel, zfw, macGw, macZfw, b, finished, pct, pax: b ? Math.round(b.pax ?? 0) : null, gpu: !!s.gpu?.on, chocks: !!s.chocks, asu: !!s.asu, towKg, towCg, lim };
  };

  // ── Flight Info
  const paintFlight = () => {
    const f = flight(), t = ofp()?.times || {};
    // En vuelo: tiempo que falta hasta el destino (distancia que queda entre velocidad sobre el suelo) y ETA recalculada
    let left = null;
    try {
      const d = telemetry.data, rt = f ? buildRoute(f) : null;
      if (d && telemetry.status === 'live' && !d.onGround && (d.gsKt || 0) > 60 && rt?.pts?.length > 1) { const p = progress(rt, d.lat, d.lon); if (p && Number.isFinite(p.dtg)) left = (p.dtg / d.gsKt) * 3600; }
    } catch { /* sin ruta: se queda el plan */ }
    const d = t.schedOut || t.estOut || Date.now();
    const date = new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d);
    const plan = h('button', { class: 'hc-btn', type: 'button', onClick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await loadSimbrief(); } finally { b.disabled = false; } } }, T('Cargar plan', 'Load plan'));
    put(fi.bd,
      h('div', { class: 'hc-call' }, f?.callsign || T('Sin vuelo', 'No flight')),
      h('div', { class: 'hc-route' }, f ? `${f.dep?.icao || DASH} — ${f.arr?.icao || DASH}` : DASH),
      h('div', { class: 'hc-g2' },
        cell(T('Fecha', 'Date'), date), cell(isNum(left) ? T('Tiempo restante', 'Time left') : T('Tiempo de vuelo (plan)', 'Flight time (plan)'), hm(isNum(left) ? left : t.eteS)),
        cell('ETD', hhmmZ(t.schedOut || t.estOut)),
        h('div', { class: 'hc-etar' }, cell('ETA', hhmmZ(isNum(left) ? Date.now() + left * 1000 : (t.schedIn || t.estIn || t.estOn))), plan)));
  };

  // ── Performance
  const perfSum = (kind) => { const sc = getPerfScreen(store.get().perf, perfScreenKey(flightKey(flight()), kind)); return sc?.calculated ? sc : null; };
  const paintPerf = () => {
    const gr = ground(), est = !(gr.online && gr.finished), f = flight(), o = ofp();
    const tabs = h('span', { class: 'hc-tabs' }, [['to', T('Despegue', 'Takeoff')], ['ld', T('Aterrizaje', 'Landing')]].map(([k, l]) =>
      h('button', { type: 'button', class: k === ptab ? 'on' : '', onClick: () => { ptab = k; tabsSet({ p: k }); paintPerf(); } }, l)));
    put(pf.hd,h('span', { class: 'hc-t' }, 'Performance Calculator'), tabs);
    const bd = pf.bd; clear(bd);
    const estLink = () => h('a', { class: 'hc-est', href: '#/calculos' }, T('Calcula la performance en la app para que aparezca aquí correctamente', 'Calculate the performance in the app so it shows here correctly'));
    const open = (txt) => h('a', { class: 'hc-btn', href: '#/calculos' }, txt);
    if (ptab === 'to') {
      const sc = perfSum('takeoff');
      let sum = sc?.extra?.sum, r = sum && (sum[sc.extra.tmode === 'FULL' ? 'FULL' : 'ATM'] || sum.ATM || sum.FULL);
      if (!r) { // sin cálculo propio: lo que trae el plan de SimBrief (TLR), como estimación
        const tl = o?.tlr?.takeoff, pr = tl?.runways?.find((x) => x.ident === tl.planned) || tl?.runways?.[0], uk = o?.units === 'lb' ? 0.45359237 : 1;
        if (pr && isNum(pr.v1) && isNum(pr.vr) && isNum(pr.v2)) {
          sum = { rwy: pr.ident, tora: isNum(pr.lengthFt) ? pr.lengthFt * 0.3048 : null, wKg: (tl.plannedWeight ?? o?.weights?.tow) != null ? (tl.plannedWeight ?? o.weights.tow) * uk : null, cg: null };
          r = { v1: pr.v1, vr: pr.vr, v2: pr.v2, flap: pr.flaps || DASH, trim: null, sel: null, limitKg: isNum(pr.maxWeight) ? pr.maxWeight * uk : null };
        }
      }
      const pl = f?.dep?.icao, icao = (sum?.icao && sc?.extra?.sum ? sum.icao : pl) || DASH, nm = icao === pl ? (o?.origin?.name || '') : '';
      if (!r) { put(bd, h('div', { class: 'hc-ap' }, h('b', {}, icao), h('small', {}, nm)), h('p', { class: 'hc-empty' }, T('Calcula la performance en la app para que aparezca aquí correctamente.', 'Calculate the performance in the app so it shows here correctly.')), open(T('Abrir Performance', 'Open Performance'))); return; }
      const lim = isNum(r.limitKg) ? r.limitKg : (o?.weights?.maxTowLimit ?? o?.weights?.maxTow);
      const am = est ? 'am' : '';
      const cgv = gr.online && isNum(gr.towCg) ? gr.towCg : sum.cg;
      put(bd, 
        est ? estLink() : null,
        h('div', { class: 'hc-pt' },
          h('div', { class: 'hc-ap' }, h('b', {}, icao), h('small', {}, nm)),
          h('div', { class: 'hc-rw' }, h('small', {}, T('PISTA', 'RWY')), h('b', {}, sum.rwy || DASH)),
          h('div', { class: 'hc-tv' },
            h('div', {}, h('small', {}, 'TORA'), h('b', {}, num(isNum(sum.tora) ? fmtNum(Math.round(sum.tora)) : DASH, 'm'))),
            h('div', {}, h('small', { class: am }, est ? 'TOW est.' : 'TOW'), h('b', {}, num(fmtNum(Math.round(weightOut(sum.wKg, 'kg'))), wUnit()))),
            h('div', {}, h('small', {}, 'MTOW'), h('b', {}, num(isNum(lim) ? fmtNum(Math.round(weightOut(lim, 'kg'))) : DASH, wUnit()))),
            h('div', {}, h('small', { class: am }, est ? 'TOW CG est.' : 'TOW CG'), h('b', {}, num(isNum(cgv) ? cgv.toFixed(1).replace('.', ',') : DASH, isNum(cgv) ? '%' : ''))))),
        h('div', { class: 'hc-g3' },
          cell('V1', String(r.v1), am), cell('VR', String(r.vr), am), cell('V2', String(r.v2), am),
          cell('Flaps', String(r.flap)), cell(est ? 'Trim est.' : 'Trim', isNum(r.trim) ? r.trim.toFixed(1).replace('.', ',') : DASH, am),
          (() => { const d = r.der || (['TO', 'TO-1', 'TO-2'].includes(sc?.selects?.rtg) ? sc.selects.rtg : null); return cell(d ? (d === 'TO' ? 'TO' : `R-${d}`) : T('Temp. asumida', 'Assumed temp.'), r.sel ? `${r.sel} °C` : DASH); })()));
    } else {
      const sc = perfSum('dispatch') || perfSum('enroute');
      let sum = sc?.extra?.sum;
      if (!sum) {
        const tl = o?.tlr?.landing, pr = tl?.runways?.find((x) => x.ident === tl.planned) || tl?.runways?.[0], uk = o?.units === 'lb' ? 0.45359237 : 1;
        if (pr) sum = { rwy: pr.ident, lda: isNum(pr.lengthFt) ? pr.lengthFt * 0.3048 : null, wKg: (tl.plannedWeight ?? o?.weights?.ldw) != null ? (tl.plannedWeight ?? o.weights.ldw) * uk : null, vref: null, flap: pr.flaps || DASH, ab: null };
      }
      const pl = f?.arr?.icao, icao = (sum?.icao && sc?.extra?.sum ? sum.icao : pl) || DASH, nm = icao === pl ? (o?.destination?.name || '') : '';
      if (!sum) { put(bd, h('div', { class: 'hc-ap' }, h('b', {}, icao), h('small', {}, nm)), h('p', { class: 'hc-empty' }, T('Calcula la performance en la app para que aparezca aquí correctamente.', 'Calculate the performance in the app so it shows here correctly.')), open(T('Abrir Performance', 'Open Performance'))); return; }
      put(bd, 
        est ? estLink() : null,
        h('div', { class: 'hc-pt' },
          h('div', { class: 'hc-ap' }, h('b', {}, icao), h('small', {}, nm)),
          h('div', { class: 'hc-rw' }, h('small', {}, T('PISTA', 'RWY')), h('b', {}, sum.rwy || DASH)),
          h('div', { class: 'hc-tv' },
            h('div', {}, h('small', {}, 'LDA'), h('b', {}, num(isNum(sum.lda) ? fmtNum(Math.round(sum.lda)) : DASH, 'm'))),
            h('div', {}, h('small', { class: est ? 'am' : '' }, est ? 'LW est.' : 'LW'), h('b', {}, num(isNum(sum.wKg) ? fmtNum(Math.round(weightOut(sum.wKg, 'kg'))) : DASH, wUnit()))))),
        h('div', { class: 'hc-g3' }, cell(isNum(sum.vbase) ? `Vref ${sum.vbase}${isNum(sum.vadd) && sum.vadd > 0 ? ` + ${sum.vadd}` : ''}` : 'Vref', isNum(sum.vref) ? `${sum.vref} kt` : isNum(sum.vtab) ? `${sum.vtab + (sum.vadd || 0)} kt` : DASH), cell('Flaps', String(sum.flap ?? DASH)), cell('A/B', String(sum.ab ?? DASH))));
    }
  };

  // ── Weather
  const paintWx = () => {
    const aps = airports();
    { const i = wIcao ? aps.findIndex((x) => x.icao === wIcao) : -1; wtab = i >= 0 ? i : 0; }
    const tabs = h('span', { class: 'hc-tabs' }, aps.map((a, i) => h('button', { type: 'button', class: i === wtab ? 'on' : '', onClick: () => { wtab = i; wIcao = a.icao; tabsSet({ w: a.icao }); paintWx(); } }, a.icao)));
    put(wx.hd,h('span', { class: 'hc-t' }, 'Weather'), aps.length ? tabs : null);
    const bd = wx.bd, a = aps[wtab]; clear(bd);
    if (!a) { put(bd, h('p', { class: 'hc-empty' }, T('Carga un vuelo para ver el tiempo de sus aeropuertos.', 'Load a flight to see the weather at its airports.')), h('a', { class: 'hc-btn', href: '#/tiempo' }, T('Abrir Weather', 'Open Weather'))); return; }
    const raw = metars[a.icao] || planMetar(a.icao), m = raw ? parseMetar(raw) : null;
    if (!m) { put(bd, h('p', { class: 'hc-empty' }, T(`Sin METAR de ${a.icao} por ahora.`, `No METAR for ${a.icao} right now.`))); return; }
    const w = m.wind;
    const wind = !w ? DASH : w.spd === 0 ? T('Calma', 'Calm') : `${w.vrb ? 'VRB' : String(w.dir).padStart(3, '0')}/${w.spd}${w.gust ? `G${w.gust}` : ''}`;
    const c0 = m.ceiling_ft != null ? m.clouds.find((c) => c.base_ft === m.ceiling_ft) : m.clouds[0];
    const sky = m.cavok ? 'CAVOK' : c0 ? `${c0.cover} ${fmtNum(c0.base_ft ?? 0)}` : T('Despejado', 'Clear');
    put(bd, 
      h('div', { class: 'hc-wr' },
        h('div', { class: 'hc-cat', style: { background: CAT[m.category] || CAT.UNK } }, m.category === 'UNK' ? DASH : m.category),
        h('div', { class: 'hc-g3 w' },
          cell(T('Viento', 'Wind'), num(wind, w && w.spd ? 'kt' : '')),
          cell(T('Techo', 'Ceiling'), num(sky, !m.cavok && c0 ? 'ft' : '')),
          cell(T('Visibilidad', 'Visibility'), num(m.vis_m != null ? fmtNum(m.vis_m) : DASH, m.vis_m != null ? 'm' : '')))),
      h('div', { class: 'hc-met' }, h('small', {}, 'METAR'), h('code', {}, raw)));
  };

  // ── Ground Operations
  const paintGround = () => {
    const gr = ground(), o = ofp(), wp = o?.weights || {};
    const u = o?.units === 'lb' ? 0.45359237 : 1;
    const planZfw = isNum(wp.zfw) ? wp.zfw * u : null, planFuel = isNum(o?.fuel?.ramp) ? o.fuel.ramp * u : null;
    const planGw = planZfw != null && planFuel != null ? planZfw + planFuel : null;
    const ok = gr.online && gr.finished && gr.lim?.ok;
    go.card.classList.toggle('ok-all', !!ok);
    go.card.classList.toggle('off', !gr.online);
    const pct = (v) => (isNum(v) ? `${v.toFixed(1).replace('.', ',')}` : DASH);
    const live = gr.online;
    // Lo que ya está en verde se guarda para este vuelo: al volver a la pantalla sale al momento, sin esperar al plugin
    const ck = flightKey(flight()), SK = 'efb.groundDone';
    let sv = {}; try { const r = JSON.parse(localStorage.getItem(SK) || 'null'); if (r && r.k === ck) sv = r; } catch { /* sin almacenamiento */ }
    if (live && ck) {
      const nx = { k: ck, zfw: sv.zfw, gw: sv.gw, fuel: sv.fuel, pax: sv.pax, boarded: sv.boarded };
      if (gr.finished) { nx.zfw = gr.zfw; nx.gw = gr.gw; nx.boarded = true; } else if (gr.b?.active) { nx.zfw = nx.gw = undefined; nx.boarded = false; }
      if (gr.fuelDone) nx.fuel = gr.fuel; else if (live && gr.fuel != null && nx.fuel != null && Math.abs(gr.fuel - nx.fuel) > 50) nx.fuel = undefined;
      if (gr.paxDone) nx.pax = gr.pax;
      if (JSON.stringify(nx) !== JSON.stringify({ k: sv.k, zfw: sv.zfw, gw: sv.gw, fuel: sv.fuel, pax: sv.pax, boarded: sv.boarded })) { try { localStorage.setItem(SK, JSON.stringify(nx)); } catch { /* */ } }
    }
    const cz = !live && isNum(sv.zfw), cg2 = !live && isNum(sv.gw), cf = !live && isNum(sv.fuel), cp = !live && isNum(sv.pax), cb = !live && sv.boarded;
    const zfw = live ? gr.zfw : cz ? sv.zfw : planZfw, gw = live ? gr.gw : cg2 ? sv.gw : planGw, fuel = live ? gr.fuel : cf ? sv.fuel : planFuel, pax = live ? gr.pax : cp ? sv.pax : (isNum(wp.pax) ? wp.pax : null);
    const tile = (label, val, unit, cls = '') => h('div', { class: `hc-t2 ${cls}` }, h('small', {}, label), h('b', {}, val, unit ? h('u', {}, unit) : null));
    const am = live ? '' : 'am';
    const mk2 = (v) => (isNum(v) ? [fmtNum(Math.round(weightOut(v, 'kg') / 100) / 10, 1), wUnit() === 'lb' ? 'k lb' : 't'] : [DASH, '']);
    const [zv, zu] = mk2(zfw), [gv, gu] = mk2(gw);
    const fin = live ? gr.finished : !!cb;
    const board = h('div', { class: `hc-bo ${fin ? 'done' : gr.b?.active ? 'run' : ''}` },
      h('span', { class: 'hc-ck' }, fin ? '✓' : gr.b?.active ? '…' : '·'),
      h('div', {}, h('small', {}, T('Embarque', 'Boarding')), h('b', {}, fin ? T('Completado', 'Complete') : !live ? T('Sin conexión', 'Offline') : gr.b?.active ? `${T('En curso', 'In progress')} ${gr.pct} %` : T('Pendiente', 'Pending'))),
      h('div', { class: 'hc-pg' }, h('i', { style: { width: `${fin ? 100 : live && gr.pct != null ? gr.pct : 0}%` } })));
    const sw = (label, on, action) => h('button', { type: 'button', class: `hc-sw ${on ? 'on' : ''}`, disabled: !live, 'aria-pressed': String(!!on), onClick: () => sendXPlane({ a: action }) }, h('span', {}, label), h('i', {}));
    put(go.bd,
      h('div', { class: 'hc-tiles' },
        tile('ZFW', zv, zu, cz ? 'ok' : am || (gr.finished ? 'ok' : '')), tile('GW', gv, gu, cg2 ? 'ok' : am || (gr.finished ? 'ok' : '')), tile(T('Combustible', 'Fuel'), isNum(fuel) ? fmtNum(Math.round(weightOut(fuel, 'kg'))) : DASH, isNum(fuel) ? wUnit() : '', cf ? 'ok' : am || (gr.fuelDone ? 'ok' : '')),
        tile('MAC ZFW', pct(gr.macZfw), isNum(gr.macZfw) ? '%' : '', 'g'), tile('MAC GW', pct(gr.macGw), isNum(gr.macGw) ? '%' : '', 'g'),
        tile(T('Pasajeros', 'Passengers'), isNum(pax) ? String(pax) : DASH, '', cp ? 'ok' : am || (gr.paxDone ? 'ok' : ''))),
      gr.online && gr.finished && gr.lim && !gr.lim.ok ? h('div', { class: 'hc-warn' }, gr.lim.kind === 'cg-missing' ? T('CG de despegue sin datos', 'No takeoff CG data') : gr.lim.kind === 'cg-low' || gr.lim.kind === 'cg-high' ? T('CG fuera de límites', 'CG out of limits') : T('Peso fuera de límites', 'Weight out of limits')) : null,
      h('div', { class: 'hc-gb' }, board, h('div', { class: 'hc-sws' }, sw('GPU', gr.gpu, 'gpu'), sw('ASU', gr.asu, 'asu'), sw(T('Calzos', 'Chocks'), gr.chocks, 'chocks'))));
  };

  const paintAll = () => { if (destroyed) return; paintFlight(); paintPerf(); paintWx(); paintGround(); };
  paintAll();

  // ── fuentes de datos
  const offStore = store.subscribe((_s, keys) => { if (keys.some((k) => ['flight', 'perf', 'settings'].includes(k))) { loadMetars(); paintAll(); } });
  const offXp = watchXPlane((x) => { g.xp = x; paintPerf(); paintGround(); });
  const offTel = telemetry.subscribe(() => {});
  const timer = setInterval(() => { if (!document.hidden) { paintFlight(); } }, 10000);
  const acarsTimer = setInterval(async () => { if (document.hidden || !g.xp?.online) return; g.cg = await acarsState(); paintGround(); }, 6000);
  async function loadMetars() {
    const ids = airports().map((a) => a.icao);
    if (!ids.length) return;
    try { Object.assign(metars, await fetchMetars(ids)); } catch { /* sin red: se queda el METAR del plan */ }
    if (!destroyed) paintWx();
  }
  loadMetars();
  const metarTimer = setInterval(() => { if (!document.hidden) loadMetars(); }, 300000);

  return { el: root, destroy() { destroyed = true; offStore(); offXp(); offTel(); clearInterval(timer); clearInterval(acarsTimer); clearInterval(metarTimer); } };
}
