// Manda la hoja de carga final a la CDU del Zibo al acabar el embarque, esté la pantalla que esté abierta.
// Antes solo se mandaba si la página Ground estaba abierta en ese momento.
import { watchXPlane, acarsState, sendAcars } from './xplane.js';
import { boardingFinished, buildLoadsheet } from './acars.js';
import { store } from './store.js';
import { toast } from './util.js';
import { lang } from './i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);
let prev = null, started = false;

async function onState(x) {
  const s = x?.online ? x.state : null;
  const board = s?.board;
  if (!board) return;
  const was = prev; prev = board;
  if (!boardingFinished(was, board)) return;
  const a = await acarsState(); // CG real del plugin AEA ACARS
  const msg = buildLoadsheet({ flight: store.get().flight, board, weightKg: s.weight, fuelKg: s.fuel?.total, cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks });
  const ok = await sendAcars({ from: msg.from, title: msg.title, callsign: msg.callsign, text: msg.text });
  toast(ok ? T('ACARS: hoja de carga final enviada a la CDU.', 'ACARS: final loadsheet sent to the CDU.') : T('No se pudo mandar la hoja de carga a la CDU (¿plugin AEA ACARS?).', 'Could not send the loadsheet to the CDU (AEA ACARS plugin?).'), ok ? 'ok' : 'warn');
}

/** Solo arranca si el plugin ACARS contesta (la EFB está en el PC del simulador o en el iPad del Zibo): así no consulta nada al resto. */
export function startLoadsheetWatch() {
  if (started) return;
  const probe = async () => {
    if (started) return;
    if (await acarsState()) { started = true; watchXPlane(onState); } else setTimeout(probe, 30000);
  };
  probe();
}
