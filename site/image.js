// Pictures: the browser's own decoders where they exist, WebAssembly for the rest.
import { callWorker } from '/worker-call.js';
import { convertMedia } from '/av.js';

const QUALITY = { small: 60, balanced: 82, high: 94 };
const AVIF_QUALITY = { small: 40, balanced: 58, high: 75 };
const VIA_FFMPEG = ['psd', 'tga', 'jp2', 'pcx', 'ppm', 'qoi'];

export function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export const canvasBlob = (canvas, type, quality) => new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('This picture is larger than this browser can draw. Choose a smaller size, or use a computer.')), type, quality));

function fromPixels({ data, width, height }) {
  const c = newCanvas(width, height);
  c.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  return c;
}
async function viaImg(blob) {
  const url = URL.createObjectURL(blob), img = new Image();
  try { img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
}
async function decodeSvg(file, longest) {
  const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml'), svg = doc.documentElement;
  if (doc.querySelector('parsererror') || svg.localName !== 'svg') throw new Error('This SVG has a mistake in it and cannot be drawn.');
  const box = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  const px = a => { const v = svg.getAttribute(a) || ''; return /^[\d.]+(px)?$/.test(v) ? parseFloat(v) : 0; };
  let w = px('width') || box[2] || 300, h = px('height') || box[3] || 150;
  if (box.length !== 4) svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  // A drawing has no pixels of its own, so small ones are drawn large enough to be useful.
  const scale = (longest || Math.max(1024, w, h)) / Math.max(w, h);
  w = Math.max(1, Math.round(w * scale)); h = Math.max(1, Math.round(h * scale));
  svg.setAttribute('width', w); svg.setAttribute('height', h);
  const c = newCanvas(w, h);
  c.getContext('2d').drawImage(await viaImg(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' })), 0, 0, w, h);
  return c;
}
/** Keep only the largest picture of an icon file; browsers disagree about which one they show. */
async function largestIcon(file) {
  const b = new Uint8Array(await file.arrayBuffer()), v = new DataView(b.buffer), n = v.getUint16(4, true);
  let best = 6, size = -1;
  for (let i = 0; i < n; i++) { const o = 6 + i * 16, s = (b[o] || 256) * 1000 + v.getUint16(o + 6, true); if (s > size) { size = s; best = o; } }
  const len = v.getUint32(best + 8, true), off = v.getUint32(best + 12, true), body = b.slice(off, off + len);
  if (body[0] === 0x89) return new Blob([body], { type: 'image/png' });
  const out = new Uint8Array(22 + len), w = new DataView(out.buffer);
  w.setUint16(2, 1, true); w.setUint16(4, 1, true); out.set(b.subarray(best, best + 12), 6); w.setUint32(18, 22, true); out.set(body, 22);
  return new Blob([out], { type: 'image/x-icon' });
}

/** Decode to one drawable per page. */
async function decode(file, from, opts, ctx) {
  if (from === 'svg') return [await decodeSvg(file, opts.longest)];
  if (from === 'tiff') return (await callWorker('tiff', [file], ctx.signal)).map(fromPixels);
  if (VIA_FFMPEG.includes(from)) file = (await convertMedia(file, from, 'png', opts, ctx)).blob;
  if (from === 'ico') file = await largestIcon(file);
  try { return [await createImageBitmap(file)]; } catch { /* e.g. HEIC outside Safari */ }
  if (from === 'heic') { ctx.onStage?.('Reading the iPhone picture'); return (await callWorker('heic', [file], ctx.signal)).map(fromPixels); }
  if (from === 'avif') { ctx.onStage?.('Reading the AVIF picture'); return [await createImageBitmap((await convertMedia(file, 'avif', 'png', opts, ctx)).blob)]; }
  try { return [await viaImg(file)]; } catch { throw new Error('The picture could not be read. It may be damaged.'); }
}
function fitted(src, longest, background) {
  const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, k = longest ? Math.min(1, longest / Math.max(w, h)) : 1;
  if (w * h > 120e6) throw new Error(`This picture is ${w} by ${h} pixels. The most this site takes is 120 million pixels.`);
  const c = newCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = c.getContext('2d', { willReadFrequently: true });
  if (background) { g.fillStyle = background; g.fillRect(0, 0, c.width, c.height); }
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  src.close?.();
  return c;
}
const pixels = c => { const { data, width, height } = c.getContext('2d').getImageData(0, 0, c.width, c.height); return { data, width, height }; };

function encodeBmp({ data, width, height }) {
  const stride = (width * 3 + 3) & ~3, out = new Uint8Array(54 + stride * height), v = new DataView(out.buffer);
  out[0] = 66; out[1] = 77; v.setUint32(2, out.length, true); v.setUint32(10, 54, true); v.setUint32(14, 40, true); v.setInt32(18, width, true); v.setInt32(22, height, true);
  v.setUint16(26, 1, true); v.setUint16(28, 24, true); v.setUint32(34, stride * height, true); v.setInt32(38, 3780, true); v.setInt32(42, 3780, true);
  for (let y = 0; y < height; y++) for (let x = 0, o = 54 + (height - 1 - y) * stride, i = y * width * 4; x < width; x++, i += 4, o += 3) { out[o] = data[i + 2]; out[o + 1] = data[i + 1]; out[o + 2] = data[i]; }
  return new Blob([out], { type: 'image/bmp' });
}
async function encodeIco(src) {
  const sizes = [16, 32, 48, 256], images = [];
  for (const s of sizes) {
    const c = newCanvas(s, s), g = c.getContext('2d'), k = Math.min(s / src.width, s / src.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, (s - src.width * k) / 2, (s - src.height * k) / 2, src.width * k, src.height * k);
    images.push(new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer()));
  }
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length));
  head.setUint16(2, 1, true); head.setUint16(4, sizes.length, true);
  let at = head.byteLength;
  sizes.forEach((s, i) => { const o = 6 + i * 16; head.setUint8(o, s % 256); head.setUint8(o + 1, s % 256); head.setUint16(o + 4, 1, true); head.setUint16(o + 6, 32, true); head.setUint32(o + 8, images[i].length, true); head.setUint32(o + 12, at, true); at += images[i].length; });
  return new Blob([head.buffer, ...images], { type: 'image/x-icon' });
}

