"""Ein Flughafen: Luftbild grob/fein, Höhen, Vektordaten aus OpenStreetMap. Aufruf: python airport.py LOWI <osm-dateien…>"""
import sys, json, csv, math, struct, gzip
from geo import *
from region import tone, save_img, save_h
from scipy.ndimage import gaussian_filter, distance_transform_edt
from PIL import ImageDraw
import osmium, shapely
from shapely.geometry import Polygon, LineString, Point, MultiPolygon
from shapely.ops import unary_union
rng = np.random.default_rng(7)

BASEMAP = 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg'
SWISS = 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'
WMS = '?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&STYLES=&FORMAT=image/jpeg&LAYERS='
BAYERN = 'https://geoservices.bayern.de/od/wms/dop/v1/dop20' + WMS + 'by_dop20c'
BW = 'https://owsproxy.lgl-bw.de/owsproxy/ows/WMS_LGL-BW_ATKIS_DOP_20_C' + WMS + 'IMAGES_DOP_20_RGB'
SOURCES = {'EDDM': [(BAYERN, True)], 'LOWI': [(BASEMAP, False)], 'LOWS': [(BASEMAP, False), (BAYERN, True)],
           'LSZH': [(SWISS, False)], 'EDNY': [(BW, True), (SWISS, False), (BAYERN, True), (BASEMAP, False)],
           'EDJA': [(BAYERN, True), (BW, True)], 'EDDS': [(BW, True)], 'LOWL': [(BASEMAP, False)]}
NAMES = {'EDDM': 'München', 'LOWS': 'Salzburg', 'LOWI': 'Innsbruck', 'LSZH': 'Zürich', 'EDNY': 'Friedrichshafen', 'EDJA': 'Memmingen', 'EDDS': 'Stuttgart', 'LOWL': 'Linz'}

icao, files = sys.argv[1], sys.argv[2:]
cx, cz = world(*AIRPORTS[icao])
HALF_L2 = 12000
L2 = (cx - HALF_L2, cz - HALF_L2, cx + HALF_L2, cz + HALF_L2)

# ---- Pisten aus der offenen Flughafendatenbank ----
runways = []
for r in csv.DictReader(open(os.path.join(CACHE, '..', 'runways.csv')), fieldnames=['id','ref','icao','len','wid','surf','lit','closed','le','lela','lelo','lee','leh','led','he','hela','helo','hee','heh','hed']):
    if r['icao'] == icao and r['surf'] in ('CON', 'ASP'):
        a, b = world(float(r['lela']), float(r['lelo'])), world(float(r['hela']), float(r['helo']))
        runways.append(dict(n=[r['le'], r['he']], a=a, b=b, w=round(float(r['wid']) * .3048), d=[round(float(r['led'] or 0) * .3048), round(float(r['hed'] or 0) * .3048)], e=[float(r['lee']) * .3048, float(r['hee']) * .3048]))

# ---- OpenStreetMap ----
def local(nodes):
    lo = np.array([n.lon for n in nodes]); la = np.array([n.lat for n in nodes])
    x, n = to_tm.transform(lo, la); return np.column_stack([x, -n])
lat0, lon0 = AIRPORTS[icao]
def near(n, km): return abs(n.lat - lat0) < km / 111.2 and abs(n.lon - lon0) < km / 74.8
taxi, aprons, stands, build, terminals, woods, roads, osm_rwy, seen = [], [], [], [], [], [], [], [], set()
def height(t, area):
    try: return float(t['height'].split()[0])
    except Exception: pass
    try: return float(t['building:levels']) * 3.2 + 1.5
    except Exception: return 5.5 if area < 120 else 8 if area < 500 else 10 if area < 3000 else 12
