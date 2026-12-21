// Apps de la tienda: Reloj es una app entera con tres apartados (ver views/reloj.js).
// Aquí van el logo, los constructores de cada apartado y la pastilla/ventana
// discreta que sigue al piloto cuando el crono o un temporizador están activos.
import { h, clear, toast } from './util.js';
import { CITIES, normalizeMiniApps, timeInZone, offsetHours, fmtOffset, fmtDuration, timerRemaining, cityPhase, skyColorForAlt, withShowWindow, clockOverlayItems, clockItemDisplay } from './miniapps.js';
import { sunPos } from './sun.js';

// Logo del Reloj elegido por Pelayo (opción B, 224×224 WebP, incrustado como los demás iconos).
export const CLOCK_LOGO = 'data:image/webp;base64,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';

function saveMini(store, patch) {
  const cur = normalizeMiniApps(store.get().settings.miniApps);
  store.setSettings({ miniApps: { ...cur, ...patch } });
}
export function installMiniApp(store, id) {
  const cur = normalizeMiniApps(store.get().settings.miniApps);
  if (!cur.installed.includes(id)) saveMini(store, { installed: [...cur.installed, id] });
}
export function uninstallMiniApp(store, id) {
  const cur = normalizeMiniApps(store.get().settings.miniApps);
  saveMini(store, { installed: cur.installed.filter((x) => x !== id) });
}

function beepTimer() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; g.gain.value = 0.12;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.25);
    });
  } catch { /* sin audio: queda el aviso en pantalla */ }
}

/** Interruptor «Mostrar en ventana»: sin él, lo activo se ve en pastilla discreta. */
function windowToggle(store, { label, desc, get, set }) {
  const btn = h('button', { class: 'clock-switch', type: 'button', role: 'switch' },
    h('span', { class: 'clock-switch-track', 'aria-hidden': 'true' }, h('span', { class: 'clock-switch-knob' })),
    h('span', { class: 'clock-switch-state' }));
  const paint = () => {
    const on = !!get();
    btn.setAttribute('aria-checked', String(on));
    btn.classList.toggle('on', on);
    btn.querySelector('.clock-switch-state').textContent = on ? 'Sí' : 'No';
  };
  btn.addEventListener('click', () => { set(!get()); paint(); });
  paint();
  const el = h('div', { class: 'clock-window-toggle' },
    h('div', {}, h('b', {}, label), h('small', {}, desc)),
    btn);
  // Si la ventana se cierra desde la propia ventana, el interruptor se entera.
  el._cleanup = store.subscribe(paint);
  el._refresh = paint;
  return el;
}

