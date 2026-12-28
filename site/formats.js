// The single list of what the site reads and writes, plus file recognition. No DOM in here: tests/unit.mjs runs it in Node.

export const KINDS = {
  video: 'Video', audio: 'Audio', image: 'Pictures', doc: 'Documents',
  data: 'Data and spreadsheets', archive: 'Archives', subs: 'Subtitles', font: 'Fonts',
};

// id: [kind, name, other extensions]
export const FORMATS = {
  mp4: ['video', 'MP4 video', 'm4v f4v'], mov: ['video', 'QuickTime video', 'qt'], wmv: ['video', 'Windows Media video', 'asf'],
  avi: ['video', 'AVI video', 'divx'], mkv: ['video', 'Matroska video'], webm: ['video', 'WebM video'], flv: ['video', 'Flash video'],
  mpg: ['video', 'MPEG video', 'mpeg mpe m2v'], vob: ['video', 'DVD video'], ts: ['video', 'MPEG transport stream', 'mts m2ts m2t'],
  '3gp': ['video', 'Phone video', '3g2'], ogv: ['video', 'Ogg video'], mxf: ['video', 'MXF video'], rm: ['video', 'RealMedia video', 'rmvb'], dv: ['video', 'DV camcorder video'],
  mp3: ['audio', 'MP3 audio'], wav: ['audio', 'WAV audio'], m4a: ['audio', 'AAC audio', 'm4b m4r'], aac: ['audio', 'Raw AAC audio', 'adts'], flac: ['audio', 'FLAC audio'],
  ogg: ['audio', 'Ogg Vorbis audio', 'oga'], opus: ['audio', 'Opus audio'], wma: ['audio', 'Windows Media audio'], aiff: ['audio', 'AIFF audio', 'aif aifc'],
  amr: ['audio', 'Phone voice recording'], ac3: ['audio', 'Dolby Digital audio'], caf: ['audio', 'Apple CAF audio'], au: ['audio', 'AU audio', 'snd'], mka: ['audio', 'Matroska audio'],
  jpg: ['image', 'JPEG picture', 'jpeg jpe jfif'], png: ['image', 'PNG picture', 'apng'], webp: ['image', 'WebP picture'], gif: ['image', 'GIF picture'],
  heic: ['image', 'iPhone picture', 'heif hif'], avif: ['image', 'AVIF picture'], tiff: ['image', 'TIFF picture', 'tif'], bmp: ['image', 'BMP picture', 'dib'],
  ico: ['image', 'Windows icon', 'cur'], svg: ['image', 'SVG drawing'], psd: ['image', 'Photoshop picture'], tga: ['image', 'Targa picture'],
  jp2: ['image', 'JPEG 2000 picture', 'j2k jpf'], pcx: ['image', 'PCX picture'], ppm: ['image', 'Netpbm picture', 'pgm pbm pnm'], qoi: ['image', 'QOI picture'],
  pdf: ['doc', 'PDF document'], docx: ['doc', 'Word document'], odt: ['doc', 'OpenDocument text'], rtf: ['doc', 'Rich text'], epub: ['doc', 'E-book'],
  pptx: ['doc', 'PowerPoint slides'], md: ['doc', 'Markdown', 'markdown'], html: ['doc', 'Web page', 'htm xhtml'], txt: ['doc', 'Plain text', 'text log'],
  xlsx: ['data', 'Excel workbook', 'xlsm'], xls: ['data', 'Old Excel workbook'], ods: ['data', 'OpenDocument sheet'], csv: ['data', 'CSV table'], tsv: ['data', 'Tab-separated table', 'tab'],
  json: ['data', 'JSON data'], jsonl: ['data', 'JSON lines', 'ndjson'], yaml: ['data', 'YAML data', 'yml'], xml: ['data', 'XML data'], toml: ['data', 'TOML data'],
  zip: ['archive', 'ZIP archive'], tar: ['archive', 'TAR archive'], tgz: ['archive', 'TAR.GZ archive'], gz: ['archive', 'GZIP file'],
  '7z': ['archive', '7-Zip archive'], rar: ['archive', 'RAR archive'], bz2: ['archive', 'TAR.BZ2 archive', 'tbz2 tbz'], xz: ['archive', 'TAR.XZ archive', 'txz'],
  srt: ['subs', 'SRT subtitles'], vtt: ['subs', 'WebVTT subtitles'], ass: ['subs', 'ASS or SSA subtitles', 'ssa'], sbv: ['subs', 'YouTube subtitles'],
  ttf: ['font', 'TrueType font'], otf: ['font', 'OpenType font'], woff: ['font', 'WOFF web font'], woff2: ['font', 'WOFF2 web font'],
};

