"""Recognition, plain error messages, cancel, joining, ZIP and the page itself.  python tests/edges.py [chromium|webkit|firefox]"""
import pathlib, subprocess, sys, tempfile, time, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import server
from playwright.sync_api import sync_playwright
S = server.SAMPLES
sys.stdout.reconfigure(encoding='utf8')
name = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
port = {'chromium': 8781, 'webkit': 8782, 'firefox': 8783}[name]
server.start(port)
fails = []
def until(pg, js, seconds=60):
    """The site's policy forbids eval, which wait_for_function needs, so poll instead."""
    end = time.time() + seconds
    while time.time() < end:
        if pg.evaluate(js): return True
        pg.wait_for_timeout(100)
    raise TimeoutError(js)
def ok(cond, what):
    print(('ok    ' if cond else 'FAIL  ') + what, flush=True)
    if not cond: fails.append(what)

DETECT = """async list => { const { detect } = await import('/formats.js'); const out = [];
  for (const [name, sample, text] of list) { const b = text != null ? new Blob([text]) : await (await fetch('/__samples/' + sample)).blob(); out.push(await detect(new File([b], name))); } return out; }"""
CONVERT = """async ([sample, from, to, cut]) => { const { convert } = await import('/convert.js'); let b = await (await fetch('/__samples/' + sample)).blob(); if (cut) b = b.slice(0, cut);
  try { const r = await convert(new File([b], sample), from, to); return { files: r.files.map(f => f.name), note: r.note }; } catch (e) { return { error: e.message }; } }"""

