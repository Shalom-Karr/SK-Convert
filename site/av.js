// Video, audio and animated GIF through ffmpeg compiled to WebAssembly.
const MIME = {
  mp4: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mov: 'video/quicktime', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv', mpg: 'video/mpeg', gif: 'image/gif',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg', opus: 'audio/ogg', aiff: 'audio/aiff', png: 'image/png',
};
const ENGINE_BYTES = 12.3e6, CORES = navigator.hardwareConcurrency || 2;
// The engine that uses all processor cores is about five times as fast, but it sets aside almost 2 GB while it runs (measured),
// so it is only for computers with 8 GB or more, one job at a time.
const touch = navigator.maxTouchPoints > 1 && /Mac|iPhone|iPad|Android/.test(navigator.userAgent);
let threaded = globalThis.crossOriginIsolated === true && !touch && CORES >= 4 && (navigator.deviceMemory || (CORES >= 8 ? 8 : 4)) >= 8;
const base = many => many ? '/vendor/ffmpeg-mt/' : '/vendor/ffmpeg/';

const engines = {};
let turn = Promise.resolve();
/** Download, unpack and compile an engine once per visit; many = the many-core one. */
export function loadEngine(many, onProgress) {
  return engines[many] ||= (async () => {
    if (typeof WebAssembly === 'undefined') throw new Error('This browser cannot run the video engine. A current Chrome, Edge, Firefox or Safari can.');
    const res = await fetch(base(many) + 'ffmpeg-core.wasm.bin');
    if (!res.ok) throw new Error('The video engine could not be downloaded. Check the connection and try again.');
    const reader = res.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); got += value.length;
      onProgress?.(Math.min(1, got / ENGINE_BYTES));
    }
    let bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    if (bytes[0] === 0x1f) bytes = (await import('/vendor/fflate.js')).gunzipSync(bytes);
    return WebAssembly.compile(bytes);
  })().catch(e => { delete engines[many]; throw e; });
}

function plan(probe, from, to, { quality = 'balanced', longest = 0 }, many) {
  const q = { small: 0, balanced: 1, high: 2 }[quality];
  const pic = s => s.disposition?.attached_pic;
  const v = probe.streams.find(s => s.codec_type === 'video' && !pic(s)), a = probe.streams.find(s => s.codec_type === 'audio');
  const cover = probe.streams.find(s => s.codec_type === 'video' && pic(s));
  if (!v && !a) throw explain(probe.log);
  const duration = Number(probe.format.duration) || Math.max(0, ...probe.streams.map(s => Number(s.duration) || 0));
  const out = `/out.${to}`,
    // The many-core engine has 64 threads in all; ffmpeg fails if reading, filters and x264 together ask for more.
    job = (runs, note) => ({ runs: many ? runs.map(r => ['-filter_threads', 2, '-filter_complex_threads', 2, '-threads', Math.min(CORES, 4), ...r.slice(0, -1), '-threads', Math.min(CORES, 12), r.at(-1)]) : runs, output: out, mime: MIME[to], duration, note });
  const fit = longest
    ? `scale=w='min(${longest},iw)':h='min(${longest},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`
    : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';

  const AUDIO = {
    mp3: ['-c:a', 'libmp3lame', '-q:a', [6, 3, 0][q]], m4a: ['-c:a', 'aac', '-b:a', ['96k', '160k', '256k'][q], '-movflags', '+faststart'],
    wav: ['-c:a', Number(a?.bits_per_raw_sample) > 16 ? 'pcm_s24le' : 'pcm_s16le'], flac: ['-c:a', 'flac'],
    ogg: ['-c:a', 'libvorbis', '-q:a', [2, 5, 8][q]], opus: ['-c:a', 'libopus', '-b:a', ['64k', '128k', '192k'][q]],
    aiff: ['-c:a', Number(a?.bits_per_raw_sample) > 16 ? 'pcm_s24be' : 'pcm_s16be'],
  };
  if (AUDIO[to]) {
    if (!a) throw new Error('This video has no sound in it, so there is no audio to take out.');
    const art = cover && ['mp3', 'm4a', 'flac'].includes(to) && ['mjpeg', 'png'].includes(cover.codec_name);
    return job([['-i', '%in%', '-map', '0:a:0', ...(art ? ['-map', `0:${cover.index}`, '-c:v', 'copy', '-disposition:v:0', 'attached_pic'] : ['-vn']), '-sn', '-dn', ...AUDIO[to], out]]);
  }
  if (!v) throw new Error('There is no picture in this file, only sound. Choose an audio format instead.');
  if (to === 'png') return job([['-i', '%in%', '-map', '0:v:0', '-frames:v', '1', '-update', '1', out]]);
  if (to === 'gif') {
    const side = Math.min(longest || 1e9, [320, 480, 720][q]);
    const base = `fps=${[8, 12, 15][q]},scale=iw*max(1\\,sar):ih/min(1\\,sar),setsar=1,scale=w='min(${side},iw)':h='min(${side},ih)':force_original_aspect_ratio=decrease:flags=lanczos`;
    // Two passes: the one-pass filter would hold every frame of the video in memory.
    return job([['-i', '%in%', '-map', '0:v:0', '-vf', `${base},palettegen=stats_mode=diff`, '-update', '1', '/palette.png'],
      ['-i', '%in%', '-i', '/palette.png', '-filter_complex', `[0:v:0]${base}[x];[x][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle`, '-loop', '0', out]]);
  }

  const H264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', [29, 23, 18][q], '-pix_fmt', 'yuv420p'];
  const VIDEO = {
    mp4: H264, mov: H264, mkv: H264,
    webm: ['-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', 5, '-crf', [32, 20, 10][q], '-b:v', ['700k', '2M', '6M'][q], '-pix_fmt', 'yuv420p'],
    avi: ['-c:v', 'mpeg4', '-vtag', 'xvid', '-q:v', [8, 5, 2][q], '-pix_fmt', 'yuv420p'], wmv: ['-c:v', 'wmv2', '-q:v', [8, 5, 2][q], '-pix_fmt', 'yuv420p'],
    mpg: ['-c:v', 'mpeg2video', '-q:v', [8, 5, 2][q], '-pix_fmt', 'yuv420p'],
  };
  const SOUND = { webm: ['-c:a', 'libopus', '-b:a', '128k'], avi: ['-c:a', 'libmp3lame', '-q:a', 3], wmv: ['-c:a', 'wmav2', '-b:a', '160k'], mpg: ['-c:a', 'mp2', '-b:a', '192k', '-ar', 48000] };
  const box = ['mp4', 'mov', 'mkv'].includes(to);
  // Same codec, new container: copy the streams untouched. Seconds instead of minutes, and no quality loss.
  const copyV = box && to !== from && q > 0 && !longest && v.codec_name === 'h264' && v.pix_fmt === 'yuv420p' && ['mkv', 'mov', 'mp4', 'flv', 'ts', '3gp'].includes(from);
  const copyA = box && a && ['aac', 'mp3'].includes(a.codec_name) && copyV;
  return job([['-i', '%in%', '-map', `0:${v.index}`, ...(a ? ['-map', `0:${a.index}`] : []), '-sn', '-dn',
    ...(copyV ? ['-c:v', 'copy'] : [...VIDEO[to], '-vf', fit]),
    ...(a ? copyA ? ['-c:a', 'copy'] : SOUND[to] || ['-c:a', 'aac', '-b:a', ['96k', '160k', '256k'][q]] : []),
    ...(['mp4', 'mov'].includes(to) ? ['-movflags', '+faststart'] : []), '-max_muxing_queue_size', 1024, out]],
  copyV ? 'Picture copied without re-encoding, so nothing was lost.' : '');
}

