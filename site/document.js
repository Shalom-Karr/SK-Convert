// Documents. Every readable format becomes HTML first; the page then writes it out as PDF, text, Markdown or HTML.
import { decodeText, baseOf } from '/formats.js';
import { newCanvas, canvasBlob } from '/image.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const BREAK = '<hr class="skc-break">';
const css = `body{font-size:11pt;line-height:1.45;color:#111}h1{font-size:20pt}h2{font-size:15pt}h3{font-size:12.5pt}h1,h2,h3,h4,h5,h6{line-height:1.25;margin:1.1em 0 .4em}p{margin:0 0 .7em}
pre{font-size:9pt;white-space:pre-wrap;overflow-wrap:anywhere;background:#f3f4f6;padding:8pt}code{font-size:.92em}blockquote{margin:0 0 .7em;padding-inline-start:10pt;border-inline-start:2pt solid #bbb;color:#444}
table{border-collapse:collapse;margin:0 0 .9em}td,th{border:.75pt solid #aaa;padding:3pt 6pt;text-align:start;vertical-align:top}th{background:#eee}td>p:last-child,li>p:last-child{margin-bottom:0}img{max-width:100%}hr{border:0;border-top:.75pt solid #aaa;margin:1em 0}a{color:#1a4fa3}`;

const unzip = async file => (await import('/vendor/fflate.js')).unzipSync(new Uint8Array(await file.arrayBuffer()));
const parseXml = (bytes, type = 'application/xml') => new DOMParser().parseFromString(decodeText(bytes), type);
const dataUrl = (bytes, name) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); const e = name.split('.').pop().toLowerCase(); return `data:image/${{ jpg: 'jpeg', svg: 'svg+xml' }[e] || e};base64,${btoa(s)}`; };
const join = (dir, rel) => { const out = []; for (const p of (rel[0] === '/' ? rel.slice(1) : dir + rel).split('/')) p === '..' ? out.pop() : p !== '.' && out.push(p); return out.join('/'); };

async function odtHtml(file) {
  const z = await unzip(file);
  if (!z['content.xml']) throw new Error('This document has no readable text. It may be protected with a password.');
  const doc = parseXml(z['content.xml']), attr = (e, n) => e.getAttribute(n) || '', styles = {};
  for (const s of doc.getElementsByTagName('style:style')) {
    const t = s.getElementsByTagName('style:text-properties')[0], p = s.getElementsByTagName('style:paragraph-properties')[0];
    styles[attr(s, 'style:name')] = [t && attr(t, 'fo:font-weight') === 'bold' && 'b', t && attr(t, 'fo:font-style') === 'italic' && 'i', t && /solid/.test(attr(t, 'style:text-underline-style')) && 'u'].filter(Boolean);
    if (p && attr(p, 'fo:break-before') === 'page') styles[attr(s, 'style:name')].page = true;
  }
  const wrap = (e, html) => (styles[attr(e, 'text:style-name')] || []).reduce((h, t) => `<${t}>${h}</${t}>`, html);
  const walk = n => {
    if (n.nodeType === 3) return esc(n.data);
    if (n.nodeType !== 1) return '';
    const kids = () => [...n.childNodes].map(walk).join('');
    switch (n.nodeName) {
      case 'text:p': return (styles[attr(n, 'text:style-name')]?.page ? BREAK : '') + `<p>${wrap(n, kids())}</p>`;
      case 'text:h': { const l = Math.min(6, +attr(n, 'text:outline-level') || 1); return `<h${l}>${kids()}</h${l}>`; }
      case 'text:span': return wrap(n, kids());
      case 'text:s': return ' '.repeat(+attr(n, 'text:c') || 1);
      case 'text:tab': return '&emsp;';
      case 'text:line-break': return '<br>';
      case 'text:list': return `<ul>${kids()}</ul>`;
      case 'text:list-item': return `<li>${kids()}</li>`;
      case 'text:a': return `<a href="${esc(attr(n, 'xlink:href'))}">${kids()}</a>`;
      case 'table:table': return `<table>${kids()}</table>`;
      case 'table:table-row': return `<tr>${kids()}</tr>`;
      case 'table:table-cell': return `<td colspan="${esc(attr(n, 'table:number-columns-spanned') || 1)}">${kids()}</td>`;
      case 'draw:image': { const h = attr(n, 'xlink:href'); return z[h] ? `<img src="${dataUrl(z[h], h)}" alt="">` : ''; }
      case 'office:annotation': case 'text:tracked-changes': case 'text:sequence-decls': return '';
      default: return kids();
    }
  };
  return walk(doc.getElementsByTagName('office:text')[0] || doc.documentElement);
}

