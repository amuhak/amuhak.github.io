"""Pictures for the other machines' screens: eight games that do not exist, drawn at 384 x 512.  python scene/art/games.py -> scene/art/game0..7.png"""
import os, math, random; from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
D = os.path.dirname(os.path.abspath(__file__)); W, H = 384, 512; J = lambda s: ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', s); L = lambda s: ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', s)
def sky(stops):
    im = Image.new('RGB', (1, H)); p = im.load()
    for y in range(H):
        t = y / (H - 1); a = max(q for q in stops if q[0] <= t); b = min([q for q in stops if q[0] >= t] or [a]); k = 0 if a == b else (t - a[0]) / (b[0] - a[0]); p[0, y] = tuple(int(a[1][i] + (b[1][i] - a[1][i]) * k) for i in range(3))
    return im.resize((W, H))
def hud(d, a, b, c=(255, 255, 255)): d.text((14, 10), a, font=L(22), fill=c); d.text((W - 14, 10), b, font=L(22), fill=c, anchor='ra')
def title(d, t, y, s, c, o=(0, 0, 0)): d.text((W / 2, y), t, font=J(s), fill=c, anchor='mm', stroke_width=5, stroke_fill=o)
def finish(im, i):
    g = im.filter(ImageFilter.GaussianBlur(9)); im = ImageChops.screen(im, g.point(lambda v: int(v * .45))); im = im.resize((768, 1024), Image.LANCZOS); d = ImageDraw.Draw(im, 'RGBA'); [d.line((0, y, 768, y), fill=(0, 0, 0, 70), width=1) for y in range(0, 1024, 4)]; im.save(f'{D}/game{i}.png')
