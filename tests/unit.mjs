// Runs without a browser: file recognition, targets and size limits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FORMATS, KINDS, LIMITS, detect, sizeCheck, targetsFor, targetLabel, decodeText, baseOf } from '../site/formats.js';

const dir = new URL('./samples/', import.meta.url), named = (name, body) => Object.assign(new Blob([body]), { name });
const samples = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /^(video|audio|image|doc|data|pack|subs|font)\./.test(f)) : [];
for (const f of samples) {
  const want = f.split('.').pop(), got = await detect(named(f, fs.readFileSync(new URL(f, dir))));
  assert.equal(got.id, want, `${f}: ${JSON.stringify(got)}`);
  assert.equal(got.note, undefined, f);
}
for (const [id, [kind]] of Object.entries(FORMATS)) {
  assert.ok(KINDS[kind] && LIMITS[kind], id);
  assert.ok(targetsFor(id).length, `${id} has no targets`);
  for (const t of targetsFor(id)) assert.ok(targetLabel(id, t), `${id} to ${t}`);
}
for (const [name, body, id] of [['x.jpg', '\x89PNG\r\n', undefined], ['a.wmv', 'plain words', undefined], ['a.py', 'print(1)', 'txt'], ['a.md', '# hi', 'md'], ['b.csv', 'a,b', 'csv'], ['c.txt', 'WEBVTT\n\n', 'vtt']]) assert.equal((await detect(named(name, body))).id, id, name);
assert.equal((await detect(named('x.jpg', new Uint8Array([0x89, 0x50, 0x4e, 0x47])))).id, 'png');
assert.match((await detect(named('a.dwg', 'AC1032\0'))).refuse, /not supported/);

for (const [id, bytes, phone, key] of [['mp4', 9e8, false, undefined], ['mp4', 1.1e9, false, 'warn'], ['mp4', 4.1e9, false, 'refuse'], ['mp4', 6e8, true, 'refuse'], ['csv', 3e7, false, 'warn'], ['csv', 1.1e8, false, 'refuse'], ['png', 5e6, true, undefined]]) assert.equal(Object.keys(sizeCheck(id, bytes, phone))[0], key, `${id} ${bytes}`);
assert.equal(decodeText(new Uint8Array([0xf9, 0xec, 0xe5, 0xed])), 'שלום');
assert.equal(baseOf('a.b.tar.gz'), 'a.b');
console.log(`unit ok, ${samples.length} samples recognised`);
