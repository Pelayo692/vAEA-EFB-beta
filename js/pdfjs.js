// Carga perezosa de pdf.js (copia local en vendor/pdfjs-legacy: versión para navegadores antiguos, como el de X-Plane). La usan Cartas y OFP.
let pdfjsP = null;
export function loadPdfjs() {
  if (!pdfjsP) {
    pdfjsP = import('../vendor/pdfjs-legacy/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs-legacy/worker.mjs', import.meta.url).href;
      return m;
    });
  }
  return pdfjsP;
}
