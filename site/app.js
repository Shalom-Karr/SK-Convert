import { FORMATS, KINDS, targetsFor, targetLabel, detect, extOf } from '/formats.js';
import { convert } from '/convert.js';
import { callWorker } from '/worker-call.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const size = n => n < 1024 ? `${n} bytes` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(1)} GB`;
const time = s => s < 60 ? `${Math.max(1, Math.round(s))} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
// Several files at once makes up for the engine using one processor core per file.
const LANES = phone ? 1 : Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2)));
const rows = [];
let running = null, seq = 0;

function sizeWarning(file, id) {
  const media = ['video', 'audio'].includes(FORMATS[id][0]), soft = (phone ? media ? 300 : 80 : media ? 1500 : 400) * 1e6;
  if (!media && file.size > 2e9) return { refuse: `${size(file.size)} is more than a browser can open at once for this type (the limit is about 2 GB).` };
  if (file.size > soft) return { warn: `${size(file.size)} is a lot for ${phone ? 'a phone browser' : 'a browser tab'}. The result has to fit in memory${media ? phone ? '' : ', about 2 GB at most' : ''}, so it may be slow or stop before the end.` };
  return {};
}

async function add(files) {
  const fresh = [];
  for (const file of files) {
    if (/^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(file.name)) continue;
    const r = { key: ++seq, file, state: 'ready' };
    let d;
    try { d = await detect(file); } catch { d = { refuse: 'This file could not be read. It may have been moved, or it is a folder.' }; }
    if (d.id) { Object.assign(r, { id: d.id, note: d.note, to: targetsFor(d.id)[0] }, sizeWarning(file, d.id)); }
    if (d.refuse || r.refuse) Object.assign(r, { state: 'refused', error: d.refuse || r.refuse });
    rows.push(r); fresh.push(r);
  }
  if (fresh.length) draw();
}

/** Dropped folders are opened, however deep. */
async function filesFrom(transfer) {
  const entries = [...transfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some(e => e.isDirectory)) return [...transfer.files];
  const out = [];
  const visit = async e => {
    if (e.isFile) return out.push(await new Promise((ok, no) => e.file(ok, no)));
    const reader = e.createReader();
    for (let batch; (batch = await new Promise((ok, no) => reader.readEntries(ok, no))).length;) for (const x of batch) await visit(x);
  };
  for (const e of entries) await visit(e).catch(() => {});
  return out;
}

const options = (from, list, chosen) => list.map(t => el('option', { value: t, textContent: targetLabel(from, t), selected: t === chosen }));
function setTarget(r, to) { r.to = to; reset(r); }
function reset(r) {
  if (r.state === 'refused' || r.state === 'working' || r.state === 'waiting') return;
  r.out?.forEach(f => URL.revokeObjectURL(f.url)); if (r.zipUrl) URL.revokeObjectURL(r.zipUrl);
  Object.assign(r, { state: 'ready', out: null, zipUrl: null, error: '', p: 0, result: '' });
}
function remove(r) { r.stop?.abort(); reset(r); rows.splice(rows.indexOf(r), 1); draw(); }

function draw() {
  document.body.classList.toggle('busy', rows.length > 0);
  $('work').hidden = !rows.length;
  $('pick').textContent = rows.length ? 'Add files' : 'Choose files';
  const focus = document.activeElement?.id, box = $('groups');
  box.replaceChildren();
  for (const [kind, title] of [...Object.entries(KINDS), [undefined, 'Cannot be converted here']]) {
    const mine = rows.filter(r => (r.state === 'refused' ? undefined : FORMATS[r.id][0]) === kind);
    if (!mine.length) continue;
    const head = el('div', { className: 'group-head' }, el('h2', { textContent: title }));
    if (kind && mine.length > 1) {
      const common = [...new Set(mine.flatMap(r => targetsFor(r.id)))], all = el('select', { id: 'all-' + kind }, el('option', { value: '', textContent: 'Choose for all' }), ...options('', common, mine.every(r => r.to === mine[0].to) ? mine[0].to : ''));
      all.disabled = !!running;
      all.onchange = () => { if (!all.value) return; mine.filter(r => targetsFor(r.id).includes(all.value)).forEach(r => setTarget(r, all.value)); draw(); };
      head.append(el('label', {}, 'Turn all into', all));
    }
    box.append(el('section', { className: 'group' }, head, el('ul', { className: 'rows' }, ...mine.map(drawRow))));
  }
  if (focus) $(focus)?.focus();
  bar();
}

function drawRow(r) {
  const from = '.' + (extOf(r.file.name) || r.id || '?'), swap = el('div', { className: 'swap', ariaHidden: 'true' }, el('span', { className: 'was', textContent: from.slice(0, 6) }), el('span', { className: 'now' }));
  r.ui = { li: el('li', { className: 'row' + (r.state === 'refused' ? ' refused' : '') }), swap, info: el('div', { className: 'info' }), act: el('div', { className: 'act' }) };
  const to = el('div', { className: 'to' });
  if (r.id && r.state !== 'refused') {
    const s = el('select', { id: 'to-' + r.key, ariaLabel: `Turn ${r.file.name} into` }, ...options(r.id, targetsFor(r.id), r.to));
    s.disabled = r.state === 'working' || r.state === 'waiting';
    s.onchange = () => { setTarget(r, s.value); draw(); };
    to.append(s);
  }
  r.ui.li.append(swap, el('div', {}, el('div', { className: 'name', textContent: r.file.name }), r.ui.info), to, r.ui.act);
  if (r.out?.length > 1) r.ui.li.append(el('details', {}, el('summary', { textContent: `Download one of the ${r.out.length} files` }), el('ul', {}, ...r.out.slice(0, 500).map(f => el('li', {}, el('a', { href: f.url, download: f.name.split('/').pop(), textContent: f.name }))))));
  paint(r);
  return r.ui.li;
}

/** Update one row in place while it works. */
function paint(r) {
  const { swap, info, act } = r.ui, p = r.state === 'done' ? 1 : r.state === 'working' ? r.p || 0 : 0;
  swap.style.setProperty('--p', p);
  swap.classList.toggle('moving', r.state === 'working');
  swap.lastChild.textContent = ('.' + (r.to === 'files' ? 'files' : r.to || '')).slice(0, 6);
  info.className = 'info' + (r.error ? ' bad' : r.warn && r.state === 'ready' ? ' warn' : '');
  info.removeAttribute('role');
  if (r.state === 'working') { info.setAttribute('role', 'progressbar'); info.setAttribute('aria-label', r.file.name); r.p ? info.setAttribute('aria-valuenow', Math.round(r.p * 100)) : info.removeAttribute('aria-valuenow'); }
  info.textContent = {
    ready: [size(r.file.size), r.note, r.warn].filter(Boolean).join('. '), refused: r.error, waiting: 'Waiting', cancelled: 'Cancelled',
    error: [r.error, r.detail && `(${r.detail})`].filter(Boolean).join(' '), done: r.result,
    working: [r.stage || 'Working', r.p ? `${Math.floor(r.p * 100)}%` : r.enginePart ? `${Math.round(r.enginePart * 100)}%` : r.seconds ? `${time(r.seconds)} done` : '', r.p > .03 && r.began ? `about ${time((performance.now() - r.began) / 1000 / r.p * (1 - r.p))} left` : ''].filter(Boolean).join(', '),
  }[r.state];
  const want = r.state + (r.zipUrl || '');
  if (act.dataset.shows === want) return;
  act.dataset.shows = want;
  const button = (text, run) => el('button', { type: 'button', className: 'plain', textContent: text, ariaLabel: `${text} ${r.file.name}`, onclick: run });
  act.replaceChildren(...{
    done: () => [r.out.length === 1 ? el('a', { className: 'dl', href: r.out[0].url, download: r.out[0].name, textContent: 'Download' }) : Object.assign(button('Download ZIP', () => saveZip([r], `${r.file.name.replace(/\.[^.]+$/, '')}.zip`)), { className: 'dl' }), button('Remove', () => remove(r))],
    working: () => [button('Cancel', () => r.stop.abort())], waiting: () => [button('Cancel', () => { r.state = 'cancelled'; draw(); })],
    error: () => [button('Try again', () => { reset(r); draw(); start(); }), button('Remove', () => remove(r))],
    cancelled: () => [button('Try again', () => { reset(r); draw(); start(); }), button('Remove', () => remove(r))],
  }[r.state]?.() || [button('Remove', () => remove(r))]);
}

const joinable = () => rows.filter(r => r.state !== 'refused' && FORMATS[r.id][0] === 'image' && r.to === 'pdf');
function bar() {
  const ready = rows.filter(r => r.state === 'ready'), done = rows.filter(r => r.state === 'done'), bad = rows.filter(r => r.state === 'error').length, busy = rows.filter(r => r.state === 'working' || r.state === 'waiting').length;
  const live = rows.filter(r => r.state !== 'refused'), kinds = new Set(live.map(r => FORMATS[r.id][0])), sizes = live.some(r => FORMATS[r.id][0] === 'image' || r.to === 'gif' || targetsFor(r.id)[0] !== r.to && FORMATS[r.id][0] === 'doc' && ['jpg', 'png'].includes(r.to) || FORMATS[r.id][0] === 'video' && FORMATS[r.to]?.[0] === 'video' || ['jpg', 'png'].includes(r.to));
  $('go').hidden = !!running || !ready.length;
  $('go').textContent = `Convert ${plural(ready.length, 'file')}`;
  $('stop').hidden = !running;
  $('zip').hidden = !!running || done.reduce((n, r) => n + r.out.length, 0) < 2;
  $('qualityBox').hidden = !(kinds.has('video') || kinds.has('audio') || kinds.has('image') || sizes);
  $('sizeBox').hidden = !sizes;
  $('joinBox').hidden = joinable().length < 2;
  for (const id of ['quality', 'longest', 'join']) $(id).disabled = !!running;
  $('summary').textContent = running ? `${done.length} of ${done.length + bad + busy} done${bad ? `, ${bad} failed` : ''}`
    : done.length || bad ? `${plural(done.length, 'file')} converted${bad ? `, ${bad} failed` : ''}.` : ready.length || !rows.length ? '' : 'None of these files can be converted here.';
  document.title = running ? `${done.length}/${done.length + bad + busy} converting` : 'SK Convert: change file types in your browser, nothing uploaded';
}

async function run(r, opts) {
  r.stop = new AbortController(); r.state = 'working'; r.began = 0; r.p = 0; r.stage = ''; r.enginePart = 0; r.seconds = 0;
  draw();
  let last = 0;
  const ctx = {
    signal: r.stop.signal,
    onStage(t) { r.stage = t; r.enginePart = 0; r.began = 0; paint(r); },
    onProgress(p, enginePart, seconds) {
      r.began ||= performance.now(); r.p = Math.max(r.p, p || 0); r.enginePart = enginePart; r.seconds = seconds;
      if (performance.now() - last > 100) { last = performance.now(); paint(r); }
    },
  };
  try {
    const { files, note } = r.joined ? { files: [{ name: r.joined.length > 1 ? 'pictures.pdf' : 'picture.pdf', blob: await (await import('/image.js')).imagesToPdf(r.joined.map(x => ({ file: x.file, from: x.id })), opts, ctx) }] } : await convert(r.file, r.id, r.to, opts, ctx);
    r.out = files.map(f => ({ ...f, url: URL.createObjectURL(f.blob) }));
    r.result = [r.joined && `${r.joined.length} pictures in one PDF`, `${size(r.file.size)} became ${files.length > 1 ? plural(files.length, 'file') + ', ' : ''}${size(files.reduce((n, f) => n + f.blob.size, 0))}`, note].filter(Boolean).slice(r.joined ? 0 : 0).join('. ');
    r.state = 'done';
  } catch (e) {
    if (r.stop.signal.aborted) r.state = 'cancelled';
    else { console.error(e); r.state = 'error'; r.error = e.message || 'Something went wrong with this file.'; r.detail = e.detail; }
  }
  draw();
}

async function start() {
  if (running) return;
  const opts = { quality: $('quality').value, longest: +$('longest').value };
  const lanes = running = { cancelled: false };
  if ($('join').checked && joinable().filter(r => r.state === 'ready').length > 1) {
    const [first, ...rest] = joinable().filter(r => r.state === 'ready');
    first.joined = [first, ...rest];
    rest.forEach(r => rows.splice(rows.indexOf(r), 1));
  }
  const queue = rows.filter(r => r.state === 'ready');
  queue.forEach(r => { r.state = 'waiting'; });
  draw();
  await Promise.all(Array.from({ length: LANES }, async () => { for (let r; !lanes.cancelled && (r = queue.shift());) if (r.state === 'waiting' && rows.includes(r)) await run(r, opts); }));
  running = null;
  draw();
}

async function saveZip(list, name) {
  const used = new Set(), files = [];
  for (const r of list) for (const f of r.out) {
    const dir = r.out.length > 1 && list.length > 1 ? r.file.name.replace(/\.[^.]+$/, '') + '/' : '';
    let n = dir + f.name;
    for (let i = 2; used.has(n.toLowerCase()); i++) n = dir + f.name.replace(/(\.[^.]*)?$/, ` (${i})$1`);
    used.add(n.toLowerCase()); files.push({ name: n, blob: f.blob });
  }
  $('summary').textContent = 'Packing the ZIP';
  try {
    const url = URL.createObjectURL(await callWorker('zip', [files]));
    el('a', { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 120000);
    bar();
  } catch (e) { $('summary').textContent = e.message; }
}

$('pick').onclick = () => $('input').click();
$('input').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; await add(f); };
$('go').onclick = start;
$('stop').onclick = () => { if (running) running.cancelled = true; rows.forEach(r => { if (r.state === 'waiting') r.state = 'cancelled'; r.state === 'working' && r.stop.abort(); }); draw(); };
$('zip').onclick = () => saveZip(rows.filter(r => r.state === 'done'), 'converted.zip');
$('clear').onclick = () => { $('stop').onclick(); rows.slice().forEach(r => { r.stop?.abort(); reset(r); }); rows.length = 0; draw(); $('pick').focus(); };
for (const id of ['quality', 'longest', 'join']) $(id).onchange = () => { rows.forEach(r => { if (['done', 'error'].includes(r.state) && !r.joined && ['image', 'video', 'audio'].includes(FORMATS[r.id][0])) reset(r); }); draw(); };

let depth = 0;
const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', e => { if (hasFiles(e)) { depth++; document.body.classList.add('over'); } });
addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('over'); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('drop', async e => { if (!hasFiles(e)) return; e.preventDefault(); depth = 0; document.body.classList.remove('over'); await add(await filesFrom(e.dataTransfer)); });
addEventListener('beforeunload', e => { if (running) e.preventDefault(); });

$('typeList').append(...Object.entries(KINDS).map(([kind, title]) => {
  const ids = Object.keys(FORMATS).filter(f => FORMATS[f][0] === kind), order = kind === 'doc' ? [] : ids, to = [...new Set(ids.flatMap(targetsFor))].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  return el('div', { className: 'type' }, el('h3', { textContent: title }),
    el('p', {}, el('b', { textContent: 'From' }), ids.map(i => ({ bz2: 'TAR.BZ2', xz: 'TAR.XZ', tgz: 'TAR.GZ' })[i] || i.toUpperCase()).join(', ')), el('p', {}, el('b', { textContent: 'To' }), to.map(t => targetLabel('', t)).join(', ')));
}));
