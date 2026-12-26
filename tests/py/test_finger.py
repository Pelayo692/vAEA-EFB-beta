"""Pruebas del finger en PI_AEAGroundTest.py con un X-Plane de mentira.  python3 tests/py/test_finger.py"""
import math, os, sys, tempfile, time, types

DR, CMDS, HANDLERS = {}, [], {}
xp = types.SimpleNamespace(Type_Int=1, Type_Float=2, Type_Double=4, Type_FloatArray=8, Type_IntArray=16, Type_Data=32, CommandBegin=0)
xp.findDataRef = lambda n: n if n in DR else None
xp.getDataRefTypes = lambda n: 8 if isinstance(DR[n], list) else 4 if n.endswith(('latitude', 'longitude')) else 2
xp.getDatad = xp.getDataf = lambda n: float(DR[n])
xp.getDatai = lambda n: int(DR[n])                      # si alguien lee la latitud como entero, la prueba falla
def _vf(n, out, i, c): out.extend(DR[n][i:i + c])
xp.getDatavf = xp.getDatavi = _vf
def _set(n, v): DR[n] = v
xp.setDataf = xp.setDatai = _set
def _setv(n, v, i, c): DR[n][i:i + c] = v
xp.setDatavf = xp.setDatavi = _setv
xp.canWriteDataRef = lambda n: True
xp.findCommand = lambda n: n
def _once(c):
    CMDS.append(c)
    if c in HANDLERS: HANDLERS[c](c, 0, None)
xp.commandOnce = _once
xp.registerCommandHandler = lambda c, f, b, r: HANDLERS.__setitem__(c, f)
xp.log = lambda m: None
xp.getSystemPath = lambda: ROOT
sys.modules['XPPython3'] = types.SimpleNamespace(xp=xp)
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..', 'tools', 'xplane'))
sys.dont_write_bytecode = True
import PI_AEAGroundTest as P

ROOT = tempfile.mkdtemp()
def pack(name, text, glob=False):
    d = os.path.join(ROOT, 'Global Scenery' if glob else 'Custom Scenery', name, 'Earth nav data'); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'apt.dat'), 'w').write(text)
VIGO_JW = '''1500  42.22440386 -008.63238864 64.0 0 3 64.0 24.80 12.0
1501 objects/Fingers/finger_vigo.obj
1500  42.22485841 -008.63231352 58.4 0 3 58.4 27.50 12.4
1501 objects/Fingers/finger_vigo.obj
1500  42.22541615 -008.63216221 99.1 0 3 99.1 29.50 19.1
1501 objects/Fingers/finger_vigo.obj
1500  42.22599485 -008.63195579 67.2 0 3 67.2 23.20 12.2
1501 objects/Fingers/finger_vigo.obj
'''
RWY = '100 45.00 1 1001 0.25 1 3 0  01  42.22146300 -008.62960200 0 0 7 0 0 2 19  42.24250600 -008.62388000 0 60 7 2 1 2\n'
def ini(*l): open(os.path.join(ROOT, 'Custom Scenery', 'scenery_packs.ini'), 'w').write('I\n1000 Version\nSCENERY\n\n' + '\n'.join(l) + '\n')

HEAD = 'I\n1200 x\n\n1    855 0 0 LEVX Vigo\n'
filler = ''.join(f'1 100 0 0 X{i:04d} Otro\n1300 {10 + i % 60}.5 {i % 170}.25 90.0 gate jets G{i}\n1500 {10 + i % 60}.5 {i % 170}.26 90.0 0 2 90.0 20 0\n' for i in range(3000))
pack('LEVX Vigo', HEAD + RWY + VIGO_JW + '99\n')
pack('Global Airports', 'I\n1200 x\n\n' + filler + '1 855 0 0 LEVX Vigo\n' + RWY + '1500 42.2250 -8.6320 60 0 3 60 25 0\n' + filler + '99\n', True)
ini('SCENERY_PACK Custom Scenery/LEVX Vigo/', 'SCENERY_PACK *GLOBAL_AIRPORTS*')

n = 0
def ok(c, m):
    global n; n += 1
    if not c: raise AssertionError(m)