async function encode(src, to, { quality = 'balanced', longest }, signal) {
  const q = QUALITY[quality];
  const c = fitted(src, longest, ['jpg', 'bmp'].includes(to) ? '#fff' : '');
  if (to === 'jpg') return canvasBlob(c, 'image/jpeg', q / 100);
  if (to === 'png') return canvasBlob(c, 'image/png');
  if (to === 'bmp') return encodeBmp(pixels(c));
  if (to === 'ico') return encodeIco(c);
  if (to === 'tiff') return callWorker('encodeTiff', [pixels(c)], signal);
  if (to === 'webp') { const b = await canvasBlob(c, 'image/webp', q / 100); if (b.type === 'image/webp') return b; } // Safari quietly returns PNG
  return callWorker('encodeWasm', [to, pixels(c), to === 'avif' ? AVIF_QUALITY[quality] : q], signal);
}

/** A picture as something pdf-lib can place: JPEG for photos, PNG when it has see-through parts. */
async function forPdf(file, from, opts, ctx) {
  if (from === 'jpg' && !opts.longest) {
    const b = new Uint8Array(await file.arrayBuffer());
    if (!turned(b)) return [{ jpg: b }];
  }
  const out = [];
  for (const src of await decode(file, from, opts, ctx)) {
    const c = fitted(src, opts.longest);
    const g = c.getContext('2d'), flat = ['heic', 'jpg', 'bmp'].includes(from);
    const alpha = !flat && (() => { const d = g.getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true; return false; })();
    const drawn = ['svg', 'png', 'gif', 'ico'].includes(from) || alpha;
    out.push(drawn ? { png: new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer()) } : { jpg: new Uint8Array(await (await canvasBlob(c, 'image/jpeg', QUALITY[opts.quality || 'balanced'] / 100 + .05)).arrayBuffer()) });
  }
  return out;
}
/** True when the JPEG has to be redrawn first: a rotation tag, or CMYK colours that pdf viewers show inverted. */
function turned(b) {
  const v = new DataView(b.buffer);
  for (let i = 2; i + 4 < b.length && b[i] === 0xff;) {
    const mark = b[i + 1], len = v.getUint16(i + 2);
    if (mark === 0xe1 && v.getUint32(i + 4) === 0x45786966) {
      const t = i + 10, le = b[t] === 0x49, ifd = t + v.getUint32(t + 4, le), n = ifd + 2 < b.length ? v.getUint16(ifd, le) : 0;
      for (let k = 0; k < n && ifd + 14 + k * 12 <= b.length; k++) if (v.getUint16(ifd + 2 + k * 12, le) === 0x112) return v.getUint16(ifd + 10 + k * 12, le) > 1;
    }
    if (mark >= 0xc0 && mark <= 0xc2) return b[i + 9] === 4;
    i += 2 + len;
  }
  return false;
}

/** One PDF from one or many pictures, each page the size of its picture. */
export async function imagesToPdf(items, opts, ctx = {}) {
  const { PDFDocument } = await import('/vendor/pdflib.js'), pdf = await PDFDocument.create();
  let n = 0;
  for (const { file, from } of items) {
    ctx.signal?.throwIfAborted();
    for (const p of await forPdf(file, from, opts, ctx)) {
      const img = p.jpg ? await pdf.embedJpg(p.jpg) : await pdf.embedPng(p.png);
      const k = Math.min(1, 1190 / Math.max(img.width, img.height)), page = pdf.addPage([img.width * k, img.height * k]);
      page.drawImage(img, { x: 0, y: 0, width: img.width * k, height: img.height * k });
    }
    ctx.onProgress?.(++n / items.length);
  }
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}

/** Browsers draw a half-downloaded picture without complaint, so say it. */
async function cutShort(file, from) {
  const end = { png: 'IEND', jpg: '\u00ff\u00d9' }[from];
  return !!end && !new TextDecoder('latin1').decode(await file.slice(-262144).arrayBuffer()).includes(end);
}

export async function convertImage(file, from, to, opts, ctx) {
  const note = await cutShort(file, from) ? 'The original is cut short, so part of the picture is missing' : '';
  if (to === 'pdf') return { blob: await imagesToPdf([{ file, from }], opts, ctx), note };
  if (from === 'svg') ctx.onStage?.('Drawing');
  const pages = await decode(file, from, opts, ctx), out = [];
  for (const [i, p] of pages.entries()) {
    ctx.signal?.throwIfAborted();
    out.push({ blob: await encode(p, to, opts, ctx.signal), name: pages.length > 1 ? `page ${i + 1}` : '' });
    ctx.onProgress?.((i + 1) / pages.length);
  }
  out[0].note = note;
  return out.length === 1 ? out[0] : out;
}