const V = ['mp4', 'webm', 'mkv', 'mov', 'avi', 'wmv', 'mpg', 'gif'];
const A = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus', 'aiff'];
const I = ['jpg', 'png', 'webp', 'avif', 'pdf', 'tiff', 'bmp', 'ico'];
const SHEET = ['xlsx', 'csv', 'tsv', 'ods', 'json', 'yaml', 'xml', 'html'];
const TREE = ['json', 'yaml', 'xml', 'toml', 'csv', 'xlsx'];
const DOCS = { pdf: ['jpg', 'png', 'txt'], docx: ['pdf', 'html', 'txt', 'md'], odt: ['pdf', 'html', 'txt', 'md'], epub: ['pdf', 'html', 'txt', 'md'], rtf: ['txt', 'pdf', 'html'], pptx: ['txt', 'md', 'html'], md: ['pdf', 'html', 'txt'], html: ['pdf', 'txt', 'md'], txt: ['pdf', 'html'] };

/** Formats a file of this type can become; the first one is the suggestion. 'files' means "take the files out". */
export function targetsFor(id) {
  const kind = FORMATS[id]?.[0];
  if (kind === 'video') return id === 'mp4' ? [...V, ...A] : [...V.filter(t => t !== id), ...A];
  if (kind === 'audio') return A.filter(t => t !== id);
  if (id === 'gif') return ['mp4', 'webm', 'png', 'jpg', 'webp'];
  if (kind === 'image') return I.filter(t => t !== id || t === 'jpg').sort((a, b) => (a === id) - (b === id));
  if (kind === 'doc') return DOCS[id];
  if (['json', 'jsonl', 'yaml', 'xml', 'toml'].includes(id)) return TREE.filter(t => t !== id);
  if (kind === 'data') return SHEET.filter(t => t !== id);
  if (kind === 'archive') return ['zip', 'files', 'tar', 'tgz'].filter(t => t !== id && !(id === 'gz' && t !== 'files' && t !== 'zip'));
  if (kind === 'subs') return ['srt', 'vtt', 'txt'].filter(t => t !== id);
  if (id === 'ttf' || id === 'otf') return ['woff2', 'woff'];
  if (kind === 'font') return ['ttf', id === 'woff' ? 'woff2' : 'woff'];
  return [];
}

export function targetLabel(from, to) {
  if (to === 'files') return 'Separate files';
  if (to === from) return `Smaller ${to.toUpperCase()}`;
  if (from === 'gif' && ['png', 'jpg', 'webp'].includes(to)) return `${to.toUpperCase()}, first frame`;
  if (from === 'pdf' && ['png', 'jpg'].includes(to)) return `${to.toUpperCase()}, one per page`;
  if (to === 'ttf') return 'TTF or OTF';
  if (to === 'tgz') return 'TAR.GZ';
  return { html: 'HTML', md: 'Markdown', txt: 'Text' }[to] || to.toUpperCase();
}

// Largest file per kind in MB: [computer, phone]. Video and audio are read from disk in pieces and only the result is held;
// everything else is opened whole and needs several times its size while it is worked on.
export const LIMITS = { video: [4000, 500], audio: [2000, 300], image: [200, 50], doc: [200, 50], data: [100, 20], archive: [500, 100], subs: [20, 20], font: [50, 50] };
const mb = n => n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.0', '')} GB` : `${Math.round(n / 1e6)} MB`;

