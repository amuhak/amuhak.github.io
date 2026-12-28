// The friends' test: plays every version by itself in a shuffled order and reports how fast it ran. ?run about 3 minutes, ?long ten minutes.
export async function run({ kinds, names, play, about, say, long, size }) {
    const id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join(''), log = { id, long, v: 1, about: await about(), runs: [], errors: [] }; let sent = '';
    addEventListener('error', e => log.errors.push(String(e.message).slice(0, 200))); addEventListener('unhandledrejection', e => log.errors.push(String(e.reason?.message || e.reason).slice(0, 200)));
    const send = last => { const b = JSON.stringify(log); if (b === sent) return; sent = b; if (last) navigator.sendBeacon?.('r', b); else fetch('r', { method: 'POST', body: b, keepalive: b.length < 6e4 }).catch(() => {}); };
    const timer = setInterval(send, 10000); addEventListener('pagehide', () => send(true)); let lock; const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed: the screen may dim */ } }; awake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
    const battery = await navigator.getBattery?.().catch(() => null), order = kinds.map(k => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(q => q[1]), end = performance.now() + (long ? 600 : 170) * 1000; let n = 0;
    while (performance.now() < end) {
        const k = order[n++ % order.length], r = { k, at: Math.round(performance.now() / 1000), n: 0, mid: 0, p95: 0, p99: 0, worst: 0, slow: 0, battery: battery ? Math.round(battery.level * 100) : null }; log.runs.push(r); say(`${names[k]}. ${Math.ceil((end - performance.now()) / 1000)} seconds left.`);
        const t = await play(k); if (!t.length) continue; const q = [...t].sort((a, b) => a - b), at = p => +q[Math.min(q.length - 1, Math.floor(p * q.length))].toFixed(1); Object.assign(r, { mp: size(), n: q.length, mid: at(.5), p95: at(.95), p99: at(.99), worst: at(1), slow: q.filter(x => x > 34).length });
    }
    log.done = true; clearInterval(timer); send(); lock?.release(); say('Done, thank you. You can close this page.'); return log;
}