with sync_playwright() as p:
    b = getattr(p, name).launch()
    pg = b.new_page(viewport={'width': 1366, 'height': 850}, accept_downloads=True)
    errors, outside = [], []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('request', lambda r: outside.append(r.url) if not r.url.startswith((f'http://127.0.0.1:{port}', 'blob:', 'data:')) else None)
    pg.goto(f'http://127.0.0.1:{port}/')
    cases = [('photo.jpg', 'image.png', None, 'png'), ('clip.mp4', 'video.wmv', None, 'wmv'), ('noext', 'audio.flac', None, 'flac'), ('x.zip', 'doc.docx', None, 'docx'), ('notes.log', None, 'hello', 'txt'),
             ('a.dwg', None, 'AC1032\0\0\0', None), ('old.doc', None, '\u00d0\0', None), ('x.zip', None, 'just text', None), ('empty.mp4', None, '', None), ('mystery.xyz', None, 'ab\0\1\2', None),
             ('song.mid', None, 'MThd\0\0\0\6', None), ('page.html', None, '<!doctype html><p>x', 'html'), ('data', None, '{"a":1}', 'json'), ('pic.svg', None, '<svg xmlns="http://www.w3.org/2000/svg"/>', 'svg'), ('a.mp4', None, 'not a video at all', None)]
    for (n, s, t, want), got in zip(cases, pg.evaluate(DETECT, [c[:3] for c in cases])):
        ok(got.get('id') == want and (want or len(got.get('refuse', '')) > 20), f"{n}: {got.get('id') or got.get('refuse')}")
    for args, word in ((['locked.zip', 'zip', 'files', 0], 'password'), (['locked.7z', '7z', 'zip', 0], 'password'), (['locked.pdf', 'pdf', 'txt', 0], 'password'), (['video.mov', 'mov', 'webm', 20000], ''),
                       (['a.txt.bz2', 'bz2', 'zip', 0], 'TAR.BZ2'), (['pack.zip', 'zip', 'files', 300], 'damaged'), (['data.json', 'json', 'csv', 40], 'mistake'), (['doc.docx', 'docx', 'pdf', 900], 'damaged'), (['font.woff2', 'woff2', 'ttf', 500], '')):
        r = pg.evaluate(CONVERT, args)
        ok('error' in r and word in r['error'], f'{args[0]} to {args[2]}{" cut short" if args[3] else ""}: {r}')
    ok('cut short' in pg.evaluate(CONVERT, ['image.png', 'png', 'jpg', 60])['note'], 'a half PNG is named as such')
    r = pg.evaluate("""async () => { const { convert } = await import('/convert.js'); const f = async (t, n, from, to) => { try { return await (await convert(new File([t], n), from, to)).files[0].blob.text(); } catch (e) { return 'ERR ' + e.message; } };
      return [await f('id;n\\n12345678901234567890;1,5\\n007;2', 'a.csv', 'csv', 'json'), await f('{"id":12345678901234567890}', 'a.json', 'json', 'yaml'), await f('a,b\\n"x ""q""\\nline",', 'a.csv', 'csv', 'tsv'), await f('{"a":1}', 'a.json', 'json', 'csv'), await f('- 1\\n- [', 'a.yaml', 'yaml', 'json'), await f(new Uint8Array([0xf9,0xec,0xe5,0xed,44,49,10,97,44,50]), 'heb.csv', 'csv', 'json')]; }""")
    ok('"12345678901234567890"' in r[0] and '"007"' in r[0], 'long ids and leading zeros stay exact in CSV: ' + ' '.join(r[0].split()))
    ok('12345678901234567890' in r[1] or name == 'webkit', 'long whole number from JSON: ' + r[1].strip())
    ok(r[2] == 'a\tb\r\n"x ""q""\nline"\t\r\n', 'quotes and line breaks inside CSV cells')
    ok('no list of records' in r[3], r[3]); ok('mistake' in r[4], r[4]); ok('שלום' in r[5], 'old Hebrew encoding: ' + ' '.join(r[5].split()))

    # The page: mixed batch, bulk choice, convert, ZIP
    pg.set_input_files('#input', [S / x for x in ('video.wmv', 'video.avi', 'image.heic', 'image.png', 'audio.wma', 'doc.docx', 'pages.tiff', 'data.csv')] + [str(S / 'v5.rar')])
    pg.wait_for_selector('.row')
    until(pg, "document.querySelectorAll('.row').length === 9")
    ok(pg.locator('.group').count() == 6, 'grouped by kind')
    pg.select_option('#all-image', 'pdf')
    ok(pg.locator('#joinBox').is_visible(), 'offers one PDF for all pictures')
    pg.check('#join')
    pg.click('#go')
    until(pg, "document.title.startsWith('SK') && !document.querySelector('#zip').hidden", 90)
    text = pg.locator('#summary').inner_text()
    ok(text == '7 files converted.', 'summary: ' + text)
    with pg.expect_download() as d: pg.click('#zip')
    f = pathlib.Path(tempfile.mkdtemp()) / 'x.zip'; d.value.save_as(f)
    names = zipfile.ZipFile(f).namelist()
    ok(zipfile.ZipFile(f).testzip() is None and {'video.mp4', 'video (2).mp4', 'pictures.pdf', 'audio.mp3', 'doc.pdf', 'data.xlsx', 'v5.zip'} == set(names), f'ZIP holds {names}')
    import pymupdf
    ok(len(pymupdf.open('pdf', zipfile.ZipFile(f).read('pictures.pdf'))) == 4, 'joined PDF has 4 pages')
    with pg.expect_download() as d: pg.locator('.dl').first.click()
    ok(d.value.suggested_filename == 'video.mp4', 'single download: ' + d.value.suggested_filename)

    # Cancel in the middle, then try again
    pg.click('#clear')
    long = S / '_long.avi'
    if not long.exists():
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=40', '-c:v', 'mpeg4', '-q:v', '5', str(long)], check=True, stdin=subprocess.DEVNULL)
    pg.set_input_files('#input', [str(long)])
    pg.click('#go')
    until(pg, "+document.querySelector('.info').getAttribute('aria-valuenow') > 3", 60)
    seen = pg.locator('.info').inner_text()
    ok('%' in seen, 'progress: ' + seen)
    until(pg, "/left/.test(document.querySelector('.info').textContent)", 30)
    pg.screenshot(path=str(server.OUT / f'progress-{name}.png'))
    pg.click('#stop')
    ok(pg.locator('.info').inner_text() == 'Cancelled' or until(pg, "document.querySelector('.info').textContent === 'Cancelled'"), 'cancelled')
    ok(pg.get_by_role('button', name='Try again').is_visible(), 'can try again')
    ok(not errors, f'no page errors {errors}')
    ok(not outside, f'no request left the site {outside}')
    b.close()
print('FAILED' if fails else 'ALL OK', len(fails))
sys.exit(bool(fails))
