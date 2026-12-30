// The arcade test: a camera that turns all the way round, places to go to, the textures' four levels, and a measurement to copy and send.
const PLACES = { 'In front': [[-12.6, -35.2, 1.65], [-19, -38.6, 1.45]], Inside: [[-18.3, -35.4, 1.6], [-23.2, -40.2, 1.15]], 'By the machine': [[-19.9, -38.3, 1.5], [-23.2, -39.6, 1]], 'Across the street': [[-4.6, -38.4, 1.65], [-16.6, -38.1, 1.5]] }, LEVELS = ['Full, 220 MB', 'Half, 63 MB', 'Quarter, 19 MB', 'Eighth, 7 MB'];
const LEVEL = Math.min(3, Math.max(0, Math.round(+new URLSearchParams(location.search).get('lod')) || 0));
const aim = ([p, to]) => { const d = to.map((v, i) => v - p[i]); return { stand: [...p], turn: [Math.atan2(-d[1], d[0]), Math.atan2(d[2], Math.hypot(d[0], d[1]))] }; }, rest = ms => new Promise(q => setTimeout(q, ms));
/** turn: to the right from east, and up. */
export const free = P => Object.assign(P, {
    look(x, y) { this.turn = [x % (2 * Math.PI), Math.max(-1.4, Math.min(1.4, y))]; }, turned: P.all,
    all(b) { const u = this.turned(b), [x, y] = this.turn, c = Math.cos(y), F = [Math.cos(x) * c, -Math.sin(x) * c, Math.sin(y)], R = [-Math.sin(x), -Math.cos(x), 0]; return Object.assign(u, { vF: F, vR: R, vU: [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]] }); },
});
export function arcade({ L, P, q, cam, apply, refit, page, say, box, busy }) {
    const chip = () => [L.chip?.vendor, L.chip?.architecture, L.chip?.name].filter(Boolean).join(' ') || 'unknown', keep = v => { try { if (v) sessionStorage.setItem('arcade', JSON.stringify(v)); else { v = JSON.parse(sessionStorage.getItem('arcade')); sessionStorage.removeItem('arcade'); return v; } } catch { return null; } };
    q('#place').replaceChildren(new Option('Go to', ''), ...Object.keys(PLACES).map(k => new Option(k))); q('#place').onchange = e => { Object.assign(cam, aim(PLACES[e.target.value])); e.target.selectedIndex = 0; apply(); };
    q('#level').replaceChildren(...LEVELS.map(k => new Option(k))); q('#level').selectedIndex = LEVEL; q('#level').onchange = e => { keep({ stand: cam.stand, turn: cam.turn, zoom: cam.zoom, stop: cam.stop, focus: cam.focus, light: cam.light }); const u = new URL(location.href); u.searchParams.set('lod', e.target.selectedIndex); location.replace(u); };
    const out = document.createElement('div'); out.id = 'result'; out.hidden = true; out.innerHTML = '<pre></pre><span><button type="button">Copy</button><button type="button">Close</button></span>'; const [copy, shut] = out.querySelectorAll('button'), text = out.querySelector('pre'); box.append(out);
    copy.onclick = async () => { try { await navigator.clipboard.writeText(text.textContent); copy.textContent = 'Copied'; } catch { getSelection().selectAllChildren(text); } }; shut.onclick = () => { out.hidden = true; q('#gauge').focus(); };
    /** Flat out from one place, 1920 by 1080, for about four seconds. */
    async function flat(place) {
        const T = P(); Object.assign(T, { ...aim(PLACES[place]), zoom: 1, lens: 0, gain: 1 }); T.canvas.width = 1920; T.canvas.height = 1080; T.size(1920, 1080); T.reset(); const rays = async () => { T.ask = null; T.count(); for (let i = 0; i < 2000; i++) { const r = T.count(); if (r) return r.rays; await rest(2); } return 0; }, sent = [];
        const add = () => { T.add(T.h); sent.push(T.mark()); }, wait = async n => { while (sent.length > n && !T.lost()) { if (T.done(sent[0])) sent.shift(); else await rest(0); } }; add(); add(); await wait(0); const a = await rays(), n0 = T.n, t0 = performance.now(); while (performance.now() - t0 < 4000 && !T.lost()) { add(); await wait(2); } await wait(0); const s = (performance.now() - t0) / 1000, n = T.n - n0, b = await rays(); T.show(0); if (T.lost()) throw new Error(T.lost()); return `${place}: ${((b - a) / s / 1e6).toFixed(0)} M rays/s, 256 samples in ${(s / n * 256).toFixed(1)} s`;
    }
    /** Turning on the spot inside, as the page always draws: how smooth it is. */
    async function turning() {
        Object.assign(cam, aim(PLACES.Inside)); refit(); await rest(700); const x = cam.turn[0], gaps = []; let was = 0; await new Promise(ok => { const t0 = performance.now(), go = now => { if (was) gaps.push(now - was); was = now; const t = (performance.now() - t0) / 1000; if (t > 4) { ok(); return; } cam.turn = [x + Math.sin(t * Math.PI / 2) * .6, cam.turn[1]]; L.turning = true; apply(); requestAnimationFrame(go); }; requestAnimationFrame(go); });
        L.turning = false; gaps.sort((a, b) => a - b); const T = P(); return `Turning: ${(1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)).toFixed(0)} frames/s, slowest twentieth ${gaps[Math.floor(gaps.length * .95)].toFixed(0)} ms, at ${T.w} × ${T.h}`;
    }
    q('#gauge').onclick = async () => {
        if (busy() || L.test) return; const g = q('#gauge'), was = { stand: [...cam.stand], turn: [...cam.turn] }, lines = []; g.disabled = true; out.hidden = true; const a = window.arc ?? {}; try {
            say('Measuring, about 20 seconds', 0); lines.push(await turning()); L.test = true; await rest(200); for (const k of ['In front', 'Inside', 'By the machine']) lines.push(await flat(k));
            text.textContent = [`Graphics chip: ${chip()}`, `Textures: ${LEVELS[LEVEL].split(',')[0].toLowerCase()}, ${a.MB} MB, ${a.bc ? 'compressed' : 'not compressed'}, ready in ${a['pictures ms']} ms`, ...lines, navigator.userAgent].join('\n'); out.hidden = false; copy.textContent = 'Copy'; copy.focus();
        } catch (e) { console.warn(e); say(`Measuring did not work: ${e.message}`, 0); } finally { L.test = false; g.disabled = false; Object.assign(cam, was); L.turning = false; refit(); if (!out.hidden) say(''); }
    };
    return { /** After a change of textures the camera stands where it stood. */ back() { const v = keep(); if (v) { Object.assign(cam, v); refit(); } const c = chip(); say(`Traced by: ${c}. ${/intel|amd/i.test(c) ? 'If this computer has a faster chip, the browser did not pick it. ' : ''}W A S D to move, Q and E for down and up, drag to look around.`, 12000); return true; } };
}
