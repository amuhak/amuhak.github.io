"""Pen strokes for the post office letter, from the single-line font EMS Bird (Sheldon B. Michaels, Windell H. Oskay; after Bilbo by Rob Leuschke; SIL OFL 1.1).
python scripts/post_pen.py EMSBird.svg    (https://gitlab.com/oskay/svg-fonts)"""
import re, sys, html, json, os
s = open(sys.argv[1], encoding='utf-8').read(); out = {'': 'EMS Bird, SIL Open Font License 1.1, see pen-OFL.txt. Units: 1/125 em, y up. [advance, stroke, stroke, ...]'}
for m in re.finditer(r'<glyph ([^>]*?)/?>', s):
    a = dict(re.findall(r'([\w-]+)="([^"]*)"', m[1])); u = html.unescape(a.get('unicode', ''))
    if len(u) != 1 or not (32 <= ord(u) < 383 or u in '‘’“”–—…•€'): continue
    g = [round(float(a.get('horiz-adv-x', 378)) / 8)]
    for sub in a.get('d', '').split('M')[1:]:
        p = [round(float(v) / 8) for v in re.findall(r'-?[\d.]+(?:e-?\d+)?', sub)]; q = p[:2]
        for i in range(2, len(p), 2):
            if p[i:i + 2] != q[-2:]: q += p[i:i + 2]
        g.append(q)
    out[u] = g
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../src/shops/post/pen.json'); json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); print(len(out) - 1, 'glyphs', os.path.getsize(p), 'bytes')
