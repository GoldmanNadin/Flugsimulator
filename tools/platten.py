# Macht aus den Cockpit-Fotos die fertigen Bildtafeln: Fenster ausstanzen, falsche Beschriftung ersetzen, Hebel als bewegliche Teile ausschneiden.
# Aufruf: python3 -I tools/platten.py <Ordner mit den Fotos> <Zielordner>
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage as nd
from concurrent.futures import ProcessPoolExecutor
Image.MAX_IMAGE_PIXELS = None
SRC, OUT = sys.argv[1], sys.argv[2]
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
AMB = (255, 205, 160)
def load(n): return np.asarray(Image.open(os.path.join(SRC, n)).convert('RGB')).astype(np.float32)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def feather(h, w, l, t, r, b, f):  # weicher Rahmen für eingesetzte Ausschnitte
    y, x = np.mgrid[0:h, 0:w]; return np.clip(np.minimum.reduce([(x - l) / f, (w - r - x) / f, (y - t) / f, (h - b - y) / f]), 0, 1)[..., None]
def fill(im, mask, rnd=1.2):  # maskierte Stellen aus der Umgebung auffüllen
    ys, xs = np.where(mask); p = 60; y0, y1, x0, x1 = max(ys.min() - p, 0), ys.max() + p, max(xs.min() - p, 0), xs.max() + p
    a = im[y0:y1, x0:x1].copy(); m = mask[y0:y1, x0:x1]; known = (~m).astype(np.float32); out = a.copy(); todo = m.copy()
    for s in (2, 4, 8, 16, 32):
        w = nd.gaussian_filter(known, s); ok = todo & (w > 0.08)
        for c in range(3): v = nd.gaussian_filter(a[..., c] * known, s) / np.maximum(w, 1e-4); out[..., c][ok] = v[ok]
        todo &= ~ok
    for _ in range(40):
        for c in range(3): v = nd.uniform_filter(out[..., c], 3); out[..., c][m] = v[m]
    r = np.random.default_rng(3).normal(0, rnd, m.shape)[..., None]; out = np.where(m[..., None], out + r, out); im[y0:y1, x0:x1] = out
def wipe(im, x0, y0, x1, y1, thr=16, grow=4):  # leuchtende Schrift in einem Rechteck entfernen
    s = im[y0:y1, x0:x1]; bg = nd.median_filter(s.mean(2)[::2, ::2], 21).repeat(2, 0).repeat(2, 1)[:s.shape[0], :s.shape[1]]; m = (s.mean(2) - bg > thr) | (s[..., 0] - s[..., 2] - np.median(s[..., 0] - s[..., 2]) > thr)
    m = nd.binary_dilation(m, iterations=grow); M = np.zeros(im.shape[:2], bool); M[y0:y1, x0:x1] = m
    if m.any(): fill(im, M)
def text(im, x, y, s, size, col=AMB, k=0.86, glow=0.55, al='m'):  # Beschriftung mit leichtem Leuchten
    z = 4; f = ImageFont.truetype(FONT, int(size * z)); w = int(f.getlength(s)) + 8 * z; h = int(size * z * 1.7); t = Image.new('L', (w, h)); ImageDraw.Draw(t).text((4 * z, h / 2), s, 255, font=f, anchor='lm')
    W, H = max(1, int(w * k / z)), int(h / z); pad = 10; t = np.asarray(Image.fromarray(np.pad(np.asarray(t.resize((W, H), Image.LANCZOS)), pad))).astype(np.float32) / 255; g = nd.gaussian_filter(t, 3.2)
    x0 = int(round(x - (W / 2 if al == 'm' else 0 if al == 'l' else W))) - pad; y0 = int(round(y - H / 2)) - pad; hh, ww = t.shape; R = im[y0:y0 + hh, x0:x0 + ww]; hh, ww = R.shape[:2]; t, g = t[:hh, :ww, None], g[:hh, :ww, None]; c = np.array(col, np.float32)
    R += g * glow * np.array([1, .55, .25]) * 70; R[:] = R * (1 - t * .93) + c * t * .93
