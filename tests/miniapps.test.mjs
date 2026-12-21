import test from 'node:test';
import assert from 'node:assert/strict';
import { MINI_APPS, CLOCK_TABS, CITIES, normalizeMiniApps, miniAppName, validTimeZone, timeInZone, offsetHours, fmtOffset, fmtDuration, timerRemaining, cityPhase, skyColorForAlt, withShowWindow, clockOverlayItems, clockItemDisplay } from '../js/miniapps.js';
import { fmtClock } from '../js/util.js';

test('tienda: solo app Reloj, app entera con tres apartados', () => {
  assert.deepEqual(MINI_APPS.map((a) => a.id), ['reloj']);
  assert.deepEqual(CLOCK_TABS.map((a) => a.id), ['mundial', 'crono', 'temporizador']);
});

test('normalizeMiniApps limpia instaladas, nombres y ciudades', () => {
  const n = normalizeMiniApps({ installed: ['reloj', 'reloj', 'scratchpad'], names: { mundial: '  Holding ', crono: '' }, clockCities: ['madrid', 'narnia'] });
  assert.deepEqual(n.installed, ['reloj']);
  assert.equal(n.clockTab, 'mundial');
  assert.equal(normalizeMiniApps({ clockTab: 'crono' }).clockTab, 'crono');
  assert.equal(normalizeMiniApps({ clockTab: 'narnia' }).clockTab, 'mundial');
  assert.deepEqual(n.names, { mundial: 'Holding' });
  assert.deepEqual(n.clockCities, ['madrid']);
  assert.ok(normalizeMiniApps({ clockCities: [] }).clockCities.length > 0);
  assert.equal(miniAppName({ miniApps: n }, 'mundial'), 'Holding');
  assert.equal(miniAppName({}, 'reloj'), 'Reloj');
  assert.deepEqual(normalizeMiniApps({ installed: ['crono'] }).installed, ['reloj']);
  assert.equal(miniAppName({}, 'crono'), 'Cronómetro');
  assert.deepEqual(normalizeMiniApps({}).showWindow, { crono: false, timers: { t1: false } });
  assert.deepEqual(normalizeMiniApps({ showWindow: { crono: true, temporizador: 'sí', mundial: true } }).showWindow, { crono: true, timers: { t1: true } });
});

test('zonas horarias de ciudades y referencia', () => {
  for (const c of CITIES) assert.ok(validTimeZone(c.tz), c.tz);
  assert.ok(validTimeZone(''));
  assert.equal(validTimeZone('Marte/Olympus'), false);
  const noonUtc = Date.UTC(2026, 11, 21, 12, 0, 0); // invierno
  assert.equal(timeInZone(noonUtc, 'UTC'), '12:00');
  assert.equal(timeInZone(noonUtc, 'Europe/Madrid'), '13:00');
  assert.equal(timeInZone(noonUtc, 'America/New_York'), '07:00');
  assert.equal(offsetHours(noonUtc, 'Europe/Madrid'), 1);
  assert.equal(offsetHours(noonUtc, 'America/New_York'), -5);
  assert.equal(fmtOffset(1), 'UTC+1');
  assert.equal(fmtOffset(-5), 'UTC−5');
  assert.equal(fmtOffset(0), 'UTC');
});

test('fmtClock respeta la zona de referencia y cae al dispositivo si es inválida', () => {
  const noonUtc = Date.UTC(2026, 11, 21, 12, 0, 0);
  assert.equal(fmtClock(noonUtc, { timeZone: 'Asia/Tokyo' }), '21:00');
  assert.equal(fmtClock(noonUtc, { utc: true, timeZone: 'Asia/Tokyo' }), '12:00');
  assert.match(fmtClock(noonUtc, { timeZone: 'Marte/Olympus' }), /^\d{2}:\d{2}$/);
});

test('temporizador: formato y restante', () => {
  assert.equal(fmtDuration(0), '00:00');
  assert.equal(fmtDuration(65), '01:05');
  assert.equal(fmtDuration(3725), '01:02:05');
  assert.equal(timerRemaining({ running: false, remainingSec: 90 }), 90);
  assert.equal(timerRemaining({ running: true, endsAt: 10000 }, 4000), 6);
  assert.equal(timerRemaining({ running: true, endsAt: 10000 }, 20000), 0);
});

test('favoritas y temporizadores con nombre se normalizan', () => {
  const n = normalizeMiniApps({ clockFavorites: ['dubai', 'narnia', 'dubai'], timers: [
    { id: 'a', name: ' Holding ', total: 600, remaining: 9999, repeat: true },
    { name: '', total: 0 },
  ] });
  assert.deepEqual(n.clockFavorites, ['dubai']);
  assert.equal(n.timers.length, 2);
  assert.equal(n.timers[0].name, 'Holding');
  assert.equal(n.timers[0].remaining, 600);
  assert.equal(n.timers[0].repeat, true);
  assert.ok(normalizeMiniApps({}).timers.length >= 1);
});

