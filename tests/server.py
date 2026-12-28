"""Local server that sends the same headers as Cloudflare Pages (site/_headers), plus /__samples/ and an upload sink for tests."""
import http.server, pathlib, sys, threading, urllib.parse
ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE, SAMPLES, OUT = ROOT / 'site', ROOT / 'tests/samples', ROOT / 'tests/out'
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
         '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png'}

MAX_BODY = 64 * 1024 * 1024  # the largest converted sample is a few MB


def inside(root, name):
    """The path of name under root, or None when it would leave root or is root itself."""
    try: p = (root / name).resolve()
    except (OSError, ValueError): return None
    root = root.resolve()
    return p if p != root and p.is_relative_to(root) else None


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
        got = inside(SAMPLES, p[11:]) if p.startswith('/__samples/') else inside(SITE, p.lstrip('/') or 'index.html')
        return str(got or SITE / '__refused__')

    def local(self):
        return self.headers.get('Host') == f'127.0.0.1:{self.server.server_port}'

    def refuse(self, code):
        self.close_connection = True
        left = self.headers.get('Content-Length', '')
        if left.isdecimal() and int(left) <= 65536: self.rfile.read(int(left))  # otherwise Windows resets the connection before the answer arrives
        self.send_error(code)

    def do_GET(self): super().do_GET() if self.local() else self.refuse(403)

    def do_HEAD(self): super().do_HEAD() if self.local() else self.refuse(403)

    def guess_type(self, p): return TYPES.get(pathlib.Path(p).suffix, 'application/octet-stream')

    def end_headers(self):
        if not self.path.startswith('/__'):
            for pat, hs in rules():
                if self.path.startswith(pat.rstrip('*')):
                    for k, v in hs: self.send_header(k, v)
        super().end_headers()

    def do_POST(self):
        # Any web page can send a POST to this computer, so only the site served from here may write, and only inside OUT.
        if not self.local() or self.headers.get('Origin') != f'http://127.0.0.1:{self.server.server_port}': return self.refuse(403)
        size = self.headers.get('Content-Length', '')
        if not size.isdecimal(): return self.refuse(411)
        if int(size) > MAX_BODY: return self.refuse(413)
        p = inside(OUT, urllib.parse.unquote(self.path[7:])) if self.path.startswith('/__out/') else None
        if not p: return self.refuse(403)
        body = self.rfile.read(int(size))
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(body)
        self.send_response(204)
        self.send_header('Content-Length', '0')
        self.end_headers()


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False  # on Windows, True would let this share a port with another program

    def handle_error(self, *a): pass


def start(port=0):
    """Serve on 127.0.0.1 in the background; port 0 takes any free one, found in .server_port."""
    s = Server(('127.0.0.1', port), H)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


if __name__ == '__main__':
    s = Server(('127.0.0.1', int(sys.argv[1]) if len(sys.argv) > 1 else 0), H)
    print(f'http://127.0.0.1:{s.server_port}', flush=True)
    s.serve_forever()
