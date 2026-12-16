// Flight en widgets: cada piloto elige qué ve y de qué tamaño. La pantalla se guarda en Ajustes
// (y viaja con la nube como el resto de preferencias), así que se queda igual de un vuelo a otro.
// Al tocar un widget se abre su sección completa (las de siempre: Pistas, Plan, Briefing…).
import { h, svg, clear, icon } from '../util.js';
import { panel, empty } from '../ui.js';
import { fmtNum, fmtDur, fmtZ, fmtPressure, weightOut, wUnit } from '../fmt.js';
import { runwayHeading } from '../calc.js';
import { CATEGORY_LABEL } from '../metar.js';
import { classifyNotam, activeNotams, brief } from '../notams.js';
import { lang } from '../i18n.js';
import { callDeice } from '../deice.js';
import { statusChip, statusIcon } from '../status.js';
import { alertTone } from '../alerts.js';
import { shownName } from '../streamer.js';

const T = (es, en) => (lang === 'en' ? en : es);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const CATC = { VFR: '#1f9d63', MVFR: '#3f7fe0', IFR: '#d9363e', LIFR: '#b03fc4' };
const PLANE = 'M15 0 L5 -2.6 L-1 -12 L-5 -12 L-2 -2.6 L-10 -2.6 L-13 -7 L-16 -7 L-14 0 L-16 7 L-13 7 L-10 2.6 L-2 2.6 L-5 12 L-1 12 L5 2.6 Z';
const lvl = (ft) => (!isNum(ft) ? '–' : ft >= 10000 ? `FL${String(Math.round(ft / 100)).padStart(3, '0')}` : `${fmtNum(Math.round(ft / 100) * 100)} ft`);

/** Pantalla por defecto: la que ve un piloto nuevo y la que vuelve con «Restaurar». */
export const DEFAULT_WIDGETS = [
  { id: 'horario', size: 's' }, { id: 'perfil', size: 'w' }, { id: 'briefing', size: 's' },
  { id: 'salida', size: 's' }, { id: 'llegada', size: 's' }, { id: 'combustible', size: 's' }, { id: 'pesos', size: 's' },
  { id: 'notam', size: 's' }, { id: 'atc', size: 's' }, { id: 'tiempo', size: 's' }, { id: 'ofp', size: 's' },
];
const SIZE_TXT = { s: '1×1', w: '2×1', t: '1×2', l: '2×2' };
/** Colores que se pueden elegir para cada widget (el primero, «auto», es el suyo). */
const HUES = [null, '#4a63d8', '#8a55cf', '#c2358e', '#d9363e', '#f08a24', '#e8a100', '#1f9d63', '#19a7a0', '#3fa6e0', '#7a849e'];

const MON = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'], MONE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmz = (ms) => { const d = new Date(ms); return `${d.getUTCDate()} ${(lang === 'en' ? MONE : MON)[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}Z`; };

/** Catálogo de widgets con su vista pequeña y, si la sección de siempre no basta, su detalle propio.
 *  c: { flight, route, live, aps, wxCard, rwyInfo, comps, getSign, tailOf, metarRaw, tafRaw, atcPanel, state, phase, … } */
