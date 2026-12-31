// The speed test's letter box: a run is put in by the test page and read back only with the key. Nothing about the sender is kept but what the page says it measured.
const HOME = /^https:\/\/((www\.)?amuhak\.com|([a-z0-9-]+\.)?amuhak-github-io\.pages\.dev)$/, SIZE = 24_000, DAY = 300, KEEP = 3000;
const same = async (a, b) => { const h = s => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return crypto.subtle.timingSafeEqual(await h(a), await h(b)); };
export default {
    async fetch(req, env) {
        const path = new URL(req.url).pathname, from = req.headers.get('Origin') || '', cors = HOME.test(from) ? { 'Access-Control-Allow-Origin': from, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {}, say = (status, text = '') => new Response(text || null, { status, headers: cors });
        if (path === '/runs' && req.method === 'GET') {
            if (!env.KEY || !await same(req.headers.get('Authorization') || '', `Bearer ${env.KEY}`)) return say(404);
            const { results } = await env.DB.prepare('SELECT id, at, run FROM runs ORDER BY at DESC LIMIT 500').all(); return Response.json(results.map(r => ({ id: r.id, at: r.at, ...JSON.parse(r.run) })));
        }
        if (path !== '/run') return say(404); if (!cors.Vary) return say(403); if (req.method === 'OPTIONS') return say(204); if (req.method !== 'POST') return say(405);
        if (!(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') || 'none' })).success) return say(429);      // counted in memory for a minute, never written down
        if (+req.headers.get('Content-Length') > SIZE) return say(413); const text = await req.text(); if (text.length > SIZE) return say(413);
        let run; try { run = JSON.parse(text); } catch { return say(400); } const id = run?.id; if (!/^[a-z0-9]{8}$/.test(id) || run.v !== 1 || !Array.isArray(run.parts)) return say(400); delete run.id;
        const n = await env.DB.prepare('SELECT count(*) AS n, coalesce(sum(at > ?), 0) AS today FROM runs').bind(Date.now() - 864e5).first(); if (n.today >= DAY || n.n >= KEEP) return say(429);
        await env.DB.prepare('INSERT OR REPLACE INTO runs (id, at, run) VALUES (?, ?, ?)').bind(id, Date.now(), JSON.stringify(run)).run(); return say(204);
    },
};
