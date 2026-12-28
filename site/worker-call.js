/** Run one operation of convert-worker.js in a fresh worker; aborting ends the worker. */
export function callWorker(op, args, signal) {
  const worker = new Worker('/convert-worker.js', { type: 'module' });
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true });
    worker.onerror = e => reject(new Error(e.message || 'A part of the converter could not be loaded. Check the connection and try again.'));
    worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.result);
    worker.postMessage({ op, args });
  }).finally(() => worker.terminate());
}
