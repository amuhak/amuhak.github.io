"""The site's sounds: a bed of recorded rain (CC0, BigSoundBank: 1289 rain on concrete, 1019 rain on a terrace, 1290 rain on a puddle, 1078 ring road) and everything else made here from noise and struck things. No tones.
.work/venv/Scripts/python scripts/sound.py [folder with the recordings]   -> src/art/sound/{rain,hum,bits}.{ogg,m4a}, bits.json (where each sound lies); wavs to listen to in .work/sound/out"""
import sys, os, json, wave, subprocess, numpy as np
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); SRC = sys.argv[1] if len(sys.argv) > 1 else f'{R}/.work/sound/src'; OUT = f'{R}/src/art/sound'; W = f'{R}/.work/sound/out'; SR = 48000; TAU = 2 * np.pi; os.makedirs(W, exist_ok=True); g = np.random.default_rng(5)
def band(x, lo=0, hi=0, o=2):
    n = x.shape[-1]; F = np.fft.rfftfreq(n * 2, 1 / SR); G = np.ones_like(F)
    if hi: G = G / np.sqrt(1 + (F / hi) ** (2 * o))
    if lo: G = G / np.sqrt(1 + (lo / np.maximum(F, 1e-3)) ** (2 * o))
    return np.fft.irfft(np.fft.rfft(x, n * 2) * G, n * 2)[..., :n]
N = lambda s: int(round(s * SR)); T = lambda s: np.arange(N(s)) / SR; rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-12
def nz(s, lo=0, hi=0, o=2): x = band(g.standard_normal(N(s)), lo, hi, o); return x / rms(x)
def hit(lo, hi, d, a=.0004): t = T(d * 9 + .01); return nz(len(t) / SR, lo, hi) * np.minimum(1, t / a) * np.exp(-t / d)      # something struck, dull
def body(M, a=.0005):      # what rings in it: (Hz, seconds, level), all short
    t = T(max(d for _, d, _ in M) * 7 + .01); return sum(l * np.sin(TAU * f * g.uniform(.985, 1.015) * t + g.uniform(0, 6)) * np.exp(-t / d) for f, d, l in M) * np.minimum(1, t / a)
def mix(s, *P):      # (at, level, sound)
    y = np.zeros(N(s))
    for at, l, x in P: i = N(at); x = x[:max(0, len(y) - i)]; y[i:i + len(x)] += l * x
    return y
def room(x, wet=.12, rt=.28, hi=3500, tail=.0):      # the walls around it
    n = N(rt * 1.1); k = np.arange(n) / SR; h = band(g.standard_normal(n) * np.exp(-6.9 * k / rt), 120, hi); h /= np.sqrt((h ** 2).sum()); m = len(x) + N(tail or min(rt, .5)); L = m + n; y = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(h, L), L)[:m]; o = y * wet * 1.0; o[:len(x)] += x; f = N(.03); o[-f:] *= np.linspace(1, 0, f); return o
