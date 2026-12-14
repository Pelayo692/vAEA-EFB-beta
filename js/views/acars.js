// Sección «ACARS» de la app Zibo: la hoja va directamente a la CDU del Zibo
// (página ACARS), no a una bandeja en la EFB.
import { h } from '../util.js';
import { note } from '../ui.js';
import { lang } from '../i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);

export function buildAcars() {
  const root = h('div', { class: 'stack acars' });
  root.append(
    note(T('La hoja de carga final llega directamente a la CDU del Zibo (página ACARS) al acabar el embarque.', 'The final loadsheet goes straight to the Zibo CDU (ACARS page) when boarding finishes.')));
  return root;
}
