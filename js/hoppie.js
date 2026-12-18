// Hoppie's ACARS: telex entre pilotos (https://www.hoppie.nl/acars). El código de acceso lo pone el piloto en Ajustes
// y solo se guarda en este dispositivo. Se consulta el buzón cada ~minuto (Hoppie no admite menos de 20 s entre consultas).
import { store } from './store.js';
import { postAcars } from './acarsbox.js';
import { addMessage } from './acars.js';

const URL_ = 'https://www.hoppie.nl/acars/system/connect.html';
export const hoppieStatus = { state: 'off', msg: '', at: 0 };
let timer = null, last = 0, polling = false;

export function hoppieCfg() {
  const st = store.get(), s = st.settings || {};
  const code = String(s.hoppieCode || '').trim();
  const call = String(s.hoppieCall || st.flight?.callsign || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return { code, call, ready: !!(code && call) };
}

/** Texto de la respuesta de Hoppie: «ok», «ok {…}» o «error {motivo}». */
async function connect(params, { opaque = false } = {}) {
  const q = new URLSearchParams(params).toString();
  try {
    const r = await fetch(`${URL_}?${q}`, { cache: 'no-store' });
    return { text: (await r.text()).trim() };
  } catch {
    if (!opaque) return { blocked: true };
    // Si el navegador no deja leer la respuesta, el envío (una petición GET) sale igual aunque no se pueda confirmar
    try { await fetch(`${URL_}?${q}`, { mode: 'no-cors', cache: 'no-store' }); return { unconfirmed: true }; } catch { return { blocked: true }; }
  }
}

const clean = (t, up = true) => { const x = String(t).replace(/[{}]/g, '(').replace(/\s+/g, ' ').trim(); return up ? x.toUpperCase() : x; };

/** Mensajes de una respuesta de consulta: «ok {DE tipo {texto}} {DE tipo {texto}}». */
export function parsePoll(text) {
  const out = [], re = /\{(\S+)\s+(\S+)\s+\{([\s\S]*?)\}\}/g;
  for (let m; (m = re.exec(text || ''));) out.push({ from: m[1], type: m[2].toLowerCase(), text: m[3].trim() });
  return out;
}

const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

export async function hoppiePoll({ force = false } = {}) {
  const { code, call, ready } = hoppieCfg();
  if (!ready) { Object.assign(hoppieStatus, { state: 'off', msg: '', at: Date.now() }); return hoppieStatus; }
  if (polling || Date.now() - last < (force ? 4000 : 20000)) return hoppieStatus;
  polling = true; last = Date.now();
  try {
    const r = await connect({ logon: code, from: call, to: 'SERVER', type: 'poll' });
    if (r.blocked) { Object.assign(hoppieStatus, { state: 'blocked', msg: 'sin conexión', at: Date.now() }); return hoppieStatus; }
    if (!/^ok/i.test(r.text)) { Object.assign(hoppieStatus, { state: 'error', msg: r.text.replace(/^error\s*/i, '').replace(/[{}]/g, ''), at: Date.now() }); return hoppieStatus; }
    Object.assign(hoppieStatus, { state: 'ok', msg: '', at: Date.now() });
    for (const m of parsePoll(r.text).filter((x) => x.type !== 'cpdlc')) {
      const at = Date.now();
      await postAcars({ id: `hp-${m.from}-${at}-${hash(m.text)}`, kind: 'pilot', from: m.from, title: `DE ${m.from}`, at, read: false, callsign: call, text: m.text });
    }
  } finally { polling = false; }
  return hoppieStatus;
}

/** Manda un mensaje (telex por defecto) a otro indicativo. Devuelve { ok, unconfirmed?, error? }. */
export async function hoppieSend(to, text, type = 'telex') {
  const { code, call, ready } = hoppieCfg();
  const kind = String(type || 'telex').toLowerCase().replace(/[^a-z]/g, '') || 'telex';
  const dest = String(to || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, ''), body = clean(text, kind === 'telex'); // las peticiones al servidor (metar, taf…) van como las espera Hoppie
  if (!ready) return { ok: false, error: 'config' };
  if (!dest || !body) return { ok: false, error: 'empty' };
  const r = await connect({ logon: code, from: call, to: dest, type: kind, packet: body }, { opaque: true });
  if (r.blocked) return { ok: false, error: 'blocked' };
  if (!r.unconfirmed && !/^ok/i.test(r.text)) return { ok: false, error: r.text.replace(/^error\s*/i, '').replace(/[{}]/g, '') };
  const at = Date.now();
  store.set({ acars: addMessage(store.get().acars || [], { id: `hpo-${dest}-${at}`, kind: 'pilot', out: true, from: call, to: dest, title: `A ${dest}`, at, read: true, sent: false, callsign: call, text: body }) });
  return { ok: true, unconfirmed: !!r.unconfirmed };
}

export function startHoppie() {
  if (timer) return;
  const tick = () => { hoppiePoll().catch(() => {}).finally(() => { timer = setTimeout(tick, 45000 + Math.random() * 30000); }); };
  timer = setTimeout(tick, 6000);
}
