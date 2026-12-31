"""Macht die Aufschriften in den Cockpit-Fotos lesbar.

Aufruf: python3 tools/schrift.py <Ordner mit den unbearbeiteten .webp> assets/foto
Die Bilder aus dem Bildgenerator hatten an vielen Stellen nur Kritzelei statt Schrift.
1. Saubere Tafeln aus a.webp werden in die Gesamtansicht b.webp eingepasst.
2. Uebrige Kritzelei wird uebermalt und neu beschriftet.
3. In d.webp verschwinden Tasten, die es am echten Bordrechner nicht gibt.
"""
import json
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

IN, OUT = sys.argv[1:3]
FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'
AMBER = (255, 196, 128)


def load(n):
    im = np.array(Image.open(f'{IN}/{n}.webp'))
    return im[..., :3].astype(np.float32).copy(), (im[..., 3] if im.shape[2] == 4 else None)


def save(n, im, alpha):
    im = np.clip(im, 0, 255).astype(np.uint8)
    im = Image.fromarray(np.dstack([im, alpha]) if alpha is not None else im)
    im.save(f'{OUT}/{n}.webp', quality=86, method=4)


def poly(shape, pts, soft=0):
    m = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(m, [np.int32(pts)], 255)
    if soft:
        m = cv2.erode(m, np.ones((3, 3), np.uint8), iterations=soft)
        m = cv2.GaussianBlur(m, (0, 0), soft)
    return m


MOVED = []


def patch(dst, src, a, b, soft=3, gain=True):
    """Tafel mit den Ecken a aus src auf die Ecken b in dst legen und an die Helligkeit angleichen."""
    M = cv2.getPerspectiveTransform(np.float32(a), np.float32(b))
    MOVED.append((np.float32(a), M))
    w = cv2.warpPerspective(src, M, dst.shape[1::-1], flags=cv2.INTER_AREA)
    m = poly(dst.shape, b, soft)
    if gain:
        on = poly(dst.shape, b) > 0
        # Nur die Grundfarbe der Tafel vergleichen, nicht Knoepfe oder Leuchtschrift.
        def base(im):
            v = im[on]; s = v.sum(1); lo, hi = np.percentile(s, [40, 75])
            return np.median(v[(s > lo) & (s < hi)], 0)
        w = w * np.clip(base(dst) / np.maximum(base(w), 1), .5, 1.6)
    k = (m / 255.)[..., None]
    dst[:] = dst * (1 - k) + w * k


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def erase(im, pts, white=False, grow=2, amber=26):
    """Leuchtschrift innerhalb der Flaeche entfernen."""
    x0, y0 = np.min(pts, 0).astype(int) - 14; x1, y1 = np.max(pts, 0).astype(int) + 14
    x0, y0 = max(x0, 0), max(y0, 0)
    c = im[y0:y1, x0:x1]; r, g, b = c[..., 0], c[..., 1], c[..., 2]
    hot = (r - b > amber) & (r > 95)
    if white:
        hot |= c.max(2) > 74
    m = (hot * 255).astype(np.uint8)
    m = cv2.dilate(m, np.ones((3, 3), np.uint8), iterations=grow)
    m &= poly(c.shape, np.array(pts) - (x0, y0))
    c[:] = cv2.inpaint(np.clip(c, 0, 255).astype(np.uint8), m, 4, cv2.INPAINT_TELEA)


