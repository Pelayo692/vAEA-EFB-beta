// Sección «ACARS» de la app Zibo: bandeja de mensajes de compañía, estilo ACARS.
// La hoja de carga llega sola al acabar el embarque y también se manda a la CDU del Zibo.
import { h, toast } from '../util.js';
import { buildLoadsheet, addMessage } from '../acars.js';
import { acarsState, sendAcars, xp } from '../xplane.js';
import { panel, note } from '../ui.js';
import { lang } from '../i18n.js';
import { store } from '../store.js';

const T = (es, en) => (lang === 'en' ? en : es);
const MONO = 'margin:0;padding:14px 16px;border-radius:10px;background:#0a1420;color:#bfe3c8;'
  + 'font:600 15px/1.65 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-word';

export function buildAcars() {
  const root = h('div', { class: 'stack acars' });
  const list = h('div', { class: 'stack' });

  const ack = (id) => store.set({ acars: (store.get().acars || []).map((m) => (m.id === id ? { ...m, ack: true, read: true } : m)) });

  const card = (m) => {
    const d = new Date(m.at);
    const when = d.toLocaleString(lang === 'en' ? 'en-GB' : 'es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const head = [
      `ACARS ${m.from || 'OPS'}${m.callsign ? ` > ${m.callsign}` : ''}${m.dep && m.arr ? ` ${m.dep}-${m.arr}` : ''}`,
      `${m.title || 'MSG'}  ${when}`,
      '-'.repeat(34),
    ].join('\n');
    return panel(null, h('div', { class: 'stack' },
      h('div', { class: 'row between' },
        h('b', {}, `${m.from || 'OPS'} · ${m.title || 'ACARS'}${m.read ? '' : ` · ${T('NUEVO', 'NEW')}`}`),
        h('span', { class: 'muted' }, when)),
      h('pre', { style: MONO }, `${head}\n${m.text || ''}`),
      h('div', { class: 'row' },
        m.ack
          ? h('span', { class: 'gd-ok-txt' }, h('b', {}, `ACK ✓ ${T('confirmado', 'acknowledged')}`))
          : h('button', { class: 'btn primary', type: 'button', onClick: () => ack(m.id) }, 'ACK'),
        h('span', { class: 'muted' }, T('También enviado a la CDU del Zibo (página ACARS).', 'Also sent to the Zibo CDU (ACARS page).')))));
  };

  const paint = () => {
    const inbox = store.get().acars || [];
    list.replaceChildren(...(inbox.length
      ? inbox.map(card)
      : [note(T('Sin mensajes todavía. Al acabar el embarque en Ground te llegará aquí y a la CDU la hoja de carga final.', 'No messages yet. When boarding finishes in Ground, the final loadsheet will arrive here and on the CDU.'))]));
  };
  // Botón temporal (prueba): manda la hoja ahora con los datos actuales, sin esperar al fin de embarque.
  const sendNow = async () => {
    const a = await acarsState();
    const s = xp.state || {};
    const weightKg = a?.weight ?? s.weight, fuelKg = a?.fuel ?? s.fuel?.total;
    if (!Number.isFinite(weightKg) || !Number.isFinite(fuelKg)) { toast(T('Sin datos del avión: abre X-Plane con el plugin AEA ACARS.', 'No aircraft data: open X-Plane with the AEA ACARS plugin.'), 'error'); return; }
    const msg = buildLoadsheet({ flight: store.get().flight, board: s.board || {}, weightKg, fuelKg, cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks });
    store.set({ acars: addMessage(store.get().acars, msg) });
    const ok = await sendAcars({ from: msg.from, title: msg.title, callsign: msg.callsign, text: msg.text });
    toast(ok ? T('ACARS: hoja de carga enviada a la CDU y a la bandeja.', 'ACARS: loadsheet sent to the CDU and the inbox.')
      : T('Hoja en la bandeja, pero el plugin AEA ACARS no responde para la CDU.', 'Loadsheet in the inbox, but the AEA ACARS plugin is not responding for the CDU.'), ok ? 'ok' : 'error');
  };
  root.append(h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onClick: sendNow }, T('Enviar hoja de carga ahora', 'Send loadsheet now'))));
  paint();
  const inbox = store.get().acars || [];
  if (inbox.some((m) => !m.read)) store.set({ acars: inbox.map((m) => ({ ...m, read: true })) });
  const off = store.subscribe((_s, keys) => { if (keys.includes('acars')) paint(); });
  root.append(list); // el botón temporal va antes de la bandeja
  root.cleanup = () => off();
  return root;
}