for f in files:
    fp = osmium.FileProcessor(f).with_areas().with_filter(osmium.filter.KeyFilter('building', 'aeroway', 'highway', 'landuse', 'natural'))
    for o in fp:
        t = o.tags
        try:
            if o.is_node():
                if t.get('aeroway') in ('parking_position', 'gate') and near(o, 4):
                    x, n = to_tm.transform(o.lon, o.lat); stands.append((x, -n, t.get('ref', ''), None))
            elif o.is_way():
                if not len(o.nodes) or not o.nodes[0].location.valid() or ('w', o.id) in seen: continue
                kind = t.get('aeroway')
                if kind and near(o.nodes[0], 5):
                    seen.add(('w', o.id)); p = local(o.nodes)
                    if kind in ('taxiway', 'taxilane') and not (o.is_closed() and t.get('area') == 'yes'):
                        w = 23 if kind == 'taxiway' else 18
                        try: w = float(t['width'])
                        except Exception: pass
                        taxi.append((p, w, t.get('ref', ''), kind))
                    elif kind == 'parking_position' and len(p) >= 2: stands.append((p[-1][0], p[-1][1], t.get('ref', ''), p[-1] - p[-2]))
                    elif kind == 'runway' and not o.is_closed(): osm_rwy.append((p, t.get('ref', '')))
                elif t.get('highway') in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'motorway_link') and near(o.nodes[0], 10):
                    seen.add(('w', o.id)); roads.append((local(o.nodes), t['highway']))
            elif o.is_area():
                if ('a', o.id) in seen: continue
                for ring in o.outer_rings():
                    if not near(ring[0], 10): break
                    if 'building' in t or t.get('aeroway') in ('terminal', 'hangar'):
                        if not near(ring[0], 8): break
                        p = local(ring); area = abs(Polygon(p).area)
                        if area < 70: continue
                        if near(ring[0], 3) and (t.get('aeroway') in ('terminal', 'hangar', 'tower') or t.get('building') in ('terminal', 'hangar') or area > 3500):
                            terminals.append((p, height(t, area) if 'height' in t or 'building:levels' in t else 17 if t.get('aeroway') == 'terminal' else 14))
                        else: build.append((p, area, height(t, area), t.get('building', '')))
                    elif t.get('aeroway') == 'apron': aprons.append(local(ring))
                    elif t.get('landuse') == 'forest' or t.get('natural') == 'wood': woods.append(local(ring))
                seen.add(('a', o.id))
        except osmium.InvalidLocationError: pass
print(icao, 'Pisten', len(runways), 'Rollwege', len(taxi), 'Vorfeld', len(aprons), 'Stände', len(stands), 'Häuser', len(build), 'Terminals', len(terminals), 'Wald', len(woods), 'Strassen', len(roads), 'OSM-Pisten', [(r, round(LineString(p).length)) for p, r in osm_rwy])

# Pisten am Luftbild ausrichten: OSM-Achsen sind genauer als die Datenbank
for r in runways:
    best = None
    for p, ref in osm_rwy:
        if r['n'][0] in ref.split('/') and LineString(p).length > 1200:
            best = max([best, p], key=lambda q: 0 if q is None else LineString(q).length) if best is not None else p
    if best is not None:
        e = [np.array(best[0]), np.array(best[-1])]
        if np.hypot(*(e[0] - r['a'])) > np.hypot(*(e[1] - r['a'])): e.reverse()
        print('  ', r['n'], 'Versatz', [round(float(np.hypot(*(e[i] - r[k]))), 1) for i, k in enumerate('ab')])
        u = (e[1] - e[0]) / np.hypot(*(e[1] - e[0]))   # OSM führt versetzte Schwellen oft als eigenes Stück, dann fehlt es an der Achse
        if np.hypot(*(e[0] - r['a'])) > 40: e[0] = e[0] - u * r['d'][0]
        if np.hypot(*(e[1] - r['b'])) > 40: e[1] = e[1] + u * r['d'][1]
        r['a'], r['b'] = tuple(e[0]), tuple(e[1])
        print('   danach', [round(float(np.hypot(*(e[i] - np.array(world(*c))))), 1) for i, c in enumerate([])], 'Länge', round(float(np.hypot(*(e[1] - e[0])))))
