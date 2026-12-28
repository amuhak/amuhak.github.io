// Post office for chatapp: ML-KEM envelopes, one per recipient device, and a server that deletes on acknowledgement.
// The repo holds the servers and names liboqs, not the client's own cryptography; the scheme here follows its README. A demonstration, not a security product.
import { makeLetter, SEAL } from './letter.js';
import { makeSorter } from './sorter.js';
import { uuid } from './uuid.js';
export const surfaces = { letter: { w: 1024, h: 768 }, sorter: { w: 1280, h: 512 } };
export const sounds = ['pen', 'paper', 'stamp', 'scan', 'burn', 'tear'];
const REPO = 'https://github.com/amuhak/chatapp', MAX = 160, SAMPLE = "The rain won't stop. Meet me under the big lantern, and bring an umbrella.";

export async function open(ctx) {
    await Promise.all([['400 40px "Oboro JP"', '朧'], ['500 40px Oboro', 'A'], ['400 40px "Oboro Mono"', '0']].map(a => document.fonts.load(...a))).catch(() => { });
    const letter = await makeLetter(ctx.reduced, ctx.sound), sorter = makeSorter(ctx.reduced, ctx.sound);
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), calls = new Map(); let n = 0, closed = false;
    worker.onmessage = ({ data: { id, r, error } }) => { const c = calls.get(id); calls.delete(id); error ? c?.[1](Error(error)) : c?.[0](r); };
    const call = (op, a) => new Promise((ok, no) => { calls.set(++n, [ok, no]); worker.postMessage({ id: n, op, ...a }); });
    const devices = call('devices', { count: 2 }), me = uuid(), chat = uuid(); devices.catch(() => { });

    // ---- the office. It stores, hands out, and deletes a letter when its last device has acknowledged it.
    let held = null;
    const office = {
        post(sealed) { held = { id: uuid(), from: me, chat, time: Date.now(), ...sealed }; sorter.show(held); },
        fetch: device => ({ payload: held.payload, key: held.keys[device], device }),
        ack(device) { held.keys[device].fill(0); delete held.keys[device]; sorter.burn(device); if (!Object.keys(held.keys).length) { held.payload.fill(0); held = null; sorter.burn(''); } },
    };

    // ---- the counter
    let state = 'write', text = SAMPLE, sample = true, timers = [];
    const until = ok => new Promise(r => timers.push([ok, r])), wait = s => { let left = s; return until(dt => (left -= dt) <= 0); };
    const el = document.createElement('div'); el.className = 'post-counter';
    el.innerHTML = `<style>
.post-counter{display:flex;gap:10px;align-items:stretch;max-width:640px;font:500 17px/1.35 Oboro,'Oboro JP',sans-serif}
.post-counter textarea{flex:1;min-width:0;height:84px;box-sizing:border-box;margin:0;padding:9px 14px;border:0;border-top:3px solid #c0392b;border-radius:2px;background:#f1e8d6 repeating-linear-gradient(#0000 0 32px,#c0392b55 32px 33px) 0 6px;color:#1d2850;font:500 18px/33px Oboro,'Oboro JP',sans-serif;resize:none;caret-color:#c0392b}
.post-counter textarea:read-only{color:#1d285099}
.post-counter button{flex:none;width:84px;height:84px;padding:0;border:0;border-radius:50%;background:#c8321f;color:#f3e3bf;font:400 34px/1 'Oboro JP',sans-serif;box-shadow:inset 0 0 0 4px #c8321f,inset 0 0 0 6px #f3e3bf;cursor:pointer;touch-action:manipulation}
.post-counter button span{display:block;margin-top:5px;font:600 14px/1 Oboro,sans-serif}
.post-counter button:active{background:#9c2415}.post-counter button:disabled{opacity:.45;cursor:default}
.post-counter :is(textarea,button):focus-visible{outline:3px solid #ffe4bf;outline-offset:2px}</style>
<textarea aria-label="Your letter" maxlength="${MAX}" spellcheck="false" autocomplete="off" enterkeyhint="enter"></textarea><button type="button"></button>`;
    const area = el.querySelector('textarea'), button = el.querySelector('button'); area.value = text; letter.text(text);
    function show() { button.innerHTML = state === 'read' ? '新<span>New</span>' : '封<span>Seal</span>'; button.disabled = state === 'post' || state === 'write' && !text.trim(); area.readOnly = state !== 'write'; }
    function edit(t) { if (state !== 'write') return; t = t.slice(0, MAX); if (letter.fits(t)) { text = t; sample = false; letter.text(t); } if (area.value !== text) area.value = text; show(); }
    function fresh() { state = 'write'; text = area.value = ''; sample = false; letter.fresh(); show(); }
    async function send() {
        if (state !== 'write' || !text.trim()) return; state = 'post'; show(); area.blur(); letter.seal();
        try {
            const to = await devices, sealed = await call('seal', { text, to }), ids = to.map(d => d.id);
            await until(() => letter.shut); letter.posted(ids, new Date()); await until(() => letter.marked);
            office.post(sealed); ctx.say(`Sealed. The office holds ${held.payload.length} bytes it cannot read, and a key for each of 2 devices.`); await wait(3.4);
            await call('open', office.fetch(ids[0])); office.ack(ids[0]); await wait(1.3);
            const read = await call('open', office.fetch(ids[1])); office.ack(ids[1]); await letter.opened(read, new Date());
            text = area.value = read; ctx.say(`Opened: ${read} The office's copy is burned.`); state = 'read'; show();
        } catch (e) { if (closed) return; console.warn(e); held = null; state = 'write'; const keep = text; letter.fresh(); letter.text(keep); show(); ctx.say('The letter could not be sealed here.'); }
    }
    area.addEventListener('input', () => edit(area.value)); area.addEventListener('focus', () => { if (sample) area.select(); });
    button.addEventListener('click', () => { if (state === 'read') { fresh(); area.focus(); } else send(); }); show();

    const spot = (u, v) => { const x = u * 1024, y = v * 768; return state === 'read' ? 'new' : state !== 'write' ? '' : Math.hypot(x - SEAL.x, y - SEAL.y) < SEAL.r + 14 ? 'seal' : x > 76 && x < 340 && y > 690 && y < 728 ? 'repo' : 'write'; };
    let on = '';
    return {
        canvas: { letter: letter.canvas, sorter: sorter.canvas }, controls: el,
        tick(t, dt) {
            dt = Math.max(0, dt || 0); if (timers.length) { const now = timers; timers = []; for (const x of now) if (x[0](dt)) x[1](); else timers.push(x); }
            const out = []; if (letter.tick(dt)) out.push('letter'); if (sorter.tick(dt)) out.push('sorter'); return out;
        },
        pointer(surface, type, u, v) {
            if (surface !== 'letter') return; if (type === 'down') on = spot(u, v);
            if (type === 'cancel') on = ''; if (type !== 'up') return; const s = on; on = ''; if (!s || s !== spot(u, v)) return;
            if (s === 'seal') send(); else if (s === 'repo') ctx.visit(REPO); else { if (s === 'new') fresh(); area.focus({ preventScroll: true }); }
        },
        cursor(surface, u, v) { return surface === 'letter' ? { write: 'text', seal: 'pointer', repo: 'pointer', new: 'pointer' }[spot(u, v)] ?? '' : ''; },
        key(e) {
            if (e.ctrlKey || e.metaKey || e.altKey || e.target?.closest?.('button,a,input,textarea')) return false; const c = e.key;
            if (state === 'post' || !(c.length === 1 || c === 'Backspace' || c === 'Enter')) return false; if (state === 'read') { fresh(); if (c.length > 1) return true; }
            edit(c === 'Backspace' ? (sample ? '' : [...text].slice(0, -1).join('')) : (sample ? '' : text) + (c === 'Enter' ? '\n' : c)); return true;
        },
        close() { closed = true; worker.terminate(); calls.clear(); timers = []; held?.payload.fill(0); held = null; el.remove(); letter.close(); sorter.close(); },
    };
}
