import { CONFIG } from './config.js';

/**
 * fetch con reserva por proxy: solo si la petición directa falla a nivel de red/CORS
 * (fetch lanza TypeError) y hay un proxy configurado. Un 4xx/5xx NO reintenta.
 */
/** fetch con límite de tiempo (si la petición no lleva su propia señal), para que no se quede colgada. */
async function timed(url, opts, ms) {
  if (opts.signal || typeof AbortController === 'undefined') return fetch(url, opts);
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctl.signal }); } finally { clearTimeout(t); }
}

// Servidores que no permiten CORS desde un navegador: van directos por el proxy.
const VIA_PROXY = new Set(['aviationweather.gov']);

/**
 * fetch con reserva por proxy: si la petición directa falla a nivel de red/CORS o tarda demasiado y hay un
 * proxy configurado, se repite por el proxy. Un 4xx/5xx NO reintenta. Los hosts sin CORS (NOAA) van primero por el proxy.
 */
export async function netFetch(url, opts = {}) {
  const proxy = CONFIG.proxy?.url;
  const viaProxy = () => timed(`${proxy}${proxy.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}`, opts, 15000);
  let host = '';
  try { host = new URL(url).hostname; } catch { /* url relativa */ }
  if (proxy && VIA_PROXY.has(host)) {
    try { return await viaProxy(); } catch { return timed(url, opts, 10000); }
  }
  try {
    return await timed(url, opts, 10000);
  } catch (err) {
    if (!proxy) throw err;
    return viaProxy();
  }
}

export async function getJson(url, opts) {
  const res = await netFetch(url, opts);
  if (!res.ok) {
    const e = new Error(`HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return res.json();
}

export async function getText(url, opts) {
  const res = await netFetch(url, opts);
  if (!res.ok) {
    const e = new Error(`HTTP ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return res.text();
}
