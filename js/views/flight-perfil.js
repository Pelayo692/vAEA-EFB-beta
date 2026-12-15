// Pestaña «Perfil» de Flight: el vuelo dibujado de lado con los datos del OFP de SimBrief.
// Antes de salir se recorre con un deslizador; en vuelo pinta lo volado, la posición real y el combustible real contra el plan.
import { h, svg, clear } from '../util.js';
import { panel, empty } from '../ui.js';
import { fmtNum, fmtDur, fmtZ, weightOut, wUnit } from '../fmt.js';
import { runwayHeading, windComponents } from '../calc.js';
import { lang } from '../i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);
const hist = new Map(); // combustible real por vuelo, mientras la EFB está abierta: [{ nm, f }]
const CAT = { VFR: '#1f9d63', MVFR: '#3f7fe0', IFR: '#d9363e', LIFR: '#b03fc4' };
const z = (ms) => (ms ? fmtZ(ms) : '–');
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const lvl = (ft) => (!isNum(ft) ? '–' : ft < 500 ? T('Suelo', 'Ground') : ft >= 10000 ? `FL${String(Math.round(ft / 100)).padStart(3, '0')}` : `${fmtNum(Math.round(ft / 100) * 100)} ft`);
const PLANE = 'M15 0 L5 -2.6 L-1 -12 L-5 -12 L-2 -2.6 L-10 -2.6 L-13 -7 L-16 -7 L-14 0 L-16 7 L-13 7 L-10 2.6 L-2 2.6 L-5 12 L-1 12 L5 2.6 Z';

