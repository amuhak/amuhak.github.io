// Help wanted: a cork board of real internship listings, and the clerk's form-filling machine. For jobs.amuhak.com and Apply Agent.
import { listings, choose } from './feed.js';
import { corkboard, WIDE, TALL } from './board.js';
import { desk } from './machine.js';
import { here } from '../here.js';

export const surfaces = { board: { w: WIDE.W, h: WIDE.H }, machine: { w: 1024, h: 768 } };
export const sounds = ['pin', 'paper', 'keys', 'stamp'];
const SITE = 'https://jobs.amuhak.com/';

export async function open(ctx) {
    const { reduced, sound, say, visit, signal } = ctx, plan = ctx.tall ? TALL : WIDE, board = corkboard(Math.random, plan), machine = desk({ reduced, sound, say, rand: Math.random }); let closed = false, queue = [], turn = 0, hot = null, held = null, focus = -1, settle = 0;
    const cork = new Worker(new URL('./cork.js', import.meta.url)); cork.onmessage = async e => { if (!e.data) return; cork.terminate(); await document.fonts.load('600 20px "Oboro JP"', '求済').catch(() => {}); closed ? e.data.close() : board.cork(e.data); }; cork.postMessage({ w: plan.W, h: plan.H, slots: plan.slots.map(s => s.slice(0, 5)) });
    const controls = document.createElement('div'); controls.className = 'jobs-controls'; const list = document.createElement('div'); list.className = 'jobs-list'; const go = button('Submit', () => machine.submit()); controls.append(go, list); go.hidden = true;
    function button(label, f) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.onclick = f; return b; }

    listings(signal).then(async f => {
        await Promise.all(['400 20px "Oboro"', '700 20px "Oboro"', '20px "Oboro JP"', '20px "Oboro Mono"'].map(x => document.fonts.load(x, 'A求'))); if (closed) return;
        queue = choose(f.rows, plan.slots.length).map((r, i) => [r, i]); board.head(f); list.append(button('jobs.amuhak.com', () => visit(SITE)));
        const when = new Date(f.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); say(`${queue.length} internship listings on the board, ${f.live ? 'updated' : 'saved'} ${when}.`);
    }).catch(() => {});
    const next = () => { const s = board.slips; if (s.length) machine.take(s[(ctx.tall ? 2 + 5 * turn++ : 5 + 3 * turn++) % s.length]); };
    const stop = () => { closed = true; queue = []; cork.terminate(); }; signal?.addEventListener('abort', stop, { once: true }); await here(cork, signal);

    return {
        canvas: { board: board.canvas, machine: machine.canvas }, tall: !!ctx.tall, controls,
        tick(t, dt) {
            if (closed) return []; const out = [];
            if (queue.length) { const [r, i] = queue.shift(), s = board.hang(r, i); list.append(button(`${r.c}: ${r.t}`, () => visit(r.u))); s.wait = .1; if (!queue.length) settle = reduced ? .01 : 1.1; }
            else if (settle > 0 && (settle -= dt) <= 0) next();
            if (board.tick(dt, reduced, hot && !hot.away ? hot : null, () => sound('pin'))) out.push('board');
            const [drawn, more] = machine.tick(dt); if (drawn) out.push('machine'); if (more) next(); if (go.hidden === machine.waiting()) go.hidden = !machine.waiting(); return out;
        },
        pointer(s, type, u, v) {
            if (s === 'machine') { const on = machine.over(u, v); if (type === 'down') held = on ? 'submit' : null; else if (type === 'up') { if (on && held === 'submit') machine.submit(); held = null; } else if (type === 'cancel') held = null; machine.hover(on && type !== 'cancel', held === 'submit'); return; }
            const b = type === 'cancel' ? null : board.at(u, v); if (type === 'down') { held = b; if (b) sound('paper'); } else if (type === 'up' || type === 'cancel') { if (type === 'up' && b && b === held) visit(b.head ? SITE : b.r.u); held = null; } hot = b; focus = -1;
        },
        cursor(s, u, v) { return (s === 'machine' ? machine.over(u, v) : board.at(u, v)) ? 'pointer' : ''; },
        key(e) {
            if (e.ctrlKey || e.metaKey || e.altKey) return false; const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], n = board.slips.length;
            if (d && n) { do focus = (Math.max(focus, d > 0 ? -1 : 0) + d + n) % n; while (board.slips[focus].away && n > 1); hot = board.slips[focus]; say(`${hot.r.c}: ${hot.r.t}`); return true; }
            if (e.key === 'Enter' && focus >= 0) { visit(board.slips[focus].r.u); return true; } if (e.key === 's') return machine.submit(); return false;
        },
        close() { stop(); signal?.removeEventListener('abort', stop); controls.remove(); board.close(); machine.close(); },
    };
}