async function epubHtml(file) {
  const z = await unzip(file), box = z['META-INF/container.xml'];
  if (!box) throw new Error('This e-book has no table of contents, so it cannot be read.');
  if (z['META-INF/encryption.xml'] && /xmlenc#aes|adobe|sony|apple/i.test(decodeText(z['META-INF/encryption.xml']))) throw new Error('This e-book is copy-protected, so it cannot be converted.');
  const opfPath = parseXml(box).querySelector('rootfile').getAttribute('full-path'), opf = parseXml(z[opfPath]), dir = opfPath.replace(/[^/]*$/, '');
  const items = Object.fromEntries([...opf.getElementsByTagName('*')].filter(e => e.localName === 'item').map(e => [e.getAttribute('id'), decodeURIComponent(e.getAttribute('href'))]));
  const chapters = [];
  for (const ref of [...opf.getElementsByTagName('*')].filter(e => e.localName === 'itemref')) {
    const path = join(dir, items[ref.getAttribute('idref')] || ''), bytes = z[path];
    if (!bytes) continue;
    const page = new DOMParser().parseFromString(decodeText(bytes).replace(/<(title|script|style)\b([^>]*)\/>/g, '<$1$2></$1>'), 'text/html');
    for (const img of page.querySelectorAll('img, image')) {
      const src = img.getAttribute('src') || img.getAttribute('xlink:href') || img.getAttribute('href') || '', data = z[join(path.replace(/[^/]*$/, ''), decodeURIComponent(src))];
      if (data) { const n = page.createElement('img'); n.src = dataUrl(data, src); (img.closest('svg') || img).replaceWith(n); }
    }
    page.querySelectorAll('script, style, link').forEach(e => e.remove());
    chapters.push(page.body.innerHTML);
  }
  if (!chapters.length) throw new Error('No chapters were found in this e-book.');
  return chapters.join(BREAK);
}

async function pptxHtml(file) {
  const z = await unzip(file), num = p => +p.match(/(\d+)\.xml$/)[1];
  const slides = Object.keys(z).filter(p => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => num(a) - num(b));
  if (!slides.length) throw new Error('No slides were found in this presentation.');
  return slides.map((p, i) => `<h2>Slide ${i + 1}</h2>` + [...parseXml(z[p]).getElementsByTagName('a:p')].map(e => [...e.getElementsByTagName('a:t')].map(t => t.textContent).join('')).filter(t => t.trim()).map(t => `<p>${esc(t)}</p>`).join('')).join('\n');
}

export function rtfText(src) {
  const page = { 1255: 'windows-1255', 1251: 'windows-1251', 1250: 'windows-1250', 1253: 'windows-1253', 1254: 'windows-1254', 1256: 'windows-1256' }[/\\ansicpg(\d+)/.exec(src)?.[1]] || 'windows-1252';
  const table = new TextDecoder(page), stack = [];
  let out = '', skip = false, uc = 1, eat = 0;
  for (const m of src.matchAll(/\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi)) {
    const [, word, arg, hex, sym, brace, text] = m;
    if (brace === '{') stack.push([skip, uc]);
    else if (brace === '}') [skip, uc] = stack.pop() || [false, 1];
    else if (sym === '*') skip = true;
    else if (word && /^(fonttbl|colortbl|stylesheet|info|pict|header|footer|footnote|object|listtable|listoverridetable|generator|themedata)[lrf]?$/.test(word)) skip = true;
    else if (skip) continue;
    else if (word === 'uc') uc = +arg;
    else if (word === 'u') { out += String.fromCharCode((+arg + 65536) % 65536); eat = uc; }
    else if (word === 'par' || word === 'line' || word === 'row' || word === 'page' || word === 'sect') out += '\n';
    else if (word === 'tab' || word === 'cell') out += '\t';
    else if (word) out += { emdash: '\u2014', endash: '\u2013', lquote: '\u2018', rquote: '\u2019', ldblquote: '\u201c', rdblquote: '\u201d', bullet: '\u2022' }[word] || '';
    else if (hex) { if (eat) eat--; else out += table.decode(Uint8Array.of(parseInt(hex, 16))); }
    else if (sym) { if (eat) eat--; else out += { '~': '\u00a0', '\\': '\\', '{': '{', '}': '}', '\n': '\n', '_': '-' }[sym] || ''; }
    else if (text) { const t = text.slice(eat); eat = Math.max(0, eat - text.length); out += t; }
  }
  return out.replace(/[ \t]+\n/g, '\n').trim() + '\n';
}

/** Read a document into {html, own}; own = it brought its own styling. */
async function toHtml(file, from) {
  const text = async () => decodeText(new Uint8Array(await file.arrayBuffer())).replace(/^\ufeff/, '');
  const paras = t => t.split('\n').map(l => `<p>${esc(l) || '&nbsp;'}</p>`).join('\n');
  if (from === 'docx') {
    const mammoth = (await import('/vendor/mammoth.js')).default;
    try { return { html: (await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, { styleMap: ["br[type='page'] => hr.skc-break:fresh", 'u => u'] })).value }; }
    catch { throw new Error('This Word document could not be read. It may be damaged or protected with a password.'); }
  }
  if (from === 'odt') return { html: await odtHtml(file) };
  if (from === 'epub') return { html: await epubHtml(file) };
  if (from === 'pptx') return { html: await pptxHtml(file) };
  if (from === 'rtf') return { html: paras(rtfText(await text())) };
  if (from === 'md') return { html: (await import('/vendor/marked.js')).marked.parse((await text()).replace(/^---\n[\s\S]*?\n---\n/, '')) };
  if (from === 'txt') return { html: `<pre class="skc-plain">${esc(await text())}</pre>` };
  return { html: await text(), own: true };
}

