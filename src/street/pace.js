// How large a room can be drawn on this device. An iPhone does not tell a page how long its graphics chip needs, so all there is to go by is the time between frames, and that has two traps.
// What a busy device shows is not its screen's pace: before anything is lowered, a few frames are left out, and the screen is timed while nobody works. And one late frame is not a slow device: the worst of every dozen does not count, none counts for more than one and a half, and it takes two dozens in a row.
export const SIZES = [1, .8, .68, .58, .5];
const DOZEN = 12, SMOOTH = 1000 / 60, mean = a => a.reduce((x, y) => x + y, 0) / a.length;      // nobody gets fewer pixels for more than 60 pictures a second
export class Pace {
    constructor() { Object.assign(this, { n: 0, beat: 0, asked: -1e9, wait: 8000, block: 20000, numb: 0, last: 0, rest: 0, fell: -1e9, won: -1e9 }); this.enter(); }
    /** The part of the full size, 1 while the device keeps up. */
    get k() { return this.fixed || SIZES[this.n]; }
    /** Into another room. What the last one has shown of the device still holds. */
    enter() { Object.assign(this, { state: 'new', gaps: [], skip: 4, late: 0, rest: 0, trial: 0, from: null, next: this.last + this.wait }); }
    to(n, now) { this.n = n; this.skip = 3; this.next = now + this.wait; return true; }
    /** Called before every frame. now: ms. least: the smallest size that looks right here. busy: the shop has work of its own on the chip that gives way first. False: leave this frame out. */
    step(now, least = .5, busy = false) {
        const gap = now - this.last; this.last = now; if (this.fixed) return true; if (!(gap < 1000)) { this.gaps = []; this.rest = 0; this.skip = 2; return true; }      // the tab was away
        if (this.rest) {
            if (--this.rest < 5) this.gaps.push(gap); if (this.rest) return false; const g = this.gaps.sort((a, b) => a - b); this.gaps = []; this.asked = now;
            this.beat = g[3] - g[1] < g[2] * .25 ? g[2] : SMOOTH; return this.over(this.m) ? this.lower(now, this.m, least) : this.fine();      // not even without work was it regular: then it is not the screen that was timed
        }
        if (busy) { this.gaps = []; this.skip = 2; return true; } if (this.skip > 0) { this.skip--; return true; }
        const g = this.gaps; g.push(gap); if (g.length < (this.trial ? 9 : DOZEN) && (g.length < 6 || g.length * mean(g) < 900)) return true; this.gaps = []; g.sort((a, b) => a - b); if (g[g.length >> 1] < this.beat * .8) this.beat = 0;      // faster than the screen was thought to be: a phone that no longer saves power
        g.pop(); if (this.over(mean(g.map(v => Math.min(v, 1.5 * this.goal))))) return this.slow(now, mean(g), least);
        if (this.trial && ++this.trial > 2) { this.trial = 0; this.won = now; this.wait = Math.max(8000, this.wait / 2); this.next = now + this.wait; } else if (!this.trial && this.n && now > this.next) { this.trial = 1; this.to(this.n - 1, now); } return this.fine();
    }
    get goal() { return Math.max(this.beat, SMOOTH); }
    over(m) { return m > this.goal * 1.08; }
    fine() { this.late = 0; this.state = 'fine'; return true; }
    slow(now, m, least) {
        if (this.trial) { this.trial = 0; this.wait = Math.min(this.wait * 2, 160000); this.to(this.n + 1, now); return this.fine(); }      // no room for more after all, and longer until the next try
        if (now < this.numb) return this.fine(); const falling = now - this.fell < 3000; if (!falling) this.from = null; if (!(SIZES[this.n + 1] >= least)) return this.floor(now, m);
        this.state = 'late'; if (++this.late < 2 && !falling) return true; if (!this.beat || now - this.asked > 20000) { this.m = m; this.rest = 6; return false; } return this.lower(now, m, least);
    }
    lower(now, m, least) { if (!(SIZES[this.n + 1] >= least)) return this.floor(now, m); this.from ??= { n: this.n, m }; this.state = 'late'; this.fell = now; this.wait = Math.min(160000, Math.max(this.wait * (now - this.won < 20000 ? 4 : 1), 8000 * m / this.goal)); return this.to(this.n + 1, now); }      // the later it was, or the sooner after the last try, the longer until the next
    /** Nothing left to take away. If all of it has not helped, the pixels were not the trouble: give them back, and leave it at that for a while. */
    floor(now, m) { const f = this.from; this.from = null; if (f && m > f.m * .9) { this.to(f.n, now); this.numb = now + this.block; this.block = Math.min(this.block * 2, 600000); } return this.fine(); }
}