/** {refuse} above the limit for the kind, {warn} above a quarter of it, {} otherwise. */
export function sizeCheck(id, bytes, phone) {
  const kind = FORMATS[id][0], max = LIMITS[kind][phone ? 1 : 0] * 1e6, media = kind === 'video' || kind === 'audio';
  if (bytes > max) return { refuse: `This file is ${mb(bytes)}. The most this site takes for ${KINDS[kind].toLowerCase()} is ${mb(max)}${phone ? ' on a phone' : ''}, so that it does not fill up your ${phone ? 'phone' : 'computer'}'s memory.${media ? ' A desktop program such as HandBrake is the better tool for it.' : ''}` };
  if (bytes > max / 4) return { warn: `${mb(bytes)} is a lot for a browser. ${media ? 'The result has to fit in memory, so it may be slow or stop before the end' : 'It may use several times that much memory while it works'}. Close other tabs first.` };
  return {};
}

const BY_EXT = {};
for (const [id, [, , more]] of Object.entries(FORMATS)) for (const e of [id, ...(more ? more.split(' ') : [])]) BY_EXT[e] = id;

// Types people will try that this site cannot do, with the honest reason.
const CANNOT = {
  'doc dot': 'The old Word .doc format is not supported. Open it in Word, LibreOffice or Google Docs and save it as .docx first.',
  'ppt pps': 'The old PowerPoint .ppt format is not supported. Save it as .pptx first.',
  'cr2 cr3 nef arw dng orf rw2 raf': 'Camera RAW photos are not supported. Export a JPG or TIFF from your photo program first.',
  'mobi azw azw3 kfx': 'Kindle books are not supported. EPUB books are.',
  'pages key numbers': 'Apple iWork files are not supported. Export to Word, PowerPoint, Excel or PDF first.',
  'dwg dxf stl step stp obj fbx': 'Drawings and 3D models are not supported.',
  'ai eps ps cdr indd': 'Illustrator, EPS and InDesign files are not supported. Export to PDF or SVG first.',
  'jxl': 'JPEG XL pictures are not supported yet.', 'mid midi': 'MIDI holds notes, not sound, so there is nothing to convert to audio here.',
  'exe msi dll apk dmg iso': 'Programs and disk images are not something this site can convert.', 'eot': 'EOT fonts are not supported.',
  'msg eml pst': 'Email files are not supported.', 'mdb accdb db sqlite': 'Database files are not supported.',
};
const REFUSE = {};
for (const [exts, why] of Object.entries(CANNOT)) for (const e of exts.split(' ')) REFUSE[e] = why;

export const extOf = name => (/\.([a-z0-9]{1,8})$/i.exec(name)?.[1] || '').toLowerCase();
export const baseOf = name => name.replace(/(.)(\.tar\.(gz|bz2|xz)|\.[a-z0-9]{1,8})$/i, '$1');

const latin = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };

/** Decode text bytes: BOM, then UTF-8, then the likeliest old Windows code page. */
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* not UTF-8 */ }
  let heb = 0, ascii = 0;
  for (const c of bytes) { if (c >= 0xe0 && c <= 0xfa) heb++; else if ((c | 32) >= 97 && (c | 32) <= 122) ascii++; }
  return new TextDecoder(heb > ascii / 2 ? 'windows-1255' : 'windows-1252').decode(bytes);
}

