import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePerf, getPerfScreen, putPerfScreen, putPerfActive, perfScreenKey } from '../js/perfstate.js';

const screen = (calculated = true) => ({
  inputs: { arpt: 'EDDB', rwy: '24R', wind: '140/13G23', w: 65000 },
  selects: { cond: 'wet', flap: 'OPT' },
  calculated,
  extra: { selAb: '2', showRwy: true },
  units: { wind: 'kt', temp: 'c', press: 'hpa' },
  weightUnit: 'kg',
});

test('perf: guarda y recupera entradas y calculado por vuelo y pestaña', () => {
  const key = perfScreenKey('vuelo1', 'enroute');
  const perf = putPerfScreen(null, key, screen());
  const got = getPerfScreen(perf, key);
  assert.equal(got.inputs.arpt, 'EDDB');
  assert.equal(got.inputs.w, '65000');
  assert.equal(got.selects.cond, 'wet');
  assert.equal(got.calculated, true);
  assert.equal(getPerfScreen(perf, perfScreenKey('vuelo1', 'dispatch')), null);
  assert.equal(getPerfScreen(perf, perfScreenKey('vuelo2', 'enroute')), null);
});

test('perf: cambiar un parámetro guarda calculado=false y conserva las entradas', () => {
  const key = perfScreenKey('vuelo1', 'takeoff');
  let perf = putPerfScreen(null, key, screen(true));
  perf = putPerfScreen(perf, key, { ...screen(false), inputs: { ...screen().inputs, wind: '200/6' } });
  const got = getPerfScreen(perf, key);
  assert.equal(got.calculated, false);
  assert.equal(got.inputs.wind, '200/6');
});

test('perf: pestaña activa válida y datos corruptos saneados', () => {
  assert.equal(putPerfActive(null, 'enroute').active, 'enroute');
  assert.equal(putPerfActive(null, 'wb').active, 'takeoff');
  const perf = normalizePerf({ active: 'dispatch', screens: { x: { inputs: { a: {} }, calculated: 'sí', units: { wind: 'mph' } }, y: null } });
  assert.equal(perf.active, 'dispatch');
  assert.deepEqual(perf.screens.x.inputs, {});
  assert.equal(perf.screens.x.units.wind, 'kt');
  assert.equal(perf.screens.y, undefined);
});

test('perf: no acumula vuelos viejos', () => {
  let perf = null;
  for (const f of ['v1', 'v2', 'v3']) perf = putPerfScreen(perf, perfScreenKey(f, 'takeoff'), screen());
  assert.equal(getPerfScreen(perf, perfScreenKey('v1', 'takeoff')), null);
  assert.ok(getPerfScreen(perf, perfScreenKey('v2', 'takeoff')));
  assert.ok(getPerfScreen(perf, perfScreenKey('v3', 'takeoff')));
});
