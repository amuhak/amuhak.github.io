// Loop-line station for Qwen3-Looped-CSA2-Engram.
import { gate, results, site } from './data.js';
import { makeBoard } from './board.js';
import { makeMap } from './map.js';
import { makeTrack } from './track.js';
export const surfaces = { board: { w: 1024, h: 680 }, map: { w: 1024, h: 1024 } };      // and what track.js draws beyond the platform's edge
export const sounds = ['flaps', 'train', 'gate', 'lever'];

export async function open(ctx) {
    await Promise.all([['400 40px "Oboro JP"', '朧'], ['600 40px Oboro', 'A'], ['300 40px Oboro', '0']].map(a => document.fonts.load(...a))).catch(() => { });
    let set = 0, quiet = 0, next = 0, held = false;
    const board = makeBoard(ctx.reduced, ctx.sound), map = makeMap(ctx.reduced, ctx.sound, laps => ctx.say(`Off after ${laps} lap${laps > 1 ? 's' : ''}.`));
    const controls = panel(), track = await makeTrack(ctx);
    board.gate(0); board.results(); if (!ctx.reduced) map.set(0, 10);

    function choose(i) {
        quiet = 0; if (i === set || !gate[i]) return; set = i; const s = gate[i]; board.gate(i); map.set(i, 12); ctx.sound('lever');
        controls.querySelectorAll('input').forEach((r, k) => { r.checked = k === i; });
        ctx.say(`Gate opens at ${s.q}. ${s.toks} tokens a second, ${s.times} times three laps. ${s.laps} laps a token. GSM8K ${s.gsm}%.`);
    }
    function send() { quiet = 0; next = 9; map.send(true); }
    function panel() {
        const el = document.createElement('div'); el.className = 'station-panel';
        el.innerHTML = `<style>
.station-panel{font:500 17px/1 Oboro,sans-serif;color:#ffe4bf}
.station-panel fieldset{display:flex;margin:0;padding:0;border:2px solid #4a463d;border-radius:4px;background:#0b0c0e;min-width:0}
.station-panel legend{position:absolute;clip-path:inset(50%)}
.station-panel label{position:relative;display:grid;place-items:center;min-width:60px;height:48px;cursor:pointer;color:#a89f8e;font-variant-numeric:tabular-nums}
.station-panel label+label{border-left:1px solid #2b2a27}
.station-panel input{position:absolute;inset:0;margin:0;opacity:0;cursor:pointer}
.station-panel label:has(:checked){background:#ffe4bf;color:#14110b}
.station-panel button{height:52px;padding:0 24px;border:2px solid #61ff82;border-radius:26px;background:#123018;color:#8dffa4;font:600 17px/1 Oboro,'Oboro JP',sans-serif;cursor:pointer;touch-action:manipulation}
.station-panel button:active{background:#d6ffde;color:#123018}
.station-panel a{display:grid;place-items:center;padding:0 18px;min-height:52px;background:#ffd23a;color:#111;border-radius:4px;font-weight:600;text-decoration:none}
.station-panel :is(label:has(:focus-visible),button:focus-visible,a:focus-visible){outline:3px solid #fff;outline-offset:2px}
.station-panel table{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}</style>
<fieldset><legend>Exit gate threshold</legend>${gate.map((s, i) => `<label><input type="radio" name="station-gate" value="${i}"${i ? '' : ' checked'}>${s.q}</label>`).join('')}</fieldset>
<button type="button">発車 Depart</button><a href="${site}" target="_blank" rel="noopener">出口 Exit</a>
<table><caption>Results, best in each row marked. Perplexity: lower is better.</caption><tr><th>Test</th><th>One pass, 6B tokens</th><th>Looped, 6B tokens</th><th>Looped, 20B tokens and RL</th></tr>${results.map(r => `<tr><th>${r.name.replace('↓', '')}</th>${r.v.map((v, i) => `<td>${v}${i === r.best ? ' best' : ''}</td>`).join('')}</tr>`).join('')}</table>`;
        el.addEventListener('change', e => choose(+e.target.value)); el.querySelector('button').addEventListener('click', send); return el;
    }
    let on = '';
    return {
        canvas: { board: board.canvas, map: map.canvas, ...track.canvas }, controls,
        tick(t, dt) {
            dt = Math.max(0, dt || 0); quiet += dt; if (!ctx.reduced && !map.busy && quiet < 120) { next -= dt; if (next <= 0) { next = 9; if (quiet > 5) map.send(); } }
            const out = track.tick(Math.min(dt, .1), t); if (board.tick(dt)) out.push('board'); if (map.tick(dt)) out.push('map'); return out;
        },
        pointer(surface, type, u, v) {
            if (surface === 'board') { if (type === 'up') board.riffle(v); return; }
            if (type === 'down') { on = map.hit(u, v); held = on === 'dial'; if (held) choose(map.detent(u, v)); }
            else if (type === 'move') { if (held) choose(map.detent(u, v)); }
            else { if (type === 'up' && on && on === map.hit(u, v)) { if (on === 'depart') send(); if (on === 'exit') ctx.visit(site); } on = ''; held = false; }
        },
        cursor(surface, u, v) { if (surface !== 'map') return ''; const h = map.hit(u, v); return h === 'dial' ? (held ? 'grabbing' : 'grab') : h ? 'pointer' : ''; },
        key(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return false;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') choose(Math.min(3, set + 1)); else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') choose(Math.max(0, set - 1));
            else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) send(); else return false; return true;
        },
        close() { controls.remove(); track.close(); for (const c of [board.canvas, map.canvas]) c.width = c.height = 0; },
    };
}
