"""Draw the road's painted speed limit -> scene/mark40.png (stretched along the road, as road paint is).   python scene/marks.py"""
from PIL import Image, ImageDraw, ImageFont
import os
im = Image.new('L', (900, 760), 0); d = ImageDraw.Draw(im); f = ImageFont.truetype('C:/Windows/Fonts/bahnschrift.ttf', 900); f.set_variation_by_name('Bold Condensed'); b = d.textbbox((0, 0), '40', font=f); w, h = b[2] - b[0], b[3] - b[1]
t = Image.new('L', (w, h), 0); ImageDraw.Draw(t).text((-b[0], -b[1]), '40', font=f, fill=255); t.resize((960, 1960), Image.LANCZOS).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'mark40.png'), optimize=True)