r = random.Random(8)
# 0 racing at night
im = sky([(0, (18, 6, 50)), (.42, (150, 30, 110)), (.5, (255, 120, 60)), (.501, (12, 10, 26)), (1, (30, 22, 48))]); d = ImageDraw.Draw(im); d.ellipse((120, 130, 264, 274), fill=(255, 190, 90)); [d.rectangle((120, y, 264, y + 5), fill=(190, 60, 100)) for y in range(200, 256, 12)]; d.rectangle((0, 256, W, H), fill=(14, 12, 30))
for x in range(0, W, 22): h = r.randint(18, 90); d.rectangle((x, 256 - h, x + 20, 256), fill=(16, 10, 34)); [d.rectangle((x + 3 + 6 * a, 256 - h + 6 + 9 * b, x + 5 + 6 * a, 256 - h + 9 + 9 * b), fill=(255, 210, 120)) for a in range(3) for b in range(h // 11) if r.random() < .5]
d.polygon([(178, 256), (206, 256), (420, H), (-36, H)], fill=(38, 36, 50)); [d.polygon([(191 - .5 * w, y), (193 + .5 * w, y), (193 + .7 * w, y + h), (191 - .7 * w, y + h)], fill=(250, 240, 210)) for y, h, w in ((272, 8, 1), (296, 14, 3), (330, 24, 6))]; d.rounded_rectangle((120, 398, 264, 462), 16, fill=(220, 24, 40)); d.rounded_rectangle((142, 372, 242, 412), 14, fill=(60, 16, 40)); [d.rectangle((x, 424, x + 28, 438), fill=(255, 90, 60)) for x in (128, 228)]; hud(d, 'LAP 2/3', '1:07.42'); d.text((W - 14, 470), '214 km/h', font=L(30), fill=(120, 240, 255), anchor='ra'); finish(im, 0)
# 1 shooter
im = sky([(0, (4, 6, 24)), (1, (10, 40, 70))]); d = ImageDraw.Draw(im); [d.point((r.randrange(W), r.randrange(H)), fill=(r.randint(90, 255),) * 3) for _ in range(420)]
for j in range(4):
    for i in range(6): x, y = 48 + i * 52 + (j % 2) * 12, 80 + j * 44; c = ((255, 80, 120), (255, 190, 60), (110, 255, 170), (120, 170, 255))[j]; d.polygon([(x, y), (x + 26, y), (x + 20, y + 14), (x + 13, y + 24), (x + 6, y + 14)], fill=c); d.rectangle((x + 10, y + 5, x + 16, y + 10), fill=(10, 10, 20))
[d.rectangle((x, y, x + 4, y + 22), fill=(140, 255, 255)) for x, y in ((190, 380), (190, 330), (150, 300), (230, 290))]; [d.ellipse((x, y, x + 10, y + 10), fill=(255, 90, 160)) for x, y in ((90, 300), (280, 340), (130, 400), (320, 400), (60, 420))]; d.polygon([(192, 420), (222, 478), (192, 464), (162, 478)], fill=(235, 240, 255)); d.polygon([(192, 476), (200, 500), (184, 500)], fill=(255, 150, 40)); hud(d, '1UP 048 200', 'HI 120 000', (255, 240, 160)); finish(im, 1)
# 2 falling blocks
im = sky([(0, (24, 10, 60)), (1, (70, 16, 90))]); d = ImageDraw.Draw(im); X0, Y0, S = 82, 56, 22; d.rectangle((X0 - 5, Y0 - 5, X0 + 10 * S + 4, Y0 + 20 * S + 4), fill=(8, 6, 20), outline=(255, 220, 140), width=3); P = [(255, 70, 90), (255, 180, 40), (90, 230, 130), (80, 180, 255), (210, 110, 255)]
for y in range(13, 20):
    for x in range(10):
        if r.random() < .82: c = r.choice(P); d.rounded_rectangle((X0 + x * S + 1, Y0 + y * S + 1, X0 + x * S + S - 2, Y0 + y * S + S - 2), 4, fill=c); d.rectangle((X0 + x * S + 4, Y0 + y * S + 4, X0 + x * S + S - 6, Y0 + y * S + 7), fill=tuple(min(255, v + 70) for v in c))
[d.rounded_rectangle((X0 + x * S + 1, Y0 + y * S + 1, X0 + x * S + S - 2, Y0 + y * S + S - 2), 4, fill=P[3]) for x, y in ((4, 5), (5, 5), (5, 6), (5, 7))]; hud(d, 'LINES 41', 'LEVEL 7'); finish(im, 2)
# 3 fishing for koi
im = sky([(0, (4, 40, 60)), (1, (2, 14, 34))]); d = ImageDraw.Draw(im)
for i in range(9): x, y, a = r.randint(40, W - 60), r.randint(90, 440), r.uniform(-.6, .6); c = r.choice(((255, 90, 40), (255, 240, 230), (255, 180, 60))); q = lambda u, v: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a)); d.polygon([q(-34, 0), q(-14, -12), q(12, -12), q(32, 0), q(12, 12), q(-14, 12)], fill=c); d.polygon([q(-30, 0), q(-54, -14), q(-46, 0), q(-54, 14)], fill=c); d.ellipse((*[v - 3 for v in q(20, -4)], *[v + 3 for v in q(20, -4)]), fill=(10, 10, 20))
title(d, '鯉伝', 256, 96, (255, 236, 200), (150, 20, 20)); d.text((W / 2, 340), 'PRESS START', font=L(26), fill=(255, 220, 120), anchor='mm'); hud(d, 'CREDIT 0', '© OBORO', (170, 230, 240)); finish(im, 3)
# 4 duel
im = sky([(0, (40, 12, 30)), (.5, (190, 60, 40)), (.72, (250, 160, 80)), (.721, (40, 22, 22)), (1, (20, 10, 14))]); d = ImageDraw.Draw(im); d.ellipse((132, 110, 252, 230), fill=(255, 232, 190)); d.rectangle((16, 44, 176, 60), fill=(70, 10, 10)); d.rectangle((60, 44, 176, 60), fill=(255, 210, 60)); d.rectangle((208, 44, 368, 60), fill=(70, 10, 10)); d.rectangle((208, 44, 290, 60), fill=(255, 210, 60))
for x, s, c in ((112, 1, (24, 30, 60)), (272, -1, (110, 16, 26))): d.ellipse((x - 16, 236, x + 16, 268), fill=(214, 160, 120)); d.polygon([(x - 26, 268), (x + 26, 268), (x + 20, 350), (x - 20, 350)], fill=c); d.polygon([(x - 20, 350), (x + 20, 350), (x + 40 * s, 440), (x + 14 * s, 440), (x, 376), (x - 30 * s, 440), (x - 52 * s, 440)], fill=c); d.line((x + 10 * s, 290, x + 62 * s, 262), fill=(214, 160, 120), width=13); d.line((x + 56 * s, 268, x + 96 * s, 196), fill=(235, 240, 255), width=5)
hud(d, 'P1', 'P2'); d.text((W / 2, 52), '37', font=L(34), fill=(255, 255, 255), anchor='mm'); finish(im, 4)
# 5 rhythm
im = sky([(0, (6, 4, 20)), (1, (30, 6, 60))]); d = ImageDraw.Draw(im)
for i, c in enumerate(((255, 70, 150), (70, 220, 255), (255, 230, 90), (110, 255, 160))): x0, x1, t0, t1 = 34 + i * 79, 34 + (i + 1) * 79, 152 + i * 20, 152 + (i + 1) * 20; d.polygon([(t0, 60), (t1, 60), (x1, 440), (x0, 440)], fill=tuple(v // 9 for v in c), outline=tuple(v // 2 for v in c)); [d.rounded_rectangle((t0 + (x0 - t0) * k + 3, 60 + 380 * k - 7, t1 + (x1 - t1) * k - 3, 60 + 380 * k + 7), 5, fill=c) for k in sorted(r.random() ** .7 for _ in range(4))]
d.rectangle((26, 436, 358, 446), fill=(255, 255, 255)); d.text((W / 2, 250), '128', font=L(92), fill=(255, 255, 255), anchor='mm', stroke_width=4, stroke_fill=(120, 20, 110)); d.text((W / 2, 308), 'COMBO', font=L(26), fill=(255, 220, 240), anchor='mm'); hud(d, 'STAGE 2', '812 440'); finish(im, 5)
# 6 platformer
im = sky([(0, (90, 190, 250)), (.7, (190, 235, 250)), (1, (150, 220, 200))]); d = ImageDraw.Draw(im); [d.ellipse((x + a, y + b, x + a + 54, y + b + 34), fill=(255, 255, 255)) for x, y in ((40, 110), (230, 80), (150, 180)) for a, b in ((0, 0), (26, -12), (52, 0))]
for x0, x1, y in ((0, 130, 420), (180, 384, 440), (60, 170, 320), (230, 340, 260)): d.rectangle((x0, y, x1, y + (92 if y > 400 else 22)), fill=(150, 90, 50)); d.rectangle((x0, y, x1, y + 10), fill=(70, 190, 80))
[d.ellipse((x, y, x + 18, y + 22), fill=(255, 205, 40), outline=(200, 130, 10), width=3) for x, y in ((90, 286), (120, 286), (260, 226), (290, 226), (320, 226))]; d.rounded_rectangle((96, 378, 124, 420), 8, fill=(240, 60, 70)); d.ellipse((94, 356, 126, 388), fill=(255, 214, 170)); hud(d, 'x 23', 'WORLD 3', (30, 40, 80)); finish(im, 6)
# 7 title card
im = sky([(0, (8, 8, 20)), (.6, (20, 60, 90)), (1, (4, 10, 24))]); d = ImageDraw.Draw(im); d.ellipse((92, 120, 292, 320), fill=(240, 236, 214)); [d.polygon([(x, 420), (x + 34, 420 - h), (x + 68, 420)], fill=(8, 16, 34)) for x, h in ((0, 120), (60, 80), (130, 150), (210, 96), (280, 130), (330, 70))]; d.rectangle((0, 418, W, H), fill=(6, 12, 26)); title(d, '夜霧', 250, 104, (230, 40, 60), (12, 10, 26)); d.text((W / 2, 452), 'INSERT COIN', font=L(28), fill=(255, 214, 130), anchor='mm'); hud(d, 'NIGHT FOG', 'CREDIT 0', (190, 220, 240)); finish(im, 7)
s = Image.new('RGB', (4 * 192, 512)); [s.paste(Image.open(f'{D}/game{i}.png').resize((192, 256)), (i % 4 * 192, i // 4 * 256)) for i in range(8)]; s.save(f'{D}/../../.work/out/games.png')
