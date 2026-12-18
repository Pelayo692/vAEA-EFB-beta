// ACARS automático: hoja de carga al acabar el embarque y mensajes OOOI (salida, despegue, aterrizaje, llegada).
// Funciona esté la pantalla que esté abierta. Todo va a la bandeja ACARS y, si el plugin AEA ACARS contesta, también a la CDU del Zibo.
import { watchXPlane, acarsState, ackAcars } from './xplane.js';
import { hoppieSend } from './hoppie.js';
import { boardingFinished, buildLoadsheet, buildOooi, buildPrelim } from './acars.js';
import { postAcars } from './acarsbox.js';
import { store, flightKey } from './store.js';
import { getPerfScreen, perfScreenKey } from './perfstate.js';
import { telemetry } from './telemetry.js';
import { toast } from './util.js';
import { lang } from './i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);
/** TOW CG que el piloto calculó en Performance (estimado hasta que se sepa el real). */
export const perfCg = (f) => { const sc = getPerfScreen(store.get().perf, perfScreenKey(flightKey(f), 'takeoff')); const c = sc?.calculated ? sc.extra?.sum?.cg : null; return Number.isFinite(c) ? c : null; };
let prev = null, started = false, lastFuel = null;

async function onGround(x) {
  const s = x?.online ? x.state : null;
  if (s?.fuel?.total != null) lastFuel = s.fuel.total;
  const board = s?.board;
  if (!board) return;
  const was = prev; prev = board;
  // Al empezar el embarque sale la hoja preliminar con lo previsto en el plan
  if (board.active && !was?.active && !boardingFinished(was, board)) {
    const f = store.get().flight, pm = f ? buildPrelim({ flight: f, key: flightKey(f), cgTow: perfCg(f) }) : null;
    if (pm) { const r = await postAcars(pm); if (r.added && r.sent) toast(T('ACARS: hoja de carga preliminar enviada a la CDU.', 'ACARS: preliminary loadsheet sent to the CDU.'), 'ok'); }
  }
  if (!boardingFinished(was, board)) return;
  const a = await acarsState(); // CG real del plugin AEA ACARS
  const msg = buildLoadsheet({ flight: store.get().flight, board, weightKg: s.weight, fuelKg: s.fuel?.total, cgMac: a?.cg, cgZ: a?.cgZ, tanks: a?.tanks });
  const r = await postAcars(msg);
  toast(r.sent ? T('ACARS: hoja de carga final enviada a la CDU.', 'ACARS: final loadsheet sent to the CDU.') : T('Hoja de carga guardada en ACARS (no se pudo mandar a la CDU).', 'Loadsheet saved in ACARS (could not be sent to the CDU).'), r.sent ? 'ok' : 'warn');
}

// OOOI a partir de la telemetría: solo se anota lo que se ve pasar (si recargas la EFB en pleno vuelo no se inventa la hora del despegue).
const st = { key: null, sawGround: false, sawStill: false, out: false, off: false, on: false, in: false, still: null };
async function oooi(kind, at) {
  const f = store.get().flight;
  const r = await postAcars(buildOooi({ kind, key: st.key, flight: f, at, fuelKg: lastFuel }));
  if (r.added && r.sent) toast(`ACARS: ${kind}`, 'ok');
}
function onTelemetry(d, status) {
  const f = store.get().flight;
  if (!f || !d || status !== 'live') return;
  const key = flightKey(f);
  if (key !== st.key) Object.assign(st, { key, sawGround: false, sawStill: false, out: false, off: false, on: false, in: false, still: null });
  const gs = d.gsKt ?? 0, now = Date.now();
  if (d.onGround && telemetry._offAt === null) st.sawGround = true;
  if (d.onGround && telemetry._offAt === null && gs <= 2) st.sawStill = true;
  if (!st.sawGround) return;
  if (!st.out && st.sawStill && d.onGround && telemetry._offAt === null && gs > 2) { st.out = true; oooi('OUT', now); }
  if (!st.off && telemetry._offAt !== null) { st.off = true; oooi('OFF', telemetry._offAt); }
  if (st.off && !st.on && telemetry._onAt) { st.on = true; oooi('ON', telemetry._onAt); }
  if (st.on && !st.in) {
    if (d.onGround && gs < 1) { st.still ??= now; if (now - st.still >= 20000) { st.in = true; oooi('IN', st.still); } } else st.still = null;
  }
}

/** Arranca una vez. La hoja de carga solo vigila si el plugin ACARS contesta (iPad del Zibo o PC del simulador); el OOOI sigue a la telemetría. */
export function startAcarsWatch() {
  if (started) return;
  started = true;
  telemetry.subscribe(onTelemetry);
  const probe = async () => {
    if (await acarsState()) { watchXPlane(onGround); outLoop(); } else setTimeout(probe, 30000);
  };
  // Lo que el piloto escribe en la página ACARS de la CDU (texto libre) sale por Hoppie y se avisa al plugin
  let outBusy = false, lastWarn = 0;
  const outLoop = async () => {
    if (!outBusy) {
      outBusy = true;
      try {
        const a = await acarsState();
        for (const o of a?.acars?.out || []) {
          const r = await hoppieSend(o.to, o.packet, o.type);
          if (r.ok) toast(T(`ACARS: mensaje mandado a ${o.to}.`, `ACARS: message sent to ${o.to}.`), 'ok');
          else if (r.error === 'blocked' || r.error === 'config') { // se queda pendiente y se reintenta; el aviso sale una vez por minuto como mucho
            if (Date.now() - lastWarn > 60000) { lastWarn = Date.now(); toast(r.error === 'config' ? T('ACARS: pon tu código de Hoppie en Ajustes.', 'ACARS: enter your Hoppie code in Settings.') : T('ACARS: no se pudo conectar con Hoppie.', 'ACARS: could not reach Hoppie.'), 'warn'); }
            continue;
          } else toast(`Hoppie: ${r.error}`, 'warn');
          await ackAcars(o.seq);
        }
      } finally { outBusy = false; }
    }
    setTimeout(outLoop, 3000);
  };
  probe();
}