function catalog(c) {
  const { flight, route } = c;
  const o = flight.ofp || {}, u = o.units || 'kg', W8 = (v) => (isNum(v) ? weightOut(v, u) : null), unit = wUnit();
  const t = o.times || {};
  const pts = (route?.pts || []).filter((p) => isNum(p.altFt));
  const total = route?.total || 0;
  const tod = [...pts].reverse().find((p) => /^TOD$/i.test(p.ident)), toc = pts.find((p) => /^TOC$/i.test(p.ident));
  const planAt = (nm) => {
    const f = pts.filter((p) => isNum(p.ref?.fuelRem)); if (f.length < 2) return null;
    let i = 1; while (i < f.length - 1 && f[i].cum < nm) i++;
    const a = f[i - 1], b = f[i], k = b.cum > a.cum ? Math.max(0, Math.min(1, (nm - a.cum) / (b.cum - a.cum))) : 0;
    return a.ref.fuelRem + (b.ref.fuelRem - a.ref.fuelRem) * k;
  };
  const ap = (role) => (c.aps || []).find((a) => a.role === role);
  const catBadge = (m) => (m?.category && m.category !== 'UNK' ? h('span', { class: 'fwd-cat', style: { background: CATC[m.category] || '#5b6aa8' } }, CATEGORY_LABEL[m.category] || m.category) : null);
  const line = (...k) => h('div', { class: 'fwd-s' }, ...k);
  const sline = (lv, ...k) => h('div', { class: 'fwd-s st-line' }, statusChip(lv, ...k));
  const big = (txt, cls = '') => h('b', { class: `fwd-v ${cls}` }, txt);

  function rose(hdg, wind, sz) {
    return svg('svg', { viewBox: '0 0 150 150', width: sz, height: sz, class: 'fwd-rose', 'aria-hidden': 'true' },
      svg('circle', { cx: 75, cy: 77, r: 60, class: 'r' }), ...Array.from({ length: 12 }, (_, i) => svg('line', { x1: 75, y1: 17, x2: 75, y2: i % 3 ? 22 : 26, class: 't', transform: `rotate(${i * 30} 75 77)` })), svg('text', { x: 75, y: 13, 'text-anchor': 'middle', class: 'n' }, 'N'),
      hdg !== null ? svg('g', { transform: `rotate(${hdg} 75 77)` }, svg('rect', { x: 64, y: 28, width: 22, height: 98, rx: 3, class: 'rw' }), svg('line', { x1: 75, y1: 36, x2: 75, y2: 108, stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '7 6' })) : null,
      wind && !wind.vrb && isNum(wind.dir) ? svg('g', { transform: `rotate(${wind.dir} 75 77)` }, svg('path', { d: 'M75 20 V60 M75 63 L67 51 M75 63 L83 51', class: 'w' })) : null);
  }

  // ── Catálogo ──────────────────────────────────────────────────────────────
  const rwyOf = (a) => (c.rwyOf ? c.rwyOf(a) : (c.rwyInfo(a)?.has ? c.rwyInfo(a).list[0] : a.a?.rwy || ''));
  const wtxt = (w) => (w ? `${w.vrb ? 'VRB' : String(w.dir).padStart(3, '0')}/${w.spd}${w.gust ? `G${w.gust}` : ''} kt` : '–');
  const ROSE = { s: 76, w: 92, t: 128, l: 190 };
  const CAT = {
    horario: { ic: 'clock', hue: '#4a63d8', fill: 'solid', t: T('Horario', 'Schedule'), d: T('Calzos, despegue y llegada prevista', 'Blocks, takeoff and estimated arrival'), sizes: ['s', 'w', 't'], tab: 'horarios',
      render(size) {
        const lab = h('div', { class: 'fwd-l' }), v = big('–'), s1 = line(), s2 = line(), tl = h('ol', { class: `fwd-tl${size === 't' ? ' v' : ''}` });
        const paintTl = (st) => {
          const ms = [[T('Calzos fuera', 'Off blocks'), t.schedOut, st.air || st.arrived], [T('Despegue', 'Takeoff'), t.estOff, st.air || st.arrived], [T('Aterrizaje', 'Landing'), st.arrived ? st.onAt : st.eta || t.estOn, st.arrived], [T('Calzos dentro', 'On blocks'), t.schedIn, false]].filter((x) => x[1]);
          clear(tl); ms.forEach(([n, at, dn]) => tl.append(h('li', { class: dn ? 'done' : '' }, h('i', {}), h('span', {}, n), h('b', {}, fmtZ(at)))));
        };
        const upd = () => {
          const st = c.state();
          if (size !== 's') paintTl(st);
          if (st.arrived) { lab.textContent = T('En destino', 'At destination'); v.textContent = fmtZ(st.onAt); s1.textContent = T('Aterrizaje', 'Landing'); s2.textContent = t.schedIn ? `${T('Calzos dentro previstos', 'Scheduled on blocks')} ${fmtZ(t.schedIn)}` : ''; return; }
          if (st.air && st.eta) {
            lab.textContent = T('Aterrizaje previsto', 'Estimated landing'); v.textContent = fmtZ(st.eta);
            s1.textContent = st.diff === null ? '' : st.diff === 0 ? T('a la hora del plan', 'on plan') : st.diff < 0 ? T(`${-st.diff} min antes`, `${-st.diff} min early`) : T(`${st.diff} min tarde`, `${st.diff} min late`);
            s1.className = `fwd-s ${st.diff !== null && st.diff > 5 ? 'bad' : 'good'}`;
            s2.textContent = st.p ? `${T('Restan', 'Remaining')} ${fmtNum(Math.round(st.p.dtg))} NM` : ''; return;
          }
          const std = t.schedOut; lab.textContent = T('Calzos fuera', 'Off blocks');
          if (!std) { v.textContent = '–'; s1.textContent = T('El plan no trae hora', 'No time in the plan'); return; }
          const m = Math.round((std - Date.now()) / 60000), a = Math.abs(m), txt = a >= 600 ? `${Math.floor(a / 60)} h` : a >= 60 ? `${Math.floor(a / 60)} h ${a % 60} min` : `${a} min`;
          v.textContent = m >= 0 ? T(`en ${txt}`, `in ${txt}`) : T(`hace ${txt}`, `${txt} ago`);
          s1.className = 'fwd-s'; s1.textContent = fmtZ(std);
          s2.textContent = size === 's' && t.schedIn ? `${T('Calzos dentro', 'On blocks')} ${fmtZ(t.schedIn)}` : '';
        };
        upd();
        return { body: h('div', { class: `fwd-hr ${size}` }, h('div', {}, lab, v, s1, s2), size === 's' ? null : tl), update: upd };
      } },
    perfil: { ic: 'chart', hue: '#8a55cf', t: T('Perfil del vuelo', 'Flight profile'), d: T('Perfil vertical y posición del avión', 'The flight from the side, with your aircraft'), sizes: ['w', 'l', 's'], tab: 'perfil',
      render(size) {
        if (pts.length < 3 || !total) return { body: line(T('El plan no trae altitudes por punto.', 'The plan has no altitudes per point.')) };
        const W = 1000, H = 300, top = Math.max(10000, ...pts.map((p) => p.altFt)) * 1.12;
        const X = (nm) => (W * nm) / total, Y = (ft) => H - (H * Math.max(0, ft)) / top, px = (nm) => `${((100 * nm) / total).toFixed(2)}%`, py = (ft) => `${((100 * Y(ft)) / H).toFixed(2)}%`;
        let ln = ''; pts.forEach((p, i) => { ln += `${i ? ' L' : 'M'}${X(p.cum).toFixed(1)} ${Y(p.altFt).toFixed(1)}`; });
        const area = `M0 ${H} L${ln.slice(1)} L${W} ${H} Z`, gid = `fwg${size}${Math.random().toString(36).slice(2, 6)}`;
        const clipR = svg('rect', { x: 0, y: 0, width: W, height: H });
        const ch = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'fwp-svg', role: 'img', 'aria-label': T('Perfil del vuelo', 'Flight profile') },
          svg('defs', {}, svg('linearGradient', { id: gid, x1: 0, x2: 1 }, svg('stop', { offset: '0', 'stop-color': '#4a63d8' }), svg('stop', { offset: '.45', 'stop-color': '#8a55cf' }), svg('stop', { offset: '.72', 'stop-color': '#d6409f' }), svg('stop', { offset: '1', 'stop-color': '#e8a100' })),
            svg('clipPath', { id: `${gid}c` }, clipR)),
          [.25, .5, .75].map((k) => svg('line', { x1: 0, x2: W, y1: H * k, y2: H * k, class: 'gr', 'vector-effect': 'non-scaling-stroke' })),
          svg('path', { d: area, fill: `url(#${gid})`, opacity: '.28' }), svg('path', { d: area, fill: `url(#${gid})`, 'clip-path': `url(#${gid}c)` }),
          svg('path', { d: ln, class: 'tl', 'vector-effect': 'non-scaling-stroke' }));
        // En grande se ven también los puntos del plan con su nombre (sin pisarse).
        const named = size === 'l' ? (() => { let last = -1e9; return pts.filter((p) => !/^(TOC|TOD)$/i.test(p.ident) && p.cum > total * 0.04 && p.cum < total * 0.96 && /^[A-Z]{3,5}$/.test(p.ident || '')).filter((p) => { const ok = p.cum - last > total / 9; if (ok) last = p.cum; return ok; }); })() : [];
        const fixes = named.map((p) => h('span', { class: 'fwp-x', style: { left: px(p.cum), top: py(p.altFt) } }, h('i', {}), h('em', {}, p.ident)));
        const marks = [toc, tod].filter(Boolean).map((p) => h('span', { class: 'fwp-m', style: { left: px(p.cum), top: py(p.altFt) } }, h('i', {}), h('b', {}, `${p.ident.toUpperCase()}${p === toc && size !== 's' ? ` ${lvl(p.altFt)}` : ''}`)));
        const plane = h('span', { class: 'fwp-pl', style: { display: 'none' } }, svg('svg', { viewBox: '-17 -13 34 26', width: 30, height: 23, 'aria-hidden': 'true' }, svg('path', { d: PLANE })));
        const wrap = h('div', { class: 'fwp' }, ch, ...fixes, ...marks, plane);
        const foot = h('div', { class: 'fwp-f' }, h('b', {}, flight.dep.icao || ''), size === 's' ? h('span', {}, o.cruiseAlt ? lvl(o.cruiseAlt) : '') : h('span', {}, `${fmtNum(Math.round(o.distNm || total))} NM${o.cruiseAlt ? ` · ${lvl(o.cruiseAlt)}` : ''}`), h('b', {}, flight.arr.icao || ''));
        const wp = pts.map((p) => c.tailOf(p.ref)).filter(isNum), avg = wp.length ? wp.reduce((a, b) => a + b, 0) / wp.length : null;
        const stats = size === 'l' ? h('div', { class: 'fwd-chips' }, ...[[T('En ruta', 'En route'), t.eteS ? fmtDur(t.eteS) : null], ['TOC', toc ? `${fmtNum(Math.round(toc.cum))} NM` : null], ['TOD', tod ? `${fmtNum(Math.round(total - tod.cum))} NM ${T('antes', 'out')}` : null],
          [T('Viento medio', 'Average wind'), isNum(avg) ? `${avg >= 0 ? T('cola', 'tail') : T('cara', 'head')} ${fmtNum(Math.abs(Math.round(avg)))} kt` : null]].filter((x) => x[1]).map(([k, val]) => h('span', {}, h('small', {}, k), h('b', {}, val)))) : null;
        const upd = () => {
          const st = c.state();
          if (st.air && st.p) { clipR.setAttribute('width', X(st.p.along).toFixed(1)); plane.style.display = ''; plane.style.left = px(st.p.along); plane.style.top = py(isNum(st.d?.altFt) ? st.d.altFt : 0); }
          else { clipR.setAttribute('width', W); plane.style.display = 'none'; }
        };
        upd();
        return { body: h('div', { class: 'fwp-b' }, wrap, foot, stats), update: upd };
      } },
    briefing: { ic: 'check', hue: '#e8a100', t: 'Briefing', d: T('Si está firmado o falta firmarlo', 'Whether it is signed'), sizes: ['s', 'w'], tab: 'briefing',
      render(size) {
        const sg = c.getSign(flight);
        if (sg) return { lock: true, hue: '#1f9d63', body: h('div', {}, big(T('Firmado', 'Signed')), line(fmtZ(sg.at)), sg.name ? line(sg.name) : null, sline('ok', T('En orden', 'All set')), size === 'w' ? line(T('Si cambias de plan, habrá que volver a firmarlo.', 'A new plan will need a new signature.')) : null) };
        const slot = h('div', { class: 'fwd-s st-line' });
        let was = null;
        const paint = () => {
          const mv = (c.state().d?.gsKt || 0) > 2, lv = mv ? 'stop' : 'warn';
          if (lv === was) return;
          if (lv === 'stop') alertTone('stop');
          was = lv; clear(slot);
          slot.append(statusChip(lv, lv === 'stop' ? T('Firma el briefing ya', 'Sign the briefing now') : T('Fírmalo antes de salir', 'Sign it before leaving')));
        };
        paint();
        return { lock: true, hue: '#f0a400', body: h('div', {}, big(T('Sin firmar', 'Not signed')), slot, line(T('Toca para abrirlo.', 'Tap to open it.'))), update: paint };
      } },
    salida: { ic: 'flight', hue: '#19a7a0', t: T('Salida', 'Departure'), d: T('Pista, viento y QNH de salida', 'Departure runway, wind and QNH'), sizes: ['s', 'w', 't', 'l'], tab: 'pistas', render: (size) => airport('dep', size) },
    llegada: { ic: 'ground', hue: '#6a6ff0', t: T('Llegada', 'Arrival'), d: T('Pista, viento y QNH de destino', 'Arrival runway, wind and QNH'), sizes: ['s', 'w', 't', 'l'], tab: 'pistas', render: (size) => airport('arr', size) },
    combustible: { ic: 'bolt', hue: '#f08a24', t: T('Combustible', 'Fuel'), d: T('Al despegue y, en vuelo, real contra el plan', 'At takeoff and, in flight, actual vs plan'), sizes: ['s', 'w', 't'], tab: 'plan', sub: 'fuel',
      render(size) {
        const fu = o.fuel || {}, v = big('–'), s1 = line(), s2 = line(), C = 2 * Math.PI * 40, rs = { s: 62, w: 104, t: 128 }[size] || 92;
        const ALL = [['#9aa6d6', T('rodaje', 'taxi'), fu.taxi], ['#4a63d8', T('trayecto', 'trip'), fu.trip], ['#d6409f', T('contingencia', 'contingency'), fu.contingency], ['#e8a100', T('alternativo', 'alternate'), fu.alternate], ['#1f9d63', T('reserva', 'reserve'), fu.reserve], ['#3fa6e0', 'extra', fu.extra]].filter((x) => isNum(x[2]) && x[2] > 0);
        const sum = ALL.reduce((a, x) => a + x[2], 0) || 1; let acc = 0;
        const segs = ALL.map(([col, , val]) => { const L = (C * val) / sum, el = svg('circle', { cx: 50, cy: 50, r: 40, class: 'sg', stroke: col, 'stroke-dasharray': `${Math.max(0, L - 1.5).toFixed(1)} ${C.toFixed(1)}`, 'stroke-dashoffset': (-acc).toFixed(1) }); acc += L; return el; });
        const ringEl = svg('svg', { viewBox: '0 0 100 100', width: rs, height: rs, class: 'fwd-ring', 'aria-hidden': 'true' }, svg('circle', { cx: 50, cy: 50, r: 40, class: 'bg' }), svg('g', { transform: 'rotate(-90 50 50)' }, ...segs));
        const shown = size === 's' ? ALL.filter((x) => ['#4a63d8', '#e8a100', '#1f9d63'].includes(x[0])) : ALL;
        const legend = h('div', { class: `fwd-fl ${size}` }, ...shown.map(([col, n, val]) => h('span', {}, h('s', { style: { background: col } }), n, h('b', {}, fmtNum(W8(val))))));
        const upd = () => {
          const st = c.state(), fNow = st.air && isNum(st.d?.fuelKg) && st.d.fuelKg > 0 ? weightOut(st.d.fuelKg, 'kg') : null;
          if (fNow !== null && st.p) {
            const pl = planAt(st.p.along), diff = isNum(pl) ? Math.round((fNow - W8(pl)) / 10) * 10 : null, land = isNum(pl) && isNum(fu.landing) ? fNow - (W8(pl) - W8(fu.landing)) : null;
            v.textContent = `${fmtNum(Math.round(fNow / 10) * 10)} ${unit}`;
            s1.textContent = diff === null ? T('a bordo', 'on board') : `${diff >= 0 ? '+' : '−'}${fmtNum(Math.abs(diff))} ${T('sobre el plan', 'vs plan')}`; s1.className = `fwd-s ${diff !== null && diff < 0 ? 'bad' : 'good'}`;
            if (diff !== null) { const lv = diff < -150 ? 'warn' : 'ok'; s1.prepend(statusIcon(lv, 14), ' '); }
            s2.textContent = land !== null ? `${T('Al aterrizar', 'At landing')} ~${fmtNum(Math.round(land / 10) * 10)}` : '';
            ringEl.style.display = 'none'; legend.style.display = 'none'; return;
          }
          ringEl.style.display = ''; legend.style.display = '';
          const ramp = fu.ramp || 0, to = fu.takeoff || 0;
          v.textContent = to ? `${fmtNum(W8(to))} ${unit}` : '–'; s1.className = 'fwd-s'; s1.textContent = T('al despegue', 'at takeoff');
          s2.textContent = [fu.minTakeoff && `${T('mín.', 'min')} ${fmtNum(W8(fu.minTakeoff))}`, ramp && `${T('rampa', 'ramp')} ${fmtNum(W8(ramp))}`].filter(Boolean).join(' · ');
        };
        upd();
        if (size === 's') return { body: h('div', { class: 'fwd-fu s' }, v, h('div', { class: 'fwd-row' }, ringEl, h('div', { class: 'fwd-mn' }, s1, s2))), update: () => { upd(); legend.style.display = 'none'; } };
        return { body: h('div', { class: `fwd-fu ${size}` }, h('div', { class: 'fwd-row' }, ringEl, h('div', { class: 'fwd-mn' }, v, s1, s2)), legend), update: upd };
      } },
    pesos: { ic: 'layers', hue: '#7a8cf0', t: T('Pesos', 'Weights'), d: T('ZFW, TOW y LDW contra sus máximos', 'ZFW, TOW and LDW vs limits'), sizes: ['s', 'w', 't'], detail: () => weightsDetail(),
      render(size) {
        const w = o.weights || {}, rows = [['ZFW', w.zfw, w.maxZfw], ['TOW', w.tow, w.maxTow], ['LDW', w.ldw, w.maxLdw]].filter((r) => r[1] && r[2]);
        if (!rows.length) return { body: line(T('El plan no trae pesos.', 'The plan has no weights.')) };
        const lim = rows.reduce((b, r) => (!b || r[2] - r[1] < b[2] - b[1] ? r : b), null), mg = lim[2] - lim[1], wlv = mg < 0 ? 'stop' : mg / lim[2] < 0.02 ? 'warn' : 'ok';
        const onb = size === 't' ? h('dl', { class: 'fwd-dl' }, ...[[T('Pasajeros', 'Passengers'), isNum(w.pax) ? fmtNum(w.pax) : null], [T('Equipaje', 'Baggage'), isNum(w.bags) ? fmtNum(w.bags) : null], [T('Carga', 'Cargo'), isNum(w.cargo) ? `${fmtNum(W8(w.cargo))} ${unit}` : null], [T('Carga de pago', 'Payload'), isNum(w.payload) ? `${fmtNum(W8(w.payload))} ${unit}` : null]].filter((x) => x[1]).flatMap(([k, val]) => [h('dt', {}, k), h('dd', {}, val)])) : null;
        return { body: h('div', {}, h('div', { class: 'fwd-wt' }, ...rows.map(([n, val, m]) => h('div', { class: n === lim[0] ? 'lim' : '' }, h('span', {}, n), h('b', {}, fmtNum(W8(val))),
          h('small', {}, size === 's' ? `+${fmtNum(W8(m - val))}` : `${T('máx.', 'max')} ${fmtNum(W8(m))} · ${T('margen', 'margin')} ${fmtNum(W8(m - val))}`)))),
          size === 't' ? h('div', { class: 'fwx-call fwd-call' }, T(`El más ajustado es ${lim[0]}.`, `The tightest is ${lim[0]}.`)) : h('div', {}, line(`${unit}${w.pax ? ` · ${fmtNum(w.pax)} ${T('pasajeros', 'passengers')}` : ''}`), size === 's' && wlv === 'ok' ? null : sline(wlv, wlv === 'stop' ? T('Pasa del máximo', 'Over the limit') : wlv === 'warn' ? T('Margen justo', 'Tight margin') : T('Dentro de límites', 'Within limits'))), onb) };
      } },
    notam: { ic: 'warn', hue: '#e8a100', t: 'NOTAM', d: T('Cuántos hay y si afectan a pistas', 'How many and whether they affect runways'), sizes: ['s', 'w', 't', 'l'], detail: () => notamDetail(),
      render(size) {
        const all = activeNotams(o.notams || [], t.schedOut ?? null, t.schedIn ?? null), cl = all.map((n) => ({ n, c: classifyNotam(n) }));
        const ORD = { rwy: 0, ad: 1, nav: 2, air: 3 }, imp = cl.filter((x) => x.c.kind !== 'other').sort((a, b) => ORD[a.c.kind] - ORD[b.c.kind]);
        const nList = { s: 0, w: 2, t: 4, l: 6 }[size] || 0;
        return { warn: imp.length > 0, body: h('div', {}, big(fmtNum(all.length)),
          sline(!all.length ? 'ok' : imp.length ? 'warn' : 'ok', !all.length ? T('Sin NOTAM en el plan.', 'No NOTAMs in the plan.') : imp.length ? T(`${imp.length} afectan a pistas, ayudas, aeródromo o espacio aéreo.`, `${imp.length} affect runways, navaids, aerodrome or airspace.`) : T('Ninguno afecta a pistas, ayudas ni espacio aéreo.', 'None affect runways, navaids or airspace.')),
          imp.length ? h('div', { class: 'fwd-nk' }, ...[['rwy', T('Pista', 'Runway')], ['ad', T('Aeródromo', 'Aerodrome')], ['nav', T('Ayudas', 'Navaids')], ['air', T('Espacio', 'Airspace')]].map(([k, n]) => [n, imp.filter((x) => x.c.kind === k).length]).filter((x) => x[1]).map(([n, k]) => h('span', {}, h('b', {}, k), ` ${n}`))) : null,
          ...imp.slice(0, nList).map((x) => h('div', { class: 'fwd-not' }, h('b', {}, x.n.icao), ` ${brief(x.n, size === 'l' ? 120 : 70)}`))) };
      } },
    atc: { ic: 'globe', hue: '#1f9d63', t: T('ATC en VATSIM', 'ATC on VATSIM'), d: T('Controladores y ATIS en tus aeropuertos', 'Controllers and ATIS at your airports'), sizes: ['s', 'w', 't'], detail: () => c.atcPanel(),
      render(size) {
        const rows = (c.aps || []).filter((a) => a.role !== 'alt' || size !== 's').map((a) => {
          const n = c.live?.net?.[a.icao], atis = (n?.atis || []).map((x) => x.code).filter(Boolean), atc = n?.atc || [];
          const txt = [atis.length ? `ATIS ${atis.join('/')}` : null, ...atc.map((x) => x.kind || x.call)].filter(Boolean).join(' · ');
          const head = h('div', { class: 'fwd-atc' }, statusIcon(txt ? 'info' : 'idle', 16), h('b', {}, a.icao), h('span', {}, size === 't' ? (txt ? '' : T('sin ATC', 'no ATC')) : txt || T('sin ATC', 'no ATC')));
          if (size !== 't' || !txt) return head;
          return h('div', {}, head, h('ul', { class: 'fwd-atl' }, ...(n?.atis || []).map((x) => h('li', {}, h('span', {}, `ATIS ${x.code || ''}`), h('b', {}, x.freq || ''))), ...atc.map((x) => h('li', {}, h('span', {}, x.call), h('b', {}, x.freq || '')))));
        });
        const on = (c.aps || []).some((a) => (c.live?.net?.[a.icao]?.atc || []).length || (c.live?.net?.[a.icao]?.atis || []).length);
        return { hue: on ? '#1f9d63' : '#7a849e', body: h('div', {}, ...rows, c.live?.netOk === false ? line(T('VATSIM sin datos ahora mismo.', 'No VATSIM data right now.')) : null) };
      } },
    tiempo: { ic: 'cloud', hue: '#3fa6e0', t: T('Tiempo', 'Weather'), d: T('Categoría y viento de cada aeropuerto', 'Category and wind at each airport'), sizes: ['s', 'w', 't', 'l'], tab: 'tiempo',
      render(size) {
        const rows = (c.aps || []).map((a) => {
          const m = c.wxCard(a), w = m?.wind;
          if (size === 'w') return h('div', { class: 'fwd-wx full', style: `--cc:${CATC[m?.category] || 'var(--line)'}` }, h('div', { class: 'fwd-wxid' }, h('b', {}, a.icao), catBadge(m) || h('span', { class: 'fwd-cat off' }, '–')), h('div', { class: 'fwd-raw' }, c.metarRaw(a) || T('Sin METAR', 'No METAR')));
          return h('div', { class: 'fwd-wx' }, h('b', {}, a.icao), catBadge(m) || h('span', { class: 'fwd-cat off' }, '–'),
            h('span', {}, w ? wtxt(w).replace(' kt', '') : '–'),
            size !== 's' && m ? h('span', { class: 'mu' }, fmtPressure(m.qnh_hpa)) : null,
            size === 'l' || size === 't' ? h('div', { class: 'fwd-raw' }, c.metarRaw(a) || '') : null);
        });
        const body = h('div', { class: size === 'w' ? 'fwd-wxw' : '' }, ...rows);
        // En 2×1 cabe el METAR entero: si no entra, la letra se va reduciendo hasta que entra (nunca se corta).
        if (size === 'w') {
          const fit = () => { const card = body.closest('.fwd'); if (!card) return; let fs = 13; body.style.setProperty('--mfs', `${fs}px`);
            while (fs > 8 && card.scrollHeight > card.clientHeight + 1) { fs -= 0.5; body.style.setProperty('--mfs', `${fs}px`); } };
          requestAnimationFrame(fit); try { new ResizeObserver(() => fit()).observe(body); } catch { /* sin ResizeObserver */ }
        }
        return { body };
      } },
    ofp: { ic: 'list', hue: '#c2358e', fill: 'solid', t: T('Plan de vuelo', 'Flight plan'), d: T('El OFP de SimBrief completo', 'The full SimBrief OFP'), sizes: ['s', 'w'], tab: 'ofp',
      render(size) {
        const meta = line([o.cruiseAlt ? lvl(o.cruiseAlt) : null, o.costIndex !== null && o.costIndex !== undefined ? `CI ${o.costIndex}` : null, o.distNm ? `${fmtNum(Math.round(o.distNm))} NM` : null].filter(Boolean).join(' · '));
        return { body: h('div', {}, big('OFP'), meta, t.generatedMs ? line(`${T('Generado', 'Generated')} ${fmtZ(t.generatedMs)}`) : null,
          size === 'w' && (flight.route || o.route) ? h('div', { class: 'fwd-rt' }, `${flight.dep.icao || ''} ${flight.route || o.route} ${flight.arr.icao || ''}`) : null) };
      } },
    alternativo: { ic: 'target', hue: '#b03fc4', t: T('Alternativo', 'Alternate'), d: T('Tiempo y combustible del alternativo', 'Alternate weather and fuel'), sizes: ['s', 'w', 't'], detail: () => altDetail(),
      render(size) {
        const a = ap('alt');
        if (!a) return { body: line(T('El plan no trae alternativo.', 'The plan has no alternate.')) };
        const m = c.wxCard(a), w = m?.wind, rwy = rwyOf(a);
        const info = h('div', { class: 'fwd-mn' }, big(a.icao), line(a.name || ''), o.fuel?.alternate ? line(`${fmtNum(W8(o.fuel.alternate))} ${unit} ${T('hasta allí', 'to get there')}`) : null,
          w ? line(`${T('Viento', 'Wind')} ${wtxt(w)}`) : null, size !== 's' && m ? line(`QNH ${fmtPressure(m.qnh_hpa)}`) : null);
        if (size === 's') return { badge: catBadge(m), body: info };
        return { badge: catBadge(m), body: h('div', { class: `fwd-ap ${size}` }, rose(rwy ? runwayHeading(rwy) : null, w, ROSE[size]), info) };
      } },
    viento: { ic: 'map', hue: '#19a7a0', t: T('Viento en ruta', 'En-route wind'), d: T('Cola o cara a lo largo del vuelo', 'Tail or head along the flight'), sizes: ['w', 'l', 's'], tab: 'enruta',
      render(size) {
        const wp = pts.map((p) => ({ cum: p.cum, t: c.tailOf(p.ref) })).filter((x) => isNum(x.t));
        if (wp.length < 2) return { body: line(T('El plan no trae viento por punto.', 'The plan has no wind per point.')) };
        const W = 1000, H = 300, mx = Math.max(20, ...wp.map((x) => Math.abs(x.t))), mid = H / 2, X = (nm) => (W * nm) / total, Y = (val) => mid - (val / mx) * (mid - 12);
        const d = wp.map((x, i) => `${i ? 'L' : 'M'}${X(x.cum).toFixed(1)} ${Y(x.t).toFixed(1)}`).join(' ');
        const avg = wp.reduce((s, x) => s + x.t, 0) / wp.length, mxT = Math.max(...wp.map((x) => x.t)), mnT = Math.min(...wp.map((x) => x.t));
        const chart = h('div', { class: 'fwp' }, svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'fwp-svg', role: 'img', 'aria-label': T('Componente de viento a lo largo de la ruta', 'Wind component along the route') },
          svg('line', { x1: 0, x2: W, y1: mid, y2: mid, class: 'gr', 'vector-effect': 'non-scaling-stroke' }),
          svg('path', { d: `${d} L${X(wp[wp.length - 1].cum)} ${mid} L${X(wp[0].cum)} ${mid} Z`, class: 'wa' }), svg('path', { d, class: 'wl', 'vector-effect': 'non-scaling-stroke' })),
          h('em', { class: 'fwv-t' }, T('cola', 'tail')), h('em', { class: 'fwv-h' }, T('cara', 'head')));
        const avgTxt = `${avg >= 0 ? T('cola', 'tail') : T('cara', 'head')} ${fmtNum(Math.abs(Math.round(avg)))} kt`;
        if (size === 's') return { body: h('div', { class: 'fwp-b' }, h('div', {}, big(avgTxt, 'sm'), line(T('de media', 'on average'))), chart) };
        return { body: h('div', { class: 'fwp-b' }, chart, line(`${T('Media', 'Average')}: ${avgTxt}`),
          size === 'l' ? h('div', { class: 'fwd-chips' }, h('span', {}, h('small', {}, T('Más cola', 'Most tail')), h('b', {}, `${fmtNum(Math.round(Math.max(0, mxT)))} kt`)), h('span', {}, h('small', {}, T('Más cara', 'Most head')), h('b', {}, `${fmtNum(Math.round(Math.max(0, -mnT)))} kt`))) : null) };
      } },
    deice: { ic: 'snow', hue: '#1f8fd6', fill: 'solid', t: 'De-icing', d: T('Hielo en la salida y camión del Zibo para de-icing y anti-icing', 'Departure icing and the Zibo de-icing and anti-icing truck'), sizes: ['s', 'w'], detail: () => deiceDetail(),
      render(size) {
        // Condiciones de hielo en tierra: 10 °C o menos con humedad visible (niebla, precipitación o visibilidad de 1600 m o menos).
        const a = ap('dep'), m = a ? c.wxCard(a) : null;
        const wet = m && ((m.wx || []).some((x) => /(RA|SN|DZ|PL|GR|GS|SG|IC|FG|BR|UP)/.test(String(x))) || (isNum(m.vis_m) && m.vis_m <= 1600));
        const icing = m && isNum(m.temp) && m.temp <= 10 && wet;
        const head = !m || !isNum(m.temp) ? T('Sin METAR', 'No METAR') : icing ? T('Hay hielo', 'Icing') : m.temp <= 3 ? T('Frío, revisa', 'Cold, check') : T('Sin hielo', 'No icing');
        const why = !m || !isNum(m.temp) ? T('Falta la temperatura de salida.', 'Departure temperature unknown.')
          : `${a.icao} ${m.temp} °C${(m.wx || []).length ? ` · ${(m.wx || []).join(' ')}` : ''}${isNum(m.vis_m) && m.vis_m < 9999 ? ` · ${fmtNum(m.vis_m)} m` : ''}`;
        return { badge: icing ? statusChip('warn', 'ICING') : null, body: h('div', { class: `fwd-ice${icing ? ' on' : ''}` }, h('span', { class: 'fwd-flake', 'aria-hidden': 'true' }, icon('snow', 150)), big(head), line(why),
          size === 'w' ? line(icing ? T('Pide el de-icing antes de rodar. ENG A/I en rodaje y despegue.', 'Request de-icing before taxi. ENG A/I for taxi and takeoff.') : T('Toca para ver el detalle y pedir el de-icing.', 'Tap for details and to request de-icing.')) : null) };
      } },
    performance: { ic: 'calc', hue: '#4a63d8', t: 'Performance', d: T('Abre el cálculo de despegue', 'Opens the takeoff calculation'), sizes: ['s', 'w'], app: 'calculos',
      render(size) {
        const a = ap('dep'), rwy = a ? rwyOf(a) : '', m = a ? c.wxCard(a) : null, cp = rwy && m ? c.comps(m, rwy) : null;
        const txt = h('div', { class: 'fwd-mn' }, big(T('Despegue', 'Takeoff'), 'sm'), line(a ? `${a.icao}${rwy ? ` · ${T('pista', 'rwy')} ${rwy}` : ''}` : ''),
          size === 'w' && cp ? line(`${cp.head < -0.5 ? T('Cola', 'Tail') : T('Cara', 'Head')} ${Math.round(Math.abs(cp.head))} kt · ${T('través', 'cross')} ${Math.round(cp.cross)} kt${m ? ` · QNH ${fmtPressure(m.qnh_hpa)}` : ''}`) : null,
          line(T('Toca para calcular V1, VR, V2 y empuje.', 'Tap to compute V1, VR, V2 and thrust.')));
        if (size === 's') return { body: txt };
        return { body: h('div', { class: 'fwd-ap w' }, rose(rwy ? runwayHeading(rwy) : null, m?.wind, ROSE.w), txt) };
      } },
  };

  function airport(role, size) {
    const a = ap(role);
    if (!a) return { body: line(T('Sin aeropuerto en el plan.', 'No airport in the plan.')) };
    const m = c.wxCard(a), info = c.rwyInfo(a), rwy = rwyOf(a), cp = rwy ? c.comps(m, rwy) : null, mine = !!c.pickOf?.(a);
    const hd = cp ? Math.round(Math.abs(cp.head)) : null, tail = cp && cp.head < -0.5, raw = c.metarRaw(a), taf = size === 'l' ? c.tafRaw?.(a) : '';
    return { badge: catBadge(m), body: h('div', { class: `fwd-apb ${size}` },
      h('div', { class: 'fwd-icao' }, a.icao, size !== 's' && a.name ? h('small', {}, ` ${a.name}`) : null),
      h('div', { class: `fwd-ap ${size}` }, rose(rwy ? runwayHeading(rwy) : null, m?.wind, ROSE[size] || 76),
        h('div', { class: 'fwd-mn' }, h('div', { class: 'fwd-rwy' }, big(rwy || '–', 'rw'), mine ? h('span', { class: 'fwd-pk' }, T('elegida', 'chosen')) : null),
          cp ? line(`${tail ? T('Cola', 'Tail') : T('Cara', 'Head')} ${hd} kt`) : null,
          cp ? line(`${T('Través', 'Cross')} ${Math.round(cp.cross)} kt ${cp.side === 'R' ? T('der.', 'R') : T('izq.', 'L')}`) : null,
          m ? line(`QNH ${fmtPressure(m.qnh_hpa)}`) : null,
          size === 'l' && m?.wind ? line(`${T('Viento', 'Wind')} ${wtxt(m.wind)}`) : null)),
      info?.has ? line(`ATIS ${info.code || ''}`.trim()) : line(m ? (m.src || 'METAR') : T('Sin METAR', 'No METAR')),
      size !== 's' && raw ? h('div', { class: 'fwd-raw' }, raw) : null,
      taf ? h('div', { class: 'fwd-raw' }, taf) : null) };
  }

  // ── De-icing: condiciones de hielo en tierra (10 °C o menos con humedad visible) y en ruta ─────────────
  function iceOf(a) {
    const m = a ? c.wxCard(a) : null, has = !!m && isNum(m.temp);
    const wxs = (m?.wx || []).map(String), precip = wxs.filter((x) => /(RA|SN|DZ|PL|GR|GS|SG|IC|UP)/.test(x)), fog = wxs.filter((x) => /(FG|BR)/.test(x));
    const lowVis = isNum(m?.vis_m) && m.vis_m <= 1600, wet = precip.length > 0 || fog.length > 0 || lowVis, cold = has && m.temp <= 10;
    const snow = wxs.some((x) => /(SN|SG|PL|IC|GS|GR|FZ)/.test(x));
    return { a, m, has, cold, wet, snow, icing: cold && wet, precip, fog, lowVis };
  }
  function deiceDetail() {
    const dep = ap('dep'), D = iceOf(dep);
    const state = !D.has ? 'unk' : D.icing ? 'ice' : D.cold ? 'cold' : 'ok';
    const HEAD = { unk: T('No sé si hay hielo', 'Icing unknown'), ice: D.snow ? T('Nieve y hielo en la salida', 'Snow and ice at departure') : T('Condiciones de hielo en la salida', 'Icing conditions at departure'), cold: T('Hace frío, pero está seco', 'Cold but dry'), ok: T('Sin hielo en la salida', 'No icing at departure') };
    const SUB = { unk: T('Falta el METAR de salida. Mira las alas antes de rodar.', 'No departure METAR. Look at the wings before taxi.'), ice: T('Pide el de-icing antes de rodar y lleva ENG A/I en rodaje y despegue.', 'Request de-icing before taxi and use ENG A/I for taxi and takeoff.'), cold: T('Si ves nieve o escarcha en las alas, pide el de-icing igualmente.', 'If you see snow or frost on the wings, request de-icing anyway.'), ok: T('No hace falta de-icing ni anti-hielo para salir.', 'No de-icing or anti-ice needed to depart.') };
    // Avión visto desde arriba, con las alas heladas si hay hielo.
    const flakes = Array.from({ length: 22 }, (_, i) => svg('text', { x: (i * 53) % 700 + 10, y: (i * 37) % 260 + 10, class: `dx-fl f${i % 3}`, style: `animation-delay:-${(i * 0.7) % 6}s` }, '❄'));
    const frost = (d) => svg('path', { d, class: 'dx-frost' });
    const W1 = 'M330 120 L120 205 L112 222 L330 172 Z', W2 = 'M370 120 L580 205 L588 222 L370 172 Z', S1 = 'M332 232 L268 258 L266 270 L332 258 Z', S2 = 'M368 232 L432 258 L434 270 L368 258 Z';
    const plane = svg('svg', { viewBox: '0 0 700 280', class: 'dx-plane', role: 'img', 'aria-label': HEAD[state] },
      svg('defs', {}, svg('pattern', { id: 'dxp', width: 14, height: 14, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' }, svg('rect', { width: 14, height: 14, fill: 'rgba(225,246,255,.55)' }), svg('path', { d: 'M0 7h14M7 0v14', stroke: '#fff', 'stroke-width': 1.2, opacity: '.7' }))),
      state === 'ice' || state === 'cold' ? flakes : null,
      svg('path', { d: W1, class: 'dx-skin' }), svg('path', { d: W2, class: 'dx-skin' }), svg('path', { d: S1, class: 'dx-skin' }), svg('path', { d: S2, class: 'dx-skin' }),
      svg('path', { d: 'M350 18 C364 18 371 40 371 66 V236 C371 256 362 272 350 278 C338 272 329 256 329 236 V66 C329 40 336 18 350 18 Z', class: 'dx-skin dx-fuse' }),
      svg('ellipse', { cx: 238, cy: 160, rx: 12, ry: 24, class: 'dx-eng' }), svg('ellipse', { cx: 462, cy: 160, rx: 12, ry: 24, class: 'dx-eng' }),
      state === 'ice' ? [frost(W1), frost(W2), frost(S1), frost(S2)] : null);
    const req = h('button', { class: 'btn dx-go', type: 'button', onClick: async () => { req.disabled = true; await callDeice(); req.disabled = false; } }, icon('snow', 20), T('Pedir el de-icing', 'Request de-icing'));
    const hero = h('section', { class: `dx-hero ${state}` },
      h('div', { class: 'dx-hl' }, h('span', { class: 'dx-tag' }, state === 'ice' ? 'ICING' : state === 'unk' ? '—' : state === 'cold' ? T('FRÍO', 'COLD') : T('SECO', 'DRY')),
        h('h2', {}, HEAD[state]), h('p', {}, SUB[state]), req,
        h('small', {}, T('El camión del Zibo hace de-icing y anti-icing. Vuelve a pulsar para retirarlo.', 'The Zibo truck does de-icing and anti-icing. Press again to send it away.'))),
      plane);
    // Las dos condiciones, una a una
    const chk = (ok, title, val) => h('div', { class: `dx-ck ${ok === null ? 'unk' : ok ? 'yes' : 'no'}` }, h('i', {}, ok === null ? '?' : ok ? '✓' : '✕'), h('div', {}, h('b', {}, title), h('span', {}, val)));
    const moist = [...D.precip, ...D.fog].join(' ') || (D.lowVis ? `${fmtNum(D.m.vis_m)} m` : T('nada', 'none'));
    const checks = h('section', { class: 'dx-cks' },
      h('h3', {}, T(`Hielo en ${dep?.icao || 'la salida'}: hacen falta las dos cosas`, `Icing at ${dep?.icao || 'departure'}: both are needed`)),
      h('div', { class: 'dx-ckg' },
        chk(D.has ? D.cold : null, T('Temperatura de 10 °C o menos', 'Temperature 10 °C or below'), D.has ? `${D.m.temp} °C` : T('sin METAR', 'no METAR')),
        h('span', { class: 'dx-plus' }, '+'),
        chk(D.m ? D.wet : null, T('Humedad visible', 'Visible moisture'), D.m ? `${moist}${isNum(D.m.vis_m) && D.m.vis_m < 9999 && !D.lowVis ? ` · ${fmtNum(D.m.vis_m)} m` : ''}` : T('sin METAR', 'no METAR')),
        h('span', { class: 'dx-plus' }, '='),
        h('div', { class: `dx-res ${state}` }, h('b', {}, state === 'ice' ? T('Hielo', 'Icing') : state === 'unk' ? '?' : T('Sin hielo', 'No icing')))),
      c.metarRaw(dep) ? h('div', { class: 'fwd-raw dx-raw' }, c.metarRaw(dep)) : null);
    // Paso a paso
    const steps = [
      ['#ff8a2a', 'De-icing', T('Líquido caliente que quita nieve, hielo y escarcha: alas, cola y fuselaje.', 'Hot fluid that clears snow, ice and frost from wings, tail and fuselage.')],
      ['#21c07a', 'Anti-icing', T('Una capa de líquido espeso que evita que se vuelva a formar mientras esperas.', 'A thick fluid layer that stops it forming again while you wait.')],
      ['#3fc7ff', 'Holdover time', T('El anti-icing protege un tiempo limitado: rueda y despega dentro de ese margen.', 'Anti-icing protects for a limited time: taxi and take off before it runs out.')],
      ['#9b8cff', 'ENG A/I', T('Anti-hielo de motores en ON para rodar y despegar con estas condiciones.', 'Engine anti-ice ON for taxi and takeoff in these conditions.')],
    ];
    const flow = h('section', { class: 'dx-flow' }, h('h3', {}, T('Cómo funciona', 'How it works')),
      h('ol', {}, ...steps.map(([col, t1, d1], i) => h('li', { style: `--c:${col}` }, h('i', {}, String(i + 1)), h('b', {}, t1), h('span', {}, d1)))));
    // Aeropuertos del vuelo
    const ROLE = { dep: T('Salida', 'Departure'), arr: T('Destino', 'Destination'), alt: T('Alternativo', 'Alternate') };
    const aps = h('section', { class: 'dx-aps' }, h('h3', {}, T('En tus aeropuertos', 'At your airports')),
      ...(c.aps || []).map((a) => { const x = iceOf(a), s = !x.has ? 'unk' : x.icing ? 'ice' : x.cold ? 'cold' : 'ok';
        return h('div', { class: `dx-ap ${s}` }, h('span', { class: 'dx-ic' }, icon(s === 'ice' ? 'snow' : 'cloud', 18)), h('div', {}, h('b', {}, a.icao), h('small', {}, ROLE[a.role] || '')),
          h('span', { class: 'dx-t' }, x.has ? `${x.m.temp} °C` : '–'), h('span', { class: 'dx-w' }, x.m ? ([...x.precip, ...x.fog].join(' ') || T('seco', 'dry')) : T('sin METAR', 'no METAR')),
          h('span', { class: `dx-pill ${s}` }, s === 'ice' ? 'ICING' : s === 'unk' ? '?' : 'OK')); }));
    // En ruta: entre qué niveles la temperatura exterior está entre +10 y −40 °C (con nubes, ENG A/I)
    const tp = pts.filter((p) => isNum(p.ref?.oat));
    let route = null;
    if (tp.length > 2 && total) {
      const W = 1000, H = 200, top = Math.max(10000, ...pts.map((p) => p.altFt)) * 1.1, X = (nm) => (W * nm) / total, Y = (ft) => H - (H * Math.max(0, ft)) / top;
      let ln = ''; pts.forEach((p, i) => { ln += `${i ? ' L' : 'M'}${X(p.cum).toFixed(1)} ${Y(p.altFt).toFixed(1)}`; });
      const segs = []; for (let i = 1; i < tp.length; i++) { const a = tp[i - 1], b = tp[i]; const inb = (p) => p.ref.oat <= 10 && p.ref.oat >= -40; if (inb(a) || inb(b)) segs.push(svg('path', { d: `M${X(a.cum).toFixed(1)} ${Y(a.altFt).toFixed(1)} L${X(b.cum).toFixed(1)} ${Y(b.altFt).toFixed(1)}`, class: 'dx-rb', 'vector-effect': 'non-scaling-stroke' })); }
      const inBand = tp.filter((p) => p.ref.oat <= 10 && p.ref.oat >= -40 && p.altFt > 0), lo = inBand.length ? Math.min(...inBand.map((p) => p.altFt)) : null, hi = inBand.length ? Math.max(...inBand.map((p) => p.altFt)) : null;
      const cr = tp.reduce((b, p) => (p.altFt > (b?.altFt ?? -1) ? p : b), null);
      route = h('section', { class: 'dx-route' }, h('h3', {}, T('En ruta', 'En route')),
        h('p', {}, inBand.length ? T(`Entre ${lvl(lo)} y ${lvl(hi)} la temperatura exterior va de +10 a −40 °C: si vas en nubes, ENG A/I en ON.`, `Between ${lvl(lo)} and ${lvl(hi)} the outside temperature is +10 to −40 °C: in cloud, ENG A/I ON.`) : T('En ningún tramo la temperatura está entre +10 y −40 °C.', 'No part of the route is between +10 and −40 °C.'),
          cr && cr.ref.oat < -40 ? ` ${T(`En crucero (${cr.ref.oat} °C) no hace falta.`, `Not needed at cruise (${cr.ref.oat} °C).`)}` : ''),
        h('div', { class: 'dx-rc' }, svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'fwp-svg' }, svg('path', { d: ln, class: 'dx-rl', 'vector-effect': 'non-scaling-stroke' }), ...segs),
          h('em', { class: 'a' }, flight.dep.icao || ''), h('em', { class: 'b' }, flight.arr.icao || '')),
        h('div', { class: 'dx-leg' }, h('span', {}, h('s', { class: 'b' }), T('posible hielo si hay nubes', 'possible icing in cloud')), h('span', {}, h('s', {}), T('demasiado frío o caliente para hielo', 'too cold or warm for icing'))));
    }
    return h('div', { class: 'dx' }, hero, h('div', { class: 'dx-grid' }, checks, flow), h('div', { class: 'dx-grid' }, aps, route));
  }
  // ── Detalles propios ──────────────────────────────────────────────────────
  function weightsDetail() {
    const w = o.weights || {}, fu = o.fuel || {};
    const R = [[T('Peso en vacío operativo (OEW)', 'Operating empty weight (OEW)'), w.oew], [T('Carga de pago', 'Payload'), w.payload], ['ZFW', w.zfw, w.maxZfw],
      [T('Combustible al despegue', 'Takeoff fuel'), fu.takeoff], ['TOW', w.tow, w.maxTow], [T('Combustible de trayecto', 'Trip fuel'), fu.trip], ['LDW', w.ldw, w.maxLdw]].filter((r) => isNum(r[1]));
    if (!R.length) return panel(T('Pesos', 'Weights'), empty(T('Sin pesos', 'No weights'), T('El plan de SimBrief no trae pesos.', 'The SimBrief plan has no weights.')));
    const lims = R.filter((r) => isNum(r[2])), lim = lims.reduce((b, r) => (!b || r[2] - r[1] < b[2] - b[1] ? r : b), null);
    const tbl = h('table', { class: 'fwx-t' },
      h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, T('Previsto', 'Planned')), h('th', {}, T('Máximo', 'Maximum')), h('th', {}, T('Margen', 'Margin')))),
      h('tbody', {}, ...R.map(([n, v, m]) => h('tr', { class: lim && n === lim[0] ? 'lim' : '' }, h('th', { scope: 'row' }, n), h('td', {}, fmtNum(W8(v))), h('td', {}, isNum(m) ? fmtNum(W8(m)) : ''), h('td', {}, isNum(m) ? fmtNum(W8(m - v)) : '')))));
    const onb = [[T('Pasajeros', 'Passengers'), isNum(w.pax) ? fmtNum(w.pax) : null], [T('Peso por pasajero', 'Weight per passenger'), isNum(w.paxWeight) ? `${fmtNum(W8(w.paxWeight))} ${unit}` : null],
      [T('Equipaje', 'Baggage'), isNum(w.bags) ? `${fmtNum(w.bags)}${isNum(w.bagWeight) ? ` × ${fmtNum(W8(w.bagWeight))} ${unit}` : ''}` : null], [T('Carga', 'Cargo'), isNum(w.cargo) ? `${fmtNum(W8(w.cargo))} ${unit}` : null]].filter((x) => x[1]);
    const towLim = isNum(w.maxTowLimit) && isNum(w.maxTow) && w.maxTowLimit < w.maxTow
      ? h('p', { class: 'muted' }, T(`Hoy el TOW máximo para despegar es ${fmtNum(W8(w.maxTowLimit))} ${unit}, por debajo del estructural (${fmtNum(W8(w.maxTow))}).`, `Today's maximum takeoff weight is ${fmtNum(W8(w.maxTowLimit))} ${unit}, below the structural one (${fmtNum(W8(w.maxTow))}).`)) : null;
    return h('div', { class: 'stack' },
      panel(`${T('Pesos', 'Weights')} · ${unit}`, h('div', { class: 'stack' }, tbl, lim ? h('div', { class: 'fwx-call' }, T(`El más ajustado es ${lim[0]}, con ${fmtNum(W8(lim[2] - lim[1]))} ${unit} de margen.`, `The tightest is ${lim[0]}: ${fmtNum(W8(lim[2] - lim[1]))} ${unit} below the maximum.`)) : null, towLim)),
      onb.length ? panel(T('A bordo', 'On board'), h('dl', { class: 'fwx-dl' }, ...onb.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))) : null);
  }
  function notamDetail() {
    const all = o.notams || [], win = activeNotams(all, t.schedOut ?? null, t.schedIn ?? null), out = all.length - win.length;
    const KIND = { ad: T('Aeródromo', 'Aerodrome'), rwy: T('Pista', 'Runway'), nav: T('Ayudas', 'Navaids'), air: T('Espacio aéreo', 'Airspace'), other: T('Otros', 'Other') };
    const ORD = { ad: 0, rwy: 1, nav: 2, air: 3, other: 4 }, ROLE = { dep: T('salida', 'departure'), arr: T('destino', 'destination'), alt: T('alternativo', 'alternate') };
    if (!all.length) return panel('NOTAM', empty(T('Sin NOTAM', 'No NOTAMs'), T('El plan de SimBrief no trae NOTAM.', 'The SimBrief plan has no NOTAMs.')));
    const icaos = [...(c.aps || []).map((a) => a.icao), ...new Set(win.map((n) => n.icao))].filter((x, i, a) => x && a.indexOf(x) === i);
    const item = ({ n, k }) => h('div', { class: `fwx-n ${k.sev}` },
      h('div', { class: 'fwx-nh' }, h('span', { class: 'tag' }, KIND[k.kind]), n.id ? h('b', {}, n.id) : null, h('small', {}, `${n.from ? dmz(n.from) : ''} – ${n.to ? dmz(n.to) : T('sin fin', 'no end')}`)),
      h('div', { class: 'raw' }, n.text));
    return h('div', { class: 'stack' },
      h('p', { class: 'muted' }, T(`${win.length} NOTAM en vigor durante el vuelo${out ? `; ${out} más fuera de ese horario no se muestran` : ''}. Primero los que afectan a aeródromo, pistas, ayudas o espacio aéreo.`, `${win.length} NOTAMs in force during the flight${out ? `; ${out} more outside that time are hidden` : ''}. Aerodrome, runway, navaid and airspace ones first.`)),
      ...icaos.map((ic) => {
        const list = win.filter((n) => n.icao === ic).map((n) => ({ n, k: classifyNotam(n) })).sort((a, b) => ORD[a.k.kind] - ORD[b.k.kind]);
        const role = (c.aps || []).find((a) => a.icao === ic)?.role;
        return panel(`${ic}${role ? ` · ${ROLE[role] || ''}` : ''} · ${list.length}`, list.length ? h('div', { class: 'stack' }, ...list.map(item)) : h('p', { class: 'muted' }, T('Ninguno en vigor durante el vuelo.', 'None in force during the flight.')));
      }));
  }
  function altDetail() {
    const a = ap('alt');
    if (!a) return panel(T('Alternativo', 'Alternate'), empty(T('Sin alternativo', 'No alternate'), T('El plan de SimBrief no trae alternativo.', 'The SimBrief plan has no alternate.')));
    const m = c.wxCard(a), info = c.rwyInfo(a), rwy = info?.has ? info.list[0] : a.a?.rwy || '', cp = rwy ? c.comps(m, rwy) : null, fu = o.fuel || {};
    const taf = c.tafRaw(a), raw = c.metarRaw(a);
    const rows = [[T('Combustible hasta allí', 'Fuel to get there'), isNum(fu.alternate) ? `${fmtNum(W8(fu.alternate))} ${unit}` : null], [T('Reserva final', 'Final reserve'), isNum(fu.reserve) ? `${fmtNum(W8(fu.reserve))} ${unit}` : null],
      [T('Llegarías con', 'You would arrive with'), isNum(fu.landing) && isNum(fu.alternate) ? `~${fmtNum(W8(fu.landing - fu.alternate))} ${unit}` : null],
      [T('Pista', 'Runway'), rwy || null], [T('Viento en pista', 'Runway wind'), cp ? `${cp.head < -0.5 ? T('cola', 'tail') : T('cara', 'head')} ${Math.round(Math.abs(cp.head))} kt · ${T('través', 'cross')} ${Math.round(cp.cross)} kt` : null],
      ['QNH', m ? fmtPressure(m.qnh_hpa) : null]].filter((x) => x[1]);
    return h('div', { class: 'stack' },
      panel(`${a.icao}${a.name ? ` · ${a.name}` : ''}`, h('div', { class: 'fwx-alt' }, rose(rwy ? runwayHeading(rwy) : null, m?.wind, 130), h('dl', { class: 'fwx-dl' }, ...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))), { actions: catBadge(m) }),
      panel('METAR', raw ? h('div', { class: 'raw' }, raw) : h('p', { class: 'muted' }, T('Sin METAR ahora mismo.', 'No METAR right now.'))),
      taf ? panel('TAF', h('div', { class: 'raw' }, taf)) : null);
  }
  return { CAT };
}

