# Tested conversions

Every pair the site offers, 565 in all, was converted by the site itself in Chromium on Windows with its security policy switched on. Each result was then opened with a different program: ffprobe and FFmpeg for video and audio, Pillow for pictures, PyMuPDF for PDFs, openpyxl and Python for data, fontTools for fonts. This file is written by `tests/report.py` and is refused if a pair is missing or fails.

The samples are made by `tests/make_samples.py`, except the two RAR files. RAR archives can only be made with a paid program, so those come from the test suite of [libarchive](https://github.com/libarchive/libarchive).

They are small, clean files. Real files vary more, so a pair on this list can still fail on an unusual codec or a damaged file.

## Other browsers

A shorter check, not every pair. Real Safari, iPhones and Android phones have not been tested.

| Browser engine | Passed | Did not pass |
| --- | --- | --- |
| WebKit, the engine of Safari (Playwright build on Windows) | 295 of 295 | none |
| Firefox | 48 of 48 | none |

## Video

| Sample | To | Checked result |
| --- | --- | --- |
| video.3gp | MOV, MP4 | 176x144, 3.01 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | WEBM | 176x144, 3.04 s, vp8, picture matches, 3.01 s, 440 Hz tone |
|  | MKV | 176x144, 3.14 s, h264, picture matches, 3.07 s, 440 Hz tone |
|  | AVI | 176x144, 3.17 s, mpeg4, picture matches, 3.17 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.01 s, 440 Hz tone |
|  | WMV | 176x144, 3.14 s, wmv2, picture matches, 3.01 s, 440 Hz tone |
|  | MPG | 176x144, 3.01 s, mpeg2video, picture matches, 3.02 s, 440 Hz tone |
|  | GIF | 192x144, 3.00 s, gif, picture matches |
| video.avi | MOV, MP4 | 320x240, 3.04 s, h264, picture matches, 3.02 s, 440 Hz tone |
|  | WEBM | 320x240, 3.04 s, vp8, picture matches, 3.02 s, 440 Hz tone |
|  | MKV | 320x240, 3.04 s, h264, picture matches, 3.03 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.02 s, 440 Hz tone |
|  | WMV | 320x240, 3.13 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.05 s, mpeg2video, picture matches, 3.02 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.dv | MOV, MP4 | 720x576, 3.00 s, h264, picture matches, 3.00 s, 440 Hz tone |
|  | WEBM | 720x576, 3.01 s, vp8, picture matches, 3.00 s, 439 Hz tone |
|  | MKV | 720x576, 3.02 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | AVI | 720x576, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | AIFF, FLAC, MP3, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | WMV | 720x576, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | M4A | 3.00 s, 440 Hz tone |
|  | MPG | 720x576, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 480x360, 3.00 s, gif, picture matches |
| video.flv | MOV, MP4 | 320x240, 3.04 s, h264, picture matches, 3.03 s, 440 Hz tone |
|  | WEBM | 320x240, 3.04 s, vp8, picture matches, 3.03 s, 440 Hz tone |
|  | MKV | 320x240, 3.05 s, h264, picture matches, 3.04 s, 440 Hz tone |
|  | AVI | 320x240, 3.08 s, mpeg4, picture matches, 3.06 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.03 s, 440 Hz tone |
|  | WMV | 320x240, 3.13 s, wmv2, picture matches, 3.02 s, 440 Hz tone |
|  | MPG | 320x240, 3.05 s, mpeg2video, picture matches, 3.05 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.mkv | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 440 Hz tone |
|  | WEBM | 320x240, 3.02 s, vp8, picture matches, 3.01 s, 439 Hz tone |
|  | AVI | 320x240, 3.05 s, mpeg4, picture matches, 3.05 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.01 s, 439 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.02 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.mov | MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 439 Hz tone |
|  | WEBM | 320x240, 3.01 s, vp8, picture matches, 3.00 s, 439 Hz tone |
|  | MKV | 320x240, 3.02 s, h264, picture matches, 3.00 s, 439 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.mp4 | MKV | 320x240, 3.02 s, h264, picture matches, 3.01 s, 439 Hz tone |
|  | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 439 Hz tone |
|  | WEBM | 320x240, 3.01 s, vp8, picture matches, 3.00 s, 439 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.mpg | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 440 Hz tone |
|  | WEBM | 320x240, 3.01 s, vp8, picture matches, 3.00 s, 440 Hz tone |
|  | MKV | 320x240, 3.02 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.00 s, 440 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.mxf | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 440 Hz tone |
|  | WEBM | 320x240, 3.01 s, vp8, picture matches, 3.00 s, 439 Hz tone |
|  | MKV | 320x240, 3.02 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | AIFF, FLAC, MP3, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | M4A | 3.00 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.ogv | MKV | 320x240, 3.02 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | WEBM | 320x240, 3.01 s, vp8, picture matches, 3.00 s, 439 Hz tone |
|  | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 440 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MP3, OPUS | 3.00 s, 439 Hz tone |
|  | AIFF, FLAC, M4A, OGG, WAV | 3.00 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.rm | MOV, MP4 | 320x240, 3.01 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | WEBM | 320x240, 3.02 s, vp8, picture matches, 3.01 s, 440 Hz tone |
|  | MKV | 320x240, 3.03 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | AVI | 320x240, 3.05 s, mpeg4, picture matches, 3.05 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.01 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.02 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.ts | MKV, MOV, MP4 | 320x240, 3.03 s, h264, picture matches, 3.03 s, 440 Hz tone |
|  | WEBM | 320x240, 3.04 s, vp8, picture matches, 3.03 s, 440 Hz tone |
|  | AVI | 320x240, 3.08 s, mpeg4, picture matches, 3.07 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.03 s, 440 Hz tone |
|  | WMV | 320x240, 3.13 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.05 s, mpeg2video, picture matches, 3.05 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.vob | MOV, MP4 | 320x240, 3.01 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | WEBM | 320x240, 3.02 s, vp8, picture matches, 3.01 s, 440 Hz tone |
|  | MKV | 320x240, 3.03 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | AVI | 320x240, 3.05 s, mpeg4, picture matches, 3.05 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.01 s, 440 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.02 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.webm | MOV, MP4 | 320x240, 3.00 s, h264, picture matches, 3.00 s, 439 Hz tone |
|  | MKV | 320x240, 3.02 s, h264, picture matches, 3.01 s, 439 Hz tone |
|  | AVI | 320x240, 3.04 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | MP3 | 3.00 s, 440 Hz tone |
|  | AIFF, FLAC, M4A, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | WMV | 320x240, 3.09 s, wmv2, picture matches, 2.99 s, 440 Hz tone |
|  | MPG | 320x240, 3.01 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |
| video.wmv | MOV, MP4 | 320x240, 3.03 s, h264, picture matches, 3.01 s, 440 Hz tone |
|  | MKV | 320x240, 3.09 s, h264, picture matches, 2.99 s, 440 Hz tone |
|  | WEBM | 320x240, 3.08 s, vp8, picture matches, 2.99 s, 440 Hz tone |
|  | AIFF, FLAC, MP3, OGG, OPUS, WAV | 2.99 s, 440 Hz tone |
|  | AVI | 320x240, 3.10 s, mpeg4, picture matches, 3.02 s, 440 Hz tone |
|  | M4A | 3.01 s, 440 Hz tone |
|  | MPG | 320x240, 3.08 s, mpeg2video, picture matches, 3.00 s, 440 Hz tone |
|  | GIF | 320x240, 3.00 s, gif, picture matches |

## Audio

| Sample | To | Checked result |
| --- | --- | --- |
| audio.aac | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.04 s, 440 Hz tone |
| audio.ac3 | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.03 s, 440 Hz tone |
| audio.aiff | FLAC, M4A, MP3, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | OGG | 3.00 s, 440 Hz tone |
| audio.amr | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.02 s, 440 Hz tone |
| audio.au | AIFF, FLAC, M4A, MP3, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | OGG | 3.00 s, 440 Hz tone |
| audio.caf | AIFF, FLAC, M4A, MP3, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | OGG | 3.00 s, 440 Hz tone |
| audio.flac | AIFF, M4A, MP3, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | OGG | 3.00 s, 440 Hz tone |
| audio.m4a | AIFF, FLAC, MP3, OGG, OPUS, WAV | 3.00 s, 440 Hz tone |
| audio.mka | AIFF, FLAC, M4A, MP3, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
| audio.mp3 | AIFF, FLAC, OGG, OPUS, WAV | 3.00 s, 439 Hz tone |
|  | M4A | 3.00 s, 440 Hz tone |
| audio.ogg | AIFF, FLAC, M4A, MP3, OPUS, WAV | 3.00 s, 439 Hz tone |
| audio.opus | AIFF, FLAC, M4A, MP3, OGG, WAV | 3.00 s, 439 Hz tone |
| audio.wav | AIFF, FLAC, M4A, MP3, OPUS | 3.00 s, 439 Hz tone |
|  | OGG | 3.00 s, 440 Hz tone |
| audio.wma | AIFF, FLAC, MP3, OGG, OPUS, WAV | 2.97 s, 440 Hz tone |
|  | M4A | 3.00 s, 440 Hz tone |

## Pictures

| Sample | To | Checked result |
| --- | --- | --- |
| image.avif | BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.bmp | AVIF, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.gif | JPG, PNG, WEBP | 160x120, matches the first frame |
|  | MP4 | 160x120, 3.00 s, h264, picture matches |
|  | WEBM | 160x120, 3.00 s, vp8, picture matches |
| image.heic | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.ico | AVIF, BMP, JPG, PNG, TIFF, WEBP | 64x64, colours right |
|  | PDF | 1 page, colours right |
| image.jp2 | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.jpg | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.pcx | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.png | AVIF, BMP, JPG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.ppm | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.psd | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.qoi | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.svg | AVIF, BMP, JPG, PNG, TIFF, WEBP | 1024x614, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.tga | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.tiff | AVIF, BMP, JPG, PNG, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| image.webp | AVIF, BMP, JPG, PNG, TIFF | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| pages.tiff | AVIF, BMP, JPG, PNG, WEBP | 2 pages, 200x120, colours right |
|  | PDF | 2 pages, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |
| rotated.jpg | AVIF, BMP, JPG, PNG, TIFF, WEBP | 200x120, colours right |
|  | PDF | 1 page, colours right |
|  | ICO | 16, 32, 48 and 256 px, colours right |

## Documents

| Sample | To | Checked result |
| --- | --- | --- |
| doc.docx | PDF | 2 pages, searchable text, bold, picture |
|  | HTML | headings, bold and words kept |
|  | TXT | all words kept |
|  | MD | marks and words kept |
| doc.epub | HTML | headings, bold and words kept |
|  | MD | marks and words kept |
|  | TXT | all words kept |
|  | PDF | 2 pages, searchable text, bold, picture |
| doc.html | TXT | all words kept |
|  | MD | marks and words kept |
|  | PDF | 1 page, searchable text, bold, picture |
| doc.md | HTML | headings, bold and words kept |
|  | TXT | all words kept |
|  | PDF | 1 page, searchable text |
| doc.odt | HTML | headings, bold and words kept |
|  | TXT | all words kept |
|  | PDF | 1 page, searchable text, bold, picture |
|  | MD | marks and words kept |
| doc.pdf | JPG, PNG | 2 pages at 150 dpi, colours and words right |
|  | TXT | text of both pages |
| doc.pptx | MD | marks and words kept |
|  | HTML, TXT | all words kept |
| doc.rtf | HTML, TXT | all words kept |
|  | PDF | 1 page, searchable text |
| doc.txt | HTML | all words kept |
|  | PDF | 3 pages, searchable text |

## Data and spreadsheets

| Sample | To | Checked result |
| --- | --- | --- |
| data.csv | HTML, JSON, ODS, TSV, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.json | CSV, TOML, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.jsonl | CSV, JSON, TOML, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.ods | CSV, HTML, JSON, TSV, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.toml | CSV, JSON, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.tsv | CSV, HTML, JSON, ODS, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.xls | CSV, HTML, JSON, ODS, TSV, XLSX, XML, YAML | all rows, leading zeros and Hebrew kept |
| data.xlsx | CSV, HTML, JSON, ODS, TSV, XML, YAML | all rows, leading zeros and Hebrew kept, both sheets |
| data.xml | CSV, JSON, TOML, XLSX, YAML | all rows, leading zeros and Hebrew kept |
| data.yaml | CSV, JSON, TOML, XLSX, XML | all rows, leading zeros and Hebrew kept |

## Archives

| Sample | To | Checked result |
| --- | --- | --- |
| a.txt.gz | ZIP, separate files | 1 file, byte for byte the same |
| pack.7z | TAR, TAR.GZ, ZIP, separate files | 3 files, byte for byte the same |
| pack.tar | TAR.GZ, ZIP, separate files | 3 files, byte for byte the same |
| pack.tar.bz2 | TAR, TAR.GZ, ZIP, separate files | 3 files, byte for byte the same |
| pack.tar.xz | TAR, TAR.GZ, ZIP, separate files | 3 files, byte for byte the same |
| pack.tgz | TAR, ZIP, separate files | 3 files, byte for byte the same |
| pack.zip | TAR, TAR.GZ, separate files | 3 files, byte for byte the same |
| v4.rar | TAR, TAR.GZ, ZIP, separate files | 2 files, all readable |
| v5.rar | TAR, TAR.GZ, ZIP, separate files | 4 files, all readable |

## Subtitles

| Sample | To | Checked result |
| --- | --- | --- |
| subs.ass | SRT, VTT | both lines and their times |
|  | TXT | both lines |
| subs.sbv | SRT, VTT | both lines and their times |
|  | TXT | both lines |
| subs.srt | VTT | both lines and their times |
|  | TXT | both lines |
| subs.vtt | TXT | both lines |
|  | SRT | both lines and their times |

## Fonts

| Sample | To | Checked result |
| --- | --- | --- |
| font.otf | WOFF, WOFF2 | 3 characters, same shapes and widths |
| font.ttf | WOFF, WOFF2 | 1010 characters, same shapes and widths |
| font.woff | TTF, WOFF2 | 1010 characters, same shapes and widths |
| font.woff2 | TTF, WOFF | 1010 characters, same shapes and widths |
