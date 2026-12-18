// ACARS fase 1: hoja de carga al acabar el embarque y bandeja local.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boardingFinished, buildLoadsheet, addMessage, unreadCount } from '../js/acars.js';

const board = (over = {}) => ({ active: true, pax: 100, paxTarget: 150, cargo: 1000, cargoTarget: 2000, ...over });

test('fin de embarque: solo en la transición activo→parado con objetivos alcanzados', () => {
  assert.equal(boardingFinished(board(), board({ active: false, pax: 150, cargo: 2000 })), true);
  assert.equal(boardingFinished(board(), board({ pax: 150, cargo: 2000 })), false); // sigue activo
  assert.equal(boardingFinished(board({ active: false }), board({ active: false, pax: 150, cargo: 2000 })), false);
  assert.equal(boardingFinished(board(), board({ active: false, pax: 120, cargo: 2000 })), false); // parado a medias
  assert.equal(boardingFinished(board(), board({ active: false, pax: 0, cargo: 0, paxTarget: 0, cargoTarget: 0 })), false); // vaciar
  assert.equal(boardingFinished(null, board({ active: false })), false);
});

test('hoja de carga: ZFW/TOW desde peso bruto y combustible, trim solo si consta', () => {
  const flight = { callsign: 'AEA1234', dep: { icao: 'LEMD' }, arr: { icao: 'LEPA' }, ofp: { units: 'kg', fuel: { taxi: 200 } } };
  const m = buildLoadsheet({ flight, board: { pax: 150, cargo: 2000 }, weightKg: 64000, fuelKg: 8000, at: 123 });
  assert.equal(m.zfwKg, 56000);
  assert.equal(m.towKg, 63800);
  assert.equal(m.fuelKg, 8000);
  assert.equal(m.trim, null);
  assert.match(m.text, /FINAL LOADSHEET/);
  assert.match(m.text, /BOARDING COMPLETE/);
  assert.doesNotMatch(m.text, /TRIM/);
  const m2 = buildLoadsheet({ flight: { ...flight, trim: 5.2 }, board: { pax: 1, cargo: 0 }, weightKg: 50000, fuelKg: 5000, at: 124 });
  assert.match(m2.text, /TRIM [. ]+5\.2/);
  // CG: solo el real del avión (cgMac); el del plan no se usa y no hay ZFW CG inventado
  const m3 = buildLoadsheet({ flight: { ...flight, towCg: 18.0, zfwCg: 17.0, ofp: { ...flight.ofp, cg: 19.0 } }, board: { pax: 1, cargo: 0 }, weightKg: 64000, fuelKg: 8000, cgMac: 24.6, cgZ: 0.5, tanks: [{ kg: 3000, z: 0.4 }, { kg: 2000, z: 0.2 }, { kg: 3000, z: 0.4 }], at: 125 });
  assert.ok(Math.abs(m3.towCg - 24.62) < 0.01, `TOW CG tras taxi: ${m3.towCg}`);
  assert.match(m3.text, /TOW [. ]+63800 KG/);
  assert.match(m3.text, /TOW CG [. ]+24\.6 %/);
  // el ZFW CG sale de los depósitos reales (no del 17.0 del plan) y solo si hay datos para calcularlo
  assert.ok(Number.isFinite(m3.zfwCg) && m3.zfwCg !== 17.0, `ZFW CG: ${m3.zfwCg}`);
  assert.match(m3.text, /ZFW CG [. ]+\d+\.\d %/);
  const m4 = buildLoadsheet({ flight: { ...flight, towCg: 18.0 }, board: { pax: 1, cargo: 0 }, weightKg: 64000, fuelKg: 8000, at: 126 });
  assert.equal(m4.towCg, null);
  assert.doesNotMatch(m4.text, /CG/);
});

test('bandeja: más reciente primero, sin duplicados, máximo 50', () => {
  let inbox = [];
  inbox = addMessage(inbox, { id: 'a', read: false });
  inbox = addMessage(inbox, { id: 'b', read: false });
  inbox = addMessage(inbox, { id: 'b', read: false });
  assert.deepEqual(inbox.map((m) => m.id), ['b', 'a']);
  assert.equal(unreadCount(inbox), 2);
  for (let i = 0; i < 60; i++) inbox = addMessage(inbox, { id: `m${i}`, read: true });
  assert.equal(inbox.length, 50);
});

