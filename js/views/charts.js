import { CONFIG } from '../config.js';
import { h, icon, clear, toast, icaoOk } from '../util.js';
import { lang } from '../i18n.js';
import { loadPdfjs } from '../pdfjs.js';

const T = (es, en) => (lang === 'en' ? en : es);
const NAVIGRAPH_URL = 'https://charts.navigraph.com/';

// Fases del vuelo: la cinta de arriba. Cada una lleva a las cartas que se necesitan en ese momento.
const PHASES = [
  { es: 'Parking', en: 'Parking', ap: 'dep', ty: 'GND' },
  { es: 'Rodaje', en: 'Taxi', ap: 'dep', ty: 'GND' },
  { es: 'Salida', en: 'Departure', ap: 'dep', ty: 'SID' },
  { es: 'Ruta', en: 'Enroute', ap: 'plan', ty: '' },
  { es: 'Llegada', en: 'Arrival', ap: 'arr', ty: 'STAR' },
  { es: 'Aproximación', en: 'Approach', s: ['Aprox.', 'Appr.'], ap: 'arr', ty: 'IAP' },
  { es: 'Rodaje', en: 'Taxi', ap: 'arr', ty: 'GND' },
];
const TYPES = [
  ['GND', 'Aeródromo', 'Airport'],
  ['SID', 'Salidas', 'Departures'],
  ['STAR', 'Llegadas', 'Arrivals'],
  ['IAP', 'Aproximación', 'Approach'],
];
const typeOfName = (n) => {
  const s = ` ${n.toUpperCase().replace(/[_\-.]+/g, ' ')} `;
  if (/ (SID|DEP|DEPARTURE|SALIDA)S? /.test(s)) return 'SID';
  if (/ (STAR|ARR|ARRIVAL|LLEGADA)S? /.test(s)) return 'STAR';
  if (/ (ILS|LOC|RNP|RNAV|VOR|NDB|IAP|IAC|APP|APPROACH|APROX|LNAV|GLS)\w* /.test(s)) return 'IAP';
  return 'GND';
};

/** Fase actual según el simulador; sin telemetría, la del parking. */
function livePhase(telemetry) {
  const d = telemetry.data;
  if (!d || telemetry.status !== 'live') return 0;
  if (d.onGround) return telemetry._offAt === null ? ((d.gsKt ?? 0) > 2 ? 1 : 0) : 6;
  const alt = d.altFt ?? 0, vs = d.vsFpm ?? 0;
  if (vs < -300 && alt < 4500) return 5;
  if (vs < -300 && alt < 20000) return 4;
  if (vs > 300 && alt < 10000 && (telemetry.flightTimeS(Date.now()) ?? 0) < 900) return 2;
  return 3;
}

