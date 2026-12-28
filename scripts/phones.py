"""Every phone we care about, both ways up, with and without browser bars: is anything cut off, covered or too small to tap?
python scripts/phones.py URL [filter]   Pictures go to .work/out/phones/. CPU is slowed 6x, so late first frames show up too. Sizes are CSS px; the Samsung ones are measured from screenshots, the rest are estimates."""
import sys, os; from concurrent.futures import ThreadPoolExecutor; from playwright.sync_api import sync_playwright
DEV = {      # upright with bars, sideways with bars, whole screen, pixel ratio
    's22u': ((360, 648), (702, 278), (360, 772), 3), 's24u': ((360, 656), (710, 278), (360, 780), 3), 'pixel': ((412, 785), (863, 313), (412, 915), 2.625),
    'ip16pro': ((402, 681), (750, 332), (402, 874), 3), 'ip14pro': ((393, 659), (734, 323), (393, 852), 3), 'ip15': ((393, 659), (734, 323), (393, 852), 3)}
JS = """() => { const W = innerWidth, H = innerHeight, bad = [], R = r => [r.x * W, r.y * H, (r.x + r.w) * W, (r.y + r.h) * H], over = b => Math.max(0, -b[0], -b[1], b[2] - W, b[3] - H), s = street, bar = [...document.querySelectorAll('#bar a, #bar button')].filter(e => e.offsetWidth).map(e => e.getBoundingClientRect());
  for (const e of bar) if (e.left < 0 || e.right > W || e.bottom > H) bad.push('bar item off screen'); for (let i = 1; i < bar.length; i++) if (bar[i].left < bar[i - 1].right) bad.push('bar items overlap');
  if (!window.room) { const n = over(R(s.rect(s.meta.hot.name))); if (n > 0) bad.push(`name cut by ${n | 0}px`); for (const a of document.querySelectorAll('#signs a')) { const q = a.getBoundingClientRect(), x = Math.min(q.right, W) - Math.max(q.left, 0), y = Math.min(q.bottom, H) - Math.max(q.top, 0); if (x < 24 || y < 24) bad.push(`${a.dataset.k} sign ${Math.max(0, x) | 0}x${Math.max(0, y) | 0}`); } for (const k in s.flick) bad.push(k + ' stuck striking'); for (const k of ['arcade', 'workshop', 'station', 'jobs', 'school', 'post']) if (!(s.now[k] > .06)) bad.push(k + ' dark'); return { bad }; }
  const m = room.map, out = {}; for (const f of room.surf) { const p = f.q.map(q => [(q[0] - m[2]) / m[0] * W, (q[1] - m[3]) / m[1] * H]), b = [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))], n = over(b); if (n > 0) bad.push(`${f.k} cut by ${n | 0}px`); if (bar.some(e => e.left < b[2] && e.right > b[0] && e.top < b[3] - 1 && e.bottom > b[1])) bad.push(f.k + ' covered by the bar'); out[f.k] = [b[2] - b[0] | 0, b[3] - b[1] | 0]; }
  return { bad, ...out }; }"""
def run(job):
    d, way, url = job; up, side, full, dpr = DEV[d]; w, h = dict(up=up, side=side, upfull=full, sidefull=full[::-1])[way]; res = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=dpr, has_touch=True, is_mobile=True); g = c.new_page(); log = []
        g.on('console', lambda m: m.type in ('error', 'warning') and log.append(m.text[:120])); g.on('pageerror', lambda e: log.append(str(e)[:120])); c.new_cdp_session(g).send('Emulation.setCPUThrottlingRate', dict(rate=6))
        g.goto(url); g.wait_for_function('window.marks && marks.all', timeout=60000); g.wait_for_timeout(3500); res.append(('street', g.evaluate(JS))); g.screenshot(path=f'.work/out/phones/{d}_{way}_street.png')
        g.evaluate("location.hash = 'arcade'"); g.wait_for_function('window.room', timeout=60000); g.wait_for_timeout(2500); res.append(('arcade', g.evaluate(JS))); g.screenshot(path=f'.work/out/phones/{d}_{way}_arcade.png'); b.close()
    return f'{d} {way} {w}x{h}', res, log
if __name__ == '__main__':
    os.makedirs('.work/out/phones', exist_ok=True); f = sys.argv[2] if len(sys.argv) > 2 else ''; jobs = [(d, w, sys.argv[1]) for d in DEV for w in ('up', 'side', 'upfull', 'sidefull') if f in f'{d}_{w}' and d != 'ip15']; n = 0      # the iPhone 15 has the 14 Pro's sizes
    with ThreadPoolExecutor(5) as ex:
        for name, res, log in ex.map(run, jobs):
            for page, r in res: bad = r.pop('bad'); n += len(bad); print(('FAIL' if bad else 'ok  '), name, page, r or '', '; '.join(bad))
            if log: n += 1; print('FAIL', name, 'console:', log[:3])
    print(n, 'problems'); sys.exit(n > 0)
