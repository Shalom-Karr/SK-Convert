# SK Convert

![SK Convert with a mixed batch of files, all converted](docs/screenshot.png)

Change files into the type you need, in your browser, with nothing uploaded.

**Open it: [convert.shalomkarr.com](https://convert.shalomkarr.com/)**

## What it does

Drop in any mix of files or whole folders. Each file is recognised by its contents, the usual target is filled in, and you get the results one by one or as a ZIP.

| Kind | Reads | Writes |
| --- | --- | --- |
| Video | MP4, MOV, WMV, AVI, MKV, WebM, FLV, MPG, VOB, TS, 3GP, OGV, MXF, RM, DV | MP4, WebM, MKV, MOV, AVI, WMV, MPG, GIF, or just the sound |
| Audio | MP3, WAV, M4A, AAC, FLAC, OGG, Opus, WMA, AIFF, AMR, AC3, CAF, AU, MKA | MP3, M4A, WAV, FLAC, OGG, Opus, AIFF |
| Pictures | JPG, PNG, WebP, GIF, HEIC, AVIF, TIFF, BMP, ICO, SVG, PSD, TGA, JP2, PCX, PPM, QOI | JPG, PNG, WebP, AVIF, PDF, TIFF, BMP, ICO; GIF to MP4 and WebM |
| Documents | PDF, DOCX, ODT, RTF, EPUB, PPTX, Markdown, HTML, text | PDF, HTML, Markdown, text; PDF to JPG, PNG and text |
| Data | XLSX, XLS, ODS, CSV, TSV, JSON, JSONL, YAML, XML, TOML | XLSX, ODS, CSV, TSV, JSON, YAML, XML, TOML, HTML |
| Archives | ZIP, TAR, TAR.GZ, GZ, 7Z, RAR, TAR.BZ2, TAR.XZ | ZIP, TAR, TAR.GZ, or separate files |
| Subtitles | SRT, VTT, ASS, SSA, SBV | SRT, VTT, text |
| Fonts | TTF, OTF, WOFF, WOFF2 | WOFF2, WOFF, TTF or OTF |

Not every type goes to every other type. [docs/TESTED.md](docs/TESTED.md) lists each pair, all of them converted and checked.

## Honest limits

- Size limits per file on a computer: video 4 GB, audio 2 GB, archives 500 MB (1 GB unpacked), pictures and documents 200 MB, data 100 MB. Phones have lower ones. The numbers are in `LIMITS` in `site/formats.js`. The page warns at a quarter of the limit, and the finished file must fit in memory.
- On a computer with 8 GB of memory or more, a video job sets aside about 2 GB while it runs: 1.8 GB measured for a small clip in Chromium. The single-core engine took 0.4 GB for the same clip; it is used on phones and smaller computers, and whenever the big one cannot start. Larger pictures and results add to that.
- Video is slower than in a desktop program. Computers with at least 8 GB of memory use all processor cores; others, phones and tablets use one. H.264 video in MKV, MOV, FLV or TS becomes MP4 without re-encoding.
- Word, OpenDocument and e-book files keep their text, headings, lists, tables and pictures, not their exact layout. PPTX and RTF give text only.
- Spreadsheets keep values and sheets, not colours, charts or widths.
- Not supported: camera RAW, old .doc and .ppt, PDF to Word, OCR, writing HEIC, JPEG XL, Kindle books, anything with a password or copy protection.

## Run it yourself

The site is plain files in `site/`; there is no build step.

```bash
python tests/server.py    # prints its address; sends the same headers as Cloudflare Pages
```

Any static host works. Without the headers in `site/_headers`, video falls back to one processor core.

## How it is put together

| File in `site/` | Job |
| --- | --- |
| `formats.js` | The one list of types and targets, and recognition of files |
| `app.js` | The page: list, options, progress, downloads |
| `convert.js` | Sends each file to the right part |
| `av.js`, `av-worker.js` | Video, audio and rare pictures through FFmpeg |
| `image.js`, `document.js`, `archive.js` | Work that needs the page |
| `convert-worker.js` | Codecs, spreadsheets, data, archives, subtitles and fonts, off the page |
| `vendor/` | Libraries, copied in by `npm ci && npm run vendor` |

- Cloudflare Pages accepts files up to 25 MB. The FFmpeg engine is 33 MB, so it is stored gzipped (12 MB) and unpacked in the browser.
- There are two engines. The many-core one needs the cross-origin isolation headers; if it stops responding for a minute, the job starts again on the single-core one.
- PDFs from documents are laid out by the browser in a hidden frame that runs no scripts, then every line is drawn as real text at the same place. Letters outside the built-in fonts are drawn as small pictures.
- The content security policy allows connections to this site only.

## Tests

```bash
pip install playwright pillow pillow-heif python-docx python-pptx openpyxl xlwt pymupdf fonttools brotli pyyaml && playwright install
node tests/unit.mjs               # recognition of every sample, targets and size limits, no browser
python tests/server_check.py     # the test server stays inside its folders
python tests/make_samples.py     # also needs ffmpeg and 7-Zip
python tests/run_pairs.py        # every advertised pair, checked by other programs
python tests/edges.py            # recognition, damaged and locked files, cancel, ZIP
python tests/report.py           # writes docs/TESTED.md, or refuses
```

## License

SK Convert is under the [GNU General Public License, version 3 or later](LICENSE). The libraries keep their own licenses, listed with their exact sources on [the licenses page](site/licenses.html); the FFmpeg engine is GPL-2.0-or-later, the picture decoder for HEIC is LGPL-3.0.

Made by [Shalom Karr](https://shalomkarr.com).
