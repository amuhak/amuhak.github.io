"""A blank job form and a folder label for the job office.  python scene/art/form.py -> scene/art/form.png"""
import os; from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); G = lambda s: ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', s); W, H = 840, 1188; c = (44, 90, 75); im = Image.new('RGB', (W, H), (236, 233, 220)); d = ImageDraw.Draw(im)
d.text((W / 2, 74), '求 人 申 込 書', font=G(54), fill=c, anchor='mm'); y = 130
for i, (t, h) in enumerate((('会社名', 84), ('所在地', 84), ('電話', 64), ('職種', 110), ('仕事の内容', 250), ('勤務時間', 84), ('給与', 84), ('必要な技能', 160))): d.rectangle((50, y, W - 50, y + h), outline=c, width=3); d.rectangle((50, y, 230, y + h), outline=c, width=3, fill=(214, 220, 206)); d.text((140, y + h / 2), t, font=G(28), fill=c, anchor='mm'); [d.line((250, q, W - 70, q), fill=(170, 190, 180), width=2) for q in range(int(y + 42), int(y + h - 8), 40)]; y += h
d.ellipse((W - 210, y + 14, W - 100, y + 124), outline=(190, 40, 34), width=6); d.text((W - 155, y + 69), '受付', font=G(40), fill=(190, 40, 34), anchor='mm'); d.text((60, y + 60), '朧 求人情報', font=G(30), fill=c, anchor='lm'); im.save(f'{D}/form.png', optimize=True)
