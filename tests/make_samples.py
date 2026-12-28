"""Makes one small sample per input type in tests/samples.

Needs ffmpeg, 7-Zip, node and the Python packages Pillow, pillow-heif, python-docx, python-pptx, openpyxl, xlwt, PyMuPDF and fonttools.
Extra arguments are folders to look for those packages in.
"""
import base64, bz2, csv, datetime, gzip, io, json, lzma, pathlib, shutil, subprocess, sys, tarfile, zipfile
from xml.sax.saxutils import escape
sys.path[:0] = sys.argv[1:]
from PIL import Image, ImageDraw
ROOT = pathlib.Path(__file__).resolve().parent.parent
S = ROOT / 'tests/samples'
S.mkdir(parents=True, exist_ok=True)
HEB = 'שלום עולם (בדיקה) 123'


def ff(*a): subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, a)], check=True, stdin=subprocess.DEVNULL)
def put(name, text): (S / name).write_text(text, encoding='utf8', newline='\n')


def video():
    src = ['-f', 'lavfi', '-i', 'testsrc2=s=320x240:r=25:d=3', '-f', 'lavfi', '-i', 'sine=440:d=3:r=48000', '-shortest']
    p = ['-pix_fmt', 'yuv420p']
    for name, a in {
        'wmv': ['-c:v', 'wmv2', '-c:a', 'wmav2', '-b:v', '1M'], 'avi': ['-c:v', 'mpeg4', '-q:v', 3, '-c:a', 'libmp3lame'],
        'mkv': ['-c:v', 'libx264', *p, '-c:a', 'aac'], 'mov': ['-c:v', 'libx264', *p, '-c:a', 'aac'],
        'mp4': ['-c:v', 'libx265', '-x265-params', 'log-level=error', *p, '-tag:v', 'hvc1', '-c:a', 'aac'], 'webm': ['-c:v', 'libvpx-vp9', *p, '-c:a', 'libopus'],
        'flv': ['-c:v', 'flv1', '-q:v', 3, '-ar', 44100, '-c:a', 'libmp3lame'], 'mpg': ['-c:v', 'mpeg2video', '-q:v', 3, '-c:a', 'mp2'],
        'vob': ['-c:v', 'mpeg2video', '-q:v', 3, '-c:a', 'ac3'], 'ts': ['-c:v', 'libx264', *p, '-c:a', 'aac'],
        '3gp': ['-s', '176x144', '-c:v', 'h263', '-q:v', 3, '-ar', 8000, '-ac', 1, '-c:a', 'libopencore_amrnb'],
        'ogv': ['-c:v', 'libtheora', '-q:v', 8, *p, '-c:a', 'libvorbis'], 'mxf': ['-c:v', 'mpeg2video', '-q:v', 3, *p, '-c:a', 'pcm_s16le', '-ar', 48000],
        'rm': ['-c:v', 'rv10', '-q:v', 3, *p, '-c:a', 'ac3'], 'dv': ['-target', 'pal-dv'],
    }.items(): ff(*src, *a, S / f'video.{name}')


def audio():
    src = ['-f', 'lavfi', '-i', 'sine=440:d=3:r=44100']
    for name, a in {'mp3': [], 'wav': [], 'm4a': ['-c:a', 'aac'], 'aac': [], 'flac': [], 'ogg': ['-c:a', 'libvorbis'], 'opus': ['-c:a', 'libopus'], 'wma': ['-c:a', 'wmav2'],
                    'aiff': [], 'ac3': [], 'caf': [], 'au': [], 'mka': ['-c:a', 'libvorbis'], 'amr': ['-ar', 8000, '-ac', 1, '-c:a', 'libopencore_amrnb']}.items():
        ff(*src, *a, '-metadata', 'title=Sample tone', S / f'audio.{name}')


def picture():
    im = Image.new('RGB', (200, 120), (30, 60, 200))
    d = ImageDraw.Draw(im)
    d.rectangle([100, 0, 199, 59], fill=(220, 40, 30))
    d.rectangle([0, 60, 99, 119], fill=(30, 170, 70))
    d.rectangle([100, 60, 199, 119], fill=(240, 200, 20))
    return im


