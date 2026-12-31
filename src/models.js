// Verkehrsflugzeug als ein einziges Netz mit Eckpunktfarben: für geparkte Maschinen, Verkehr und die Aussenansicht. Masse der A320-Familie, freie Bemalung ohne echte Airline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const C = (h) => new THREE.Color(h), paint = (g, f) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const p = g.attributes.position, c = new Float32Array(p.count * 3), mt = new Float32Array(p.count); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, k = typeof f === 'function' ? f(x, y, z) : f; for (let j = 0; j < 3; j++) { k.toArray(c, (i + j) * 3); mt[i + j] = k.mat || 0; } } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mt, 1)); return g; };
export function loft(rings, seg = 20) { // rings: [z, cy, ry, rx]
  const p = [], ix = []; for (const [z, cy, ry, rx = ry] of rings) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; p.push(Math.sin(a) * rx, cy + Math.cos(a) * ry, z); } for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function wing(secs, flip) { // secs: [x, y, Vorderkante z, Tiefe, Dicke]
  const prof = [[0, 0], [0.06, 0.62], [0.3, 1], [0.65, 0.62], [1, 0.04], [0.65, -0.3], [0.3, -0.6], [0.06, -0.45]], n = prof.length, p = [], ix = []; for (const [x, y, z, c, t] of secs) for (const [u, v] of prof) p.push(x * flip, y + v * t * 0.5, z + u * c);
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < n; i++) { const a = s * n + i, b = s * n + ((i + 1) % n), c = a + n, d = b + n; if (flip > 0) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); } const e = (secs.length - 1) * n; for (let i = 1; i < n - 1; i++) if (flip > 0) ix.push(e, e + i, e + i + 1); else ix.push(e, e + i + 1, e + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export const LIVERY = [['#f4f6f8', '#0d3b66'], ['#f2f2ee', '#b3262e'], ['#fbfbfb', '#e08a1e'], ['#eef3f4', '#1f7a5c'], ['#f7f7f9', '#5b3f8c']];
const HULLP = [[-16.1, -0.12, 0.05], [-16.02, -0.12, 0.3], [-15.8, -0.09, 0.58], [-15.4, -0.02, 0.88], [-14.8, 0.1, 1.18], [-14.1, 0.23, 1.44], [-13.2, 0.35, 1.7], [-11.8, 0.43, 1.92], [-10, 0.45, 2.02, 1.97], [6, 0.45, 2.02, 1.97], [10, 0.6, 1.86, 1.8], [14, 0.92, 1.45, 1.38], [18, 1.32, 0.86, 0.8], [21, 1.62, 0.32, 0.3], [21.4, 1.65, 0.12]];
export function airliner({ livery = 0, gear = true, flaps = 0.4, low = false } = {}) {
  const M = (h, mat) => Object.assign(C(h), { mat }), [body, tail] = LIVERY[livery % LIVERY.length].map(C), dark = M('#1a1d22', 5), grey = C('#a9b0b7'), metal = M('#d3d7db', 1), fanMat = M('#1a1d22', 4), pane = M('#10161d', 3), parts = [], seg = low ? 12 : 28;
  parts.push(paint(loft(HULLP, seg), (x, y, z) => (low && z < -14.1 && z > -15.35 && y > 0.6 && y < 1.5 ? pane : z > 11 ? tail : y < -0.9 ? grey : body)));
  for (const s of [-1, 1]) {
    parts.push(paint(wing([[1.4, -0.75, -4.6, 7.1, 0.85], [6.2, -0.35, -1.6, 4.2, 0.5], [16.4, 0.5, 3.4, 1.7, 0.2]], s), metal), paint(wing([[16.4, 0.5, 3.4, 1.7, 0.2], [17.3, 1.3, 4.1, 1.2, 0.12], [17.75, 2.9, 5.1, 0.55, 0.06]], s), tail));
    const f = new THREE.BoxGeometry(9.5, 0.12, 1.1); f.rotateX(flaps * 0.7); f.rotateY(-s * 0.13); f.rotateZ(s * 0.08); f.translate(s * 7, -0.55 - flaps * 0.45, 2.95 + flaps * 0.6); parts.push(paint(f, metal));
    const e = loft([[-2.35, 0, 1.1], [-2.3, 0, 1.2], [-1.4, 0, 1.24], [0.4, 0, 1.12], [1.4, 0, 0.85], [2.1, 0, 0.5], [2.6, 0.02, 0.18]], low ? 10 : 24); e.translate(s * 5.75, -1.38, -4); parts.push(paint(e, (x, y, z) => (z < -6.2 ? metal : z > -2.7 ? grey : body))); const fan = new THREE.CircleGeometry(1.08, low ? 10 : 24); fan.rotateY(Math.PI); fan.translate(s * 5.75, -1.38, -6.1); parts.push(paint(fan, fanMat));
    const py = new THREE.BoxGeometry(0.28, 1.0, 3.6); py.translate(s * 5.75, -0.55, -2.4); parts.push(paint(py, body), paint(wing([[0.5, 1.15, 15.4, 3.4, 0.36], [6.2, 1.75, 18.6, 1.5, 0.14]], s), metal));
    if (gear) { const l = new THREE.CylinderGeometry(0.13, 0.13, 2.4, 8); l.translate(s * 3.8, -1.75, 1.6); parts.push(paint(l, grey)); for (const o of [-0.45, 0.45]) { const w = new THREE.CylinderGeometry(0.58, 0.58, 0.4, low ? 10 : 18); w.rotateZ(Math.PI / 2); w.translate(s * 3.8 + o, -2.77, 1.6); parts.push(paint(w, dark)); } }
  }
  const fin = wing([[0, 0, 0, 5.6, 0.5], [5.9, 0, 5.1, 2, 0.24]], 1); fin.rotateZ(Math.PI / 2); fin.translate(0, 2.0, 13.3); parts.push(paint(fin, tail)); if (gear) { const l = new THREE.CylinderGeometry(0.09, 0.09, 1.9, 8); l.translate(0, -2.0, -11.05); parts.push(paint(l, grey)); for (const o of [-0.22, 0.22]) { const w = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12); w.rotateZ(Math.PI / 2); w.translate(o, -2.97, -11.05); parts.push(paint(w, dark)); } }
  if (!low) { // Fenster, Türen und Cockpitscheiben liegen knapp auf der Aussenhaut
    const ring = (z) => { let i = 1; while (i < HULLP.length - 1 && HULLP[i][0] < z) i++; const a = HULLP[i - 1], b = HULLP[i], t = (z - a[0]) / (b[0] - a[0]), m = (k, d) => (a[k] ?? a[d]) + ((b[k] ?? b[d]) - (a[k] ?? a[d])) * t; return [m(1, 1), m(2, 2), m(3, 2)]; };
    const skin = (z, y, s, o) => { const [cy, ry, rx] = ring(z), q = Math.min(0.999, Math.max(-0.999, (y - cy) / ry)); return [s * (Math.sqrt(1 - q * q) * rx + o), y + q * o, z]; };
    const patch = (z0, z1, y0, y1, s, col, o = 0.015, n = 3) => { const p = []; for (let i = 0; i < n; i++) { const u = y0 + ((y1 - y0) * i) / n, v = y0 + ((y1 - y0) * (i + 1)) / n, A = skin(z0, u, s, o), B = skin(z1, u, s, o), D = skin(z0, v, s, o), E = skin(z1, v, s, o); p.push(...(s > 0 ? [A, D, B, B, D, E] : [A, B, D, B, E, D]).flat()); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); parts.push(paint(Object.assign(g, {}), col)); };
    const glass = M('#161c24', 2), seam = C('#8d959d'), stripe = tail;
    for (const s of [-1, 1]) {
      for (let z = -10.4; z < 11.6; z += 0.533) if (z < -1.5 || z > 0.45) patch(z, z + 0.24, 0.78, 1.12, s, glass);
      for (const z of [-12.35, 12.3]) { patch(z - 0.44, z + 0.44, -0.35, 1.55, s, seam, 0.008, 5); patch(z - 0.39, z + 0.39, -0.3, 1.5, s, body, 0.014, 5); patch(z - 0.1, z + 0.1, 0.95, 1.2, s, glass, 0.02, 1); }
      for (const z of [-0.9, 0.1]) { patch(z - 0.28, z + 0.28, 0.3, 1.35, s, seam, 0.006, 4); patch(z - 0.24, z + 0.24, 0.34, 1.31, s, body, 0.01, 4); patch(z - 0.12, z + 0.12, 0.78, 1.12, s, glass, 0.02, 1); }
      for (let z = -9.9; z < 10.6; z += 0.8) patch(z, z + 0.8, -0.66, -0.5, s, stripe, 0.02, 2);
      for (const [a, b, c] of [[-15.02, -14.45, 0.62], [-14.38, -13.86, 0.7], [-13.78, -13.36, 0.8]]) for (let j = 0; j < 5; j++) { const z = a + ((b - a) * j) / 5, w = (b - a) / 5, [cy, ry] = ring(z); patch(z, z + w, c, Math.min(c + 0.56, cy + ry * 0.93), s, pane, 0.035, 4); }
      const cone = loft([[-6.75, 0, 0.02], [-6.5, 0, 0.2], [-6.15, 0, 0.36]], 14); cone.translate(s * 5.75, -1.38, 0); parts.push(paint(cone, metal));
    }
  }
  return mergeGeometries(parts);
}