/** c: { flight, route, telemetry, progress, offMs, aps, wxCard, rwyInfo, metarRaw, tailOf } */
export function perfilTab(c) {
  const { flight, route, telemetry } = c;
  const o = flight.ofp || {}, u = o.units || 'kg', W8 = (v) => (isNum(v) ? weightOut(v, u) : null), unit = wUnit();
  const pts = (route?.pts || []).filter((p) => isNum(p.altFt));
  if (pts.length < 3 || !route.total) return { el: panel(T('Perfil', 'Profile'), empty(T('Sin perfil todavía', 'No profile yet'), T('El perfil aparece cuando llega el plan de SimBrief con altitudes por punto.', 'The profile appears once the SimBrief plan arrives with altitudes for each point.'))), mode: 'none', update() {} };

  const total = route.total, topFt = Math.max(10000, ...pts.map((p) => p.altFt));
  const W = 980, H = 252, X0 = 62, X1 = 918, YG = 222, YT = 84;
  const X = (nm) => X0 + ((X1 - X0) * Math.max(0, Math.min(total, nm))) / total, Y = (ft) => YG - ((YG - YT) * Math.max(0, ft)) / topFt;
  const off = c.offMs || null, eteEnd = pts[pts.length - 1].ref?.eteTotS ?? o.times?.eteS ?? null;
  const onMs = o.times?.estOn || (off && eteEnd ? off + eteEnd * 1000 : null);
  const tAt = (p) => (off && isNum(p?.ref?.eteTotS) ? off + p.ref.eteTotS * 1000 : null);
  const toc = pts.find((p) => /^TOC$/i.test(p.ident)), tod = [...pts].reverse().find((p) => /^TOD$/i.test(p.ident));
  const cruiseFt = o.cruiseAlt || (toc ? toc.altFt : topFt);
  const at = (nm) => {
    let i = 1; while (i < pts.length - 1 && pts[i].cum < nm) i++;
    const a = pts[i - 1], b = pts[i], f = b.cum > a.cum ? Math.max(0, Math.min(1, (nm - a.cum) / (b.cum - a.cum))) : 0;
    const L = (x, y) => (isNum(x) && isNum(y) ? x + (y - x) * f : isNum(x) ? x : isNum(y) ? y : null);
    return { alt: L(a.altFt, b.altFt), ete: L(a.ref?.eteTotS, b.ref?.eteTotS), fuel: L(a.ref?.fuelRem, b.ref?.fuelRem), near: f < 0.5 ? a : b };
  };
  const windOf = (p) => { const r = p?.ref; return r && isNum(r.windSpd) ? { dir: r.windDir ?? 0, spd: r.windSpd, tail: c.tailOf(r) } : null; };
  const windTxt = (w) => (w ? `${String(Math.round(w.dir)).padStart(3, '0')}° / ${Math.round(w.spd)} kt` : '–');
  const compTxt = (t) => (!isNum(t) ? '–' : `${t >= 0 ? T('Cola', 'Tail') : T('Cara', 'Head')} ${Math.abs(Math.round(t))} kt`);
  const isLive = () => { const d = telemetry.data; return !!(d && telemetry.status === 'live' && telemetry._offAt !== null && c.progress(d)); };
  const mode = isLive() ? 'live' : 'plan';
  const aps = c.aps || [], dep = aps.find((a) => a.role === 'dep'), arr = aps.find((a) => a.role === 'arr');

  // ── Perfil ───────────────────────────────────────────────────────────────
  let area = `M${X(0).toFixed(1)} ${YG}`, line = '';
  pts.forEach((p, i) => { const s = `${X(p.cum).toFixed(1)} ${Y(p.altFt).toFixed(1)}`; area += ` L${s}`; line += `${i ? ' L' : 'M'}${s}`; });
  area += ` L${X(total).toFixed(1)} ${YG} Z`;
  const clipR = svg('rect', { x: 0, y: 0, width: 0, height: H });
  const els = [svg('defs', {},
    svg('linearGradient', { id: 'pvg', x1: 0, x2: 1 }, svg('stop', { offset: '0', 'stop-color': '#4a63d8' }), svg('stop', { offset: '.45', 'stop-color': '#8a55cf' }), svg('stop', { offset: '.72', 'stop-color': '#d6409f' }), svg('stop', { offset: '1', 'stop-color': '#e8a100' })),
    svg('clipPath', { id: 'pvc' }, clipR))];
  for (let ft = 10000; ft < topFt; ft += 10000) els.push(svg('line', { x1: X0, x2: X1, y1: Y(ft), y2: Y(ft), class: 'pv-grid' }), svg('text', { x: X0 - 8, y: Y(ft) + 4, 'text-anchor': 'end', class: 'pv-ax' }, `FL${ft / 100}`));
  if (mode === 'live') els.push(svg('path', { d: area, fill: 'url(#pvg)', opacity: '.25' }), svg('path', { d: area, fill: 'url(#pvg)', 'clip-path': 'url(#pvc)' }), svg('path', { d: line, class: 'pv-rest' }), svg('path', { d: line, class: 'pv-line', 'clip-path': 'url(#pvc)' }));
  else els.push(svg('path', { d: area, fill: 'url(#pvg)' }), svg('path', { d: line, class: 'pv-line' }));
  els.push(svg('line', { x1: X0 - 14, x2: X1 + 14, y1: YG, y2: YG, class: 'pv-gnd' }),
    svg('text', { x: X0 - 14, y: YG + 17, class: 'pv-gt' }, `${flight.dep.icao || ''} · ${z(off)}`),
    svg('text', { x: X1 + 14, y: YG + 17, 'text-anchor': 'end', class: 'pv-gt' }, `${flight.arr.icao || ''} · ${z(onMs)}`));
  // Fases
  const phase = (txt, x, y, anchor = 'middle') => els.push(svg('text', { x, y, 'text-anchor': anchor, class: 'pv-ph' }, txt));
  if (toc && X(toc.cum) - X0 > 90) phase(T('Subida', 'Climb'), (X0 + X(toc.cum)) / 2 + 10, YG - 10);
  if (toc && tod && X(tod.cum) - X(toc.cum) > 120) phase(`${T('Crucero', 'Cruise')} ${lvl(cruiseFt)}`, (X(toc.cum) + X(tod.cum)) / 2, Y(cruiseFt) + (YG - Y(cruiseFt)) * 0.62);
  if (tod && X1 - X(tod.cum) > 90) phase(T('Descenso', 'Descent'), (X(tod.cum) + X1) / 2 - 10, YG - 10);
  // Puntos con nombre (sin solaparse) y viento debajo
  pts.forEach((p) => els.push(svg('circle', { cx: X(p.cum), cy: Y(p.altFt), r: 2.4, class: 'pv-pt' })));
  const cands = pts.map((p, i) => ({ p, i, k: /^(TOC|TOD)$/i.test(p.ident) ? 0 : p.sidstar ? 2 : 1 })).filter((x) => x.p.ident && x.i > 0 && x.i < pts.length - 1).sort((a, b) => a.k - b.k || a.i - b.i);
  const placed = [];
  for (const q of cands) {
    const tc = q.k === 0, txt = tc ? `${q.p.ident.toUpperCase()} ${z(tAt(q.p))}` : q.p.ident, cx = X(q.p.cum), y = Y(q.p.altFt) - 11, w = txt.length * 7 + 14;
    if (cx - w / 2 < 8 || cx + w / 2 > W - 8) continue;
    if (y < 72 && (cx - w / 2 < 244 || cx + w / 2 > W - 244)) continue;
    if (placed.some((r) => Math.abs(r.cx - cx) < (r.w + w) / 2 + 6 && Math.abs(r.y - y) < 16)) continue;
    placed.push({ cx, y, w, txt, p: q.p, tc });
    if (placed.length >= 16) break;
  }
  const windEls = [];
  placed.forEach((r) => {
    els.push(svg('circle', { cx: r.cx, cy: Y(r.p.altFt), r: r.tc ? 5.5 : 4.2, class: 'pv-pt on' }), svg('text', { x: r.cx, y: r.y, 'text-anchor': 'middle', class: `pv-fx${r.tc ? ' tc' : ''}` }, r.txt));
    const w = windOf(r.p), gy = Y(r.p.altFt) + 26;
    if (w && isNum(w.tail) && gy + 18 < YG) {
      const head = w.tail < 0, g = svg('g', { transform: `translate(${r.cx.toFixed(1)} ${gy.toFixed(1)})`, class: 'pv-w', 'data-nm': String(r.p.cum) },
        svg('path', { d: head ? 'M10 0 H-12 M-12 0 l6 -5 M-12 0 l6 5' : 'M-12 0 H10 M10 0 l-6 -5 M10 0 l-6 5' }),
        svg('text', { x: 0, y: 15, 'text-anchor': 'middle' }, `${head ? T('cara', 'head') : T('cola', 'tail')} ${Math.abs(Math.round(w.tail))}`));
      windEls.push(g); els.push(g);
    }
  });
  // Alternativo
  if (o.alternate?.icao) {
    els.push(svg('path', { d: `M${X(total)} ${YG} C${X(total) + 26} ${YG - 30} ${X(total) + 38} ${YG - 76} ${X(total) + 42} ${YG - 92}`, class: 'pv-alt' }),
      svg('text', { x: W - 6, y: YG - 122, 'text-anchor': 'end', class: 'pv-altt b' }, `${T('Alternativo', 'Alternate')} ${o.alternate.icao}`),
      o.fuel?.alternate ? svg('text', { x: W - 6, y: YG - 107, 'text-anchor': 'end', class: 'pv-altt' }, `${fmtNum(W8(o.fuel.alternate))} ${unit}`) : null);
  }
  // Tarjetas de los aeropuertos arriba
  const pin = (ap, right) => {
    if (!ap) return null;
    const m = c.wxCard(ap), info = c.rwyInfo(ap), rwy = c.rwyOf ? c.rwyOf(ap) : info?.has ? info.list[0] : ap.a?.rwy || '', raw = c.metarRaw(ap) || '';
    const body = raw.replace(/^(METAR |SPECI )?[A-Z]{4} \d{6}Z (AUTO )?/, '').replace(/ (NOSIG|BECMG.*|TEMPO.*)$/, '');
    const wd = 232, ax = right ? W - 6 - wd : 6, cat = m?.category && m.category !== 'UNK' ? m.category : null;
    return svg('g', {}, svg('rect', { x: ax, y: 2, width: wd, height: 62, rx: 12, class: 'pv-pin' }),
      svg('text', { x: ax + 12, y: 24, class: 'pv-pt1' }, `${ap.icao}${rwy ? ` · ${T('pista', 'rwy')} ${rwy}` : ''}`),
      cat ? svg('rect', { x: ax + wd - 54, y: 10, width: 44, height: 18, rx: 9, fill: CAT[cat] || '#5b6aa8' }) : null,
      cat ? svg('text', { x: ax + wd - 32, y: 23, 'text-anchor': 'middle', class: 'pv-cat' }, cat) : null,
      svg('text', { x: ax + 12, y: 42, class: 'pv-mt' }, body.length > 34 ? `${body.slice(0, 33)}…` : body || T('Sin METAR', 'No METAR')),
      svg('text', { x: ax + 12, y: 57, class: 'pv-ms' }, `${m?.src || 'METAR'} · ${ap.role === 'dep' ? T('salida', 'departure') : T('destino', 'destination')}`));
  };
  els.push(pin(dep, false), pin(arr, true));
  // Marcador del deslizador / avión en vivo
  const scrL = svg('line', { y1: 70, y2: YG, class: 'pv-scr' }), scrD = svg('circle', { r: 8, class: 'pv-dot' });
  const planeG = svg('g', {}, svg('path', { d: PLANE, class: 'pv-plane' })), callR = svg('rect', { y: 6, width: 132, height: 24, rx: 12, class: 'pv-callr' }), callT = svg('text', { y: 23, 'text-anchor': 'middle', class: 'pv-callt' }, ''), callL = svg('line', { y1: 30, class: 'pv-calll' });
  if (mode === 'live') els.push(callL, callR, callT, planeG); else els.push(scrL, scrD);
  const chart = svg('svg', { class: 'pv-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T(`Perfil vertical de ${flight.dep.icao} a ${flight.arr.icao}`, `Vertical profile from ${flight.dep.icao} to ${flight.arr.icao}`) }, ...els.filter(Boolean));

  // ── Cifras ───────────────────────────────────────────────────────────────
  const stat = (label) => { const b = h('b', {}, '–'), e = h('em', {}); return { el: h('div', {}, h('small', {}, label), b, e), b, e }; };
  const t = o.times || {};
  let head, rd;
  if (mode === 'live') {
    head = { eta: stat(T('Aterrizaje previsto', 'Estimated landing')), dtg: stat(T('Restan', 'Remaining')), ete: stat(T('Tiempo de vuelo', 'Time to go')), tod: stat(T('Descenso', 'Descent')), fob: stat(T('Combustible a bordo', 'Fuel on board')) };
    rd = { gs: stat(T('Velocidad suelo', 'Ground speed')), alt: stat(T('Altitud', 'Altitude')), wind: stat(T('Viento del plan', 'Planned wind')), comp: stat(T('Componente', 'Component')), next: stat(T('Próximo punto', 'Next point')), todt: stat(T('Hora de descenso', 'Top of descent')) };
  } else {
    head = { out: stat(T('Calzos fuera', 'Off blocks')), in: stat(T('Calzos dentro', 'On blocks')), blk: stat(T('Bloque', 'Block')), air: stat(T('En el aire', 'Airborne')), dist: stat(T('Distancia', 'Distance')) };
    head.out.b.textContent = z(t.schedOut); head.in.b.textContent = z(t.schedIn);
    head.blk.b.textContent = t.schedOut && t.schedIn ? fmtDur((t.schedIn - t.schedOut) / 1000) : '–';
    head.air.b.textContent = t.eteS ? fmtDur(t.eteS) : '–';
    head.dist.b.textContent = `${fmtNum(Math.round(o.distNm || total))} NM`;
    rd = { t: stat(T('Hora', 'Time')), x: stat(T('Distancia', 'Distance')), l: stat(T('Nivel', 'Level')), f: stat(T('Combustible', 'Fuel')), w: stat(T('Viento', 'Wind')), c: stat(T('Componente', 'Component')) };
  }
  const range = mode === 'plan' ? h('input', { type: 'range', min: 0, max: 1000, value: toc ? Math.round((((toc.cum + (tod?.cum ?? toc.cum)) / 2) / total) * 1000) : 400, 'aria-label': T('Recorre el vuelo', 'Move along the flight') }) : null;
  const scrub = () => {
    const nm = (total * Number(range.value)) / 1000, a = at(nm), x = X(nm);
    scrL.setAttribute('x1', x); scrL.setAttribute('x2', x); scrD.setAttribute('cx', x); scrD.setAttribute('cy', Y(a.alt ?? 0));
    rd.t.b.textContent = off && isNum(a.ete) ? fmtZ(off + a.ete * 1000) : '–';
    rd.x.b.textContent = `${fmtNum(Math.round(nm))} / ${fmtNum(Math.round(total))} NM`;
    rd.l.b.textContent = lvl(a.alt);
    rd.f.b.textContent = isNum(a.fuel) ? `${fmtNum(Math.round(W8(a.fuel) / 10) * 10)} ${unit}` : '–';
    const w = windOf(a.near); rd.w.b.textContent = windTxt(w); rd.c.b.textContent = compTxt(w?.tail);
  };
  if (range) range.addEventListener('input', scrub);

  // ── Tarjetas de abajo ─────────────────────────────────────────────────────
  const fu = o.fuel || {}, ramp = fu.ramp || [fu.taxi, fu.trip, fu.contingency, fu.alternate, fu.reserve, fu.extra].reduce((s, v) => s + (v || 0), 0);
  const minDiv = (fu.alternate || 0) + (fu.reserve || 0);
  const known = [fu.taxi, fu.trip, fu.contingency, fu.alternate, fu.reserve].reduce((s, v) => s + (v || 0), 0), extra = isNum(fu.extra) ? fu.extra : Math.max(0, ramp - known);
  const SEG = [[T('Rodaje', 'Taxi'), fu.taxi, '#9aa6d6'], [T('Trayecto', 'Trip'), fu.trip, '#4a63d8'], [T('Contingencia', 'Contingency'), fu.contingency, '#d6409f'], [T('Alternativo', 'Alternate'), fu.alternate, '#e8a100'], [T('Reserva final', 'Final reserve'), fu.reserve, '#1f9d63'], ['Extra', extra, '']].filter((s) => s[1] > 0);
  const fuelCard = () => {
    const wPct = (v) => `${((v / ramp) * 100).toFixed(2)}%`;
    return h('div', { class: 'pv-c' }, h('h3', {}, T('Combustible', 'Fuel'), h('small', {}, unit)),
      fu.minTakeoff && ramp ? h('div', { class: 'pv-brk', style: { marginLeft: wPct(fu.taxi || 0), width: wPct(fu.minTakeoff) } }, h('span', {}, `${T('Mínimo para despegar', 'Minimum takeoff')} ${fmtNum(W8(fu.minTakeoff))}`)) : null,
      h('div', { class: 'pv-stack' }, ...SEG.map(([n, v, col]) => h('i', { class: col ? '' : 'hatch', style: { width: wPct(v), background: col || null }, title: `${n} ${fmtNum(W8(v))} ${unit}` }))),
      h('div', { class: 'pv-leg' }, ...SEG.map(([n, v, col]) => h('span', {}, h('s', { class: col ? '' : 'hatch', style: { background: col || null } }), `${n} `, h('b', {}, fmtNum(W8(v)))))),
      fu.landing ? h('div', { class: 'pv-fn' }, `${T('Al aterrizar', 'At landing')} `, h('b', {}, fmtNum(W8(fu.landing))), minDiv ? [` · ${T('mínimo de desvío', 'minimum diversion')} `, h('b', {}, fmtNum(W8(minDiv))), ` · ${T('margen', 'margin')} `, h('b', {}, fmtNum(W8(fu.landing - minDiv)))] : null) : null);
  };
  const wt = o.weights || {}, WT = [['ZFW', wt.zfw, wt.maxZfw], ['TOW', wt.tow, wt.maxTow], ['LDW', wt.ldw, wt.maxLdw]].filter((r) => r[1] && r[2]);
  const wtCard = () => {
    const lim = WT.reduce((b, r) => (!b || r[2] - r[1] < b[2] - b[1] ? r : b), null);
    return h('div', { class: 'pv-c' }, h('h3', {}, T('Pesos', 'Weights'), h('small', {}, `${unit} · ${T('previsto / máximo', 'planned / maximum')}`)),
      h('div', { class: 'fwd-wt' }, ...WT.map(([n, v, m]) => h('div', { class: lim && n === lim[0] ? 'lim' : '' }, h('span', {}, n), h('b', {}, fmtNum(W8(v))), h('small', {}, `${T('máx.', 'max')} ${fmtNum(W8(m))} · ${T('margen', 'margin')} ${fmtNum(W8(m - v))}`)))),
      lim ? h('div', { class: 'pv-call' }, `${T('Más ajustado', 'Tightest')}: ${lim[0]}, ${T('margen', 'margin')} ${fmtNum(W8(lim[2] - lim[1]))} ${unit}`) : null,
      h('div', { class: 'pv-fn' }, [wt.pax ? `${fmtNum(wt.pax)} ${T('pasajeros', 'passengers')}` : null, isNum(wt.cargo) ? `${T('carga', 'cargo')} ${fmtNum(W8(wt.cargo))} ${unit}` : null].filter(Boolean).join(' · ')));
  };
  const timesCard = () => {
    const row = (label, v, on) => h('li', { class: on ? 'on' : '' }, label, h('b', {}, z(v)));
    const mins = (s) => (s ? `${Math.round(s / 60)} min` : null);
    return h('div', { class: 'pv-c' }, h('h3', {}, T('Horarios', 'Times'), h('small', {}, 'UTC')),
      h('ol', { class: 'pv-tl' }, row(T('Calzos fuera', 'Off blocks'), t.schedOut), row(T('Despegue', 'Takeoff'), t.estOff || off, true), row(T('Aterrizaje', 'Landing'), onMs, true), row(T('Calzos dentro', 'On blocks'), t.schedIn)),
      h('div', { class: 'pv-fn' }, [mins(t.taxiOutS) && `${T('Rodaje', 'Taxi')} ${mins(t.taxiOutS)}`, t.eteS && `${T('vuelo', 'flight')} ${fmtDur(t.eteS)}`, mins(t.taxiInS) && `${T('rodaje', 'taxi')} ${mins(t.taxiInS)}`].filter(Boolean).join(' · ')));
  };
  // En vuelo: combustible real contra el plan
  const key = `${flight.callsign}|${o.times?.generatedMs || ''}`;
  if (!hist.has(key)) hist.set(key, []);
  const H2 = hist.get(key), fuelBox = h('div', {});
  const fuelChart = (nmNow, fNow) => {
    const CW = 600, CH = 168, xL = 50, xR = CW - 128, x = (nm) => xL + ((xR - xL) * nm) / total;
    const plan = pts.filter((p) => isNum(p.ref?.fuelRem)).map((p) => [p.cum, W8(p.ref.fuelRem)]);
    if (plan.length < 2) return h('p', { class: 'muted' }, T('El plan no trae combustible por punto.', 'The plan has no fuel for each point.'));
    const planAt = (nm) => { const f = at(nm).fuel; return isNum(f) ? W8(f) : null; };
    const pred = isNum(fNow) && isNum(planAt(nmNow)) ? (nm) => fNow + (planAt(nm) - planAt(nmNow)) : null;
    const landPred = pred ? pred(total) : null, md = minDiv ? W8(minDiv) : null;
    const vals = [...plan.map((p) => p[1]), ...(landPred ? [landPred] : []), ...(md ? [md] : []), ...H2.map((q) => q.f)];
    const lo = Math.floor((Math.min(...vals) * 0.92) / 500) * 500, hi = Math.ceil((Math.max(...vals) * 1.03) / 500) * 500;
    const y = (f) => 14 + ((CH - 44) * (hi - f)) / Math.max(1, hi - lo);
    const path = (arr) => arr.map(([a, b], i) => `${i ? 'L' : 'M'}${x(a).toFixed(1)} ${y(b).toFixed(1)}`).join(' ');
    const g = [];
    const step = (hi - lo) > 4000 ? 1000 : 500;
    for (let f = lo + step; f < hi; f += step) g.push(svg('line', { x1: xL, x2: xR, y1: y(f), y2: y(f), class: 'pv-grid' }), svg('text', { x: xL - 6, y: y(f) + 4, 'text-anchor': 'end', class: 'pv-ax' }, fmtNum(f)));
    [[0, flight.dep.icao], [toc?.cum, 'TOC'], [tod?.cum, 'TOD'], [total, flight.arr.icao]].filter((q) => isNum(q[0])).forEach(([nm, lab]) => g.push(svg('text', { x: x(nm), y: CH - 6, 'text-anchor': nm === 0 ? 'start' : 'middle', class: 'pv-ax' }, lab)));
    if (md) g.push(svg('line', { x1: xL, x2: xR, y1: y(md), y2: y(md), class: 'pv-md' }), svg('text', { x: xL + 4, y: y(md) - 5, class: 'pv-mdt' }, `${T('Mínimo de desvío', 'Minimum diversion')} ${fmtNum(md)}`));
    g.push(svg('path', { d: path(plan), class: 'pv-fp' }));
    if (pred) { const pr = []; for (let nm = nmNow; nm <= total; nm += Math.max(1, total / 60)) pr.push([nm, pred(nm)]); pr.push([total, landPred]); g.push(svg('path', { d: path(pr), class: 'pv-fpr' })); }
    if (H2.length > 1) g.push(svg('path', { d: path(H2.map((q) => [q.nm, q.f])), class: 'pv-fr' }));
    if (isNum(fNow)) g.push(svg('circle', { cx: x(nmNow), cy: y(fNow), r: 6, class: 'pv-frd' }), svg('text', { x: x(nmNow) + 10, y: y(fNow) - 9, class: 'pv-frt' }, `${fmtNum(Math.round(fNow / 10) * 10)} ${T('ahora', 'now')}`));
    if (landPred) g.push(svg('circle', { cx: x(total), cy: y(landPred), r: 5, class: 'pv-lpd' }), svg('text', { x: x(total) + 10, y: y(landPred) + (isNum(fNow) && Math.abs(y(landPred) - y(fNow)) < 16 && x(total) - x(nmNow) < 90 ? 20 : 4), class: 'pv-lpt' }, `${fmtNum(Math.round(landPred / 10) * 10)} ${T('al aterrizar', 'at landing')}`));
    return svg('svg', { class: 'pv-svg', viewBox: `0 0 ${CW} ${CH}`, role: 'img', 'aria-label': T('Combustible a bordo: real, plan y previsto', 'Fuel on board: actual, plan and predicted') }, ...g);
  };
  const arrCard = () => {
    if (!arr) return null;
    const m = c.wxCard(arr), info = c.rwyInfo(arr), rwy = c.rwyOf ? c.rwyOf(arr) : info?.has ? info.list[0] : arr.a?.rwy || '', hdg = runwayHeading(rwy), w = m?.wind;
    const comp = hdg !== null && w && !w.vrb && w.dir !== null ? windComponents(w.dir, w.spd, hdg) : null;
    const cat = m?.category && m.category !== 'UNK' ? m.category : null;
    const rose = hdg !== null ? svg('svg', { viewBox: '0 0 150 150', width: 100, height: 100, role: 'img', 'aria-label': T(`Pista ${rwy} y viento`, `Runway ${rwy} and wind`) },
      svg('circle', { cx: 75, cy: 77, r: 60, class: 'pv-rr' }), svg('text', { x: 75, y: 12, 'text-anchor': 'middle', class: 'pv-ax' }, 'N'),
      svg('g', { transform: `rotate(${hdg} 75 77)` }, svg('rect', { x: 64, y: 28, width: 22, height: 98, rx: 3, class: 'pv-rw' }), svg('line', { x1: 75, y1: 36, x2: 75, y2: 108, stroke: '#fff', 'stroke-width': 2, 'stroke-dasharray': '7 6' }), svg('path', { d: 'M68 114 V122 M72 114 V122 M78 114 V122 M82 114 V122', stroke: '#fff', 'stroke-width': 2 })),
      w && !w.vrb && w.dir !== null ? svg('g', { transform: `rotate(${w.dir} 75 77)` }, svg('path', { d: 'M75 20 V60 M75 63 L67 51 M75 63 L83 51', class: 'pv-wa' })) : null) : null;
    const raw = c.metarRaw(arr) || '', n = c.live?.net?.[arr.icao], atc = (n?.atc || []).map((x) => x.call).join(' · ');
    return h('div', { class: 'pv-c' }, h('h3', {}, `${T('Llegada', 'Arrival')} · ${arr.icao}`, cat ? h('span', { class: 'pv-catp', style: { background: CAT[cat] } }, cat) : null),
      h('div', { class: 'pv-arr' }, rose, h('div', {}, h('small', {}, info?.has ? `ATIS ${info.code || ''}`.trim() : T('Pista planificada', 'Planned runway')), h('b', { class: 'pv-rwn' }, rwy || '–'),
        comp ? h('div', {}, `${comp.head >= 0 ? T('Cara', 'Head') : T('Cola', 'Tail')} ${Math.abs(Math.round(comp.head))} kt · ${T('través', 'cross')} ${Math.abs(Math.round(comp.cross))} kt ${comp.side === 'R' ? T('der.', 'R') : T('izq.', 'L')}`) : null,
        m ? h('div', { class: 'muted' }, `QNH ${m.qnh_hpa ?? '–'}${isNum(m.temp) ? ` · ${m.temp}°` : ''}`) : null)),
      raw ? h('div', { class: 'pv-raw' }, raw) : h('div', { class: 'muted' }, T('Sin METAR ahora mismo.', 'No METAR right now.')),
      h('div', { class: 'pv-fn' }, atc || (c.live?.netOk === false ? T('VATSIM sin datos', 'No VATSIM data') : T('Sin ATC conectado', 'No ATC online'))));
  };

  // ── Montaje ───────────────────────────────────────────────────────────────
  const stats = h('div', { class: 'pv-sts' }, ...Object.values(head).map((s) => s.el));
  const card = h('div', { class: 'pv-card' }, chart, h('div', { class: 'pv-rd' }, ...Object.values(rd).map((s) => s.el)), range);
  const low = mode === 'live'
    ? h('div', { class: 'pv-low live' }, h('div', { class: 'pv-c' }, h('h3', {}, T('Combustible a bordo', 'Fuel on board'), h('small', {}, h('span', { class: 'k r' }, T('real', 'actual')), ' · ', h('span', { class: 'k p' }, 'plan'), ' · ', h('span', { class: 'k e' }, T('previsto', 'predicted')))), fuelBox), arrCard())
    : h('div', { class: 'pv-low' }, fuelCard(), wtCard(), timesCard());
  const el = h('section', { class: 'pv', 'aria-label': T('Perfil del vuelo', 'Flight profile') }, stats, card, low);

  function update() {
    if (mode !== 'live') return;
    const d = telemetry.data, p = d ? c.progress(d) : null;
    if (!d || !p) return;
    const nm = p.along, x = X(nm), alt = isNum(d.altFt) ? d.altFt : at(nm).alt ?? 0, gs = d.gsKt || 0;
    clipR.setAttribute('width', x.toFixed(1));
    planeG.setAttribute('transform', `translate(${x.toFixed(1)} ${Y(alt).toFixed(1)})`);
    const cx = Math.max(72, Math.min(W - 72, x));
    const low = cx < 252 || cx > W - 252, cy = low ? 70 : 6; // debajo de las tarjetas de los aeropuertos si cae junto a ellas
    callR.setAttribute('x', cx - 66); callR.setAttribute('y', cy); callT.setAttribute('x', cx); callT.setAttribute('y', cy + 17); callT.textContent = `${T('Ahora', 'Now')} · ${fmtZ(Date.now())}`;
    callL.setAttribute('x1', x); callL.setAttribute('x2', x); callL.setAttribute('y1', cy + 24); callL.setAttribute('y2', Math.max(cy + 26, Y(alt) - 14));
    windEls.forEach((g) => g.classList.toggle('ahead', Number(g.getAttribute('data-nm')) > nm));
    const eteS = gs > 40 ? (p.dtg / gs) * 3600 : null, eta = eteS ? Date.now() + eteS * 1000 : null;
    head.eta.b.textContent = eta ? fmtZ(eta) : '–';
    const diff = eta && onMs ? Math.round((eta - onMs) / 60000) : null;
    head.eta.e.textContent = diff === null ? '' : diff === 0 ? T('a la hora del plan', 'on plan') : diff < 0 ? T(`${-diff} min antes`, `${-diff} min early`) : T(`${diff} min tarde`, `${diff} min late`);
    head.eta.e.className = diff !== null && diff > 5 ? 'late' : '';
    head.dtg.b.textContent = `${fmtNum(Math.round(p.dtg))} NM`;
    head.ete.b.textContent = eteS ? fmtDur(eteS) : '–';
    const toTod = tod ? tod.cum - nm : null;
    head.tod.b.textContent = toTod === null ? '–' : toTod > 1 ? `${T('en', 'in')} ${fmtNum(Math.round(toTod))} NM` : T('En descenso', 'Descending');
    const fNow = isNum(d.fuelKg) && d.fuelKg > 0 ? weightOut(d.fuelKg, 'kg') : null, planNow = at(nm).fuel;
    head.fob.b.textContent = fNow === null ? '–' : `${fmtNum(Math.round(fNow / 10) * 10)} ${unit}`;
    const dPlan = fNow !== null && isNum(planNow) ? Math.round((fNow - W8(planNow)) / 10) * 10 : null;
    head.fob.e.textContent = dPlan === null ? '' : `${dPlan >= 0 ? '+' : '−'}${fmtNum(Math.abs(dPlan))} ${T('sobre el plan', 'vs plan')}`;
    head.fob.e.className = dPlan !== null && dPlan < 0 ? 'late' : '';
    rd.gs.b.textContent = `${fmtNum(Math.round(gs))} kt`;
    rd.alt.b.textContent = lvl(alt);
    const w = windOf(at(nm).near); rd.wind.b.textContent = windTxt(w); rd.comp.b.textContent = compTxt(w?.tail);
    const nx = route.pts[p.nextIdx];
    rd.next.b.textContent = nx ? `${nx.ident} · ${fmtNum(Math.max(0, Math.round(nx.cum - nm)))} NM` : '–';
    rd.todt.b.textContent = tod && toTod > 1 && gs > 40 ? fmtZ(Date.now() + (toTod / gs) * 3600_000) : tod ? T('Pasado', 'Passed') : '–';
    if (fNow !== null && (!H2.length || nm - H2[H2.length - 1].nm > 0.5)) H2.push({ nm, f: fNow });
    clear(fuelBox); fuelBox.append(fuelChart(nm, fNow));
  }
  if (mode === 'plan') scrub(); else update();
  return { el, mode, update, isLive };
}
