import { tr } from '../i18n.js';
import { alertTone } from '../alerts.js';
import { CONFIG, APP_VERSION } from '../config.js';
import { h, icon, clear, toast } from '../util.js';
import { cropImage } from '../cropper.js';
import { PRESETS, getWallpaper, wallpaperCss, setPreset, setImage, clearWallpaper } from '../wallpaper.js';
import { panel, field, textInput, numInput, seg, note, kvRows, confirmDialog } from '../ui.js';
import { telemetry } from '../telemetry.js';
import { getAccessToken } from '../auth.js';
import { isDesktopDevice } from '../device.js';
import { loadPerfDb, importPerfFile, perfMeta, getFcom } from '../perfdb.js';
import { streamerOn, shownName, shownId } from '../streamer.js';
import { hoppieCfg, hoppiePoll } from '../hoppie.js';

export function mount(root, ctx) {
  const { store, session } = ctx;
  const view = h('div', { class: 'view stack' });
  root.append(view);
  const S = () => store.get().settings;
  let section = 'general';

  function render() {
    clear(view);
    const { pilot, demo } = store.get();
    const s = S();
    const buckets = {};
    const add = (sec, node) => (buckets[sec] ||= []).push(node);

    // Cuenta
    add('cuenta', panel('Cuenta', h('div', { class: 'stack' },
      kvRows([['Piloto', shownName(pilot?.name, '–')], pilot?.username ? ['Usuario', shownId(pilot.username)] : null, pilot?.rank ? ['Rango', pilot.rank] : null, ['Aerolínea', CONFIG.va.name],
        ['Origen de la sesión', demo ? 'Modo demostración' : 'vAMSYS', demo ? 'warn-t' : 'ok-t'],
        !demo && CONFIG.va.vamsysId ? ['Verificación de aerolínea', pilot?.vaVerified ? 'Verificada' : 'La API no indica la aerolínea; el acceso queda limitado por el cliente OAuth de tu VA'] : null]),
      h('div', { class: 'row' }, h('button', { class: 'btn danger', type: 'button', onClick: () => { session.endSession(); location.hash = ''; location.reload(); } }, demo ? 'Salir de la demostración' : 'Cerrar sesión')))));

    // Fondo de pantalla
    const wp = getWallpaper();
    const prev = h('div', { class: 'wp-prev' }); prev.style.background = wallpaperCss(wp);
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onChange: async (e) => {
      const f = e.target.files?.[0]; e.target.value = '';
      if (!f) return;
      try {
        const cropped = await cropImage(f);
        if (!cropped) { render(); return; }
        const r = await setImage(cropped);
        toast(r.saved ? 'Fondo cambiado' : 'Fondo cambiado, pero no cabe en el almacenamiento: se perderá al cerrar la EFB', r.saved ? 'ok' : 'info');
      } catch (err) { toast(err.message, 'error'); }
      render();
    } });
    add('general', panel('Fondo de pantalla', h('div', { class: 'stack' },
      h('div', { class: 'wp-row' }, prev, h('div', { class: 'stack' },
        h('div', { class: 'row' },
          h('button', { class: 'btn primary', type: 'button', onClick: () => file.click() }, icon('image', 20), 'Elegir foto'),
          wp.kind === 'image' ? h('button', { class: 'btn', type: 'button', onClick: () => { clearWallpaper(); render(); } }, 'Quitar foto') : null), file,
        h('span', { class: 'muted' }, 'Al elegir la foto podrás encuadrarla. Se guarda solo en este dispositivo.'))),
      field('Fondos de la EFB', h('div', { class: 'wp-row' }, PRESETS.map(([id, name, css]) => {
        const b = h('button', { class: 'wp-sw', type: 'button', title: name, 'aria-label': name, 'aria-pressed': String(wp.kind === 'preset' && wp.id === id), onClick: () => { setPreset(id); render(); } });
        b.style.background = css; return b;
      }))))));

    // Tablas FCOM (perf-fcom): se cargan aquí cuando se quiera, no en Performance
    const perfFile = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onChange: async () => {
      const f = perfFile.files?.[0]; perfFile.value = '';
      if (!f) return;
      try { await importPerfFile(f); toast('Tablas cargadas (despegue y aterrizaje)', 'ok'); render(); }
      catch { toast('Ese archivo no son las tablas del FCOM (perf-fcom.json)', 'error'); }
    } });
    const fc = getFcom();
    const perfEstado = !perfMeta() ? 'Sin tablas cargadas: despegue y aterrizaje usan un modelo aproximado.'
      : `Tablas cargadas${fc?.cooling && fc?.nnc && fc?.macg ? ' (con enfriado, NNC y MACG)' : ''}. Puedes cargar un perf-fcom.json nuevo cuando quieras.`;
    add('vuelo', panel('Tablas FCOM (perf-fcom)', h('div', { class: 'stack' },
      h('span', { class: 'muted' }, perfEstado),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onClick: () => perfFile.click() }, 'Cargar perf-fcom.json'), perfFile))));
    const perfAntes = `${!!perfMeta()}|${!!getFcom()}`;
    loadPerfDb().then(() => { if (`${!!perfMeta()}|${!!getFcom()}` !== perfAntes) render(); });

    // SimBrief
    const sb = textInput(streamerOn() ? '••••' : s.simbriefUser, { placeholder: 'Usuario o ID numérico', onInput: (e) => { if (!streamerOn()) store.setSettings({ simbriefUser: e.target.value.trim() }); } }); if (streamerOn()) sb.disabled = true;
    const test = h('button', { class: 'btn', type: 'button', onClick: async () => { test.disabled = true; await session.loadSimbrief(); test.disabled = false; } }, 'Comprobar conexión con SimBrief');
    add('vuelo', panel('SimBrief', h('div', { class: 'stack' },
      field('Usuario de SimBrief', sb, { hint: 'Es el alias de Navigraph o el ID numérico que ves en SimBrief → Ajustes de la cuenta. Se recuerda en este dispositivo y el plan se carga solo al despachar en vAMSYS.' }),
      h('div', { class: 'row' }, test))));

    // Hoppie's ACARS (mensajes entre pilotos)
    const hpCode = textInput(streamerOn() ? '••••' : s.hoppieCode, { placeholder: 'Código de acceso', onInput: (e) => { if (!streamerOn()) store.setSettings({ hoppieCode: e.target.value.trim() }); } }); hpCode.type = 'password'; hpCode.autocomplete = 'off'; if (streamerOn()) hpCode.disabled = true;
    const hpCall = textInput(s.hoppieCall, { upper: true, maxlength: 8, placeholder: store.get().flight?.callsign || 'MAV1234', onInput: (e) => store.setSettings({ hoppieCall: e.target.value.trim().toUpperCase() }) });
    const hpMsg = h('div', { class: 'muted' });
    const hpTest = h('button', { class: 'btn', type: 'button', onClick: async () => {
      hpTest.disabled = true; hpMsg.textContent = '';
      if (!hoppieCfg().ready) hpMsg.textContent = 'Falta el código o el indicativo.';
      else { await new Promise((r) => setTimeout(r, 0)); const st = await hoppiePoll({ force: true }); hpMsg.textContent = st.state === 'ok' ? 'Conectado con Hoppie.' : st.state === 'blocked' ? 'No se pudo conectar con Hoppie.' : `Hoppie responde: ${st.msg || 'espera unos segundos y prueba otra vez'}`; }
      hpTest.disabled = false; } }, 'Comprobar conexión con Hoppie');
    add('vuelo', panel('Hoppie ACARS', h('div', { class: 'stack' },
      field('Código de Hoppie', hpCode, { hint: 'Se pide gratis en hoppie.nl/acars (Get Logon Code) con tu nombre y un correo. Se guarda solo en este dispositivo.' }),
      field('Indicativo', hpCall, { hint: 'Con él te encuentran otros pilotos. Si lo dejas vacío se usa el del vuelo cargado.' }),
      h('div', { class: 'row' }, hpTest), hpMsg)));

    // Simulador
    const desktop = isDesktopDevice();
    const bridge = textInput(s.bridgeUrl, { placeholder: CONFIG.telemetry.bridgeUrl, onInput: (e) => store.setSettings({ bridgeUrl: e.target.value.trim() }) });
    const statusTxt = { off: 'Desconectado', connecting: 'Conectando…', live: 'Recibiendo datos', lost: 'Sin señal' };
    const status = h('span', { class: 'pill' }, h('span', { class: `dot ${telemetry.status === 'off' ? '' : telemetry.status}` }), statusTxt[telemetry.status]);
    const hintBox = h('div', {});
    const cloud = s.telemetryMode === 'cloud';
    const paintHint = (st) => {
      clear(hintBox);
      if (st === 'live') hintBox.append(note('AEA Connect está enviando datos del simulador. No tienes que tocar nada más.', 'ok'));
      else if (cloud && telemetry.paired === false) hintBox.append(note('Todavía no has emparejado AEA Connect. Sigue los pasos de arriba: se hace una sola vez.', 'warn'));
      else hintBox.append(note(cloud ? 'No llega nada todavía. Comprueba que el simulador está en marcha y AEA Connect abierto en el ordenador donde vuelas: se conecta solo en cuanto hay datos.' : 'No llega nada todavía. Comprueba que AEA Connect está abierto y el simulador en marcha: se conecta solo en cuanto hay datos.', 'warn'));
    };
    paintHint(telemetry.status);
    const offTel = telemetry.subscribe((_d, st) => { if (!status.isConnected) { offTel(); return; } clear(status); status.append(h('span', { class: `dot ${st === 'off' ? '' : st}` }), statusTxt[st]); paintHint(st); });

    // Código de emparejamiento (solo con el modo de la nube): se pide al servicio con la sesión de vAMSYS.
    const codeEl = h('code', { class: 'pair-code' }, '…');
    const loadCode = async (renew) => {
      try {
        const token = await getAccessToken();
        const res = await fetch(`${String(CONFIG.sync.url).replace(/\/$/, '')}/pair`, { method: renew ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(String(res.status));
        codeEl.textContent = streamerOn() ? '••••' : (await res.json()).code;
      } catch { codeEl.textContent = '—'; toast('No se pudo obtener el código. Comprueba la conexión e inténtalo de nuevo.'); }
    };
    const cloudPanel = () => (store.get().demo
      ? note('El modo demostración no tiene cuenta de vAMSYS, así que no puede recibir el simulador. Entra con tu cuenta para usarlo.', 'warn')
      : h('div', { class: 'stack' }, note(desktop
        ? 'La EFB recibe la posición que AEA Connect envía a la nube, en cualquier dispositivo. Para emparejarlo (una sola vez), mira el panel «AEA Connect» de abajo.'
        : 'El simulador no está en este dispositivo: la EFB recibe la posición que AEA Connect, instalado en el ordenador donde vuelas, envía a la nube. Para emparejarlo (una sola vez), mira el panel «AEA Connect» de abajo.'), hintBox));

    // AEA Connect: descarga y código de emparejamiento, siempre a mano
    const connectPanel = () => {
      const logged = !store.get().demo;
      if (logged) loadCode(false);
      return panel('AEA Connect', h('div', { class: 'stack' },
        note('Programa de Windows que lleva la posición de X-Plane 12 o MSFS a la EFB. Se instala una vez y se conecta solo cada vez que abres el simulador.'),
        h('div', { class: 'row' }, h('a', { class: 'btn primary', href: 'downloads/AEA-Connect-windows.zip', download: 'AEA-Connect-windows.zip' }, icon('flight', 18), 'Descargar AEA Connect para Windows'),
          h('button', { class: 'btn', type: 'button', onClick: async () => { try { await navigator.clipboard.writeText(new URL('downloads/AEA-Connect-windows.zip', location.href).href); toast('Enlace de descarga copiado'); } catch { toast(new URL('downloads/AEA-Connect-windows.zip', location.href).href); } } }, 'Copiar enlace de descarga')),
        note('Desde el iPad del Zibo no se puede descargar: copia el enlace y ábrelo en el navegador del ordenador, o abre esta misma página de Ajustes en el ordenador y dale a Descargar.'),
        logged ? h('div', { class: 'stack' },
          field('Tu código de emparejamiento', h('div', { class: 'row' }, codeEl,
            h('button', { class: 'btn', type: 'button', onClick: async () => { try { await navigator.clipboard.writeText(codeEl.textContent); toast('Código copiado'); } catch { /* sin portapapeles */ } } }, 'Copiar'),
            h('button', { class: 'btn ghost', type: 'button', onClick: async () => { if (await confirmDialog({ title: 'Generar un código nuevo', text: 'El código actual dejará de valer y tendrás que escribir el nuevo en AEA Connect.', confirm: 'Generar' })) loadCode(true); } }, 'Generar uno nuevo')),
          { hint: 'Con este código AEA Connect sabe que la posición es tuya.' }),
          h('ol', { class: 'pair-steps' },
            h('li', {}, 'Descarga AEA Connect y ábrelo en el ordenador del simulador.'),
            h('li', {}, 'Cuando te pida el código, escribe el de arriba. Si lo prefieres, puedes añadirlo después: vuelve a abrir AEA Connect y elige «Añadir un código».'),
            h('li', {}, 'Puedes añadir más de un código, por ejemplo si varios pilotos vuelan en el mismo ordenador.'),
            h('li', {}, 'Listo. Desde ahí no tienes que hacer nada más en cada vuelo.'))) : note('Entra con tu cuenta de vAMSYS para ver tu código de emparejamiento.', 'warn')));
    };
    const modes = [['off', 'Desconectado'], ['demo', 'Demostración'], ['cloud', desktop ? 'Simulador (nube)' : 'Simulador del PC']];
    if (desktop) modes.push(['bridge', 'Directo (este ordenador)']);
    add('sim', panel('Simulador', h('div', { class: 'stack' },
      h('div', { class: 'row between' }, seg(modes, s.telemetryMode, (v) => { store.setSettings({ telemetryMode: v }); render(); }, { label: 'Origen de los datos' }), status),
      s.telemetryMode === 'demo' ? field('Velocidad de la simulación', seg([[1, '1×'], [10, '10×'], [20, '20×'], [60, '60×']], s.demoSpeed, (v) => store.setSettings({ demoSpeed: Number(v) }), { label: 'Velocidad' })) : null,
      cloud ? cloudPanel() : null,
      s.telemetryMode === 'bridge' ? h('div', { class: 'stack' },
        note('Conexión directa: solo vale si el simulador y este navegador están en el mismo ordenador. Si quieres ver el vuelo también en el móvil o la tablet, usa «Simulador (nube)».'),
        hintBox,
        h('details', { class: 'adv' },
          h('summary', {}, 'Opciones avanzadas'),
          h('div', { class: 'stack', style: { marginTop: '10px' } },
            field('Dirección de AEA Connect', bridge, { hint: 'No hace falta escribir nada: viene puesta (localhost).' })))) : null,
      s.telemetryMode === 'off' ? note('Sin simulador conectado verás el plan y las herramientas, pero no la posición del avión en el mapa.') : null)));
    add('sim', connectPanel());

    // Modo streamer
    const onOff0 = (key, label) => field(label, seg([[true, 'Sí'], [false, 'No']], !!s[key], (v) => store.setSettings({ [key]: v === true || v === 'true' }), { label }));
    const toneBtn = (lv, label) => h('button', { class: 'btn', type: 'button', onClick: () => alertTone(lv, true) }, label);
    add('general', panel('Avisos', h('div', { class: 'stack' },
      h('div', { class: 'fields' }, onOff0('alertSounds', 'Tonos de aviso')),
      h('div', { class: 'row' }, toneBtn('info', 'Oír suave'), toneBtn('warn', 'Oír doble'), toneBtn('stop', 'Oír triple')),
      h('p', { class: 'muted' }, 'Suenan solo con avisos de atención (doble) y de actúa ya (triple). Pueden pisar el audio de VATSIM: por eso están apagados.'))));
    add('general', panel('Logbook', h('div', { class: 'stack' },
      h('div', { class: 'fields' }, onOff0('logbookAnim', 'Giro de letras y de páginas')),
      h('p', { class: 'muted' }, 'Las letras del cartel de vuelos giran al abrir la pestaña y las páginas del pasaporte se pasan arrastrando. Apágalo si va justo de FPS.'))));
    add('general', panel('Modo streamer', h('div', { class: 'stack' },
      field('Ocultar mi nombre', seg([[false, 'No'], [true, 'Sí']], !!s.streamer, (v) => { store.setSettings({ streamer: v === true || v === 'true' }); render(); }, { label: 'Ocultar mi nombre' })),
      h('p', { class: 'muted' }, 'Con el modo streamer activo no se ve tu nombre en ninguna pantalla de la EFB: se muestra tu código de piloto (AEA0001...). Útil para compartir pantalla o hacer streaming.'))));

    // Unidades y apariencia
    add('general', panel('Unidades y apariencia', h('div', { class: 'stack' },
      h('div', { class: 'fields' },
        field('Peso', seg([['kg', 'kg'], ['lb', 'lb']], s.weight, (v) => store.setSettings({ weight: v }), { label: 'Peso' })),
        field('Presión', seg([['hpa', 'hPa'], ['inhg', 'inHg']], s.pressure, (v) => store.setSettings({ pressure: v }), { label: 'Presión' })),
        field('Idioma', seg([['es', 'Español'], ['en', 'English']], s.lang || 'es', (v) => { store.setSettings({ lang: v }); location.reload(); }, { label: 'Idioma' })),
        field('Tema', seg([['auto', 'Automático'], ['night', 'Noche'], ['day', 'Día']], s.theme, (v) => store.setSettings({ theme: v }), { label: 'Tema' }))))));

    // Datos
    add('cuenta', panel('Datos del dispositivo', h('div', { class: 'row' },
      h('button', { class: 'btn danger', type: 'button', onClick: async () => { if (await confirmDialog({ title: '¿Borrar los datos locales?', text: 'Se borrarán ajustes, vuelo actual y progreso de checklists de este dispositivo.', confirm: 'Sí, borrar', danger: true })) { store.clearAll(); session.endSession(); location.hash = ''; location.reload(); } } }, 'Borrar datos locales'),
      h('span', { class: 'muted' }, `Versión ${APP_VERSION}`))));

    // Mapa
    const onOff = (key, label) => field(label, seg([[true, 'Sí'], [false, 'No']], !!s[key], (v) => store.setSettings({ [key]: v === true || v === 'true' }), { label }));
    const net = s.netLayers || {};
    const netChk = (key, label) => { const i = h('input', { type: 'checkbox', checked: !!net[key], onChange: () => store.setSettings({ netLayers: { ...(S().netLayers || {}), [key]: i.checked } }) }); return h('label', { class: 'net-opt' }, i, h('span', {}, label)); };
    add('mapa', panel('Mapa', h('div', { class: 'stack' },
      h('div', { class: 'fields' }, onOff('mapFollow', 'Seguir al avión al abrir el mapa'), onOff('mapNight', 'Mapa oscuro')),
      h('p', { class: 'muted' }, 'También se cambian desde los botones del propio mapa.'))));
    add('mapa', panel('Red online (VATSIM)', h('div', { class: 'stack' },
      h('p', { class: 'muted' }, 'Qué se ve al abrir el mapa. Desde el botón del globo del mapa puedes cambiarlo en cualquier momento. IVAO: en desarrollo.'),
      netChk('atc', 'Aeropuertos (Delivery, Ground, Torre, ATIS)'), netChk('app', 'Aproximación (área)'), netChk('ctr', 'Control / centros (área)'), netChk('pilots', 'Otros pilotos'))));

    // Navegación por secciones: ajustes generales y los propios de cada app
    const SECTIONS = [['general', 'General'], ['cuenta', 'Cuenta'], ['vuelo', 'Vuelo y SimBrief'], ['mapa', 'Mapa'], ['sim', 'Simulador']];
    const nav = h('nav', { class: 'set-nav', 'aria-label': 'Secciones de ajustes' }, SECTIONS.map(([id, label]) =>
      h('button', { type: 'button', 'aria-current': String(id === section), onClick: () => { section = id; render(); } }, label)));
    view.append(h('div', { class: 'set-layout' }, nav, h('div', { class: 'stack set-body' }, buckets[section] || [])));
  }
  render();
  return null;
}
