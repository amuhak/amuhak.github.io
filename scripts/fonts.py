"""Subset the scene's own fonts (Inter, Noto Sans CJK, DejaVu Sans Mono, all freely licensed) to what the site uses.
python scripts/fonts.py [folder with Blender's fonts]"""
import io, re, sys, glob, os
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); F = sys.argv[1] if len(sys.argv) > 1 else f'{R}/.work/blender/5.3/datafiles/fonts'
txt = ''.join(open(p, encoding='utf-8').read() for x in ('js', 'html', 'json', 'css') for p in glob.glob(f'{R}/src/**/*.{x}', recursive=True))
jp = sorted({c for c in txt if '\u3000' <= c <= '\u30ff' or '\u4e00' <= c <= '\u9fff' or '\uff00' <= c <= '\uffef'}); latin = set(map(chr, range(32, 127))) | set('×→←↑↓–—…·°“”‘’©✓▲▼◀▶■□●○│─≈≤≥±²')
def make(src, out, chars, **o):
    f = TTFont(src if '/' in src else f'{F}/{src}'); [t.cmap.update({45: 'hyphen'}) for t in f['cmap'].tables if t.cmap.get(45) == 'hyphen.tf']      # Inter as Blender ships it has the wide hyphen of number tables
    if 'CJK' in src:      # as Blender ships it, it draws Chinese shapes unless asked for Japanese ones, and nobody can ask once the rules for it are cut away
        G = f['GSUB'].table; J = next(l.LangSys for r in G.ScriptList.ScriptRecord if r.ScriptTag == 'hani' for l in r.Script.LangSysRecord if l.LangSysTag == 'JAN '); swap = {}
        for k in sorted({k for i in J.FeatureIndex if G.FeatureList.FeatureRecord[i].FeatureTag == 'locl' for k in G.FeatureList.FeatureRecord[i].Feature.LookupListIndex}):
            for t in G.LookupList.Lookup[k].SubTable: swap = {**getattr(getattr(t, 'ExtSubTable', t), 'mapping', {}), **swap}
        n = {c for t in f['cmap'].tables if t.format != 14 for c, g in t.cmap.items() if g in swap and chr(c) in chars}; [t.cmap.update({c: swap[g] for c, g in t.cmap.items() if g in swap}) for t in f['cmap'].tables if t.format != 14]; print(len(n), 'in their Japanese shape')
    if 'Cabin' in src: b = io.BytesIO(); instancer.instantiateVariableFont(f, {'wdth': 100, 'wght': (400, 600)}).save(b); f = TTFont(b)
    s = subset.Subsetter(subset.Options(flavor='woff2', layout_features=['kern', 'tnum', 'calt', 'vert', 'liga'], **o)); s.populate(text=''.join(chars)); s.subset(f); f.flavor = 'woff2'; p = f'{R}/src/fonts/{out}.woff2'; f.save(p); print(out, len(chars), 'characters', os.path.getsize(p), 'bytes', [a.axisTag for a in f['fvar'].axes] if 'fvar' in f else 'one weight')
make(f'{R}/.work/fonts/Cabin.ttf', 'oboro-sign', latin)      # github.com/google/fonts, ofl/cabin: the street's signs are lettered like this
make('Inter.woff2', 'oboro', latin); make('Noto Sans CJK Regular.woff2', 'oboro-jp', jp or ['朧']); make('DejaVuSansMono.woff2', 'oboro-mono', latin)
