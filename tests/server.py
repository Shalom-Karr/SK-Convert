"""Local server that sends the same headers as Cloudflare Pages (site/_headers), plus /__samples/ and an upload sink for tests."""
import http.server, pathlib, sys, threading, urllib.parse
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, SAMPLES, OUT = ROOT / 'site', ROOT / 'tests/samples', ROOT / 'tests/out'
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
         '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png'}


def rules():
    out = []
    for line in (SITE / '_headers').read_text().splitlines():
        if line and not line.startswith(' '): out.append((line.strip(), []))
        elif line.strip(): out[-1][1].append(tuple(x.strip() for x in line.split(':', 1)))
    return out


class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a): pass

    def translate_path(self, p):
        p = urllib.parse.unquote(p.split('?')[0])
        return str(SAMPLES / p[11:]) if p.startswith('/__samples/') else str(SITE / (p.lstrip('/') or 'index.html'))

    def guess_type(self, p): return TYPES.get(pathlib.Path(p).suffix, 'application/octet-stream')

    def end_headers(self):
        if not self.path.startswith('/__'):
            for pat, hs in rules():
                if self.path.startswith(pat.rstrip('*')):
                    for k, v in hs: self.send_header(k, v)
        super().end_headers()

    def do_POST(self):
        body = self.rfile.read(int(self.headers['Content-Length']))
        p = OUT / urllib.parse.unquote(self.path[7:])
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(body)
        self.send_response(204)
        self.send_header('Content-Length', '0')
        self.end_headers()


def start(port=8791):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), H)
    s.daemon_threads = True
    s.handle_error = lambda *a: None
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 8791), H).serve_forever()
