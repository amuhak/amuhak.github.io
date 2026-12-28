"""The timetable by the chalkboard.  python scene/art/school.py -> scene/art/timetable.png"""
import os; from PIL import Image, ImageDraw, ImageFont
D = os.path.dirname(os.path.abspath(__file__)); G = lambda s: ImageFont.truetype('C:/Windows/Fonts/YuGothB.ttc', s); W, H = 760, 1040; im = Image.new('RGB', (W, H), (238, 236, 226)); d = ImageDraw.Draw(im); c = (34, 44, 60)
d.text((W / 2, 70), '時 間 割', font=G(60), fill=c, anchor='mm'); T = ['数学 国語 英語 数学 理科', '英語 数学 理科 社会 数学', '理科 体育 数学 英語 国語', '国語 音楽 社会 数学 英語', '社会 理科 美術 国語 体育', '数学 英語 美術 総合 社会']; x0, y0, w, h = 40, 130, 80, 130
for i, t in enumerate('月火水木金'): x = x0 + w + i * 120; d.rectangle((x, y0, x + 120, y0 + 70), outline=c, width=3, fill=(200, 212, 204)); d.text((x + 60, y0 + 35), t, font=G(36), fill=c, anchor='mm')
for j, row in enumerate(T):
    y = y0 + 70 + j * h; d.rectangle((x0, y, x0 + w, y + h), outline=c, width=3, fill=(200, 212, 204)); d.text((x0 + w / 2, y + h / 2), str(j + 1), font=G(40), fill=c, anchor='mm')
    for i, t in enumerate(row.split()): x = x0 + w + i * 120; d.rectangle((x, y, x + 120, y + h), outline=c, width=2, fill=(250, 224, 150) if t == '数学' else (238, 236, 226)); d.text((x + 60, y + h / 2), t, font=G(36), fill=c, anchor='mm')
im.save(f'{D}/timetable.png', optimize=True)
