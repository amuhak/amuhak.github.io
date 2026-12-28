// Test page only: hands out the page and keeps the speed results. Removed after launch.
const CAP = 65536;
export default {
    async fetch(req, env) {
        const u = new URL(req.url);
        if (req.method === 'POST' && u.pathname === '/r') {
            const b = await req.text(); if (b.length > CAP) return new Response(null, { status: 413 }); let o; try { o = JSON.parse(b); } catch { return new Response(null, { status: 400 }); }
            if (!/^[0-9a-f]{16}$/.test(o?.id)) return new Response(null, { status: 400 }); await env.RESULTS.put(o.id, b, { expirationTtl: 60 * 86400 }); return new Response(null, { status: 204 });      // no address, no cookie
        }
        return new Response('Not found', { status: 404 });
    },
};
