"""Labels, price strips and the front picture of the station's drinks machine. Every brand is made up.  python scene/art/drinks.py -> scene/art/{drinks,prices,vendart}.png"""
import os, math, random; from PIL import Image, ImageDraw, ImageFont, ImageFilter
D = os.path.dirname(os.path.abspath(__file__)); f = lambda n: lambda s: ImageFont.truetype(f'C:/Windows/Fonts/{n}', s); G, S, L = f('YuGothB.ttc'), f('YuGothB.ttc'), f('bahnschrift.ttf'); r = random.Random(4)
W, H = 768, 480      # one label, once round the can; its front is the middle
def grad(a, b, w=W, h=H): im = Image.new('RGB', (1, 64)); [im.putpixel((0, y), tuple(int(p + (q - p) * y / 63) for p, q in zip(a, b))) for y in range(64)]; return im.resize((w, h), Image.BICUBIC)
def vert(d, t, x, y, s, c, F=S, lead=1.04): [d.text((x, y + i * s * lead), ch, font=F(s), fill=c, anchor='mm') for i, ch in enumerate(t)]
def small(d, c):      # what is printed on the back
    for x0 in (26, W - 176):
        [d.rectangle((x0, 90 + i * 17, x0 + r.randint(80, 148), 96 + i * 17), fill=c) for i in range(11)]; x = x0
        while x < x0 + 120: w = r.choice((2, 3, 5)); d.rectangle((x, 310, x + w, 374), fill=c); x += w + r.choice((2, 3, 5))
def tea(a, b, name, sub, ink, leaf):
    im = grad(a, b); d = ImageDraw.Draw(im, 'RGBA'); small(d, ink + (120,))
    for i in range(16): x, y, q, k = r.randint(180, 590), r.randint(20, 470), r.uniform(0, 6.3), r.randint(28, 62); u, v = math.cos(q) * k, math.sin(q) * k; d.polygon([(x - u, y - v), (x - v * .3, y + u * .3), (x + u, y + v), (x + v * .3, y - u * .3)], fill=leaf + (120,)); d.line((x - u, y - v, x + u, y + v), fill=(255, 255, 255, 60), width=2)
    d.rounded_rectangle((W / 2 - 78, 34, W / 2 + 78, 432), 14, fill=(250, 246, 230, 245)); vert(d, name, W / 2, 218 - (len(name) - 1) * (62 if len(name) < 4 else 45), 118 if len(name) < 4 else 92, ink, lead=1.06 if len(name) < 4 else .98); d.text((W / 2, 412), sub, font=L(24), fill=ink, anchor='mm'); return im
