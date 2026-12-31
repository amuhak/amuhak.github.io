"""Where every sign stands. Plain data, shared by the scene and the packer."""
# key: side (+1 = left of the picture), distance down the street, facade |lat|, metres out from/to, z from/to, words, style, color, latin, latin color
LAND = {
    'post':     (1, -34.5, 16.8, .5, 2.9, 5.2, 12.4, '郵便局', 'neon', 'red', 'SEALED POST', 'amber'),
    'arcade':   (-1, -36.5, 16.9, .9, 3.0, 5.7, 14.5, 'ゲームセンター', 'neon', 'mag', 'ARCADE', 'cool'),
    'station':  (1, -47.5, 17.5, .75, 3.6, 5.6, 16.0, '環状線', 'neon', 'cyan', 'LOOP LINE', 'cool'),
    'workshop': (-1, -52, 17.4, .3, 3.3, 6.0, 16.6, '電脳工房', 'box', 'warm', 'BACKPROP', 'ink'),
    'school':   (1, -64, 16.8, .95, 3.3, 6.1, 17.0, '夜間学校', 'neon', 'teal', 'NIGHT SCHOOL', 'cool'),
    'jobs':     (-1, -72, 16.4, .2, 2.9, 5.4, 17.0, '求人情報', 'box', 'amber', 'HELP WANTED', 'ink'),
}
PORT = {      # stacked up both walls, nearest highest, all inside the narrow frame
    'post':     (1, -49, 16.8, 1.2, 4.9, 26, 38, '郵便局', 'neon', 'red', 'SEALED POST', 'amber'),
    'arcade':   (-1, -47, 16.9, 1.2, 4.4, 20, 35.5, 'ゲームセンター', 'neon', 'mag', 'ARCADE', 'cool'),
    'station':  (1, -56, 17.5, 1.0, 4.4, 12.6, 24.4, '環状線', 'neon', 'cyan', 'LOOP LINE', 'cool'),
    'workshop': (-1, -59, 17.4, 1.2, 4.6, 11.1, 22, '電脳工房', 'box', 'warm', 'BACKPROP', 'ink'),
    'school':   (1, -74, 16.8, .6, 4.2, 13.1, 25, '夜間学校', 'neon', 'teal', 'NIGHT SCHOOL', 'cool'),
    'jobs':     (-1, -86, 16.4, .6, 6.0, 15.2, 33, '求人情報', 'box', 'amber', 'HELP WANTED', 'ink'),
}
LINKS = {     # small signs over the shop fronts, 3 m out so that they read from the opening view: side, from, to, facade |lat|, z from/to, words, style, color
    'raytracing':  (1, -39.1, -33.1, 17.5, 4.0, 5.1, '霞光学 KASUMI OPTICS', 'box', 'cool'),
    'onebrc':      (1, -45.3, -39.3, 17.5, 4.25, 5.45, '十億行 1BRC', 'box', 'teal'),
    'ghostwriter': (-1, -48.0, -42.8, 17.6, 4.3, 5.25, '代筆屋 GHOSTWRITER', 'neon', 'amber'),      # upstairs from the bookshop
    'bridge':      (-1, -34.5, -28.5, 16.8, 4.2, 5.4, '橋 ONE-SUIT', 'neon', 'cyan'),
}
HANG = {'raytracing': (-12.9, -7.7), 'onebrc': (-7.3, -4.1), 'ghostwriter': (4.1, 8.9), 'bridge': (9.3, 12.9)}; HANG_Z = (2.35, 3.6)      # tall frame: copies of the four hang under the name's gantry (objects Hang_*, Lamp_hang_*), metres from the middle of the picture. Only for the opening pictures: hang.py takes them down for the walk
POWER = {'post': 1900, 'arcade': 2100, 'station': 1900, 'workshop': 1500, 'school': 1500, 'jobs': 1500, 'name': 1500, 'small': 420}
# the film's background words that would read badly here, or are not real words: swapped where the letters are drawn, so nothing else moves
SWAP = {'記憶買取': '古本買取', 'MEMORIES BOUGHT': 'BOOKS BOUGHT', '夢ノ宿': '夢書房', 'YUME NO YADO': 'YUME BOOKS', 'DREAMS BY THE HOUR': 'OPEN ALL NIGHT', '中古義肢': '中古カメラ', 'LIMB & CO': 'CAMERA & CO', '義肢工房': '時計工房', '会員制': '本日営業', 'NO COVER': 'WELCOME', 'SINCE 2049': 'SINCE 1987', '03-44-7120': '03-0000-7120', 'TEL 7714-09': 'TEL 0000-09'}      # street.words() gives every sign its own number and year
# the film's small signs, changed where they stand: side, middle along the street, lower edge (4.42: over a shop front) -> words, style, color, color of the words; a sixth entry is a small second line. None: gone
AT = {
    (1, -29.9, 4.42): ('SEALED POST', 'box', 'amber', None, 'OPEN ALL NIGHT'),
    (1, -39.2, 4.42): None, (1, -48.7, 4.42): None, (1, -61.1, 4.42): None, (-1, -51.0, 4.42): None, (-1, -74.1, 4.42): None, (1, -82.5, 4.42): None,      # another shop's name over a door that has its own
    (-1, -45.3, 4.42): None,      # the bookshop's board says it already
    (-1, -80.5, 4.42): ('囲碁・将棋', 'box', 'teal', None), (-1, -18.4, 4.42): ('ASAGIRI', 'box', 'amber', None), (-1, -96.7, 4.42): ('AMANOGAWA', 'box', 'cyan', None), (1, -102.6, 4.42): ('TSUBAME', 'box', 'mag', None),      # said twice in one view
    (-1, -30.8, 8.3): ('銀河', 'box', 'amber', None), (1, -78.8, 8.3): ('月光', 'box', 'amber', None), (-1, -100.8, 9.5): ('千鳥', 'box', 'mag', None), (-1, -54.8, 10.6): ('回転寿司', 'neon', 'red', None), (1, -106.2, 9.5): ('青葉堂', 'box', 'gold', None),
}
COOL = {      # between the night school and the job office the street turns blue-green, against the warm end
    (1, -56.8, 5.9): ('歯科', 'box', 'cyan', None), (1, -56.8, 11.1): ('霧ノ湯', 'box', 'teal', None), (1, -56.8, 13.5): ('湯', 'box', 'cool', None), (1, -64.8, 5.9): ('質', 'box', 'cyan', None), (1, -64.8, 12.2): ('雨屋', 'box', 'teal', None), (1, -68.6, 4.42): ('KOI-9', 'box', 'teal', None), (1, -75.6, 4.42): ('24H', 'neon', 'cyan', None),
    (1, -78.8, 5.9): ('酒', 'neon', 'teal', None), (1, -78.8, 8.3): ('月光', 'box', 'cool', None), (1, -79.4, 5.9): ('麺', 'box', 'cool', None), (1, -79.4, 7.0): ('夜光薬局', 'box', 'teal', None), (1, -79.4, 14.6): ('麺', 'box', 'cyan', None),
    (-1, -64.8, 5.9): ('雨屋', 'box', 'cool', None), (-1, -64.8, 12.2): ('麻雀', 'box', 'teal', None), (-1, -68.1, 4.42): ('カラオケ', 'neon', 'cyan', None), (-1, -76.8, 5.9): ('月日堂', 'box', 'cool', None), (-1, -77.5, 7.0): ('BAR', 'box', 'teal', None), (-1, -77.5, 10.5): ('湯', 'neon', 'teal', None), (-1, -77.5, 11.6): ('古書', 'neon', 'cyan', None),
}
KEEP = ('珈琲水鏡', '義肢工房', '夢ノ宿', '電氣鯉', '記憶買取', '天外', '雷電', '水鏡')      # the film's own signs further down the street
NAME = {'land': dict(y=-60.0, z=8.0, size=3.15, rim=.55, walls=(16.2, 16.0)), 'mid': dict(y=-60.0, z=8.0, size=3.15, rim=.55, walls=(16.2, 16.0)), 'port': dict(y=-44.0, z=6.88, size=3.5, rim=.42, walls=(16.8, 17.4))}      # rim: from the letters to the gantry's beams, which end at the fronts on the left and right (walls). Tall frame: OBORO at the street's end shows whole under the lower beam
# cameras: position, aim, field of view in degrees across the whole rendered picture
CAMS = {
    'land': dict(loc=(-2.5, 1.0, 1.3), aim=(.3, -60, 5.6), hfov=58.7),
    'mid': dict(loc=(-2.5, 1.0, 1.3), aim=(.3, -60, 5.6), hfov=58.7),      # the wide street with more sky and road, for tablets and squarer windows; render 2268x1701 from the land scene
    'port': dict(loc=(-1.2, 2.5, 1.3), aim=(0, -60, 12.5), vfov=74),
    'arcade_land': dict(loc=(0, -1.15, 1.37), aim=(0, .30, 1.205), hfov=84.5, fstop=2.0),      # 2.6:1, so a phone held sideways still shows the keys
    'arcade_port': dict(loc=(0, -1.42, 1.66), aim=(0, .32, 1.30), vfov=52.5, fstop=2.0),
    'workshop_land': dict(loc=(.25, -1.24, 1.20), aim=(.25, .30, 1.055), hfov=80.8, fstop=2.0),      # 2.6:1 like the arcade; rooms outside the street have their own origin
    'workshop_port': dict(loc=(0, -1.12, 1.33), aim=(0, .30, 1.20), vfov=59.5, fstop=2.0),
    'station_land': dict(loc=(0, -2.6, 1.15), aim=(0, 0, 1.42), hfov=80, fstop=2.8),
    'station_vend': dict(loc=(.12, 1.2, 1.15), aim=(.12, 3.6, .93), hfov=50, fstop=8),      # only for looking at the drinks machine
    'jobs_land': dict(loc=(0, -1.1, 1.15), aim=(0, 1, 1.15), hfov=79.4, fstop=5.6),
    'jobs_port': dict(loc=(0, -1.1, 1.29), aim=(0, 1, 1.29), vfov=58, fstop=5.6),
    'post_land': dict(loc=(0, -.62, 1.18), aim=(0, .10, 1.18), hfov=80, fstop=9),
    'post_port': dict(loc=(0, -.62, 1.30), aim=(0, .06, 1.30), vfov=58, fstop=9),
    'school_land': dict(loc=(0, -4.6, 1.45), aim=(0, 0, 1.45), hfov=87.4, fstop=5.6),
    'school_port': dict(loc=(0, -3.2, 1.45), aim=(0, 0, 1.45), vfov=60.4, fstop=5.6),
    'raytracing_land': dict(loc=(0, -1.0, 1.25), aim=(0, .35, 1.25), hfov=80, fstop=5.6),
    'raytracing_port': dict(loc=(0, -1.05, 1.35), aim=(0, .35, 1.35), vfov=58, fstop=5.6),
    'soon_land': dict(loc=(0, -2.3, 1.5), aim=(0, 0, 1.72), hfov=70),
    'soon_port': dict(loc=(0, -2.3, 1.5), aim=(0, 0, 1.75), vfov=62),      # the closed shutter: the walk's last stop, no room behind it
    'onebrc_land': dict(loc=(0, -1.0, 1.25), aim=(0, .38, 1.25), hfov=102, fstop=9),
    'onebrc_port': dict(loc=(0, -1.05, 1.40), aim=(0, .35, 1.40), vfov=58, fstop=9),
    'station_port': dict(loc=(0, -2.6, 1.55), aim=(0, 0, 1.50), vfov=55, fstop=2.8),
    'arcade_door': dict(loc=(-11.5, -36.0, 1.6), aim=(-22, -38.1, 1.7), hfov=62),
    'arcade_in': dict(loc=(-18.2, -37.7, 1.62), aim=(-25, -38.1, 1.55), hfov=62),
}
for v in ('land', 'port'): CAMS[f'{v}_130'] = CAMS[v]      # old names, still used by scripts in .work