def write(im, text, at, size, along=(1, 0), down=(0, 1), width=None, color=AMBER):
    """Text mittig auf den Punkt; along/down geben die Schraege der Tafel an."""
    S = 6
    f = ImageFont.truetype(FONT, 48)
    rows = text.split('\n'); boxes = [f.getbbox(t) for t in rows]
    W = max(b[2] for b in boxes) + 8; H = 56 * len(rows)
    t = Image.new('L', (W, H)); d = ImageDraw.Draw(t)
    for i, s in enumerate(rows):
        d.text((W / 2, 56 * i + 28), s, 255, font=f, anchor='mm')
    k = size / 48
    if width:
        k = min(k, width / W)
    u, v = np.array(along) * k, np.array(down) * k
    c = np.array(at)
    x0, y0 = np.maximum((c - 150).astype(int), 0); n = 300
    M = np.array([[u[0], v[0], c[0] - x0 - u[0] * W / 2 - v[0] * H / 2],
                  [u[1], v[1], c[1] - y0 - u[1] * W / 2 - v[1] * H / 2]]) * S
    big = cv2.warpAffine(np.array(t), M, (n * S, n * S), flags=cv2.INTER_AREA)
    m = cv2.resize(big, (n, n), interpolation=cv2.INTER_AREA) / 255.
    glow = cv2.GaussianBlur(m, (0, 0), 2.2) * .35
    y1, x1 = min(y0 + n, im.shape[0]), min(x0 + n, im.shape[1])
    m, glow = m[:y1 - y0, :x1 - x0, None], glow[:y1 - y0, :x1 - x0, None]
    c = im[y0:y1, x0:x1]
    c[:] = c * (1 - m) + np.array(color) * m + np.array([90, 48, 16]) * glow * (1 - m)


KEYS = ['DIR PROG PERF - INIT DATA BRT', 'F-PLN RAD FUEL SEC ATC MENU AIRP DIM',
        '1 2 3 A B C D E', '4 5 6 F G H I J', '7 8 9 K L M N O', '. 0 ± P Q R S T', 'U V W X Y Z / CLR']


def keyboard(im, corners, half, size, skew, merged, skip=()):
    """Tastenfeld: Raster aus den vier Eckmitten (links oben, rechts oben, rechts unten, links unten)."""
    M = cv2.getPerspectiveTransform(np.float32([(0, 0), (7, 0), (7, 6), (0, 6)]), np.float32(corners))
    for r, line in enumerate(KEYS):
        cols = line.split()
        if r == 0 and not merged:
            cols.insert(6, '-')
        for i, t in enumerate(cols):
            c = i
            if r == 0 and merged:
                c = i if i < 3 else 3.5 if i == 3 else i + 1
            x, y = cv2.perspectiveTransform(np.float32([[(c, r)]]), M)[0, 0]
            if (r, c) in skip:
                continue
            hx, hy = half; hx2 = hx * (2.2 if c == 3.5 else 1)
            erase(im, [(x - hx2 - skew * hy, y - hy), (x + hx2 - skew * hy, y - hy),
                       (x + hx2 + skew * hy, y + hy), (x - hx2 + skew * hy, y + hy)], white=True, grow=1)
            if t != '-':
                write(im, t, (x - skew * hy * .15, y - hy * .15), size if len(t) == 1 else size * .8, down=(skew * .4, .9), width=hx * 1.7)


def softkeys(im, keys, w, h):
    for x, y in keys:
        erase(im, rect(x - w, y - h, x + w, y + h), white=True, grow=1)
        write(im, '—', (x, y), 13, width=w * 1.1)


a, aa = load('a')
b, ba = load('b')
d, _ = load('d')

erase(a, rect(4900, 1323, 4990, 1349)); write(a, 'PRIORITY', (4944, 1332), 14)
erase(b, rect(1955, 1040, 2085, 1112), grow=3); erase(b, rect(3350, 1040, 3475, 1112), grow=3); erase(b, rect(2985, 1270, 3060, 1289), grow=3)

