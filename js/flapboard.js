// Panel de vuelos con letras que giran, como un cartel de salidas. Cada letra es una tablilla (.fc); el giro solo se anima una vez
// al abrir la pestaña y solo en las primeras filas, para no gastar FPS en el iPad del avión.
import { h } from './util.js';
import { store } from './store.js';

export const COLS = { wide: 32, narrow: 25 };
const SEQ = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-.>';
const NOACC = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const KC = { good: 'kg', ok: 'ko', hard: 'kh' };
let played = false;

/** Las dos líneas del cartel para un vuelo. `o`: { T, iata, city, locale, bestId }. mode: 'wide' (32 columnas) o 'narrow' (25). */
export function flapLines(f, o, mode) {
  const wide = mode === 'wide', { T } = o;
  const d = f.when ? new Date(f.when) : null;
  const date = d ? `${d.getDate()} ${NOACC(new Intl.DateTimeFormat(o.locale, { month: 'short' }).format(d)).replace('.', '')}` : '--';
  const code = (i) => NOACC(o.iata(i) || '---').slice(0, 3);
  const route = `${code(f.dep)}>${code(f.arr)}`;
  const flight = NOACC(f.callsign || f.flight || '').slice(0, 7);
  const hasL = f.ok && f.landing !== null && f.landing !== undefined;
  const land = hasL ? `-${Math.abs(Math.round(f.landing))}${wide ? ' FPM' : ''}`
    : f.ok ? '--'
      : f.status === 'rejected' ? (wide ? T('RECHAZADO', 'REJECTED') : T('RECH', 'REJ.'))
        : (wide ? T('REVISION', 'IN REVIEW') : 'REV.');
  const kLand = hasL ? KC[f.cls] || '' : '';
  const mark = f.id === o.bestId ? T('MEJOR', 'BEST') : f.isNew ? T('NUEVO', 'NEW') : '';
  const kMark = f.id === o.bestId ? 'bs' : 'nw';
  const cityName = NOACC(o.city(f.arr)).split(/[\s-]+/)[0].slice(0, wide ? 12 : 9);
  const m = Math.round(f.minutes || 0);
  const dur = !m ? '--' : m < 60 ? `${m} MIN` : `${Math.floor(m / 60)}H${String(m % 60).padStart(2, '0')}`;
  const dist = f.distNm ? `${f.distNm} NM` : '';
  if (wide) {
    const l1 = date.padEnd(6) + ' ' + flight.padEnd(7) + ' ' + route.padEnd(7) + ' ' + land.padStart(9);
    const l2 = cityName.padEnd(12) + dur.padStart(6) + dist.padStart(8) + ' ' + mark.padEnd(5);
    return [{ t: l1.slice(0, 32), k: (i) => (i >= 23 ? kLand : '') }, { t: l2.slice(0, 32), k: (i) => (i >= 27 && mark ? kMark : '') }];
  }
  const l1 = date.padEnd(6) + ' ' + route.padEnd(7) + ' ' + land.padStart(4) + ' ' + mark.padEnd(5);
  const l2 = flight.padEnd(7) + ' ' + cityName.padEnd(9) + ' ' + dur.padStart(5);
  return [{ t: l1.slice(0, 25), k: (i) => (i >= 15 && i < 19 ? kLand : i >= 20 && mark ? kMark : '') }, { t: l2.padEnd(25), k: () => '' }];
}

const cell = (ch, k) => h('span', { class: `fc${ch === ' ' ? ' sp' : ''}${k ? ` ${k}` : ''}`, 'data-ch': ch }, ch === ' ' ? '' : ch);

/** Contenido de una fila (dos líneas de tablillas). */
export function flapRow(f, o, mode) {
  return flapLines(f, o, mode).map((ln, n) => h('div', { class: `fl${n ? ' s' : ''}` }, ...ln.t.split('').map((ch, i) => cell(ch, ln.k(i)))));
}

/** Gira las letras de las primeras filas, una sola vez por sesión y sin animaciones si el simulador o el piloto las desactivan. */
export function flapIn(board, maxRows = 12) {
  if (played || store.get().settings.logbookAnim === false || document.documentElement.classList.contains('in-sim') || document.querySelector('.in-sim')
    || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  played = true;
  [...board.querySelectorAll('.fb-row')].slice(0, maxRows).forEach((row, r) => {
    row.querySelectorAll('.fc:not(.sp)').forEach((el, i) => {
      const to = el.dataset.ch, j = Math.max(0, SEQ.indexOf(to)), steps = Math.min(5, j || 1);
      el.textContent = ' ';
      for (let s = 1; s <= steps; s++) {
        const ch = s === steps ? to : SEQ[Math.max(1, j - steps + s)];
        setTimeout(() => {
          el.animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(.12)' }, { transform: 'scaleY(1)' }], { duration: 90 });
          setTimeout(() => { el.textContent = ch; }, 45);
        }, r * 60 + (i % 32) * 11 + s * 95);
      }
    });
  });
}
