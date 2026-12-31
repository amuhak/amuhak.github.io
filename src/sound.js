// The street's sound: off until somebody asks for it. Rain, the city behind it, the signs' hum and a few low strings that grow as the lights come on; and short sounds from the shops. Inside a shop the same street comes through the wall.
import rainOgg from './art/sound/rain.ogg';
import rainM4a from './art/sound/rain.m4a';
import cityOgg from './art/sound/city.ogg';
import cityM4a from './art/sound/city.m4a';
import padOgg from './art/sound/pad.ogg';
import padM4a from './art/sound/pad.m4a';
import glowOgg from './art/sound/glow.ogg';
import glowM4a from './art/sound/glow.m4a';
import koiOgg from './art/sound/koi.ogg';
import koiM4a from './art/sound/koi.m4a';
import humOgg from './art/sound/hum.ogg';
import humM4a from './art/sound/hum.m4a';
import bitsOgg from './art/sound/bits.ogg';
import bitsM4a from './art/sound/bits.m4a';
import AT from './art/sound/bits.json';
const OVER = 2, opus = () => { const a = document.createElement('audio'); return a.canPlayType('audio/ogg; codecs="opus"') !== ''; };
export class Sound {
    /** c: the AudioContext, made within the click. fetched(url) -> Response, with the site's own retries. */
    constructor(c, fetched) { this.c = c; this.fetched = fetched; this.last = {}; }
    async on() {
        this.want = true; const { c } = this; c.resume();
        this.ready ??= (async () => {
            const o = opus(), get = async (a, b) => { const r = await this.fetched(o ? a : b), d = await r.arrayBuffer(); return new Promise((ok, no) => c.decodeAudioData(d, ok, no)); };
            this.all = new GainNode(c, { gain: 0 }); const soft = new DynamicsCompressorNode(c, { threshold: -14, ratio: 4, attack: .004, release: .2 }); this.all.connect(soft).connect(c.destination); this.near = new GainNode(c, { gain: 1 }); this.near.connect(this.all);
            this.wall = new BiquadFilterNode(c, { type: 'lowpass', frequency: 16000, Q: .3 }); this.wall.connect(this.all); this.bed = {}; this.far = this.street(); const [rain, bits] = await Promise.all([get(rainOgg, rainM4a), get(bitsOgg, bitsM4a)]); this.bits = bits; this.loop('rain', rain);
            (async () => { for (const [n, a, b] of [['city', cityOgg, cityM4a], ['pad', padOgg, padM4a], ['hum', humOgg, humM4a], ['glow', glowOgg, glowM4a]]) this.loop(n, await get(a, b)); this.woke = await get(koiOgg, koiM4a); })().catch(() => {});      // the rest joins in as it arrives
        })().catch(e => { this.ready = null; throw e; });
        await this.ready; if (this.want) this.to(this.all.gain, 1, .8);
    }
    off() { this.want = false; if (!this.all) return; this.to(this.all.gain, 0, .15); clearTimeout(this.rest); this.rest = setTimeout(() => { if (!this.want) this.c.suspend(); }, 900); }
    to(p, v, k = .3) { p.setTargetAtTime(v, this.c.currentTime, k); }
    /** Wet fronts on both sides, twenty metres apart: what happens up on a wall is heard from there, not at the ear. */
    street() {
        const { c } = this, n = Math.round(c.sampleRate * 1.1), b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = Math.round(c.sampleRate * .02); i < n; i++) { l += (Math.random() * 2 - 1 - l) * .3; d[i] = l * Math.exp(-6 * i / n); } }
        const v = new ConvolverNode(c, { buffer: b }); v.connect(this.near); return v;
    }
    /** A sign that catches: a tick for each time it flickers, and the strike in the moment it stays on. flashes: [seconds from now, brightness]; end: seconds from now. */
    light(flashes, end, { gain = 1, pan = 0 } = {}) {
        const now = this.c.currentTime; if (!this.want || now + end - (this.lit ?? -9) < .6) return; this.lit = now + end; let was = -1; if (now < (this.dark ?? -9) + 4) gain *= .25;      // the koi has the street to itself
        for (const [at, v] of flashes) if (at - was > .11 && at < end - .06) { was = at; this.play(`tink${1 + Math.floor(Math.random() * 6)}`, { gain: gain * Math.min(1, .3 + .6 * v), pan, wait: at, far: .8 }); }
        let i; do i = 1 + Math.floor(Math.random() * 4); while (i === this.took); this.took = i; this.play(`strike${i}`, { gain, pan, wait: Math.max(0, end - .105), far: .8 });
    }
    /** The whole street loses its power for a moment, and the koi is there. */
    wake() { const { c } = this; if (!this.want || c.state !== 'running') return; this.dark = c.currentTime + .95; this.next = 0; this.play('breaker', { far: .35 }); this.play('relay', { wait: .32, far: .5 }); if (this.woke) { const s = new AudioBufferSourceNode(c, { buffer: this.woke }); s.connect(this.near); s.start(c.currentTime + .45); } }
    /** A bed without a seam: every round fades in over the end of the one before. */
    loop(n, buffer) {
        const { c } = this, g = this.bed[n] = new GainNode(c, { gain: 0 }); g.connect(this.wall); let at = c.currentTime + .05, off = Math.random() * (buffer.duration - 3 * OVER);
        const round = () => { while (at < c.currentTime + 6) { const s = new AudioBufferSourceNode(c, { buffer }), e = new GainNode(c, { gain: 0 }), l = buffer.duration - off, U = Float32Array.from({ length: 33 }, (_, i) => Math.sin(i / 64 * Math.PI)); s.connect(e).connect(g); s.start(at, off); e.gain.setValueCurveAtTime(U, at, OVER); e.gain.setValueCurveAtTime(U.slice().reverse(), at + l - OVER, OVER); at += l - OVER; off = 0; } }; round(); setInterval(() => { if (c.state === 'running') round(); }, 1500);
    }
    /** One of the short sounds. pan: -1 left to 1 right. Never twice exactly the same. */
    play(n, { gain = 1, pan = 0, wait = 0, rate = 1, far = 0 } = {}) {
        const { c, bits, want } = this, q = AT[n]; if (!want || !bits || !q || c.state !== 'running' || c.currentTime - (this.last[n] ?? -1) < .03) return; this.last[n] = c.currentTime;
        const s = new AudioBufferSourceNode(c, { buffer: bits, playbackRate: rate * (.97 + .06 * Math.random()) }), g = new GainNode(c, { gain: gain * (.88 + .12 * Math.random()) }), p = c.createStereoPanner ? new StereoPannerNode(c, { pan }) : new GainNode(c); s.connect(g).connect(p).connect(this.near); if (far) { const w = new GainNode(c, { gain: far }); p.connect(w).connect(this.far); } s.start(c.currentTime + wait, q[0], q[1]);
    }
    /** Where the listener is, every frame. rain: how much of it falls here, 0 to 1; inside: 0 on the street, 1 in a shop; hum: how near the lit signs are; lit: how much of the street is lit; koi: how close the koi is, 0 before it wakes. */
    scene({ rain = 1, inside = 0, hum = 0, lit = 0, koi = 0 }) {
        const { c, bed } = this, now = c.currentTime; if (!this.want || !bed?.rain || now < (this.next ?? 0)) return; this.next = now + .1; const dark = now < (this.dark ?? 0), set = (n, v, k) => { if (bed[n]) this.to(bed[n].gain, v, k); };
        set('rain', (1 - .55 * inside) * (.35 + .65 * Math.max(rain, inside)) * (1 - .25 * koi), .5); this.to(this.wall.frequency, 16000 * (.034 ** inside) * (.45 + .55 * rain), .3); set('city', (.85 + .15 * lit) * (1 - .3 * inside), .8);
        set('hum', dark ? 0 : hum * (1 - .5 * inside), dark ? .03 : .5); set('pad', dark ? .3 : (.6 + .7 * lit + 1.1 * koi) * (1 - .2 * inside), dark ? .12 : 1.6); set('glow', dark ? 0 : koi * (1 - .5 * inside), 1.8);
        if (now > (this.drop ??= now + 1.5) && !inside) { this.drop = now + .5 - 2.4 * Math.log(1 - Math.random()); this.play(`drip${1 + Math.floor(Math.random() * 5)}`, { gain: .35 + .65 * Math.random(), pan: (Math.random() < .5 ? -1 : 1) * (.3 + .45 * Math.random()), far: .3 }); }      // from an awning, now here, now there
    }
}
