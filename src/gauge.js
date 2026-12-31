// ?measure: how fast this machine is in the real street, as a text to copy and send.
const rest = ms => new Promise(q => setTimeout(q, ms));
/** Flat out in the real street, 1920 by 1080, for some seconds. */
export async function flat(T, ms = 4000) {
    Object.assign(T, { lens: 0 }); T.canvas.width = 1920; T.canvas.height = 1080; T.size(1920, 1080); T.reset(); const rays = async () => { T.ask = null; T.count(); for (let i = 0; i < 2000; i++) { const r = T.count(); if (r) return r.rays; await rest(2); } return 0; }, sent = [];
    const add = () => { T.add(T.h); sent.push(T.mark()); }, wait = async n => { while (sent.length > n && !T.lost()) { if (T.done(sent[0])) sent.shift(); else await rest(0); } }; add(); add(); await wait(0); const a = await rays(), n0 = T.n, t0 = performance.now(); while (performance.now() - t0 < ms && !T.lost()) { add(); await wait(2); } await wait(0); const s = (performance.now() - t0) / 1000, n = T.n - n0, c = await rays(); if (T.lost()) throw new Error(T.lost()); return { rays: (c - a) / s, pass: s * 1000 / n };
}
export function gauge({ L, P, W, S, q, cam, apply, refit, page, say, box, busy }) {
    const chip = () => [L.chip?.vendor, L.chip?.architecture, L.chip?.name].filter(Boolean).join(' ') || 'unknown', b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Measure', id: 'gauge' }), out = document.createElement('div'); q('#make').after(b); out.id = 'result'; out.hidden = true; out.innerHTML = '<pre></pre><span><button type="button">Copy</button><button type="button">Close</button></span>'; const [copy, shut] = out.querySelectorAll('button'), text = out.querySelector('pre'); box.append(out);
    copy.onclick = async () => { try { await navigator.clipboard.writeText(text.textContent); copy.textContent = 'Copied'; } catch { getSelection().selectAllChildren(text); } }; shut.onclick = () => { out.hidden = true; b.focus(); };
    const go = k => { const v = S.PLACES[k]; Object.assign(cam, { stand: v.slice(0, 3), turn: v.slice(3), zoom: 1 }); refit(); }, sharp = async () => { const t0 = performance.now(); await rest(400); while (W.left() && performance.now() - t0 < 60000) await rest(50); return performance.now() - t0; };
    const full = async () => { const r = await flat(P()); return `${(r.rays / 1e6).toFixed(0)} M rays/s, 256 samples in ${(r.pass * .256).toFixed(1)} s`; };
    async function turning() {
        const x = cam.turn[0], gaps = []; let was = 0; await new Promise(ok => { const t0 = performance.now(), go = now => { if (was) gaps.push(now - was); was = now; const t = (performance.now() - t0) / 1000; if (t > 4) { ok(); return; } cam.turn = [x + Math.sin(t * Math.PI / 2) * .6, cam.turn[1]]; L.turning = true; apply(); requestAnimationFrame(go); }; requestAnimationFrame(go); });
        L.turning = false; gaps.sort((a, b) => a - b); const T = P(); return `Turning: ${(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toFixed(0)} frames/s, slowest twentieth ${gaps[Math.floor(gaps.length * .95)].toFixed(0)} ms, at ${T.w} × ${T.h}`;
    }
    b.onclick = async () => {
        if (busy() || L.test) return; const was = { stand: [...cam.stand], turn: [...cam.turn], zoom: cam.zoom }, lines = []; b.disabled = true; out.hidden = true; try {
            say('Measuring, about a minute', 0); for (const k of Object.keys(S.PLACES)) { go(k); const ms = await sharp(); if (!lines.length) lines.push(await turning()); L.test = true; await rest(200); lines.push(`${k}: ${await full()}, sharp after ${(ms / 1000).toFixed(1)} s`); L.test = false; }
            text.textContent = [`Graphics chip: ${chip()}`, `Street: ${W.pool.MB()} MB on the chip, ${W.pool.layers} layers, tree in ${W.data.ms.join(' + ')} ms`, ...lines, navigator.userAgent].join('\n'); out.hidden = false; copy.textContent = 'Copy'; copy.focus();
        } catch (e) { console.warn(e); say(`Measuring did not work: ${e.message}`, 0); } finally { L.test = false; b.disabled = false; Object.assign(cam, was); L.turning = false; refit(); if (!out.hidden) say(''); }
    };
}