# ── Lectura de los apt.dat y prioridad de escenarios
jws, src = P.find_jetways(ROOT, 42.2245, -8.6315)
ok(len(jws) == 4 and 'LEVX en LEVX Vigo' in src, (jws, src))
ini('SCENERY_PACK_DISABLED Custom Scenery/LEVX Vigo/', 'SCENERY_PACK *GLOBAL_AIRPORTS*')
jws2, src2 = P.find_jetways(ROOT, 42.2245, -8.6315)
ok(len(jws2) == 1 and 'Global Airports' in src2, (jws2, src2))
ok(P.find_jetways(ROOT, 42.2245, 100.0)[0] == [], 'sin aeropuerto')
pack('Sin fingers', HEAD + RWY + '99\n'); ini('SCENERY_PACK Custom Scenery/Sin fingers/', 'SCENERY_PACK *GLOBAL_AIRPORTS*')
ok(P.find_jetways(ROOT, 42.2245, -8.6315)[0] == [], 'si el escenario que manda no tiene fingers, no cuentan los globales')
ini('SCENERY_PACK Custom Scenery/LEVX Vigo/', 'SCENERY_PACK *GLOBAL_AIRPORTS*')
for bl in (64, 101, 4096): ok(len(P.scan_apt(os.path.join(ROOT, 'Custom Scenery', 'LEVX Vigo', 'Earth nav data', 'apt.dat'), 42.2245, -8.6315, block=bl).get('LEVX', [])) == 4, f'cortes de bloque {bl}')

# ── ¿Llega a la puerta? Un avión colocado con la L1 delante de cada finger
def plane(door_e, door_n, psi, door=(-1.9, -13.4)):
    """lat/lon del avión para que su puerta quede en (door_e, door_n) metros desde el primer finger"""
    h = math.radians(psi); f, r = (math.sin(h), math.cos(h)), (math.cos(h), -math.sin(h))
    e = door_e - (door[0] * r[0] - door[1] * f[0]); no = door_n - (door[0] * r[1] - door[1] * f[1])
    return 42.22440386 + no / 111132.0, -8.63238864 + e / (111320 * math.cos(math.radians(42.2244)))
psi = 281.4                                             # morro hacia la terminal, como los stands de Vigo
a, o = plane(30.0, 12.0, psi)
d = P.reachable(jws, a, o, psi, (-1.9, -13.4)); ok(d and 20 < d < 47, d)
ok(P.reachable(jws, a, o, psi, (0.0, 0.0)) == d, 'sin puerta declarada se usa la del 737')
a2, o2 = plane(30.0, -150.0, psi); ok(P.reachable(jws, a2, o2, psi, (-1.9, -13.4)) is None, 'stand sin finger')
a3, o3 = plane(300.0, 12.0, psi); ok(P.reachable(jws, a3, o3, psi, (-1.9, -13.4)) is None, 'lejos')
ok(P.reachable([(*j[:3], 13) for j in jws], a, o, psi, (-1.9, -13.4)) is None, 'finger solo para la segunda puerta')

# ── Embarque completo
clock = [1000.0]; P.time = types.SimpleNamespace(time=lambda: clock[0], sleep=lambda s: None, strftime=time.strftime)
Z = P.Z
def reset(lat, lon):
    DR.clear(); CMDS.clear(); HANDLERS.clear()
    DR.update({'sim/flightmodel/failures/onground_any': 1, 'sim/flightmodel/position/groundspeed': 0, 'sim/flightmodel/position/latitude': lat, 'sim/flightmodel/position/longitude': lon,
               'sim/flightmodel/position/psi': psi, 'sim/aircraft/view/acf_door_x': -1.9, 'sim/aircraft/view/acf_door_z': -13.4, 'sim/flightmodel/engine/ENGN_running': [0, 0],
               Z + 'jetway_nearest': 9.0, Z + 'std_pax_num': [24, 30, 36, 36, 30], Z + 'tab/zone_cargo1_payload': 0, Z + 'tab/zone_cargo2_payload': 0,
               **{f'737u/doors/{v}': 0 for v in P.DOOR_DR.values()}, **{Z + f'tab/zone{i}_payload': [0, 0, 0] for i in range(1, 6)}})
    pl = P.PythonInterface(); pl.up_load_user = lambda: None; pl.XPluginStart()
    pl.jw['cmd'] = P.JW_CMD; HANDLERS[P.JW_CMD] = pl.jw_seen
    for k, c in P.DOORS.items():
        pass
    pl.jw_tick()
    for _ in range(200):
        if not pl.jw['busy']: break
        time.sleep(0.02)
    pl.jw_tick(); return pl
def run(pl, sec):
    for _ in range(int(sec * 2)):
        clock[0] += 0.5
        for c in CMDS[run.k:]:
            for nm, num in P.DOORS.items():
                if c == f'sim/flight_controls/door_open_{num}': DR['737u/doors/' + P.DOOR_DR[nm]] = 1
                if c == f'sim/flight_controls/door_close_{num}': DR['737u/doors/' + P.DOOR_DR[nm]] = 0
        run.k = len(CMDS); pl.jw_tick(); pl.jw_frame(0, 0, 0, None); pl.board_step(); pl.cat_step()
