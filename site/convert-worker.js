// Everything that needs no page: picture codecs, spreadsheets, data, archives, subtitles, fonts.
import { decodeText, baseOf } from '/formats.js';

const bytesOf = async f => new Uint8Array(await f.arrayBuffer());
const textOf = async f => decodeText(await bytesOf(f)).replace(/^\ufeff/, '');
const fail = m => { throw new Error(m); };

// ---------- pictures ----------
async function heic(file) {
  const factory = (await import('/vendor/libheif.js')).default, lib = await factory();
  const images = new lib.HeifDecoder().decode(await bytesOf(file));
  if (!images.length) fail('This iPhone picture could not be read. It may be damaged.');
  const img = images.find(i => i.is_primary?.()) || images[0], width = img.get_width(), height = img.get_height();
  const data = new Uint8ClampedArray(width * height * 4);
  await new Promise((ok, no) => img.display({ data, width, height }, d => d ? ok() : no(new Error('This iPhone picture could not be decoded.'))));
  return [{ data, width, height }];
}
async function tiff(file) {
  const UTIF = (await import('/vendor/utif.js')).default, buf = await file.arrayBuffer();
  const pages = UTIF.decode(buf).filter(p => p.t256);
  if (!pages.length) fail('No picture was found inside this TIFF.');
  return pages.map(p => { UTIF.decodeImage(buf, p); if (!p.width) fail('This TIFF uses a compression that is not supported.'); return { data: new Uint8ClampedArray(UTIF.toRGBA8(p)), width: p.width, height: p.height }; });
}
async function encodeTiff({ data, width, height }) {
  const UTIF = (await import('/vendor/utif.js')).default;
  return new Blob([UTIF.encodeImage(data.buffer, width, height)], { type: 'image/tiff' });
}
async function encodeWasm(kind, { data, width, height }, quality) {
  const { default: factory, defaultOptions } = await import(`/vendor/${kind}.js`);
  const lib = await factory({ noInitialRun: true, locateFile: () => `/vendor/${kind}_enc.wasm` });
  const input = kind === 'avif' ? new Uint8Array(data.buffer) : data;
  const out = lib.encode(input, width, height, { ...defaultOptions, quality, ...(kind === 'avif' ? { speed: 8 } : {}) });
  return out ? new Blob([out], { type: `image/${kind}` }) : fail('The picture could not be encoded.');
}

// ---------- fonts ----------
async function font(file, from, to) {
  const { compress, decompress } = await import('/vendor/woff2.js');
  const { zlibSync, unzlibSync } = await import('/vendor/fflate.js');
  let sfnt = await bytesOf(file);
  if (from === 'woff2') sfnt = await decompress(sfnt);
  if (from === 'woff') sfnt = unwoff(sfnt, unzlibSync);
  const flavor = new DataView(sfnt.buffer, sfnt.byteOffset).getUint32(0);
  if (flavor === 0x74746366) fail('This is a collection of several fonts (TTC), which is not supported.');
  if (to === 'woff2') return { blob: new Blob([await compress(sfnt)], { type: 'font/woff2' }) };
  if (to === 'woff') return { blob: new Blob([woff(sfnt, zlibSync)], { type: 'font/woff' }) };
  const ext = flavor === 0x4f54544f ? 'otf' : 'ttf';
  return { blob: new Blob([sfnt], { type: 'font/' + ext }), ext };
}
const pad4 = n => (n + 3) & ~3;
function woff(sfnt, zlib) {
  const v = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength), n = v.getUint16(4);
  const tables = [];
  let off = 44 + n * 20, total = 12 + n * 16;
  for (let i = 0; i < n; i++) {
    const r = 12 + i * 16, start = v.getUint32(r + 8), len = v.getUint32(r + 12), raw = sfnt.subarray(start, start + len);
    const z = zlib(raw, { level: 9 }), body = z.length < len ? z : raw;
    tables.push({ tag: v.getUint32(r), sum: v.getUint32(r + 4), off, len, body });
    off += pad4(body.length); total += pad4(len);
  }
  const out = new Uint8Array(off), w = new DataView(out.buffer);
  w.setUint32(0, 0x774f4646); w.setUint32(4, v.getUint32(0)); w.setUint32(8, off); w.setUint16(12, n); w.setUint32(16, total); w.setUint16(20, 1);
  tables.forEach((t, i) => { const r = 44 + i * 20; [t.tag, t.off, t.body.length, t.len, t.sum].forEach((x, k) => w.setUint32(r + k * 4, x)); out.set(t.body, t.off); });
  return out;
}
function unwoff(b, unzlib) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(12), rows = [];
  for (let i = 0; i < n; i++) { const r = 44 + i * 20; rows.push([0, 4, 8, 12, 16].map(k => v.getUint32(r + k))); }
  const size = rows.reduce((s, r) => s + pad4(r[3]), 12 + n * 16);
  if (size > 1e8) fail('This font file is damaged.');
  const out = new Uint8Array(size), w = new DataView(out.buffer), log = Math.floor(Math.log2(n)), range = 16 << log;
  w.setUint32(0, v.getUint32(4)); w.setUint16(4, n); w.setUint16(6, range); w.setUint16(8, log); w.setUint16(10, n * 16 - range);
  let at = 12 + n * 16;
  rows.forEach(([tag, off, clen, len, sum], i) => {
    const body = b.subarray(off, off + clen);
    out.set(clen < len ? unzlib(body) : body, at);
    [tag, sum, at, len].forEach((x, k) => w.setUint32(12 + i * 16 + k * 4, x));
    at += pad4(len);
  });
  return out;
}

