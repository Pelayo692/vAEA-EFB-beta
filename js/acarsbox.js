// Bandeja ACARS de la EFB: guarda los mensajes y los manda a la CDU del Zibo (plugin AEA ACARS, solo local).
import { store } from './store.js';
import { sendAcars } from './xplane.js';
import { addMessage } from './acars.js';

const toCdu = (m) => sendAcars({ from: m.from, title: m.title, callsign: m.callsign, text: m.text });
const patch = (id, change) => store.set({ acars: (store.get().acars || []).map((m) => (m.id === id ? { ...m, ...change } : m)) });

/** Guarda el mensaje en la bandeja y lo manda a la CDU. Devuelve { added, sent }; si ya existía no se repite. */
export async function postAcars(msg, { send = true } = {}) {
  const inbox = store.get().acars || [];
  if (inbox.some((m) => m.id === msg.id)) return { added: false, sent: false };
  store.set({ acars: addMessage(inbox, { ...msg, sent: false }) });
  if (!send) return { added: true, sent: false };
  const ok = await toCdu(msg);
  if (ok) patch(msg.id, { sent: true });
  return { added: true, sent: ok };
}

/** Vuelve a mandar un mensaje de la bandeja a la CDU. */
export async function resendAcars(id) {
  const m = (store.get().acars || []).find((x) => x.id === id);
  if (!m) return false;
  const ok = await toCdu(m);
  if (ok) patch(id, { sent: true });
  return ok;
}

export const removeAcars = (id) => store.set({ acars: (store.get().acars || []).filter((m) => m.id !== id) });
export const clearAcars = () => store.set({ acars: [] });
export const readAllAcars = () => store.set({ acars: (store.get().acars || []).map((m) => (m.read ? m : { ...m, read: true })) });
