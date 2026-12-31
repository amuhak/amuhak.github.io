"""Two small pictures for the street: the arcade's word game, and the class behind the school's blind."""
import random, math; from PIL import Image, ImageDraw, ImageFont, ImageFilter
F = lambda s: ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf', s)
# ---- the word game: four guesses, the last one right
w, h = 480, 664; im = Image.new('RGB', (w, h), (9, 10, 12)); d = ImageDraw.Draw(im); C = {'g': (52, 150, 64), 'y': (196, 158, 38), '.': (52, 54, 58)}; s, q = 76, 8; x0 = (w - 5 * s - 4 * q) // 2; y0 = 84
d.text((w // 2, 42), 'KOTODAMA', font=F(34), fill=(200, 196, 180), anchor='mm')
for r, (t, c) in enumerate((('CRANE', '...y.'), ('POINT', '..yyg'), ('LIGHT', '.gggg'), ('NIGHT', 'ggggg'), ('', ''), ('', ''))):
    for i in range(5):
        x, y = x0 + i * (s + q), y0 + r * (s + q); B = (x, y, x + s, y + s)
        if t: d.rectangle(B, fill=C[c[i]]); d.text((x + s // 2, y + s // 2), t[i], font=F(48), fill=(236, 236, 230), anchor='mm')
        else: d.rectangle(B, outline=(48, 50, 54), width=4)
im.save('scene/art/words.png')
# ---- the blind: a lamp behind cream cloth, and the shadows of an evening class
w, h = 1500, 660; k = Image.new('L', (w, h), 0); d = ImageDraw.Draw(k); r = random.Random(8)
def pupil(x, y, s, turn, hair):
    d.ellipse((x - 46 * s + turn, y - 58 * s, x + 46 * s + turn, y + 58 * s), fill=255); d.rounded_rectangle((x - 20 * s, y + 30 * s, x + 20 * s, y + 100 * s), 8, fill=255); d.rounded_rectangle((x - 108 * s, y + 80 * s, x + 108 * s, h + 90), int(64 * s), fill=255)
    if hair == 1: d.pieslice((x - 58 * s + turn, y - 70 * s, x + 58 * s + turn, y + 66 * s), 180, 360, fill=255); d.rectangle((x - 57 * s + turn, y - 4 * s, x - 34 * s + turn, y + 62 * s), fill=255); d.rectangle((x + 34 * s + turn, y - 4 * s, x + 57 * s + turn, y + 62 * s), fill=255)
    if hair == 2: d.ellipse((x - 22 * s + turn, y - 88 * s, x + 26 * s + turn, y - 44 * s), fill=255)
for x, y, s, t, c in ((250, 420, 1.0, 6, 1), (555, 440, .94, -8, 0), (850, 405, 1.02, 10, 2)): pupil(x, y, s, t, c)
# the teacher, standing, one arm up to the board
x, y, s = 1265, 205, 1.05; d.ellipse((x - 44, y - 56, x + 44, y + 58), fill=255); d.rectangle((x - 18, y + 40, x + 18, y + 90), fill=255); d.rounded_rectangle((x - 92, y + 78, x + 92, h + 60), 54, fill=255); d.line((x - 70, y + 120, x - 165, y + 40), fill=255, width=40); d.line((x - 165, y + 40, x - 235, y - 65), fill=255, width=30); d.ellipse((x - 256, y - 92, x - 216, y - 48), fill=255); d.line((x - 236, y - 74, x - 330, y - 128), fill=255, width=7)
k = k.filter(ImageFilter.GaussianBlur(9)); far = Image.new('L', (w, h), 0); e = ImageDraw.Draw(far); e.rectangle((60, 70, 1020, 300), fill=110); e.rectangle((60, 300, 1020, 322), fill=170); far = far.filter(ImageFilter.GaussianBlur(16))      # the edge of the blackboard, further from the cloth
o = Image.new('RGB', (w, h)); P = o.load(); K, Q = k.load(), far.load()
for Y in range(h):
    for X in range(w):
        g = .52 + .48 * math.exp(-(((X - 620) / 620) ** 2 + ((Y - 90) / 420) ** 2)) + .20 * math.exp(-(((X - 1300) / 260) ** 2 + ((Y - 120) / 300) ** 2)); g *= 1 - .86 * K[X, Y] / 255; g *= 1 - .42 * Q[X, Y] / 255 * (1 - K[X, Y] / 255); g *= 1 + .035 * math.sin(X * .021 + 1.3 * math.sin(X * .006)) + .012 * math.sin(X * 1.9) * math.sin(Y * 1.7); g = max(0, min(1, g * .84)); P[X, Y] = tuple(int(255 * c * g ** e_) for c, e_ in ((1.0, .80), (.80, 1.0), (.52, 1.25)))
o.save('scene/art/blind.png', optimize=True)