run.k = 0
OPEN1, OPEN4, CLOSE1 = (f'sim/flight_controls/door_{x}' for x in ('open_1', 'open_4', 'close_1'))

pl = reset(a, o); run.k = 0
ok(pl.jw_state()['avail'], pl.jw_state())
pl.board_cmd({'what': 'pax', 'pax': 60, 'speed': 'fast'})
ok(CMDS.count(P.JW_CMD) == 1 and OPEN1 not in CMDS and OPEN4 not in CMDS, CMDS)
ok(pl.board_state()['by'] == 'jetway' and pl.board_state()['wait'] > 50, pl.board_state())
run(pl, 50); ok(OPEN1 not in CMDS and pl.board_now()[0] == 0, 'no se embarca con el finger en camino')
run(pl, 14); ok(OPEN1 in CMDS and DR[Z + 'jetway_nearest'] == 0.0, CMDS)
DR[Z + 'jetway_nearest'] = 9.0; pl.jw_frame(0, 0, 0, None); ok(DR[Z + 'jetway_nearest'] == 0.0, 'se repone en cada cuadro')
run(pl, 70); ok(pl.board_now()[0] == 60 and CLOSE1 in CMDS and OPEN4 not in CMDS, (pl.board_now(), CMDS))
run(pl, 25); ok(CMDS.count(P.JW_CMD) == 2 and pl.jw['st'] == 'leaving', CMDS)
run(pl, 65); ok(pl.jw['st'] == 'free', pl.jw['st'])

pl = reset(a, o); run.k = 0                              # el usuario ya lo había puesto: no se llama otra vez ni se le quita
CMDS.append(P.JW_CMD); pl.jw_seen(None, 0, None); run(pl, 65); ok(pl.jw['st'] == 'docked', pl.jw['st'])
pl.board_cmd({'what': 'pax', 'pax': 12, 'speed': 'fast'}); run(pl, 60)
ok(CMDS.count(P.JW_CMD) == 1 and pl.board_now()[0] == 12 and OPEN1 in CMDS, CMDS)
pl.board_cmd({'what': 'pax', 'pax': 0, 'speed': 'fast'}); run(pl, 60); ok(CMDS.count(P.JW_CMD) == 1 and pl.board_now()[0] == 0, 'desembarco')
DR['sim/flightmodel/position/latitude'] += 0.001; run(pl, 1); ok(pl.jw['st'] == 'free', 'al mover el avión se olvida')

pl = reset(a, o); run.k = 0                              # instantáneo: no espera, y el finger acaba yéndose
pl.board_cmd({'what': 'pax', 'pax': 100, 'speed': 'instant'}); run(pl, 2); ok(pl.board_now()[0] == 100, 'instantáneo')
run(pl, 140); ok(CMDS.count(P.JW_CMD) == 2 and pl.jw['st'] == 'free', (CMDS, pl.jw['st']))

for why, lat, lon, eng in (('sin finger', a2, o2, [0, 0]), ('motores en marcha', a, o, [1, 0])):
    pl = reset(lat, lon); run.k = 0; DR['sim/flightmodel/engine/ENGN_running'] = eng
    pl.board_cmd({'what': 'pax', 'pax': 24, 'speed': 'fast'})
    ok(P.JW_CMD not in CMDS and OPEN1 in CMDS and OPEN4 in CMDS and pl.board_state()['by'] == 'stairs', (why, CMDS))
    run(pl, 5); ok(DR[Z + 'jetway_nearest'] == 9.0, why)
pl = reset(a, o); run.k = 0                              # botón suelto: con la puerta cerrada, y con la puerta ya abierta
pl.run_msg({'a': 'jetway'}); run(pl, 65); ok(CMDS == [P.JW_CMD] and pl.jw['st'] == 'docked', CMDS)
run(pl, 200); ok(CMDS == [P.JW_CMD], 'nadie lo quita solo'); pl.run_msg({'a': 'jetway'}); run(pl, 65); ok(pl.jw['st'] == 'free' and len(CMDS) == 2, CMDS)
DR['737u/doors/L1'] = 1; DR[Z + 'jetway_nearest'] = 9.0; pl.run_msg({'a': 'jetway'}); run(pl, 1); ok(DR[Z + 'jetway_nearest'] == 0.0, 'la escalera se esconde aunque la L1 ya estuviera abierta')
print(f'finger: {n} comprobaciones bien')