def image():
    import pillow_heif
    pillow_heif.register_heif_opener()
    im = picture()
    for e, kw in {'heic': {'quality': 90}, 'png': {}, 'webp': {'quality': 95}, 'avif': {'quality': 90}, 'bmp': {}, 'tga': {}, 'pcx': {}, 'ppm': {}, 'jp2': {}, 'tiff': {'compression': 'tiff_lzw'}, 'jpg': {'quality': 95}}.items():
        im.save(S / f'image.{e}', **kw)
    exif = Image.Exif()
    exif[0x112] = 6
    im.rotate(90, expand=True).save(S / 'rotated.jpg', quality=95, exif=exif)
    im.save(S / 'pages.tiff', save_all=True, append_images=[im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)], compression='tiff_deflate')
    im.resize((64, 64)).save(S / 'image.ico', sizes=[(16, 16), (64, 64)], bitmap_format='bmp')
    ff('-i', S / 'image.png', '-pix_fmt', 'rgb24', S / 'image.qoi')
    ff('-f', 'lavfi', '-i', 'testsrc2=s=160x120:r=10:d=3', S / 'image.gif')
    put('image.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"><path fill="#1e3cc8" d="M0 0h100v60H0z"/><path fill="#dc281e" d="M100 0h100v60H100z"/><path fill="#1eaa46" d="M0 60h100v60H0z"/><path fill="#f0c814" d="M100 60h100v60H100z"/></svg>')
    raw = S / '_rgba.raw'
    raw.write_bytes(im.convert('RGBA').tobytes())
    js = 'const {writePsdBuffer}=require("ag-psd"),fs=require("fs");fs.writeFileSync(process.argv[2],writePsdBuffer({width:200,height:120,imageData:{width:200,height:120,data:new Uint8ClampedArray(fs.readFileSync(process.argv[1]))}}))'
    subprocess.run(['node', '--input-type=commonjs', '-e', js, str(raw), str(S / 'image.psd')], check=True, cwd=ROOT, stdin=subprocess.DEVNULL)
    raw.unlink()