# --- 1. Tafeln aus der Instrumentenansicht in die Gesamtansicht -------------------------------
patch(b, a, [(3124, 1293), (3586, 1270), (3588, 1512), (3128, 1513)], [(2092, 1019), (2413, 1002), (2414, 1172), (2089, 1173)])
patch(b, a, [(3590, 1270), (4403, 1270), (4411, 1512), (3592, 1512)], [(2416, 1002), (3009, 1002), (3013, 1172), (2416, 1172)])
patch(b, a, [(4406, 1270), (4855, 1296), (4865, 1512), (4413, 1512)], [(3012, 1002), (3336, 1019), (3341, 1172), (3015, 1172)])
patch(b, a, rect(2978, 1312, 3112, 1500), rect(1976, 1034, 2076, 1161), 6)
patch(b, a, rect(4878, 1304, 5012, 1500), rect(3352, 1034, 3452, 1161), 6)
patch(b, a, rect(3238, 1626, 3540, 1700), rect(2250, 1275, 2454, 1323))
patch(b, a, rect(3405, 1698, 3545, 1834), rect(2362, 1324, 2456, 1424))
patch(b, a, rect(3362, 1834, 3592, 2052), rect(2328, 1427, 2498, 1592))
patch(b, a, rect(3210, 1988, 3346, 2182), rect(2214, 1544, 2318, 1692))
patch(b, a, [(4200, 1636), (4532, 1636), (4545, 2070), (4200, 2070)], [(2960, 1288), (3199, 1288), (3202, 1606), (2958, 1606)])
patch(b, a, [(4228, 2068), (4392, 2068), (4396, 2322), (4232, 2322)], [(2976, 1612), (3087, 1612), (3087, 1799), (2976, 1799)])
patch(b, a, rect(4400, 2170, 4557, 2322), rect(3094, 1695, 3208, 1802))
patch(b, a, rect(1697, 1736, 1998, 1958), rect(1052, 1364, 1277, 1525), 5)
patch(b, a, rect(1697, 1736, 1998, 1958), rect(4148, 1356, 4373, 1519), 5)

# --- 2. Bordrechner und Mittelkonsole neu beschriften -----------------------------------------
hidden = {(0, 0), (1, 0), (2, 0), (5, 0), (6, 0)}
keyboard(a, [(3303, 2751), (3606, 2751), (3656, 2915), (3331, 2915)], (15, 11), 17, .15, True)
keyboard(a, [(4409, 2751), (4710, 2751), (4838, 2914), (4520, 2914)], (16, 11), 17, .65, False, hidden)
keyboard(b, [(2206, 2088), (2423, 2088), (2410, 2199), (2178, 2199)], (11.5, 8.5), 12, -.2, True)
keyboard(b, [(3009, 2086), (3224, 2086), (3255, 2197), (3026, 2197)], (11.5, 8.5), 12, .22, False)
softkeys(a, [(3241, 2687), (3244, 2713), (3632, 2686), (3638, 2712), (4326, 2683), (4341, 2712)], 14, 9)
softkeys(b, [(2198, 1982), (2194, 1996), (2191, 2010), (2186, 2027), (2182, 2043), (2176, 2062),
             (2466, 1980), (2464, 1995), (2463, 2010), (2462, 2025), (2461, 2042), (2458, 2062),
             (2963, 1980), (2964, 1995), (2966, 2009), (2968, 2023), (2971, 2041), (2973, 2062),
             (3232, 1979), (3238, 1996), (3241, 2009), (3245, 2023), (3250, 2039), (3256, 2059)], 11, 6.5)
for x0, x1, t, x in ((2236, 2442, 'MCDU 1', 2338), (2990, 3192, 'MCDU 2', 3092)):
    erase(b, rect(x0, 1954, x1, 1972), white=False, grow=3); write(b, t, (x, 1963), 13)

# Anzeigentafel zwischen den Bordrechnern
erase(a, rect(3870, 2560, 3965, 2577), white=True); write(a, 'ECAM', (3917, 2569), 13)
for x0, x1, t, x in ((3665, 3725, 'UPPER DISPLAY', 3700), (3822, 3872, 'LOWER DISPLAY', 3845),
                     (3955, 4008, 'FLOOD LT', 3985), (4076, 4140, 'INTEG LT', 4110)):
    erase(a, rect(x0, 2580, x1 + 14, 2607)); write(a, t.replace(' ', '\n'), (x - 9, 2592), 11)
