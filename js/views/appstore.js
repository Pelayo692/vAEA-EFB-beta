// App Store de la EFB: de momento solo Reloj, app entera con tres apartados.
import { h, clear } from '../util.js';
import { MINI_APPS, normalizeMiniApps } from '../miniapps.js';
import { CLOCK_LOGO, installMiniApp, uninstallMiniApp } from '../miniapps-ui.js';


export function mount(root, ctx) {
  const { store, go } = ctx;
  const view = h('div', { class: 'view mini-store' });
  root.append(view);

  const paint = () => {
    const installed = new Set(normalizeMiniApps(store.get().settings.miniApps).installed);
    clear(view);
    view.append(
      h('h1', {}, 'App Store'),
      h('p', { class: 'muted' }, 'De momento solo hay una app: Reloj, con reloj mundial, cronómetro y temporizador en tres apartados.'));
    for (const app of MINI_APPS) {
      const isIn = installed.has(app.id);
      const tile = h('span', { class: 'mini-store-tile logo-tile' }, h('img', { src: CLOCK_LOGO, alt: '', decoding: 'async' }));
      view.append(h('section', { class: 'panel mini-store-row' }, tile,
        h('div', { class: 'mini-store-txt' }, h('b', {}, app.label), h('p', { class: 'muted' }, app.desc)),
        isIn
          ? h('span', { class: 'mini-store-actions' },
              h('button', { class: 'btn primary small', type: 'button', onClick: () => go(app.id) }, 'Abrir'),
              h('button', { class: 'btn small', type: 'button', onClick: () => uninstallMiniApp(store, app.id) }, 'Quitar'))
          : h('button', { class: 'btn primary small', type: 'button', onClick: () => { installMiniApp(store, app.id); go(app.id); } }, 'Instalar')));
    }
  };
  paint();
  const off = store.subscribe((_s, keys) => { if (keys.includes('settings')) paint(); });
  return () => off();
}
