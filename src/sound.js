// The street's sound: off until somebody asks for it. A bed of real rain, the signs' hum, and short sounds from the shops. Inside a shop the same rain comes through the wall.
import rainOgg from './art/sound/rain.ogg';
import rainM4a from './art/sound/rain.m4a';
import humOgg from './art/sound/hum.ogg';
import humM4a from './art/sound/hum.m4a';
import bitsOgg from './art/sound/bits.ogg';
import bitsM4a from './art/sound/bits.m4a';
import AT from './art/sound/bits.json';
const OVER = 2, opus = () => { const a = document.createElement('audio'); return a.canPlayType('audio/ogg; codecs="opus"') !== ''; };
export class Sound {
    /** fetched(url) -> Response, with the site's own retries. */
    constructor(fetched) { this.fetched = fetched; this.last = {}; }
    async on() {
        this.want = true; const c = this.c ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); c.resume();
        this.ready ??= (async () => {
            const o = opus(), get = async (a, b) => { const r = await this.fetched(o ? a : b), d = await r.arrayBuffer(); return new Promise((ok, no) => c.decodeAudioData(d, ok, no)); };
            this.all = new GainNode(c, { gain: 0 }); const soft = new DynamicsCompressorNode(c, { threshold: -14, ratio: 4, attack: .004, release: .2 }); this.all.connect(soft).connect(c.destination); this.near = new GainNode(c, { gain: 1 }); this.near.connect(this.all);
            this.wall = new BiquadFilterNode(c, { type: 'lowpass', frequency: 16000, Q: .3 }); this.wall.connect(this.all); this.bed = {}; const [rain, hum, bits] = await Promise.all([get(rainOgg, rainM4a), get(humOgg, humM4a), get(bitsOgg, bitsM4a)]); this.bits = bits; this.loop('rain', rain); this.loop('hum', hum);
        })().catch(e => { this.ready = null; throw e; });
        await this.ready; if (this.want) this.to(this.all.gain, 1, .8);
    }
    off() { this.want = false; if (!this.all) return; this.to(this.all.gain, 0, .15); clearTimeout(this.rest); this.rest = setTimeout(() => { if (!this.want) this.c.suspend(); }, 900); }
    to(p, v, k = .3) { p.setTargetAtTime(v, this.c.currentTime, k); }
    /** A bed without a seam: every round fades in over the end of the one before. */
    loop(n, buffer) {
        const { c } = this, g = this.bed[n] = new GainNode(c, { gain: 0 }); g.connect(this.wall); let at = c.currentTime + .05, off = Math.random() * (buffer.duration - 3 * OVER);
        const round = () => { while (at < c.currentTime + 6) { const s = new AudioBufferSourceNode(c, { buffer }), e = new GainNode(c, { gain: 0 }), l = buffer.duration - off, U = Float32Array.from({ length: 33 }, (_, i) => Math.sin(i / 64 * Math.PI)); s.connect(e).connect(g); s.start(at, off); e.gain.setValueCurveAtTime(U, at, OVER); e.gain.setValueCurveAtTime(U.slice().reverse(), at + l - OVER, OVER); at += l - OVER; off = 0; } }; round(); setInterval(() => { if (c.state === 'running') round(); }, 1500);
    }
    /** One of the short sounds. pan: -1 left to 1 right. Never twice exactly the same. */
    play(n, { gain = 1, pan = 0, wait = 0, rate = 1 } = {}) {
        const { c, bits, want } = this, q = AT[n]; if (!want || !bits || !q || c.state !== 'running' || c.currentTime - (this.last[n] ?? -1) < .03) return; this.last[n] = c.currentTime;
        const s = new AudioBufferSourceNode(c, { buffer: bits, playbackRate: rate * (.97 + .06 * Math.random()) }), g = new GainNode(c, { gain: gain * (.88 + .12 * Math.random()) }), p = c.createStereoPanner ? new StereoPannerNode(c, { pan }) : new GainNode(c); s.connect(g).connect(p).connect(this.near); s.start(c.currentTime + wait, q[0], q[1]);
    }
    /** Where the listener is, every frame. rain: how much of it falls here, 0 to 1; inside: 0 on the street, 1 in a shop; hum: how near the lit signs are. */
    scene({ rain = 1, inside = 0, hum = 0 }) {
        if (!this.want || !this.bed?.hum || this.c.currentTime < (this.next ?? 0)) return; this.next = this.c.currentTime + .1; this.to(this.bed.rain.gain, (1 - .55 * inside) * (.35 + .65 * Math.max(rain, inside)), .35); this.to(this.wall.frequency, 16000 * (.034 ** inside) * (.45 + .55 * rain), .3); this.to(this.bed.hum.gain, hum * (1 - .5 * inside), .4);
    }
}
