// One tired fluorescent tube. Its light is rendered apart from the room's, and this small canvas says how bright it burns.
// Dips are short, few and far between: never more than two in a second.
export function ballast(still, rand) {
    const canvas = Object.assign(document.createElement('canvas'), { width: 32, height: 8 }), g = canvas.getContext('2d', { alpha: false }); let wait = 4 + rand() * 4, plan = [], now = -1;
    const burn = v => { if (v === now) return false; now = v; const c = Math.round(255 * v ** (1 / 2.2)); g.fillStyle = `rgb(${c},${c},${c})`; g.fillRect(0, 0, 32, 8); return true; };
    burn(1);
    return {
        canvas, tick(dt) {
            if (still) return false; wait -= dt; if (wait > 0) return false;
            if (!plan.length) { plan = [[.04, .07], [.92, .5], [.02, .12], [.75, .55], ...rand() < .4 ? [[.06, .06], [.85, .6]] : [], [1, 6 + rand() * 11]]; }
            const [v, s] = plan.shift(); wait = s; return burn(v);
        },
    };
}
