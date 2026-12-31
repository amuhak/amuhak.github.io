"""A browser that somebody else drives, one command at a time (for agents that test by looking).
python scripts/drive.py PORT PHONE|desktop|WxH[@dpr] URL [chromium|webkit|firefox] [folder]     then: curl -s localhost:PORT -d 'tap 180 300'
Coordinates are CSS px and match the pictures. Commands: shot NAME | tap X Y | click X Y | move X Y | drag X1 Y1 X2 Y2 | key NAME | type TEXT | wait S | size W H | back | forward | reload | goto URL | net slow|fast|offline | tree | js CODE | log | quit"""
import sys, os, time; from http.server import BaseHTTPRequestHandler, HTTPServer; from playwright.sync_api import sync_playwright
port, dev, url = int(sys.argv[1]), sys.argv[2], sys.argv[3]; br = sys.argv[4] if len(sys.argv) > 4 else 'chromium'; out = os.path.abspath(sys.argv[5] if len(sys.argv) > 5 else f'.work/out/drive/{port}'); os.makedirs(out, exist_ok=True)
KNOWN = {'s22': (360, 648, 3), 'iphone': (393, 659, 3), 'pixel': (412, 785, 2.625)}; phone = dev in KNOWN
if phone: w, h, d = KNOWN[dev]
elif dev == 'desktop': w, h, d = 1920, 1080, 1
else: wh, _, q = dev.partition('@'); (w, h), d = map(int, wh.split('x')), float(q or 1)
P = sync_playwright().start(); B = P.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']) if br == 'chromium' else getattr(P, br).launch()
C = B.new_context(viewport=dict(width=w, height=h), device_scale_factor=d, **(dict(has_touch=True, is_mobile=True) if phone and br != 'firefox' else {})); G = C.new_page(); LOG = []
def watch(p): p.on('console', lambda m: LOG.append(f'{m.type}: {m.text[:300]}')); p.on('pageerror', lambda e: LOG.append(f'PAGE ERROR {str(e)[:300]}')); p.on('requestfailed', lambda r: LOG.append(f'request failed: {r.url[:160]}'))
watch(G); C.on('page', lambda p: LOG.append(f'opened a new tab: {p.url}')); G.goto(url)
def do(line):
    k, _, a = line.strip().partition(' '); n = lambda: [float(x) for x in a.split()]
    if k == 'shot': f = os.path.join(out, (a or 'shot') + '.png'); G.screenshot(path=f, scale='css'); return f
    if k == 'tap': G.touchscreen.tap(*n())
    elif k == 'click': G.mouse.click(*n())
    elif k == 'move': G.mouse.move(*n(), steps=10)
    elif k == 'drag': x, y, u, v = n(); G.mouse.move(x, y); G.mouse.down(); G.mouse.move(u, v, steps=15); G.mouse.up()
    elif k == 'key': G.keyboard.press(a)
    elif k == 'type': G.keyboard.type(a, delay=70)
    elif k == 'wait': G.wait_for_timeout(min(float(a), 20) * 1000)
    elif k == 'size': x, y = n(); G.set_viewport_size(dict(width=int(x), height=int(y)))
    elif k == 'back': G.go_back()
    elif k == 'forward': G.go_forward()
    elif k == 'reload': G.reload()
    elif k == 'goto': G.goto(a)
    elif k == 'net': C.set_offline(a == 'offline'); br == 'chromium' and C.new_cdp_session(G).send('Network.emulateNetworkConditions', dict(offline=a == 'offline', latency=300 if a == 'slow' else 0, downloadThroughput=150_000 if a == 'slow' else -1, uploadThroughput=60_000 if a == 'slow' else -1))
    elif k == 'tree': return G.locator('body').aria_snapshot()
    elif k == 'js': return repr(G.evaluate(a))
    elif k == 'log': r = '\n'.join(LOG) or 'nothing logged'; LOG.clear(); return r
    else: return __doc__
    return f'ok, at {G.url} "{G.title()}"'
class S(BaseHTTPRequestHandler):
    def do_POST(self):
        t = self.rfile.read(int(self.headers['content-length'])).decode()
        try: r = 'bye' if t.strip() == 'quit' else do(t)
        except Exception as e: r = f'FAILED {str(e)[:400]}'
        self.send_response(200); self.send_header('content-type', 'text/plain; charset=utf-8'); self.end_headers(); self.wfile.write((r + '\n').encode()); S.stop = t.strip() == 'quit'
    def log_message(self, *a): pass
S.stop = False; print('ready', port, flush=True); H = HTTPServer(('127.0.0.1', port), S)
while not S.stop: H.handle_request()
B.close(); P.stop()
