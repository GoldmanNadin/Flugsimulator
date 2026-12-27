"""Alpenregion: Höhen, Satellitenbild, Nachtlichter. Aufruf: python region.py [far|mid|night|hmid|hfar]"""
import sys, gzip
from geo import *
FAR = (-288000, -186000, 288000, 186000)   # ganze Region
MID = (-196000, -152000, 264000, 88000)    # Fluggebiet zwischen den acht Flughäfen

def tone(v):
    """Das Satellitenmosaik ist dunkel und grünstichig. Hier wird es zu Tageslicht."""
    v = np.clip(v / 255, 0, 1) ** 0.74 * np.array([1.05, 0.985, 0.92])
    g = v.mean(-1, keepdims=True)
    return np.clip((g + (v - g) * 1.02) * 255, 0, 255).astype(np.uint8)
def save_img(name, a, q):
    p = f'{OUT}/{name}.avif'; Image.fromarray(a).save(p, quality=q, speed=4); print(name, a.shape, os.path.getsize(p) // 1024, 'KB')
def save_h(name, h, step):
    """Höhen als Vielfache von step, zeilenweise Differenzen, Bytes getrennt, gzip."""
    q = np.round(h / step).astype(np.int32)
    pred = np.zeros_like(q); pred[0, 1:] = q[0, :-1]; pred[1:, 0] = q[:-1, 0]
    l, u, ul = q[1:, :-1], q[:-1, 1:], q[:-1, :-1]
    pred[1:, 1:] = np.where(ul >= np.maximum(l, u), np.minimum(l, u), np.where(ul <= np.minimum(l, u), np.maximum(l, u), l + u - ul))
    d = q - pred; d = ((d << 1) ^ (d >> 31)).astype(np.uint16)
    data = gzip.compress((d >> 8).astype(np.uint8).tobytes() + (d & 255).astype(np.uint8).tobytes(), 9)
    open(f'{OUT}/{name}.bin', 'wb').write(data); print(name, h.shape, len(data) // 1024, 'KB', h.min(), h.max())
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); what = sys.argv[1]
    if what == 'far':  save_img('far', tone(render(Mosaic(SENTINEL, 9, FAR), FAR, 2304, 1488)), 58)
    if what == 'mid':  save_img('mid', tone(render(Mosaic(SENTINEL, 11, MID), MID, 7360, 3840)), 60)
    if what == 'hfar': m = Mosaic(TERRARIUM, 9, FAR); save_h('hfar', np.maximum(0, render(m, FAR, 720, 465, 3, heights(m))), 5)
    if what == 'hmid': m = Mosaic(TERRARIUM, 11, MID); save_h('hmid', np.maximum(0, render(m, MID, 2300, 1200, 3, heights(m))), 4)
    if what == 'night':
        m = Mosaic('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png', 8, FAR)
        v = render(m, FAR, 1152, 744); save_img('night', np.clip((v - 14) * 1.15, 0, 255).astype(np.uint8), 55)