/** El detalle propio de un widget (pesos, NOTAM, ATC, alternativo), o null si abre una sección de Flight. */
export function widgetDetail(id, c) {
  const { CAT } = catalog(c), def = CAT[id];
  return def?.detail ? { title: def.t, el: def.detail() } : null;
}

/** c: lo de catalog() más { state, open, openWidget, goApp, layout, editing, onEdit, onSave, onClassic, phase } */
export function widgetsView(c) {
  const { flight } = c, { CAT } = catalog(c);
  // ── Pantalla y edición ───────────────────────────────────────────────────
  const seen = new Set();
  let layout = (Array.isArray(c.layout) && c.layout.length ? c.layout : DEFAULT_WIDGETS)
    .filter((x) => x && CAT[x.id] && !seen.has(x.id) && seen.add(x.id))
    .map((x) => ({ id: x.id, size: CAT[x.id].sizes.includes(x.size) ? x.size : CAT[x.id].sizes[0], hue: HUES.includes(x.hue) ? x.hue : null, fill: x.fill === 'solid' || x.fill === 'soft' ? x.fill : null }));
  // Se guarda solo lo que el piloto ha cambiado (color y relleno, si no son los del widget).
  const save = () => c.onSave(layout.map((x) => ({ id: x.id, size: x.size, ...(x.hue ? { hue: x.hue } : {}), ...(x.fill ? { fill: x.fill } : {}) })));
  const grid = h('div', { class: `fwg${c.editing ? ' editing' : ''}` });
  let items = [];
  const openW = (def, id) => (def.app ? c.goApp(def.app) : def.detail ? c.openWidget(id) : c.open(def.tab, def.sub));

  function build(it, i) {
    const def = CAT[it.id], r = def.render(it.size) || {};
    const ed = c.editing ? h('div', { class: 'fwd-ed' },
      r.lock ? null : h('button', { type: 'button', class: 'hu', 'aria-label': T('Cambiar color', 'Change colour'), title: T('Color', 'Colour'), onClick: (e) => { e.stopPropagation(); it.hue = HUES[(HUES.indexOf(it.hue) + 1) % HUES.length]; save(); } }, h('i', { style: { background: it.hue || def.hue } })),
      r.lock ? null : h('button', { type: 'button', class: 'fi', 'aria-label': T('Relleno: color entero o suave', 'Fill: solid or soft'), title: T('Relleno', 'Fill'), onClick: (e) => { e.stopPropagation(); const cur = it.fill || def.fill || 'soft'; const nx = cur === 'solid' ? 'soft' : 'solid'; it.fill = nx === (def.fill || 'soft') ? null : nx; save(); } }, h('i', { class: (it.fill || def.fill || 'soft') === 'solid' ? 'on' : '' }))
) : null;
    // Esquina para cambiar el tamaño arrastrando (solo si el widget tiene más de un tamaño).
    const grip = c.editing && def.sizes.length > 1 ? h('button', { type: 'button', class: 'fwd-rs', 'aria-label': T('Cambiar el tamaño', 'Change size'), title: T('Toca para elegir el tamaño o arrastra', 'Tap to pick a size or drag'), onClick: (e) => { e.stopPropagation(); if (resized) { resized = false; return; } sizeMenu(el, it, def); } }, icon('expand', 18), h('em', {}, SIZE_TXT[it.size])) : null;
    const del = c.editing ? h('button', { type: 'button', class: 'fwd-del', 'aria-label': `${T('Quitar', 'Remove')} ${def.t}`, onClick: (e) => { e.stopPropagation(); layout.splice(i, 1); save(); } }, '−') : null;
    let held = false;
    const go = () => { if (held) { held = false; return; } if (!c.editing) openW(def, it.id); };
    const el = card(def, it.id, it.size, r, go, [ed, grip, del], it);
    if (!c.editing) {
      // Dejar pulsado un widget un segundo entra en el modo editar (como en el iPhone).
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const x0 = e.clientX, y0 = e.clientY;
        el.classList.add('press');
        const tm = setTimeout(() => { held = true; stop(); navigator.vibrate?.(30); c.onEdit(true); }, 1000);
        const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) stop(); };
        function stop() { clearTimeout(tm); el.classList.remove('press'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); el.removeEventListener('pointerleave', stop); }
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop); el.addEventListener('pointerleave', stop);
      });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    if (c.editing) {
      el.setAttribute('data-nodrag', '');   // en el simulador, arrastrar un widget lo mueve; arrastrar por fuera mueve la pantalla
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0 || (e.target.closest('button') && !e.target.closest('.fwd-rs'))) return;
        if (e.target.closest('.fwd-rs')) startResize(e, el, it, def); else if (!e.target.closest('.fwd-sz')) startMove(e, el);
      });
    }
    return { el, update: r.update };
  }
  // ── Arrastrar: mover y cambiar de tamaño ─────────────────────────────────
  const SZ = { s: [1, 1], w: [2, 1], t: [1, 2], l: [2, 2] };
  let dragging = false;
  // En pantallas táctiles el arrastre empieza al dejar el dedo quieto un momento; si lo mueves antes, desplaza la página.
  addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });
  const scrollerOf = (n) => { for (let x = n; x && x !== document.body; x = x.parentElement) { const cs = getComputedStyle(x); if (/(auto|scroll)/.test(cs.overflowY) && x.scrollHeight > x.clientHeight + 1) return x; } return document.scrollingElement; };
  function gesture(e, el, onStart, onMove, onEnd) {
    const touch = e.pointerType === 'touch', x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
    let on = false, last = e, raf = 0, timer = 0;
    const sc = scrollerOf(grid);
    const begin = () => { on = true; dragging = true; try { el.setPointerCapture(id); } catch { /* sin captura */ } onStart(last); tick(); };
    // Cerca del borde de arriba o de abajo, la pantalla se desplaza sola mientras arrastras.
    const tick = () => { if (!on) return; const r = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect(); const y = last.clientY, edge = 70;
      const v = y < r.top + edge ? -Math.ceil((r.top + edge - y) / 6) : y > r.bottom - edge ? Math.ceil((y - (r.bottom - edge)) / 6) : 0;
      if (v) { sc.scrollTop += v; onMove(last); } raf = requestAnimationFrame(tick); };
    const mv = (ev) => { if (ev.pointerId !== id) return; last = ev; const far = Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8;
      if (!on) { if (far) { if (touch) return stop(); begin(); } else return; } onMove(ev); };
    const up = (ev) => { if (ev.pointerId !== id) return; const was = on; stop(); if (was) onEnd(ev); };
    function stop() { clearTimeout(timer); cancelAnimationFrame(raf); on = false; dragging = false; removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); }
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    if (touch) timer = setTimeout(() => { if (!on) begin(); }, 220);
  }
  function startMove(e, el) {
    let ghost = null, dx = 0, dy = 0;
    gesture(e, el, (ev) => {
      const r = el.getBoundingClientRect(); dx = ev.clientX - r.left; dy = ev.clientY - r.top;
      ghost = el.cloneNode(true); ghost.classList.add('fwd-ghost'); Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
      document.body.append(ghost); el.classList.add('fwd-hole'); navigator.vibrate?.(15);
    }, (ev) => {
      ghost.style.left = `${ev.clientX - dx}px`; ghost.style.top = `${ev.clientY - dy}px`;
      const t2 = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.fwg.editing > .fwd');
      if (!t2 || t2 === el) return;
      const r = t2.getBoundingClientRect(), after = ev.clientY > r.top + r.height * 0.5 || (ev.clientY > r.top && ev.clientX > r.left + r.width * 0.5);
      grid.insertBefore(el, after ? t2.nextSibling : t2);
    }, () => {
      ghost?.remove(); el.classList.remove('fwd-hole');
      const order = [...grid.children].map((n) => n.getAttribute('data-id'));
      layout.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save();
    });
  }
  let resized = false;
  // Tocar la esquina abre las formas posibles; arrastrarla también vale (cambia en cuanto pasas un poco del borde).
  function sizeMenu(el, it, def) {
    el.querySelector('.fwd-sz')?.remove();
    const shape = (k) => { const [w, hh] = SZ[k]; return h('span', { class: 'fwd-shape', style: `--w:${w};--h:${hh}` }, ...Array.from({ length: w * hh }, () => h('i', {}))); };
    const menu = h('div', { class: 'fwd-sz', role: 'menu', onClick: (e) => e.stopPropagation() },
      ...def.sizes.map((k) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(k === it.size), class: k === it.size ? 'on' : '', onClick: (e) => { e.stopPropagation(); menu.remove(); if (k !== it.size) { it.size = k; save(); } } }, shape(k), h('b', {}, SIZE_TXT[k]))));
    el.append(menu); el.classList.add('fwd-menu');
    const close = (ev) => { if (!menu.contains(ev.target)) { menu.remove(); el.classList.remove('fwd-menu'); removeEventListener('pointerdown', close, true); } };
    setTimeout(() => addEventListener('pointerdown', close, true), 0);
  }
  function startResize(e, el, it, def) {
    let r0 = null, cw = 0, rh = 0, size = it.size; const tag = el.querySelector('.fwd-rs em');
    gesture(e, el, () => {
      el.querySelector('.fwd-sz')?.remove();
      r0 = el.getBoundingClientRect(); const gs = getComputedStyle(grid), gap = parseFloat(gs.columnGap) || 12, cols = gs.gridTemplateColumns.split(' ').length;
      cw = (grid.clientWidth - gap * (cols - 1)) / cols + gap; rh = (parseFloat(gs.gridAutoRows) || 188) + gap; el.classList.add('fwd-sizing');
    }, (ev) => {
      const wc = (ev.clientX - r0.left) / cw > 1.1 ? 2 : 1, hr = (ev.clientY - r0.top) / rh > 1.1 ? 2 : 1;
      // El tamaño permitido más parecido al que marcas con el ratón o el dedo.
      const best = def.sizes.map((k) => [k, Math.abs(SZ[k][0] - wc) + Math.abs(SZ[k][1] - hr)]).sort((a, b) => a[1] - b[1])[0][0];
      if (best !== size) { el.classList.remove(size); el.classList.add(best); size = best; if (tag) tag.textContent = SIZE_TXT[best]; navigator.vibrate?.(10); }
    }, () => { resized = true; setTimeout(() => { resized = false; }, 400); el.classList.remove('fwd-sizing'); if (size !== it.size) { it.size = size; save(); } });
  }

  function card(def, id, size, r, onTap, extra, it = {}) {
    // Color: el del estado manda si lo hay (briefing firmado o no); si no, el que elija el piloto o el del widget.
    const hue = r.lock ? r.hue : it.hue || r.hue || def.hue || 'var(--accent)', fill = r.lock ? 'solid' : it.fill || def.fill || 'soft';
    return h('article', { class: `fwd ${size} ${fill}${r.warn ? ' warn' : ''}`, 'data-id': id, style: `--hue:${hue}`, onClick: onTap },
      h('div', { class: 'fwd-h' }, h('span', { class: 'fwd-ic', 'aria-hidden': 'true' }, icon(def.ic || 'info', 15)), h('button', { type: 'button', class: 'fwd-t', onClick: (e) => { e.stopPropagation(); onTap(); } }, def.t), r.badge || null), r.body, extra || null);
  }
  function paint() { clear(grid); items = layout.map(build); items.forEach((x) => grid.append(x.el)); }
  paint();

  const o = flight.ofp || {}, ph0 = c.phase();
  const phase = h('span', { class: 'fl-phase' }, ph0.label);
  phase.dataset.k = ph0.key;
  const acts = h('div', { class: 'fwh-a' }, c.editing ? null : phase,
    c.editing ? h('button', { class: 'btn ghost small', type: 'button', onClick: () => { layout = DEFAULT_WIDGETS.map((x) => ({ ...x })); save(); } }, T('Restaurar', 'Reset')) : null,
    c.editing ? h('button', { class: 'btn small primary', type: 'button', onClick: () => c.onEdit(false) }, T('Hecho', 'Done')) : null,
    c.editing ? null : h('button', { class: 'btn ghost small', type: 'button', onClick: () => c.onClassic() }, T('Vista clásica', 'Classic view')));
  let head, done = null, pl = null;
  if (c.editing) {
    head = h('div', { class: 'fwh' }, h('div', {}, h('h1', {}, T('Editar widgets', 'Edit widgets')), h('small', {}, T('Arrastra un widget para moverlo. Toca el botón azul de su esquina para elegir el tamaño. Se guarda para todos tus vuelos.', 'Drag a widget to move it. Tap the blue corner button to pick its size. It is kept for all your flights.'))), acts);
  } else {
    const t = o.times || {}, blk = t.schedOut && t.schedIn ? fmtDur((t.schedIn - t.schedOut) / 1000) : null;
    const end = (ap, tm, cls) => h('div', { class: `fwr-e ${cls}` }, h('b', {}, ap.icao || '—'), h('small', {}, ap.name || ''), tm ? h('em', {}, fmtZ(tm)) : null);
    done = h('i', { class: 'dn' });
    pl = h('span', { class: 'pl' }, svg('svg', { viewBox: '-17 -13 34 26', width: 34, height: 26, 'aria-hidden': 'true' }, svg('path', { d: PLANE })));
    const chips = [[flight.aircraft?.type, flight.aircraft?.reg].filter(Boolean).join(' '), o.cruiseAlt ? lvl(o.cruiseAlt) : null, o.distNm ? `${fmtNum(Math.round(o.distNm))} NM` : null, blk ? `${T('bloque', 'block')} ${blk}` : null].filter(Boolean);
    head = h('header', { class: 'fwr' },
      h('div', { class: 'fwr-top' }, h('div', { class: 'fwr-cs' }, flight.callsign ? h('b', {}, flight.callsign) : null, ...chips.map((x) => h('span', {}, x))), acts),
      h('div', { class: 'fwr-route' }, end(flight.dep, t.schedOut, 'a'), h('div', { class: 'fwr-tk', 'aria-hidden': 'true' }, h('i', { class: 'ln' }), done, pl), end(flight.arr, t.schedIn, 'b')));
  }
  const paintHero = () => {
    if (!done) return;
    const st = c.state(), k = st.arrived ? 1 : st.air && st.p ? st.p.pct : 0;
    done.style.width = `${(k * 100).toFixed(1)}%`; pl.style.left = `${(k * 100).toFixed(1)}%`;
  };
  paintHero();
  const missing = Object.keys(CAT).filter((id) => !layout.some((x) => x.id === id));
  const tray = c.editing ? h('section', { class: 'fwt', 'aria-label': T('Añadir widgets', 'Add widgets') }, h('h2', {}, T('Añadir widgets', 'Add widgets')),
    missing.length ? h('div', { class: 'fwg fwt-p' }, ...missing.map((id) => {
      const def = CAT[id], sz = def.sizes[0], add = () => { layout.push({ id, size: sz }); save(); };
      let r; try { r = def.render(sz) || {}; } catch { r = { body: h('div', { class: 'fwd-s' }, def.d) }; }
      return card(def, id, sz, r, add, h('button', { type: 'button', class: 'fwt-add', 'aria-label': `${T('Añadir', 'Add')} ${def.t}`, onClick: (e) => { e.stopPropagation(); add(); } }, icon('plus', 20)));
    })) : h('p', { class: 'muted' }, T('Ya tienes todos los widgets.', 'You already have every widget.'))) : null;
  const el = h('section', { class: 'fwv' }, head, grid, tray);

  return {
    el,
    update() { items.forEach((x) => x.update?.()); const ph = c.phase(); phase.textContent = ph.label; phase.dataset.k = ph.key; paintHero(); },
    repaint() { paint(); },
  };
}
