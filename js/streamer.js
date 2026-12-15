// Modo streamer: oculta el nombre del piloto en pantalla (para
// compartir/streaming) sin tocar los datos guardados. En su lugar se muestra
// el código de piloto (AEA0001, AEA0002...) si la cuenta lo trae.
import { store } from './store.js';

export const streamerOn = () => !!store.get().settings.streamer;
/** Código de piloto (p. ej. AEA0001) de la cuenta, o '' si no hay uno válido. */
export const pilotCode = () => {
  const u = String(store.get().pilot?.username || '').trim().toUpperCase();
  return /^[A-Z]{2,}\d+$/.test(u) ? u : '';
};
/** Nombre a mostrar: el código de piloto con el modo streamer activo. */
export const shownName = (name, fallback = 'Piloto') => (streamerOn() ? (pilotCode() || fallback) : (name || fallback));
/** Solo el nombre de pila, o el código de piloto en modo streamer. */
export const shownFirst = (name, fallback = 'Piloto') => (streamerOn() ? (pilotCode() || fallback) : ((name || '').split(' ')[0] || fallback));
/** Identificador: el código de piloto se ve; cualquier otro usuario se enmascara. */
export const shownId = (id) => {
  if (!streamerOn()) return id || '';
  const u = String(id || '').trim().toUpperCase();
  return /^[A-Z]{2,}\d+$/.test(u) ? u : '••••';
};
