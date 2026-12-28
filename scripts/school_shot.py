"""Screenshots and timings of a shop in the lab. python scripts/school_shot.py <out dir> [query]"""
import sys, time
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8'); out, q = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else ''
with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-gpu']); g = b.new_page(viewport={'width': 1700, 'height': 1250}); errs = []
    g.on('console', lambda m: errs.append(m.text) if m.type in ('error', 'warning') else None); g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto('http://127.0.0.1:8123/src/lab/index.html?shop=school' + q); g.wait_for_function('window.shop')
    grab = lambda n: [open(f'{out}/{n}_{s}.png', 'wb').write(__import__('base64').b64decode(g.evaluate(f"shop.canvas.{s}.toDataURL().split(',')[1]"))) for s in ('blackboard', 'spines')]
    log = lambda: g.inner_text('#log'); time.sleep(.6); grab('a0'); time.sleep(5); grab('a1'); print(log())
    for n in range(int(sys.argv[3]) if len(sys.argv) > 3 else 3):
        g.keyboard.press(str(1 + n % 4)); time.sleep(3.4); grab(f'b{n}'); print(log()); g.keyboard.press('Enter'); time.sleep(.45); grab(f'c{n}'); time.sleep(4.2); grab(f'd{n}'); print(log())
    f = g.evaluate('frames_ms'); f2 = sorted(f); print('ticks', len(f), 'avg', sum(f) / len(f), 'p99', f2[int(len(f) * .99)], 'max', f2[-1]); print('errors', errs); b.close()