// ── Utilidades de dibujo ─────────────────────────────────────────────────────
const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const k of kids.flat(Infinity)) if (k != null) el.append(k);
  return el;
}
const pad = (n) => String(n).padStart(2, '0');
// ── Reloj mundial: banda planetaria ──────────────────────────────────────────
// El planeta desplegado en una banda de 24 h: de UTC−12 a UTC+12, con el
// terminador real pintado (donde amanece y donde anochece ahora mismo) y cada
// ciudad clavada en su huso. Debajo, tarjetas con su hora y su cielo.
export function buildWorldClock(body, store) {
  const utcBig = h('div', { class: 'wc-utc' });
  const utcDate = h('div', { class: 'wc-utc-date' });
  const refTime = h('div', { class: 'wc-ref-time' });
  const refName = h('div', { class: 'wc-ref-name' });
  const band = s('svg', { class: 'wc-band', viewBox: '0 0 1000 252', role: 'img', 'aria-label': 'Banda planetaria de 24 horas con las ciudades elegidas' });
  const cards = h('div', { class: 'wc-cards' });
  // Opciones grandes y táctiles: buscador, ciudades como tarjetas y local en la misma tarjeta.
  const search = h('input', { class: 'input wc-search', type: 'search', placeholder: 'Buscar ciudad o código, por ejemplo MAD', 'aria-label': 'Buscar ciudad' });
  const cityGrid = h('div', { class: 'wc-city-grid' });
  const refBar = h('div', { class: 'wc-ref-bar' });
  const options = h('section', { class: 'wc-options', hidden: true },
    h('div', { class: 'wc-options-head' },
      h('div', {}, h('h2', {}, 'Tus ciudades'), h('p', {}, 'Toca una ciudad para mostrarla u ocultarla. La estrella la pone favorita y «Local» la convierte en tu hora de referencia.')),
      search),
    refBar, cityGrid);
  const optionsBtn = h('button', { class: 'btn wc-options-btn', type: 'button', 'aria-expanded': 'false' }, 'Personalizar ciudades y hora local');
  optionsBtn.addEventListener('click', () => {
    options.hidden = !options.hidden;
    optionsBtn.setAttribute('aria-expanded', String(!options.hidden));
    optionsBtn.textContent = options.hidden ? 'Personalizar ciudades y hora local' : 'Cerrar personalización';
    if (!options.hidden) paintOptions();
  });
  search.addEventListener('input', paintOptions);

  function setReference(tz, label, cityId = '') {
    saveMini(store, { clockRefCity: cityId });
    store.setSettings({ localTimeZone: tz });
    toast('Hora local de referencia actualizada');
    paintOptions(); paint(true);
  }
  function paintOptions() {
    if (options.hidden) return;
    const now = Date.now();
    const mini = normalizeMiniApps(store.get().settings.miniApps);
    const chosen = new Set(mini.clockCities), favs = new Set(mini.clockFavorites);
    const refTz = store.get().settings.localTimeZone || '';
    clear(refBar);
    refBar.append(h('span', { class: 'wc-ref-label' }, 'Hora local de referencia'),
      h('button', { class: `btn wc-ref-chip${refTz === '' ? ' on' : ''}`, type: 'button', onClick: () => setReference('', '') }, 'Este dispositivo'),
      h('button', { class: `btn wc-ref-chip${refTz === 'UTC' ? ' on' : ''}`, type: 'button', onClick: () => setReference('UTC', 'UTC') }, 'UTC'),
      h('span', { class: 'wc-ref-now' }, refTz ? `${timeInZone(now, refTz)} · ${CITIES.find((c) => c.tz === refTz)?.name || refTz}` : `${timeInZone(now, '')} · dispositivo`));
    const q = search.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const list = CITIES.filter((c) => !q || `${c.name} ${c.code}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
      .sort((a, b) => (favs.has(b.id) - favs.has(a.id)) || a.name.localeCompare(b.name, 'es'));
    clear(cityGrid);
    if (!list.length) cityGrid.append(h('p', { class: 'wc-empty' }, 'Ninguna ciudad coincide con esa búsqueda.'));
    for (const c of list) {
      const on = chosen.has(c.id), fav = favs.has(c.id), isRef = mini.clockRefCity ? mini.clockRefCity === c.id : (refTz === c.tz && CITIES.find((x) => x.tz === refTz)?.id === c.id);
      const main = h('button', { class: 'wc-city-main', type: 'button', 'aria-pressed': String(on), onClick: () => {
        const cur = normalizeMiniApps(store.get().settings.miniApps).clockCities;
        const next = on ? cur.filter((x) => x !== c.id) : [...cur, c.id];
        if (!next.length) { toast('Deja al menos una ciudad', 'error'); return; }
        saveMini(store, { clockCities: next }); paintOptions(); paint(true);
      } },
        h('span', { class: 'wc-city-code' }, c.code),
        h('span', { class: 'wc-city-txt' }, h('b', {}, c.name), h('small', {}, `${timeInZone(now, c.tz)} · ${fmtOffset(offsetHours(now, c.tz))}`)),
        h('span', { class: 'wc-city-state' }, on ? '✓' : '+'));
      const star = h('button', { class: `wc-city-icon${fav ? ' fav' : ''}`, type: 'button', 'aria-label': `Favorita ${c.name}`, 'aria-pressed': String(fav), onClick: () => {
        const cur = normalizeMiniApps(store.get().settings.miniApps).clockFavorites;
        saveMini(store, { clockFavorites: fav ? cur.filter((x) => x !== c.id) : [...cur, c.id] });
        paintOptions();
      } }, fav ? '★' : '☆');
      const local = h('button', { class: `wc-city-local${isRef ? ' on' : ''}`, type: 'button', onClick: () => setReference(c.tz, c.name, c.id) }, isRef ? 'Es tu local' : 'Local');
      cityGrid.append(h('div', { class: `wc-city-opt${on ? ' on' : ''}${isRef ? ' ref' : ''}` }, main, star, local));
    }
  }

  let cardRefs = [];
  let lastMinute = -1;
  const paint = (force = false) => {
    const now = Date.now();
    const d = new Date(now);
    utcBig.textContent = `${timeInZone(now, 'UTC', { seconds: true })}Z`;
    const fecha = new Intl.DateTimeFormat('es-ES', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(d);
    utcDate.textContent = fecha.charAt(0).toUpperCase() + fecha.slice(1);
    const refTz = store.get().settings.localTimeZone || '';
    refTime.textContent = timeInZone(now, refTz, { seconds: true });
    const refCity = CITIES.find((c) => c.tz === refTz);
    refName.textContent = refTz ? (refCity ? refCity.name : refTz) : 'Este dispositivo';
    const minute = Math.floor(now / 60000);
    if (!force && minute === lastMinute) return;
    if (!options.hidden && document.activeElement !== search) paintOptions();
    lastMinute = minute;

    const utcHour = d.getUTCHours() + d.getUTCMinutes() / 60;
    const chosen = normalizeMiniApps(store.get().settings.miniApps).clockCities
      .map((id) => CITIES.find((c) => c.id === id)).filter(Boolean)
      .map((c) => ({ ...c, off: offsetHours(now, c.tz) }))
      .sort((a, b) => a.off - b.off);
    const refOff = refTz ? offsetHours(now, refTz) : -d.getTimezoneOffset() / 60;

    // Banda: gradiente del terminador + marcas de huso + ciudades
    clear(band);
    const grad = s('linearGradient', { id: 'wc-sky', x1: '0', x2: '1', y1: '0', y2: '0' });
    for (let o = -12; o <= 12; o += 0.5) {
      grad.append(s('stop', { offset: `${((o + 12) / 24) * 100}%`, 'stop-color': skyColorForAlt(sunPos(40, o * 15, now).alt) }));
    }
    band.append(s('defs', {}, grad));
    band.append(s('rect', { x: 0, y: 62, width: 1000, height: 96, rx: 18, fill: 'url(#wc-sky)' }));
    // Sol en el mediodía solar y luna en la medianoche
    const sunOff = ((12 - utcHour + 36) % 24) - 12;
    const sunX = ((sunOff + 12) / 24) * 1000;
    band.append(s('circle', { cx: sunX, cy: 110, r: 17, class: 'wc-sun' }));
    band.append(s('circle', { cx: (sunX + 500) % 1000, cy: 110, r: 11, class: 'wc-moon' }));
    for (let o = -12; o <= 12; o += 3) {
      const x = ((o + 12) / 24) * 1000;
      band.append(s('line', { x1: x, y1: 150, x2: x, y2: 158, class: 'wc-tick' }));
      const t = s('text', { x: Math.min(978, Math.max(22, x)), y: 178, class: 'wc-tick-label', 'text-anchor': 'middle' });
      t.textContent = o === 0 ? 'UTC' : (o > 0 ? `+${o}` : `−${-o}`);
      band.append(t);
    }
    // Ciudades: etiquetas alternas arriba/abajo y puntos alternados en vertical
    // para que los husos pegados (p. ej. LHR y MAD, a 1 h) se distingan.
    const levels = [];
    let prevX = -Infinity, prevCy = 110;
    for (const c of chosen) {
      const x = ((c.off + 12) / 24) * 1000;
      let level = 0;
      while (levels[level] != null && x - levels[level] < 118) level++;
      levels[level] = x;
      const above = level % 2 === 0;
      const labelY = above ? 44 : 208;
      const cy = x - prevX < 70 ? (prevCy === 94 ? 126 : 94) : 110;
      prevX = x; prevCy = cy;
      const [, ph] = cityPhase(c, now);
      band.append(s('line', { x1: x, y1: above ? 50 : 192, x2: x, y2: cy, class: 'wc-stem' }));
      band.append(s('circle', { cx: x, cy, r: 9, class: `wc-dot ${ph}` }));
      const name = s('text', { x: Math.min(945, Math.max(55, x)), y: labelY, class: 'wc-city-label', 'text-anchor': 'middle' });
      name.textContent = c.code;
      const time = s('text', { x: Math.min(945, Math.max(55, x)), y: labelY + (above ? -19 : 19), class: 'wc-city-time', 'text-anchor': 'middle' });
      time.textContent = timeInZone(now, c.tz);
      band.append(name, time);
    }

    // Tarjetas
    clear(cards);
    cardRefs = chosen.map((c) => {
      const [phaseLabel, ph] = cityPhase(c, now);
      const delta = c.off - refOff;
      const deltaTxt = delta === 0 ? 'misma hora que tu referencia' : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} h frente a tu referencia`;
      const timeEl = h('div', { class: 'wc-card-time' }, timeInZone(now, c.tz));
      const card = h('article', { class: `wc-card ${ph}` },
        h('div', { class: 'wc-card-top' }, h('b', {}, c.name), h('span', { class: 'wc-phase' }, phaseLabel)),
        timeEl,
        h('div', { class: 'wc-card-sub' }, `${fmtOffset(c.off)} · ${deltaTxt}`));
      cards.append(card);
      return { c, timeEl };
    });
  };

  const hero = h('div', { class: 'wc-hero' },
    h('div', { class: 'wc-hero-utc' }, h('div', { class: 'wc-kicker' }, 'UTC · ZULU'), utcBig, utcDate),
    h('div', { class: 'wc-hero-ref' }, h('div', { class: 'wc-kicker' }, 'Local de referencia'), refTime, refName));
  body.append(hero, band, cards, optionsBtn, options);
  paint(true);
  const timer = setInterval(() => { if (!document.hidden) paint(); }, 1000);
  return () => clearInterval(timer);
}

