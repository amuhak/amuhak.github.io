"""The strip over the text pages: a cut of the finished street, still and small. .work/blender/5.3/python/bin/python.exe scripts/banner.py (after every new render of the street)"""
import sys, os, numpy as np; R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); sys.path[:0] = [f'{R}/scene']; import pack, OpenImageIO as oiio
b = oiio.ImageBuf(f'{R}/src/art/street/land-2016/lit.jpg').get_pixels(oiio.FLOAT); h, w = b.shape[:2]; c = b[int(h * .03):int(h * .03) + int(w * .19)]; os.makedirs(f'{R}/src/art/text', exist_ok=True)
for W in (1600, 800): a = np.ascontiguousarray(c if W >= w else pack.size(np.ascontiguousarray(c), W, round(W * c.shape[0] / w))); print(W, a.shape, pack.write(a, f'{R}/src/art/text/street-{W}', 30, 4, ('avif', 'webp')))
