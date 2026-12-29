"""Minimal binding to the Open Image Denoise library that ships with Blender. HDR color with clean-ish albedo and normal guides."""
import ctypes as ct, os, numpy as np
D = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../.work/blender/blender.shared')); os.add_dll_directory(D); L = ct.CDLL(os.path.join(D, 'OpenImageDenoise.dll')); V, S, Z = ct.c_void_p, ct.c_char_p, ct.c_size_t
for n, r, a in (('oidnNewDevice', V, [ct.c_int]), ('oidnCommitDevice', None, [V]), ('oidnNewFilter', V, [V, S]), ('oidnSetFilterImage', None, [V, S, V, ct.c_int, Z, Z, Z, Z, Z]), ('oidnNewBuffer', V, [V, Z]), ('oidnGetBufferData', V, [V]), ('oidnWriteBuffer', None, [V, Z, Z, V]), ('oidnReadBuffer', None, [V, Z, Z, V]),
                ('oidnSetFilterBool', None, [V, S, ct.c_bool]), ('oidnSetFilterInt', None, [V, S, ct.c_int]), ('oidnCommitFilter', None, [V]), ('oidnExecuteFilter', None, [V]), ('oidnReleaseFilter', None, [V]), ('oidnReleaseBuffer', None, [V]), ('oidnGetDeviceError', ct.c_int, [V, ct.POINTER(S)])): f = getattr(L, n); f.restype = r; f.argtypes = a
class Denoiser:
    def __init__(s, kind=0): s.d = L.oidnNewDevice(kind); L.oidnCommitDevice(s.d); s.check()          # 0 = fastest device, 1 = CPU
    def check(s):
        m = S(); e = L.oidnGetDeviceError(s.d, ct.byref(m))
        if e: raise RuntimeError(m.value.decode())
    def guide(s, kind, a):
        """Cleans a guide by itself, with the network made for it. kind: 'albedo', or 'normal' in -1..1."""
        return s.run(None, **{kind: a}, hdr=None)
    def run(s, color, albedo=None, normal=None, hdr=True, clean=False):
        some = next(a for a in (color, albedo, normal) if a is not None); h, w = some.shape[:2]; n = h * w * 12; f = L.oidnNewFilter(s.d, b'RT'); B = []
        for k, a in ((b'color', color), (b'albedo', albedo), (b'normal', normal), (b'output', some)):
            if a is None: continue
            b = L.oidnNewBuffer(s.d, n); B.append(b)
            if k != b'output': a = np.ascontiguousarray(a, 'f4'); L.oidnWriteBuffer(b, 0, n, a.ctypes.data)
            L.oidnSetFilterImage(f, k, b, 3, w, h, 0, 0, 0)
        if hdr is not None: L.oidnSetFilterBool(f, b'hdr', hdr); L.oidnSetFilterBool(f, b'cleanAux', clean)
        L.oidnCommitFilter(f); L.oidnExecuteFilter(f); s.check()
        o = np.empty((h, w, 3), 'f4'); L.oidnReadBuffer(B[-1], 0, n, o.ctypes.data); s.check(); [L.oidnReleaseBuffer(b) for b in B]; L.oidnReleaseFilter(f); return o
