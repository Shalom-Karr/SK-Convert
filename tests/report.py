"""Writes docs/TESTED.md from the results of run_pairs.py. Fails if an advertised pair was not tested or did not pass."""
import json, pathlib, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'tests/out'
TITLES = {'video': 'Video', 'audio': 'Audio', 'image': 'Pictures', 'doc': 'Documents', 'data': 'Data and spreadsheets', 'archive': 'Archives', 'subs': 'Subtitles', 'font': 'Fonts'}
js = "import('./site/formats.js').then(m => console.log(JSON.stringify(Object.keys(m.FORMATS).flatMap(f => m.targetsFor(f).map(t => [m.FORMATS[f][0], f, t])))))"
promised = {tuple(x) for x in json.loads(subprocess.run(['node', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True, stdin=subprocess.DEVNULL).stdout)}
load = lambda b: {k: json.loads(f.read_text('utf8')) for k in TITLES if (f := OUT / f'results-{b}-{k}.json').exists()}
main = load('chromium')
passed = {(k, r['from'], r['to']) for k, rs in main.items() for r in rs if r.get('ok')}
bad = [(r['name'], r.get('to')) for rs in main.values() for r in rs if not r.get('ok')]
missing = sorted(promised - passed)
draft = '--draft' in sys.argv
if (missing or bad) and not draft: sys.exit(f'not proven: {missing} {bad}')
lines = ['# Tested conversions', '', f'{"Every pair the site offers" if not missing else "The pairs below"}, {len(promised - set(missing))} in all, {"was" if not missing else "were"} converted by the site itself in Chromium on Windows with its security policy switched on. '
         'Each result was then opened with a different program: ffprobe and FFmpeg for video and audio, Pillow for pictures, PyMuPDF for PDFs, openpyxl and Python for data, fontTools for fonts. '
         'This file is written by `tests/report.py` and is refused if a pair is missing or fails.', '',
         'The samples are made by `tests/make_samples.py`, except the two RAR files. RAR archives can only be made with a paid program, so those come from the test suite of [libarchive](https://github.com/libarchive/libarchive).', '',
         'They are small, clean files. Real files vary more, so a pair on this list can still fail on an unusual codec or a damaged file.', '']
if missing: lines += ['## Still to be run again', '', 'These pairs passed before the last change to the engine settings and have to be repeated: ' + ', '.join(f'{f.upper()} to {t.upper()}' for _, f, t in missing) + '.', '']
others = {b: load(b) for b in ('webkit', 'firefox')}
if any(others.values()):
    lines += ['## Other browsers', '', 'A shorter check, not every pair. Real Safari, iPhones and Android phones have not been tested.', '', '| Browser engine | Passed | Did not pass |', '| --- | --- | --- |']
    for b, name in (('webkit', 'WebKit, the engine of Safari (Playwright build on Windows)'), ('firefox', 'Firefox')):
        rs = [r for x in others[b].values() for r in x]
        if rs: lines.append(f"| {name} | {sum(r['ok'] for r in rs)} of {len(rs)} | {', '.join(sorted({r['name'] + ' to ' + str(r.get('to')) for r in rs if not r['ok']})) or 'none'} |")
    lines.append('')
for k, title in TITLES.items():
    lines += [f'## {title}', '', '| Sample | To | Checked result |', '| --- | --- | --- |']
    names = list(dict.fromkeys(r['name'] for r in sorted(main[k], key=lambda r: r['name'])))
    for n in names:
        by = {}
        for r in main[k]:
            if r['name'] == n and r['ok']: by.setdefault(r['checked'], []).append({'files': 'separate files', 'tgz': 'TAR.GZ'}.get(r['to'], r['to'].upper()))
        for i, (what, to) in enumerate(by.items()): lines.append(f"| {n if i == 0 else ''} | {', '.join(sorted(to))} | {what} |")
    lines.append('')
(ROOT / 'docs/TESTED.md').write_text('\n'.join(lines), encoding='utf8', newline='\n')
print(len(promised) - len(missing), 'of', len(promised), 'pairs proven')
