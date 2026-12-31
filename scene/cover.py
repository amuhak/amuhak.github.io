"""Draw the relief of the city's manhole cover -> scene/cover.png (white = 4.5 mm high, 1 px = .31 mm).   python scene/cover.py
A sewer cover (おすい, no holes) for a road wide enough for lorries: T-25 by JIS A 5506, D400 by EN 124. In the middle the city's mark, a moon behind mist."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, os
S = 2; N = 2048 * S; C = N / 2; im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); F = lambda z, p='C:/Windows/Fonts/bahnschrift.ttf': ImageFont.truetype(p, int(z * S)); JP = 'C:/Windows/Fonts/YuGothB.ttc'
def ring(r0, r1, v): d.ellipse((C - r1 * S, C - r1 * S, C + r1 * S, C + r1 * S), fill=v); d.ellipse((C - r0 * S, C - r0 * S, C + r0 * S, C + r0 * S), fill=0)
def text(s, x, y, f, bold=0): d.text((C + x * S, C + y * S), s, font=f, fill=255, anchor='mm', stroke_width=bold * S, stroke_fill=255)
ring(965, 1010, 255); PLATES = (-690, 125, 330), (705, 150, 330)      # y, half height, half width kept free for lettering
for k in range(4):      # grip: rings of raised blocks, staggered
    r0, r1 = 455 + k * 125, 455 + k * 125 + 92; n = 22 + 6 * k
    for i in range(n):
        a, w = 2 * math.pi * (i + .5 * (k % 2)) / n, math.pi / n * .74; m = (r0 + r1) / 2; hit = any(abs(m * math.sin(a) - y) < h + 40 and abs(m * math.cos(a)) < w_ + 40 for y, h, w_ in PLATES)
        if not hit: d.polygon([(C + r * S * math.cos(a + t * w), C + r * S * math.sin(a + t * w)) for r, q in ((r0, 1), (r1, -1)) for t in (-q, -q / 2, 0, q / 2, q)], fill=235)
text('T-25', 0, -690, F(300), 5); text('D400', 0, 655, F(250), 5); text('EN 124', 0, 802, F(84), 2)
ring(395, 425, 255); d.ellipse((C - 215 * S, C - 300 * S, C + 215 * S, C + 130 * S), fill=255)
for y, x0, x1 in ((-90, -300, 120), (-15, -120, 310), (60, -330, 190)): d.rounded_rectangle((C + x0 * S, C + (y - 17) * S, C + x1 * S, C + (y + 17) * S), 17 * S, fill=0); d.rounded_rectangle((C + (x0 + 14) * S, C + (y - 7) * S, C + (x1 - 14) * S, C + (y + 7) * S), 7 * S, fill=200)
text('おすい', 0, 240, F(170, JP), 3)
im.resize((2048, 2048), Image.LANCZOS).filter(ImageFilter.GaussianBlur(2.2)).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cover.png'), optimize=True)