erase(a, rect(4160, 2574, 4222, 2597), grow=3); erase(a, rect(3672, 2606, 3728, 2662)); erase(a, rect(3772, 2606, 3802, 2660))
erase(a, rect(3700, 2662, 3738, 2680)); write(a, 'GAIN', (3712, 2671), 11)
erase(a, rect(3690, 2697, 3748, 2722)); write(a, 'TILT', (3708, 2710), 11)
erase(a, rect(3782, 2698, 3816, 2752)); erase(a, rect(3764, 2776, 3806, 2792))
erase(a, rect(3896, 2603, 3972, 2625)); erase(a, rect(4066, 2600, 4108, 2634))
for x, y, t in ((3896, 2684, 'T.O CONFIG'), (3852, 2718, 'ENG'), (3909, 2718, 'BLEED'), (3966, 2718, 'PRESS'), (4024, 2718, 'ELEC'), (4139, 2717, 'FUEL'),
                (3861, 2743, 'APU'), (3919, 2743, 'COND'), (3977, 2743, 'DOOR'), (4033, 2743, 'WHEEL'), (3873, 2772, 'CLR'), (3989, 2772, 'STS')):
    erase(a, rect(x - 19, y - 9, x + 19, y + 9), white=True, grow=1); write(a, t, (x, y), 11, width=31)
erase(a, rect(4038, 2764, 4061, 2781), white=True)
c = a[2676:2694, 4048:4092]; c[:] = cv2.GaussianBlur(c, (0, 0), 7) * np.array([.9, .45, .45])
write(a, 'EMER\nCANC', (4072, 2683), 10, down=(.4, .9), color=(255, 226, 200))
erase(a, rect(4082, 2712, 4096, 2718), white=True)

for x, y, t in ((2564, 1967, 'UPPER DISPLAY'), (2655, 1967, 'LOWER DISPLAY'), (2762, 1967, 'FLOOD LT'), (2867, 1967, 'INTEG LT'), (2546, 2044, 'WX RADAR')):
    erase(b, rect(x - 46, y - 2, x + 46, y + 24), grow=3)
    erase(b, rect(x - 42, y + 24, x - 25, y + 60), grow=3); erase(b, rect(x + 25, y + 24, x + 42, y + 60), grow=3)
    write(b, t, (x, y), 10, width=80)
# Geisterknopf zwischen den Reglern
z = b[1988:2046, 2686:2734]; h = z.shape[1]
l, r = b[1988:2046, 2683:2686].mean(1), b[2010:2016, 2812:2822].mean((0, 1))
k = np.linspace(0, 1, h)[None, :, None]
fill = np.median(b[1984:1990, 2690:2730].reshape(-1, 3), 0) * np.ones_like(z) + np.random.default_rng(1).normal(0, 2, z.shape)
b[1988:2046, 2686:2734] = fill
b[1980:2056, 2676:2744] = np.where(poly((76, 68, 3), rect(6, 6, 62, 62), 4)[..., None] > 0, cv2.GaussianBlur(b[1980:2056, 2676:2744], (0, 0), 3), b[1980:2056, 2676:2744])

# Funktafeln unter den Bordrechnern: links in der Nahansicht nur neu beschriften, sonst die Tafel aus d.webp
for p in (rect(3316, 2948, 3625, 2970), rect(3384, 2972, 3400, 3000), rect(3385, 3006, 3545, 3046), rect(3340, 3040, 3376, 3060),
          rect(3400, 3034, 3440, 3060), rect(3484, 3044, 3508, 3060), rect(3545, 3006, 3575, 3024), rect(3652, 3008, 3716, 3060), rect(4225, 2920, 4300, 2975)):
    erase(a, p, grow=3)
