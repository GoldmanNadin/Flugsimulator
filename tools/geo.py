"""Gemeinsame Werkzeuge fürs Geodaten-Backen: Projektion, Kacheln laden, Mosaike abtasten.

Welt-Koordinaten im Simulator: x = Ost, z = Süd (Meter), transversale Mercatorprojektion um 47.6 N / 10.9 E.
"""
import io, math, os, time
from concurrent.futures import ThreadPoolExecutor
import urllib.request
import numpy as np
from PIL import Image
from pyproj import Transformer

CACHE = os.environ.get('GEO_CACHE', '/tmp/geo-cache')
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'geo')
TM = '+proj=tmerc +lat_0=47.6 +lon_0=10.9 +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m'
to_ll = Transformer.from_crs(TM, 'EPSG:4326', always_xy=True)
to_tm = Transformer.from_crs('EPSG:4326', TM, always_xy=True)
to_merc = Transformer.from_crs(TM, 'EPSG:3857', always_xy=True)
HALF = 20037508.342789244

AIRPORTS = {
    'EDDM': (48.3538, 11.7861), 'LOWS': (47.7933, 13.0043), 'LOWI': (47.2603, 11.3439),
    'LSZH': (47.4581, 8.5481), 'EDNY': (47.6713, 9.5115),
    'EDJA': (47.9888, 10.2395), 'EDDS': (48.6899, 9.2220), 'LOWL': (48.2332, 14.1875),
}
def world(lat, lon):
    x, n = to_tm.transform(lon, lat)
    return x, -n

def fetch(url, tries=4):
    key = os.path.join(CACHE, url.split('://')[1].replace('/', '_').replace('?', '_')[-180:])
    if os.path.exists(key):
        return open(key, 'rb').read()
    for i in range(tries):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'flightsim-bake/1.0'}), timeout=40).read()
            os.makedirs(CACHE, exist_ok=True)
            open(key, 'wb').write(data)
            return data
        except Exception as e:
            if i == tries - 1:
                print('fehlt', url[:140], e)
                return None
            time.sleep(1.5 * (i + 1))

class Mosaic:
    """Kacheln (oder WMS-Ausschnitte) in EPSG:3857, bilinear abtastbar."""
    def __init__(self, url, zoom, bounds, size=256, mode='RGB', wms=False):
        self.zoom, self.size = zoom, size
        x0, z0, x1, z1 = bounds
        gx, gz = np.meshgrid(np.linspace(x0, x1, 24), np.linspace(z0, z1, 24))
        mx, my = to_merc.transform(gx.ravel(), -gz.ravel())
        self.res = 2 * HALF / 2 ** zoom / size
        self.tx0, self.tx1 = int((min(mx) + HALF) // (self.res * size)), int((max(mx) + HALF) // (self.res * size))
        self.ty0, self.ty1 = int((HALF - max(my)) // (self.res * size)), int((HALF - min(my)) // (self.res * size))
        jobs = [(x, y) for y in range(self.ty0, self.ty1 + 1) for x in range(self.tx0, self.tx1 + 1)]
        self.img = np.zeros(((self.ty1 - self.ty0 + 1) * size, (self.tx1 - self.tx0 + 1) * size, 3), np.uint8)
        def load(job):
            x, y = job
            if wms:
                a = self.res * size
                box = f'{x * a - HALF},{HALF - (y + 1) * a},{(x + 1) * a - HALF},{HALF - y * a}'
                data = fetch(url + '&SRS=EPSG:3857&BBOX=' + box + f'&WIDTH={size}&HEIGHT={size}')
            else:
                data = fetch(url.format(z=zoom, x=x, y=y))
            if data:
                try:
                    im = np.asarray(Image.open(io.BytesIO(data)).convert('RGB'))
                    oy, ox = (y - self.ty0) * size, (x - self.tx0) * size
                    self.img[oy:oy + size, ox:ox + size] = im
                except Exception as e:
                    print('kaputt', x, y, e)
        with ThreadPoolExecutor(12) as ex:
            list(ex.map(load, jobs))
        print('Mosaik', len(jobs), 'Kacheln', self.img.shape)

    def sample(self, x, z, src=None):
        src = self.img if src is None else src
        mx, my = to_merc.transform(x.ravel(), -z.ravel())
        px = (np.asarray(mx) + HALF) / self.res - self.tx0 * self.size - 0.5
        py = (HALF - np.asarray(my)) / self.res - self.ty0 * self.size - 0.5
        h, w = src.shape[:2]
        px, py = np.clip(px, 0, w - 1.001), np.clip(py, 0, h - 1.001)
        ix, iy = px.astype(np.int32), py.astype(np.int32)
        fx, fy = (px - ix).astype(np.float32), (py - iy).astype(np.float32)
        if src.ndim == 3: fx, fy = fx[:, None], fy[:, None]
        a, b = src[iy, ix].astype(np.float32), src[iy, ix + 1].astype(np.float32)
        c, d = src[iy + 1, ix].astype(np.float32), src[iy + 1, ix + 1].astype(np.float32)
        v = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
        return v.reshape(x.shape + ((3,) if src.ndim == 3 else ()))

def grid(bounds, w, h):
    """Pixelmitten eines Rasters über bounds = (x0, z0, x1, z1)."""
    x0, z0, x1, z1 = bounds
    return np.meshgrid(x0 + (np.arange(w) + .5) * (x1 - x0) / w, z0 + (np.arange(h) + .5) * (z1 - z0) / h)

def render(mosaic, bounds, w, h, over=1, src=None):
    """Raster in Streifen abtasten, over = Überabtastung gegen Flimmern."""
    x0, z0, x1, z1 = bounds
    out = None
    step = 128
    for r in range(0, h, step):
        n = min(step, h - r)
        b = (x0, z0 + (z1 - z0) * r / h, x1, z0 + (z1 - z0) * (r + n) / h)
        gx, gz = grid(b, w * over, n * over)
        v = mosaic.sample(gx, gz, src)
        if over > 1:
            v = v.reshape((n, over, w, over) + v.shape[2:]).mean((1, 3))
        if out is None: out = np.zeros((h,) + v.shape[1:], np.float32)
        out[r:r + n] = v
    return out

TERRARIUM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
def heights(mosaic):
    i = mosaic.img.astype(np.float32)
    return i[..., 0] * 256 + i[..., 1] + i[..., 2] / 256 - 32768

SENTINEL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
