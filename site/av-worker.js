// Runs one ffmpeg job in its own worker, so memory is freed afterwards and Cancel is just terminate().
// The compiled engine comes from the page; ffmpeg-core.js normally fetches it, so those two calls are redirected.

self.onmessage = async ({ data: { module, base, file, ext } }) => {
  try {
    importScripts(base + 'ffmpeg-core.js');
    self.fetch = async () => new Response();
    WebAssembly.instantiateStreaming = async (_, imports) => ({ module, instance: await WebAssembly.instantiate(module, imports) });
    const core = await self.createFFmpegCore({ locateFile: p => p, mainScriptUrlOrBlob: base + 'ffmpeg-core.js' });
    let log = [], out = [];
    core.setLogger(({ type, message }) => { (type === 'stdout' ? out : log).push(message); if (log.length > 400) log.splice(0, 200); });

    const input = `/in/input.${ext}`;
    core.FS.mkdir('/in');
    // WORKERFS reads the file from disk in pieces instead of copying it into memory.
    core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: [{ name: `input.${ext}`, data: file }] }, '/in');

    await core.ffprobe('-v', 'error', '-of', 'json', '-show_streams', '-show_format', input);
    let info = {};
    try { info = JSON.parse(out.join('\n')); } catch { /* unreadable file: handled by the planner */ }
    const probeLog = log.slice(-12);
    log = [];
    core.reset?.();

    self.postMessage({ probe: { streams: info.streams || [], format: info.format || {}, log: probeLog } });
    const { runs, output, mime, duration } = await new Promise(ok => { self.onmessage = e => ok(e.data); });

    let step = 0;
    core.setProgress(({ time }) => {
      if (time > 0) self.postMessage({ progress: duration ? Math.min(1, (step + Math.min(1, time / 1e6 / duration)) / runs.length) : null, seconds: time / 1e6 });
    });
    for (const args of runs) {
      core.reset?.();
      const code = await core.exec(...args.map(a => a === '%in%' ? input : a));
      if (code !== 0) throw Object.assign(new Error('ffmpeg'), { log: log.slice(-25) });
      step++;
    }
    const node = core.FS.lookupPath(output).node;
    const bytes = node.contents.subarray(0, node.usedBytes);
    if (!bytes.length) throw Object.assign(new Error('ffmpeg'), { log: log.slice(-25) });
    self.postMessage({ done: new Blob([bytes], { type: mime }) });
  } catch (e) {
    self.postMessage({ error: String(e?.message || e), log: e?.log || [] });
  }
};