const FONTS = { regular: 'OpenSans-Regular', bold: 'OpenSans-Bold', italic: 'OpenSans-Italic', both: 'OpenSans-BoldItalic', mono: 'Cousine-Regular' };
const face = (family, file, weight, style) => `@font-face{font-family:"${family}";src:url("${location.origin}/fonts/pdf/${file}.ttf");font-weight:${weight};font-style:${style}}`;
// The page is laid out with the same fonts that go into the PDF, so every word lands where the browser put it.
const layoutCss = face('SKC', FONTS.regular, 400, 'normal') + face('SKC', FONTS.bold, 700, 'normal') + face('SKC', FONTS.italic, 400, 'italic') + face('SKC', FONTS.both, 700, 'italic') + face('SKC Mono', FONTS.mono, '100 900', 'normal')
  + `html,body{margin:0!important;padding:0!important}body{overflow-wrap:break-word}*{font-family:SKC,sans-serif!important;letter-spacing:0!important;word-spacing:0!important;text-transform:none!important;font-kerning:none!important;font-variant-ligatures:none!important;font-synthesis:none!important;animation:none!important;transition:none!important}
pre,pre *,code,code *,kbd,samp,tt{font-family:"SKC Mono",monospace!important}.skc-plain{background:none;padding:0;margin:0}img{max-height:860px;object-fit:contain}li{list-style:none!important;position:relative}.skc-mark{position:absolute;inset-inline-start:-1.6em;width:1.3em;text-align:end;white-space:nowrap}.skc-break{border:0!important;margin:0!important;height:0}`;

/** Lay the document out in a hidden frame. No scripts run in it, and the site's security policy blocks anything it links to on other servers. */
async function frameFor({ html, own }, width) {
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
  frame.style.cssText = `position:absolute;left:-10000px;top:0;width:${width}px;height:900px;border:0;visibility:hidden`;
  const doc = new DOMParser().parseFromString(own ? html : `<!DOCTYPE html><html><head><style>${css}</style></head><body dir="auto">${html}</body></html>`, 'text/html');
  doc.querySelectorAll('script, noscript, meta[http-equiv], link, base').forEach(e => e.remove());
  if (own && !doc.querySelector('style')) doc.head.insertAdjacentHTML('afterbegin', `<style>${css}</style>`);
  for (const li of doc.querySelectorAll('li')) {
    const list = li.parentElement, box = li.querySelector(':scope > input[type=checkbox], :scope > p > input[type=checkbox]');
    const n = list?.localName === 'ol' ? (Number(list.getAttribute('start')) || 1) + [...list.children].filter(e => e.localName === 'li').indexOf(li) : 0;
    li.insertAdjacentHTML('afterbegin', `<span class="skc-mark">${box ? (box.hasAttribute('checked') ? '\u2611' : '\u2610') : n ? n + '.' : '\u2022'}</span>`);
    box?.remove();
  }
  for (const p of doc.querySelectorAll('body > p, body > h1, body > h2, body > h3, body > ul, body > ol, body > table, body > blockquote, td, li')) if (!p.hasAttribute('dir')) p.setAttribute('dir', 'auto');
  doc.head.insertAdjacentHTML('beforeend', `<style>${layoutCss}</style>`);
  frame.srcdoc = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
  // A font or picture that never answers must not hold up the whole document.
  const within = (p, ms) => Promise.race([p, new Promise(ok => setTimeout(ok, ms))]);
  const loaded = new Promise(ok => { frame.onload = ok; });
  document.body.append(frame);
  await within(loaded, 15000);
  const d = frame.contentDocument;
  await within(Promise.all(['400 12px SKC', '700 12px SKC', 'italic 400 12px SKC', 'italic 700 12px SKC', '400 12px "SKC Mono"'].map(f => d.fonts.load(f, 'a\u05d0'))), 10000);
  await within(Promise.all([...d.images].map(i => i.decode().catch(() => {}))), 10000);
  frame.style.height = d.documentElement.scrollHeight + 'px';
  return frame;
}