key = rect(3318, 2966, 3380, 3024); m = poly(a.shape, key) > 0
a[m] = a[m] * 0 + np.array([20, 20, 24]); write(a, 'VHF 1', (3347, 2982), 12, down=(.2, .95)); write(a, '118.70', (3350, 3004), 12)
write(a, 'RADIO MANAGEMENT', (3465, 2960), 14)
write(a, 'NAV', (3415, 3016), 12); write(a, 'AUDIO', (3497, 3016), 12); write(a, 'ADF', (3684, 3018), 12)
left, right = rect(1537, 764, 1684, 872), rect(2414, 764, 2561, 872)
patch(a, d, right, [(4562, 2948), (4900, 2948), (4982, 3060), (4628, 3060)], gain=False)
patch(b, d, left, [(2140, 2216), (2452, 2216), (2440, 2306), (2104, 2306)], gain=False)
patch(b, d, right, [(2990, 2214), (3310, 2214), (3338, 2304), (2996, 2304)], gain=False)
write(a, '121.50', (4740, 2958), 15, down=(.4, .9)); write(b, '118.70', (2294, 2231), 15); write(b, '121.50', (3154, 2229), 15)
erase(a, [(4552, 2950), (4570, 2950), (4640, 3059), (4600, 3059)], grow=3)
erase(b, rect(2085, 2306, 2465, 2331), grow=3); erase(b, rect(2985, 2306, 3350, 2331), grow=3)

# Unterkante der Deckentafel und Leselicht am linken Fensterholm
for (x0, y0, x1, y1), t, size in (((3765, 61, 3815, 73), '', 0), ((3750, 77, 3815, 87), 'STROBE', 12), ((3978, 59, 4172, 71), 'EXTERIOR LIGHTS', 13), ((4172, 59, 4215, 72), '', 0),
                                  ((3974, 84, 4005, 112), '', 0), ((4312, 78, 4420, 103), 'SEAT BELTS', 14), ((4305, 146, 4348, 161), 'SIGNS', 12), ((4508, 58, 4552, 74), 'WING', 13),
                                  ((4450, 120, 4545, 130), '', 0), ((4404, 150, 4465, 165), 'LAND', 13), ((4508, 148, 4545, 166), '', 0), ((4635, 110, 4672, 128), '', 0),
                                  ((4798, 144, 4922, 163), 'NOSE', 13), ((4925, 50, 4968, 74), 'DIM', 12), ((4595, 48, 4640, 72), '', 0), ((5160, 80, 5226, 104), 'WIPER', 13), ((5355, 90, 5422, 108), '', 0),
                                  ((3124, 38, 3198, 57), 'BLOWER', 13), ((3270, 24, 3388, 58), 'RAIN RPLNT', 13), ((3426, 6, 3484, 30), 'EXTRACT', 13), ((3412, 88, 3542, 108), 'WIPER', 13),
                                  ((3868, 138, 4000, 174), '', 0), ((3995, 138, 4072, 174), '', 0), ((4120, 136, 4225, 158), '', 0), ((3845, 188, 3878, 216), '', 0)):
    erase(a, rect(x0, y0, x1, y1))
    if t:
        write(a, t, ((x0 + x1) / 2, (y0 + y1) / 2), size, down=(-.25, .9), width=x1 - x0)
p = [(826, 512), (884, 470), (912, 505), (846, 548)]
c = a[450:570, 800:940]; m = poly(c.shape, np.array(p) - (800, 450))
c[:] = cv2.inpaint(np.clip(c, 0, 255).astype(np.uint8), m, 5, cv2.INPAINT_TELEA)
c = a[2325:2392, 2430:2535]; c[:] = cv2.inpaint(np.clip(c, 0, 255).astype(np.uint8), poly(c.shape, rect(12, 14, 92, 52)), 5, cv2.INPAINT_TELEA)
write(a, 'MAP LT', (868, 510), 19, along=(.93, -.36), down=(.34, .94), color=(196, 204, 206))

save('a', a, aa)
save('b', b, ba)