// ── Cronómetro: instrumento de cabina ────────────────────────────────────────
// Esfera como la del crono del panel: aguja de segundos, subesfera de minutos
// y digital grande. Vueltas con su barra, para ver el ritmo de un vistazo.
const chrono = { acc: 0, startedAt: null, laps: [] };
const chronoElapsed = () => chrono.acc + (chrono.startedAt ? Date.now() - chrono.startedAt : 0);
function fmtChrono(ms) {
  const t = Math.floor(ms / 100);
  const hh = Math.floor(t / 36000), mm = Math.floor((t % 36000) / 600), ss = Math.floor((t % 600) / 10), ds = t % 10;
  return hh ? `${pad(hh)}:${pad(mm)}:${pad(ss)}.${ds}` : `${pad(mm)}:${pad(ss)}.${ds}`;
}
export function buildStopwatch(body, store) {
  const dial = s('svg', { class: 'ch-dial', viewBox: '0 0 440 440', role: 'img', 'aria-label': 'Esfera del cronómetro' });
  dial.append(s('circle', { cx: 220, cy: 220, r: 208, class: 'ch-bezel' }));
  dial.append(s('circle', { cx: 220, cy: 220, r: 188, class: 'ch-face' }));
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    dial.append(s('line', {
      x1: 220 + Math.sin(a) * (big ? 158 : 170), y1: 220 - Math.cos(a) * (big ? 158 : 170),
      x2: 220 + Math.sin(a) * 182, y2: 220 - Math.cos(a) * 182, class: big ? 'ch-tick big' : 'ch-tick',
    }));
    if (big && i !== 30) {
      const t = s('text', { x: 220 + Math.sin(a) * 132, y: 220 - Math.cos(a) * 132 + 9, class: 'ch-num', 'text-anchor': 'middle' });
      t.textContent = String(i === 0 ? 60 : i);
      dial.append(t);
    }
  }
  // Subesfera de minutos (0–30) abajo
  dial.append(s('circle', { cx: 220, cy: 308, r: 46, class: 'ch-subface' }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    dial.append(s('line', { x1: 220 + Math.sin(a) * 36, y1: 308 - Math.cos(a) * 36, x2: 220 + Math.sin(a) * 43, y2: 308 - Math.cos(a) * 43, class: 'ch-tick' }));
  }
  const subHand = s('line', { x1: 220, y1: 308, x2: 220, y2: 272, class: 'ch-subhand' });
  const hand = s('g', { class: 'ch-hand' },
    s('line', { x1: 220, y1: 262, x2: 220, y2: 58 }),
    s('circle', { cx: 220, cy: 86, r: 11, class: 'ch-hand-dot' }));
  dial.append(subHand, hand, s('circle', { cx: 220, cy: 220, r: 13, class: 'ch-hub' }));

  const digital = h('div', { class: 'ch-digital', 'aria-live': 'off' }, '00:00.0');
  const lapNow = h('div', { class: 'ch-lapnow' });
  const lapsEl = h('div', { class: 'ch-laps' });
  const startBtn = h('button', { class: 'btn primary ch-btn', type: 'button' }, 'Iniciar');
  const lapBtn = h('button', { class: 'btn ch-btn', type: 'button' }, 'Vuelta');
  const resetBtn = h('button', { class: 'btn ch-btn', type: 'button' }, 'Reiniciar');

  let raf = null;
  const paint = () => {
    const ms = chronoElapsed();
    digital.textContent = fmtChrono(ms);
    const sec = (ms / 1000) % 60, min = (ms / 60000) % 30;
    hand.setAttribute('transform', `rotate(${sec * 6} 220 220)`);
    subHand.setAttribute('transform', `rotate(${min * 12} 220 308)`);
    const last = chrono.laps.at(-1) || 0;
    lapNow.textContent = chrono.laps.length ? `Vuelta actual ${fmtChrono(ms - last)}` : 'Sin vueltas todavía';
    startBtn.textContent = chrono.startedAt ? 'Pausar' : (ms > 0 ? 'Seguir' : 'Iniciar');
    lapBtn.disabled = !chrono.startedAt;
  };
  const paintLaps = () => {
    clear(lapsEl);
    const deltas = chrono.laps.map((t, i) => t - (chrono.laps[i - 1] || 0));
    const best = deltas.length ? Math.min(...deltas) : 0;
    const worst = deltas.length ? Math.max(...deltas) : 1;
    [...deltas].reverse().forEach((d, ri) => {
      const i = deltas.length - ri;
      const bar = h('span', { class: 'ch-lap-bar' });
      bar.style.width = `${Math.max(8, (d / worst) * 100)}%`;
      lapsEl.append(h('div', { class: `ch-lap${d === best && deltas.length > 1 ? ' best' : ''}` },
        h('span', { class: 'ch-lap-n' }, `Vuelta ${i}`),
        h('span', { class: 'ch-lap-track' }, bar),
        h('b', {}, fmtChrono(d))));
    });
  };
  const loop = () => { raf = null; paint(); if (chrono.startedAt) raf = requestAnimationFrame(loop); };
  startBtn.addEventListener('click', () => {
    if (chrono.startedAt) { chrono.acc = chronoElapsed(); chrono.startedAt = null; }
    else { chrono.startedAt = Date.now(); raf = requestAnimationFrame(loop); }
    paint();
  });
  lapBtn.addEventListener('click', () => { chrono.laps.push(chronoElapsed()); paintLaps(); paint(); });
  resetBtn.addEventListener('click', () => {
    chrono.acc = 0; chrono.startedAt = null; chrono.laps = [];
    paintLaps(); paint();
  });

  const winToggle = windowToggle(store, {
    label: 'Mostrar en ventana',
    desc: 'Si no, al salir de este apartado se ve en una pastilla discreta abajo a la izquierda.',
    get: () => normalizeMiniApps(store.get().settings.miniApps).showWindow.crono,
    set: (on) => saveMini(store, withShowWindow(store.get().settings.miniApps, 'crono', 'crono', on)),
  });
  body.append(h('div', { class: 'ch-wrap' },
    h('div', { class: 'ch-dial-wrap' }, dial),
    h('div', { class: 'ch-side' }, digital, lapNow,
      h('div', { class: 'ch-actions' }, startBtn, lapBtn, resetBtn),
      winToggle,
      lapsEl)));
  const onExternal = () => { paintLaps(); paint(); if (chrono.startedAt && !raf) raf = requestAnimationFrame(loop); };
  window.addEventListener('efb-clock-changed', onExternal);
  paintLaps(); paint();
  if (chrono.startedAt) raf = requestAnimationFrame(loop);
  return () => { if (raf) cancelAnimationFrame(raf); window.removeEventListener('efb-clock-changed', onExternal); winToggle._cleanup(); };
}