elev = float(np.mean([v for r in runways for v in r['e']]))

# ---- Luftbilder: Quellen mischen, Farbe grossflächig ans Satellitenbild anpassen ----
def ortho(bounds, w, h, zoom, wzoom):
    ref = render(REF, bounds, w, h); ref = tone(ref).astype(np.float32)
    out = ref.copy(); done = np.zeros((h, w), bool)
    sig = max(6, 900 / ((bounds[2] - bounds[0]) / w))
    for url, wms in SOURCES[icao]:
        if done.mean() > .995: break
        m = Mosaic(url, wzoom if wms else zoom, bounds, 512 if wms else 256, wms=wms)
        v = render(m, bounds, w, h)
        ok = (v.min(-1) < 250) & (v.max(-1) > 6)
        ok = ~(gaussian_filter((~ok).astype(np.float32), 4) > .3) & ~done
        if ok.mean() < .002: continue
        k = gaussian_filter(ok.astype(np.float32), sig) + 1e-4
        blur = lambda a: np.stack([gaussian_filter(np.where(ok, a[..., i], 0), sig) / k for i in range(3)], -1)
        gain = np.clip((blur(ref) + 4) / (blur(v) + 4), .45, 1.9)
        gain = gain * .75 + gain.mean(-1, keepdims=True) * .25
        fixed = np.clip(v * gain, 0, 255)
        soft = np.clip(gaussian_filter(ok.astype(np.float32), 5) * 2 - 1, 0, 1)[..., None] if ok.mean() < .98 else 1
        out = np.where(ok[..., None], fixed * soft + out * (1 - soft), out); done |= ok
        print('  Quelle', url[8:40], f'{ok.mean():.0%}')
    return np.clip(out, 0, 255).astype(np.uint8)
pts = np.array([p for r in runways for p in (r['a'], r['b'])])
L3 = (pts[:, 0].min() - 900, pts[:, 1].min() - 900, pts[:, 0].max() + 900, pts[:, 1].max() + 900)
REF = Mosaic(SENTINEL, 12, L2)
save_img(icao + '-2', ortho(L2, 2048, 2048, 14, 13), 52)
s3 = max((L3[2] - L3[0]), (L3[3] - L3[1])) / 2560
w3, h3 = int((L3[2] - L3[0]) / s3) // 8 * 8, int((L3[3] - L3[1]) / s3) // 8 * 8
save_img(icao + '-3', ortho(L3, w3, h3, 16, 15), 50)

# ---- Höhen: Flugplatz eben, sanfter Übergang ----
N = 640
hm = Mosaic(TERRARIUM, 13, L2); H = render(hm, L2, N, N, 2, heights(hm))
im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); px = lambda p: [((x - L2[0]) / 24000 * N, (z - L2[1]) / 24000 * N) for x, z in p]
for r in runways: d.line(px([r['a'], r['b']]), 255, max(3, int(260 / 37.5)))
for p, w, *_ in taxi: d.line(px(p), 255, 4)
for p in aprons: d.polygon(px(p), 255)
dist = distance_transform_edt(np.asarray(im) == 0) * 24000 / N
k = np.clip((dist - 90) / 700, 0, 1); k = k * k * (3 - 2 * k)
H = elev * (1 - k) + H * k
save_h(icao + '-h', H, 1)
def ground(x, z):
    i = np.clip(((x - L2[0]) / 24000 * N).astype(int), 0, N - 1); j = np.clip(((z - L2[1]) / 24000 * N).astype(int), 0, N - 1); return H[j, i], dist[j, i]