# --- 3. Ueberzaehlige Tasten an den Bordrechnern -----------------------------------------------
def panel(pts):
    """Flaeche mit der Farbe ihrer Umgebung fuellen."""
    m = poly(d.shape, pts); ring = cv2.dilate(m, np.ones((9, 9), np.uint8)) & ~m
    x0, y0 = np.min(pts, 0).astype(int) - 12; x1, y1 = np.max(pts, 0).astype(int) + 12
    c = d[y0:y1, x0:x1]; mm = m[y0:y1, x0:x1]; rr = ring[y0:y1, x0:x1] > 0
    s = c.sum(2); ok = rr & (s > np.percentile(s[rr], 45)) & (s < np.percentile(s[rr], 90))
    yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]
    A = np.c_[xx[ok], yy[ok], np.ones(ok.sum())]
    rng = np.random.default_rng(2)
    new = np.stack([(np.linalg.lstsq(A, c[..., i][ok], rcond=None)[0] * np.stack([xx, yy, np.ones_like(xx)], -1)).sum(-1) for i in range(3)], -1)
    new += cv2.GaussianBlur(rng.normal(0, 5, new.shape).astype(np.float32), (0, 0), .8)
    k = (cv2.GaussianBlur(mm, (0, 0), 1.6) / 255.)[..., None]
    c[:] = c * (1 - k) + new * k


# Angaben im Massstab 1,6 ab (1480, 130), wie in der Messvorlage
def q(*p):
    return [(1480 + x / 1.6, 130 + y / 1.6) for x, y in p]


if len(sys.argv) > 3:
    for p in (q((254, 706), (306, 706), (310, 984), (256, 984)), q((108, 818), (258, 818), (262, 984), (110, 984)), q((312, 874), (568, 874), (570, 984), (312, 984)),
              q((1398, 706), (1450, 706), (1448, 984), (1394, 984)), q((1244, 818), (1396, 818), (1394, 984), (1240, 984)), q((1450, 874), (1706, 874), (1704, 984), (1446, 984))):
        panel(p)
# weisse Rahmen um einzelne Tasten und ein Kratzer
for x, y in ((535, 570), (486, 737), (486, 791), (488, 847), (1686, 570), (1631, 738), (1630, 792), (1628, 848)):
    (cx, cy), = q((x, y)); c = d[int(cy) - 13:int(cy) + 14, int(cx) - 13:int(cx) + 14]
    hot = (c.max(2) > 62).astype(np.uint8) * 255; hot[:3] = hot[-3:] = 0; hot[:, :3] = hot[:, -3:] = 0
    hot = cv2.dilate(hot, np.ones((3, 3), np.uint8)); c[:] = np.where(hot[..., None] > 0, np.array([24, 26, 30]), c)
panel(rect(2074, 484, 2090, 545))
save('d', d, None)

# --- 4. Bildschirme der Gesamtansicht folgen den versetzten Tafeln ------------------------------
J = json.load(open(f'{IN}/flaechen.json'))
B = J['b']['bildschirme']; B.pop('fcu', None)
for id, pts in J['a']['bildschirme'].items():
    p = np.float32(pts)
    for quad, M in MOVED:
        (x0, y0), (x1, y1) = quad.min(0), quad.max(0)
        if x0 <= p[:, 0].min() and p[:, 0].max() <= x1 and y0 <= p[:, 1].min() and p[:, 1].max() <= y1:
            B[id] = np.round(cv2.perspectiveTransform(p[None], M)[0]).astype(int).tolist(); break
J['b']['hebel'] = {'rad.webp': [2994, 1709, 56, 87]}; J['b']['hebelMass'] = .7
J['d']['bildschirme'] = {'mcdu': [[1572, 156], [1794, 156], [1794, 348], [1572, 348]], 'mcdu2': [[2298, 156], [2520, 156], [2520, 348], [2298, 348]]}
# Danach tools/tasten.py laufen lassen: misst die Tasten in c und d
json.dump(J, open(f'{OUT}/flaechen.json', 'w'), indent=1, ensure_ascii=False)
