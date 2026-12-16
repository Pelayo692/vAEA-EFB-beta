// Lenguaje de avisos de la EFB: cada nivel tiene color, silueta y texto, así que se entiende aunque no se distingan los colores.
// info = círculo · atención = triángulo · actúa ya = octógono (el único relleno) · hecho = cuadrado con check · pendiente = anillo discontinuo.
import { h, svg } from './util.js';

export const LEVELS = {
  info: '#3f7fe0', warn: '#e8a100', stop: '#d9363e', ok: '#1f9d63', idle: '#7a849e',
};
const SHAPE = {
  info: [['circle', { cx: 12, cy: 12, r: 10 }]],
  warn: [['polygon', { points: '12,3 22,21 2,21' }]],
  stop: [['polygon', { points: '8,2 16,2 22,8 22,16 16,22 8,22 2,16 2,8' }]],
  ok: [['rect', { x: 3, y: 3, width: 18, height: 18, rx: 5 }]],
  idle: [['circle', { cx: 12, cy: 12, r: 9 }]],
};
const GLYPH = {
  info: [['circle', { cx: 12, cy: 7.6, r: 1.4 }], ['rect', { x: 11, y: 10.5, width: 2, height: 7, rx: 1 }]],
  warn: [['rect', { x: 11, y: 9, width: 2, height: 6, rx: 1 }], ['circle', { cx: 12, cy: 18, r: 1.2 }]],
  stop: [['rect', { x: 11, y: 6, width: 2, height: 8, rx: 1 }], ['circle', { cx: 12, cy: 17.4, r: 1.4 }]],
};

/** Icono del nivel (`info`, `warn`, `stop`, `ok`, `idle`), listo para meter en cualquier sitio. */
export function statusIcon(level = 'info', size = 18) {
  const col = LEVELS[level] || LEVELS.info, solid = level === 'stop', glyph = solid ? '#fff' : col;
  const body = SHAPE[level].map(([t, a]) => svg(t, {
    ...a, fill: level === 'idle' ? 'none' : solid ? col : `color-mix(in srgb, ${col} 20%, transparent)`, stroke: col, 'stroke-width': 2, 'stroke-linejoin': 'round',
    ...(level === 'idle' ? { 'stroke-dasharray': '3.5 3.5' } : {}),
  }));
  const mark = level === 'ok'
    ? [svg('polyline', { points: '7.5,12.5 10.5,15.5 16.5,9', fill: 'none', stroke: col, 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]
    : (GLYPH[level] || []).map(([t, a]) => svg(t, { ...a, fill: glyph }));
  return svg('svg', { viewBox: '0 0 24 24', width: size, height: size, class: `st st-${level}`, 'aria-hidden': 'true' }, ...body, ...mark);
}

/** Píldora con el icono del nivel y el texto. */
export const statusChip = (level, ...kids) => h('span', { class: `st-chip st-c-${level}`, style: `--stk:${LEVELS[level] || LEVELS.info}` }, statusIcon(level, 16), h('span', {}, ...kids));