// ── Temporizador: varios, con nombre y repetir ───────────────────────────────
// Arco grande para el elegido y tarjetas para todos: de un vistazo ves cuál
// suena primero, a qué hora termina en UTC y en tu local, y cuánto lleva.
let selectedTimerId = null;
export function buildTimer(body, store) {
  let timers = normalizeMiniApps(store.get().settings.miniApps).timers;
  if (!timers.some((x) => x.id === selectedTimerId)) selectedTimerId = timers[0].id;
  const persist = () => saveMini(store, { timers });
  const sel = () => timers.find((x) => x.id === selectedTimerId) || timers[0];
  const leftOf = (x) => timerRemaining({ running: !!x.endsAt, endsAt: x.endsAt, remainingSec: x.remaining });

  const R = 168, C = 2 * Math.PI * R;
  const arc = s('svg', { class: 'tm-arc', viewBox: '0 0 440 440', role: 'img', 'aria-label': 'Arco del temporizador' });
  arc.append(s('circle', { cx: 220, cy: 220, r: R, class: 'tm-track' }));
  const prog = s('circle', { cx: 220, cy: 220, r: R, class: 'tm-prog', 'stroke-dasharray': C, 'stroke-dashoffset': 0, transform: 'rotate(-90 220 220)' });
  arc.append(prog);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    arc.append(s('line', { x1: 220 + Math.sin(a) * 196, y1: 220 - Math.cos(a) * 196, x2: 220 + Math.sin(a) * 208, y2: 220 - Math.cos(a) * 208, class: 'ch-tick' }));
  }
  const centerName = h('div', { class: 'tm-center-name' });
  const big = h('div', { class: 'tm-big', 'aria-live': 'polite' });
  const ends = h('div', { class: 'tm-ends' });
  const nameIn = h('input', { class: 'input tm-name', type: 'text', maxlength: '40', 'aria-label': 'Nombre del temporizador', placeholder: 'Nombre, por ejemplo Holding' });
  const repeatBtn = h('button', { class: 'btn tm-toggle', type: 'button', 'aria-pressed': 'false' }, 'Repetir al terminar');
  const startBtn = h('button', { class: 'btn primary ch-btn', type: 'button' }, 'Iniciar');
  const resetBtn = h('button', { class: 'btn ch-btn', type: 'button' }, 'Reiniciar');
  const plusBtn = h('button', { class: 'btn ch-btn', type: 'button' }, '+1 min');
  const addBtn = h('button', { class: 'btn tm-add', type: 'button' }, '+ Nuevo temporizador');
  const listEl = h('div', { class: 'tm-list' });
  const durLabel = h('div', { class: 'tm-dur-label' });
  const slider = h('input', { class: 'tm-slider', type: 'range', min: '1', max: '120', step: '1', 'aria-label': 'Duración en minutos' });
  const stepBtn = (label, delta) => h('button', { class: 'btn tm-step', type: 'button', onClick: () => bump(delta) }, label);
  const wheel = h('div', { class: 'tm-wheel' }, stepBtn('−5', -300), stepBtn('−1', -60), durLabel, stepBtn('+1', 60), stepBtn('+5', 300));
  const presets = h('div', { class: 'tm-presets-grid' }, [1, 2, 4, 5, 10, 15, 30, 45, 60].map((m) => {
    const mini = s('svg', { viewBox: '0 0 44 44', class: 'tm-preset-arc', 'aria-hidden': 'true' },
      s('circle', { cx: 22, cy: 22, r: 17, class: 'tm-preset-track' }),
      s('circle', { cx: 22, cy: 22, r: 17, class: 'tm-preset-prog', 'stroke-dasharray': 107, 'stroke-dashoffset': 107 * (1 - Math.min(1, m / 60)), transform: 'rotate(-90 22 22)' }));
    return h('button', { class: 'btn tm-preset', type: 'button', onClick: () => setDuration(m * 60) }, mini, h('span', {}, m >= 60 ? '1 h' : `${m} min`));
  }));

  function setDuration(sec) {
    const x = sel();
    x.total = Math.min(12 * 3600, Math.max(1, Math.round(sec)));
    x.remaining = x.total; x.endsAt = null; x.done = false;
    persist(); paint();
  }
  function bump(delta) {
    const x = sel();
    if (x.endsAt) { x.endsAt += delta * 1000; x.total = Math.max(x.total + delta, leftOf(x)); }
    else { x.total = Math.min(12 * 3600, Math.max(1, x.total + delta)); x.remaining = x.total; x.done = false; }
    persist(); paint();
  }
  const beep = beepTimer;
  function finish(x) {
    beep();
    if (x.repeat) {
      x.endsAt = Date.now() + x.total * 1000; x.remaining = x.total; x.done = false;
      toast(`${x.name} terminado, se repite`);
    } else {
      x.endsAt = null; x.remaining = 0; x.done = true;
      toast(`${x.name} terminado`);
    }
    persist();
  }
  function toggleRun(x) {
    if (x.endsAt) { x.remaining = leftOf(x); x.endsAt = null; }
    else {
      let l = leftOf(x);
      if (l <= 0) l = x.total;
      x.done = false; x.remaining = l; x.endsAt = Date.now() + l * 1000;
    }
    persist(); paint();
  }

  nameIn.addEventListener('change', () => {
    const x = sel();
    x.name = nameIn.value.trim().slice(0, 40) || x.name;
    nameIn.value = x.name; persist(); paint();
  });
  repeatBtn.addEventListener('click', () => { const x = sel(); x.repeat = !x.repeat; persist(); paint(); });
  startBtn.addEventListener('click', () => toggleRun(sel()));
  resetBtn.addEventListener('click', () => setDuration(sel().total));
  plusBtn.addEventListener('click', () => bump(60));
  slider.addEventListener('input', () => setDuration(Number(slider.value) * 60));
  addBtn.addEventListener('click', () => {
    if (timers.length >= 6) { toast('Máximo seis temporizadores', 'error'); return; }
    const id = `t${Date.now().toString(36)}`;
    timers.push({ id, name: `Temporizador ${timers.length + 1}`, total: 300, remaining: 300, endsAt: null, done: false, repeat: false });
    selectedTimerId = id; persist(); paint();
  });

  function paintList() {
    clear(listEl);
    const refTz = store.get().settings.localTimeZone || '';
    for (const x of timers) {
      const l = leftOf(x), frac = x.total ? l / x.total : 0;
      const bar = h('span', { class: 'tm-card-bar' }); bar.style.width = `${Math.max(0, Math.min(100, frac * 100))}%`;
      const state = x.done ? 'Terminado' : x.endsAt ? `Termina ${timeInZone(x.endsAt, 'UTC')} Z · ${timeInZone(x.endsAt, refTz)} local` : 'En pausa';
      listEl.append(h('article', { class: `tm-card${x.id === selectedTimerId ? ' on' : ''}${x.done ? ' done' : ''}` },
        h('button', { class: 'tm-card-main', type: 'button', onClick: () => { selectedTimerId = x.id; paint(); } },
          h('span', { class: 'tm-card-top' }, h('b', {}, x.name), h('span', {}, x.repeat ? '↻' : '')),
          h('span', { class: 'tm-card-time' }, fmtDuration(l)),
          h('span', { class: 'tm-card-track' }, bar),
          h('small', {}, state)),
        h('div', { class: 'tm-card-actions' },
          h('button', { class: 'btn tm-card-btn', type: 'button', onClick: () => toggleRun(x) }, x.endsAt ? 'Pausar' : 'Iniciar'),
          timers.length > 1 ? h('button', { class: 'btn tm-card-btn', type: 'button', 'aria-label': `Borrar ${x.name}`, onClick: () => {
            timers = timers.filter((y) => y.id !== x.id);
            if (selectedTimerId === x.id) selectedTimerId = timers[0].id;
            persist(); paint();
          } }, 'Borrar') : null)));
    }
  }

  function paint() {
    for (const x of timers) if (x.endsAt && leftOf(x) <= 0) finish(x);
    const x = sel(), l = leftOf(x), refTz = store.get().settings.localTimeZone || '';
    centerName.textContent = x.name;
    big.textContent = fmtDuration(l);
    const frac = x.total > 0 ? l / x.total : 0;
    prog.setAttribute('stroke-dashoffset', String(C * (1 - frac)));
    prog.classList.toggle('warn', !!x.endsAt && l <= 10 && l > 0);
    prog.classList.toggle('done', x.done);
    big.classList.toggle('mini-done-text', x.done);
    ends.textContent = x.done ? 'Terminado'
      : x.endsAt ? `Termina a las ${timeInZone(x.endsAt, 'UTC')} Z · ${timeInZone(x.endsAt, refTz)} local`
      : `Duración ${fmtDuration(x.total)} · listo para iniciar`;
    if (document.activeElement !== nameIn) nameIn.value = x.name;
    repeatBtn.setAttribute('aria-pressed', String(x.repeat));
    repeatBtn.classList.toggle('on', x.repeat);
    repeatBtn.textContent = x.repeat ? '↻ Repetir: sí' : 'Repetir al terminar';
    durLabel.textContent = fmtDuration(x.total);
    if (document.activeElement !== slider) slider.value = String(Math.max(1, Math.min(120, Math.round(x.total / 60))));
    startBtn.textContent = x.endsAt ? 'Pausar' : (l > 0 && l < x.total ? 'Seguir' : 'Iniciar');
    winToggle._refresh();
    paintList();
  }

  const winToggle = windowToggle(store, {
    label: 'Mostrar en ventana',
    desc: 'Solo para el temporizador elegido. Si no, al salir de este apartado se ve en una pastilla discreta abajo a la izquierda.',
    get: () => !!normalizeMiniApps(store.get().settings.miniApps).showWindow.timers[selectedTimerId],
    set: (on) => saveMini(store, withShowWindow(store.get().settings.miniApps, 'temporizador', selectedTimerId, on)),
  });
  body.append(
    h('div', { class: 'tm-wrap' },
      h('div', { class: 'tm-arc-wrap' }, arc, h('div', { class: 'tm-center' }, centerName, big, ends)),
      h('div', { class: 'ch-side tm-side' },
        h('div', { class: 'wc-kicker' }, 'Nombre y repetición'),
        h('div', { class: 'tm-name-row' }, nameIn, repeatBtn),
        h('div', { class: 'wc-kicker' }, 'Duración'),
        wheel, slider, presets,
        h('div', { class: 'ch-actions' }, startBtn, plusBtn, resetBtn),
        winToggle)),
    h('div', { class: 'tm-list-head' }, h('h2', {}, 'Tus temporizadores'), addBtn),
    listEl);
  paint();
  const timer = setInterval(() => { if (timers.some((x) => x.endsAt)) paint(); }, 200);
  const unsub = store.subscribe((state, keys) => {
    if (!keys.includes('settings')) return;
    const next = normalizeMiniApps(state.settings.miniApps).timers;
    if (JSON.stringify(next) === JSON.stringify(timers)) return;
    timers = next;
    if (!timers.some((x) => x.id === selectedTimerId)) selectedTimerId = timers[0].id;
    paint();
  });
  return () => { clearInterval(timer); unsub(); winToggle._cleanup(); };
}