// ---------- subtitles ----------
const stamp = (ms, sep) => { ms = Math.max(0, Math.round(ms)); const p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
const toMs = t => { const [s, m = 0, h = 0] = t.trim().replace(',', '.').split(':').reverse().map(Number); return (h * 3600 + m * 60 + s) * 1000; };
async function subs(file, from, to) {
  const src = (await textOf(file)).replace(/\r\n?/g, '\n');
  let cues;
  if (from === 'ass') {
    const order = /\[Events\][\s\S]*?^Format:(.*)$/im.exec(src)?.[1].split(',').map(s => s.trim().toLowerCase()) || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    cues = [...src.matchAll(/^Dialogue:(.*)$/gm)].map(([, line]) => {
      const cells = line.split(','), text = cells.slice(order.length - 1).join(',');
      return { a: toMs(cells[order.indexOf('start')]), b: toMs(cells[order.indexOf('end')]), text: text.replace(/\{[^}]*\}/g, '').replace(/\\N|\\n/g, '\n').replace(/\\h/g, ' ').trim() };
    }).sort((x, y) => x.a - y.a);
  } else {
    const time = from === 'sbv' ? /^(\d+:\d\d:\d\d\.\d+),(\d+:\d\d:\d\d\.\d+)$/ : /^((?:\d+:)?\d\d:\d\d[,.]\d+)\s*-->\s*((?:\d+:)?\d\d:\d\d[,.]\d+)/;
    cues = src.split(/\n[ \t]*\n+/).map(block => {
      const lines = block.split('\n'), i = lines.findIndex(l => time.test(l.trim()));
      if (i < 0) return null;
      const m = time.exec(lines[i].trim());
      return { a: toMs(m[1]), b: toMs(m[2]), text: lines.slice(i + 1).join('\n').trim() };
    });
  }
  cues = cues.filter(c => c && c.text && Number.isFinite(c.a) && Number.isFinite(c.b));
  if (!cues.length) fail('No subtitle lines with times were found in this file.');
  // Speaker and class tags only mean something in VTT; bold, italic and underline work in both.
  const clean = t => t.replace(/<(?!\/?[biu]>)[^>]*>/g, '');
  const out = to === 'txt' ? cues.map(c => c.text.replace(/<[^>]*>/g, '')).join('\n') + '\n'
    : to === 'vtt' ? 'WEBVTT\n\n' + cues.map(c => `${stamp(c.a, '.')} --> ${stamp(c.b, '.')}\n${(from === 'vtt' ? c.text : clean(c.text))}\n`).join('\n')
    : cues.map((c, i) => `${i + 1}\n${stamp(c.a, ',')} --> ${stamp(c.b, ',')}\n${clean(c.text)}\n`).join('\n');
  return { blob: new Blob([out], { type: to === 'vtt' ? 'text/vtt' : 'text/plain' }) };
}

