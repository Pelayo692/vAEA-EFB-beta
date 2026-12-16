// Funciones modernas que el visor de PDF usa y que el navegador integrado de X-Plane puede no tener.
const def = (o, k, v) => { if (typeof o[k] === 'undefined') Object.defineProperty(o, k, { value: v, writable: true, configurable: true }); };
def(Promise, 'withResolvers', function () { let resolve, reject; const promise = new this((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; });
const group = (it, fn, mk, add) => { const m = mk(); let i = 0; for (const v of it) add(m, fn(v, i++), v); return m; };
def(Object, 'groupBy', (it, fn) => group(it, fn, () => Object.create(null), (m, k, v) => { (m[k] ||= []).push(v); }));
def(Map, 'groupBy', (it, fn) => group(it, fn, () => new Map(), (m, k, v) => { if (m.has(k)) m.get(k).push(v); else m.set(k, [v]); }));
def(Array.prototype, 'at', function (n) { n = Math.trunc(n) || 0; if (n < 0) n += this.length; return this[n]; });
def(Array.prototype, 'toSorted', function (f) { return [...this].sort(f); });
def(Array.prototype, 'toReversed', function () { return [...this].reverse(); });
def(Uint8Array.prototype, 'toHex', function () { let s = ''; for (const b of this) s += b.toString(16).padStart(2, '0'); return s; });
def(Uint8Array, 'fromHex', (s) => { const o = new Uint8Array(s.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16); return o; });
def(Uint8Array.prototype, 'toBase64', function () { let s = ''; for (const b of this) s += String.fromCharCode(b); return btoa(s); });
def(Uint8Array, 'fromBase64', (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
def(URL, 'parse', (u, b) => { try { return new URL(u, b); } catch { return null; } });
def(Math, 'sumPrecise', (a) => { let s = 0; for (const v of a) s += v; return s; });
def(globalThis, 'structuredClone', (v) => JSON.parse(JSON.stringify(v)));
