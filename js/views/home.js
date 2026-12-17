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
  const date = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
  const tick = () => {
    const n = Date.now();
    clockL.textContent = fmtClock(n);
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
        const x0 = e.clientX, y0 = e.clientY;
        const tm = setTimeout(() => { held = true; stop(); navigator.vibrate?.(30); editing = true; paintSide(); setTimeout(() => { held = false; }, 500); }, 800);
        const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 12) stop(); };
        function stop() { clearTimeout(tm); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', stop); el.removeEventListener('pointercancel', stop); el.removeEventListener('pointerleave', stop); }
        el.addEventListener('pointermove', mv); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop); el.addEventListener('pointerleave', stop);
      });
      el.addEventListener('click', (e) => { if (held) { e.preventDefault(); held = false; } });
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    return el;
  };
  let held = false;
  function startDrag(e, el) {
    let x0 = e.clientX, y0 = e.clientY, on = false;
    const mv = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!on && Math.hypot(dx, dy) < 8) return;
      if (!on) { on = true; el.classList.add('drag'); el.setPointerCapture?.(e.pointerId); }
      el.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;
      const t = [...side.querySelectorAll('.app-icon:not(.drag)')].find((i) => { const r = i.getBoundingClientRect(); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; });
      if (!t) return;
      const kids = [...side.querySelectorAll('.app-icon')];
      el.style.transform = '';
      const r1 = el.getBoundingClientRect();
      if (kids.indexOf(t) > kids.indexOf(el)) t.after(el); else t.before(el);
      const r2 = el.getBoundingClientRect();
      x0 += r2.left - r1.left; y0 += r2.top - r1.top;
      el.style.transform = `translate(${ev.clientX - x0}px, ${ev.clientY - y0}px) scale(1.08)`;
    };
    const up = () => {
      el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      if (!on) return;
      el.classList.remove('drag'); el.style.transform = '';
      const ids = [...side.querySelectorAll('.app-icon')].map((i) => i.dataset.app);
      saveApps(ids.map((id) => APPS.find((a) => a.id === id)).filter(Boolean));
      paintSide();
    };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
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
