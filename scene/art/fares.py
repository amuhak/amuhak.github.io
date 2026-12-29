"""The fare board over the ticket machines: the loop with its stops, all invented, and what a ticket from Oboro costs.  python scene/art/fares.py -> scene/art/fares.png"""
import os, math; from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); S = 2; W, H = 1100 * S, 720 * S; G = lambda s, b=True: ImageFont.truetype(f'C:/Windows/Fonts/YuGoth{"B" if b else "M"}.ttc', int(s * S)); im = Image.new('RGB', (W, H), (232, 234, 226)); d = ImageDraw.Draw(im); K, T, R, A = (28, 34, 38), (10, 104, 92), (196, 44, 30), (214, 138, 20)
STOPS = [('朧', 'Oboro'), ('灯町', 'Tomoshimachi'), ('雨宿', 'Amayado'), ('月見橋', 'Tsukimibashi'), ('硯川', 'Suzurigawa'), ('鈴音', 'Suzune'), ('霧ヶ台', 'Kirigadai'), ('傘松', 'Kasamatsu'), ('風待', 'Kazemachi'), ('石畳', 'Ishidatami'), ('宵坂', 'Yoizaka'), ('星ヶ原', 'Hoshigahara')]
FARE = (0, 150, 180, 210, 240, 280, 320); t = lambda p, s, f, c=K, a='mm': d.text((p[0] * S, p[1] * S), s, font=f, fill=c, anchor=a)
d.rectangle((0, 0, W, 78 * S), fill=T); t((28, 40), 'きっぷ運賃表', G(40), (244, 244, 236), 'lm'); t((330, 42), 'Fares', G(28, False), (206, 228, 220), 'lm'); t((1072, 42), '環状線  Loop Line', G(26), (244, 244, 236), 'rm')
cx, cy, rx, ry, n = 550, 392, 378, 176, len(STOPS); P = [(cx + rx * math.copysign(abs(math.sin(a)) ** .72, math.sin(a)), cy + ry * math.copysign(abs(math.cos(a)) ** .72, math.cos(a))) for a in (math.tau * i / n for i in range(n))]      # Oboro at the bottom, trains run counterclockwise
Q = [((cx + rx * math.copysign(abs(math.sin(a)) ** .72, math.sin(a))) * S, (cy + ry * math.copysign(abs(math.cos(a)) ** .72, math.cos(a))) * S) for a in (math.tau * i / 6000 for i in range(6001))]; [d.ellipse((x - 7.5 * S, y - 7.5 * S, x + 7.5 * S, y + 7.5 * S), fill=T) for x, y in Q]
for i, ((x, y), (jp, en)) in enumerate(zip(P, STOPS)):
    k = min(i, n - i); r = 15 if i else 21; d.ellipse(((x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S), fill=(250, 250, 246) if i else R, outline=K if i else (250, 250, 246), width=4 * S)
    out = (x - cx) / rx; up = y < cy - 20
    if abs(out) > .93: q = (x + 30 * out, y); a = 'l' if out > 0 else 'r'; t((q[0], y - 20), jp, G(27), K, a + 'm'); t((q[0], y + 3), en, G(12.5, False), (90, 98, 100), a + 'm'); t((q[0], y + 31), str(FARE[k]), G(32), R, a + 'm')
    elif i: s = -1 if up else 1; x += 26 * out if abs(out) > .8 else 0; y -= 8 if up else 0; t((x, y + s * 40 - (9 if up else 0)), jp, G(27), K); t((x, y + s * 40 + (14 if up else 22)), en, G(12.5, False), (90, 98, 100)); t((x, y + s * 82 + (-3 if up else 10)), str(FARE[k]), G(32), R)
    else: t((x, y + 43), jp, G(32), R); d.rounded_rectangle(((x - 36) * S, (y + 64) * S, (x + 36) * S, (y + 90) * S), 5 * S, fill=R); t((x, y + 77), '当駅', G(17), (250, 250, 246))
t((cx, cy - 26), '大人 おひとり 円', G(24)); t((cx, cy + 10), 'one way, adult, in yen', G(17, False), (90, 98, 100)); t((cx, cy + 44), 'こどもは半額  Children half fare', G(17, False), (90, 98, 100))
im.resize((W * 3 // 4, H * 3 // 4), Image.LANCZOS).save(f'{D}/fares.png', optimize=True)