grain = lambda s, r, lo, hi, d, sp=.8: mix(s, *[(g.uniform(0, s - .01), g.lognormal(0, sp) * .3, hit(lo * g.uniform(.8, 1.3), hi * g.uniform(.8, 1.2), d * g.uniform(.6, 1.5))) for _ in range(int(r * s))])
wob = lambda s, f, lo=.1: np.interp(T(s), np.linspace(0, s, max(3, int(s * f))), g.uniform(lo, 1, max(3, int(s * f))))
swell = lambda s, a, b: np.clip(T(s) / a, 0, 1) ** 1.5 * np.clip((s - T(s)) / b, 0, 1) ** 1.5
click = lambda k=1: mix(.06, (0, 1, hit(1800 * k, 7000, .0022)), (0, .5, body([(420 * k, .010, 1), (1130 * k, .006, .6)])), (.002, .4, hit(300, 1500, .006)))
clack = lambda k=1: mix(.08, (0, .8, hit(900 * k, 5200, .004)), (0, .8, body([(760 * k, .011, 1), (1710 * k, .008, .7), (2930 * k, .005, .5)])))
coin = lambda k=1: mix(.3, (0, .25, hit(3000, 12000, .002)), (0, .35, body([(2210 * k, .045, 1), (3570 * k, .055, .8), (5390 * k, .035, .7), (8130 * k, .02, .5)])))
thump = lambda f, d, k=1: mix(d * 7 + .05, (0, 1.2, hit(f * .6, f * 2.2, d, .002)), (0, .9 * k, body([(f, d * 1.1, 1), (f * 1.62, d * .6, .5)], .002)))
def buzz(s, f=100, top=900, grit=1.):      # a sign's transformer: iron that rattles a hundred times a second, never quite the same twice, and hardly a note in it
    n = N(s); t = T(s); f = np.broadcast_to(f, n) * (1 + .004 * band(g.standard_normal(n), 0, 6) / rms(band(g.standard_normal(n), 0, 6))); p = np.cumsum(f) / SR; k = np.abs(np.sin(np.pi * p)); y = np.zeros(n)
    for h in range(1, int(top / 100) + 1): a = band(g.standard_normal(n), 0, 7); y += np.sin(TAU * p * h + g.uniform(0, 6)) * h ** -.9 * np.clip(1 + .55 * a / rms(a), 0, 3)
    r = nz(s, 250, 1900, 1) * k ** 14 * 1.9 + nz(s, 1800, 6500, 1) * k ** 22 * .8; a = band(g.standard_normal(n), 0, 5); r *= np.clip(.8 + .5 * a / rms(a), .1, 2.2); y = y / rms(y) * .42 + r / rms(r) * grit; return np.tanh(y / 3.) * 3.
def arc(s, r): return grain(s, r, 900, 7500, .0012, 1.2) + .5 * grain(s, r * .5, 250, 1800, .003, 1.)      # sparks: dry, uneven
def crinkle(s, r, lo=1800, hi=8500):      # paper: folds that snap, big ones and many small ones, hardly any hiss
    P = []; at = .01
    while at < s - .03: P.append((at, g.lognormal(0, .9) * .35, mix(.03, (0, 1, hit(lo * g.uniform(.7, 1.4), hi * g.uniform(.6, 1.1), g.uniform(.0008, .003))), (0, .35, hit(500, 1900, .003))))); at += g.exponential(1 / r) * (.25 if g.random() < .6 else 2.2)
    return mix(s, *P)
def motor(s, r=92): return mix(s, *[(.01 + i / r, g.uniform(.75, 1), mix(.02, (0, 1, hit(500, 3000, .0025)), (0, .6, thump(150, .004)))) for i in range(int((s - .03) * r))])      # a stepper: dry little steps
def swish(s, lo, hi, f=9): return nz(s, lo, hi, 1) * wob(s, f) * swell(s, .05, .1)
def moving(s, c, q=.35):      # noise whose colour moves: c(t) in Hz
    n = 2048; h = n // 4; x = g.standard_normal(N(s) + n); y = np.zeros(N(s) + n); w = np.hanning(n); F = np.fft.rfftfreq(n, 1 / SR)
    for i in range(0, N(s), h): f = c(i / SR); y[i:i + n] += np.fft.irfft(np.fft.rfft(x[i:i + n] * w) * np.exp(-(np.log(np.maximum(F, 1) / f) / q) ** 2)) * w
    y = y[:N(s)]; return y / rms(y)
