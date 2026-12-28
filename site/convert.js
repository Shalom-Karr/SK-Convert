// Sends each file to the part of the site that can convert it. Heavy parts load only when first needed.
import { FORMATS, baseOf } from '/formats.js';
import { callWorker } from '/worker-call.js';

/**
 * Convert one file. Resolves to {files: [{name, blob}], note}; several files when the input has several pages, sheets or entries.
 * ctx: {signal, onProgress(fraction|null, engineFraction, seconds), onStage(text)}
 */
export async function convert(file, from, to, opts = {}, ctx = {}) {
  const kind = FORMATS[from][0], { signal } = ctx, base = baseOf(file.name);
  let r;
  if (kind === 'video' || kind === 'audio' || (from === 'gif' && ['mp4', 'webm'].includes(to))) r = await (await import('/av.js')).convertMedia(file, from, to, opts, ctx);
  else if (kind === 'image') r = await (await import('/image.js')).convertImage(file, from, to, opts, ctx);
  else if (kind === 'doc') r = await (await import('/document.js')).convertDocument(file, from, to, opts, ctx);
  else if (['7z', 'rar', 'bz2', 'xz'].includes(from)) r = await callWorker('archive', [file, from, to, await (await import('/archive.js')).openArchive(file, signal)], signal);
  else r = await callWorker(kind, [file, from, to], signal);
  signal?.throwIfAborted();
  const list = Array.isArray(r) ? r : [r];
  const ext = { tgz: 'tar.gz' }[to] || to;
  return {
    note: list[0].note || '',
    files: list.map(f => ({ blob: f.blob, name: f.path || `${base}${f.name ? ' - ' + f.name.replace(/[\\/:*?"<>|]/g, '_') : ''}.${f.ext || ext}` })),
  };
}
