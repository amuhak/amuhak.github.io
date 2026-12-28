"""Subset the scene's own fonts (Inter, Noto Sans CJK, DejaVu Sans Mono, all freely licensed) to what the site uses.
python scripts/fonts.py [folder with Blender's fonts]"""
import re, sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); F = sys.argv[1] if len(sys.argv) > 1 else f'{R}/.work/blender/5.3/datafiles/fonts'
txt = ''.join(open(p, encoding='utf-8').read() for x in ('js', 'html', 'json', 'css') for p in glob.glob(f'{R}/src/**/*.{x}', recursive=True))
jp = sorted({c for c in txt if '\u3000' <= c <= '\u30ff' or '\u4e00' <= c <= '\u9fff' or '\uff00' <= c <= '\uffef'}); latin = set(map(chr, range(32, 127))) | set('×→←↑↓–—…·°“”‘’©✓▲▼◀▶■□●○│─≈≤≥±²')
def make(src, out, chars, **o):
    f = TTFont(f'{F}/{src}'); [t.cmap.update({45: 'hyphen'}) for t in f['cmap'].tables if t.cmap.get(45) == 'hyphen.tf']      # Inter as Blender ships it has the wide hyphen of number tables
    s = subset.Subsetter(subset.Options(flavor='woff2', layout_features=['kern', 'tnum', 'calt', 'vert', 'liga'], **o)); s.populate(text=''.join(chars)); s.subset(f); f.flavor = 'woff2'; p = f'{R}/src/fonts/{out}.woff2'; f.save(p); print(out, len(chars), 'characters', os.path.getsize(p), 'bytes', [a.axisTag for a in f['fvar'].axes] if 'fvar' in f else 'one weight')
make('Inter.woff2', 'oboro', latin); make('Noto Sans CJK Regular.woff2', 'oboro-jp', jp or ['朧']); make('DejaVuSansMono.woff2', 'oboro-mono', latin)