const HEBREW = /[\u0590-\u05ff]/, MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<' };

async function toPdf(source, title, { onProgress, signal } = {}) {
  const { PDFDocument, rgb, fontkit } = await import('/vendor/pdflib.js');
  const letter = /-(US|CA|MX|PH)\b/i.test(navigator.language), PW = letter ? 612 : 595.28, PH = letter ? 792 : 841.89, M = 54;
  const cssW = (PW - 2 * M) / .75;
  const frame = await frameFor(source, cssW);
  try {
    const d = frame.contentDocument, win = frame.contentWindow, pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit); pdf.setTitle(title); pdf.setCreator('SK Convert');
    const fonts = {};
    const load = async key => fonts[key] ||= await (async () => {
      const bytes = await (await fetch(`/fonts/pdf/${FONTS[key]}.ttf`)).arrayBuffer(), kit = fontkit.create(new Uint8Array(bytes));
      document.fonts.add(await new FontFace(key === 'mono' ? 'SKC Mono' : 'SKC', bytes.slice(0), { weight: /bold|both/.test(key) ? '700' : '400', style: /italic|both/.test(key) ? 'italic' : 'normal' }).load());
      return { pdf: await pdf.embedFont(bytes, { subset: true, features: { liga: false, clig: false, kern: false, calt: false } }), up: kit.ascent / (kit.ascent - kit.descent), has: text => !/[\u0591-\u05c7\u0300-\u036f]/.test(text) && [...text].every(c => kit.hasGlyphForCodePoint(c.codePointAt(0))) };
    })();
    const k = .75 * Math.min(1, cssW / d.documentElement.scrollWidth), pageH = (PH - 2 * M) / k;
    const colour = c => { const m = /rgba?\(([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)(?:[,/ ]+([\d.]+))?\)/.exec(c); return m ? { c: rgb(m[1] / 255, m[2] / 255, m[3] / 255), a: m[4] === undefined ? 1 : +m[4] } : { c: rgb(0, 0, 0), a: 0 }; };

    // 1. Collect what is drawn, with its place in the endless page.
    const boxes = [], words = [], pics = [], keep = [], breaks = [];
    for (const e of d.body.querySelectorAll('*')) {
      const st = win.getComputedStyle(e);
      if (e.classList.contains('skc-break') || /^(page|always|left|right)$/.test(st.breakBefore)) breaks.push(e.getBoundingClientRect().top);
      if (st.visibility === 'hidden' && !frame.style.visibility) continue;
      const r = e.getBoundingClientRect();
      if (!r.width && !r.height) continue;
      const bg = colour(st.backgroundColor);
      if (bg.a) boxes.push({ x: r.left, y: r.top, w: r.width, b: r.bottom, ...bg });
      for (const [side, x, y, w, h] of [['Top', r.left, r.top, r.width, 0], ['Bottom', r.left, r.bottom, r.width, 0], ['Left', r.left, r.top, 0, r.height], ['Right', r.right, r.top, 0, r.height]]) {
        const t = parseFloat(st[`border${side}Width`]);
        if (t && !/none|hidden/.test(st[`border${side}Style`])) { const c = colour(st[`border${side}Color`]); if (c.a) boxes.push({ x: x - (side === 'Right' ? t : 0), y: y - (side === 'Bottom' ? t : 0), w: w || t, b: (h ? y + h : y + (side === 'Bottom' ? 0 : t)), ...c }); }
      }
      if (e.localName === 'img' && e.naturalWidth) { pics.push({ e, x: r.left, y: r.top, w: r.width, h: r.height }); keep.push([r.top, r.bottom]); }
      if (/^H[1-6]$/.test(e.tagName)) keep.push([r.top, r.bottom + 45]);
      if (e.tagName === 'TR' && r.height < pageH / 4) keep.push([r.top, r.bottom]);
    }
    const walker = d.createTreeWalker(d.body, 4), range = d.createRange();
    for (let n; (n = walker.nextNode());) {
      if (!n.data.trim()) continue;
      const st = win.getComputedStyle(n.parentElement);
      if (st.display === 'none') continue;
      const size = parseFloat(st.fontSize), col = colour(st.color), mono = /Mono/.test(st.fontFamily), bold = +st.fontWeight >= 600, it = st.fontStyle !== 'normal';
      const look = { size, col, font: mono ? 'mono' : bold ? it ? 'both' : 'bold' : it ? 'italic' : 'regular', css: `${it ? 'italic ' : ''}${bold ? 700 : 400} SIZEpx ${mono ? '"SKC Mono"' : 'SKC'}, sans-serif`, line: /underline|line-through/.exec(st.textDecorationLine)?.[0] || (n.parentElement.closest('a[href], u') ? 'underline' : '') };
      const joinable = st.textAlign !== 'justify', { has } = await load(look.font);
      let last = null;
      for (const m of n.data.matchAll(/\S+/g)) {
        const end = m.index + m[0].length;
        range.setStart(n, m.index); range.setEnd(n, end);
        const rects = [...range.getClientRects()].filter(r => r.width);
        if (!rects.length) continue;
        const pieces = [];
        if (rects.length === 1) pieces.push([m[0], rects[0]]);
        else { // broken over two lines, or Hebrew touching Latin or punctuation: one piece per box the browser made
          for (let i = m.index; i < end;) {
            const step = n.data.codePointAt(i) > 0xffff ? 2 : 1;
            range.setStart(n, i); range.setEnd(n, i + step);
            const c = range.getBoundingClientRect(), x = (c.left + c.right) / 2, y = (c.top + c.bottom) / 2, ch = n.data.slice(i, i + step);
            const box = c.width ? rects.find(r => x >= r.left - .5 && x <= r.right + .5 && y >= r.top && y <= r.bottom) : null, prev = pieces[pieces.length - 1];
            if (prev && (!box || box === prev[1])) prev[0] += ch; else pieces.push([ch, box || rects[0]]);
            i += step;
          }
        }
        for (const [text, r] of pieces) {
          if (!r.width || !r.height) continue;
          const ltr = !HEBREW.test(text), plain = has(text);
          if (joinable && ltr && plain && last?.ltr && last.plain && Math.abs(last.y - r.top) < 1 && r.left > last.x + last.w - 1 && r.left - last.x - last.w < size * .6 && !/\s{2}|\t/.test(n.data.slice(last.end, m.index))) { last.text += ' ' + text; last.w = r.right - last.x; last.end = end; }
          else { words.push(last = { ...look, text, x: r.left, y: r.top, w: r.width, h: r.height, ltr, plain, end }); keep.push([r.top, r.bottom]); }
        }
      }
    }
    if (!words.length && !pics.length) throw new Error('There is nothing in this document to put on a page.');

    // 2. Cut into pages without slicing through a line, a picture or a short table row.
    keep.sort((a, b) => a[0] - b[0]); breaks.sort((a, b) => a - b);
    const bottom = Math.max(...keep.map(x => x[1])), cuts = [0];
    while (cuts.at(-1) + pageH < bottom || breaks.some(b => b > cuts.at(-1) + 1 && b < bottom - 1)) {
      const start = cuts.at(-1), forced = breaks.find(b => b > start + 1 && b <= start + pageH);
      let cut = forced ?? start + pageH;
      if (forced === undefined) for (let i = keep.length - 1; i >= 0; i--) { const [t, b] = keep[i]; if (t < cut - .5 && b > cut + .5 && t > start + 1 && b - t < pageH) cut = t; }
      cuts.push(cut);
    }
    const pages = cuts.map(() => pdf.addPage([PW, PH])), pageOf = y => { let i = cuts.length - 1; while (i && cuts[i] > y + .5) i--; return i; };
    const X = x => M + x * k, Y = (y, p) => PH - M - (y - cuts[p]) * k;

    // 3. Draw.
    const paper = colour(win.getComputedStyle(d.body).backgroundColor);
    if (paper.a) for (const p of pages) p.drawRectangle({ x: 0, y: 0, width: PW, height: PH, color: paper.c, opacity: paper.a });
    for (const b of boxes) for (let p = pageOf(b.y); p < pages.length && cuts[p] < b.b; p++) {
      const top = Math.max(b.y, cuts[p]), end = Math.min(b.b, cuts[p + 1] ?? Infinity);
      if (end > top) pages[p].drawRectangle({ x: X(b.x), y: Y(end, p), width: b.w * k, height: (end - top) * k, color: b.c, opacity: b.a });
    }
    for (const { e, x, y, w, h } of pics) {
      const c = newCanvas(Math.min(e.naturalWidth, 2400), Math.round(Math.min(e.naturalWidth, 2400) * e.naturalHeight / e.naturalWidth)), jpg = /^data:image\/jpe?g/.test(e.src);
      c.getContext('2d').drawImage(e, 0, 0, c.width, c.height);
      const bytes = await (await canvasBlob(c, jpg ? 'image/jpeg' : 'image/png', .9)).arrayBuffer(), img = jpg ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes), p = pageOf(y);
      const s = Math.min(w / c.width, h / c.height);
      pages[p].drawImage(img, { x: X(x + (w - c.width * s) / 2), y: Y(y + (h + c.height * s) / 2, p), width: c.width * s * k, height: c.height * s * k });
    }
    const stamps = {};
    let drawnAsPicture = 0;
    for (const [i, t] of words.entries()) {
      if (i % 400 === 0) { signal?.throwIfAborted(); onProgress?.(i / words.length); await new Promise(ok => setTimeout(ok)); }
      const f = await load(t.font), p = pageOf(t.y), base = t.y + t.h * f.up, page = pages[p];
      if (t.plain && (t.ltr || !/[A-Za-z0-9]/.test(t.text))) {
        // The font engine puts Hebrew letters in reading order itself, but does not flip brackets.
        const s = t.ltr ? t.text : t.text.replace(/[()[\]{}<>]/g, c => MIRROR[c]);
        page.drawText(s, { x: X(t.x), y: Y(base, p), size: t.size * k, font: f.pdf, color: t.col.c, opacity: t.col.a });
      } else {
        // Letters the fonts lack, vowel points, and mixed-direction words: let the browser draw them as a small picture.
        drawnAsPicture++;
        const key = [t.text, t.css, t.size, JSON.stringify(t.col)].join('|'), Z = 4, side = Math.ceil(t.size * .3);
        const s = stamps[key] ||= await (async () => {
          const c = newCanvas(Math.ceil((t.w + 2 * side) * Z), Math.ceil(t.h * 1.4 * Z)), g = c.getContext('2d');
          g.scale(Z, Z); g.font = t.css.replace('SIZE', t.size); g.direction = t.ltr ? 'ltr' : 'rtl'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
          g.fillStyle = `rgb(${t.col.c.red * 255},${t.col.c.green * 255},${t.col.c.blue * 255})`;
          g.fillText(t.text, side, t.h * (.2 + f.up));
          return pdf.embedPng(await (await canvasBlob(c, 'image/png')).arrayBuffer());
        })();
        page.drawImage(s, { x: X(t.x - side), y: Y(t.y - t.h * .2 + s.height / Z, p), width: s.width / Z * k, height: s.height / Z * k });
      }
      if (t.line) { const y = Y(t.line === 'underline' ? base + t.size * .12 : base - t.size * .28, p); page.drawLine({ start: { x: X(t.x), y }, end: { x: X(t.x + t.w), y }, thickness: Math.max(.5, t.size * .055) * k, color: t.col.c }); }
    }
    return { blob: new Blob([await pdf.save()], { type: 'application/pdf' }), note: drawnAsPicture ? `${drawnAsPicture} ${drawnAsPicture === 1 ? 'word uses' : 'words use'} letters outside the built-in fonts and ${drawnAsPicture === 1 ? 'was' : 'were'} drawn as pictures, so ${drawnAsPicture === 1 ? 'it' : 'they'} cannot be searched.` : '' };
  } finally { frame.remove(); }
}

