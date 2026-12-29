// Post office for chatapp: ML-KEM envelopes, one per recipient device, and a server that deletes on acknowledgement.
// The sealing (seal.js) is the client's own scheme, byte for byte. A demonstration, not a security product.
import { makeLetter, split, SEAL } from './letter.js';
import { makeSorter, SIZE } from './sorter.js';
import { bamboo } from './bamboo.js';
import { uuid } from './uuid.js';
import { here } from '../here.js';
export const surfaces = { letter: { w: 1024, h: 768 }, sorter: SIZE.wide, shoji: { w: 384, h: 384 } };
export const sounds = ['pen', 'paper', 'stamp', 'scan', 'burn', 'tear'];
const REPO = 'https://github.com/amuhak/chatapp', SAMPLE = "The rain won't stop. Meet me under the big lantern, and bring an umbrella.";

export async function open(ctx) {
    await Promise.all([['400 40px "Oboro JP"', '朧'], ['500 40px Oboro', 'A'], ['400 40px "Oboro Mono"', '0']].map(a => document.fonts.load(...a))).catch(() => { });
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), [letter] = await Promise.all([makeLetter(ctx.reduced, ctx.sound), here(worker, ctx.signal)]), sorter = makeSorter(ctx.reduced, ctx.sound, ctx.tall), garden = bamboo(ctx.reduced);
    const calls = new Map(); let n = 0, closed = false;
    worker.onmessage = ({ data: { id, r, error } }) => { const c = calls.get(id); calls.delete(id); error ? c?.[1](Error(error)) : c?.[0](r); };
    const call = (op, a) => new Promise((ok, no) => { calls.set(++n, [ok, no]); worker.postMessage({ id: n, op, ...a }); });
    const devices = call('devices', { count: 2 }), me = uuid(); let chat; devices.catch(() => { });

    // ---- the office. It stores, hands out, and deletes a letter when its last device has acknowledged it.
    let held = null;
    const office = {
        post(sealed) { held = { id: uuid(), from: me, chat, time: Date.now(), ...sealed }; sorter.show(held); },
        fetch: device => ({ payload: held.payload, key: held.keys[device], device }),
        ack(device) { held.keys[device].fill(0); delete held.keys[device]; sorter.burn(device); if (!Object.keys(held.keys).length) { held.payload.fill(0); held = null; sorter.burn(''); } },
    };

    // ---- the counter
    let state = 'write', text = ctx.keep ?? SAMPLE, sample = ctx.keep === undefined || ctx.keep === SAMPLE, timers = [];
    const until = ok => new Promise(r => timers.push([ok, r])), wait = s => { let left = s; return until(dt => (left -= dt) <= 0); };
    // The letter itself is the text box. The real one lies over it unseen, so phones bring up their keyboard and screen readers have a field.
    const el = document.createElement('div'); el.innerHTML = `<style>.post-text{position:fixed;left:10vw;top:26vh;width:80vw;height:90px;opacity:0;pointer-events:none;border:0;padding:0;resize:none;font-size:16px}</style>
<textarea class="post-text" aria-label="Your letter" spellcheck="false" autocomplete="off" enterkeyhint="enter"></textarea><div class="post-controls"><button type="button"></button><button type="button">E2EE Chat, source</button></div>`;
    const area = el.querySelector('textarea'), button = el.querySelector('button'); area.value = text; el.querySelectorAll('button')[1].onclick = () => ctx.visit(REPO);
    function show() { button.textContent = state === 'read' ? 'New letter' : 'Seal the letter'; sync(); button.disabled = state === 'post' || state === 'write' && !text.trim(); area.readOnly = state !== 'write'; }
    // The caret and the selection on the paper are the real box's own. Until someone writes, the sample is only a suggestion: the caret stands before it, and it is selected whole on the first focus.
    let shown = '', sel = [0, 0], goal = null;
    function sync(keep) { const on = state === 'write', a = sample ? 0 : area.selectionStart, b = sample ? 0 : area.selectionEnd, now = `${on} ${a} ${b}`; if (now === shown) return; shown = now; sel = [a, b]; if (!keep) goal = null; letter.caret(on, a, b); }
    function edit() { if (state !== 'write') return; const v = area.value, at = area.selectionStart;
        if (letter.fits(v)) text = v; else { // the paper is full: keep as much of what was typed or pasted as there is room for
            const parts = split(v.slice(0, at)), cut = n => parts.slice(0, n).join('') + v.slice(at); let a = 0, b = parts.length; while (b - a > 1) { const m = a + b >> 1; if (letter.fits(cut(m))) a = m; else b = m; }
            if (letter.fits(cut(a))) { const end = cut(a).length - (v.length - at); area.value = text = cut(a); area.setSelectionRange(end, end); } else { area.value = text; area.setSelectionRange(...sel); }
        }
        sample = false; letter.text(text, ctx.reduced || area.selectionStart < text.length); show();
    }
    /** Lines break elsewhere in the unseen box, so the keys that follow lines are answered here. */
    function step(e) {
        if (state !== 'write' || e.ctrlKey || e.metaKey || e.altKey || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return false; const back = area.selectionDirection === 'backward', { selectionStart: a, selectionEnd: b } = area, head = back ? a : b, tail = back ? b : a;
        if (e.key[0] === 'A') goal ??= letter.column(head); else goal = null; const to = letter.step(head, e.key, goal); if (e.shiftKey) area.setSelectionRange(Math.min(tail, to), Math.max(tail, to), to < tail ? 'backward' : 'forward'); else area.setSelectionRange(to, to); sync(true); return true;
    }
    function fresh() { state = 'write'; text = area.value = ''; sample = false; letter.fresh(); show(); }
    async function send() {
        if (state !== 'write' || !text.trim()) return; state = 'post'; show(); area.blur(); letter.seal();
        try {
            const to = await devices, sealed = await call('seal', { text, to, chat: chat = uuid() }), ids = to.map(d => d.id);
            await until(() => letter.shut); letter.posted(ids, new Date()); await until(() => letter.marked);
            office.post(sealed); ctx.say(`Sealed. The office holds ${held.payload.length.toLocaleString('en-US')} bytes it cannot read, and a key for each of 2 devices.`); await wait(3.4);
            await call('open', office.fetch(ids[0])); office.ack(ids[0]); await wait(1.3);
            const read = await call('open', office.fetch(ids[1])); office.ack(ids[1]); await letter.opened(read, new Date());
            text = area.value = read; ctx.say(`Opened, and both signatures hold: ${read} The office's copy is burned.`); state = 'read'; show();
        } catch (e) { if (closed) return; console.warn(e); held = null; state = 'write'; const keep = text; letter.fresh(); letter.text(keep); show(); ctx.say('The letter could not be sealed here.'); }
    }
    area.addEventListener('input', edit); area.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); send(); } else if (step(e)) e.preventDefault(); }); area.addEventListener('focus', () => { if (sample) { sample = false; area.select(); sync(); } });
    button.addEventListener('click', () => { if (state === 'read') { fresh(); area.focus(); } else send(); }); letter.text(text); show();

    const spot = (u, v) => { const x = u * 1024, y = v * 768; return state === 'read' ? 'new' : state !== 'write' ? '' : Math.hypot(x - SEAL.x, y - SEAL.y) < SEAL.r + 14 || Math.abs(x - SEAL.x) < 90 && y > SEAL.y - 108 && y < SEAL.y ? 'seal' : x > 70 && x < 430 && y > 686 && y < 738 ? 'repo' : 'write'; };
    // A keyboard put away with the phone's own button leaves the box focused, and only a new focus brings it back.
    const focus = () => { const s = globalThis.visualViewport; if (ctx.phone && document.activeElement === area && !(s && s.height * s.scale < innerHeight * .8)) area.blur(); area.focus({ preventScroll: true }); };
    let on = '', grab = null; const drag = i => { area.setSelectionRange(Math.min(grab, i), Math.max(grab, i), i < grab ? 'backward' : 'forward'); sync(); };
    return {
        canvas: { letter: letter.canvas, sorter: sorter.canvas, shoji: garden.canvas }, tall: !!ctx.tall, keep: () => text, controls: el,
        tick(t, dt) {
            dt = Math.max(0, dt || 0); sync(); if (timers.length) { const now = timers; timers = []; for (const x of now) if (x[0](dt)) x[1](); else timers.push(x); }
            const out = []; if (letter.tick(dt)) out.push('letter'); if (sorter.tick(dt)) out.push('sorter'); if (garden.tick(dt)) out.push('shoji'); return out;
        },
        pointer(surface, type, u, v) {
            if (surface !== 'letter') return; const i = letter.index(u * 1024, v * 768); if (type === 'down') { on = spot(u, v); if (on === 'write' && !sample) drag(grab = i); }
            if (type === 'move' && grab !== null) drag(i);
            if (type === 'cancel') on = ''; if (type === 'move' || type === 'down') return; const s = on, held = grab !== null; on = ''; grab = null; if (held) { focus(); return; } if (!s || s !== spot(u, v)) return;
            if (s === 'seal') send(); else if (s === 'repo') ctx.visit(REPO); else { if (s === 'new') fresh(); focus(); }
        },
        cursor(surface, u, v) { return surface === 'letter' ? { write: 'text', seal: 'pointer', repo: 'pointer', new: 'pointer' }[spot(u, v)] ?? '' : ''; },
        key(e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { send(); return true; }
            if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('button,input,textarea')) return false; const c = e.key;
            if (state === 'post' || !(c.length === 1 || /^(Backspace|Delete|Enter|Process|Home|End|Arrow.*)$/.test(c))) return false; if (state === 'read') { fresh(); if (c.length > 1) return true; }
            area.focus({ preventScroll: true }); return step(e); // the browser gives the key to the box, now that it has the focus
        },
        close() { closed = true; worker.terminate(); calls.clear(); timers = []; held?.payload.fill(0); held = null; el.remove(); letter.close(); sorter.close(); garden.close(); },
    };
}
