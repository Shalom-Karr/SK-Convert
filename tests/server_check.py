"""The test server must refuse anything that would read or write outside its folders, or that comes from another page."""
import http.client, server
server.OUT.mkdir(exist_ok=True)
PORT = server.start().server_port
HOME, HOST = f'http://127.0.0.1:{PORT}', f'127.0.0.1:{PORT}'


def send(method, path, origin=HOME, host=HOST, body=b'x', length=None):
    c = http.client.HTTPConnection('127.0.0.1', PORT, timeout=10)
    c.putrequest(method, path, skip_host=True)
    c.putheader('Host', host)
    if origin: c.putheader('Origin', origin)
    if method == 'POST': c.putheader('Content-Length', length or str(len(body)))
    c.endheaders(body if method == 'POST' else None)
    return c.getresponse().status


escaped = [server.ROOT / 'tests/_escape.txt', server.ROOT / '_escape.txt', server.pathlib.Path('C:/_escape.txt')]
for want, *args in [
    (403, 'POST', '/__out/../_escape.txt'), (403, 'POST', '/__out/%2e%2e%2f_escape.txt'), (403, 'POST', '/__out/..%5c..%5c_escape.txt'), (403, 'POST', '/__out/a/../../_escape.txt'),
    (403, 'POST', '/__out/C:/_escape.txt'), (403, 'POST', '/__out/C%3A%2F_escape.txt'), (403, 'POST', '/__out//_escape.txt'), (403, 'POST', '/__out/'), (403, 'POST', '/__out/.'), (403, 'POST', '/index.html'),
    (403, 'POST', '/__out/_ok.txt', 'https://example.com'), (403, 'POST', '/__out/_ok.txt', None), (403, 'POST', '/__out/_ok.txt', 'null'), (403, 'POST', '/__out/_ok.txt', HOME, f'evil.example:{PORT}'),
    (413, 'POST', '/__out/_ok.txt', HOME, HOST, b'', str(server.MAX_BODY + 1)), (411, 'POST', '/__out/_ok.txt', HOME, HOST, b'', '-1'),
    (404, 'GET', '/../package.json'), (404, 'GET', '/%2e%2e%2fpackage.json'), (404, 'GET', '/__samples/../server.py'), (404, 'GET', '/__samples/%2e%2e%2fserver.py'), (404, 'GET', '/C:/Windows/win.ini'), (404, 'GET', '/__samples/C:/Windows/win.ini'),
    (403, 'GET', '/index.html', HOME, 'evil.example'), (200, 'GET', '/'), (200, 'GET', '/__samples/data.csv'), (204, 'POST', '/__out/_ok.txt'),
]:
    got = send(*args)
    assert got == want, f'{args}: got {got}, expected {want}'
assert not any(p.exists() for p in escaped), 'a file was written outside tests/out'
assert (server.OUT / '_ok.txt').read_bytes() == b'x'
(server.OUT / '_ok.txt').unlink()
print('server check ok')
