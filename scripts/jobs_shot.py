"""Screenshots and timings of the jobs shop. python scripts/jobs_shot.py <out dir> [query]"""
import sys, time, base64
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8'); out, q = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-gpu']); g = b.new_page(viewport={'width': 1700, 'height': 1250}); errs = []
    g.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto('http://127.0.0.1:8123/src/lab/index.html?shop=jobs' + q); g.wait_for_function('window.shop')
    grab = lambda n: [open(f'{out}/{n}_{s}.png', 'wb').write(base64.b64decode(g.evaluate(f"shop.canvas.{s}.toDataURL().split(',')[1]"))) for s in ('board', 'machine')]
    log = lambda: g.inner_text('#log'); time.sleep(.9); grab('j0'); time.sleep(3.2); grab('j1'); print(log()); time.sleep(2); grab('j2'); time.sleep(8); grab('j3'); print(log()); g.keyboard.press('ArrowRight'); time.sleep(.5); g.keyboard.press('ArrowRight'); time.sleep(.5); grab('j4'); print(log())
    g.keyboard.press('Enter'); print(log()); g.keyboard.press('s'); time.sleep(1); grab('j5'); print(log()); time.sleep(4); grab('j6')
    f = g.evaluate('frames_ms'); f2 = sorted(f); print('ticks', len(f), 'avg', sum(f) / len(f), 'p99', f2[int(len(f) * .99)], 'max', f2[-1]); g.evaluate('closeShop()'); print('workers left', len(g.workers)); print('errors', errs); b.close()