// ---------- data ----------
/** Quoted fields, embedded newlines, and , ; tab or | as the separator. */
export function parseCsv(text, sep) {
  if (!sep) {
    const line = text.slice(0, 20000).replace(/"[^"]*"/g, '').split(/\r?\n/)[0];
    sep = [',', ';', '\t', '|'].map(c => [line.split(c).length, c]).sort((a, b) => b[0] - a[0])[0][1];
  }
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length > 1 || r[0] !== '');
}
// "42" becomes a number; "007", "1.50" and 20-digit ids stay text, because a number would lose something.
const typed = s => s !== '' && /^-?\d+(\.\d+)?$/.test(s) && String(Number(s)) === s && Math.abs(Number(s)) <= Number.MAX_SAFE_INTEGER ? Number(s) : s;
/** Turn text columns into numbers, but only where every filled cell survives it, so a ZIP-code column stays one type. */
function numberColumns(rows) {
  const width = Math.max(...rows.map(r => r.length));
  for (let c = 0; c < width; c++) if (rows.slice(1).every(r => r[c] === undefined || r[c] === '' || typeof typed(r[c]) === 'number')) for (const r of rows.slice(1)) if (r[c]) r[c] = typed(r[c]);
}
const isObj = v => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date);
const day = d => d.toISOString().replace(/T00:00:00\.000Z$/, '');
const flat = v => v == null ? '' : v instanceof Date ? day(v) : typeof v === 'object' ? JSON.stringify(v) : v;

/** First list of records in a tree, so {"items":[{…}]} and <people><person/>… both work. */
export function findRecords(v, depth = 0) {
  if (Array.isArray(v)) return v.length && v.every(isObj) ? v : null;
  if (isObj(v) && depth < 4) for (const x of Object.values(v)) { const r = findRecords(x, depth + 1); if (r) return r; }
  return null;
}
function recordsToRows(list) {
  const keys = [...new Set(list.flatMap(Object.keys))];
  return [keys, ...list.map(o => keys.map(k => flat(o[k])))];
}
function rowsToRecords(rows) {
  const seen = {}, head = (rows[0] || []).map((h, i) => { h = String(h ?? '').trim() || `column${i + 1}`; seen[h] = (seen[h] || 0) + 1; return seen[h] > 1 ? `${h}_${seen[h]}` : h; });
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] instanceof Date ? day(r[i]) : r[i] ?? null])));
}
const csvOf = (rows, sep) => {
  const body = rows.map(r => r.map(c => { const s = String(flat(c)); return s.includes(sep) || /["\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(sep)).join('\r\n') + '\r\n';
  return (/[^\x00-\x7f]/.test(body) ? '\ufeff' : '') + body; // Excel only recognises UTF-8 with this mark
};
const TYPES = { json: 'application/json', yaml: 'application/yaml', toml: 'application/toml', xml: 'application/xml', csv: 'text/csv', tsv: 'text/tab-separated-values', html: 'text/html',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ods: 'application/vnd.oasis.opendocument.spreadsheet' };

async function readTree(file, from) {
  const text = await textOf(file);
  // Whole numbers too long for JavaScript stay exact by keeping them as text.
  const exact = (k, v, c) => typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) && /^-?\d+$/.test(c?.source || '') ? c.source : v;
  try {
    if (from === 'json') return JSON.parse(text, exact);
    if (from === 'jsonl') return text.split(/\r?\n/).filter(l => l.trim()).map((l, i) => { try { return JSON.parse(l, exact); } catch (e) { throw new Error(`line ${i + 1}: ${e.message}`); } });
    if (from === 'yaml') { const { loadAll } = await import('/vendor/yaml.js'); const d = loadAll(text); return d.length === 1 ? d[0] : d; }
    if (from === 'toml') return (await import('/vendor/toml.js')).parse(text);
    const { XMLParser, XMLValidator } = await import('/vendor/xml.js'), ok = XMLValidator.validate(text);
    if (ok !== true) throw new Error(`line ${ok.err.line}: ${ok.err.msg}`);
    const tree = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false, parseAttributeValue: false, ignoreDeclaration: true, ignorePiTags: true }).parse(text);
    return tree; // XML has no number type, so values stay text
  } catch (e) { return fail(`This ${from.toUpperCase()} has a mistake in it. ${String(e.message).split('\n')[0]}`); }
}
async function writeTree(v, to) {
  const dates = x => x instanceof Date ? day(x) : Array.isArray(x) ? x.map(dates) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, dates(y)])) : x;
  v = dates(v);
  if (to === 'json') return JSON.stringify(v, null, 2) + '\n';
  if (to === 'yaml') return (await import('/vendor/yaml.js')).dump(v);
  if (to === 'toml') {
    const noNull = x => Array.isArray(x) ? x.filter(y => y !== null).map(noNull) : isObj(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== null).map(([k, y]) => [k, noNull(y)])) : x;
    return (await import('/vendor/toml.js')).stringify(noNull(isObj(v) ? v : { items: v }));
  }
  const tag = k => k === '#text' || k[0] === '@' ? k : k.replace(/[^\p{L}\p{N}_.:-]/gu, '_').replace(/^(?![\p{L}_])/u, '_');
  const names = x => Array.isArray(x) ? x.map(names) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [tag(k), names(y)])) : x;
  const keys = isObj(v) ? Object.keys(v) : [];
  const root = keys.length === 1 && isObj(v[keys[0]]) ? v : { root: Array.isArray(v) ? { item: v } : v };
  const { XMLBuilder } = await import('/vendor/xml.js');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true, suppressBooleanAttributes: false }).build(names(root));
}

