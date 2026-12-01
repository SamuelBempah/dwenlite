// Reading uploaded files into text, so the notes and the Teacher never get an empty source.
// PDFs: the text layer first; a scanned PDF (pages that are pictures) is read page by page with OCR, then with the image model if OCR is too weak.
// Pictures: resized first (big phone photos fail to upload), then the existing reader, then the image model, then OCR on this device.
import { imageToText } from './homeClient';

const EMPTY = /^no text found/i;
const MAX_OCR_PAGES = 40;

export const needText = (text, name = 'the file') => {
  const t = String(text || '').trim();
  if (!t || EMPTY.test(t)) throw new Error(`Could not read any text in ${name}. If it is a scan or a photo, make sure the pages are sharp and upright, then try again.`);
  return t;
};

const toBlob = (canvas, type = 'image/jpeg', q = 0.85) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process the page.'))), type, q));

// shrink a big photo so it uploads and reads reliably
export async function shrinkImage(file, maxDim = 2000) {
  if (!file || !String(file.type || '').startsWith('image/') || file.size < 600 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
    if (scale >= 1 && file.size < 4 * 1024 * 1024) return file;
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await toBlob(c);
    return new File([blob], String(file.name || 'image').replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch { return file; }
}

async function ocrWorker() {
  const { createWorker } = await import('tesseract.js');
  return createWorker('eng');
}

export async function ocrBlobs(blobs, onProgress) {
  const worker = await ocrWorker();
  const out = [];
  try {
    for (let i = 0; i < blobs.length; i++) {
      if (onProgress) onProgress(i + 1, blobs.length);
      const { data } = await worker.recognize(blobs[i]);
      out.push({ text: (data.text || '').trim(), confidence: data.confidence || 0 });
    }
  } finally { try { await worker.terminate(); } catch { /* done */ } }
  return out;
}

const usable = (r) => r && r.text.replace(/\s/g, '').length >= 25 && r.confidence >= 35;

// ---------------------------------------------------------------- PDF
export async function readPdf(file, onStatus = () => {}) {
  const lib = window.pdfjsLib;
  if (!lib) throw new Error('The PDF reader did not load. Refresh the page and try again.');
  let pdf;
  try { pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise; }
  catch (e) { throw new Error(/password/i.test(e.message || '') ? 'This PDF is password protected. Remove the password and try again.' : `Could not open ${file.name || 'the PDF'}: ${e.message}`); }
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const tc = await page.getTextContent();
    pages.push((tc.items || []).map((it) => it.str).join(' ').replace(/\s+/g, ' ').trim());
  }
  const chars = pages.reduce((a, t) => a + t.length, 0);
  if (chars >= 30 * pdf.numPages || (chars >= 200 && pages.filter((t) => t.length > 30).length >= pdf.numPages * 0.6)) return pages.join('\n\n');

  // scanned or picture-only pages: read them as pictures
  const total = Math.min(pdf.numPages, MAX_OCR_PAGES);
  const blobs = [];
  for (let n = 1; n <= total; n++) {
    onStatus(`Preparing page ${n} of ${total}...`);
    const page = await pdf.getPage(n);
    const vp0 = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(2.5, 1800 / Math.max(vp0.width, vp0.height)) });
    const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    blobs.push(await toBlob(c));
  }
  let results = [];
  try { results = await ocrBlobs(blobs, (i, t) => onStatus(`Reading scanned page ${i} of ${t}...`)); } catch { results = blobs.map(() => ({ text: '', confidence: 0 })); }
  const parts = [];
  for (let i = 0; i < results.length; i++) {
    let text = results[i].text;
    if (!usable(results[i])) { // OCR could not read it (handwriting, a photo, a diagram): ask the image model
      try { onStatus(`Looking at page ${i + 1} more closely...`); const r = await imageToText(new File([blobs[i]], `page-${i + 1}.jpg`, { type: 'image/jpeg' }), { mode: 'ocr' }); if (r && r.text && r.text.trim().length > text.length) text = r.text.trim(); } catch { /* keep what OCR found */ }
    }
    if (text) parts.push(text);
  }
  const all = parts.join('\n\n');
  if (!all.trim()) throw new Error(`${file.name || 'The PDF'} looks like a scan and no text could be read from it. Try a sharper copy, or upload the pages as photos.`);
  if (pdf.numPages > total) return `${all}\n\n(Only the first ${total} pages of ${pdf.numPages} were read.)`;
  return all;
}

// ---------------------------------------------------------------- pictures
// readOld is the page's existing reader (it sends the pictures to the image service); it stays the first choice.
export async function readImageBatch(files, readOld, onStatus = () => {}) {
  const list = await Promise.all(Array.from(files || []).map((f) => shrinkImage(f)));
  let text = '';
  if (readOld) { try { text = String(await readOld(list) || '').trim(); } catch { text = ''; } }
  if (text && !EMPTY.test(text) && text.length >= 20) return text;

  const parts = [];
  for (let i = 0; i < list.length; i++) {
    onStatus(`Reading picture ${i + 1} of ${list.length}...`);
    let t = '';
    try { const r = await imageToText(list[i], { mode: 'ocr' }); t = String(r && r.text || '').trim(); } catch { t = ''; }
    if (!t || EMPTY.test(t) || /^\(No readable text/i.test(t)) {
      try { const [o] = await ocrBlobs([list[i]]); if (o && o.text) t = o.text; } catch { /* nothing more to try */ }
    }
    if (t) parts.push(list.length > 1 ? `Picture ${i + 1}:\n${t}` : t);
  }
  const all = parts.join('\n\n');
  if (!all.trim()) throw new Error('Could not read any text in the picture(s). Try a sharper photo with good light, held straight.');
  return all;
}
