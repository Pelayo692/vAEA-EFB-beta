// Encuadre de la foto de fondo: se mueve y se acerca dentro de un marco con la forma de esta pantalla.
// Devuelve un archivo con solo lo que queda dentro del marco, o null si se cancela.
import { h, toast } from './util.js';
import { lang } from './i18n.js';

const T = (es, en) => (lang === 'en' ? en : es);

export function cropImage(file) {
  return new Promise((resolve) => {
    if (!file || !/^image\//.test(file.type)) { toast(T('Elige un archivo de imagen (JPG, PNG o WebP).', 'Choose an image file (JPG, PNG or WebP).'), 'error'); resolve(null); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); toast(T('No se pudo leer esa imagen.', 'Could not read that image.'), 'error'); resolve(null); };
    img.onload = () => {
      const nw = img.naturalWidth, nh = img.naturalHeight;
      const aspect = Math.min(2.2, Math.max(0.5, innerWidth / Math.max(1, innerHeight)));
      const fw = Math.min(innerWidth * 0.88, 720, (innerHeight * 0.55) * aspect), fh = fw / aspect;
      let min = Math.max(fw / nw, fh / nh), s = min, tx = (fw - nw * s) / 2, ty = (fh - nh * s) / 2;
      const view = h('img', { class: 'crop-img', src: url, alt: '', draggable: 'false' });
      view.style.width = `${nw}px`; view.style.height = `${nh}px`;
      const frame = h('div', { class: 'crop-frame', style: { width: `${fw}px`, height: `${fh}px` } }, view);
      const zoom = h('input', { type: 'range', class: 'crop-zoom', min: '1', max: '4', step: '0.01', value: '1', 'aria-label': 'Zoom' });
      const clamp = () => { tx = Math.min(0, Math.max(fw - nw * s, tx)); ty = Math.min(0, Math.max(fh - nh * s, ty)); };
      const paint = () => { clamp(); view.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`; };
      const setScale = (ns, cx = fw / 2, cy = fh / 2) => {
        ns = Math.min(min * 4, Math.max(min, ns));
        const k = ns / s; tx = cx - (cx - tx) * k; ty = cy - (cy - ty) * k; s = ns;
        zoom.value = String(s / min); paint();
      };
      paint();
      const ptrs = new Map(); let last = null;
      frame.addEventListener('pointerdown', (e) => { frame.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); last = null; });
      frame.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
        if (ptrs.size === 1) { tx += e.clientX - prev[0]; ty += e.clientY - prev[1]; paint(); return; }
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (last) { const r = frame.getBoundingClientRect(); setScale(s * (d / last), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); }
        last = d;
      });
      const end = (e) => { ptrs.delete(e.pointerId); last = null; };
      frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
      frame.addEventListener('wheel', (e) => { e.preventDefault(); const r = frame.getBoundingClientRect(); setScale(s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
      zoom.addEventListener('input', () => setScale(min * Number(zoom.value)));

      const close = (val) => { removeEventListener('keydown', key); ov.remove(); URL.revokeObjectURL(url); resolve(val); };
      const use = () => {
        const sw = Math.min(1920, Math.round(fw / s)), sh = Math.round(sw / aspect);
        const c = document.createElement('canvas'); c.width = sw; c.height = sh;
        c.getContext('2d').drawImage(img, -tx / s, -ty / s, fw / s, fh / s, 0, 0, sw, sh);
        c.toBlob((b) => close(b ? new File([b], 'fondo.jpg', { type: 'image/jpeg' }) : null), 'image/jpeg', 0.9);
      };
      const key = (e) => { if (e.key === 'Escape') close(null); };
      addEventListener('keydown', key);
      const ov = h('div', { class: 'crop-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('Encuadrar la foto', 'Frame the photo') },
        h('div', { class: 'crop-box' },
          h('h2', {}, T('Encuadra tu foto', 'Frame your photo')),
          h('p', { class: 'muted' }, T('Arrastra para moverla y usa el zoom para acercarla. Lo que ves dentro del marco es lo que saldrá de fondo.', 'Drag to move it and zoom to get closer. What you see inside the frame is what the background will show.')),
          frame, h('div', { class: 'crop-zr' }, h('span', {}, '−'), zoom, h('span', {}, '+')),
          h('div', { class: 'row', style: { justifyContent: 'flex-end' } },
            h('button', { class: 'btn', type: 'button', onClick: () => close(null) }, T('Cancelar', 'Cancel')),
            h('button', { class: 'btn primary', type: 'button', onClick: use }, T('Usar esta foto', 'Use this photo')))));
      document.body.append(ov);
    };
    img.src = url;
  });
}