async function data(file, from, to) {
  const out = (body, name) => ({ blob: new Blob([body], { type: TYPES[to] }), name });
  const tree = ['json', 'jsonl', 'yaml', 'xml', 'toml'].includes(from);
  let sheets; // [{name, rows}]
  if (tree) {
    const v = await readTree(file, from);
    if (!['csv', 'xlsx'].includes(to)) return out(await writeTree(v, to));
    const rec = Array.isArray(v) && v.length && v.every(Array.isArray) ? v : findRecords(v);
    if (!rec) fail('There is no list of records in this file, so it cannot become a table.');
    sheets = [{ name: 'Sheet1', rows: Array.isArray(rec[0]) ? rec : recordsToRows(rec) }];
    if (from === 'xml' && to === 'xlsx') numberColumns(sheets[0].rows);
  } else if (from === 'csv' || from === 'tsv') {
    sheets = [{ name: 'Sheet1', rows: parseCsv(await textOf(file), from === 'tsv' ? '\t' : '') }];
    if (!['csv', 'tsv', 'html'].includes(to)) numberColumns(sheets[0].rows);
  }
  const X = ['xlsx', 'ods'].includes(to) || !sheets ? await import('/vendor/xlsx.js') : null;
  let book;
  if (!sheets) {
    try { book = X.read(await bytesOf(file), { cellDates: true, dateNF: 'yyyy-mm-dd', UTC: true }); }
    catch (e) { fail(/password|encrypt/i.test(e.message) ? 'This workbook is protected with a password. Remove it in Excel first.' : 'This workbook could not be read. It may be damaged.'); }
    // Tables get what the cells show on screen; JSON, YAML and XML get the values behind them.
    const raw = !['csv', 'tsv', 'html'].includes(to);
    sheets = book.SheetNames.map(name => ({ name, rows: X.utils.sheet_to_json(book.Sheets[name], { header: 1, raw, UTC: true, blankrows: false, dateNF: 'yyyy-mm-dd', defval: raw ? null : '' }) })).filter(s => s.rows.length);
    if (!sheets.length) fail('This workbook has no filled cells.');
  }
  if (to === 'xlsx' || to === 'ods') {
    if (!book) {
      book = X.utils.book_new();
      for (const s of sheets) X.utils.book_append_sheet(book, X.utils.aoa_to_sheet(s.rows, { UTC: true }), s.name);
    }
    return out(X.write(book, { bookType: to, type: 'array', compression: true }));
  }
  if (to === 'csv' || to === 'tsv') return sheets.map(s => out(csvOf(s.rows, to === 'csv' ? ',' : '\t'), sheets.length > 1 ? s.name : ''));
  if (to === 'html') {
    const esc = s => String(flat(s)).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const body = sheets.map(s => `${sheets.length > 1 ? `<h2>${esc(s.name)}</h2>\n` : ''}<table>\n${s.rows.map((r, i) => `<tr>${r.map(c => `<${i ? 'td' : 'th'}>${esc(c)}</${i ? 'td' : 'th'}>`).join('')}</tr>`).join('\n')}\n</table>`).join('\n');
    return out(`<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>${esc(baseOf(file.name))}</title>\n<style>body{font:15px system-ui,sans-serif;margin:2rem}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:.3rem .6rem;text-align:start}th{background:#eee}</style></head>\n<body dir="auto">\n${body}\n</body></html>\n`);
  }
  const rec = sheets.map(s => [s.name, rowsToRecords(s.rows)]);
  return out(await writeTree(rec.length === 1 ? rec[0][1] : Object.fromEntries(rec), to));
}

