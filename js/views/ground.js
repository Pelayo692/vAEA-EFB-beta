// Sección «Ground» de la app Zibo: diagrama cenital del B737-800 con puertas y equipos de handling que se pueden accionar.
import { h, svg, toast } from '../util.js';
import { note } from '../ui.js';
import { watchXPlane, sendXPlane } from '../xplane.js';
import { lang } from '../i18n.js';
import { weightOut, wUnit } from '../fmt.js';
import { store } from '../store.js';
import { callDeice } from '../deice.js';

const T = (es, en) => (lang === 'en' ? en : es);
const kg = (v) => `${Math.round(v).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES')} kg`;
const S = (tag, attrs, ...kids) => svg(tag, attrs, ...kids);
let task = 'board'; // tarea abierta: se recuerda al volver a la pantalla

const WING_MAX = 3897.8, TOTAL_MAX = 20800, CENTER_MAX = TOTAL_MAX - 2 * WING_MAX;

// Foto cenital del 737-800 (modelo y render propios). Todo va en metros: x desde el morro hacia la cola, y a la derecha del eje.
const VIEW = { x0: -12.5, x1: 42, y0: -23, y1: 23 };
const left = (y) => `${(((y - VIEW.y0) / (VIEW.y1 - VIEW.y0)) * 100).toFixed(2)}%`;
const top = (x) => `${(((x - VIEW.x0) / (VIEW.x1 - VIEW.x0)) * 100).toFixed(2)}%`;
const IMG = 'img/ground/';

// [id, lado, x, nombre completo, etiqueta]
const DOORS = [
  ['L1', -1, 5.0, T('Entrada delantera izq.', 'Forward left entry'), 'L1'], ['R1', 1, 5.0, T('Servicio delantera der.', 'Forward right service'), 'R1'],
  ['L2', -1, 31.4, T('Entrada trasera izq.', 'Aft left entry'), 'L2'], ['R2', 1, 31.4, T('Servicio trasera der.', 'Aft right service'), 'R2'],
  ['FwdCargo', 1, 9.3, T('Bodega delantera', 'Forward cargo'), T('Bodega 1', 'Hold 1')], ['AftCargo', 1, 26.6, T('Bodega trasera', 'Aft cargo'), T('Bodega 2', 'Hold 2')],
];

const ICONS = {
  gpu: 'M13 2 5 13.5h6L10 22l9-12.5h-6.4z', asu: 'M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12c0-4 1-6 3.5-6S18 9 12 12c4 0 6 1 6 3.500S15 18 12 12c0 4-1 6-3.500 6S6 15 12 12c-4 0-6-1-6-3.500S9 6 12 12',
  jetway: 'M2 17V9l12-2v11zM14 6h5a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-5M6 8.500v8M10 7.800v9M6 17v4M4 21h4', chocks: 'M9.500 4h5l4 14h-13zM3 20.500h18M8 11h8M7 15h10', fuel: 'M12 3s6.500 7 6.500 11.500a6.500 6.500 0 0 1-13 0C5.500 10 12 3 12 3zM9 15a3 3 0 0 0 3 3',
  tug: 'M2 16V9h7l3 4h8v3M7 17.500m-2.500 0a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0M17 17.500m-2.500 0a2.500 2.500 0 1 0 5 0a2.500 2.500 0 1 0-5 0M20 13h2.500', catering: 'M4 10h16M5 10l1.500 10h11L19 10M9 10V6a3 3 0 0 1 6 0v4M9.500 14v3M14.500 14v3', deice: 'M12 2v20M4 6.500l16 11M20 6.500l-16 11M12 6l-2.500-2.500M12 6l2.500-2.500M12 18l-2.500 2.500M12 18l2.500 2.500',
};
const ico = (n) => S('svg', { viewBox: '0 0 24 24', class: 'gx-ico', 'aria-hidden': 'true' }, S('path', { d: ICONS[n] }));