function explain(log = []) {
  const t = log.join('\n');
  const why = /moov atom not found/i.test(t) ? 'The file is incomplete: its index is missing. This happens when a recording or download stopped early.'
    : /encrypted|drm|protected/i.test(t) ? 'The file looks copy-protected, so it cannot be converted.'
    : /memory|Cannot allocate|out of bounds/i.test(t) ? 'The browser ran out of memory. Try a smaller size, a lower quality, or a computer instead of a phone.'
    : /opening encoder/i.test(t) ? 'The engine could not start writing this type from this file. Another target may work.'
    : /Decoder .* not found|Unknown decoder|unknown codec|could not find codec/i.test(t) ? 'It uses a codec this engine cannot read.'
    : /Invalid data|Invalid argument|End of file|Error opening input/i.test(t) ? 'The file is damaged or is not really a media file.' : 'The engine could not convert this file.';
  const last = log.filter(l => /error|invalid|unknown|unsupported|not found|failed/i.test(l)).pop();
  return Object.assign(new Error(why), { detail: last });
}

/** Convert one file. Resolves to {blob, note}. */
export async function convertMedia(file, from, to, opts, ctx) {
  // Sound and stills gain nothing from many cores, and that engine takes a second to start.
  if (!threaded || !['mp4', 'webm', 'mkv', 'mov', 'avi', 'wmv', 'mpg', 'gif'].includes(to)) return attempt(false, file, from, to, opts, ctx);
  // One file at a time here: it already uses every core.
  const mine = turn;
  let release;
  turn = new Promise(ok => { release = ok; });
  try {
    ctx.onStage?.('Waiting for the file before it');
    await mine;
    ctx.signal?.throwIfAborted();
    if (threaded) try { return await attempt(true, file, from, to, opts, ctx); } catch (e) {
      if (!e.engine && !e.early) throw e;
      console.warn('The many-core engine gave up, using the single-core one.', e);
      if (e.engine) threaded = false;
    }
    return await attempt(false, file, from, to, opts, ctx);
  } finally { release(); }
}

async function attempt(many, file, from, to, opts, { signal, onProgress = () => {}, onStage = () => {} }) {
  onStage('Getting the video engine (12 MB, once)');
  const module = await loadEngine(many, p => onProgress(null, p));
  signal?.throwIfAborted();
  onStage('Reading the file');
  const worker = new Worker('/av-worker.js');
  let note = '', watchdog, moved = false;
  try {
    return await new Promise((resolve, reject) => {
      signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
      const broken = e => reject(Object.assign(e, { engine: true }));
      // Threads can lock up; without a sign of life for a minute, the single-core engine takes over.
      const alive = () => { clearTimeout(watchdog); if (many) watchdog = setTimeout(() => broken(new Error('The video engine stopped responding.')), 60000); };
      alive();
      worker.onerror = e => broken(explain([e.message || '']));
      worker.onmessage = ({ data }) => {
        alive();
        if (data.probe) {
          try { const p = plan(data.probe, from, to, opts, many); note = p.note; onStage('Converting'); worker.postMessage({ ...p, runs: p.runs.map(r => r.map(String)) }); } catch (e) { reject(e); }
        } else if ('progress' in data) { moved ||= data.seconds > 5; onProgress(data.progress, null, data.seconds); }
        else if (data.done) resolve({ blob: data.done, note });
        else if (data.error === 'ffmpeg') reject(Object.assign(explain(data.log), { early: !moved })); else broken(explain([data.error]));
      };
      worker.postMessage({ module, base: base(many), file, ext: from });
    });
  } finally { clearTimeout(watchdog); worker.terminate(); }
}