async function toText(source) {
  const frame = await frameFor(source, 800);
  try {
    frame.style.visibility = 'visible'; // innerText skips hidden pages
    frame.contentDocument.querySelectorAll('style').forEach((s, i, all) => { if (i === all.length - 1) s.textContent += '.skc-mark{position:static;width:auto;margin-inline-end:.4em}'; });
    return frame.contentDocument.body.innerText.replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  } finally { frame.remove(); }
}

async function toMarkdown({ html }) {
  const Turndown = (await import('/vendor/turndown.js')).default;
  const td = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' });
  td.remove(['script', 'style', 'title']);
  td.addRule('table', { filter: 'table', replacement: (_, table) => {
    const rows = [...table.rows].map(r => [...r.cells].map(c => c.textContent.trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|')));
    if (!rows.length) return '';
    const n = Math.max(...rows.map(r => r.length)), line = r => `| ${Array.from({ length: n }, (_, i) => r[i] || '').join(' | ')} |`;
    return `\n\n${line(rows[0])}\n|${' --- |'.repeat(n)}\n${rows.slice(1).map(line).join('\n')}\n\n`;
  } });
  return td.turndown(new DOMParser().parseFromString(html, 'text/html').body).trim() + '\n';
}

let pdfjs;
async function openPdf(file) {
  if (!pdfjs) { pdfjs = await import('/vendor/pdfjs/pdf.js'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.js'; }
  try {
    return await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/', wasmUrl: '/vendor/pdfjs/wasm/', iccUrl: '/vendor/pdfjs/iccs/', isEvalSupported: false }).promise;
  } catch (e) { throw new Error(e.name === 'PasswordException' ? 'This PDF is protected with a password. Save a copy without the password first.' : 'This PDF could not be opened. It may be damaged.'); }
}
async function fromPdf(file, to, opts, { onProgress, signal }) {
  const pdf = await openPdf(file), out = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      signal?.throwIfAborted();
      const page = await pdf.getPage(i);
      if (to === 'txt') out.push((await page.getTextContent()).items.map(t => (t.str || '') + (t.hasEOL ? '\n' : '')).join('').trim());
      else {
        const one = page.getViewport({ scale: 1 }), dpi = { small: 96, balanced: 150, high: 300 }[opts.quality || 'balanced'];
        const view = page.getViewport({ scale: Math.min(opts.longest ? opts.longest / Math.max(one.width, one.height) : dpi / 72, Math.sqrt(40e6 / (one.width * one.height))) }); // at most 40 million pixels a page
        const c = newCanvas(Math.round(view.width), Math.round(view.height));
        await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: view, background: '#fff' }).promise;
        out.push({ blob: await canvasBlob(c, to === 'jpg' ? 'image/jpeg' : 'image/png', { small: .7, balanced: .85, high: .93 }[opts.quality || 'balanced']), name: pdf.numPages > 1 ? `page ${String(i).padStart(String(pdf.numPages).length, '0')}` : '' });
      }
      page.cleanup();
      onProgress?.(i / pdf.numPages);
    }
  } finally { pdf.destroy?.(); pdf.loadingTask?.destroy?.(); }
  if (to !== 'txt') return out;
  if (!out.some(Boolean)) throw new Error('This PDF holds pictures of pages, not text, so there is no text to take out. It would need OCR, which this site does not do.');
  return { blob: new Blob([out.join('\n\n') + '\n'], { type: 'text/plain' }) };
}

export async function convertDocument(file, from, to, opts, ctx) {
  if (from === 'pdf') return fromPdf(file, to, opts, ctx);
  const title = baseOf(file.name), source = await toHtml(file, from);
  if (to === 'pdf') return toPdf(source, title, ctx);
  if (to === 'txt') return { blob: new Blob([from === 'rtf' ? rtfText(decodeText(new Uint8Array(await file.arrayBuffer()))) : await toText(source)], { type: 'text/plain' }) };
  if (to === 'md') return { blob: new Blob([await toMarkdown(source)], { type: 'text/markdown' }) };
  return { blob: new Blob([`<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(title)}</title>\n<style>${css}body{max-width:46rem;margin:2rem auto;padding:0 1rem;font-family:system-ui,sans-serif}.skc-plain{background:none}</style></head>\n<body dir="auto">\n${source.html}\n</body></html>\n`], { type: 'text/html' }) };
}