function sniffBinary(b, s, ext) {
  const at = (o, t) => s.startsWith(t, o);
  if (at(0, '\x89PNG')) return 'png';
  if (at(0, '\xff\xd8\xff')) return 'jpg';
  if (at(0, 'GIF8')) return 'gif';
  if (at(0, 'RIFF')) return { 'WEBP': 'webp', 'WAVE': 'wav', 'AVI ': 'avi' }[s.slice(8, 12)] || null;
  if (at(4, 'ftyp')) {
    const brand = s.slice(8, 12), all = s.slice(8, 8 + Math.min(120, b[3] + b[2] * 256));
    if (brand === 'crx ') return '!cr3';
    if (/avi[fs]/.test(all)) return 'avif';
    if (/^(hei[cxms]|hev[cx]|mif1|msf1)/.test(brand)) return 'heic';
    if (/^M4[AB] /.test(brand)) return 'm4a';
    if (brand === 'qt  ') return 'mov';
    if (/^3g/.test(brand)) return '3gp';
    return ext === 'm4a' || ext === 'm4b' ? 'm4a' : ext === 'mov' ? 'mov' : 'mp4';
  }
  if (/^(moov|mdat|wide|free|skip)$/.test(s.slice(4, 8))) return 'mov';
  if (at(0, '\x1aE\xdf\xa3')) return s.slice(0, 200).includes('webm') ? 'webm' : ext === 'mka' ? 'mka' : 'mkv';
  if (at(0, '\x30\x26\xb2\x75')) return s.includes('\xc0\xef\x19\xbc\x4d\x5b\xcf\x11\xa8\xfd\x00\x80\x5f\x5c\x44\x2b') || ext === 'wmv' ? 'wmv' : 'wma';
  if (at(0, 'FLV')) return 'flv';
  if (at(0, 'OggS')) return s.includes('theora') ? 'ogv' : s.includes('OpusHead') ? 'opus' : 'ogg';
  if (at(0, 'fLaC')) return 'flac';
  if (at(0, 'FORM') && at(8, 'AIF')) return 'aiff';
  if (at(0, '#!AMR')) return 'amr';
  if (at(0, 'caff')) return 'caf';
  if (at(0, '.snd')) return 'au';
  if (at(0, '\x0b\x77')) return 'ac3';
  if (at(0, '.RMF')) return 'rm';
  if (at(0, '\x06\x0e\x2b\x34')) return 'mxf';
  if (at(0, '\x00\x00\x01\xba')) return ext === 'vob' ? 'vob' : 'mpg';
  if (at(0, '\x00\x00\x01\xb3')) return 'mpg';
  if ((b[0] === 0x47 && b[188] === 0x47 && b[376] === 0x47) || (b[4] === 0x47 && b[196] === 0x47 && b[388] === 0x47)) return 'ts';
  if (at(0, '\x1f\x07\x00') && ext === 'dv') return 'dv';
  if (at(0, '%PDF') || s.slice(0, 1024).includes('%PDF-')) return 'pdf';
  if (at(0, '{\\rtf')) return 'rtf';
  if (at(0, 'II*\0') || at(0, 'MM\0*')) return /^(dng|nef|cr2|arw|orf|rw2)$/.test(ext) ? '!' + ext : 'tiff';
  if (at(0, 'BM') && ext !== 'txt' && b[14] >= 12 && b[15] === 0) return 'bmp';
  if (at(0, '\0\0\x01\0') || at(0, '\0\0\x02\0')) return ext === 'tga' ? 'tga' : 'ico';
  if (at(0, '8BPS')) return 'psd';
  if (at(4, 'jP  ') || at(0, '\xff\x4f\xff\x51')) return 'jp2';
  if (at(0, 'qoif')) return 'qoi';
  if (/^P[1-6]\s/.test(s) && BY_EXT[ext] === 'ppm') return 'ppm';
  if (b[0] === 10 && b[2] === 1 && ext === 'pcx') return 'pcx';
  if (at(0, 'wOFF')) return 'woff';
  if (at(0, 'wOF2')) return 'woff2';
  if (at(0, 'OTTO')) return 'otf';
  if (at(0, '\0\x01\0\0') && (ext === 'ttf' || s.includes('cmap'))) return 'ttf';
  if (at(0, 'true')&& ext === 'ttf') return 'ttf';
  if (at(0, 'PK\x03\x04') || at(0, 'PK\x05\x06')) return '?zip';
  if (at(0, '\x1f\x8b')) return '?gz';
  if (at(0, '7z\xbc\xaf\x27\x1c')) return '7z';
  if (at(0, 'Rar!')) return 'rar';
  if (at(0, 'BZh')) return 'bz2';
  if (at(0, '\xfd7zXZ')) return 'xz';
  if (at(257, 'ustar')) return 'tar';
  if (at(0, '\xd0\xcf\x11\xe0')) return ext === 'xls' || ext === 'xlt' ? 'xls' : '!' + (REFUSE[ext] ? ext : 'ole');
  if (at(0, 'ID3')) return ext === 'aac' ? 'aac' : 'mp3';
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return 'aac';
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 6) === 2) return 'mp3';
  if (at(0, 'MZ')) return '!exe';
  if (at(0, 'MThd')) return '!mid';
  if (at(0, '%!PS')) return '!eps';
  if (at(0, '\xff\x0a') || at(4, 'JXL ')) return '!jxl';
  return null;
}

