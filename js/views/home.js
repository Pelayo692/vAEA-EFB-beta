// Pantalla de inicio: fondo personalizable con la marca de la VA, hora y fecha, y las aplicaciones como iconos.
import { locale, lang } from '../i18n.js';
import { h, icon, clear, fmtClock, reloadButton } from '../util.js';
import { brightnessButton } from '../brightness.js';
import { APPS } from '../apps.js';
import { avatarEl } from '../avatar.js';
import { shownFirst, shownName } from '../streamer.js';
import { appImage } from '../appimages.js';
import { wallpaperCss, getWallpaper, onWallpaper } from '../wallpaper.js';
import { buildCards } from '../home-cards.js';

export function mount(root, ctx) {
  const { store, telemetry } = ctx;
  const home = h('div', { class: 'home' });
  home.style.background = wallpaperCss();
  root.append(home);

  const clockL = h('b', {}), clockZ = h('b', {}), dateEl = h('div', { class: 'dt' });
  const tick = () => {
    const n = Date.now();
    const tz = store.get().settings.localTimeZone || '';
    let date;
    try { date = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', ...(tz ? { timeZone: tz } : {}) }); }
    catch { date = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' }); }
    clockL.textContent = fmtClock(n, { timeZone: tz });
    clockZ.textContent = fmtClock(n, { utc: true });
    const d = date.format(n);
    dateEl.textContent = d.charAt(0).toUpperCase() + d.slice(1);
  };
  tick();
  const timer = setInterval(() => { if (!document.hidden) tick(); }, 5000);

  // Chip de estado (vuelo actual y simulador), arriba a la derecha
  const chip = h('a', { class: 'home-chip', href: '#/vuelo' });
  function paintChip() {
    const { flight, pilot } = store.get();
    clear(chip);
    const st = telemetry.status;
    const simTxt = { off: 'Simulador desconectado', connecting: 'Conectando…', live: 'Simulador en directo', lost: 'Sin señal del simulador' }[st];
    chip.append(
      flight
        ? h('span', { class: 'chip-flight' }, h('b', {}, flight.callsign || 'Vuelo'), ` ${flight.dep.icao || '—'} `, icon('flight', 14), ` ${flight.arr.icao || '—'}`)
        : h('span', { class: 'chip-flight' }, pilot?.name ? `Hola, ${shownFirst(pilot.name)}` : 'Sin vuelo'),
      h('span', { class: 'chip-sim', title: simTxt }, h('span', { class: `dot ${st === 'off' ? '' : st}` })));
  }
  paintChip();

  const status = h('header', { class: 'home-status' },
    h('div', { class: 'home-clock', 'aria-label': 'Hora' }, h('div', { class: 'ck' }, h('div', { class: 't' }, h('span', {}, clockL, h('i', {}, 'L')), h('span', {}, clockZ, h('i', {}, 'Z'))), dateEl), reloadButton('home-reload'), brightnessButton('home-reload')),
    h('div', { class: 'home-right' }, chip, h('a', { class: 'profile-btn', href: '#/perfil', 'aria-label': 'Perfil', title: 'Perfil' }, avatarEl(() => shownName(store.get().pilot?.name)))));

  // ── Columna de aplicaciones: se ordena, se quita y se añade dejando pulsado un icono (como en Flight)
  const T = (es, en) => (lang === 'en' ? en : es);
  const side = h('nav', { class: 'hm-side', 'aria-label': 'Aplicaciones' });
  let editing = false;
  const chosen = () => {
    const ids = store.get().settings.homeApps;
    if (!Array.isArray(ids)) return APPS.slice();
    const list = ids.map((id) => APPS.find((a) => a.id === id)).filter(Boolean);
    return list.length ? list : APPS.slice();
  };
  const saveApps = (list) => store.setSettings({ homeApps: list.map((a) => a.id) });
  const iconOf = (a) => {
    const img = appImage(a.id);
    const tile = img ? h('span', { class: 'tile logo-tile' }, h('img', { class: 'logo', src: img, alt: '', decoding: 'async' })) : h('span', { class: 'tile', style: { background: `linear-gradient(160deg, ${a.tint[0]}, ${a.tint[1]})` } });
    const el = h('a', { class: 'app-icon', href: `#/${a.id}`, 'data-app': a.id, draggable: 'false' }, tile, h('span', { class: 'lbl' }, a.label));
    el.addEventListener('dragstart', (e) => e.preventDefault());
    if (editing) {
      el.addEventListener('click', (e) => e.preventDefault());
      el.append(h('button', { type: 'button', class: 'hm-minus', 'aria-label': `${T('Quitar', 'Remove')} ${a.label}`, onClick: (e) => { e.preventDefault(); e.stopPropagation(); const l = chosen().filter((x) => x.id !== a.id); if (l.length) { saveApps(l); paintSide(); } } }, '−'));
      el.addEventListener('pointerdown', (e) => { if (e.button > 0 || e.target.closest('.hm-minus')) return; startDrag(e, el); });
    } else {
      // Dejar pulsado un icono un segundo entra en el modo editar
      el.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return;
        const x0 = e.clientX, y0 = e.clientY, id = e.pointerId;
        const tm = setTimeout(() => { held = true; stop(); navigator.vibrate?.(30); editing = true; paintSide(); setTimeout(() => { held = false; }, 500); }, 800);
        const mv = (ev) => { if (ev.pointerId === id && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 24) stop(); };
        const end = (ev) => { if (ev.pointerId === id) stop(); };
        function stop() { clearTimeout(tm); removeEventListener('pointermove', mv, true); removeEventListener('pointerup', end, true); removeEventListener('pointercancel', end, true); }
        addEventListener('pointermove', mv, true); addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
      });
      el.addEventListener('click', (e) => { if (held) { e.preventDefault(); held = false; } });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    return el;
  };
  let held = false;
  // Arrastrar para reordenar: como en Flight, con una copia que sigue al puntero y el hueco del icono que se mueve.
  // Los eventos van a la ventana (no al icono): en el iPad del simulador el puntero se sale del icono con facilidad.
  function startDrag(e, el) {
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
    let on = false, ghost = null, dx = 0, dy = 0;
    const mv = (ev) => {
      if (ev.pointerId !== id) return;
      if (!on) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        on = true;
        const r = el.getBoundingClientRect(); dx = x0 - r.left; dy = y0 - r.top;
        ghost = el.cloneNode(true); ghost.classList.add('hm-ghost');
        Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
        document.body.append(ghost); el.classList.add('hm-hole'); navigator.vibrate?.(15);
      }
      ghost.style.left = `${ev.clientX - dx}px`; ghost.style.top = `${ev.clientY - dy}px`;
      const t = [...side.querySelectorAll('.app-icon:not(.hm-hole)')].find((i) => { const r = i.getBoundingClientRect(); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; });
      if (!t) return;
      const kids = [...side.querySelectorAll('.app-icon')];
      if (kids.indexOf(t) > kids.indexOf(el)) t.after(el); else t.before(el);
    };
    const up = (ev) => {
      if (ev.pointerId !== id) return;
      removeEventListener('pointermove', mv, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true);
      ghost?.remove(); el.classList.remove('hm-hole');
      if (!on) return;
      const ids = [...side.querySelectorAll('.app-icon')].map((i) => i.dataset.app);
      saveApps(ids.map((x) => APPS.find((a) => a.id === x)).filter(Boolean));
      paintSide();
    };
    addEventListener('pointermove', mv, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  }
  function paintSide() {
    clear(side);
    side.classList.toggle('editing', editing);
    const list = chosen();
    list.forEach((a) => side.append(iconOf(a)));
    if (editing) {
      const rest = APPS.filter((a) => !list.some((x) => x.id === a.id));
      if (rest.length) {
        const pick = h('div', { class: 'hm-pick', hidden: true }, rest.map((a) => h('button', { type: 'button', onClick: () => { saveApps([...chosen(), a]); paintSide(); } }, a.label)));
        side.append(h('button', { type: 'button', class: 'hm-add', onClick: () => { pick.hidden = !pick.hidden; } }, h('span', {}, '+'), T('Añadir', 'Add')), pick);
      }
      side.append(h('button', { type: 'button', class: 'hm-done', onClick: () => { editing = false; paintSide(); } }, T('Hecho', 'Done')));
    }
  }
  paintSide();
  const cards = buildCards({ store, telemetry });
  home.append(status, h('div', { class: 'hm-dash' }, cards.el, side));
  const onKey = (e) => { if (e.key === 'Escape' && editing) { editing = false; paintSide(); } };
  addEventListener('keydown', onKey);

  const offStore = store.subscribe((_s, keys) => { if (keys.includes('flight') || keys.includes('pilot')) paintChip(); });
  const paintBg = () => { home.style.background = wallpaperCss(); home.classList.toggle('has-mark', getWallpaper().kind !== 'image'); };
  paintBg();
  const offWall = onWallpaper(paintBg);
  let lastSt = telemetry.status; const offTel = telemetry.subscribe((_d, st) => { if (st !== lastSt) { lastSt = st; paintChip(); } });
  return () => { clearInterval(timer); offStore(); offWall(); offTel(); cards.destroy(); removeEventListener('keydown', onKey); };
}