S = {}      # name: (level in dB, sound)
S['key'] = -27, room(mix(.16, (0, 1, click(.8)), (0, .7, thump(210, .010)), (.085, .45, click(1.25))), .06)
S['sweep'] = -34, room(motor(.44, 58) * swell(.44, .10, .14) + .12 * nz(.44, 300, 1500) * swell(.44, .1, .2), .10)
S['judge'] = -27, room(mix(.56, *[(.1 * i, g.uniform(.8, 1), clack(g.uniform(.92, 1.08))) for i in range(5)]), .12)
S['sift'] = -33, room(mix(.52, *[(.02 + .46 * (i / 17) ** .9 + g.uniform(-.004, .004), g.uniform(.5, 1), mix(.03, (0, 1, hit(1500, 6000, .0025)), (0, .4, hit(400, 1400, .005)))) for i in range(18)]), .08)
tray = lambda: body([(g.uniform(300, 420), .028, 1), (g.uniform(640, 900), .018, .8), (g.uniform(1250, 1700), .010, .5)]); S['caught'] = -26, room(mix(1.2, (0, .9, clack(.40)), (0, 1, thump(150, .03)), *[(.04 + .75 * g.beta(1.1, 2.1), g.uniform(.35, 1), mix(.2, (0, .9, hit(900, 4200, .003)), (0, .7, tray()), (g.uniform(.02, .05), .4, hit(1200, 4800, .002)))) for _ in range(20)]), .12, .3, 2400)
S['escaped'] = -26, room(mix(.9, (0, 1, clack(.42)), (0, .8, thump(92, .05)), *[(.12 + .5 * (i / 13) ** 1.5, .5 * (1 - i / 16), click(.8)) for i in range(14)], (.68, .8, clack(.38)), (.68, .6, thump(120, .025))), .18, .45, 2600)
S['refuse'] = -27, room(mix(.30, (0, 1, clack(.8)), (0, .7, hit(1500, 6500, .003)), (.075, .9, clack(.7)), (.075, .5, hit(1200, 5500, .003)), (.075, .35, thump(170, .012))), .10)
S['pin'] = -30, room(mix(.16, (0, .8, hit(1500, 6000, .0015)), *[(.004 + .05 * g.beta(1, 2), g.uniform(.2, .6), hit(500, 2600, .003)) for _ in range(14)], (.045, .7, thump(235, .012))), .10)
S['paper'] = -33, room(crinkle(.5, 75) * (.35 + .65 * swell(.5, .05, .2)), .08)
S['keys'] = -31, room(mix(.8, *[(.02 + .1 * i + g.uniform(-.025, .025), g.uniform(.6, 1), click(g.uniform(.8, 1.1))) for i in range(7)]), .12)
S['stamp'] = -22, room(mix(.42, (0, .25, hit(600, 3000, .003)), (.012, 1.5, thump(74, .055)), (.012, .7, thump(148, .03)), (.012, .5, hit(200, 1300, .016)), (.24, .10, nz(.05, 700, 3600) * swell(.05, .01, .04)), (.27, .06, hit(900, 3800, .006))), .16, .4, 2200)
S['count'] = -31, room(mix(1.6, *[(.02 + i / 31 + g.uniform(-.002, .002), g.uniform(.7, 1), mix(.03, (0, 1, hit(1400, 6500, .004)), (0, .5, thump(240, .005)))) for i in range(48)]) + .10 * nz(1.6, 200, 1400) * swell(1.6, .08, .2), .10)
pen = np.zeros(N(.78)); at = .01
while at < .62: l = float(np.clip(g.lognormal(-2.9, .6), .018, .15)); q = nz(l, 2600, 6500, 2)[:N(l)] * swell(l, l * .35, l * .5)[:N(l)] * g.uniform(.3, 1); pen[N(at):N(at) + len(q)] += q; at += l + float(g.exponential(.028)) + (.07 if g.random() < .22 else 0)
S['pen'] = -38, pen + .15 * grain(.78, 40, 2500, 7000, .0015) * (np.abs(pen) > .02)
S['scan'] = -34, room(band(motor(.95, 47), 0, 2200) * .5 * swell(.95, .10, .14) + .5 * nz(.95, 180, 1100, 1) * (.8 + .2 * np.sin(TAU * 23 * T(.95))) * swell(.95, .14, .2), .14)
S['burn'] = -31, room(1.2 * grain(1.3, 34, 1600, 8000, .0016, 1.3) * swell(1.3, .08, .5) + .30 * nz(1.3, 60, 380, 1) * np.clip(wob(1.3, 15, -.3), 0, 1) * swell(1.3, .2, .6), .06)
S['tear'] = -29, room(grain(.42, 420, 1500, 9000, .0022, .7) * swell(.42, .06, .08) + .35 * nz(.42, 2000, 9000) * swell(.42, .12, .06), .08)
S['glass'] = -36, room(mix(.3, (0, .35, hit(2500, 7000, .0012)), (0, .4, body([(3120, .020, 1), (5870, .016, .7), (8940, .010, .4)])), (0, .25, thump(420, .006))), .14, .35)
S['feed'] = -32, room(np.concatenate([motor(.38, 88), .9 * grain(.12, 700, 1800, 8500, .0016, .6), np.zeros(N(.03))]), .10)      # a receipt: fed, then torn off
S['tick'] = -36, room(click(1.5), .06)
S['chalk'] = -33, room(mix(.3, (0, .7, hit(1200, 5000, .004)), (.01, .55, nz(.24, 1700, 6500, 1) * (.55 + .45 * np.sin(TAU * 47 * T(.24) + 3 * np.sin(TAU * 9 * T(.24)))) * swell(.24, .02, .08))), .14, .5)
S['wipe'] = -33, room(np.concatenate([swish(.24, 320, 2600, 14), swish(.28, 380, 3000, 14)]), .14, .5)
S['tap'] = -30, room(mix(.08, (0, 1, hit(700, 3200, .0028)), (0, .45, hit(300, 1100, .005)), *[(.004 + .02 * g.random(), .12, hit(2500, 7000, .001)) for _ in range(6)]), .16, .5, 2200)
S['book'] = -29, room(mix(.5, (0, .30, nz(.2, 350, 3000) * swell(.2, .06, .06)), (.21, 1, thump(120, .022)), (.21, .4, hit(500, 2600, .009))), .14, .4)
S['flaps'] = -28, room(mix(1.7, *[(1.0 * (i / 44) ** 1.2, g.uniform(.5, 1), clack(g.uniform(.62, .95))) for i in range(45)], *[(1.0 * (i / 30) ** 1.2, g.uniform(.2, .5), thump(g.uniform(170, 230), .010)) for i in range(31)], *[(at, l, clack(.7)) for at, l in ((1.10, .8), (1.19, .6), (1.34, .7), (1.56, .5))]), .20, .7, 2800)
q = 7.0; far = np.exp(-((T(q) - 3.3) / 1.55) ** 2); S['train'] = -26, band(room((nz(q, 26, 95, 1) * 1.1 + .35 * nz(q, 95, 420, 1) * wob(q, 7, .5)) * far + mix(q, *[(.25 + k * .83 + o, 2.1 * l * float(np.exp(-((.25 + k * .83 - 3.3) / 1.5) ** 2)), thump(f, .045)) for k in range(8) for o, l, f in ((0, .8, 88), (.13, 1, 80), (.40, .5, 90), (.53, .62, 82))]), .25, 1.1, 1200), 0, 620)
S['gate'] = -28, room(mix(.5, (0, 1, clack(.55)), (0, .6, thump(130, .018)), (.05, .22, nz(.3, 1800, 9000) * np.exp(-T(.3) / .09)), (.30, .5, clack(.7))), .18, .6)
S['lever'] = -26, room(mix(.36, (0, .22, nz(.085, 900, 4200, 1) * (.5 + .5 * np.abs(np.sin(TAU * 38 * T(.085)))) * swell(.085, .02, .02)), (.09, 1, hit(900, 5000, .004)), (.09, .8, body([(680, .024, 1), (1490, .018, .9), (2760, .012, .7), (4100, .007, .4)])), (.09, .5, thump(170, .016)), (.128, .3, clack(1.1))), .16, .45)
S['trace'] = -37, room(mix(.16, (0, 1, click(1.2)), (.01, .10, nz(.14, 3500, 9500, 1) * np.exp(-T(.14) / .05))), .06)
S['strike'] = -31, room(mix(1.6, (0, 1.3, click(.85)), (.01, 1.5, arc(.07, 160)), (.20, 1.1, click(.95)), (.21, 1.7, arc(.13, 190) * np.linspace(1, .2, N(.13))), (.45, 1.1, click(.9)), (.455, 1.5, arc(.16, 150) * np.linspace(1, 0, N(.16))), (.47, .16, buzz(1.1) * np.minimum(1, T(1.1) / .12) * np.exp(-T(1.1) / .35))), .12, .4)
S['dark'] = -28, room(mix(.16, (0, .3, click(1.1)), (.022, 1, hit(1000, 5500, .0035)), (.022, .7, body([(720, .012, 1), (1680, .009, .8), (3050, .005, .5)])), (.050, .25, click(1.4))), .16, .45)
S['relay'] = -28, room(mix(.10, (0, 1, click(.7)), (0, .7, thump(230, .008))), .22, .6)
d = 1.5; sag = buzz(d, 100 * (.5 + .5 * np.exp(-T(d) / .45)), 700, .7) * np.minimum(1, T(d) / .03) * np.exp(-T(d) / .5); S['breaker'] = -18, room(mix(2.0, (0, .3, click(.6)), (.035, 1.4, thump(58, .085)), (.035, .8, thump(121, .040)), (.035, .4, body([(410, .035, 1), (890, .022, .8), (1630, .014, .5)])), (.036, .6, hit(300, 2800, .014)), (.05, .34, band(sag, 0, 900)), (1.42, .22, clack(.45)), (1.42, .3, thump(140, .02))), .28, 1.5, 2000, 1.0)
s = 4.6; t = T(s); slow = lambda f: (lambda a: np.clip(1 + .7 * a / rms(a), 0, 3))(band(g.standard_normal(N(s)), 0, f)); water = (moving(s, lambda q: 110 * 2 ** (1.7 * min(1, q / 1.9)), .55) * slow(5) + .5 * nz(s, 250, 950, 1) * slow(9) ** 2) * np.interp(t, [0, 1.6, 2.3, s], [0, 1, .45, 0]); iron = band(buzz(s, 50, 500, .5), 0, 420) * np.interp(t, [0, .25, 1.7, s], [0, .35, 1, 0]); deep = nz(s, 28, 75, 2) * slow(2.5) * np.interp(t, [0, .3, 1.7, 2.6, s], [0, .2, 1, .7, 0]); S['koi'] = -22, room(.6 * water + .30 * iron + .8 * deep, .35, 2.4, 1600, 1.2)