def fizz(a, b, name, sub, c):
    im = grad(a, b); d = ImageDraw.Draw(im, 'RGBA'); small(d, (255, 255, 255, 120))
    for _ in range(90): x, y, q = r.randint(160, 610), r.randint(0, H), r.choice((5, 8, 12, 20, 30)); d.ellipse((x - q, y - q, x + q, y + q), outline=(255, 255, 255, 120), width=3, fill=(255, 255, 255, 30))
    d.polygon([(210, 316), (560, 199), (560, 333), (210, 450)], fill=c); t = Image.new('RGBA', (440, 170)); q = ImageDraw.Draw(t); z = min(104, int(300 / len(name))); q.text((220, 80), name, font=G(z), fill='white', anchor='mm', stroke_width=5, stroke_fill=b); t = t.rotate(18, Image.BICUBIC, True); im.paste(t, (W // 2 - t.width // 2, 320 - t.height // 2), t); d.text((W / 2, 90), sub, font=L(52), fill='white', anchor='mm'); return im
def coffee(a, b, name, sub, gold):
    im = grad(a, b); d = ImageDraw.Draw(im, 'RGBA'); small(d, gold + (130,)); d.rectangle((0, 24, W, 32), fill=gold); d.rectangle((0, H - 32, W, H - 24), fill=gold); d.ellipse((W / 2 - 128, 62, W / 2 + 128, 318), outline=gold, width=7); d.ellipse((W / 2 - 112, 78, W / 2 + 112, 302), outline=gold, width=2)
    for q in (-1, 0, 1): d.line([(W / 2 + q * 34 + 9 * math.sin(i / 3), 160 - i * 3) for i in range(20)], fill=gold, width=6)
    d.pieslice((W / 2 - 70, 120, W / 2 + 70, 260), 0, 180, fill=gold); d.arc((W / 2 + 50, 186, W / 2 + 98, 234), -90, 100, fill=gold, width=9); z = min(100, int(330 / len(name))); d.text((W / 2, 372), name, font=S(z), fill=gold, anchor='mm'); d.text((W / 2, 274), sub, font=L(24), fill=gold, anchor='mm'); return im
def fruit(a, b, name, sub, c, leafc=(70, 140, 60)):
    im = grad(a, b); d = ImageDraw.Draw(im, 'RGBA'); small(d, (60, 40, 30, 110))
    if sub == 'CORN SOUP': [d.ellipse((W / 2 + x * 26 - 13, 346 + y * 24 - 12, W / 2 + x * 26 + 13, 346 + y * 24 + 12), fill=(255, 214, 60), outline=(206, 140, 10), width=2) for y in range(-4, 5) for x in range(-5, 6) if (x / 5.4) ** 2 + (y / 4.4) ** 2 < 1]
    else:
        for x, y, q in ((W / 2 - 74, 330, 84), (W / 2 + 84, 312, 92), (W / 2 + 4, 384, 88)):
            d.ellipse((x - q, y - q, x + q, y + q), fill=c); d.ellipse((x - q * .6, y - q * .7, x - q * .1, y - q * .25), fill=(255, 255, 255, 90)); d.polygon([(x, y - q), (x + 44, y - q - 34), (x + 62, y - q + 2)], fill=leafc)
    z = min(112, int(290 / len(name))); d.text((W / 2, 122), name, font=G(z), fill='white', anchor='mm', stroke_width=7, stroke_fill=tuple(int(v * .6) for v in c)); d.text((W / 2, 214), sub, font=L(28), fill=(60, 40, 30), anchor='mm'); return im
def water():
    im = grad((225, 240, 248), (120, 180, 215)); d = ImageDraw.Draw(im, 'RGBA'); small(d, (40, 80, 120, 110)); d.ellipse((W / 2 - 92, 40, W / 2 + 92, 224), fill=(255, 250, 225)); [d.polygon([(100 + k * 60, 480)] + [(100 + k * 60 + x, 300 + k * 44 + 46 * math.sin(x / 74 + k * 2)) for x in range(0, 560, 12)] + [(700, 480)], fill=(70 - k * 14, 130 - k * 26, 175 - k * 26, 210)) for k in range(3)]; vert(d, '月の水', W / 2, 160, 96, (24, 60, 104)); return im
labels = [tea((36, 110, 58), (14, 66, 38), '朧茶', 'GREEN TEA', (18, 74, 42), (130, 190, 90)), water(), tea((176, 104, 44), (112, 56, 20), 'ほうじ茶', 'ROASTED TEA', (110, 50, 16), (220, 160, 90)), fizz((70, 180, 230), (16, 80, 170), '霞ソーダ', 'KASUMI', (20, 60, 150)), fizz((70, 200, 120), (10, 120, 70), 'メロン', 'SODA', (8, 90, 54)), fruit((255, 240, 190), (250, 205, 90), 'みかん', 'MANDARIN', (240, 130, 20)),
    coffee((34, 24, 20), (12, 8, 8), '黒', 'BLACK COFFEE', (214, 170, 90)), coffee((150, 24, 20), (92, 10, 12), '夜珈琲', 'NIGHT COFFEE', (240, 208, 140)), coffee((228, 212, 180), (196, 168, 122), 'カフェオレ', 'CAFE AU LAIT', (92, 48, 22)), coffee((22, 52, 92), (8, 24, 52), '微糖', 'LOW SUGAR', (222, 196, 130)), fruit((255, 232, 226), (248, 180, 176), 'もも', 'PEACH', (238, 128, 126)), fruit((255, 246, 200), (246, 214, 80), 'コーン', 'CORN SOUP', (236, 180, 30)),
    fruit((236, 222, 246), (172, 130, 206), 'ぶどう', 'GRAPE', (98, 50, 140)), tea((232, 206, 150), (196, 150, 80), '麦茶', 'BARLEY TEA', (120, 66, 20), (236, 200, 120)), fizz((250, 110, 90), (190, 24, 36), '朧コーラ', 'OBORO', (120, 10, 24)), fruit((255, 250, 214), (238, 232, 110), 'ゆず', 'YUZU', (232, 200, 40)), coffee((96, 34, 40), (56, 14, 24), 'おしるこ', 'RED BEAN SOUP', (244, 214, 170)), tea((120, 60, 34), (70, 28, 16), '紅茶', 'BLACK TEA', (110, 36, 16), (190, 110, 60))]
A = Image.new('RGB', (W * 6, H * 3)); [A.paste(im, (W * (i % 6), H * (i // 6))) for i, im in enumerate(labels)]; A.save(f'{D}/drinks.png', optimize=True)
# price strips: three rows of nine; cold is blue, warm is red
cw, ch = 256, 150; P = Image.new('RGB', (cw * 9, ch * 3), (238, 236, 226)); d = ImageDraw.Draw(P); hot = lambda i, j: (j == 1 and i > 5) or (j == 2 and i > 2)
for j in range(3):
    for i in range(9): x, y, c = i * cw, j * ch, (206, 44, 34) if hot(i, j) else (28, 96, 184); d.rectangle((x + 6, y + 5, x + cw - 6, y + 62), fill=c); d.text((x + cw / 2, y + 34), 'あったか～い' if hot(i, j) else 'つめた～い', font=G(38), fill='white', anchor='mm'); d.text((x + 62, y + 106), (160, 110, 160, 140, 140, 140, 130, 150, 130)[i].__str__() if j < 2 else (130, 130, 140, 120, 130, 120, 130, 140, 120)[i].__str__(), font=L(62), fill=(30, 28, 26), anchor='mm'); d.text((x + 122, y + 112), '円', font=G(28), fill=(30, 28, 26), anchor='mm'); d.line((x, y, x, y + ch), fill=(150, 146, 136), width=3)
P.save(f'{D}/prices.png', optimize=True)
# the picture on the lower door: mist, a moon, and somebody's last can of the night
w, h = 1280, 660; im = grad((8, 38, 50), (30, 104, 104), w, h); m = Image.new('RGB', (w, h)); q = ImageDraw.Draw(m); q.ellipse((790, 70, 1130, 410), fill=(236, 220, 170)); g = m.filter(ImageFilter.GaussianBlur(50)); from PIL import ImageChops
im = ImageChops.screen(ImageChops.screen(im, g), m)
for k in range(5):
    lay = Image.new('L', (w, h)); q = ImageDraw.Draw(lay); q.polygon([(0, h)] + [(x, 330 + k * 66 + (58 - k * 6) * math.sin(x / (190 - k * 18) + k * 1.9) + 18 * math.sin(x / 61 + k)) for x in range(0, w + 10, 10)] + [(w, h)], fill=255); c = tuple(int(a + (b - a) * k / 4) for a, b in zip((70, 136, 132), (5, 30, 38))); im.paste(Image.new('RGB', (w, h), c), (0, 0), lay)
    fog = Image.new('L', (w, h)); q = ImageDraw.Draw(fog); q.rectangle((0, 400 + k * 60, w, 424 + k * 60), fill=70); im.paste(Image.new('RGB', (w, h), (180, 214, 204)), (0, 0), fog.filter(ImageFilter.GaussianBlur(26)))
d = ImageDraw.Draw(im); d.text((70, 60), '夜のおともに', font=S(104), fill=(246, 238, 214)); d.text((76, 196), 'OBORO DRINKS', font=L(44), fill=(246, 238, 214)); im.save(f'{D}/vendart.png', optimize=True)