function sniffText(t, ext) {
  const s = t.replace(/^\ufeff/, '').trimStart(), head = s.slice(0, 1500);
  if (/^WEBVTT/.test(s)) return 'vtt';
  if (/^\{\\rtf/.test(s)) return 'rtf';
  if (/<svg[\s>]/i.test(head) && /^(<\?xml|<!DOCTYPE svg|<svg|<!--)/i.test(s)) return 'svg';
  if (/^(<!doctype html|<html)/i.test(s) || (/^<\?xml/.test(s) && /<html[\s>]/i.test(head))) return 'html';
  if (/^<\?xml/.test(s)) return 'xml';
  if (/^\[Script Info\]/i.test(s)) return 'ass';
  if (/^\d+\s*\r?\n\d+:\d\d:\d\d[,.]\d+\s*-->/.test(s)) return 'srt';
  const known = BY_EXT[ext];
  if (known && ['doc', 'data', 'subs'].includes(FORMATS[known][0]) && !['pdf', 'docx', 'odt', 'epub', 'pptx', 'xlsx', 'xls', 'ods'].includes(known)) return known;
  if (known === 'svg') return 'svg';
  if (/^[[{]/.test(s) && /[\]}]\s*$/.test(t)) { try { JSON.parse(s); return 'json'; } catch { /* only looks like JSON */ } }
  return 'txt';
}

/** Returns {id, note?} or {refuse: reason}. `file` is any Blob with a name. */
export async function detect(file) {
  const ext = extOf(file.name), named = BY_EXT[ext];
  if (!file.size) return { refuse: 'This file is empty (0 bytes).' };
  const b = new Uint8Array(await file.slice(0, 65536).arrayBuffer()), s = latin(b);
  let id = sniffBinary(b, s, ext);

  if (id === '?zip') {
    const tail = latin(new Uint8Array(await file.slice(Math.max(0, file.size - 1048576)).arrayBuffer())) + s;
    id = tail.includes('word/document') ? 'docx' : tail.includes('xl/workbook') ? 'xlsx' : tail.includes('ppt/presentation') ? 'pptx'
      : s.includes('application/epub+zip') || tail.includes('META-INF/container.xml') ? 'epub'
      : s.includes('opendocument.text') ? 'odt' : s.includes('opendocument.spreadsheet') ? 'ods' : REFUSE[ext] ? '!' + ext : 'zip';
  } else if (id === '?gz') id = /\.(tgz|tar\.gz)$/i.test(file.name) ? 'tgz' : 'gz';

  if (id?.[0] === '!') return { refuse: REFUSE[id.slice(1)] || 'This is an old Office file. Save it in the newer format (.docx, .xlsx, .pptx) first.' };

  if (!id) {
    const utf16 = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
    const binary = !utf16 && b.includes(0);
    if (!binary && !REFUSE[ext] && !['video', 'audio', 'archive', 'font'].includes(FORMATS[named]?.[0])) {
      const plain = !utf16 && /[\x01-\x08\x0e-\x1a]/.test(s.slice(0, 4096));
      if (!plain) {
        id = sniffText(decodeText(b), ext);
        if (id === 'txt' && named && named !== 'txt') return { refuse: `This is named .${ext}, but what is inside is plain text, not ${FORMATS[named][1]}.` };
      }
    }
    // Formats with no reliable signature: trust the name.
    if (!id && named && ['tga', 'dv', 'mpg', 'mp3', 'ts', 'vob', 'ac3', 'pcx', 'tar'].includes(named)) id = named;
  }
  if (!id) return { refuse: REFUSE[ext] || (named ? `This is named .${ext}, but it is not a readable ${FORMATS[named][1]}. It may be damaged.` : ext ? `.${ext} files are not something this site can convert.` : 'This file has no extension and its contents are not a type this site knows.') };
  const same = !ext || named === id || (id === 'txt' && !named) || (id === 'gz') || (named === 'mp4' && id === 'mov') || (id === 'mp4' && named === 'mov');
  return same ? { id } : { id, note: named || REFUSE[ext] ? `Named .${ext}, but it is really ${FORMATS[id][1]}.` : `Recognised as ${FORMATS[id][1]}.` };
}
