// Tonos de aviso: uno suave (información), doble (atención) y triple (actúa ya). Apagados por defecto: se activan en Ajustes.
import { store } from './store.js';

let ac = null;
const PATTERN = { info: [[660, 0]], warn: [[660, 0], [880, 0.2]], stop: [[880, 0], [880, 0.14], [880, 0.28]] };

/** Suena el tono del nivel. `force` lo toca aunque estén apagados (botones de prueba). */
export function alertTone(level, force = false) {
  if (!force && (!store.get().settings.alertSounds || level === 'info')) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    for (const [freq, at] of PATTERN[level] || PATTERN.info) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.frequency.value = freq; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + (level === 'stop' ? 0.1 : 0.16));
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + 0.18);
    }
  } catch { /* sin audio */ }
}