def save(n, x, kbps):      # x: (channels, samples)
    x = np.atleast_2d(x); p = np.abs(x).max(); x = x * min(1, .89 / p); f = f'{W}/{n}.wav'
    with wave.open(f, 'wb') as w: w.setnchannels(len(x)); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x.T, -1, 1) * 32767).round().astype('<i2').tobytes())
    if kbps: q = ['ffmpeg', '-y', '-v', 'error', '-i', f]; subprocess.run([*q, '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-compression_level', '10', f'{OUT}/{n}.ogg'], check=True); subprocess.run([*q, '-c:a', 'aac', '-b:a', f'{int(kbps * 1.35)}k', f'{OUT}/{n}.m4a'], check=True); print(n, round(x.shape[1] / SR, 1), 's', [os.path.getsize(f'{OUT}/{n}.{e}') // 1000 for e in ('ogg', 'm4a')], 'KB, peak', round(20 * np.log10(p), 1), 'dB')
def read(n, a, s):
    with wave.open(f'{SRC}/{n}.wav') as w: w.setpos(N(a)); d = np.frombuffer(w.readframes(N(s)), '<i2').reshape(-1, w.getnchannels()).T / 32768; return d
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); at, y = {}, []; p = 0
    for k, (db, x) in S.items():
        loud = max(rms(x[i:i + N(.05)]) for i in range(0, max(1, len(x) - N(.05)), N(.0125))); x = x * 10 ** (db / 20) * 2.6 / loud; x = np.tanh(x * 1.0); save(k, x, 0); at[k] = [round(p / SR, 4), round(len(x) / SR, 4)]; y += [x, np.zeros(N(.12))]; p += len(x) + N(.12)
    save('bits', np.concatenate(y), 72); json.dump(at, open(f'{OUT}/bits.json', 'w'), separators=(',', ':'))
    L = 26; bed = 0      # the browser lays the bed's last two seconds over its first two, so any player can loop it
    for n, a, lo, hi, l in (('1289', 12, 90, 5200, .42), ('1019', 40, 110, 7500, 1.0), ('1290', 8, 160, 4200, .35), ('1078', 60, 40, 420, .55)): x = band(read(n, a, L), lo, hi); bed = bed + x / rms(x) * l
    bed /= rms(bed); bed = np.tanh(bed / 3.2) * 3.2      # a drop that hit the microphone itself
    save('rain', bed * 10 ** (-27 / 20), 72); save('hum', np.stack([buzz(8, 100, 2400), buzz(8, 100, 2400)]) * 10 ** (-33 / 20), 64)
