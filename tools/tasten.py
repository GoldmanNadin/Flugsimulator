"""Misst die schwarzen Tasten in c.webp und d.webp und ordnet sie den Bedienteilen zu.

Aufruf: python3 tools/tasten.py <bedienteile.json>
Die Datei enthaelt je Foto {id,x,y,w,h} aus dem laufenden Simulator. Die gemessenen Rechtecke
landen in assets/foto/flaechen.json, damit Schrift und Klickflaeche genau auf der Taste sitzen.
"""
import json
import sys
import cv2
import numpy as np

P = 'assets/foto/'
J = json.load(open(P + 'flaechen.json')); ctl = json.load(open(sys.argv[1]))
# Von Hand gemessen: rote Schutzkappen und die flachen Tasten am Funkgeraet
HAND = {'c': {'evac': [1243, 768, 1346, 868], 'ram': [1243, 1050, 1346, 1148], 'csmoke1': [2650, 1030, 2750, 1126], 'csmoke2': [2855, 1030, 2955, 1126],
              'fire1': [1672, 262, 1804, 394], 'fire2': [2288, 262, 2424, 394]},
        'd': {f'radio{r}-{i}': [round(v) for v in (1480 + (x + i % 3 * 67.5 - 27) / 1.6, 130 + (1120 + i // 3 * 48 - 18) / 1.6, 1480 + (x + i % 3 * 67.5 + 27) / 1.6, 130 + (1120 + i // 3 * 48 + 18) / 1.6)]
              for r, x in ((42, 135), (414, 1547)) for i in range(6)}}
for n in 'cd':
    g = cv2.cvtColor(cv2.imread(P + n + '.webp'), cv2.COLOR_BGR2GRAY)
    st = cv2.connectedComponentsWithStats((g < 52).astype('uint8'), connectivity=4)[2]
    boxes = [(x, y, x + w, y + h) for x, y, w, h, a in st[1:] if 20 < w < 110 and 14 < h < 100 and a > .45 * w * h]
    out = J[n].setdefault('bedienteile', {}); out.clear()
    grid = {}
    if n == 'd':
        # Bordrechner: Reihen und Spalten in Massstab 1,6 ab (1480, 130)
        def key(id, x, y, w, h):
            grid[id] = [1480 + (x - w / 2) / 1.6, 130 + (y - h / 2) / 1.6, 1480 + (x + w / 2) / 1.6, 130 + (y + h / 2) / 1.6]
        for s, I, lsk, rsk, col, let, dig in ((0, '', (80, 86), (567, 573), [129, 204, 276, 348, 420, 492], (334, 384, 435, 486, 536), (127, 177, 227)),
                                              (300, 'R', (1248, 1244), (1736, 1731), [1284, 1359, 1430, 1501, 1572, 1647], (1482, 1532, 1582, 1633, 1684), (1273, 1324, 1375))):
            for i in range(6):
                y = 95 + i * 44 - (1 if i > 3 else 0)
                key('L' + I + str(i + 1) + 'k', lsk[0] + (lsk[1] - lsk[0]) * i / 5, y, 44, 32); key('R' + I + str(i + 1) + 'k', rsk[0] + (rsk[1] - rsk[0]) * i / 5, y, 44, 32)
            for r, ids in enumerate((['DIR', 'PROG', 'PERF', 'INIT', 'DATA'], ['FPLN', 'RAD', 'FUEL', 'SEC', 'ATC'], ['AIRP', 'UP', 'DOWN', 'NEXT'])):
                for i, id in enumerate(ids):
                    key(id + I + 'key', col[i], 404 + r * 53, 62, 42)
            for i in range(29):
                key(f'k{s + 78 + i % 5 * 13}_{147 + i // 5 * 14}', let[i % 5] + (i // 5) * (.9 if not s else -.9), 573 + i // 5 * 55.2, 44, 44)
            for i in range(12):
                r = i // 3
                key(f'k{s + 22 + i % 3 * 14}_{160 + r * 14}', dig[i % 3] + (0 if r < 2 else (5 if not s else 0)), (621, 674, 737, 792)[r], 42, 42)
    for c in ctl[n]:
        if c.get('s'):
            continue
        if c['id'] in grid:
            out[c['id']] = [round(v) for v in grid[c['id']]]; continue
        if c['id'] in HAND[n]:
            out[c['id']] = HAND[n][c['id']]; continue
        if c['a'] or c['f']:
            continue
        hit = [b for b in boxes if abs((b[0] + b[2]) / 2 - c['x']) < 16 and abs((b[1] + b[3]) / 2 - c['y']) < 20 and .6 < (b[2] - b[0]) / c['w'] < 1.5]
        if hit:
            out[c['id']] = [int(v) for v in min(hit, key=lambda b: abs((b[0] + b[2]) / 2 - c['x']) + abs((b[1] + b[3]) / 2 - c['y']))]
        else:
            print(n, 'nicht gemessen:', c['id'])
json.dump(J, open(P + 'flaechen.json', 'w'), indent=1, ensure_ascii=False)
