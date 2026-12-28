"""Independent checks of converted files: ffprobe, ffmpeg, Pillow, PyMuPDF, openpyxl, fontTools and the Python standard library."""
import csv, io, json, math, pathlib, struct, subprocess, tarfile, tomllib, xml.etree.ElementTree as ET, zipfile
from PIL import Image, ImageChops, ImageStat
from make_samples import FILES, PEOPLE, HEB
SAMPLES = pathlib.Path(__file__).parent / 'samples'


def sh(*a): return subprocess.run(list(map(str, a)), capture_output=True, stdin=subprocess.DEVNULL, check=True).stdout
def need(ok, what):
    if not ok: raise AssertionError(what)
def near(a, b, tol, what): need(abs(a - b) <= tol, f'{what}: {a} is not {b}')
def probe(f): return json.loads(sh('ffprobe', '-v', 'error', '-of', 'json', '-show_streams', '-show_format', f))


def frame(f, t):
    raw = sh('ffmpeg', '-v', 'error', '-i', f, '-ss', t, '-frames:v', 1, '-vf', 'scale=160:120', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-')
    return Image.frombytes('RGB', (160, 120), raw[:57600])


def tone(f):
    """Loudness and pitch of the sound, from zero crossings."""
    raw = sh('ffmpeg', '-v', 'error', '-i', f, '-ac', 1, '-ar', 8000, '-f', 's16le', '-')
    s = struct.unpack(f'<{len(raw) // 2}h', raw)
    mid = s[8000:16000]
    return len(s) / 8000, math.sqrt(sum(x * x for x in mid) / len(mid)), sum(a < 0 <= b for a, b in zip(mid, mid[1:]))


def sound(f, dur=3):
    d, loud, hz = tone(f)
    near(d, dur, .25, 'sound length')
    need(loud > 500, f'silent ({loud:.0f})')
    near(hz, 440, 4, 'pitch')
    return f'{d:.2f} s, {hz} Hz tone'


VCODEC = {'mp4': 'h264', 'mov': 'h264', 'mkv': 'h264', 'webm': 'vp8', 'avi': 'mpeg4', 'wmv': 'wmv2', 'mpg': 'mpeg2video', 'gif': 'gif'}
ACODEC = {'mp3': 'mp3', 'm4a': 'aac', 'wav': 'pcm_s16le', 'flac': 'flac', 'ogg': 'vorbis', 'opus': 'opus', 'aiff': 'pcm_s16be'}


def video(src, to, f):
    i, o = probe(src), probe(f)
    if to in ACODEC:
        need([s['codec_name'] for s in o['streams']] == [ACODEC[to]], 'codec')
        return sound(f)
    a, v = ([s for s in x['streams'] if s['codec_type'] == 'video'][0] for x in (i, o))
    need(v['codec_name'] == VCODEC[to], f"codec {v['codec_name']}")
    need(to == 'gif' or (v['width'], v['height']) == (a['width'], a['height']), f"size {v['width']}x{v['height']}")
    dur = float(o['format'].get('duration') or 0)
    near(dur, 3, .25, 'length')
    was = frame(src, 1.5)  # a neighbouring frame may be the nearest one after a change of frame rate
    diff = min(sum(ImageStat.Stat(ImageChops.difference(was, frame(f, t))).mean) / 3 for t in (1.5, 1.46, 1.54))
    need(diff < 14, f'picture differs from the source by {diff:.1f} of 255')
    text = f"{v['width']}x{v['height']}, {dur:.2f} s, {v['codec_name']}, picture matches"
    return text if to == 'gif' or 'gif' in str(src)[-4:] else text + ', ' + sound(f)


COLOURS = [(30, 60, 200), (220, 40, 30), (30, 170, 70), (240, 200, 20)]
def corners(im, tol=22, colours=COLOURS):
    im = im.convert('RGB')
    w, h = im.size
    for (x, y), c in zip(((.25, .25), (.75, .25), (.25, .75), (.75, .75)), colours):
        got = im.getpixel((int(w * x), int(h * y)))
        need(max(abs(p - q) for p, q in zip(got, c)) <= tol, f'colour at {x},{y} is {got}, not {c}')


def image(name, frm, to, files):
    if frm == 'gif':
        if to in ('mp4', 'webm'): return video(SAMPLES / name, to, files[0][0])
        im = Image.open(files[0][0])
        need(im.size == (160, 120), 'size')
        d = sum(ImageStat.Stat(ImageChops.difference(im.convert('RGB'), Image.open(SAMPLES / name).convert('RGB'))).mean) / 3
        need(d < 8, f'differs by {d}')
        return '160x120, matches the first frame'
    pages = 2 if name == 'pages.tiff' else 1
    size = {'svg': (1024, 614), 'ico': (64, 64)}.get(frm, (200, 120))
    if to == 'pdf':
        import pymupdf
        d = pymupdf.open(files[0][0])
        need(len(d) == pages, f'{len(d)} pages')
        px = d[0].get_pixmap()
        corners(Image.frombytes('RGB', (px.width, px.height), px.samples))
        near(px.width / px.height, size[0] / size[1], .02, 'shape')
        return f'{pages} page{"s" * (pages > 1)}, colours right'
    need(len(files) == pages, f'{len(files)} files')
    for n, (p, _) in enumerate(files):
        im = Image.open(p)
        im.load()
        need(im.format == {'jpg': 'JPEG', 'ico': 'ICO'}.get(to, to.upper()), f'format {im.format}')
        need(im.size == ((256, 256) if to == 'ico' else size), f'size {im.size}')
        c = [COLOURS[k] for k in (1, 0, 3, 2)] if n else COLOURS
        if to == 'ico':
            need(im.info['sizes'] == {(16, 16), (32, 32), (48, 48), (256, 256)}, 'icon sizes')
            h = round(256 * size[1] / size[0] / 2)
            im = im.crop((0, 128 - h, 256, 128 + h))
        corners(im, colours=c)
    return (f'{pages} pages, ' if pages > 1 else '') + f'{im.size[0]}x{im.size[1]}, colours right' if to != 'ico' else '16, 32, 48 and 256 px, colours right'


WORDS = ['Sample report', 'Plain words and', 'bold words', 'First point']
def doc(name, frm, to, files):
    p = files[0][0]
    if frm == 'pdf':
        if to == 'txt':
            t = p.read_text('utf8')
            need('Sample report page 1' in t and 'page 2' in t, 'text')
            return 'text of both pages'
        need(len(files) == 2, 'pages')
        for (q, _), c in zip(files, ((255, 0, 0), (0, 0, 255))):
            im = Image.open(q).convert('RGB')
            need(im.size == (833, 625), f'size {im.size}')
            need(max(abs(a - b) for a, b in zip(im.getpixel((400, 500)), c)) < 12 and im.getpixel((800, 20)) == (255, 255, 255), 'colours')
            need(im.crop((50, 80, 500, 135)).convert('L').getextrema()[0] < 60, 'the words are missing')
        return '2 pages at 150 dpi, colours and words right'
    if to == 'pdf':
        import pymupdf
        d = pymupdf.open(p)
        t = '\n'.join(g.get_text() for g in d)
        flat = ' '.join(t.split())
        for w in WORDS: need(w in flat, f'"{w}" not in the text')
        need(all(b[0] >= 20 and b[2] <= g.rect.width - 20 and b[3] <= g.rect.height - 20 for g in d for b in g.get_text('blocks')), 'text outside the margins')
        if frm != 'rtf': need('שלום' in t or 'םולש' in t, 'Hebrew')
        if frm in ('docx', 'odt', 'epub', 'html'): need(any(i['width'] >= 100 for g in d for i in g.get_image_info()), 'picture missing')
        if frm == 'docx': need(len(d) == 2 and 'Last page' in d[1].get_text(), 'page break')
        if frm == 'txt': need(len(d) > 1 and 'line 120' in t, 'later pages')
        if frm in ('docx', 'odt', 'epub', 'html', 'md'): need(any('Bold' in f[3] for f in d[0].get_fonts()), 'bold')
        return f'{len(d)} page{"s" * (len(d) > 1)}, searchable text' + (', bold, picture' if frm in ('docx', 'odt', 'epub', 'html') else '')
    t = p.read_text('utf8')
    flat = ' '.join(t.replace('**', '').split())
    if to == 'html': flat = ' '.join(ET.tostring(ET.fromstring('<x>' + ''.join(c for c in __import__('re').sub(r'<style.*?</style>|<[^>]+>|&[a-z]+;', ' ', t, flags=16)) + '</x>'), 'unicode', 'text').split())
    for w in WORDS: need(w.replace(' and', '') in flat, f'"{w}" missing')
    if frm != 'pptx': need('שלום' in t and 'עולם' in t, 'Hebrew')
    if to == 'html' and frm in ('docx', 'odt', 'epub'): need('<h1>' in t and '<b>' in t or '<strong>' in t, 'heading and bold'); need('data:image/png' in t, 'picture')
    if to == 'md' and frm != 'pptx': need('# Sample report' in t and '**bold words**' in t, 'marks')
    if to == 'md' and frm in ('docx', 'odt', 'html'): need('| cell' in t, 'table')
    return {'html': 'headings, bold and words kept' if frm not in ('txt', 'rtf', 'pptx') else 'all words kept', 'md': 'marks and words kept', 'txt': 'all words kept'}[to]


def rows_ok(rows, frm, typed):
    """The table must hold both people; numbers may be text in formats that have no numbers."""
    rows = [[('' if c is None else c) for c in r] for r in rows]
    need([str(c) for c in rows[0][:4]] == list(PEOPLE[0]), f'heading {rows[0]}')
    for r, p in zip(rows[1:], PEOPLE):
        need(r[0] == p['name'], f'name {r[0]!r}')
        need(str(r[1]) == p['zip'], f'leading zero lost: {r[1]!r}')
        need(r[2] == p['age'] if typed else str(r[2]) == str(p['age']), f'number {r[2]!r}')
        need(r[3].replace('\r', '') == p['note'], f'note {r[3]!r}')
        if frm == 'xlsx': need(str(r[4])[:10] == '2026-03-09', f'date {r[4]!r}')
    need(len(rows) == 3, f'{len(rows)} rows')


def records(v):
    if isinstance(v, list): return v
    for x in v.values():
        if isinstance(x, (list, dict)):
            r = records(x)
            if r: return r


def data(name, frm, to, files):
    p = files[0][0]
    tree = to in ('json', 'yaml', 'xml', 'toml')
    if frm == 'xlsx' and to in ('csv', 'tsv'):
        need([n for _, n in files] == [f'data - People.{to}', f'data - Totals.{to}'], 'one file per sheet')
    if to in ('csv', 'tsv'):
        with open(p, newline='', encoding='utf-8-sig') as f: rows_ok(list(csv.reader(f, delimiter=',' if to == 'csv' else '\t')), frm, False)
    elif to == 'xlsx':
        import openpyxl
        w = openpyxl.load_workbook(p)
        rows_ok([list(r) for r in w.worksheets[0].values], frm, True)
        if frm == 'xlsx': need(len(w.worksheets) == 2, 'sheets')
    elif to == 'ods':
        ns = {'t': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', 'x': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0'}
        o = '{urn:oasis:names:tc:opendocument:xmlns:office:1.0}'
        sheet = ET.fromstring(zipfile.ZipFile(p).read('content.xml')).find('.//t:table', ns)
        val = lambda c: c.get(o + 'date-value') or (float(c.get(o + 'value')) if c.get(o + 'value') else '\n'.join(''.join(q.itertext()) for q in c.findall('x:p', ns)))
        rows_ok([[val(c) for c in r.findall('t:table-cell', ns)] for r in sheet.findall('.//t:table-row', ns)], frm, True)
    elif to == 'html':
        t = p.read_text('utf8')
        need('<th>name</th>' in t and '<td>00712</td>' in t and 'שרה כהן' in t and '&quot;hi&quot;' in t, 'cells')
    elif tree:
        t = p.read_text('utf8')
        if to == 'json': v = json.loads(t)
        elif to == 'toml': v = tomllib.loads(t)
        elif to == 'yaml': import yaml; v = yaml.safe_load(t)
        else: v = [{c.tag: c.text for c in e} for e in ET.fromstring(t).iter() if e.find('zip') is not None]
        rec = [{k: x.isoformat() if hasattr(x, 'isoformat') else x for k, x in r.items()} for r in records(v)]
        rows_ok([list(rec[0])] + [list(r.values()) for r in rec], frm, 'xml' not in (frm, to))
    return 'all rows, leading zeros and Hebrew kept' + (', both sheets' if frm == 'xlsx' else '')


def archive(name, frm, to, files):
    if to == 'zip': z = zipfile.ZipFile(files[0][0]); need(z.testzip() is None, 'damaged'); got = {n: z.read(n) for n in z.namelist()}
    elif to == 'files': got = {n: p.read_bytes() for p, n in files}
    else:
        with tarfile.open(files[0][0]) as t: got = {m.name: t.extractfile(m).read() for m in t if m.isfile()}
    if frm == 'rar': need(len(got) >= 2 and all(got.values()), f'{list(got)}'); return f'{len(got)} files, all readable'
    want = {'a.txt': FILES['a.txt']} if name.startswith('a.txt') else FILES
    need(got == want, f'contents differ: {list(got)}')
    return f'{len(got)} file{"s" * (len(got) > 1)}, byte for byte the same'


def subs(name, frm, to, files):
    t = files[0][0].read_text('utf8')
    need('שלום\nsecond line' in t and 'Hello' in t and 'there' in t, 'words')
    if to != 'txt':
        s = ',' if to == 'srt' else '.'
        need(f'00:00:01{s}000 --> 00:00:02{s}500' in t and f'01:02:03{s}00' in t and t.count('-->') == 2, 'times')
        need(t.startswith('1\n') if to == 'srt' else t.startswith('WEBVTT\n\n'), 'start of file')
        probe(files[0][0])
    return 'both lines and their times' if to != 'txt' else 'both lines'


def font(name, frm, to, files):
    from fontTools.ttLib import TTFont
    a, b = TTFont(SAMPLES / name), TTFont(files[0][0])
    need(b.flavor == (None if to == 'ttf' else to), f'flavour {b.flavor}')
    need(a.getBestCmap() == b.getBestCmap() and a['hmtx'].metrics == b['hmtx'].metrics, 'letters differ')
    if frm in ('ttf', 'otf'): need(files[0][1].endswith(to), 'name')
    need('glyf' not in a or a['glyf']['A'].getCoordinates(a['glyf'])[0] == b['glyf']['A'].getCoordinates(b['glyf'])[0], 'outline differs')
    return f'{len(b.getBestCmap())} characters, same shapes and widths'


def check(kind, r, out):
    files = [(out / p, n) for p, n in r['files']]
    need(files and all(p.stat().st_size for p, _ in files), 'empty result')
    if kind == 'video': return video(SAMPLES / r['name'], r['to'], files[0][0])
    if kind == 'audio':
        need([s['codec_name'] for s in probe(files[0][0])['streams']] == [ACODEC[r['to']]], 'codec')
        return sound(files[0][0])
    return globals()[kind](r['name'], r['from'], r['to'], files)
