// Aspecto de cada país en las páginas del pasaporte de la VA: colores y banderas sencillas, y el nombre oficial.
// Es un adorno de fantasía de Virtual Air Europa: no se copian escudos ni documentos oficiales.
const f = (body) => `<svg viewBox="0 0 150 100" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
const R = (x, y, w, h2, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h2}" fill="${c}"/>`;
const hz = (cols, ws) => { let y = 0; const t = ws.reduce((a, b) => a + b, 0); return cols.map((c, i) => { const h2 = (100 * ws[i]) / t, o = R(0, y, 150, h2 + 0.3, c); y += h2; return o; }).join(''); };
const vt = (cols) => cols.map((c, i) => R((150 / cols.length) * i, 0, 150 / cols.length + 0.3, 100, c)).join('');
const stars = (n, cx, cy, r, c) => Array.from({ length: n }, (_, i) => { const a = Math.PI + (Math.PI * (i + 0.5)) / n; return `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy - r * Math.sin(a) * -1).toFixed(1)}" r="2.2" fill="${c}"/>`; }).join('');
const FLAGS = {
  ES: f(hz(['#aa151b', '#f1bf00', '#aa151b'], [1, 2, 1])),
  AR: f(hz(['#74acdf', '#fff', '#74acdf'], [1, 1, 1]) + '<circle cx="75" cy="50" r="8" fill="#f6b40e"/>'),
  MX: f(vt(['#006847', '#fff', '#ce1126'])),
  CO: f(hz(['#fcd116', '#003893', '#ce1126'], [2, 1, 1])),
  EC: f(hz(['#ffdd00', '#034ea2', '#ed1c24'], [2, 1, 1])),
  CL: f(R(0, 0, 150, 50, '#fff') + R(0, 50, 150, 50, '#d52b1e') + R(0, 0, 50, 50, '#0039a6') + '<text x="25" y="38" font-size="30" fill="#fff" text-anchor="middle">★</text>'),
  PE: f(vt(['#d91023', '#fff', '#d91023'])),
  VE: f(hz(['#ffcc00', '#00247d', '#cf142b'], [1, 1, 1]) + stars(8, 75, 56, 24, '#fff')),
  BO: f(hz(['#d52b1e', '#f9e300', '#007934'], [1, 1, 1])),
  PY: f(hz(['#d52b1e', '#fff', '#0038a8'], [1, 1, 1])),
  UY: f(Array.from({ length: 9 }, (_, i) => R(0, (100 / 9) * i, 150, 100 / 9 + 0.3, i % 2 ? '#0038a8' : '#fff')).join('') + R(0, 0, 60, 55.6, '#fff') + '<circle cx="30" cy="27" r="11" fill="#fcd116"/>'),
  CR: f(hz(['#002b7f', '#fff', '#ce1126', '#fff', '#002b7f'], [1, 1, 2, 1, 1])),
  CU: f(Array.from({ length: 5 }, (_, i) => R(0, 20 * i, 150, 20.3, i % 2 ? '#fff' : '#002a8f')).join('') + '<polygon points="0,0 65,50 0,100" fill="#cf142b"/><text x="20" y="58" font-size="30" fill="#fff" text-anchor="middle">★</text>'),
  DO: f(R(0, 0, 150, 100, '#fff') + R(0, 0, 64, 42, '#002d62') + R(86, 0, 64, 42, '#ce1126') + R(0, 58, 64, 42, '#ce1126') + R(86, 58, 64, 42, '#002d62')),
  PT: f(R(0, 0, 150, 100, '#d6202e') + R(0, 0, 60, 100, '#046a38')),
  FR: f(vt(['#0055a4', '#fff', '#ef4135'])),
  DE: f(hz(['#111', '#dd0000', '#ffce00'], [1, 1, 1])),
  IT: f(vt(['#009246', '#fff', '#ce2b37'])),
  IS: f(R(0, 0, 150, 100, '#02529c') + R(40, 0, 22, 100, '#fff') + R(0, 39, 150, 22, '#fff') + R(45, 0, 12, 100, '#dc1e35') + R(0, 44, 150, 12, '#dc1e35')),
  GB: f(R(0, 0, 150, 100, '#012169') + '<path d="M0 0L150 100M150 0L0 100" stroke="#fff" stroke-width="18"/><path d="M0 0L150 100M150 0L0 100" stroke="#c8102e" stroke-width="7"/>'
    + R(60, 0, 30, 100, '#fff') + R(0, 35, 150, 30, '#fff') + R(65, 0, 20, 100, '#c8102e') + R(0, 40, 150, 20, '#c8102e')),
};
const th = (flag, paper, ink, tx, band, es, en) => ({ flag: FLAGS[flag], paper, ink, tx, band, es, en });
const bands = {
  ES: 'linear-gradient(#aa151b 0 30%, #f1bf00 30% 70%, #aa151b 70%)',
  AR: 'linear-gradient(#74acdf 0 33%, #fff 33% 66%, #74acdf 66%)',
  MX: 'linear-gradient(90deg, #006847 0 33%, #fff 33% 66%, #ce1126 66%)',
  CO: 'linear-gradient(#fcd116 0 50%, #003893 50% 75%, #ce1126 75%)',
  EC: 'linear-gradient(#ffdd00 0 50%, #034ea2 50% 75%, #ed1c24 75%)',
  CL: 'linear-gradient(#0039a6 0 50%, #d52b1e 50%)',
  PE: 'linear-gradient(90deg, #d91023 0 33%, #fff 33% 66%, #d91023 66%)',
  VE: 'linear-gradient(#ffcc00 0 33%, #00247d 33% 66%, #cf142b 66%)',
  BO: 'linear-gradient(#d52b1e 0 33%, #f9e300 33% 66%, #007934 66%)',
  PY: 'linear-gradient(#d52b1e 0 33%, #fff 33% 66%, #0038a8 66%)',
  UY: 'linear-gradient(#fff 0 33%, #0038a8 33% 66%, #fcd116 66%)',
  CR: 'linear-gradient(#002b7f 0 25%, #ce1126 25% 75%, #002b7f 75%)',
  CU: 'linear-gradient(#002a8f 0 33%, #fff 33% 66%, #cf142b 66%)',
  DO: 'linear-gradient(90deg, #002d62 0 50%, #ce1126 50%)',
  PT: 'linear-gradient(90deg, #046a38 0 40%, #d6202e 40%)',
  FR: 'linear-gradient(90deg, #0055a4 0 33%, #fff 33% 66%, #ef4135 66%)',
  DE: 'linear-gradient(#111 0 33%, #dd0000 33% 66%, #ffce00 66%)',
  IT: 'linear-gradient(90deg, #009246 0 33%, #fff 33% 66%, #ce2b37 66%)',
  IS: 'linear-gradient(#02529c 0 30%, #fff 30% 70%, #dc1e35 70%)',
  GB: 'linear-gradient(#012169 0 33%, #fff 33% 66%, #c8102e 66%)',
};
export const THEMES = {
  ES: th('ES', '#fbf1e0', '#aa151b', '#4a1010', bands.ES, 'Reino de España', 'Kingdom of Spain'),
  AR: th('AR', '#eef4f9', '#2c6fa6', '#16324a', bands.AR, 'República Argentina', 'Argentine Republic'),
  MX: th('MX', '#eef5ea', '#006847', '#16301f', bands.MX, 'Estados Unidos Mexicanos', 'United Mexican States'),
  CO: th('CO', '#fbf4dc', '#003893', '#1a2a52', bands.CO, 'República de Colombia', 'Republic of Colombia'),
  EC: th('EC', '#fbf4dc', '#034ea2', '#1a2a52', bands.EC, 'República del Ecuador', 'Republic of Ecuador'),
  CL: th('CL', '#f5f1ee', '#d52b1e', '#3a1511', bands.CL, 'República de Chile', 'Republic of Chile'),
  PE: th('PE', '#f9efee', '#d91023', '#40161a', bands.PE, 'República del Perú', 'Republic of Peru'),
  VE: th('VE', '#fbf4dc', '#00247d', '#1a2a52', bands.VE, 'República Bolivariana de Venezuela', 'Bolivarian Republic of Venezuela'),
  BO: th('BO', '#f6f2dc', '#007934', '#1e3a22', bands.BO, 'Estado Plurinacional de Bolivia', 'Plurinational State of Bolivia'),
  PY: th('PY', '#f5f1ee', '#0038a8', '#1a2a52', bands.PY, 'República del Paraguay', 'Republic of Paraguay'),
  UY: th('UY', '#eef2f8', '#0038a8', '#1a2a52', bands.UY, 'República Oriental del Uruguay', 'Oriental Republic of Uruguay'),
  CR: th('CR', '#f1f1f6', '#002b7f', '#1a2a52', bands.CR, 'República de Costa Rica', 'Republic of Costa Rica'),
  CU: th('CU', '#f1f1f6', '#002a8f', '#1a2a52', bands.CU, 'República de Cuba', 'Republic of Cuba'),
  DO: th('DO', '#f1f1f6', '#002d62', '#1a2a52', bands.DO, 'República Dominicana', 'Dominican Republic'),
  PT: th('PT', '#eef5e8', '#046a38', '#173d24', bands.PT, 'República Portuguesa', 'Portuguese Republic'),
  FR: th('FR', '#f1f3f8', '#0055a4', '#1a2a52', bands.FR, 'República Francesa', 'French Republic'),
  DE: th('DE', '#f3f0ea', '#b30000', '#222', bands.DE, 'República Federal de Alemania', 'Federal Republic of Germany'),
  IT: th('IT', '#f2f4ec', '#ce2b37', '#3b1a1d', bands.IT, 'República Italiana', 'Italian Republic'),
  IS: th('IS', '#eaf1f8', '#02529c', '#0d2a4a', bands.IS, 'Islandia', 'Iceland'),
  GB: th('GB', '#f1f1f6', '#012169', '#1a2a52', bands.GB, 'Reino Unido de Gran Bretaña e Irlanda del Norte', 'United Kingdom of Great Britain and Northern Ireland'),
};
/** Tema del país; los que no tienen uno propio usan el papel dorado de siempre y sin bandera. */
export const themeOf = (code) => THEMES[code] || null;
