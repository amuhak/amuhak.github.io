"""The street's own sounds, from real recordings (all CC0, listed in src/art/sound/SOURCES.txt): lights that strike, the breaker, the koi's arrival, drips, and four beds: rain, the city behind it, a transformer's hum, and a quiet cello section. Used by sound.py."""
import os, wave, numpy as np
SR = 48000; r = np.random.default_rng(11); N = lambda s: int(round(s * SR)); T = lambda s: np.arange(N(s)) / SR; rms = lambda x: np.sqrt((x ** 2).mean()) + 1e-12; db = lambda v: 10 ** (v / 20)
SRC = None
def rd(n, a=0, s=None):
    for d in SRC:
        if os.path.exists(f'{d}/{n}.wav'): break
    with wave.open(f'{d}/{n}.wav') as w: w.setpos(N(a)); q = np.frombuffer(w.readframes(N(s) if s else w.getnframes() - N(a)), '<i2').reshape(-1, w.getnchannels()).T / 32768
    return q if len(q) == 2 else np.repeat(q, 2, 0)
def eq(x, lo=0, hi=0, o=2, shelf=None):      # shelf: (Hz, dB) for everything above
    n = x.shape[-1]; F = np.fft.rfftfreq(n * 2, 1 / SR); G = np.ones_like(F)
    if hi: G /= np.sqrt(1 + (F / hi) ** (2 * o))
    if lo: G /= np.sqrt(1 + (lo / np.maximum(F, 1e-3)) ** (2 * o))
    if shelf: k = 1 / (1 + (shelf[0] / np.maximum(F, 1e-3)) ** 2); G *= db(shelf[1] * k)
    return np.fft.irfft(np.fft.rfft(x, n * 2) * G, n * 2)[..., :n]
def dip(x, f, v, q=1.):      # a bell of v dB at f
    n = x.shape[-1]; F = np.maximum(np.fft.rfftfreq(n * 2, 1 / SR), 1); return np.fft.irfft(np.fft.rfft(x, n * 2) * db(v / (1 + (q * (F / f - f / F)) ** 2)), n * 2)[..., :n]
def rate(x, k): return np.stack([np.interp(np.arange(0, x.shape[-1] - 1, k), np.arange(x.shape[-1]), c) for c in np.atleast_2d(x)])
def env(x, a, b): t = np.arange(x.shape[-1]) / SR; l = x.shape[-1] / SR; return x * np.clip(t / a, 0, 1) * np.clip((l - t) / b, 0, 1)
def put(y, at, x): i = N(at); m = min(x.shape[-1], y.shape[-1] - i); y[..., i:i + m] += x[..., :m]
def hall(x, wet, rt, hi, lo=90, pre=.02, tail=0):      # a wide stereo room
    n = N(rt * 1.2); t = np.arange(n) / SR; h = eq(r.standard_normal((2, n)) * np.exp(-6.9 * t / rt), lo, hi); h /= np.sqrt((h ** 2).sum(1, keepdims=True)); m = x.shape[-1] + N(tail); L = m + n + N(pre); w = np.fft.irfft(np.fft.rfft(x, L) * np.fft.rfft(np.pad(h, ((0, 0), (N(pre), 0))), L), L)[:, :m]; o = w * wet; o[:, :x.shape[-1]] += x; return o
def stretch(x, s, k, win=.35):      # the same sound held for s seconds: its colours, without its beats
    n = N(win) // 2 * 2; w = (1 - np.linspace(-1, 1, n) ** 2) ** 1.25; h = n // 4; y = np.zeros((2, N(s) + n)); x = np.pad(x, ((0, 0), (0, n)))
    for i in range(0, N(s), h): p = min(int(i / k), x.shape[-1] - n); S = np.abs(np.fft.rfft(x[:, p:p + n] * w)); y[:, i:i + n] += np.fft.irfft(S * np.exp(1j * r.uniform(0, 2 * np.pi, S.shape)), n) * w
    y = y[:, :N(s)]; return y / rms(y)
def ring(y, over):      # a round whose end runs into its beginning
    n = N(over); u = np.sin(np.linspace(0, np.pi / 2, n)); y = y.copy(); y[..., :n] = y[..., :n] * u + y[..., -n:] * u[::-1]; return y[..., :-n]
