"""One recording from the standpoint (scene/live.py) made ready for the browser: live_pack.py and live_more.py use it."""
import gzip, numpy as np, grade, pack
def surf(file): d = grade.read(file, ('Depth', 'Diffuse Color', 'Glossy Color', 'Emission', 'mat', 'thin', 'Normal')); return dict(thr=d['thin'][..., :1], z=d['Depth'][..., 0], col=d['Diffuse Color'][..., :3], gls=d['Glossy Color'][..., :3], em=np.minimum(d['Emission'][..., :3], 60), mat=np.clip(d['mat'][..., :3], 0, 1), n=d['Normal'][..., :3])
def points(file, FAR):
    """-> width, height, 1 / distance as whole numbers, and pictures by name with the crf each is packed with"""
    m = surf(file); through = m['thr']; m['thr'] = m['col'] * through; m['col'] = m['col'] * (1 - through); H, w = m['z'].shape[0] // 2, m['z'].shape[1] // 2; four = lambda a: a.reshape(H, 2, w, 2, -1).transpose(0, 2, 1, 3, 4).reshape(H, w, 4, -1); z4 = four(np.minimum(m['z'], 1e6))[..., 0]; same = np.abs(z4[..., None] - z4[..., None, :]) < .04 * z4[..., None]; votes = same.sum(-1) - z4 * 1e-7; pick = votes.argmax(-1); k4 = np.take_along_axis(same, pick[..., None, None], 2)[:, :, 0].astype('f4')      # each pixel is one thing: the one most of its four points are on
    flat = lambda a: (four(a) * k4[..., None]).sum(2) / k4.sum(2)[..., None]; m = {k: np.take_along_axis(z4, pick[..., None], 2)[..., 0] if k == 'z' else flat(v) for k, v in m.items()}
    # relief finer than a pixel does not turn the mirror, it blurs it
    near = np.zeros((H, w, 3)); wsum = np.zeros((H, w)); pad = lambda a: np.pad(a, ((1, 1), (1, 1)) + ((0, 0),) * (a.ndim - 2), mode='edge'); zp, np_ = pad(m['z']), pad(m['n'])
    for y in range(3):
        for x in range(3): g = (np.abs(zp[y:y + H, x:x + w] - m['z']) < .03 * m['z']) * (1 if y == x == 1 else .6); near += np_[y:y + H, x:x + w] * g[..., None]; wsum += g
    near /= wsum[..., None]; ln = np.clip(np.linalg.norm(near, axis=2), .05, 1); spread = 2 * np.clip((1 - ln) / ln - .0004, 0, 1); m['n'] = near
    for c in (0, 2): m['mat'][..., c] = np.clip(m['mat'][..., c] ** 4 + spread, 0, 1) ** .25
    q = np.where(m['z'] < FAR * 1.2, .5 / np.maximum(m['z'], .5), 0); q = np.round(q * 65535).astype('i8');
    N = m['n'] / np.maximum(np.linalg.norm(m['n'], axis=2, keepdims=True), 1e-6)
    return w, H, q, {n: (a.astype('f4'), crf) for a, n, crf in ((np.sqrt(np.clip(m['col'], 0, 1)), 'col', 26), (np.sqrt(np.clip(m['gls'], 0, 1)), 'gls', 28), (np.sign(N) * np.sqrt(np.abs(N)) * .5 + .5, 'nrm', 20), (m['mat'], 'mat', 28), (np.sqrt(np.clip(pack.size(m['thr'], w // 2, H // 2), 0, 1)), 'thr', 32), (pack.enc(m['em']), 'emit', 24))}
def steps(q):
    """Whole numbers of 16 bits as differences to their neighbours, squeezed; distances() in src/live/eye.js undoes it"""
    p = np.pad(q, ((1, 0), (1, 0))); r = (q - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]) & 65535; r = np.where(r > 32767, (65535 - r) * 2 + 1, r * 2); return gzip.compress((r & 255).astype('u1').tobytes() + (r >> 8).astype('u1').tobytes(), 9)