// ── Pastilla discreta / ventana flotante ─────────────────────────────────────
// Por defecto, crono y temporizadores en marcha se ven en pastillas apiladas
// abajo a la izquierda en cualquier pantalla (cada una con su nombre y su
// tiempo, sin esconder ninguna tras un «+N»). Si el piloto activa «Mostrar en
// ventana» para uno, ese sale en ventana simple arrastrable, minimizable a
// su pastilla; cerrar la ventana no para el tiempo. La pastilla no se
// duplica en su propio apartado; la ventana sí se ve ahí, para notar el
// efecto al tocar el interruptor.
const overlayMinimized = new Set();
const overlayPos = new Map();
let overlayZ = 1150;

export function mountClockOverlay(store) {
  const host = h('div', { class: 'clock-overlay', 'aria-live': 'off' });
  const pills = h('div', { class: 'clock-pills' });
  const wins = h('div', { class: 'clock-wins' });
  host.append(pills, wins);
  let signature = '';
  let refs = new Map();

  const routeTab = () => {
    const id = (location.hash.replace(/^#\/?/, '') || '').split('?')[0];
    return id === 'reloj' ? normalizeMiniApps(store.get().settings.miniApps).clockTab : '';
  };
  const goTab = (tab) => {
    saveMini(store, { clockTab: tab });
    if ((location.hash.replace(/^#\/?/, '') || '').split('?')[0] === 'reloj') {
      window.dispatchEvent(new CustomEvent('efb-clock-tab', { detail: tab }));
    } else location.hash = '#/reloj';
  };
  const setShowWindow = (item, on) => {
    saveMini(store, withShowWindow(store.get().settings.miniApps, item.type, item.id, on));
  };
  const saveTimers = (timers) => saveMini(store, { timers });
  const notifyChrono = () => window.dispatchEvent(new CustomEvent('efb-clock-changed'));

  function finishDueTimers() {
    // Si el apartado Temporizador está abierto, su constructor ya avisa.
    if (routeTab() === 'temporizador') return;
    const mini = normalizeMiniApps(store.get().settings.miniApps);
    let changed = false;
    const timers = mini.timers.map((x) => {
      if (!x.endsAt || x.endsAt > Date.now()) return x;
      changed = true;
      beepTimer();
      if (x.repeat) {
        toast(`${x.name} terminado, se repite`);
        return { ...x, endsAt: Date.now() + x.total * 1000, remaining: x.total, done: false };
      }
      toast(`${x.name} terminado`);
      return { ...x, endsAt: null, remaining: 0, done: true };
    });
    if (changed) saveTimers(timers);
  }

  function activeItems() {
    const mini = normalizeMiniApps(store.get().settings.miniApps);
    const items = clockOverlayItems(mini, chrono).map((item) => {
      if (item.type === 'crono') {
        return { ...item, time: () => fmtChrono(chronoElapsed()), sub: () => chrono.startedAt ? 'En marcha' : 'En pausa' };
      }
      const x = mini.timers.find((t) => t.id === item.id);
      return {
        ...item, timer: x,
        time: () => fmtDuration(timerRemaining({ running: !!x.endsAt, endsAt: x.endsAt, remainingSec: x.remaining })),
        sub: () => x.done ? 'Terminado' : x.endsAt ? `Termina ${timeInZone(x.endsAt, 'UTC')} Z` : 'En pausa',
      };
    });
    return { mini, items };
  }

  function toggleRun(item) {
    if (item.type === 'crono') {
      if (chrono.startedAt) { chrono.acc = chronoElapsed(); chrono.startedAt = null; }
      else chrono.startedAt = Date.now();
      notifyChrono();
    } else {
      const mini = normalizeMiniApps(store.get().settings.miniApps);
      const timers = mini.timers.map((x) => {
        if (x.id !== item.timer.id) return x;
        if (x.endsAt) return { ...x, remaining: timerRemaining({ running: true, endsAt: x.endsAt }), endsAt: null };
        const left = x.done || x.remaining <= 0 ? x.total : x.remaining;
        return { ...x, done: false, remaining: left, endsAt: Date.now() + left * 1000 };
      });
      saveTimers(timers);
    }
    signature = ''; paint();
  }
  function resetItem(item) {
    if (item.type === 'crono') {
      chrono.acc = 0; chrono.startedAt = null; chrono.laps = [];
      overlayMinimized.delete(item.key); notifyChrono();
    } else {
      const mini = normalizeMiniApps(store.get().settings.miniApps);
      saveTimers(mini.timers.map((x) => x.id === item.timer.id
        ? { ...x, remaining: x.total, endsAt: null, done: false } : x));
      overlayMinimized.delete(item.key);
    }
    signature = ''; paint();
  }
  function renameItem(item, name) {
    const clean = name.trim().slice(0, 40);
    if (!clean) { signature = ''; paint(); return; }
    if (item.type === 'crono') {
      const cur = normalizeMiniApps(store.get().settings.miniApps);
      saveMini(store, { names: { ...cur.names, crono: clean } });
    } else {
      const mini = normalizeMiniApps(store.get().settings.miniApps);
      saveTimers(mini.timers.map((x) => x.id === item.timer.id ? { ...x, name: clean } : x));
    }
    signature = ''; paint();
  }

  // Pastilla B aprobada: corta, todo unido, nombre+tiempo y, dentro de la
  // misma pastilla sin líneas intermedias, pausa/continuar y cruz para
  // quitarla. Glifos pequeños a escala de la letra, en blanco brillante;
  // la zona táctil de cada icono es de 44×52 aunque el dibujo sea fino.
  function pillIcon(kind) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'clock-pill-icon');
    svg.setAttribute('aria-hidden', 'true');
    const add = (tag, attrs) => {
      const n = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      svg.append(n);
    };
    if (kind === 'pause') {
      add('rect', { x: 7.2, y: 5.5, width: 3.4, height: 13, rx: 1.7, fill: '#fff' });
      add('rect', { x: 13.4, y: 5.5, width: 3.4, height: 13, rx: 1.7, fill: '#fff' });
    } else if (kind === 'play') {
      add('path', { d: 'M8.5 5.8v12.4c0 .9 1 1.5 1.8 1L20 13c.8-.5.8-1.6 0-2.1L10.3 4.8c-.8-.5-1.8.1-1.8 1Z', fill: '#fff' });
    } else {
      add('path', { d: 'M7 7l10 10M17 7L7 17', fill: 'none', stroke: '#fff', 'stroke-width': 2.1, 'stroke-linecap': 'round' });
    }
    return svg;
  }

  function makePill(item, mini) {
    const timeEl = h('b', { class: 'clock-pill-time' }, item.time());
    const main = h('button', {
      class: 'clock-pill-main', type: 'button',
      title: 'Abrir en Reloj',
      onClick: () => goTab(item.tab),
    }, h('span', { class: 'clock-pill-name' }, item.name), timeEl);
    const runBtn = h('button', {
      class: 'clock-pill-btn', type: 'button',
      'aria-label': item.running ? 'Pausar' : 'Seguir',
      title: item.running ? 'Pausar' : 'Seguir',
      onClick: () => toggleRun(item),
    }, pillIcon(item.running ? 'pause' : 'play'));
    const quitBtn = h('button', {
      class: 'clock-pill-btn', type: 'button',
      'aria-label': 'Quitar', title: 'Quitar',
      onClick: () => resetItem(item),
    }, pillIcon('close'));
    const el = h('div', { class: `clock-pill${item.done ? ' done' : ''}`, dataset: { key: item.key } }, main, runBtn, quitBtn);
    refs.set(item.key, { timeEl });
    return el;
  }

  function makeWindow(item, index) {
    const timeEl = h('div', { class: 'clock-win-time' }, item.time());
    const subEl = h('div', { class: 'clock-win-sub' }, item.sub());
    const nameIn = h('input', {
      class: 'clock-win-name', type: 'text', maxlength: '40', value: item.name,
      'aria-label': 'Nombre de la ventana', title: 'Toca para cambiar el nombre',
    });
    nameIn.addEventListener('change', () => renameItem(item, nameIn.value));
    const minBtn = h('button', { class: 'clock-win-btn', type: 'button', 'aria-label': 'Minimizar a pastilla', title: 'Minimizar',
      onClick: () => { overlayMinimized.add(item.key); signature = ''; paint(); } }, '−');
    const closeBtn = h('button', { class: 'clock-win-btn', type: 'button', 'aria-label': 'Cerrar ventana y volver a pastilla', title: 'Cerrar ventana',
      onClick: () => { overlayMinimized.delete(item.key); setShowWindow(item, false); signature = ''; paint(); } }, '×');
    const head = h('div', { class: 'clock-win-head' }, nameIn, minBtn, closeBtn);
    const actions = h('div', { class: 'clock-win-actions' },
      h('button', { class: 'btn primary clock-win-action', type: 'button', onClick: () => toggleRun(item) },
        item.running ? 'Pausar' : 'Seguir'),
      item.type === 'crono'
        ? h('button', { class: 'btn clock-win-action', type: 'button', disabled: !item.running,
            onClick: () => { chrono.laps.push(chronoElapsed()); notifyChrono(); toast('Vuelta guardada'); } }, 'Vuelta')
        : h('button', { class: 'btn clock-win-action', type: 'button',
            onClick: () => {
              const mini = normalizeMiniApps(store.get().settings.miniApps);
              saveTimers(mini.timers.map((x) => x.id === item.timer.id
                ? { ...x, total: x.total + 60, endsAt: x.endsAt ? x.endsAt + 60000 : null,
                    remaining: x.endsAt ? x.remaining : Math.min(x.total + 60, x.remaining + 60) } : x));
              signature = ''; paint();
            } }, '+1 min'),
      h('button', { class: 'btn clock-win-action', type: 'button', onClick: () => resetItem(item) }, 'Reiniciar'));
    const el = h('section', { class: `clock-win${item.done ? ' done' : ''}`, dataset: { key: item.key },
      'aria-label': `Ventana ${item.name}` }, head, timeEl, subEl, actions);
    const pos = overlayPos.get(item.key);
    if (pos) { el.style.left = `${pos.x}px`; el.style.top = `${pos.y}px`; el.style.right = 'auto'; el.style.bottom = 'auto'; }
    else { el.style.right = `${18 + index * 18}px`; el.style.bottom = `${20 + index * 18}px`; }
    el.style.zIndex = String(++overlayZ);
    el.addEventListener('pointerdown', () => { el.style.zIndex = String(++overlayZ); });
    head.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button, input')) return;
      const rect = el.getBoundingClientRect();
      const dx = ev.clientX - rect.left, dy = ev.clientY - rect.top;
      head.setPointerCapture(ev.pointerId);
      const move = (e) => {
        const x = Math.min(Math.max(8, e.clientX - dx), window.innerWidth - rect.width - 8);
        const y = Math.min(Math.max(8, e.clientY - dy), window.innerHeight - rect.height - 8);
        el.style.left = `${x}px`; el.style.top = `${y}px`; el.style.right = 'auto'; el.style.bottom = 'auto';
        overlayPos.set(item.key, { x, y });
      };
      const up = () => {
        head.removeEventListener('pointermove', move);
        head.removeEventListener('pointerup', up);
        head.removeEventListener('pointercancel', up);
      };
      head.addEventListener('pointermove', move);
      head.addEventListener('pointerup', up);
      head.addEventListener('pointercancel', up);
    });
    refs.set(item.key, { timeEl, subEl });
    return el;
  }

  function paint() {
    finishDueTimers();
    const { mini, items } = activeItems();
    const tab = routeTab();
    const shown = items
      .map((item) => ({ item, display: clockItemDisplay(item, { tab, minimized: overlayMinimized.has(item.key) }) }))
      .filter((x) => x.display);
    const sig = JSON.stringify([
      tab,
      shown.map(({ item, display }) => [item.key, item.name, item.running, item.done, display]),
    ]);
    if (sig !== signature) {
      signature = sig;
      refs = new Map();
      clear(pills); clear(wins);
      let winIndex = 0;
      for (const { item, display } of shown) {
        if (display === 'window') wins.append(makeWindow(item, winIndex++));
        else pills.append(makePill(item, mini));
      }
      host.hidden = !shown.length;
    }
    for (const { item } of shown) {
      const ref = refs.get(item.key);
      if (!ref) continue;
      ref.timeEl.textContent = item.time();
      if (ref.subEl) ref.subEl.textContent = item.sub();
    }
  }

  const timer = setInterval(() => { if (!document.hidden) paint(); }, 200);
  const unsub = store.subscribe(() => paint());
  const onHash = () => { signature = ''; paint(); };
  window.addEventListener('hashchange', onHash);
  paint();
  host._cleanup = () => {
    clearInterval(timer); unsub();
    window.removeEventListener('hashchange', onHash);
  };
  return host;
}
