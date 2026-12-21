// App Reloj entera, como la del móvil: tres apartados en pestañas.
import { h, clear } from '../util.js';
import { CLOCK_TABS, normalizeMiniApps } from '../miniapps.js';
import { buildWorldClock, buildStopwatch, buildTimer } from '../miniapps-ui.js';

const BUILDERS = { mundial: buildWorldClock, crono: buildStopwatch, temporizador: buildTimer };

export function mount(root, ctx) {
  const { store } = ctx;
  let active = normalizeMiniApps(store.get().settings.miniApps).clockTab;
  let cleanup = null;

  const body = h('section', { class: 'panel clock-body', role: 'tabpanel' });
  const tabs = h('nav', { class: 'fl-tabs clock-tabs', role: 'tablist', 'aria-label': 'Apartados del Reloj' });
  const view = h('div', { class: 'view clock-app' },
    h('header', { class: 'clock-head' },
      h('div', {}, h('h1', {}, 'Reloj'), h('p', { class: 'muted' }, 'Reloj mundial, cronómetro y temporizador.'))),
    tabs, body);
  root.append(view);

  const paintTabs = () => {
    clear(tabs);
    for (const tab of CLOCK_TABS) {
      tabs.append(h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(tab.id === active),
        onClick: () => select(tab.id),
      }, tab.label));
    }
  };

  function select(id) {
    active = id;
    const cur = normalizeMiniApps(store.get().settings.miniApps);
    store.setSettings({ miniApps: { ...cur, clockTab: id } });
    paintTabs();
    if (cleanup) { try { cleanup(); } catch { /* apartado ya desmontado */ } cleanup = null; }
    clear(body);
    const inner = h('div', { class: 'mini-body clock-inner' });
    body.append(inner);
    cleanup = BUILDERS[id](inner, store) || null;
  }

  const onTab = (ev) => { if (CLOCK_TABS.some((t) => t.id === ev.detail)) select(ev.detail); };
  window.addEventListener('efb-clock-tab', onTab);
  select(active);
  return () => { if (cleanup) cleanup(); window.removeEventListener('efb-clock-tab', onTab); };
}
