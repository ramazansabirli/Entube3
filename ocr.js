// Yalnız GitHub sürümünde kullanılır: basılı metni tarayıcıda, cihazdan çıkarmadan okur (Tesseract.js 5.1.1).
const CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/';
let worker = null, report = () => {};

export async function ocr(canvas, onP, signal) {
  report = onP;
  if (!worker) {
    const m = await import(CDN + 'tesseract.esm.min.js');
    const T = m.default ?? m;
    worker = await T.createWorker(['tur', 'eng'], 1, {
      workerPath: CDN + 'worker.min.js',
      logger: (x) => report(x.status === 'recognizing text' ? 0.15 + 0.85 * x.progress : 0.1),
    });
  }
  const stop = () => { worker?.terminate(); worker = null; };
  signal?.addEventListener('abort', stop, { once: true });
  try {
    const { data } = await worker.recognize(canvas);
    return tamir(data.text);
  } catch (e) {
    if (signal?.aborted) throw { code: 'cancelled' };
    throw e;
  } finally {
    signal?.removeEventListener('abort', stop);
  }
}
// Sık OCR karışıklıkları: O/0, l/1, birim ve sembol adları
export function tamir(t) {
  return String(t)
    .replace(/\bp\s?C\s?[O0Q]\s?[2z]\b/gi, 'pCO2')
    .replace(/\bp\s?[O0Q]\s?[2z]\b/gi, 'pO2')
    .replace(/\bH\s?C\s?[O0Q]\s?[3z]\b/gi, 'HCO3')
    .replace(/\bSp\s?[O0Q]\s?[2z]\b/gi, 'SpO2')
    .replace(/\bs[O0Q]\s?[2z]\b/g, 'sO2')
    .replace(/\bFi\s?[O0Q]\s?[2z]\b/gi, 'FiO2')
    .replace(/\b[I1|]t(?=\s*\/\s*d[ak])/g, 'lt')
    .replace(/\b0\s?2(?=\s*(?:alt|ile|al[ıi]|ver|desteğ|teda))/g, 'O2')
    .replace(/\bNa[t*](?=\s*[:=]?\s*\d)/g, 'Na+')
    .replace(/\bK[t*](?=\s*[:=]?\s*\d)/g, 'K+')
    .replace(/(\d)[oO](?=\d|\b)/g, '$10')
    .replace(/(?<=\d[.,]?)[lI|](?=\d)/g, '1');
}
