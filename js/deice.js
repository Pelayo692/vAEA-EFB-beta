// Camión de deshielo del Zibo: se pide con su propio comando, que se busca por nombre en la lista pública de
// comandos de X-Plane (API web local, X-Plane 12.1.4 o superior). Solo funciona en el ordenador del simulador.
import { xpList, xpSocket } from './xpapi.js';
import { toast } from './util.js';
import { lang } from './i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);
let cached = null;

async function findDeiceCommand() {
  if (cached) return cached;
  const list = await xpList('commands');
  const txt = (c) => `${c.name} ${c.description || ''}`;
  const de = list.filter((c) => /^laminar\/B738\//i.test(c.name) && /de[-_ ]?ic(e|ing|er)/i.test(txt(c)));
  cached = de.find((c) => /truck|veh/i.test(txt(c))) || null;
  return cached || { none: true, seen: de.map((c) => c.name) };
}

/** Pide (o retira, si ya está) el camión de deshielo del Zibo. */
export async function callDeice() {
  let cmd;
  try { cmd = await findDeiceCommand(); } catch {
    toast(T('No puedo hablar con X-Plane. El deshielo se pide desde el ordenador del simulador, con X-Plane 12.1.4 o superior.', 'Cannot reach X-Plane. De-icing is requested from the simulator computer, with X-Plane 12.1.4 or later.'), 'error');
    return false;
  }
  if (cmd.none) {
    toast(cmd.seen.length ? T(`No encuentro el camión de deshielo del Zibo (he visto: ${cmd.seen.slice(0, 3).join(', ')}).`, `Cannot find the Zibo de-icing truck (seen: ${cmd.seen.slice(0, 3).join(', ')}).`)
      : T('Tu versión del Zibo no tiene camión de deshielo.', 'Your Zibo version has no de-icing truck.'), 'error');
    return false;
  }
  const sock = xpSocket();
  try { await sock.ready; await sock.run(cmd.id); } catch { toast(T('X-Plane no ha aceptado la orden de deshielo.', 'X-Plane did not accept the de-icing command.'), 'error'); return false; } finally { sock.close(); }
  toast(T('Camión de deshielo pedido. Vuelve a pulsar para retirarlo.', 'De-icing truck requested. Press again to send it away.'), 'ok');
  return true;
}