def key(im):  # Grün → durchsichtig, grünen Schimmer an den Rändern entfernen
    r, g, b = im[..., 0], im[..., 1], im[..., 2]; m = np.maximum(r, b); k = g - m; a = 1 - smooth(24, 120, k); near = nd.maximum_filter(1 - a, 13) > .02; g2 = np.where(near, np.minimum(g, m * .98), g); a = np.minimum(a, nd.gaussian_filter(a, .8) * 1.15).clip(0, 1); a[a > .96] = 1
    lab, n = nd.label(a < .5); big = np.isin(lab, 1 + np.where(nd.sum(a < .5, lab, range(1, n + 1)) > 4000)[0]) if n else a < .5; a = np.where(nd.maximum_filter(big, 9), a, 1)
    o = np.stack([r, g2, b], 2); full = a < .35; w = nd.gaussian_filter((~full).astype(np.float32), 6)
    for c in range(3): v = nd.gaussian_filter(o[..., c] * ~full, 6) / np.maximum(w, 1e-3); o[..., c] = np.where(full, np.where(w > .01, v, 20), o[..., c])
    return o, a
def save(im, a, name, size=None, q=82):
    o = np.clip(im, 0, 255).astype(np.uint8); i = Image.fromarray(np.dstack([o, np.clip(a * 255, 0, 255).astype(np.uint8)]) if a is not None else o)
    if size: i = i.resize(size, Image.LANCZOS)
    i.save(os.path.join(OUT, name), 'WEBP', quality=q, method=6, alpha_quality=90, exact=True); return name, i.size, os.path.getsize(os.path.join(OUT, name)) // 1024

