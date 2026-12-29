"""A sheet of stamps.  python scene/art/post.py -> scene/art/stamps.png"""
import os, math, random; from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); G = lambda s: ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', s); S = 2; W, H = 500 * S, 660 * S; im = Image.new('RGB', (W, H), (240, 234, 218)); d = ImageDraw.Draw(im); nx, ny = 4, 5; w, h = 112 * S, 122 * S; ox, oy = (W - nx * w) // 2, (H - ny * h) // 2; C = [(44, 92, 74), (164, 52, 38), (38, 66, 110), (176, 122, 40)]
for j in range(ny):
    for i in range(nx):
        x, y, c = ox + i * w, oy + j * h, C[(i + j) % 4]; m = 9 * S; d.rectangle((x + m, y + m, x + w - m, y + h - m), fill=c); a, b = x + w / 2, y + h * .46; P = (226, 214, 180)
        if (i + j) % 4 == 0:
            for q, t in ((-14, 5), (8, 7), (24, 4)): d.rectangle((a + q * S, y + m + 4 * S, a + (q + t) * S, y + h - m - 20 * S), fill=P); [d.rectangle((a + q * S - S, y + (30 + z * 22) * S, a + (q + t + 1) * S, y + (31.5 + z * 22) * S), fill=c) for z in range(3)]
        elif (i + j) % 4 == 1: d.ellipse((a - 26 * S, b - 26 * S, a + 26 * S, b + 26 * S), fill=P); d.ellipse((a - 14 * S, b - 30 * S, a + 34 * S, b + 18 * S), fill=c)
        elif (i + j) % 4 == 2:
            for q in range(4): yy = b - 14 * S + q * 12 * S; d.line([(x + m + 4 * S + t * S, yy + math.sin(t / 7) * 4 * S) for t in range(0, 84)], fill=P, width=3 * S)
        else: d.polygon([(a - 32 * S, b + 24 * S), (a, b - 26 * S), (a + 32 * S, b + 24 * S)], fill=P); d.polygon([(a - 11 * S, b - 8 * S), (a, b - 26 * S), (a + 11 * S, b - 8 * S), (a + 4 * S, b - 4 * S), (a - 3 * S, b - 9 * S)], fill=(250, 248, 240))
        d.text((x + m + 5 * S, y + h - m - 5 * S), ('110', '85')[(i + j) % 2], font=G(15 * S), fill=P, anchor='ls'); d.text((x + w - m - 5 * S, y + h - m - 5 * S), '朧郵便', font=G(11 * S), fill=P, anchor='rs')
for i in range(nx + 1): [d.ellipse((ox + i * w - 2 * S, oy + t * S - 2 * S, ox + i * w + 2 * S, oy + t * S + 2 * S), fill=(120, 110, 90)) for t in range(0, ny * 122 + 1, 7)]
for j in range(ny + 1): [d.ellipse((ox + t * S - 2 * S, oy + j * h - 2 * S, ox + t * S + 2 * S, oy + j * h + 2 * S), fill=(120, 110, 90)) for t in range(0, nx * 112 + 1, 7)]
im.save(f'{D}/stamps.png', optimize=True)