# ---- lights
TICKS = [('500693', a) for a in (.53, .61, .88, 1.55, 2.52, 7.17, 10.38, 3.5)]; CLUNK = [('3061', 0, 1), ('3062', 0, .92), ('3063', 0, 1.06), ('131599', .30, .82)]; IRON = ['2118', '2119', '2120', '2118']
def tick(n, a, d=.085): x = eq(rd(n, max(0, a - .012), d + .03).mean(0), 900, 6000, 3); return env(x, .004, .06) / (np.abs(x).max() + 1e-9)
def strike(i):      # a switch on a wall, the tube that catches, iron that fills and settles
    y = np.zeros(N(1.0)); n, a, k = CLUNK[i]; c = env(rate(eq(rd(n, a, .5).mean(0), 160, 3500), k)[0], .001, .25); put(y, 0, .55 * c / np.abs(c).max()); put(y, .05, .30 * tick(*TICKS[i])); put(y, .105, .80 * tick(*TICKS[i + 4], .12))
    t = T(.8); b = eq(rd(IRON[i], .6 + i, .8).mean(0), 75, 480, 2); b = b / rms(b) * np.interp(t, [0, .09, .2, .42, .8], [0, .8, .9, .22, 0]) ** 1.2; put(y, .11, .20 * b); return env(eq(dip(y, 2400, -7, .8), 90, 3800, 2), .001, .2)      # heard from the pavement, eight metres below, through wet air
def breaker():      # the whole street's
    y = np.zeros(N(2.4)); k = rate(rd('131599', .28, 1.6).mean(0), .62)[0]; k = env(eq(k, 32, 2600), .001, .9); put(y, 0, k / np.abs(k).max()); c = env(eq(rd('1092', .28, .6).mean(0), 120, 4000), .001, .3); put(y, .004, .5 * c / np.abs(c).max())
    x = eq(rd('2437', 2, 3).mean(0), 60, 1100); s = 1.3; p = np.cumsum(np.interp(T(s), [0, .15, s], [1, .92, .32])); q = np.interp(p, np.arange(len(x)), x); put(y, .03, .20 * q / rms(q) * np.exp(-T(s) / .38)); return y
relay = lambda: env(eq(rd('1092', 4.03, .35).mean(0), 200, 3800), .001, .2)
# ---- a cello section, one note at a time: MIDI number -> recording
CELLO = {36: 372831, 40: 372835, 43: 372839, 47: 372829, 50: 372833, 53: 372837, 57: 372828, 60: 372832, 64: 372836, 67: 372840, 71: 372830, 74: 372834, 77: 372838}
def bow(m, s, soft=2600):
    b = min(CELLO, key=lambda k: abs(k - m)); x = rate(rd(CELLO[b], .9, 8.2), 2 ** ((m - b) / 12)); return eq(stretch(x, s, s / 6.5, .30), 45, soft, 1)
def chord(P, s): return sum(l * np.array([[1 - max(0, p)], [1 + min(0, p)]]) * bow(m, s) for m, l, p in P)
def pad(R=14.0, O=5.0):      # D, Bb, F, G: open fifths and ninths that never quite settle
    C = [[(38, 1, 0), (45, .7, -.3), (52, .5, .4), (60, .30, -.5), (65, .26, .5)], [(34, 1, 0), (41, .75, .25), (50, .5, -.4), (57, .34, .5), (60, .22, -.5)], [(41, .9, 0), (48, .7, -.3), (52, .5, .4), (57, .34, -.5), (67, .20, .5)], [(43, .9, 0), (50, .7, .3), (57, .5, -.4), (58, .22, .5), (64, .18, -.5)]]
    y = np.zeros((2, N(4 * R + O)))
    for i, c in enumerate(C): t = T(R + O); e = np.sin(np.clip(np.minimum(t, R + O - t) / O, 0, 1) * np.pi / 2); put(y, i * R, chord(c, R + O) * e)
    return ring(dip(hall(y / rms(y), .9, 3.8, 2200), 240, -4), O)