// ---------- archives ----------
const LIMIT = 1e9, tooBig = () => fail('Unpacked, this archive is larger than 1 GB, the most this site will hold in memory.');
const safePath = p => p.replace(/\\/g, '/').split('/').filter(s => s && s !== '.' && s !== '..' && !/^[a-z]:$/i.test(s)).join('/');
const field = (b, o, n) => { const s = b.subarray(o, o + n), z = s.indexOf(0); return new TextDecoder().decode(z < 0 ? s : s.subarray(0, z)); };

export function readTar(b) {
  const files = [];
  let at = 0, long = '';
  while (at + 512 <= b.length && b[at]) {
    const size = b[at + 124] & 0x80 ? b.subarray(at + 128, at + 136).reduce((n, x) => n * 256 + x, 0) : parseInt(field(b, at + 124, 12).trim() || '0', 8);
    if (!(size >= 0) || at + 512 + size > b.length + 511) fail('This TAR archive is damaged or cut short.');
    const type = String.fromCharCode(b[at + 156]), body = b.subarray(at + 512, at + 512 + size), prefix = field(b, at + 257, 5) === 'ustar' && b[at + 262] === 0 ? field(b, at + 345, 155) : '';
    if (type === 'L') long = field(body, 0, size);
    else if (type === 'x') { const m = /\d+ path=(.*)\n/.exec(new TextDecoder().decode(body)); if (m) long = m[1]; }
    else { if (type === '0' || type === '\0' || type === '7') files.push({ name: long || (prefix ? prefix + '/' : '') + field(b, at, 100), data: body }); long = ''; }
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}
export function writeTar(files) {
  const enc = new TextEncoder(), parts = [];
  const entry = (name, data, type) => {
    const h = new Uint8Array(512), put = (s, o) => h.set(enc.encode(s), o), oct = (n, l) => n.toString(8).padStart(l - 1, '0') + '\0';
    h.set(enc.encode(name).subarray(0, 100), 0); put(oct(0o644, 8), 100); put(oct(0, 8), 108); put(oct(0, 8), 116); put(oct(data.length, 12), 124); put(oct(Math.floor(Date.now() / 1000), 12), 136);
    put('        ', 148); put(type, 156); put('ustar\x0000', 257);
    put(h.reduce((s, x) => s + x, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    parts.push(h, data, new Uint8Array((512 - data.length % 512) % 512));
  };
  for (const f of files) {
    const n = enc.encode(f.name);
    if (n.length > 100) entry('././@LongLink', new Uint8Array([...n, 0]), 'L');
    entry(f.name, f.data, '0');
  }
  parts.push(new Uint8Array(1024));
  return parts;
}
async function unpack(file, from) {
  const { unzipSync, gunzipSync } = await import('/vendor/fflate.js'), b = await bytesOf(file);
  if (from === 'zip') {
    let total = 0, locked = false;
    // Bit 0 of an entry's flags means "encrypted"; walk the table of contents from the end record.
    const v = new DataView(b.buffer);
    let end = b.length - 22;
    while (end > 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    for (let at = v.getUint32(end + 16, true); at + 46 <= b.length && v.getUint32(at, true) === 0x02014b50; at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true)) if (v.getUint16(at + 8, true) & 1) locked = true;
    if (locked) fail('This ZIP is protected with a password, so it cannot be opened here.');
    let got;
    try { got = unzipSync(b, { filter: f => { total += f.originalSize; if (total > LIMIT) throw new Error('LIMIT'); return !f.name.endsWith('/'); } }); }
    catch (e) { if (e.message === 'LIMIT') tooBig(); fail('This ZIP is damaged, or it uses a compression method that is not supported.'); }
    return Object.entries(got).map(([name, d]) => ({ name, data: d }));
  }
  if (from === 'tar') return readTar(b);
  // The last four bytes of a GZIP file say how large the contents are.
  if (b.length > 4 && new DataView(b.buffer).getUint32(b.length - 4, true) > LIMIT) tooBig();
  let raw;
  try { raw = gunzipSync(b); } catch { fail('This GZIP file is damaged or cut short.'); }
  return from === 'tgz' || new TextDecoder('latin1').decode(raw.subarray(257, 262)) === 'ustar' ? readTar(raw) : [{ name: file.name.replace(/\.gz$/i, '') || 'file', data: raw }];
}

const PACKED = /\.(mp4|mov|mkv|webm|avi|wmv|mp3|m4a|ogg|opus|flac|jpe?g|png|webp|avif|heic|gif|zip|7z|gz|docx|xlsx|pptx|epub|woff2?|pdf)$/i;
/** Zip blobs or byte arrays, reading blobs in slices. */
async function zip(files) {
  const { Zip, ZipPassThrough, ZipDeflate } = await import('/vendor/fflate.js');
  if (files.reduce((n, f) => n + (f.blob?.size ?? f.data.length), 0) > 2e9) fail('Together these files are over 2 GB, the most one ZIP can hold here. Download them one by one.');
  const parts = [];
  let error;
  const z = new Zip((e, chunk) => { if (e) error = e; else parts.push(new Blob([chunk])); });
  for (const f of files) {
    const entry = PACKED.test(f.name) ? new ZipPassThrough(f.name) : new ZipDeflate(f.name, { level: 6 });
    z.add(entry);
    const blob = f.blob || new Blob([f.data]), step = 8 << 20;
    if (!blob.size) entry.push(new Uint8Array(0), true);
    for (let at = 0; at < blob.size; at += step) entry.push(await bytesOf(blob.slice(at, at + step)), at + step >= blob.size);
    if (error) throw error;
  }
  z.end();
  return new Blob(parts, { type: 'application/zip' });
}
async function archive(file, from, to, given) {
  const files = (given || await unpack(file, from)).map(f => ({ ...f, name: safePath(f.name) })).filter(f => f.name);
  if (!files.length) fail('There are no files inside this archive.');
  if (to === 'files') return files.map(f => ({ blob: f.blob || new Blob([f.data]), path: f.name }));
  if (to === 'zip') return { blob: await zip(files) };
  for (const f of files) f.data ||= await bytesOf(f.blob);
  const tar = new Blob(writeTar(files), { type: 'application/x-tar' });
  if (to === 'tar') return { blob: tar };
  const { gzipSync } = await import('/vendor/fflate.js');
  return { blob: new Blob([gzipSync(await bytesOf(tar))], { type: 'application/gzip' }) };
}

const OPS = { heic, tiff, encodeTiff, encodeWasm, font, subs, data, archive, zip };
if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = async ({ data: { op, args } }) => {
  try { self.postMessage({ result: await OPS[op](...args) }); }
  catch (e) { self.postMessage({ error: /memory|allocation/i.test(e?.message) ? 'The browser ran out of memory for this file.' : e?.message || String(e) }); }
};
