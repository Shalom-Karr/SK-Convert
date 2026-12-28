// Copies the third-party libraries into site/vendor and writes their license files.
// Run `npm ci && npm run vendor` after changing a version in package.json.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'site/vendor', NM = 'node_modules';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(`${OUT}/licenses`, { recursive: true });

const bundles = {
  fflate: `export * from 'fflate'`,
  yaml: `export { load, loadAll, dump } from 'js-yaml'`,
  xml: `export { XMLParser, XMLBuilder, XMLValidator } from 'fast-xml-parser'`,
  toml: `export { parse, stringify } from 'smol-toml'`,
  marked: `export { marked } from 'marked'`,
  turndown: `export { default } from 'turndown'`,
  mammoth: `export { default } from 'mammoth'`,
  xlsx: `export { read, write, utils } from 'xlsx'`,
  utif: `export { default } from 'utif2'`,
  woff2: `export { compress, decompress } from 'woff2-encoder'`,
  pdflib: `export { PDFDocument, rgb, degrees } from 'pdf-lib'; export { default as fontkit } from '@pdf-lib/fontkit'`,
  avif: `export { default } from '@jsquash/avif/codec/enc/avif_enc.js'; export { defaultOptions } from '@jsquash/avif/meta.js'`,
  webp: `export { default } from '@jsquash/webp/codec/enc/webp_enc.js'; export { defaultOptions } from '@jsquash/webp/meta.js'`,
};

// woff2-encoder builds its wrappers from strings with the Function constructor, which the site's security policy
// forbids. This stand-in does what those generated wrappers do: convert arguments, call, clean up, convert back.
const NO_EVAL = `function EmbindFunction(...spec) {
  const types = spec.filter(n => /^argType\\d+$/.test(n)).length, stack = spec[spec.length - 1].includes('var destructors');
  const own = spec.filter(n => /^arg\\d+Wired_dtor$/.test(n)).map(n => parseInt(n.slice(3)));
  return (fail, invoker, fn, runDestructors, retType, classParam, ...rest) => (...args) => {
    if (args.length !== types) fail('wrong number of arguments');
    const list = stack ? [] : null, wired = args.map((a, i) => rest[i].toWireType(list, a)), rv = invoker(fn, ...wired);
    if (stack) runDestructors(list); else own.forEach((i, k) => rest[types + k](wired[i]));
    return retType.name === 'void' ? undefined : retType.fromWireType(rv);
  };
}
Object.defineProperty(EmbindFunction, Symbol.hasInstance, { value: () => true });`;

const used = new Map();
const note = (pkg, file) => used.set(pkg, [...(used.get(pkg) || []), file]);

