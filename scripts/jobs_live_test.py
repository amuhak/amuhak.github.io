"""Tests the live feed on the real host names, both mapped to this machine. A slow brotli stream plays the bucket.
python scripts/jobs_live_test.py <listings.ndjson> <listings.ndjson.br> <cert.pem> <key.pem> <out dir>"""
import base64, http.server, json, os, ssl, sys, threading, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8'); plain, br, cert, key, out = sys.argv[1:]; ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); mode, seen = 'live', {}
HOSTILE = '\n'.join([json.dumps({'generated_at': '2026-12-27T10:00:00Z', 'window_days': 30, 'count': 9}), 'not json', '[]', 'null', '{"c":5,"t":{}}'] + [json.dumps(r) for r in (
    {'c': 'JS link', 't': 'x', 'u': 'javascript:alert(1)', 'l': [], 'd': 1798415803}, {'c': 'User link', 't': 'x', 'u': 'https://a:b@example.com', 'l': [], 'd': 1798415803}, {'c': 'Off topic', 't': 'x', 'u': 'https://example.com', 'd': 1798415803, 'x': 1},
    {'c': '<img src=x onerror=alert(1)>' * 9, 't': 'A' * 5000, 'u': 'https://example.com/1', 'l': ['P' * 900, 7, None], 'd': 1798415803}, {'c': 'Bidi \u202e\u0000\u200bCo', 't': 'Tab\t\nTitle', 'u': 'http://example.com/2', 'l': 'nowhere', 'd': 1798415803, 's': 9})]).encode()
class Feed(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        seen.update(sent=0, cut=False); body = open(br, 'rb').read() if mode in ('live', 'nocors') else HOSTILE if mode == 'hostile' else b'<html>' * 9000 if mode == 'garbage' else b''
        self.send_response(200); self.send_header('Content-Type', 'application/x-ndjson'); mode in ('live', 'nocors') and self.send_header('Content-Encoding', 'br'); mode != 'nocors' and self.send_header('Access-Control-Allow-Origin', 'https://www.amuhak.com'); self.send_header('Content-Length', str(len(body) or 9999)); self.end_headers()
        try:
            for i in range(0, len(body), 2048): self.wfile.write(body[i:i + 2048]); self.wfile.flush(); seen['sent'] += 2048; time.sleep(.02)
            if mode == 'hang': time.sleep(12)
        except OSError: seen['cut'] = True
class Site(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=ROOT)
    def log_message(self, *a): pass
Site.extensions_map = {**Site.extensions_map, '.js': 'text/javascript'}
for port, h in ((8463, Site), (8464, Feed)):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), h); s.daemon_threads = True; c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(cert, key); s.socket = c.wrap_socket(s.socket, server_side=True, do_handshake_on_connect=False); threading.Thread(target=s.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-gpu', '--ignore-certificate-errors', '--host-resolver-rules=MAP www.amuhak.com 127.0.0.1:8463,MAP data.amuhak.com 127.0.0.1:8464'])
    for mode in ('live', 'hostile', 'nocors', 'garbage', 'hang'):
        g = b.new_page(viewport={'width': 1600, 'height': 1100}); errs, popped = [], []; g.on('console', lambda m: errs.append(m.text[:110]) if m.type == 'error' else None); g.on('pageerror', lambda e: errs.append('PAGE ' + str(e))); g.on('dialog', lambda d: (popped.append(1), d.dismiss()))
        t = time.time(); g.goto('https://www.amuhak.com/src/lab/index.html?shop=jobs'); g.wait_for_function("document.querySelectorAll('.jobs-list button').length > 1", timeout=15000); dt = time.time() - t; g.wait_for_timeout(2500)
        rows = g.eval_on_selector_all('.jobs-list button', 'a => a.map(b => b.textContent)'); open(f'{out}/live_{mode}.png', 'wb').write(base64.b64decode(g.evaluate("shop.canvas.board.toDataURL().split(',')[1]")))
        print(f'{mode:8} {len(rows) - 1:3} slips in {dt:.1f}s, first: {rows[1][:80]!r}; feed bytes sent {seen["sent"]} cut {seen["cut"]}; dialogs {len(popped)}; errors {errs}'); g.evaluate('closeShop()'); g.close()
    b.close()
print('the first listing in the copy is', json.loads(open(plain, encoding='utf-8').read().split('\n')[1])['c'], 'and the file is', os.path.getsize(br), 'bytes')