def tafelA():
    im = load('a1.jpg')
    e = np.asarray(Image.open(os.path.join(SRC, 'fcu2.jpg')).convert('RGB').resize((1960, 440), Image.LANCZOS)).astype(np.float32); green = im[1210:1650, 3040:5000, 1] - np.maximum(im[1210:1650, 3040:5000, 0], im[1210:1650, 3040:5000, 2]) > 30; green[48:] = False; F = feather(440, 1960, 76, 8, 14, 16, 8) * (1 - nd.gaussian_filter(nd.maximum_filter(green, 15).astype(np.float32), 3))[..., None]; im[1210:1650, 3040:5000] = im[1210:1650, 3040:5000] * (1 - F) + e * F
    e = np.asarray(Image.open(os.path.join(SRC, 'mid2.jpg')).convert('RGB').resize((1600, 900), Image.LANCZOS)).astype(np.float32); F = feather(900, 1600, 70, 18, 100, 30, 14); im[1610:2510, 3100:4700] = im[1610:2510, 3100:4700] * (1 - F) + e * F
    fx = lambda x, y: (3040 + x * .7609, 1210 + y * .7609)
    # Autopilot-Tafel: restliche Fantasiewörter
    for x, y, w, s in [(367, 346, 40, 'ADF'), (481, 346, 36, 'VOR'), (567, 346, 38, 'ADF'), (677, 346, 36, 'VOR'), (1850, 345, 40, 'ADF'), (1964, 345, 30, 'VOR'), (2041, 345, 40, 'ADF'), (2160, 345, 26, 'VOR')]:
        a, b = fx(x, y); wipe(im, int(a - w * .42), int(b - 10), int(a + w * .42), int(b + 10), 12, 3); text(im, a, b, s, 11.5)
    a, b = fx(1953, 301); wipe(im, int(a - 18), int(b - 11), int(a + 16), int(b + 11), 12, 3)
    # Knöpfe links und rechts aussen
    for x0, y0, x1, y1 in [(3004, 1328, 3076, 1350), (2968, 1404, 3116, 1427), (4900, 1310, 4990, 1340), (4872, 1392, 5026, 1420)]: wipe(im, x0, y0, x1, y1, 12, 4)
    for x in (3040, 4946): text(im, x, 1329 if x < 4000 else 1317, 'SIDE STICK', 11); text(im, x, 1343 if x < 4000 else 1331, 'PRIORITY', 11); text(im, x, 1416 if x < 4000 else 1405, 'CHRONO', 12)
    # linke Tafel: Helligkeit der Bildschirme, Lautsprecher
    q = lambda x, y: (1640 + (x - 972) / 2, 1660 + (y - 4) / 2)
    for x0, y0, x1, y1 in [(1155, 188, 1235, 218), (1325, 184, 1452, 236), (1550, 190, 1620, 220), (1095, 326, 1152, 352), (1222, 326, 1276, 352), (1494, 326, 1546, 352), (1616, 326, 1674, 352), (1096, 394, 1264, 424), (1296, 394, 1476, 424), (1086, 528, 1140, 556), (1206, 528, 1264, 556), (1430, 436, 1476, 462), (1430, 480, 1476, 504), (1426, 526, 1476, 552), (1330, 526, 1366, 556)]: a, b = q(x0, y0); c, d = q(x1, y1); wipe(im, int(a), int(b), int(c), int(d), 14, 3)
    for x, y, s, z in [(1190, 203, 'PFD', 12), (1384, 198, 'PFD/ND', 11), (1384, 222, 'XFR', 11), (1584, 205, 'ND', 12), (1124, 339, 'OFF', 10), (1249, 339, 'BRT', 10), (1520, 339, 'OFF', 10), (1645, 339, 'BRT', 10), (1180, 409, 'LOUD SPEAKER', 10), (1386, 409, 'CONSOLE/FLOOR', 9.5), (1113, 542, 'OFF', 10), (1235, 542, 'MAX', 10), (1455, 449, 'BRT', 10), (1455, 492, 'DIM', 10), (1452, 539, 'OFF', 10)]: a, b = q(x, y); text(im, a, b, s, z)
    # Fahrwerkshebel: ausschneiden, Platz dahinter auffüllen
    g = lambda x, y: (3100 + x * .6212, 1610 + y * .6212)
    X0, Y0 = map(int, g(1862, 950)); X1, Y1 = map(int, g(1995, 1140)); c = im[Y0:Y1, X0:X1].copy(); yy, xx = np.mgrid[0:c.shape[0], 0:c.shape[1]]; ex = lambda cx, cy, rx, ry, rot=0: (((xx - cx) * np.cos(rot) + (yy - cy) * np.sin(rot)) / rx) ** 2 + ((-(xx - cx) * np.sin(rot) + (yy - cy) * np.cos(rot)) / ry) ** 2
    wheel = ex((1941 - 1862) * .6212, (1068 - 950) * .6212, 28, 38, -.12); a = 1 - smooth(.86, 1.08, wheel); ax, ay, bx, by = [v * .6212 for v in (1900 - 1862, 965 - 950, 1925 - 1862, 1030 - 950)]; t = np.clip(((xx - ax) * (bx - ax) + (yy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1); d = np.hypot(xx - ax - t * (bx - ax), yy - ay - t * (by - ay)); a = np.maximum(a, 1 - smooth(6.5, 9.5, d)); r1 = save(c, a, 'rad.webp', q=90)
    M = np.zeros(im.shape[:2], bool); M[Y0:Y1, X0:X1] = nd.binary_dilation(a > .02, iterations=3); sx0, sy0 = map(int, g(1878, 850)); sx1, sy1 = map(int, g(1927, 1022)); slot = np.zeros_like(M); slot[sy0:sy1, sx0:sx1] = True; fill(im, M & ~slot, 1.6)
    s = im[sy0:sy1, sx0:sx1]; dark = np.array([9, 10, 13], np.float32); m = M[sy0:sy1, sx0:sx1]; s[m] = dark; im[sy1 - 5:sy1 + 1, sx0:sx1] = im[sy1 - 5:sy1 + 1, sx0:sx1] * .3; a, b = g(2011, 1107); wipe(im, int(a - 26), int(b - 9), int(a + 26), int(b + 9), 12, 4); text(im, a, b, 'DOWN', 13)
    # Saubere Platte bis zur Unterkante, mit seitlich aufgenommener Struktur.
    patch = im[sy1+2:sy1+70, sx0-10:sx1+30]
    y, x = np.indices(patch.shape[:2])
    tone = np.array([43, 47, 57]) + (x * .38 + y * .082)[...,None]
    tone += np.random.default_rng(42).normal(0, 1.5, patch.shape)
    alpha = feather(*patch.shape[:2], 0, -14, 0, 0, 14)
    patch[:] = patch*(1-alpha) + tone*alpha
    # Untere Halterung des Fahrwerkshebels
    back = Image.new('L',(patch.shape[1],patch.shape[0]))
    ImageDraw.Draw(back).rounded_rectangle((7,0,45,58),5,fill=255)
    a = np.asarray(back.filter(ImageFilter.GaussianBlur(.9)))[...,None]/255
    plate = np.where(((x==9)|(x==43)|(y==56))[...,None],tone*.86,tone*.62)
    patch[:] = patch*(1-a)+plate*a
    text(im,sx0+16,sy1+32,'L/G',10,glow=.22)
    o, a = key(im); return [r1, ('rad bei', X0, Y0, X1 - X0, Y1 - Y0), save(o, a, 'a.webp')]
def tafelB(): o, a = key(load('b1.jpg')); return [save(o, a, 'b.webp', (5440, 2332), 80)]
def tafelL(): o, a = key(load('l1.jpg')); return [save(o, a, 'l.webp', None, 82)]
def tafelC(): return [save(load('d1.jpg'), None, 'c.webp', (4096, 3072), 82)]
def tafelD():
    im = load('e1.jpg'); e2 = load('e2.jpg'); r = [save(im, None, 'd.webp', (4096, 3072), 82)]
    # Konturen der echten Griffe in e2, ohne Schatten und Schlitze
    left = [(32,79),(36,74),(49,74),(50,49),(55,37),(65,36),(132,44),(193,37),(201,41),(204,53),(204,137),(199,150),(188,152),(184,178),(178,185),(177,245),(101,245),(100,193),(91,186),(89,150),(55,150),(49,142),(48,113),(34,115),(32,107)]
    shapes = [
        ('schub',(2120,1380,2560,1700),[left,[(431-x,y) for x,y in left]]),
        ('bremse',(1780,1900,1980,2170),[[(34,76),(42,41),(49,34),(68,31),(148,31),(158,39),(161,89),(147,150),(142,163),(144,199),(134,212),(125,216),(96,215),(89,208),(86,182),(49,125)]]),
        ('klappe',(2690,2020,2920,2210),[[(28,24),(68,18),(112,20),(180,36),(186,43),(200,87),(193,90),(143,94),(137,108),(125,116),(94,122),(60,120),(39,110),(26,93),(24,69),(29,65),(33,73)]])]
    for name,(x,y,X,Y),parts in shapes:
        mask = Image.new('L',(X-x,Y-y))
        for points in parts: ImageDraw.Draw(mask).polygon(points,255)
        alpha = np.asarray(mask.filter(ImageFilter.GaussianBlur(1.2)),dtype=np.float32)/255
        r.append(save(e2[y:Y,x:X],alpha,name+'.webp',q=90))
    return r
if __name__ == '__main__':
    with ProcessPoolExecutor(2) as p:
        for f in [p.submit(t) for t in (tafelA, tafelB, tafelC, tafelD, tafelL)]:
            for l in f.result(): print(*l)
