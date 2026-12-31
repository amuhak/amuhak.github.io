// Listings from jobs.amuhak.com: the live stream where the bucket allows it, else a small saved set.
// Every field is a stranger's text: trimmed, length-limited, and only ever drawn or set as textContent.
const LIVE = 'https://data.amuhak.com/listings.ndjson.br', WANT = 30, LINE = 20000;

export const clean = (s, n) => { s = typeof s === 'string' ? s.normalize('NFC').replace(/[\p{C}\p{Z}\s]+/gu, ' ').trim() : ''; const c = [...s]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : s; };
export function link(u) { if (typeof u !== 'string' || u.length > 1000) return ''; try { const l = new URL(u); return /^https?:$/.test(l.protocol) && !l.username && !l.password ? l.href : ''; } catch { return ''; } }
// c company, t title, u link, l places, d posted (unix seconds), se season, s skills, g graduate level, x off topic
export function row(r) {
    if (!r || typeof r !== 'object' || r.x) return null; const o = { c: clean(r.c, 60), t: clean(r.t, 110), u: link(r.u), l: (Array.isArray(r.l) ? r.l : []).slice(0, 3).map(p => clean(p, 40)).filter(Boolean), d: Number.isFinite(r.d) && r.d > 1e9 && r.d < 1e10 ? r.d : 0, se: r.se === 'summer' ? 'summer' : r.se === 'off' ? 'off' : '', s: clean(r.s, 160), g: r.g ? 1 : 0 };
    return o.c && o.t && o.u && o.d ? o : null;
}
export const head = r => r && typeof r.generated_at === 'string' && !Number.isNaN(Date.parse(r.generated_at)) ? { at: Date.parse(r.generated_at), days: r.window_days > 0 && r.window_days < 1000 ? r.window_days | 0 : 0, count: r.count > 0 && r.count < 1e7 ? r.count | 0 : 0 } : null;

export async function stream(url, signal, want = WANT) {
    const stop = new AbortController(), quit = () => stop.abort(), slow = setTimeout(quit, 7000); signal?.addEventListener('abort', quit, { once: true }); if (signal?.aborted) quit();
    try {
        const res = await fetch(url, { signal: stop.signal, credentials: 'omit' }); if (!res.ok || !res.body) throw Error('no feed');
        const read = res.body.pipeThrough(new TextDecoderStream()).getReader(), rows = []; let buf = '', info = null;
        const eat = s => { if (!s.trim()) return; let j; try { j = JSON.parse(s); } catch { return; } if (!info && (info = head(j))) return; const r = row(j); if (r) rows.push(r); };
        while (rows.length < want) {
            const { done, value } = await read.read(); if (done) { eat(buf); break; }
            buf += value; let n; while (rows.length < want && (n = buf.indexOf('\n')) >= 0) { eat(buf.slice(0, n)); buf = buf.slice(n + 1); } if (buf.length > LINE && buf.indexOf('\n') < 0) throw Error('not a feed');
        }
        if (!info || !rows.length) throw Error('not a feed'); return { ...info, rows, live: true };
    } finally { clearTimeout(slow); signal?.removeEventListener('abort', quit); quit(); }   // aborting ends the download
}

// Newest first, no more than two slips from one company while there are others.
export function choose(rows, n) { const seen = {}, a = [], b = []; for (const r of rows) (seen[r.c] = (seen[r.c] || 0) + 1) <= 2 && !a.some(o => o.c === r.c && o.t === r.t) ? a.push(r) : b.push(r); return [...a, ...b].slice(0, n); }

export async function listings(signal) {
    if (/(^|\.)amuhak\.com$/.test(location.hostname)) try { return await stream(LIVE, signal); } catch { if (signal?.aborted) throw new DOMException('left', 'AbortError'); }
    const s = await (await fetch(new URL('./saved.json', import.meta.url), { signal })).json(); return { ...head(s), rows: s.rows.map(row).filter(Boolean), live: false };
}