test('fase del día por el sol real, no por la hora local (21 dic, 01:15Z)', () => {
  const t = Date.UTC(2026, 11, 21, 1, 15, 0);
  const fase = (id) => cityPhase(CITIES.find((c) => c.id === id), t);
  assert.deepEqual(fase('losangeles'), ['Atardecer', 'dusk']); // 17:15, crepúsculo civil
  assert.deepEqual(fase('nuevayork'), ['Noche', 'night']); // 20:15 en diciembre: noche cerrada
  assert.deepEqual(fase('londres'), ['Noche', 'night']);
  assert.deepEqual(fase('madrid'), ['Noche', 'night']);
  assert.deepEqual(fase('dubai'), ['Noche', 'night']); // 05:15, aún sin amanecer
  assert.deepEqual(fase('tokio'), ['Día', 'day']);
  for (const c of CITIES) assert.ok(Number.isFinite(c.lat) && Number.isFinite(c.lon), c.id);
  assert.equal(skyColorForAlt(-40), '#0a1730'); // noche cerrada en la banda, nada de naranja
});

test('«Mostrar en ventana»: apagado por defecto y uno por temporizador', () => {
  const timers = [
    { id: 'a', name: 'Holding', total: 600, remaining: 600 },
    { id: 'b', name: 'Deshielo', total: 300, remaining: 300 },
  ];
  assert.deepEqual(normalizeMiniApps({ timers }).showWindow, { crono: false, timers: { a: false, b: false } });
  const on = withShowWindow({ timers }, 'temporizador', 'a', true);
  assert.deepEqual(on.showWindow, { crono: false, timers: { a: true, b: false } });
  // Persistido: al normalizar lo guardado, el interruptor sigue como estaba.
  assert.deepEqual(normalizeMiniApps(on).showWindow, on.showWindow);
  assert.equal(withShowWindow(on, 'crono', 'crono', true).showWindow.crono, true);
  // Migración del interruptor único anterior: vale para los temporizadores sin el suyo.
  assert.deepEqual(normalizeMiniApps({ timers, showWindow: { temporizador: true } }).showWindow.timers, { a: true, b: true });
  assert.deepEqual(normalizeMiniApps({ timers, showWindow: { temporizador: true, timers: { b: false } } }).showWindow.timers, { a: true, b: false });
});

test('pastilla solo si está en marcha; ventana si el interruptor está puesto', () => {
  const now = Date.UTC(2026, 11, 21, 2, 0, 0);
  const mini = { timers: [
    { id: 'a', name: 'Holding', total: 600, remaining: 600, endsAt: now + 240000 },
    { id: 'b', name: 'Sin empezar', total: 300, remaining: 300 },
    { id: 'c', name: 'En pausa', total: 300, remaining: 120 },
    { id: 'd', name: 'Terminado', total: 60, remaining: 0, done: true },
  ] };
  const items = clockOverlayItems(mini, { acc: 0, startedAt: null, laps: [] }, now);
  assert.deepEqual(items.map((i) => i.key), ['timer:a', 'timer:c', 'timer:d']); // sin empezar no sale
  const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
  assert.equal(clockItemDisplay(byKey['timer:a'], { tab: '' }), 'pill'); // en marcha, otra pantalla
  assert.equal(clockItemDisplay(byKey['timer:a'], { tab: 'temporizador' }), null); // su apartado: no se duplica
  assert.equal(clockItemDisplay(byKey['timer:c'], { tab: '' }), 'pill'); // en pausa: pastilla para seguir o quitar
  assert.equal(clockItemDisplay(byKey['timer:d'], { tab: '' }), 'pill'); // terminado: pastilla para seguir o quitar
  const win = clockOverlayItems(withShowWindow(mini, 'temporizador', 'a', true), null, now)[0];
  assert.equal(clockItemDisplay(win, { tab: '' }), 'window');
  assert.equal(clockItemDisplay(win, { tab: 'temporizador' }), 'window'); // se ve al tocar el interruptor
  assert.equal(clockItemDisplay(win, { tab: '', minimized: true }), 'pill'); // minimizada a pastilla
  const pausedWin = clockOverlayItems(withShowWindow(mini, 'temporizador', 'c', true), null, now)
    .find((i) => i.key === 'timer:c');
  assert.equal(clockItemDisplay(pausedWin, { tab: '' }), 'window'); // pausar desde la ventana no la esconde
  assert.equal(clockItemDisplay(pausedWin, { tab: '', minimized: true }), 'pill');
});

test('cerrar la ventana no para el crono ni el temporizador', () => {
  const now = Date.UTC(2026, 11, 21, 2, 0, 0);
  const chrono = { acc: 60000, startedAt: now - 30000, laps: [] };
  let mini = { timers: [{ id: 'a', name: 'Holding', total: 600, remaining: 600, endsAt: now + 240000 }] };
  mini = withShowWindow(withShowWindow(mini, 'crono', 'crono', true), 'temporizador', 'a', true);
  const before = clockOverlayItems(mini, chrono, now);
  assert.deepEqual(before.map((i) => clockItemDisplay(i, { tab: '' })), ['window', 'window']);
  // Cerrar ambas ventanas = apagar sus interruptores, sin tocar los tiempos.
  mini = withShowWindow(withShowWindow(mini, 'crono', 'crono', false), 'temporizador', 'a', false);
  const after = clockOverlayItems(mini, chrono, now);
  assert.equal(after[0].running, true);
  assert.equal(after[0].elapsedMs, 90000);
  assert.equal(after[1].running, true);
  assert.equal(after[1].endsAt, now + 240000);
  assert.deepEqual(after.map((i) => clockItemDisplay(i, { tab: '' })), ['pill', 'pill']); // siguen en pastilla
});
