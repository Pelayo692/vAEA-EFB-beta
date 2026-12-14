// Sección «ACARS» de la app Zibo: la hoja va directamente a la CDU del Zibo
// (página ACARS), no a una bandeja en la EFB. Aquí solo queda el botón temporal
// de prueba para enviarla ahora sin esperar al fin de embarque.
import { h, toast } from '../util.js';
import { buildLoadsheet } from '../acars.js';
import { acarsState, sendAcars, xp } from '../xplane.js';
import { note } from '../ui.js';
import { lang } from '../i18n.js';
import { store } from '../store.js';

const T = (es, en) => (lang === 'en' ? en : es);

export function buildAcars() {
  const root = h('div', { class: 'stack acars' });
  const sendNow = async () => {
    const a = await acarsState();
    const s = xp.state || {};
    const weightKg = a?.weight ?? s.weight, fuelKg = a?.fuel ?? s.fuel?.total;
    if (!Number.isFinite(weightKg) || !Number.isFinite(fuelKg)) { toast(T('Sin datos del avión: abre X-Plane con el plugin AEA ACARS.', 'No aircraft data: open X-Plane with the AEA ACARS plugin.'), 'error'); return; }
    const msg = buildLoadsheet({ flight: store.get().flight, board: s.board || {}, weightKg, fuelKg, cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks });
    const ok = await sendAcars({ from: msg.from, title: msg.title, callsign: msg.callsign, text: msg.text });
    toast(ok ? T('ACARS: hoja de carga enviada a la CDU.', 'ACARS: loadsheet sent to the CDU.')
      : T('El plugin AEA ACARS no responde: la hoja no ha llegado a la CDU.', 'The AEA ACARS plugin is not responding: the loadsheet did not reach the CDU.'), ok ? 'ok' : 'error');
  };
  root.append(
    note(T('La hoja de carga final llega directamente a la CDU del Zibo (página ACARS) al acabar el embarque.', 'The final loadsheet goes straight to the Zibo CDU (ACARS page) when boarding finishes.')),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onClick: sendNow }, T('Enviar hoja de carga ahora', 'Send loadsheet now'))));
  return root;
}