def glow(s=33.0, O=5.0):      # under the koi: high strings, a bowl, a bowed cymbal; it breathes
    t = T(s); br = lambda q, f: .62 + .38 * np.sin(2 * np.pi * t / q + f); y = bow(62, s, 3000) * .5 * br(7, 0) + bow(69, s, 3200) * .55 * br(6.6, 2) + bow(74, s, 3400) * .34 * br(8.25, 4) + bow(76, s, 3400) * .16 * br(5.5, 1)
    b = rd('553049', .5, 9); n = b.shape[-1]; S = np.abs(np.fft.rfft(b.mean(0) * np.hanning(n), n * 4)); b = rate(b, 440 / (np.argmax(S) * SR / n / 4)); swell = np.clip(np.sin(2 * np.pi * t / 9.33 - .6), 0, 1) ** 1.3      # its strongest tone exactly on A; it comes and goes
    y += .42 * eq(stretch(b, s, 6), 180, 2800, shelf=(3000, -5)) * swell; c = stretch(rd('532741', 3, 16), s, 2); y += .22 * eq(c, 500, 3200) * br(6.6, 3.2); return ring(hall(y / rms(y), 1.1, 4.5, 3000), O)
def koi(s=7.5):      # it wakes: a temple bell far below its own pitch, low bows, a cymbal that opens
    y = np.zeros((2, N(s))); b = rate(rd('397352', .28, 9), .5 * 2 ** (.30 / 12)); b = eq(b, 35, 1500); put(y, .55, .55 * b / np.abs(b).max() * np.clip(1.6 - np.arange(b.shape[-1]) / SR / 5, 0, 1)); t = T(s - .1); e = np.interp(t, [0, 2.6, 3.6, s - .1], [0, 1, .85, 0]) ** 1.6
    put(y, .1, .10 * bow(38, s - .1, 900) * e); put(y, .1, .055 * (bow(57, s - .1) + bow(64, s - .1)) * e); put(y, .1, .035 * eq(stretch(rd('532741', 4, 12), s - .1, 1), 400, 3400) * e); return env(hall(y, .8, 3.5, 2600), .02, 1.6)
drip = lambda n, a: env(eq(rd(n, max(0, a - .01), .32).mean(0), 750, 5000, 3), .003, .22)
def train(): x = eq(rd('3041', 0).mean(0), 28, 520, 2); e = np.cumsum(x ** 2); e = e[N(3):] - e[:-N(3)]; a = int(np.clip(e.argmax() - N(2), 0, len(x) - N(7.4))); y = x[a:a + N(7.4)]; return env(y / rms(y), 2.2, 2.8)
def short():      # name: (level in dB, sound)
    S = {f'strike{i + 1}': (-30.7, strike(i)) for i in range(4)}; S.update({f'tink{i + 1}': (-39, tick(*q)) for i, q in enumerate(TICKS[:6])}); S.update({f'drip{i + 1}': (-38, drip(*q)) for i, q in enumerate([('1384', .16), ('1384', 4.46), ('1384', 8.76), ('1386', 1.59), ('1386', 10.39)])}); S.update(breaker=(-20, breaker()), relay=(-27, relay()), train=(-26, train())); return S
def beds():      # name: (level in dB, kbit/s, sound); the koi's arrival is played once
    L = 34; o = 0; one = lambda x: x / rms(x)
    for n, a, lo, hi, l in (('1019', 30, 125, 7000, 1.), ('1289', 10, 125, 5200, .55), ('0621', 8, 125, 6000, .5)): x = eq(rd(n, a, L), lo, hi, shelf=(3600, -6)); q = eq(rd(n, a + 7, L), lo, hi, shelf=(3600, -6))[::-1]; o = o + (x / rms(x) + .6 * q / rms(q)) * l      # twice, a few seconds apart and the other way round: wide
    o /= rms(o); o = np.tanh(o / 2.6) * 2.6; c = 0
    for n, a, l in (('0621', 4, 1.), ('0680', 14, .8), ('1078', 60, .7)): x = eq(rd(n, a, L), 42, 900, 1); c = c + x / rms(x) * l
    c /= rms(c); m = eq(c.mean(0), 0, 130); c = np.tanh((eq(c, 130) + m) / 2.4) * 2.4; h = 0
    for i, n in enumerate(('2118', '2120')): x = eq(rd(n, .3, 9.3), 80, 1700, 1); x = x / rms(x); h = h + x * np.array([[1, .35], [.35, 1]][i])[:, None]
    return dict(rain=(-26, 64, o), city=(-30.5, 44, one(dip(c, 240, -4))), hum=(-34, 48, h / rms(h)), pad=(-36, 56, one(pad())), glow=(-33, 56, one(glow())), koi=(-24, 56, one(koi())))
