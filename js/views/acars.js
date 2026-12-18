// Sección «ACARS» de la app Zibo: bandeja con los mensajes (hoja de carga, OOOI, tiempo, aerolínea).
// Los mensajes también van a la CDU del Zibo (página ACARS) cuando el plugin AEA ACARS está conectado.
import { h, clear, toast } from '../util.js';
import { note } from '../ui.js';
import { lang } from '../i18n.js';
import { store } from '../store.js';
import { fetchMetars, fetchTafs } from '../wx.js';
import { buildWeather, buildOooi, buildLoadsheet, buildPrelim, hhmmZ, unreadCount } from '../acars.js';
import { watchXPlane, acarsState } from '../xplane.js';
import { perfCg } from '../acarswatch.js';
import { hoppieCfg, hoppieSend } from '../hoppie.js';
import { postAcars, resendAcars, removeAcars, clearAcars, readAllAcars } from '../acarsbox.js';

const T = (es, en) => (lang === 'en' ? en : es);
const KIND = { loadsheet: ['Hoja de carga', 'Loadsheet'], oooi: ['OOOI', 'OOOI'], weather: ['Tiempo', 'Weather'], company: ['Aerolínea', 'Airline'], pilot: ['Piloto', 'Pilot'] };

export function buildAcars() {
  const root = h('div', { class: 'stack acars ac' });
  let to = '', txt = '', icao = null, busy = false, filter = 'all', sure = false, gx = null;
  const stopGx = watchXPlane((x) => { gx = x; });

  // Envío manual de cada tipo de mensaje (para probarlos): llevan un identificador propio, así no chocan con los automáticos
  async function manual(kind) {
    if (busy) return;
    busy = true; paint();
    try {
      const f = store.get().flight, now = Date.now(), s = gx?.online ? gx.state : null;
      let msg;
      if (kind === 'PLS') {
        msg = buildPrelim({ flight: f, key: `m${now}`, at: now, cgTow: f ? perfCg(f) : null });
        if (!msg) { toast(T('Carga un plan de SimBrief para la preliminar.', 'Load a SimBrief plan for the preliminary.'), 'warn'); return; }
      } else if (kind === 'LS') {
        const a = await acarsState(), o = f?.ofp, uk = o?.units === 'lb' ? 0.45359237 : 1;
        const planGw = o?.weights?.zfw != null && o?.fuel?.ramp != null ? (o.weights.zfw + o.fuel.ramp) * uk : null;
        msg = buildLoadsheet({ flight: f, board: s?.board || { pax: o?.weights?.pax ?? 0, cargo: 0 }, weightKg: s?.weight ?? planGw, fuelKg: s?.fuel?.total ?? (o?.fuel?.ramp != null ? o.fuel.ramp * uk : null), cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks, at: now });
        msg.id = `ls-m${now}`;
      } else {
        msg = buildOooi({ kind, key: `m${now}`, flight: f, at: now, fuelKg: s?.fuel?.total ?? null });
      }
      const r = await postAcars(msg);
      toast(r.sent ? T('Enviado a la CDU.', 'Sent to the CDU.') : T('Guardado en ACARS (CDU no conectada).', 'Saved in ACARS (CDU not connected).'), r.sent ? 'ok' : 'warn');
    } finally { busy = false; paint(); }
  }

  // Envío de prueba por Hoppie (temporal, hasta usar el texto libre de la CDU)
  async function sendPilot() {
    if (busy) return;
    busy = true; paint();
    try {
      const r = await hoppieSend(to, txt);
      if (r.ok) { txt = ''; toast(r.unconfirmed ? T('Mensaje mandado (Hoppie no confirma la entrega).', 'Message sent (Hoppie did not confirm delivery).') : T('Mensaje mandado por Hoppie.', 'Message sent through Hoppie.'), 'ok'); }
      else toast(r.error === 'blocked' ? T('No se pudo conectar con Hoppie.', 'Could not reach Hoppie.') : r.error === 'empty' ? T('Falta el indicativo o el mensaje.', 'Callsign or message missing.') : r.error === 'config' ? T('Pon tu código de Hoppie en Ajustes.', 'Enter your Hoppie code in Settings.') : `Hoppie: ${r.error}`, 'warn');
    } finally { busy = false; paint(); }
  }

  const airports = () => {
    const f = store.get().flight;
    return [f?.dep?.icao, f?.arr?.icao, f?.alt?.icao || f?.ofp?.alternate?.icao].filter((x, i, a) => x && a.indexOf(x) === i);
  };

  async function ask(kind) {
    const id = String(icao || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(id) || busy) { if (!busy) toast(T('Escribe un código ICAO de 4 letras.', 'Enter a 4-letter ICAO code.'), 'warn'); return; }
    busy = true; paint();
    try {
      const [m, t] = await Promise.all([kind !== 'taf' ? fetchMetars([id], true).catch(() => ({})) : {}, kind !== 'metar' ? fetchTafs([id], true).catch(() => ({})) : {}]);
      const metar = m[id] || null, taf = t[id] || null;
      if (!metar && !taf) { toast(T('No hay datos de tiempo para ese aeropuerto ahora mismo.', 'No weather data for that airport right now.'), 'warn'); return; }
      const r = await postAcars(buildWeather({ icao: id, metar, taf, flight: store.get().flight }));
      toast(r.sent ? T('Tiempo enviado a la CDU.', 'Weather sent to the CDU.') : T('Guardado en ACARS (CDU no conectada).', 'Saved in ACARS (CDU not connected).'), r.sent ? 'ok' : 'warn');
    } finally { busy = false; paint(); }
  }

  const card = (m) => {
    const k = KIND[m.kind] || ['Mensaje', 'Message'];
    return h('article', { class: `ac-msg${m.read ? '' : ' new'}` },
      h('header', {},
        h('span', { class: 'ac-tag', dataset: { kind: m.kind } }, T(k[0], k[1])),
        h('b', {}, m.title),
        h('span', { class: 'muted ac-time' }, `${hhmmZ(m.at)} · ${m.from}`)),
      h('pre', { class: 'ac-text' }, m.text),
      m.out ? h('footer', {}, h('span', { class: 'ac-cdu on' }, T('Enviado', 'Sent')), h('span', { class: 'ac-sp' }), h('button', { type: 'button', class: 'btn', 'aria-label': T('Borrar', 'Delete'), onClick: () => removeAcars(m.id) }, '✕')) : h('footer', {},
        h('span', { class: `ac-cdu${m.sent ? ' on' : ''}` }, m.sent ? T('En la CDU', 'On the CDU') : T('Sin enviar a la CDU', 'Not sent to the CDU')),
        h('span', { class: 'ac-sp' }),
        h('button', { type: 'button', class: 'btn', onClick: async () => { const ok = await resendAcars(m.id); toast(ok ? T('Enviado a la CDU.', 'Sent to the CDU.') : T('La CDU no contesta (¿plugin AEA ACARS?).', 'The CDU is not answering (AEA ACARS plugin?).'), ok ? 'ok' : 'warn'); } }, T('Enviar a la CDU', 'Send to CDU')),
        h('button', { type: 'button', class: 'btn', 'aria-label': T('Borrar', 'Delete'), onClick: () => removeAcars(m.id) }, '✕')));
  };

  function paint() {
    const inbox = store.get().acars || [];
    const list = filter === 'all' ? inbox : inbox.filter((m) => m.kind === filter);
    const aps = airports();
    if (icao == null) icao = aps[0] || '';
    clear(root);
    const hp = hoppieCfg();
    root.append(
      h('section', { class: 'panel' }, h('div', { class: 'panel-b stack' },
        h('h2', {}, T('Mensaje de prueba por Hoppie', 'Hoppie test message')),
        hp.ready ? h('div', { class: 'stack' },
          h('input', { class: 'ac-icao ac-call', type: 'text', maxlength: '8', value: to, placeholder: T('Indicativo (ej. IBE123)', 'Callsign (e.g. IBE123)'), 'aria-label': T('Indicativo', 'Callsign'), autocapitalize: 'characters', onInput: (e) => { to = e.target.value.toUpperCase(); } }),
          h('textarea', { class: 'input ac-ta', rows: '3', maxlength: '220', placeholder: T('Mensaje', 'Message'), 'aria-label': T('Mensaje', 'Message'), onInput: (e) => { txt = e.target.value; } }, txt),
          h('div', { class: 'ac-row' }, h('button', { type: 'button', class: 'btn primary', disabled: busy, onClick: sendPilot }, busy ? T('Mandando…', 'Sending…') : T('Mandar', 'Send')), h('span', { class: 'muted' }, T(`Desde ${hp.call}`, `From ${hp.call}`))))
          : note(T('Pon tu código de Hoppie en Ajustes, en Vuelo y SimBrief.', 'Enter your Hoppie code in Settings, under Flight and SimBrief.'))),
      ),
      h('section', { class: 'panel' }, h('div', { class: 'panel-b stack' },
        h('h2', {}, T('Mandar un mensaje a la CDU', 'Send a message to the CDU')),
        h('div', { class: 'ac-row' },
          h('button', { type: 'button', class: 'btn', disabled: busy, onClick: () => manual('PLS') }, T('Preliminar', 'Preliminary')),
          h('button', { type: 'button', class: 'btn', disabled: busy, onClick: () => manual('LS') }, T('Hoja de carga', 'Loadsheet')),
          ...['OUT', 'OFF', 'ON', 'IN'].map((k) => h('button', { type: 'button', class: 'btn', disabled: busy, onClick: () => manual(k) }, k)))),
      ),
      h('section', { class: 'panel' }, h('div', { class: 'panel-b stack' },
        h('h2', {}, T('Pedir el tiempo', 'Request weather')),
        h('div', { class: 'ac-row' },
          ...aps.map((a) => h('button', { type: 'button', class: `ac-chip${icao === a ? ' on' : ''}`, onClick: () => { icao = a; paint(); } }, a)),
          h('input', { class: 'ac-icao', type: 'text', maxlength: '4', value: aps.includes(icao) ? '' : (icao || ''), placeholder: T('Otro ICAO', 'Other ICAO'), 'aria-label': 'ICAO', autocapitalize: 'characters', onInput: (e) => { icao = e.target.value.toUpperCase(); e.target.value = icao; } })),
        h('div', { class: 'ac-row' },
          h('button', { type: 'button', class: 'btn primary', disabled: busy, onClick: () => ask('both') }, busy ? T('Pidiendo…', 'Requesting…') : 'METAR + TAF'),
          h('button', { type: 'button', class: 'btn', disabled: busy, onClick: () => ask('metar') }, 'METAR'),
          h('button', { type: 'button', class: 'btn', disabled: busy, onClick: () => ask('taf') }, 'TAF')))),
      h('div', { class: 'ac-bar' },
        h('nav', { class: 'ac-filters' },
          ...[['all', T('Todos', 'All')], ['loadsheet', T('Hoja de carga', 'Loadsheet')], ['oooi', 'OOOI'], ['weather', T('Tiempo', 'Weather')], ['company', T('Aerolínea', 'Airline')], ['pilot', T('Pilotos', 'Pilots')]]
            .map(([k, l]) => h('button', { type: 'button', class: filter === k ? 'on' : '', onClick: () => { filter = k; paint(); } }, l))),
        inbox.length ? h('button', { type: 'button', class: 'btn', onClick: () => { if (sure) { sure = false; clearAcars(); } else { sure = true; paint(); setTimeout(() => { if (sure) { sure = false; paint(); } }, 4000); } } }, sure ? T('¿Seguro? Pulsa otra vez', 'Sure? Tap again') : T('Borrar todo', 'Clear all')) : null),
      list.length ? h('div', { class: 'stack' }, ...list.map(card))
        : note(inbox.length ? T('No hay mensajes de este tipo.', 'No messages of this type.') : T('Aún no hay mensajes. Los mensajes del vuelo aparecerán aquí.', 'No messages yet. Flight messages will appear here.')));
    if (unreadCount(inbox)) setTimeout(readAllAcars, 1500);
  }

  paint();
  const off = store.subscribe((_s, keys) => { if (keys.includes('acars')) paint(); });
  root.cleanup = () => { off(); stopGx(); };
  return root;
}
