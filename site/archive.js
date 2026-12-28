// 7Z, RAR, BZ2 and XZ, read by libarchive.
import { Archive } from '/vendor/libarchive/libarchive.js';

export async function openArchive(file, signal) {
  let worker;
  Archive.init({ getWorker: () => (worker = new Worker('/vendor/libarchive/worker-bundle.js', { type: 'module' })) });
  try {
    return await Promise.race([
      new Promise((_, no) => signal?.addEventListener('abort', () => no(signal.reason), { once: true })),
      (async () => {
        const a = await Archive.open(file);
        if (await a.hasEncryptedData()) throw new Error('This archive is protected with a password, so it cannot be opened here.');
        if ((await a.getFilesArray()).reduce((n, { file: f }) => n + (f.size || 0), 0) > 1e9) throw new Error('Unpacked, this archive is larger than 1 GB, the most this site will hold in memory.');
        await a.extractFiles();
        return (await a.getFilesArray()).map(({ file: f, path }) => ({ name: (path || '') + f.name, blob: f }));
      })(),
    ]);
  } catch (e) {
    if (signal?.aborted || /password|larger than/.test(e.message)) throw e;
    if (/\.(bz2|xz)$/i.test(file.name) && !/\.tar\./i.test(file.name)) throw new Error('Of this type, only TAR.BZ2 and TAR.XZ archives can be opened, not a single compressed file.');
    throw new Error('This archive could not be opened. It may be damaged, or packed with a method that is not supported.');
  } finally { worker?.terminate(); }
}