def doc():
    import docx, pptx, pymupdf
    buf = io.BytesIO()
    picture().save(buf, 'PNG')
    png = buf.getvalue()
    d = docx.Document()
    d.add_heading('Sample report', 1)
    p = d.add_paragraph('Plain words and ')
    p.add_run('bold words').bold = True
    p.add_run(' together.')
    for t in ('First point', 'Second point'): d.add_paragraph(t, style='List Bullet')
    t = d.add_table(2, 2)
    for r in range(2):
        for c in range(2): t.cell(r, c).text = f'cell {r}{c}'
    d.add_paragraph(HEB)
    d.add_picture(io.BytesIO(png))
    d.add_page_break()
    d.add_paragraph('Last page')
    d.save(S / 'doc.docx')
    pr = pptx.Presentation()
    s = pr.slides.add_slide(pr.slide_layouts[1])
    s.shapes.title.text = 'Sample report'
    s.placeholders[1].text = 'First point\nPlain words and bold words together.'
    pr.save(S / 'doc.pptx')
    put('doc.md', f'# Sample report\n\nPlain words and **bold words** together.\n\n- First point\n- Second point\n\n1. one\n2. two\n\n| a | b |\n| --- | --- |\n| cell 00 | cell 01 |\n\n{HEB}\n\n```\ncode line\n```\n')
    img = f'<img src="data:image/png;base64,{base64.b64encode(png).decode()}">'
    body = '<h1>Sample report</h1><p>Plain words and <b>bold words</b> together.</p><ul><li>First point</li><li>Second point</li></ul>'
    put('doc.html', f'<!doctype html><html><head><meta charset="utf-8"><title>x</title><style>h1{{color:#c00}}</style></head><body>{body}<table><tr><th>cell 00</th><th>cell 01</th></tr></table><p>{HEB}</p>{img}<script>document.body.innerHTML="ran"</script></body></html>')
    put('doc.txt', f'Sample report\n\nPlain words and bold words together.\nFirst point\n{HEB}\n' + ''.join(f'line {i}\n' for i in range(1, 121)))
    heb, uni = ''.join("\\'%02x" % b for b in 'שלום'.encode('cp1255')), ''.join(f'\\u{ord(c)}?' for c in 'עולם')
    put('doc.rtf', r'{\rtf1\ansi\ansicpg1255{\fonttbl{\f0 Arial;}}{\*\generator Test;}\pard Sample report\par Plain words and {\b bold words} together.\par First point\tab x\par ' + heb + ' ' + uni + r'\par}')
    ns = ' '.join(f'xmlns:{k}="urn:oasis:names:tc:opendocument:xmlns:{v}:1.0"' for k, v in {'office': 'office', 'text': 'text', 'style': 'style', 'fo': 'xsl-fo-compatible', 'table': 'table', 'draw': 'drawing'}.items())
    odt = f'<?xml version="1.0"?><office:document-content {ns} xmlns:xlink="http://www.w3.org/1999/xlink"><office:automatic-styles><style:style style:name="T1" style:family="text"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles><office:body><office:text><text:h text:outline-level="1">Sample report</text:h><text:p>Plain words and <text:span text:style-name="T1">bold words</text:span> together.</text:p><text:list><text:list-item><text:p>First point</text:p></text:list-item><text:list-item><text:p>Second point</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>cell 00</text:p></table:table-cell><table:table-cell><text:p>cell 01</text:p></table:table-cell></table:table-row></table:table><text:p>{HEB}</text:p><text:p><draw:frame><draw:image xlink:href="Pictures/a.png"/></draw:frame></text:p></office:text></office:body></office:document-content>'
    with zipfile.ZipFile(S / 'doc.odt', 'w') as z:
        z.writestr('mimetype', 'application/vnd.oasis.opendocument.text')
        z.writestr('content.xml', odt)
        z.writestr('Pictures/a.png', png)
    with zipfile.ZipFile(S / 'doc.epub', 'w') as z:
        z.writestr('mimetype', 'application/epub+zip')
        z.writestr('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
        z.writestr('OEBPS/c.opf', '<package xmlns="http://www.idpf.org/2007/opf"><manifest><item id="a" href="one.xhtml"/><item id="b" href="two.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>')
        z.writestr('OEBPS/one.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml"><head><title/></head><body>{body}<img src="img/a.png"/></body></html>')
        z.writestr('OEBPS/two.xhtml', f'<html xmlns="http://www.w3.org/1999/xhtml"><body><p>{HEB}</p></body></html>')
        z.writestr('OEBPS/img/a.png', png)
    f = pymupdf.open()
    for n, c in ((1, (1, 0, 0)), (2, (0, 0, 1))):
        pg = f.new_page(width=400, height=300)
        pg.draw_rect((0, 150, 400, 300), fill=c, color=c)
        pg.insert_text((30, 60), f'Sample report page {n}', fontsize=20)
    f.save(S / 'doc.pdf')
    locked = pymupdf.open(S / 'doc.pdf')
    locked.save(S / 'locked.pdf', encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw='x', owner_pw='y')


PEOPLE = [{'name': 'Avery Lane', 'zip': '00712', 'age': 41, 'note': 'says "hi", often'}, {'name': 'שרה כהן', 'zip': '44122', 'age': 36, 'note': 'two\nlines'}]


def data():
    import openpyxl, xlwt
    rows = [[*PEOPLE[0]], *[[*p.values()] for p in PEOPLE]]
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'People'
    ws.append([*rows[0], 'joined'])
    for r in rows[1:]: ws.append([*r, datetime.date(2026, 3, 9)])
    w2 = wb.create_sheet('Totals')
    w2.append(['item', 'sum'])
    w2.append(['all', 77.5])
    wb.save(S / 'data.xlsx')
    x = xlwt.Workbook()
    sh = x.add_sheet('People')
    for r, row in enumerate(rows):
        for c, v in enumerate(row): sh.write(r, c, v)
    x.save(str(S / 'data.xls'))

    def cell(v):
        if isinstance(v, int): return f'<table:table-cell office:value-type="float" office:value="{v}"><text:p>{v}</text:p></table:table-cell>'
        return '<table:table-cell office:value-type="string"><text:p>' + escape(v).replace('\n', '</text:p><text:p>') + '</text:p></table:table-cell>'
    body = ''.join('<table:table-row>' + ''.join(map(cell, r)) + '</table:table-row>' for r in rows)
    with zipfile.ZipFile(S / 'data.ods', 'w') as z:
        z.writestr('mimetype', 'application/vnd.oasis.opendocument.spreadsheet')
        z.writestr('META-INF/manifest.xml', '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0"><manifest:file-entry manifest:full-path="/" manifest:media-type="application/vnd.oasis.opendocument.spreadsheet"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/><manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/></manifest:manifest>')
        z.writestr('styles.xml', '<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"/>')
        z.writestr('content.xml', f'<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" office:version="1.2"><office:body><office:spreadsheet><table:table table:name="People">{body}</table:table></office:spreadsheet></office:body></office:document-content>')
    for e, sep in (('csv', ','), ('tsv', '\t')):
        with open(S / f'data.{e}', 'w', newline='', encoding='utf8') as f: csv.writer(f, delimiter=sep).writerows(rows)

    def q(v): return json.dumps(v, ensure_ascii=False)
    put('data.json', q({'people': PEOPLE}))
    put('data.jsonl', '\n'.join(map(q, PEOPLE)))
    put('data.yaml', 'people:\n' + ''.join('  - ' + '\n    '.join(f'{k}: {q(v)}' for k, v in p.items()) + '\n' for p in PEOPLE))
    put('data.toml', '\n'.join('[[people]]\n' + '\n'.join(f'{k} = {q(v)}' for k, v in p.items()) for p in PEOPLE) + '\n')
    put('data.xml', '<?xml version="1.0" encoding="UTF-8"?><list>' + ''.join('<people>' + ''.join(f'<{k}>{escape(str(v))}</{k}>' for k, v in p.items()) + '</people>' for p in PEOPLE) + '</list>')


FILES = {'a.txt': b'hello archive\n', 'folder/' + 'long-name-' * 11 + '.txt': 'שלום\n'.encode(), 'folder/b.bin': bytes(range(256)) * 40}


def archive():
    with zipfile.ZipFile(S / 'pack.zip', 'w', zipfile.ZIP_DEFLATED) as z:
        for n, d in FILES.items(): z.writestr(n, d)
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode='w') as t:
        for n, d in FILES.items():
            i = tarfile.TarInfo(n)
            i.size = len(d)
            t.addfile(i, io.BytesIO(d))
    raw, one = raw.getvalue(), FILES['a.txt']
    for name, b in {'pack.tar': raw, 'pack.tgz': gzip.compress(raw), 'pack.tar.bz2': bz2.compress(raw), 'pack.tar.xz': lzma.compress(raw), 'a.txt.gz': gzip.compress(one), 'a.txt.bz2': bz2.compress(one), 'a.txt.xz': lzma.compress(one)}.items():
        (S / name).write_bytes(b)
    d = S / '_x'
    for n, b in FILES.items():
        (d / n).parent.mkdir(parents=True, exist_ok=True)
        (d / n).write_bytes(b)
    for out, extra in (('pack.7z', []), ('locked.zip', ['-psecret']), ('locked.7z', ['-psecret', '-mhe=on'])):
        (S / out).unlink(missing_ok=True)
        subprocess.run([r'C:\Program Files\7-Zip\7z.exe', 'a', *extra, str(S / out), '.'], cwd=d, check=True, stdout=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    shutil.rmtree(d)


def subs():
    put('subs.srt', '1\n00:00:01,000 --> 00:00:02,500\nHello <i>there</i>\n\n2\n01:02:03,004 --> 01:02:05,000\nשלום\nsecond line\n')
    put('subs.vtt', 'WEBVTT\n\nNOTE skip me\n\nintro\n00:01.000 --> 00:02.500 align:start\n<v Ann>Hello <i>there</i>\n\n01:02:03.004 --> 01:02:05.000\nשלום\nsecond line\n')
    put('subs.ass', '[Script Info]\nTitle: x\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:02.50,Default,,0,0,0,,{\\i1}Hello there{\\i0}\nDialogue: 0,1:02:03.00,1:02:05.00,Default,,0,0,0,,שלום\\Nsecond line\n')
    put('subs.sbv', '0:00:01.000,0:00:02.500\nHello there\n\n1:02:03.004,1:02:05.000\nשלום\nsecond line\n')


def font():
    from fontTools.fontBuilder import FontBuilder
    from fontTools.pens.t2CharStringPen import T2CharStringPen
    from fontTools.ttLib import TTFont
    src = ROOT / 'site/fonts/pdf/OpenSans-Regular.ttf'
    f = TTFont(src)
    f.save(S / 'font.ttf')
    names, gs, cs = ['.notdef', 'A', 'B', 'C'], f.getGlyphSet(), {}
    for n in names:
        p = T2CharStringPen(gs[n].width, gs)
        gs[n].draw(p)
        cs[n] = p.getCharString()
    fb = FontBuilder(f['head'].unitsPerEm, isTTF=False)
    fb.setupGlyphOrder(names)
    fb.setupCharacterMap({65: 'A', 66: 'B', 67: 'C'})
    fb.setupCFF('Sample', {'FullName': 'Sample'}, cs, {})
    fb.setupHorizontalMetrics({n: (gs[n].width, 0) for n in names})
    fb.setupHorizontalHeader(ascent=2189, descent=-600)
    fb.setupNameTable({'familyName': 'Sample', 'styleName': 'Regular'})
    fb.setupOS2()
    fb.setupPost()
    fb.save(S / 'font.otf')
    for fl in ('woff', 'woff2'):
        g = TTFont(src)
        g.flavor = fl
        g.save(S / f'font.{fl}')


if __name__ == '__main__':
    for fn in (data, video, audio, image, doc, archive, subs, font):
        fn()
        print(fn.__name__, 'ok', flush=True)
