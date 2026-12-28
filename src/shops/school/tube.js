// One worn-out fluorescent tube on a glow starter. Its light is rendered apart from the room's; this canvas is the tube from end to end.
// The arc drops out at once, the starter heats the ends orange, and it misfires until it catches. Strikes are at least .45 s apart, so never more than three flashes in a second.
const N = 64;
export function ballast(still, rand) {
    const canvas = Object.assign(document.createElement('canvas'), { width: N, height: 8 }), g = canvas.getContext('2d', { alpha: false }), R = (a, b) => a + rand() * (b - a);
    // the ends blacken as the cathodes boil away, one always worse than the other
    const worn = Array.from({ length: N }, (_, i) => { const l = i / N, r = 1 - (i + 1) / N, s = (d, w) => Math.min(1, .03 + .97 * (d / w) ** 1.6); return Math.min(s(l, .13), s(r, .08)); }), near = Array.from({ length: N }, (_, i) => Math.exp(-(((Math.min(i, N - 1 - i) - 1.6) / 1.5) ** 2)));
    let arc = 1, heat = 0, tint = 0, stage = 'on', left = R(5, 9), age = 0, tries = 0, last = '';
    function paint() {
        const k = [arc, heat, tint].map(v => Math.round(v * 200)).join(); if (k === last) return false; last = k;
        for (let i = 0; i < N; i++) { const a = arc * worn[i], h = heat * .28 * near[i], c = [a + h, a * (1 - .10 * tint) + h * .24, a * (1 - .05 * tint) + h * .035].map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2))); g.fillStyle = `rgb(${c})`; g.fillRect(i, 0, 1, 8); }
        return true;
    }
    const go = (s, t) => { stage = s; left = t; age = 0; };
    paint();
    return {
        canvas, tick(dt) {
            if (still) return false; left -= dt; age += dt;
            if (left <= 0) {
                if (stage === 'on') go('sag', R(.5, 1.1)); else if (stage === 'sag') { tries = 1 + (rand() * 3 | 0); go('dark', R(.7, 1.1)); }
                else if (stage === 'dark') { if (tries-- > 0) go('flash', R(.05, .10)); else go('on', R(9, 24)); } else go('dark', R(.45, .85));
            }
            if (stage === 'on') { arc = age < 6 ? 1 - .16 * Math.exp(-age / 1.1) : 1; tint = age < 6 ? Math.exp(-age / .8) : 0; heat *= Math.exp(-dt / .25); if (heat < .01) heat = 0; if (age > 6) arc = 1; }
            else if (stage === 'sag') { arc = .965 + .03 * Math.sin(age * 41) * Math.sin(age * 17); tint = .3; }
            else if (stage === 'flash') { arc = .80; tint = 1; }
            else { arc = .10 * Math.exp(-age / .045); if (arc < .004) arc = 0; heat += (.95 - heat) * (1 - Math.exp(-dt / .22)); }
            return paint();
        },
    };
}
