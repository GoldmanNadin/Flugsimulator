// Verkehrsflugzeug als ein einziges Netz mit Eckpunktfarben: für geparkte Maschinen, Verkehr und die Aussenansicht. Masse der A320-Familie, freie Bemalung ohne echte Airline.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const C = (h) => new THREE.Color(h), paint = (g, f) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, k = typeof f === 'function' ? f(x, y, z) : f; for (let j = 0; j < 3; j++) k.toArray(c, (i + j) * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
export function loft(rings, seg = 20) { // rings: [z, cy, ry, rx]
  const p = [], ix = []; for (const [z, cy, ry, rx = ry] of rings) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; p.push(Math.sin(a) * rx, cy + Math.cos(a) * ry, z); } for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export function wing(secs, flip) { // secs: [x, y, Vorderkante z, Tiefe, Dicke]
  const prof = [[0, 0], [0.06, 0.62], [0.3, 1], [0.65, 0.62], [1, 0.04], [0.65, -0.3], [0.3, -0.6], [0.06, -0.45]], n = prof.length, p = [], ix = []; for (const [x, y, z, c, t] of secs) for (const [u, v] of prof) p.push(x * flip, y + v * t * 0.5, z + u * c);
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < n; i++) { const a = s * n + i, b = s * n + ((i + 1) % n), c = a + n, d = b + n; if (flip > 0) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); } const e = (secs.length - 1) * n; for (let i = 1; i < n - 1; i++) if (flip > 0) ix.push(e, e + i, e + i + 1); else ix.push(e, e + i + 1, e + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
export const LIVERY = [['#f4f6f8', '#0d3b66'], ['#f2f2ee', '#b3262e'], ['#fbfbfb', '#e08a1e'], ['#eef3f4', '#1f7a5c'], ['#f7f7f9', '#5b3f8c']];
const HULLP = [[-16.1, 0.05, 0.05], [-15.8, 0.08, 0.42], [-15.2, 0.12, 0.8], [-14.2, 0.24, 1.25], [-13, 0.36, 1.62], [-11.6, 0.43, 1.88], [-10, 0.45, 2.02, 1.97], [6, 0.45, 2.02, 1.97], [10, 0.6, 1.86, 1.8], [14, 0.92, 1.45, 1.38], [18, 1.32, 0.86, 0.8], [21, 1.62, 0.32, 0.3], [21.4, 1.65, 0.12]];
export function airliner({ livery = 0, gear = true, flaps = 0.4, low = false } = {}) {
  const [body, tail] = LIVERY[livery % LIVERY.length].map(C), dark = C('#1a1d22'), grey = C('#a9b0b7'), metal = C('#c9ced3'), parts = [], seg = low ? 12 : 28;
  parts.push(paint(loft(HULLP, seg), (x, y, z) => (z < -14.1 && z > -15.35 && y > 0.75 && y < 1.5 ? dark : !low && Math.abs(y - 0.95) < 0.17 && z > -11.5 && z < 13.5 && Math.floor(z * 1.9) % 2 === 0 ? C('#27303a') : z > 11 ? tail : y < -0.9 ? grey : body)));
  for (const s of [-1, 1]) {
    parts.push(paint(wing([[1.4, -0.75, -4.6, 7.1, 0.85], [6.2, -0.35, -1.6, 4.2, 0.5], [16.4, 0.5, 3.4, 1.7, 0.2]], s), metal), paint(wing([[16.4, 0.5, 3.4, 1.7, 0.2], [17.3, 1.3, 4.1, 1.2, 0.12], [17.75, 2.9, 5.1, 0.55, 0.06]], s), tail));
    const f = new THREE.BoxGeometry(9.5, 0.12, 1.1); f.rotateX(flaps * 0.7); f.rotateY(-s * 0.13); f.rotateZ(s * 0.08); f.translate(s * 7, -0.55 - flaps * 0.45, 2.95 + flaps * 0.6); parts.push(paint(f, metal));
    const e = loft([[-2.35, 0, 1.1], [-2.3, 0, 1.2], [-1.4, 0, 1.24], [0.4, 0, 1.12], [1.4, 0, 0.85], [2.1, 0, 0.5], [2.6, 0.02, 0.18]], low ? 10 : 24); e.translate(s * 5.75, -1.38, -4); parts.push(paint(e, (x, y, z) => (z < -6.2 ? metal : z > -2.7 ? grey : body))); const fan = new THREE.CircleGeometry(1.08, low ? 10 : 24); fan.rotateY(Math.PI); fan.translate(s * 5.75, -1.38, -6.1); parts.push(paint(fan, dark));
    const py = new THREE.BoxGeometry(0.28, 1.0, 3.6); py.translate(s * 5.75, -0.55, -2.4); parts.push(paint(py, body), paint(wing([[0.5, 1.15, 15.4, 3.4, 0.36], [6.2, 1.75, 18.6, 1.5, 0.14]], s), metal));
    if (gear) { const l = new THREE.CylinderGeometry(0.13, 0.13, 2.4, 8); l.translate(s * 3.8, -1.75, 1.6); parts.push(paint(l, grey)); for (const o of [-0.45, 0.45]) { const w = new THREE.CylinderGeometry(0.58, 0.58, 0.4, low ? 10 : 18); w.rotateZ(Math.PI / 2); w.translate(s * 3.8 + o, -2.77, 1.6); parts.push(paint(w, dark)); } }
  }
  const fin = wing([[0, 0, 0, 5.6, 0.5], [5.9, 0, 5.1, 2, 0.24]], 1); fin.rotateZ(Math.PI / 2); fin.translate(0, 2.0, 13.3); parts.push(paint(fin, tail)); if (gear) { const l = new THREE.CylinderGeometry(0.09, 0.09, 1.9, 8); l.translate(0, -2.0, -11.05); parts.push(paint(l, grey)); for (const o of [-0.22, 0.22]) { const w = new THREE.CylinderGeometry(0.38, 0.38, 0.22, 12); w.rotateZ(Math.PI / 2); w.translate(o, -2.97, -11.05); parts.push(paint(w, dark)); } }
  const g = mergeGeometries(parts); g.computeVertexNormals && 0; return g;
}