for (const [name, contents] of Object.entries(bundles)) {
  const r = await build({
    stdin: { contents, resolveDir: '.' }, bundle: true, minify: true, format: 'esm', platform: 'browser',
    target: ['es2020', 'safari15'], outfile: `${OUT}/${name}.js`, metafile: true, legalComments: 'none',
    alias: name === 'mammoth' ? { mammoth: './node_modules/mammoth/mammoth.browser.js' } : {},
    logLevel: 'error', external: ['fs', 'path', 'crypto', 'module'], define: { global: 'globalThis', ...(name === 'woff2' ? { Function: 'EmbindFunction' } : {}) }, banner: name === 'woff2' ? { js: NO_EVAL } : {},
  });
  const pkgs = new Set(Object.keys(r.metafile.inputs).map(f => f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//)?.[1]).filter(Boolean));
  if (name === 'mammoth') for (const d of ['@xmldom/xmldom', 'base64-js', 'dingbat-to-unicode', 'jszip', 'lop', 'underscore', 'xmlbuilder', 'bluebird', 'pako']) if (fs.existsSync(`${NM}/${d}`)) pkgs.add(d);
  for (const p of pkgs) note(p, `${name}.js`);
}

const cp = (pkg, from, to) => { fs.cpSync(`${NM}/${pkg}/${from}`, `${OUT}/${to}`, { recursive: true }); note(pkg, to); };
cp('@jsquash/avif', 'codec/enc/avif_enc.wasm', 'avif_enc.wasm');
cp('@jsquash/webp', 'codec/enc/webp_enc.wasm', 'webp_enc.wasm');
cp('libheif-js', 'libheif-wasm/libheif-bundle.mjs', 'libheif.js');
cp('libarchive.js', 'dist/libarchive.js', 'libarchive/libarchive.js');
cp('libarchive.js', 'dist/worker-bundle.js', 'libarchive/worker-bundle.js');
cp('libarchive.js', 'dist/libarchive.wasm', 'libarchive/libarchive.wasm');
cp('pdfjs-dist', 'legacy/build/pdf.min.mjs', 'pdfjs/pdf.js');
cp('pdfjs-dist', 'legacy/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.js');
for (const d of ['cmaps', 'standard_fonts', 'iccs']) cp('pdfjs-dist', d, `pdfjs/${d}`);
for (const f of ['jbig2.wasm', 'jbig2_nowasm_fallback.js', 'openjpeg.wasm', 'openjpeg_nowasm_fallback.js', 'qcms_bg.wasm']) cp('pdfjs-dist', `wasm/${f}`, `pdfjs/wasm/${f}`);
// Cloudflare Pages refuses files over 25 MB; gzipped, each 33 MB engine is 12 MB. av.js unpacks it.
for (const [pkg, dir] of [['@ffmpeg/core', 'ffmpeg'], ['@ffmpeg/core-mt', 'ffmpeg-mt']]) {
  cp(pkg, 'dist/umd/ffmpeg-core.js', `${dir}/ffmpeg-core.js`);
  fs.writeFileSync(`${OUT}/${dir}/ffmpeg-core.wasm.bin`, gzipSync(fs.readFileSync(`${NM}/${pkg}/dist/umd/ffmpeg-core.wasm`), { level: 9 }));
}

const rows = [];
for (const [pkg, files] of [...used].sort()) {
  const dir = `${NM}/${pkg}`, j = JSON.parse(fs.readFileSync(`${dir}/package.json`));
  const lic = fs.readdirSync(dir).find(f => /^(licen[sc]e|copying)/i.test(f));
  const slug = pkg.replace(/^@/, '').replace('/', '-');
  // ffmpeg.wasm ships only the MIT text of its JavaScript wrapper; the compiled engine is GPL.
  const text = pkg.startsWith('@ffmpeg/') ? `${pkg} ${j.version}: the compiled engine is under the GNU General Public License, version 2 or later (first text). The JavaScript wrapper around it is under the MIT license (second text).\nExact source: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/446408e72652486ca7f759ee777440e93cc81d40 (tag v0.13.0; its Dockerfile names the exact version of every library inside).\n\n${fs.readFileSync('tools/licenses/GPL-2.0.txt', 'utf8')}\n\n${fs.readFileSync(path.join(dir, lic), 'utf8')}` : lic ? fs.readFileSync(path.join(dir, lic)) : `${pkg} ${j.version}\nLicense: ${j.license}\nAuthor: ${j.author?.name || j.author || 'see the source'}\nThe package ships no license file; this is what its package.json states.\n`;
  fs.writeFileSync(`${OUT}/licenses/${slug}.txt`, text);
  const repo = (j.repository?.url || j.repository || j.homepage || '').replace(/^git\+/, '').replace(/^git:/, 'https:').replace(/\.git$/, '').replace(/^github:/, 'https://github.com/').replace(/^ssh:\/\/git@/, 'https://').replace(/^([\w-]+\/[\w.-]+)$/, 'https://github.com/$1');
  rows.push({ pkg, version: j.version, license: typeof j.license === 'string' ? j.license : j.licenses?.map(l => l.type).join(', ') || 'see file', repo, slug, files: [...new Set(files.map(f => f.split('/')[0]))].join(', ') });
}
const table = rows.map(r => `<tr><td><a href="${r.repo}">${r.pkg}</a> ${r.version}</td><td>${r.license}</td><td><a href="/vendor/licenses/${r.slug}.txt">Text</a></td></tr>`).join('\n');
fs.copyFileSync('LICENSE', 'site/LICENSE.txt');
const page = fs.readFileSync('site/licenses.html', 'utf8');
fs.writeFileSync('site/licenses.html', page.replace(/<!--LIBS-->[\s\S]*<!--\/LIBS-->/, `<!--LIBS-->\n${table}\n<!--/LIBS-->`));

let big = 0;
for (const f of fs.readdirSync(OUT, { recursive: true })) { const s = fs.statSync(path.join(OUT, f)); if (s.isFile() && s.size > 25 * 1024 * 1024) throw new Error(`${f} is over 25 MB`); big += s.isFile() ? s.size : 0; }
console.table(rows); console.log('vendor total MB', (big / 1048576).toFixed(1));
