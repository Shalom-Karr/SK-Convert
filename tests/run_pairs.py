"""Converts every advertised pair in a real browser and checks each result with independent programs.

python tests/run_pairs.py [kind ...] [--browser chromium|webkit|firefox] [--lib FOLDER] [--only mp4,mkv] [--sample video.avi,video.dv]
With --only or --sample just those pairs run, and their results replace the older ones.
Results go to tests/out/results-<browser>-<kind>.json; `python tests/report.py` turns them into docs/TESTED.md.
"""
import json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).parent))
args = sys.argv[1:]
def opt(name, default):
    if name in args: i = args.index(name); v = args[i + 1]; del args[i:i + 2]; return v
    return default
recheck = '--recheck' in args and not args.remove('--recheck')
browser_name, lib, only, sample = opt('--browser', 'chromium'), opt('--lib', ''), opt('--only', ''), opt('--sample', '')
if lib: sys.path.insert(0, lib)
import checks, server
from playwright.sync_api import sync_playwright

KINDS = args or ['image', 'doc', 'data', 'archive', 'subs', 'font', 'audio', 'video']
EXTRA = {'image': ['rotated.jpg', 'pages.tiff'], 'archive': ['a.txt.gz', 'v4.rar', 'v5.rar'], 'font': []}
JS = """async ({files, only, lanes, browser}) => {
  const { detect, targetsFor } = await import('/formats.js'), { convert } = await import('/convert.js'), out = [], jobs = [];
  for (const name of files) {
    const file = new File([await (await fetch('/__samples/' + name)).blob()], name), d = await detect(file);
    if (!d.id) { out.push({ name, error: 'not recognised: ' + d.refuse }); continue; }
    for (const to of targetsFor(d.id)) if (!only || only.split(',').includes(to)) jobs.push({ name, file, from: d.id, to });
  }
  await Promise.all(Array.from({ length: lanes }, async () => { for (let j; (j = jobs.shift());) {
    const r = { name: j.name, from: j.from, to: j.to }, t = performance.now();
    try {
      const got = await convert(j.file, j.from, j.to, {}, {});
      r.note = got.note; r.files = [];
      for (const [i, f] of got.files.entries()) { const p = `${browser}/${j.name}/${j.to}/${i}/${f.name}`; await fetch('/__out/' + encodeURIComponent(p), { method: 'POST', body: f.blob }); r.files.push([p, f.name]); }
    } catch (e) { r.error = e.message + (e.detail ? ' | ' + e.detail : ''); }
    r.ms = Math.round(performance.now() - t); out.push(r);
  } }));
  return out;
}"""
def judge(kind, res, seconds):
    for r in res:
        if 'files' not in r: r['ok'] = False; continue
        try: r['checked'] = checks.check(kind, r, server.OUT); r['ok'] = True; r.pop('error', 0)
        except Exception as e: r['ok'] = False; r['error'] = f'check failed: {type(e).__name__}: {e}'
    bad = [r for r in res if not r['ok']]
    print(f'{browser_name} {kind}: {len(res) - len(bad)}/{len(res)} ok in {seconds:.0f} s', flush=True)
    for r in bad: print('  FAIL', r['name'], r.get('to'), str(r['error'])[:300])
    out = server.OUT / f'results-{browser_name}-{kind}.json'
    if (only or sample) and out.exists():
        new = {(r['name'], r.get('to')) for r in res}
        res = [r for r in json.loads(out.read_text('utf8')) if (r['name'], r.get('to')) not in new] + res
    out.write_text(json.dumps(res), encoding='utf8')

if recheck:
    for kind in KINDS: judge(kind, json.loads((server.OUT / f'results-{browser_name}-{kind}.json').read_text('utf8')), 0)
    sys.exit()
server.OUT.mkdir(exist_ok=True)
port = server.start().server_port
with sync_playwright() as p:
    b = getattr(p, browser_name).launch()
    for kind in KINDS:
        pg = b.new_page()
        problems = []
        pg.on('pageerror', lambda e: problems.append(str(e)))
        pg.on('console', lambda m: problems.append(m.text) if m.type in ('error', 'warning') else None)
        pg.goto(f'http://127.0.0.1:{port}/')
        ids = pg.evaluate("async k => { const { FORMATS } = await import('/formats.js'); return Object.keys(FORMATS).filter(f => FORMATS[f][0] === k) }", kind)
        have = {f.name for f in server.SAMPLES.iterdir()}
        files = [n for i in ids for n in (f'{kind}.{i}', f'pack.{i}', f'pack.tar.{i}') if n in have] + [n for n in EXTRA.get(kind, []) if n in have]
        if sample: files = [f for f in files if f in sample.split(',')]
        t = time.time()
        pg.set_default_timeout(0)
        res = pg.evaluate(JS, {'files': files, 'only': only, 'browser': browser_name, 'lanes': 4})
        judge(kind, res, time.time() - t)
        for x in dict.fromkeys(problems): print('  console:', x[:300])
        pg.close()
    b.close()