export function mount(root, ctx) {
  const { store, telemetry } = ctx;
  const { flight } = store.get();
  const dep = icaoOk(flight?.dep?.icao) ? flight.dep.icao : '', arr = icaoOk(flight?.arr?.icao) ? flight.arr.icao : '';
  const alt = icaoOk(flight?.ofp?.alternate?.icao) ? flight.ofp.alternate.icao : '';
  const aps = [dep, arr, alt].filter((x, i, a) => x && a.indexOf(x) === i);
  const tabKeys = [...aps, 'PLAN'];
  const apOf = (k) => (k === 'dep' ? dep : k === 'arr' ? arr : 'PLAN');

  /** Documentos: el OFP, los de la aerolínea y los archivos que abre la persona. */
  const docs = [];
  let uid = 0;
  const addDoc = (d) => { const doc = { id: ++uid, thumb: null, ...d }; docs.push(doc); return doc; };
  if (flight?.ofp?.pdfUrl) addDoc({ ap: 'PLAN', ty: 'OFP', name: T('Plan de vuelo', 'Flight plan'), sub: flight.callsign || 'OFP', url: flight.ofp.pdfUrl, ofp: true });
  CONFIG.documents.forEach((d) => addDoc({ ap: 'PLAN', ty: 'DOC', name: d.title, sub: CONFIG.va.name, url: d.url }));

  const st = { ph: livePhase(telemetry), follow: true, ap: '', ty: '', split: false, night: false, pen: false, act: 0 };
  const panes = [mkPane(), mkPane()];

  function mkPane() {
    const stage = h('div', { class: 'viewer-stage' });
    const el = h('div', { class: 'cv-pane' }, stage);
    return { el, stage, doc: null, pdf: null, img: null, page: 1, zoom: 1, fit: true, ink: new Map(), task: null, cap: h('span', { class: 'cv-cap' }, '') };
  }
  panes.forEach((p, i) => { p.el.append(p.cap); p.el.addEventListener('pointerdown', () => { if (st.act !== i) { st.act = i; markAct(); } }, true); });

  // ── Cinta del vuelo ──
  const rib = h('div', { class: 'cv-rib', role: 'tablist', 'aria-label': T('Fases del vuelo', 'Flight phases') });
  const hint = h('div', { class: 'cv-hint muted' }, '');
  function paintRib() {
    clear(rib);
    const live = livePhase(telemetry);
    PHASES.forEach((p, i) => {
      const code = p.ap === 'plan' ? (dep && arr ? `${dep} → ${arr}` : 'OFP') : apOf(p.ap) || '—';
      rib.append(h('button', { type: 'button', class: `cv-ph${i === st.ph ? ' on' : ''}${i === live ? ' now' : ''}`, role: 'tab', 'aria-selected': String(i === st.ph), onClick: () => pickPhase(i) },
        h('span', { class: 'cv-l' }, T(p.es, p.en)), h('span', { class: 'cv-s' }, p.s ? T(p.s[0], p.s[1]) : T(p.es, p.en)), h('small', {}, code)));
    });
    hint.textContent = st.follow ? T('Las cartas siguen tu vuelo. Toca otra fase para ver las suyas.', 'Charts follow your flight. Tap another phase to see its charts.')
      : T('Estás viendo otra fase. Toca la que tiene el punto para volver a tu vuelo.', 'You are viewing another phase. Tap the one with the dot to get back to your flight.');
  }
  function pickPhase(i) {
    const live = livePhase(telemetry);
    st.follow = i === live; st.ph = i;
    const p = PHASES[i], a = apOf(p.ap);
    st.ap = tabKeys.includes(a) ? a : 'PLAN'; st.ty = a && a !== 'PLAN' ? p.ty : '';
    paintAll();
  }

  // ── Carpeta ──
  const tabs = h('div', { class: 'cv-tabs' }), chips = h('div', { class: 'cv-chips' }), grid = h('div', { class: 'cv-grid' });
  const list = () => docs.filter((d) => d.ap === st.ap && (!st.ty || d.ty === st.ty));
  function paintTabs() {
    clear(tabs); clear(chips);
    tabKeys.forEach((k) => tabs.append(h('button', { type: 'button', class: k === st.ap ? 'on' : '', onClick: () => { st.ap = k; st.ty = ''; st.follow = false; paintAll(); } }, k === 'PLAN' ? T('Plan', 'Plan') : k)));
    if (st.ap !== 'PLAN') {
      chips.append(h('button', { type: 'button', class: st.ty === '' ? 'on' : '', onClick: () => { st.ty = ''; paintAll(); } }, T('Todas', 'All')));
      TYPES.forEach(([k, es, en]) => chips.append(h('button', { type: 'button', class: st.ty === k ? 'on' : '', onClick: () => { st.ty = k; paintAll(); } }, h('i', { class: `cv-tag t-${k}` }, k), T(es, en))));
    }
  }
  function paintGrid() {
    clear(grid);
    const items = list();
    items.forEach((d) => {
      const open = panes.some((p) => p.doc === d);
      const thumb = h('div', { class: 'cv-th' }, d.thumb || icon(d.ofp ? 'list' : 'chart', 26));
      const card = h('button', { type: 'button', class: `cv-card${open ? ' sel' : ''}`, onClick: () => openDoc(d) }, thumb,
        h('div', { class: 'cv-ct' }, h('i', { class: `cv-tag t-${d.ty}` }, d.ty === 'DOC' ? 'DOC' : d.ty), h('b', {}, d.name), d.sub ? h('small', { class: 'muted' }, d.sub) : null));
      if (d.mine && d.ap !== 'PLAN') {
        const cyc = h('button', { type: 'button', class: 'cv-cyc', title: T('Cambiar el tipo de carta', 'Change chart type'), 'aria-label': T('Cambiar el tipo de carta', 'Change chart type'),
          onClick: (e) => { e.stopPropagation(); const k = TYPES.map((t) => t[0]); d.ty = k[(k.indexOf(d.ty) + 1) % k.length]; paintAll(); } }, d.ty);
        grid.append(h('div', { class: 'cv-wrap' }, card, cyc));
      } else grid.append(card);
    });
    if (!items.length) grid.append(h('div', { class: 'cv-none muted' }, st.ap === 'PLAN'
      ? T('Aquí aparecen tus documentos. Abre un PDF o una imagen.', 'Your flight plan and airline documents go here. You can also open a PDF or an image.')
      : T('No hay cartas de este tipo. Abre un PDF o una imagen: se guarda en este aeropuerto.', 'No charts of this type. Open a PDF or an image and it is saved under this airport.')));
  }

  // ── Mesa de lectura ──
  const picker = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true, onChange: (e) => { [...(e.target.files || [])].forEach(addFile); e.target.value = ''; } });
  async function addFile(file) {
    try {
      const isImg = file.type.startsWith('image/'), isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      if (!isImg && !isPdf) { toast(T('Formato no admitido: usa PDF o imagen (PNG, JPG)', 'Unsupported format: use PDF or image (PNG, JPG)'), 'error'); return; }
      const base = file.name.replace(/\.[a-z0-9]+$/i, '');
      const code = (base.toUpperCase().match(/[A-Z]{4}/g) || []).find((c) => aps.includes(c));
      const ap = code || (st.ap && st.ap !== 'PLAN' ? st.ap : aps[0] || 'PLAN');
      const ty = ap === 'PLAN' ? 'DOC' : typeOfName(base);
      const doc = addDoc({ ap, ty, name: base, sub: isImg ? T('Imagen', 'Image') : 'PDF', mine: true, file, buf: isPdf ? await file.arrayBuffer() : null });
      st.ap = ap; st.ty = ''; st.follow = false;
      paintAll();
      await openDoc(doc);
    } catch (e) { toast(`${T('No se pudo abrir el archivo', 'Could not open the file')}: ${e.message}`, 'error'); }
  }
  async function loadDoc(doc) {
    if (doc.pdfDoc || doc.imgUrl) return;
    if (doc.file && !doc.buf) { doc.imgUrl = URL.createObjectURL(doc.file); return; }
    let buf = doc.buf;
    if (!buf) {
      try {
        const res = await fetch(doc.url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const type = res.headers.get('content-type') || '';
        if (type.startsWith('image/')) { doc.imgUrl = URL.createObjectURL(await res.blob()); return; }
        buf = await res.arrayBuffer();
      } catch {
        toast(T('Ese servidor no permite abrirlo dentro de la EFB; se abre en una pestaña nueva', 'That server does not allow opening it inside the EFB; opening in a new tab'), 'info');
        window.open(doc.url, '_blank', 'noopener'); throw new Error('externo');
      }
    }
    const pdfjs = await loadPdfjs();
    doc.pdfDoc = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
  }
  async function makeThumb(doc) {
    if (doc.thumb) return;
    try {
      if (doc.imgUrl) { doc.thumb = h('img', { src: doc.imgUrl, alt: '' }); }
      else if (doc.pdfDoc) {
        const pg = await doc.pdfDoc.getPage(1), v0 = pg.getViewport({ scale: 1 }), sc = 240 / v0.width, v = pg.getViewport({ scale: sc });
        const c = h('canvas', {}); c.width = Math.floor(v.width); c.height = Math.floor(v.height);
        await pg.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; doc.thumb = c;
      }
      paintGrid();
    } catch { /* sin miniatura */ }
  }
  async function openDoc(doc) {
    const p = panes[st.split ? st.act : 0];
    try { await loadDoc(doc); } catch (e) { if (e.message !== 'externo') toast(`${T('No se pudo abrir', 'Could not open')}: ${e.message}`, 'error'); return; }
    p.doc = doc; p.pdf = doc.pdfDoc || null; p.img = doc.imgUrl || null; p.page = 1; p.fit = true;
    makeThumb(doc); paintGrid(); paintPanes();
  }
  const inkKey = (p) => `${p.doc?.id}:${p.page}`;
  async function renderPane(p) {
    p.cap.textContent = p.doc ? `${p.doc.ap === 'PLAN' ? '' : `${p.doc.ap} · `}${p.doc.name}` : '';
    if (!p.doc) { clear(p.stage); p.stage.append(h('div', { class: 'cv-empty muted' }, T('Toca una carta para abrirla aquí.', 'Tap a chart to open it here.'))); return; }
    const sheet = h('div', { class: 'cv-sheet' });
    let w = 0, hgt = 0;
    try {
      if (p.img) {
        const img = h('img', { src: p.img, alt: p.doc.name, style: { width: p.fit ? '100%' : `${p.zoom * 100}%`, maxWidth: p.fit ? '980px' : 'none' } });
        await img.decode().catch(() => {}); sheet.append(img); clear(p.stage); p.stage.append(sheet); w = img.clientWidth; hgt = img.clientHeight;
      } else {
        const page = await p.pdf.getPage(p.page), base = page.getViewport({ scale: 1 });
        if (p.fit) p.zoom = Math.max(280, p.stage.clientWidth - 28) / base.width;
        const vp = page.getViewport({ scale: p.zoom }), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const canvas = h('canvas', {}); canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = `${Math.floor(vp.width)}px`; canvas.style.height = `${Math.floor(vp.height)}px`;
        if (p.task) { try { p.task.cancel(); } catch { /* ya terminado */ } }
        p.task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
        await p.task.promise; sheet.append(canvas); clear(p.stage); p.stage.append(sheet); w = Math.floor(vp.width); hgt = Math.floor(vp.height);
      }
    } catch (e) {
      if (e?.name === 'RenderingCancelledException') return;
      clear(p.stage); p.stage.append(h('div', { class: 'cv-empty muted' }, `${T('No se pudo mostrar el documento', 'Could not show the document')}: ${e.message}`)); return;
    }
    // Capa del lápiz: los trazos se guardan en proporción a la página, así sobreviven al zoom.
    const ov = h('canvas', { class: 'cv-ink' }); ov.width = w; ov.height = hgt; ov.style.width = `${w}px`; ov.style.height = `${hgt}px`; sheet.append(ov);
    const ctx2 = ov.getContext('2d');
    const draw = () => {
      ctx2.clearRect(0, 0, w, hgt); ctx2.strokeStyle = '#e0362c'; ctx2.lineWidth = 2.2; ctx2.lineCap = 'round'; ctx2.lineJoin = 'round';
      for (const path of p.ink.get(inkKey(p)) || []) { ctx2.beginPath(); path.forEach(([x, y], i) => (i ? ctx2.lineTo(x * w, y * hgt) : ctx2.moveTo(x * w, y * hgt))); ctx2.stroke(); }
    };
    draw();
    let cur = null;
    const pt = (e) => { const r = ov.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    ov.addEventListener('pointerdown', (e) => { if (!st.pen) return; cur = [pt(e)]; const k = inkKey(p); p.ink.set(k, [...(p.ink.get(k) || []), cur]); ov.setPointerCapture(e.pointerId); draw(); });
    ov.addEventListener('pointermove', (e) => { if (cur) { cur.push(pt(e)); draw(); } });
    const end = () => { cur = null; };
    ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end);
    p.draw = draw;
    p.pages = p.pdf ? p.pdf.numPages : 1;
    pageLbl.textContent = p.pdf ? `${p.page} / ${p.pdf.numPages}` : '';
  }
  const act = () => panes[st.split ? st.act : 0];
  const bar = (label, fn, extra = {}) => h('button', { type: 'button', class: 'btn small', onClick: fn, ...extra }, label);
  const pageLbl = h('span', { class: 'muted cv-pl' }, '');
  const bSplit = bar(T('Dividir', 'Split'), () => { st.split = !st.split; if (st.split && !panes[1].doc) { const o = docs.find((d) => d !== panes[0].doc && (d.pdfDoc || d.imgUrl)); if (o) { st.act = 1; openDoc(o); } } if (!st.split) st.act = 0; paintPanes(); });
  const bNight = bar(T('Noche', 'Night'), () => { st.night = !st.night; paintPanes(); });
  const bPen = bar(T('Lápiz', 'Pen'), () => { st.pen = !st.pen; paintPanes(); });
  const bClr = bar(T('Borrar', 'Erase'), () => { const p = act(); if (p.doc) { p.ink.delete(inkKey(p)); p.draw?.(); } });
  const zoom = (d) => { const p = act(); if (!p.doc) return; p.fit = false; p.zoom = Math.max(0.3, Math.min(5, (p.zoom || 1) + d)); renderPane(p); };
  const go = (d) => { const p = act(); if (!p.pdf) return; p.page = Math.max(1, Math.min(p.pdf.numPages, p.page + d)); renderPane(p); p.stage.scrollTop = 0; };
  const toolbar = h('div', { class: 'viewer-bar cv-bar' }, h('b', { class: 'cv-title' }, ''),
    h('button', { type: 'button', class: 'btn icon small', 'aria-label': T('Alejar', 'Zoom out'), title: T('Alejar', 'Zoom out'), onClick: () => zoom(-0.2) }, icon('minus', 18)),
    h('button', { type: 'button', class: 'btn icon small', 'aria-label': T('Acercar', 'Zoom in'), title: T('Acercar', 'Zoom in'), onClick: () => zoom(0.2) }, icon('plus', 18)),
    bar(T('Ajustar', 'Fit'), () => { const p = act(); p.fit = true; renderPane(p); }),
    bar('‹', () => go(-1), { 'aria-label': T('Página anterior', 'Previous page') }), pageLbl, bar('›', () => go(1), { 'aria-label': T('Página siguiente', 'Next page') }),
    h('span', { class: 'cv-sp' }), bSplit, bNight, bPen, bClr);
  const panesEl = h('div', { class: 'cv-panes' }, panes[0].el, panes[1].el);
  function markAct() {
    panes.forEach((p, i) => p.el.classList.toggle('act', st.split && st.act === i));
    toolbar.querySelector('.cv-title').textContent = act().doc ? act().doc.name : '';
    pageLbl.textContent = act().pdf ? `${act().page} / ${act().pdf.numPages}` : '';
  }
  function paintPanes() {
    panesEl.classList.toggle('two', st.split);
    panes[1].el.hidden = !st.split;
    panes.forEach((p, i) => { p.stage.classList.toggle('invert', st.night); p.el.classList.toggle('act', st.split && st.act === i); });
    panesEl.classList.toggle('pen', st.pen);
    bSplit.setAttribute('aria-pressed', String(st.split)); bNight.setAttribute('aria-pressed', String(st.night)); bPen.setAttribute('aria-pressed', String(st.pen));
    toolbar.querySelector('.cv-title').textContent = act().doc ? act().doc.name : '';
    (st.split ? panes : [panes[0]]).forEach(renderPane);
    paintGrid();
  }
  function paintAll() { paintRib(); paintTabs(); paintGrid(); }

  const linkItem = (label, href) => h('a', { class: 'side-item', href, target: '_blank', rel: 'noopener noreferrer' }, h('span', {}, label), icon('external', 18));
  const more = h('div', { class: 'cv-more' },
    bar(T('Abrir PDF o imagen…', 'Open PDF or image…'), () => picker.click(), { class: 'btn small primary' }), picker,
    linkItem('Navigraph Charts', NAVIGRAPH_URL),
    aps.map((i) => linkItem(`ChartFox · ${i}`, `https://chartfox.org/${i}`)),
    h('p', { class: 'muted cv-note' }, T('Los sitios de cartas se abren en una pestaña nueva. Para tenerlas aquí, descarga el PDF y ábrelo con el botón de arriba.', 'Chart sites open in a new tab. To keep them here, download the PDF and open it with the button above.')));
  const side = h('aside', { class: 'cv-side', 'aria-label': T('Carpeta de cartas', 'Chart binder') }, tabs, chips, grid, more);
  const viewer = h('div', { class: 'viewer' }, toolbar, panesEl);

  root.append(h('div', { class: 'view full cv' }, h('div', { class: 'cv-top' }, rib, hint), h('div', { class: 'cv-main' }, side, viewer)));

  // Primera pantalla: la fase actual (o el parking). Si hay algo que abrir, se abre solo.
  const p0 = PHASES[st.ph], a0 = apOf(p0.ap);
  st.ap = tabKeys.includes(a0) ? a0 : tabKeys[0]; st.ty = a0 && a0 !== 'PLAN' ? p0.ty : '';
  paintAll(); paintPanes();
  
  // La cinta sigue al avión mientras no hayas tocado otra fase.
  const unsub = telemetry.subscribe(() => {
    const live = livePhase(telemetry);
    if (st.follow && live !== st.ph) pickPhase(live); else paintRib();
  });
  panes.forEach((p) => p.stage.addEventListener('dragover', (e) => e.preventDefault()));
  panes.forEach((p) => p.stage.addEventListener('drop', (e) => { e.preventDefault(); [...(e.dataTransfer?.files || [])].forEach(addFile); }));
  const onResize = () => panes.forEach((p) => { if (p.fit && p.doc) renderPane(p); });
  window.addEventListener('resize', onResize);
  return () => {
    unsub(); window.removeEventListener('resize', onResize);
    docs.forEach((d) => { if (d.imgUrl) URL.revokeObjectURL(d.imgUrl); try { d.pdfDoc?.destroy(); } catch { /* nada */ } });
    panes.forEach((p) => { try { p.task?.cancel(); } catch { /* nada */ } });
  };
}