# ---- Häuser als gedrehte Quader, Bäume, Laternen ----
rel = lambda x, z: (x - cx, z - cz)
boxes = []
lines = [LineString([r['a'], r['b']]) for r in runways]
build.sort(key=lambda b: Polygon(b[0]).centroid.distance(Point(cx, cz)) - math.sqrt(b[1]) * 60)
for p, area, h, kind in build[:16000]:
    rect = np.array(Polygon(p).minimum_rotated_rectangle.exterior.coords)[:4]
    e1, e2 = rect[1] - rect[0], rect[2] - rect[1]; c = rect.mean(0); l1, l2 = np.hypot(*e1), np.hypot(*e2)
    if min(l1, l2) < 3: continue
    fill = area / (l1 * l2); f = math.sqrt(max(.5, min(1, fill)))
    if min(l.distance(Point(c)) for l in lines) < 110: continue
    x, z = rel(*c); boxes.append((round(x), round(z), round(l1 * f * 2), round(l2 * f * 2), round(math.atan2(e1[1], e1[0]) * 10000), round(h * 10)))
boxes = np.array(boxes, np.int16)
trees = []
app = unary_union([LineString([np.array(r['a']) - (np.array(r['b']) - r['a']) * 1.7, np.array(r['b']) + (np.array(r['b']) - r['a']) * 1.7]).buffer(1500) for r in runways])
W = []
for p in woods:
    try:
        g = Polygon(p).buffer(0).intersection(app)
        if g.area > 400: W.append(g)
    except Exception: pass
total = sum(g.area for g in W); n = 11000
for g in W:
    m = int(n * g.area / total + rng.random()); x0, z0, x1, z1 = g.bounds; shapely.prepare(g)
    c = rng.random((m * 6 + 8, 2)) * [x1 - x0, z1 - z0] + [x0, z0]; ok = shapely.contains_xy(g, c[:, 0], c[:, 1]); trees += list(c[ok][:m])
trees = np.array(trees); _, dd = ground(trees[:, 0], trees[:, 1]); trees = trees[dd > 130]
lamps = []
for p, kind in roads:
    l = LineString(p); s = 38 if kind in ('residential', 'living_street', 'tertiary') else 55; off = rng.random() * s
    while off < l.length: q = l.interpolate(off); lamps.append((q.x - cx, q.y - cz, 1 if kind in ('motorway', 'trunk') else 0)); off += s * (0.8 + rng.random() * .4)
lamps = np.array(lamps); rng.shuffle(lamps); lamps = lamps[np.hypot(lamps[:, 0], lamps[:, 1]) < 11500][:22000]
blob = boxes.tobytes() + np.round(trees - [cx, cz]).astype(np.int16).tobytes() + np.round(lamps).astype(np.int16).tobytes()
open(f'{OUT}/{icao}-o.bin', 'wb').write(gzip.compress(blob, 9))
q = lambda p: [[round(float(a), 1), round(float(b), 1)] for a, b in p]
simp = lambda p, t: np.array(LineString(p).simplify(t).coords)
lat, lon = AIRPORTS[icao]
json.dump(dict(id=icao, name=NAMES[icao], lat=lat, lon=lon, x=round(cx, 1), z=round(cz, 1), elev=round(elev, 2), l2=[round(v, 1) for v in L2], l3=[round(v, 1) for v in L3],
    runways=[dict(n=r['n'], a=q([r['a']])[0], b=q([r['b']])[0], w=r['w'], d=r['d']) for r in runways],
    taxi=[[q(simp(p, .4)), round(w, 1), ref, 0 if k == 'taxiway' else 1] for p, w, ref, k in taxi],
    aprons=[q(simp(p, .6)) for p in aprons],
    stands=[[round(float(x), 1), round(float(z), 1), ref, None if v is None else round(math.atan2(v[1], v[0]), 3)] for x, z, ref, v in stands],
    terminals=[[q(simp(p, .8)), round(h, 1)] for p, h in terminals], counts=[len(boxes), len(trees), len(lamps)]),
    open(f'{OUT}/{icao}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(icao, 'Quader', len(boxes), 'Bäume', len(trees), 'Lampen', len(lamps), 'Höhe', round(elev, 1), 'json', os.path.getsize(f'{OUT}/{icao}.json') // 1024, 'KB, Objekte', os.path.getsize(f'{OUT}/{icao}-o.bin') // 1024, 'KB')