export function buildGround(flight) {
  const root = h('div', { class: 'gx' });
  const refs = { pic: {}, add: {}, hit: {}, door: {}, tile: {}, tab: {} };
  let stop = null;

  const act = async (msg, okText) => {
    const ok = await sendXPlane(msg);
    if (ok) { if (okText) toast(okText, 'ok'); } else toast(T('El plugin de X-Plane no responde.', 'The X-Plane plugin is not responding.'), 'error');
  };
  const catSpeed = () => { const v = store.get().settings.groundCateringSpeed; return ['real', 'fast', 'instant'].includes(v) ? v : 'real'; };
  // El finger se pone y se quita como la GPU, esté la puerta abierta o cerrada. Si no se ve ninguno que llegue se pide igual (por si es de otro complemento) y se avisa
  const jetway = () => {
    const jw = refs.s?.jetway;
    if (!jw) { toast(T('Actualiza el plugin de X-Plane para usar el finger.', 'Update the X-Plane plugin to use the jetway.'), 'error'); return; }
    if (['docked', 'coming'].includes(jw.st)) act({ a: 'jetway' }, T('El finger se retira.', 'Jetway retracting.'));
    else act({ a: 'jetway' }, jw.avail ? T('El finger va hacia el avión.', 'Jetway on its way.') : T('Pedido, pero no veo ningún finger que llegue a este stand.', 'Requested, but no jetway seems to reach this stand.'));
  };
  const EQUIP = {
    gpu: [T('GPU', 'GPU'), () => act({ a: 'gpu' })],
    asu: [T('Aire (ASU)', 'Air (ASU)'), () => act({ a: 'asu' })],
    jetway: [T('Finger', 'Jetway'), jetway],
    chocks: [T('Calzos y conos', 'Chocks, cones'), () => act({ a: 'chocks' })],
    fuel: [T('Combustible', 'Fuel truck'), () => act({ a: 'fuel_truck' })],
    tug: [T('Tractor', 'Tug'), () => act({ a: refs.s?.pb?.started ? 'pb_stop' : 'pb_start' })],
    catering: [T('Catering', 'Catering'), () => (refs.on?.catering ? act({ a: 'door_close', door: 'R2' }) : act({ a: 'catering', speed: catSpeed() }, T('Catering en marcha: puerta R2 abierta.', 'Catering started: door R2 open.')))],
    deice: [T('De-icing', 'De-icing'), () => callDeice()],
  };

  // ── Foto del avión con sus equipos encima
  const stage = h('div', { class: 'gx-stage' }, h('img', { class: 'gx-base', src: `${IMG}base.webp`, alt: T('Boeing 737-800 visto desde arriba en el stand', 'Boeing 737-800 on stand seen from above'), width: 1380, height: 1635, decoding: 'async' }));
  const pic = (id) => { refs.pic[id] = h('img', { class: `gx-pic p-${id}`, src: `${IMG}${id}.webp`, alt: '', decoding: 'async' }); stage.append(refs.pic[id]); };
  ['chocks', 'fuel', 'asu', 'gpu', 'tug', 'beltF', 'beltA', 'catering', 'stairs', 'stairsAft', 'jetway'].forEach(pic);

  // Combustible dentro de las alas y del depósito central
  const WL = '-2 14.6 -3.3 15.3 -15.6 21.7 -15.4 22.6 -5.8 20.1 -2 20';
  const pts = (str, m = 1) => { const n = str.split(' ').map(Number); let d = ''; for (let i = 0; i < n.length; i += 2) d += `${i ? 'L' : 'M'}${m * n[i]} ${n[i + 1]}`; return `${d}Z`; };
  const fuel = S('svg', { class: 'gx-tanks', viewBox: `${VIEW.y0} ${VIEW.x0} ${VIEW.y1 - VIEW.y0} ${VIEW.x1 - VIEW.x0}`, 'aria-hidden': 'true' },
    S('defs', {}, S('clipPath', { id: 'gxL' }, S('path', { d: pts(WL) })), S('clipPath', { id: 'gxR' }, S('path', { d: pts(WL, -1) }))),
    S('path', { d: pts(WL), class: 'edge' }), S('path', { d: pts(WL, -1), class: 'edge' }), S('rect', { x: -1.72, y: 14.6, width: 3.44, height: 5.6, rx: .35, class: 'edge' }),
    refs.fillL = S('rect', { x: -2, y: 13, width: 0, height: 11, 'clip-path': 'url(#gxL)' }), refs.fillR = S('rect', { x: 2, y: 13, width: 0, height: 11, 'clip-path': 'url(#gxR)' }), refs.fillC = S('rect', { x: -1.72, y: 20.2, width: 3.44, height: 0, rx: .35 }));
  const qty = (y, x) => h('span', { class: 'gx-qty', style: { left: left(y), top: top(x) } });
  refs.qL = qty(-7.6, 18.2); refs.qR = qty(7.6, 18.2); refs.qC = qty(0, 17.4);
  stage.append(fuel, refs.qL, refs.qR, refs.qC);

  // Zonas para tocar cada equipo: con el equipo fuera se ve «+ nombre»; con él puesto, se toca la foto
  const spot = (id, y, x, w, l, yAdd = y) => {
    const [name, fn] = EQUIP[id];
    refs.add[id] = h('button', { type: 'button', class: 'gx-add', style: { left: left(yAdd), top: top(x) }, 'aria-label': `${T('Poner', 'Connect')}: ${name}`, onClick: fn }, name);
    refs.hit[id] = h('button', { type: 'button', class: 'gx-hit', style: { left: left(y), top: top(x), width: `${(w / 46) * 100}%`, height: `${(l / 54.5) * 100}%` }, 'aria-label': `${T('Quitar', 'Remove')}: ${name}`, onClick: fn });
    stage.append(refs.hit[id], refs.add[id]);
  };
  spot('tug', 0, -7.4, 4.5, 8); spot('gpu', 5.4, 1.6, 4, 5); spot('fuel', 10.8, 10.6, 4, 11.5, 14); spot('asu', 11.6, 25, 4, 5, 14); spot('jetway', -5.6, .2, 8, 14); spot('catering', 7.2, 34.6, 0, 0); refs.hit.catering.remove();

  for (const [id, side, x, label, tag] of DOORS) {
    refs.door[id] = h('button', { type: 'button', class: `gx-door ${side < 0 ? 'l' : 'r'}`, style: { left: left(side * 1.86), top: top(x) }, 'aria-label': label, title: label,
      onClick: () => act({ a: (refs.s?.doors?.[id] || 0) > 0 ? 'door_close' : 'door_open', door: id }) }, h('i', {}), h('span', {}, tag));
    stage.append(refs.door[id]);
  }

  // ── Panel lateral
  refs.state = h('div', { class: 'gx-state' });
  refs.fuelTxt = h('div', { class: 'gd-ftxt' });
  refs.fuelBar = h('div', { class: 'gd-fbar' }, h('div', { class: 'gd-ffill' }), h('div', { class: 'gd-ftarget' }));
  refs.fuelSub = h('div', { class: 'muted gd-fsub' });
  const planFuel = flight?.ofp?.fuel?.ramp;
  const planKg = planFuel ? (flight?.ofp?.units === 'lb' ? planFuel * 0.45359237 : planFuel) : null;
  const unit = wUnit();
  const toKg = (v) => (unit === 'lb' ? v * 0.45359237 : v);
  const shown = (kgv) => Math.round(weightOut(kgv));
  refs.custom = h('input', { class: 'gd-in', type: 'number', inputmode: 'numeric', min: '0', max: String(Math.round(weightOut(TOTAL_MAX))), step: '100', placeholder: String(shown(planKg || 8000)), 'aria-label': T('Combustible a pedir', 'Fuel to request') });
  const requestCustom = () => {
    const v = Number(refs.custom.value);
    if (!Number.isFinite(v) || v <= 0) { toast(T('Escribe la cantidad de combustible que quieres.', 'Enter the amount of fuel you want.'), 'error'); refs.custom.focus(); return; }
    const k = Math.min(TOTAL_MAX, toKg(v));
    act({ a: 'fuel', kg: Math.round(k), speed: store.get().settings.groundFuelSpeed === 'long' ? 'long' : 'real' }, `${T('Camión pedido', 'Truck requested')}: ${shown(k).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES')} ${unit}`);
  };
  refs.custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') requestCustom(); });
  // ── Embarque: pasajeros y bodegas, con el plan de SimBrief o cantidades libres
  const ofpW = flight?.ofp?.weights || {};
  const toKgOfp = (v) => (flight?.ofp?.units === 'lb' ? v * 0.45359237 : v);
  const planPax = Number.isFinite(Number(flight?.pax)) && flight?.pax != null ? Math.round(Number(flight.pax)) : (ofpW.pax ?? null);
  let planHold = null;
  if (ofpW.payload != null && ofpW.pax != null && ofpW.paxWeight) planHold = Math.max(0, Math.round(toKgOfp(ofpW.payload - ofpW.pax * ofpW.paxWeight)));
  else if (ofpW.cargo != null) planHold = Math.round(toKgOfp((ofpW.cargo || 0) + (ofpW.bags || 0) * (ofpW.bagWeight || 0)));
  const gs = store.get().settings;
  let speed = ['real', 'fast', 'instant'].includes(gs.groundBoardSpeed) ? gs.groundBoardSpeed : 'real';
  refs.bPax = h('input', { class: 'gd-in', type: 'number', inputmode: 'numeric', min: '0', max: '400', step: '1', placeholder: String(planPax ?? 150), 'aria-label': T('Pasajeros', 'Passengers') });
  refs.bCargo = h('input', { class: 'gd-in', type: 'number', inputmode: 'numeric', min: '0', step: '100', placeholder: String(shown(planHold ?? 2000)), 'aria-label': T('Carga', 'Cargo') });
  refs.bSpeed = h('div', { class: 'gd-seg', role: 'group', 'aria-label': T('Velocidad', 'Speed') }, [['real', T('Realista', 'Realistic')], ['fast', T('Rápido', 'Fast')], ['instant', T('Instantáneo', 'Instant')]].map(([v, l]) =>
    h('button', { type: 'button', class: v === speed ? 'on' : '', 'data-v': v, onClick: (e) => { speed = v; for (const b of refs.bSpeed.children) b.classList.toggle('on', b === e.currentTarget); } }, l)));
  const board = (what, pax, cargo, msg) => {
    const m = { a: 'board', what, speed };
    if (pax != null) m.pax = Math.round(pax);
    if (cargo != null) m.cargo = Math.round(cargo);
    act(m, msg);
  };
  const fromInputs = (what) => {
    const px = refs.bPax.value === '' ? planPax : Number(refs.bPax.value);
    const cg = refs.bCargo.value === '' ? planHold : toKg(Number(refs.bCargo.value));
    if ((what !== 'cargo' && !Number.isFinite(px)) || (what !== 'pax' && !Number.isFinite(cg))) { toast(T('Escribe cuántos pasajeros y cuánta carga quieres, o usa el plan de SimBrief.', 'Enter how many passengers and how much cargo you want, or use the SimBrief plan.'), 'error'); return; }
    board(what, what === 'cargo' ? null : px, what === 'pax' ? null : cg, T('Embarque en marcha.', 'Boarding started.'));
  };
  refs.bState = h('div', { class: 'gd-board' });
  refs.bBtns = h('div', { class: 'gd-bbtns' },
    planPax != null || planHold != null
      ? h('button', { class: 'btn primary', type: 'button', onClick: () => board('all', planPax ?? 0, planHold ?? 0, T('Embarque del plan en marcha.', 'Planned boarding started.')) }, `${T('Plan de SimBrief', 'SimBrief plan')} · ${planPax ?? 0} pax · ${kg(planHold ?? 0)}`)
      : h('p', { class: 'muted' }, T('Sin plan de SimBrief no hay cantidades predeterminadas.', 'Without a SimBrief plan there are no default amounts.')),
    h('div', { class: 'gd-custom' }, h('label', { class: 'gd-lab' }, T('Pasajeros', 'Passengers'), refs.bPax), h('label', { class: 'gd-lab' }, `${T('Carga', 'Cargo')} (${unit})`, refs.bCargo)),
    h('div', { class: 'gd-bgo' },
      h('button', { class: 'btn', type: 'button', onClick: () => fromInputs('all') }, T('Todo', 'All')),
      h('button', { class: 'btn', type: 'button', onClick: () => fromInputs('pax') }, T('Solo pasajeros', 'Passengers only')),
      h('button', { class: 'btn', type: 'button', onClick: () => fromInputs('cargo') }, T('Solo carga', 'Cargo only')),
      h('button', { class: 'btn ghost', type: 'button', onClick: () => board('all', 0, 0, T('Desembarcando.', 'Deboarding.')) }, T('Vaciar avión', 'Empty aircraft')),
      h('button', { class: 'btn ghost', type: 'button', onClick: () => act({ a: 'board_stop' }, T('Embarque detenido.', 'Boarding stopped.')) }, T('Parar', 'Stop'))));
  const bar = (label, now, tgt, max, txt) => h('div', { class: 'gd-brow' }, h('div', { class: 'gd-bhead' }, h('span', {}, label), h('b', {}, txt)),
    h('div', { class: 'gd-fbar' }, h('div', { class: 'gd-ffill', style: { width: `${Math.min(100, (now / max) * 100)}%` } }), h('div', { class: 'gd-ftarget', style: { left: tgt > 0 ? `${Math.min(100, (tgt / max) * 100)}%` : '-10px' } })));
  const eta = (b) => {
    if (!b.active) return '';
    if (b.wait > 0) return `${T('Empieza en', 'Starts in')} ${b.wait} s`;
    const rp = b.speed === 'fast' ? 1.2 : b.speed === 'real' ? 0.2 : 1e9, rc = b.speed === 'fast' ? 24 : b.speed === 'real' ? 4 : 1e9;
    const sec = Math.max(Math.abs(b.paxTarget - b.pax) / rp, Math.abs(b.cargoTarget - b.cargo) / rc);
    return sec < 1.5 ? '' : `${T('Quedan', 'Remaining')} ≈ ${Math.floor(sec / 60)} min ${String(Math.round(sec % 60)).padStart(2, '0')} s`;
  };
  const paintBoard = (b) => refs.bState.replaceChildren(
    bar(T('Pasajeros', 'Passengers'), b.pax, b.active ? b.paxTarget : 0, b.paxMax, `${b.pax} / ${b.paxMax}${b.active ? ` → ${b.paxTarget}` : ''}`),
    bar(T('Carga y equipaje', 'Cargo and baggage'), b.cargo, b.active ? b.cargoTarget : 0, b.cargoMax, `${Math.round(b.cargo).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES')} kg${b.active ? ` → ${Math.round(b.cargoTarget).toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES')}` : ''}`),
    b.active ? h('div', { class: 'gd-truck' }, refs.s?.jetway?.st === 'coming' && b.by === 'jetway' ? `${T('Esperando al finger…', 'Waiting for the jetway…')} ${refs.s.jetway.remain} s` : `${b.by === 'jetway' ? T('Embarcando por el finger…', 'Boarding via jetway…') : T('Embarcando…', 'Boarding…')} ${eta(b)}`) : h('div', { class: 'muted' }, T('Parado.', 'Idle.')));
  refs.paintBoard = paintBoard;

  // ── Plan en el tablet del Zibo: el plugin lo mantiene al día solo; desde el FMC se usa el UPLINK de siempre
  refs.upState = h('div', { class: 'gd-up' });
  let sentUser = '';
  const hhmm = (ms) => (ms ? new Date(ms * 1000).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'es-ES', { hour: '2-digit', minute: '2-digit' }) : '—');
  refs.paintUplink = (u) => {
    const user = (store.get().settings.simbriefUser || '').trim();
    // Se le pasa el usuario de SimBrief al plugin una vez; luego trabaja solo
    if (u && user && u.user !== user && sentUser !== user) { sentUser = user; sendXPlane({ a: 'uplink', user }); }
    const row = (k, v) => h('div', { class: 'gd-lrow' }, h('span', {}, k), h('b', {}, v));
    if (!user) { refs.upState.replaceChildren(h('p', { class: 'muted' }, T('Pon tu usuario o ID de SimBrief en Ajustes para que el Zibo reciba el plan.', 'Set your SimBrief username or ID in Settings so the Zibo gets the plan.'))); return; }
    refs.upState.replaceChildren(
      row(T('Plan', 'Plan'), u?.origin && u?.destination ? `${u.origin} → ${u.destination} · ${hhmm(u.ofpAt)}` : T('Esperando el plan de SimBrief…', 'Waiting for the SimBrief plan…')),
      row(T('Tiempo de llegada', 'Arrival weather'), u?.metarAt ? `${u.destination} · ${hhmm(u.metarAt)} · ${u.wxSrc || '—'}` : '—'),
      u?.err ? h('div', { class: 'gd-err-txt gd-fsub' }, u.err) : '',
      h('p', { class: 'muted gd-fsub' }, T('Se actualiza solo. En el avión pide el plan, los vientos y el tiempo con UPLINK en el FMC o en el tablet.', 'It updates by itself. In the aircraft request the plan, winds and weather with UPLINK on the FMC or tablet.')));
  };

  // ── Equipos: un botón por cada uno, con su estado escrito
  const tiles = h('div', { class: 'gx-tiles' }, ...Object.entries(EQUIP).map(([id, [name, fn]]) => {
    refs.tile[id] = h('button', { type: 'button', class: 'gx-tile', 'aria-pressed': 'false', onClick: fn }, ico(id), h('b', {}, name), h('span', {}, '—'));
    return refs.tile[id];
  }));

  // ── Resumen y, debajo, una sola tarea a la vez
  const fig = (k) => { const v = h('b', {}, '—'), t = h('span', {}, k); refs[`f_${k}`] = v; return h('div', {}, t, v); };
  const FK = { fuel: T('Combustible', 'Fuel'), pax: T('Pasajeros', 'Passengers'), cargo: T('Carga', 'Cargo'), gw: T('Peso total', 'Gross weight') };
  const figures = h('div', { class: 'gx-figs' }, ...Object.values(FK).map(fig));

  const TASKS = {
    board: [T('Embarque', 'Boarding'), h('div', { class: 'stack' }, refs.bState, refs.bSpeed, refs.bBtns)],
    fuel: [T('Combustible', 'Fuel'), h('div', { class: 'stack' },
      refs.fuelTxt, refs.fuelBar,
      planKg
        ? h('button', { class: 'btn primary', type: 'button', onClick: () => { refs.custom.value = String(shown(planKg)); act({ a: 'fuel', kg: planKg, speed: store.get().settings.groundFuelSpeed === 'long' ? 'long' : 'real' }, T('Camión pedido con el combustible del plan.', 'Truck requested with the planned fuel.')); } }, `${T('Combustible del plan', 'Planned fuel')} · ${kg(planKg)}`)
        : h('p', { class: 'muted' }, T('Sin plan de SimBrief no hay cantidad predeterminada.', 'Without a SimBrief plan there is no default amount.')),
      h('div', { class: 'gd-custom' }, refs.custom, h('span', { class: 'gd-unit' }, unit), h('button', { class: 'btn', type: 'button', onClick: requestCustom }, T('Pedir esta cantidad', 'Request this amount'))))],
    push: [T('Pushback', 'Pushback'), h('div', { class: 'gd-pb' },
      h('button', { class: 'btn', type: 'button', onClick: () => act({ a: 'pb_planner' }) }, T('Planificar', 'Plan')),
      h('button', { class: 'btn primary', type: 'button', onClick: () => act({ a: 'pb_start' }) }, T('Iniciar', 'Start')),
      h('button', { class: 'btn', type: 'button', onClick: () => act({ a: 'pb_disconnect' }) }, T('Desconectar', 'Disconnect')),
      h('button', { class: 'btn', type: 'button', onClick: () => act({ a: 'pb_reconnect' }) }, T('Reconectar', 'Reconnect')),
      h('button', { class: 'btn ghost', type: 'button', onClick: () => act({ a: 'pb_stop' }) }, T('Parar', 'Stop')))],
    plan: [T('Plan en el Zibo', 'Plan on the Zibo'), refs.upState],
  };
  const body = h('div', { class: 'gx-task', role: 'tabpanel' });
  const pickTask = (id) => {
    task = id;
    for (const [k, b] of Object.entries(refs.tab)) b.setAttribute('aria-selected', String(k === id));
    body.replaceChildren(TASKS[id][1]);
  };
  const tabs = h('div', { class: 'gx-tabs', role: 'tablist' }, ...Object.entries(TASKS).map(([id, [name]]) => refs.tab[id] = h('button', { type: 'button', role: 'tab', onClick: () => pickTask(id) }, name)));
  pickTask(TASKS[task] ? task : 'board');

  root.append(h('div', { class: 'gx-left' }, stage, refs.state),
    h('div', { class: 'gx-right' }, figures, tiles, h('section', { class: 'panel' }, tabs, body)));

  const paint = (x) => {
    const s = x.state;
    refs.s = x.online ? s : null;
    const hint = x.paired === false
      ? T('Este dispositivo no está emparejado. Ve a Ajustes › Simulador, copia tu código y ponlo en AEA Connect.', 'This device is not paired. Go to Settings › Simulator, copy your code and enter it in AEA Connect.')
      : T('Abre X-Plane con el plugin AEA Ground. Para usarlo desde el móvil hace falta AEA Connect instalado con tu código de la EFB.', 'Open X-Plane with the AEA Ground plugin. To use it from your phone you need AEA Connect installed with your EFB code.');
    refs.state.replaceChildren(x.online
      ? h('span', { class: 'gd-ok' }, `${T('Conectado a X-Plane', 'Connected to X-Plane')}${x.via === 'cloud' ? ` ${T('(por la nube)', '(via cloud)')}` : ''} · ${String(s.acf || '').replace(/\.acf$/i, '')}`)
      : note(h('span', {}, h('b', {}, T('Sin conexión con X-Plane. ', 'No connection to X-Plane. ')), hint), 'warn'));
    root.classList.toggle('off', !x.online);
    if (!x.online) return;
    const f = s.fuel, D = s.doors || {}, jw = s.jetway; // los plugins de antes no mandan «jetway»
    for (const [id] of DOORS) { const v = D[id] || 0; refs.door[id].classList.toggle('open', v > 0); refs.door[id].classList.toggle('moving', v > 0 && v < 0.99); }
    const on = refs.on = { gpu: !!s.gpu?.on, asu: !!s.asu, jetway: !!jw && jw.st !== 'free', chocks: !!s.chocks, fuel: !!f.truck, tug: !!s.pb?.started, catering: !!s.catering?.active || D.R2 > 0, deice: false };
    const show = { ...on, stairs: !!s.stairs && !on.jetway, stairsAft: !!s.stairsAft, beltF: D.FwdCargo > 0, beltA: D.AftCargo > 0 };
    for (const [id, el] of Object.entries(refs.pic)) el.classList.toggle('on', !!show[id]);
    refs.pic.jetway.classList.toggle('moving', !!jw && ['coming', 'leaving'].includes(jw.st));
    for (const id of Object.keys(refs.add)) { refs.add[id].hidden = on[id]; if (id !== 'catering') refs.hit[id].hidden = !on[id]; }
    const mmss = (v) => `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`;
    const word = {
      gpu: on.gpu ? T('Conectada', 'Connected') : T('Retirada', 'Removed'), asu: on.asu ? T('Conectado', 'Connected') : T('Retirado', 'Removed'),
      jetway: !jw ? T('Falta el plugin nuevo', 'Needs new plugin') : jw.st === 'coming' ? `${T('En camino', 'On its way')} ${mmss(jw.remain)}` : jw.st === 'leaving' ? `${T('Se retira', 'Retracting')} ${mmss(jw.remain)}` : jw.st === 'docked' ? T('En la L1', 'At L1') : jw.busy ? T('Buscando', 'Searching') : jw.avail ? T('Disponible', 'Available') : T('No hay aquí', 'None here'),
      chocks: on.chocks ? T('Puestos', 'In place') : T('Quitados', 'Removed'), fuel: on.fuel ? T('En el avión', 'At aircraft') : T('Retirado', 'Away'),
      tug: on.tug ? T('En marcha', 'Running') : T('Retirado', 'Away'), catering: s.catering?.active ? mmss(s.catering.remain) : on.catering ? T('En la R2', 'At R2') : T('Retirado', 'Away'), deice: T('Pedir', 'Request'),
    };
    for (const [id, el] of Object.entries(refs.tile)) { el.classList.toggle('on', on[id]); el.setAttribute('aria-pressed', String(on[id])); el.lastChild.textContent = word[id]; }
    // Los depósitos se llenan desde el fuselaje hacia la punta
    const wing = (v) => ((Math.min(v, WING_MAX) / WING_MAX) * 13.6).toFixed(2);
    refs.fillL.setAttribute('width', wing(f.left)); refs.fillL.setAttribute('x', (-2 - wing(f.left)).toFixed(2)); refs.fillR.setAttribute('width', wing(f.right));
    const ch = (Math.min(f.center, CENTER_MAX) / CENTER_MAX) * 5.6;
    refs.fillC.setAttribute('y', (20.2 - ch).toFixed(2)); refs.fillC.setAttribute('height', ch.toFixed(2));
    refs.qL.textContent = kg(f.left); refs.qR.textContent = kg(f.right); refs.qC.textContent = kg(f.center);
    refs.fuelTxt.replaceChildren(h('b', {}, kg(f.total)), f.req > 0 ? h('span', { class: 'muted' }, ` → ${kg(f.req)} ${T('pedidos', 'requested')}`) : '', f.truck ? h('span', { class: 'gd-truck' }, ` · ${T('camión en el avión', 'truck at the aircraft')}`) : '');
    refs.fuelBar.firstChild.style.width = `${Math.min(100, (f.total / TOTAL_MAX) * 100)}%`;
    refs.fuelBar.lastChild.style.left = f.req > 0 ? `${Math.min(100, (f.req / TOTAL_MAX) * 100)}%` : '-10px';
    refs[`f_${FK.fuel}`].textContent = kg(f.total); refs[`f_${FK.gw}`].textContent = kg(s.weight);
    if (s.board) { refs.paintBoard(s.board); refs[`f_${FK.pax}`].textContent = `${s.board.pax} / ${s.board.paxMax}`; refs[`f_${FK.cargo}`].textContent = kg(s.board.cargo); }
    refs.paintUplink(s.uplink);
  };

  stop = watchXPlane(paint);
  root.cleanup = () => stop && stop();
  return root;
}
