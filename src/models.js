// Verkehrsflugzeug als ein einziges Netz: für geparkte Maschinen, Verkehr und die Aussenansicht. Masse der A320neo-Familie, freie Bemalung ohne echte Airline.
// Fenster, Türen, Cockpitscheiben und Lackfugen zeichnet das Material in src/lack.js direkt auf die Haut.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const C = (h, mat = 0) => Object.assign(new THREE.Color(h), { mat });
export const AIRLINE = { name: 'Appenzell Air', blau: ['#f7f8fa', '#0b3a78', '#5aa9e0'], rot: ['#f7f7f5', '#c8141e', '#0a7a3c'] }; // die eigene Fluglinie: Rumpf, Hauptfarbe, zweite Farbe
export const LIVERY = [['#f4f6f8', '#0b2f57'], ['#f2f2ee', '#a81f2a'], ['#fbfbfb', '#d9780f'], ['#eef3f4', '#146b4c'], ['#f7f7f9', '#4d3380']];
function paint(g, f, acc) { // f: Farbe oder Funktion der Lage. mat sagt dem Material, was es ist.
  if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); const p = g.attributes.position, n = p.count, c = new Float32Array(n * 3), a = new Float32Array(n * 3), mt = new Float32Array(n);
  for (let i = 0; i < n; i += 3) { const at = (q) => (q.call(p, i) + q.call(p, i + 1) + q.call(p, i + 2)) / 3, k = typeof f === 'function' ? f(at(p.getX), at(p.getY), at(p.getZ), i / 3) : f; for (let j = 0; j < 3; j++) { k.toArray(c, (i + j) * 3); acc.toArray(a, (i + j) * 3); mt[i + j] = k.mat || 0; } }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('acc', new THREE.BufferAttribute(a, 3)); g.setAttribute('mat', new THREE.BufferAttribute(mt, 1)); return g;
}
export function loft(rings, seg = 20) { // rings: [z, Mitte y, halbe Höhe, halbe Breite]; abnehmendes z zeigt nach innen
  const p = [], ix = []; for (const [z, cy, ry, rx = ry] of rings) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; p.push(Math.sin(a) * rx, cy + Math.cos(a) * ry, z); } for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < seg; i++) { const a = r * (seg + 1) + i, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal, v = new THREE.Vector3(); for (let r = 0; r < rings.length; r++) { const a = r * (seg + 1), b = a + seg; v.fromBufferAttribute(N, a).add(new THREE.Vector3().fromBufferAttribute(N, b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } return g;
}
// Flügelprofil (Tiefe, Höhe) von der Hinterkante oben um die Nase nach unten zurück
const FOIL = [[1, 0.02], [0.8, 0.27], [0.6, 0.48], [0.4, 0.6], [0.22, 0.58], [0.1, 0.44], [0.04, 0.29], [0.01, 0.14], [0, 0], [0.01, -0.12], [0.04, -0.22], [0.1, -0.3], [0.22, -0.38], [0.4, -0.4], [0.6, -0.27], [0.8, -0.08], [1, -0.02]], THIN = FOIL.filter((_, i) => i % 2 === 0);
function wing(secs, side, foil) { // secs: [x, y, Vorderkante z, Tiefe, Dicke]. Die Dicke steht senkrecht auf dem Verlauf, darum darf der Flügel nach oben biegen.
  const n = foil.length, p = [], ix = []; secs.forEach(([x, y, z, c, t], i) => { const a = secs[Math.max(0, i - 1)], b = secs[Math.min(secs.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; for (const [u, v] of foil) p.push((x + nx * v * t) * side, y + ny * v * t, z + u * c); });
  for (let s = 0; s < secs.length - 1; s++) for (let i = 0; i < n - 1; i++) { const a = s * n + i, b = a + 1, c = a + n, d = c + 1; if (side > 0) ix.push(a, b, c, b, d, c); else ix.push(a, c, b, b, c, d); } const e = (secs.length - 1) * n; for (let i = 1; i < n - 1; i++) if (side > 0) ix.push(e, e + i, e + i + 1); else ix.push(e, e + i + 1, e + i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
// Rumpf: [z, Oberkante, Unterkante, halbe Breite]
const SHAPE = [[-16.12, -0.3, -0.34, 0.02], [-16.08, -0.1, -0.52, 0.22], [-15.96, 0.08, -0.7, 0.41], [-15.7, 0.3, -0.89, 0.64], [-15.3, 0.54, -1.05, 0.88], [-14.8, 0.8, -1.19, 1.1], [-14.35, 1.04, -1.29, 1.27], [-13.8, 1.46, -1.38, 1.45], [-13.2, 1.86, -1.45, 1.61], [-12.4, 2.16, -1.52, 1.77], [-11.4, 2.36, -1.56, 1.9], [-10.2, 2.46, -1.57, 1.97], [-9, 2.47, -1.57, 1.975], [7.5, 2.47, -1.57, 1.975], [9.2, 2.47, -1.47, 1.965], [11, 2.47, -1.14, 1.9], [13, 2.45, -0.55, 1.72], [15, 2.41, 0.06, 1.44], [17, 2.34, 0.67, 1.08], [19, 2.24, 1.24, 0.69], [20.6, 2.13, 1.63, 0.36], [21.4, 2.06, 1.76, 0.2]];
function hull(low) { // weiche Kurve durch die Stützstellen
  const out = [], K = low ? 2 : 5, tan = (k, i) => { const a = SHAPE[Math.max(0, i - 1)], b = SHAPE[Math.min(SHAPE.length - 1, i + 1)], m = SHAPE[i]; const l = i ? (m[k] - a[k]) / (m[0] - a[0]) : 0, r = i < SHAPE.length - 1 ? (b[k] - m[k]) / (b[0] - m[0]) : 0; return i === 0 ? r : l * r <= 0 ? 0 : (2 * l * r) / (l + r); };
  for (let i = 0; i < SHAPE.length - 1; i++) { const A = SHAPE[i], B = SHAPE[i + 1], h = B[0] - A[0]; for (let j = 0; j < (h > 5 ? 8 : K); j++) { const t = j / (h > 5 ? 8 : K), f = (k) => { const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * A[k] + (t3 - 2 * t2 + t) * h * tan(k, i) + (3 * t2 - 2 * t3) * B[k] + (t3 - t2) * h * tan(k, i + 1); }; const up = f(1), dn = f(2); out.push([A[0] + h * t, (up + dn) / 2, (up - dn) / 2, f(3)]); } }
  const e = SHAPE.at(-1); out.push([e[0], (e[1] + e[2]) / 2, (e[1] - e[2]) / 2, e[3]]); return out;
}
export const ENGINE = [5.75, -1.42]; // Achse des Triebwerks
export function airliner({ livery = 0, gear = true, flaps = 0.4, low = false } = {}) {
  const [b, t, tip = t] = AIRLINE[livery] ? [AIRLINE[livery][0], AIRLINE[livery][1], AIRLINE[livery][livery === 'rot' ? 2 : 1]] : LIVERY[livery % LIVERY.length], body = C(b, 6), tail = C(t), white = C(b), rubber = C('#17181b', 5), grey = C('#aab0b6'), wingC = C('#b4bac0'), metal = C('#d6dade', 1), steel = C('#8f8a84', 1), fan = C('#1a1d22', 4), dark = C('#0b0c0e', 5), parts = [], foil = low ? THIN : FOIL, add = (g, c) => parts.push(paint(g, c, tail)), move = (g, x, y, z) => { g.translate(x, y, z); return g; };
  add(loft(hull(low), low ? 18 : 48), body);
  add(move(new THREE.CircleGeometry(0.16, 12), 0, 1.91, 21.41), dark);
  // Verkleidung zwischen Rumpf und Flügel
  add(loft([[-7.6, -0.95, 0.3, 1.2], [-7, -0.98, 0.62, 1.72], [-6, -0.98, 0.79, 1.98], [-4.4, -0.98, 0.88, 2.16], [-1, -0.98, 0.91, 2.22], [2.6, -0.98, 0.88, 2.16], [4.6, -0.98, 0.76, 1.94], [6, -0.98, 0.6, 1.62], [7.4, -1, 0.36, 1.1]], low ? 12 : 32), grey);
  for (const s of [-1, 1]) {
    // Tragfläche mit Knick in der Hinterkante, dann der hochgebogene Sharklet
    const W = [[1.2, -1.12, -4.95, 7.0, 0.92], [2.1, -1.04, -4.5, 6.3, 0.82], [4.2, -0.84, -3.43, 5.1, 0.64], [6.4, -0.62, -2.3, 3.95, 0.48], [9.5, -0.27, -0.72, 3.1, 0.34], [13, 0.2, 1.06, 2.32, 0.25], [16.2, 0.7, 2.7, 1.62, 0.17]], S = [[16.2, 0.7, 2.7, 1.62, 0.17], [16.75, 0.83, 2.99, 1.5, 0.15], [17.2, 1.08, 3.3, 1.36, 0.13], [17.5, 1.45, 3.66, 1.22, 0.11], [17.68, 1.95, 4.12, 1.04, 0.09], [17.82, 2.6, 4.72, 0.82, 0.07], [17.93, 3.2, 5.3, 0.56, 0.04]], n = foil.length, nose = (i) => { const k = Math.floor(i / 2) % (n - 1), m = (foil[k][0] + foil[k + 1][0]) / 2; return m; };
    add(wing(W, s, foil), (x, y, z, i) => (nose(i) < (low ? 0.06 : 0.11) && Math.abs(x) > 2.4 ? metal : wingC)); add(wing(S, s, foil), C(tip));
    // Klappen: fahren nach hinten und unten
    for (const [x0, y0, z0, c0, x1, y1, z1, c1] of [[2.3, -1.12, 0.62, 1.25, 6.35, -0.7, 0.62, 1.05], [6.5, -0.68, 0.66, 1.05, 12.6, 0.1, 2.44, 0.78]]) { const g = wing([[x0, 0, 0, c0, 0.2], [x1, 0, z1 - z0, c1, 0.15]], 1, THIN), a = flaps * 0.62, p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = (x - x0) / (x1 - x0), y = p.getY(i), z = p.getZ(i) - (z1 - z0) * k; p.setXYZ(i, x * s, y0 + (y1 - y0) * k + 0.06 - flaps * 0.34 + y * Math.cos(a) - z * Math.sin(a), z0 + (z1 - z0) * k + flaps * 0.75 + z * Math.cos(a) + y * Math.sin(a)); } if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; } g.computeVertexNormals(); add(g, wingC); }
    for (const [x, y, z, l] of [[4.1, -1.1, 0.6, 3.3], [8.4, -0.62, 0.6, 3.0], [12, -0.12, 1.9, 2.6]]) { const q = loft([[-l / 2, 0.05, 0.02], [-l * 0.36, 0, 0.17, 0.13], [-l * 0.1, -0.03, 0.24, 0.17], [l * 0.2, -0.03, 0.19, 0.14], [l * 0.5, 0.02, 0.02]], low ? 6 : 14); q.rotateX(flaps * 0.16); add(move(q, s * x, y - 0.04 - flaps * 0.1, z + 0.5), wingC); }
    // Triebwerk: Einlauf mit Tiefe, blanke Lippe, Heissgasdüse
    const [ex, ey] = ENGINE, seg = low ? 14 : 44, E = (r, c) => add(move(loft(r.map(([z, q]) => [z, 0, q]), seg), s * ex, ey, 0), c);
    E([[-6.62, 1.06], [-6.6, 1.11], [-6.52, 1.16], [-6.36, 1.21], [-6.2, 1.235]], metal); E([[-6.2, 1.235], [-5.7, 1.28], [-5, 1.3], [-4.2, 1.28], [-3.4, 1.2], [-2.75, 1.08], [-2.35, 0.99]], white); E([[-5.55, 1.0], [-6.2, 0.985], [-6.4, 0.99]], grey); E([[-6.4, 0.99], [-6.5, 1.0], [-6.6, 1.03], [-6.62, 1.06]], metal);
    const f = new THREE.CircleGeometry(1.0, seg); f.rotateY(Math.PI); add(move(f, s * ex, ey, -5.56), fan); E([[-6.12, 0.015], [-6.02, 0.12], [-5.8, 0.26], [-5.56, 0.34]], C('#2a2c30', 7));
    E([[-2.35, 0.99], [-2.6, 0.95]], dark); const back = new THREE.CircleGeometry(0.97, seg); add(move(back, s * ex, ey, -2.6), dark); E([[-2.7, 0.76], [-2.1, 0.7], [-1.5, 0.56], [-1.2, 0.48]], steel); add(move(new THREE.CircleGeometry(0.48, seg), s * ex, ey, -1.25), dark); E([[-1.4, 0.34], [-0.9, 0.24], [-0.4, 0.03]], steel);
    add(move(loft([[-5.4, 0, 0.03], [-5, -0.02, 0.18, 0.1], [-4, -0.05, 0.38, 0.17], [-2.4, -0.12, 0.52, 0.2], [-0.8, -0.06, 0.4, 0.19], [0.8, 0.05, 0.2, 0.12], [1.9, 0.12, 0.02]], low ? 6 : 16), s * ex, -0.34 - 0.36, 0), white);
    // Höhenleitwerk
    add(wing([[0.5, 1.28, 15.7, 3.9, 0.42], [1.2, 1.35, 16.1, 3.55, 0.34], [6.0, 1.86, 18.85, 1.5, 0.14], [6.22, 1.89, 19.05, 1.2, 0.08]], s, foil), (x, y, z, i) => (nose(i) < 0.08 ? metal : wingC));
    if (gear) { // Hauptfahrwerk mit Felgen, Federbein und Klappe
      const l = new THREE.CylinderGeometry(0.15, 0.12, 2.3, low ? 6 : 14), k = new THREE.CylinderGeometry(0.07, 0.07, 1.9, 6), door = new THREE.BoxGeometry(0.05, 1.45, 0.85); k.rotateZ(s * 0.85); add(move(l, s * 3.8, -1.7, 1.6), metal); add(move(k, s * 3.1, -1.35, 1.6), grey); add(move(door, s * 4.2, -1.55, 1.6), white);
      for (const o of [-0.46, 0.46]) { const w = new THREE.TorusGeometry(0.42, 0.165, low ? 6 : 12, low ? 12 : 28), r = new THREE.CylinderGeometry(0.33, 0.33, 0.24, low ? 10 : 20); w.scale(1, 1, 1.15); w.rotateY(Math.PI / 2); r.rotateZ(Math.PI / 2); add(move(w, s * 3.8 + o, -2.765, 1.6), rubber); add(move(r, s * 3.8 + o, -2.765, 1.6), grey); }
    }
  }
  // Seitenleitwerk mit Übergang zum Rumpf
  add(wing([[0, 2.2, 10.9, 7.75, 0.3], [0, 2.52, 12.35, 6.35, 0.5], [0, 2.95, 13.05, 5.72, 0.52], [0, 5.4, 15.15, 3.92, 0.38], [0, 7.7, 17.1, 2.28, 0.24], [0, 8.02, 17.5, 1.86, 0.14]], 1, foil), AIRLINE[livery] ? white : tail);
  if (gear) { const l = new THREE.CylinderGeometry(0.1, 0.08, 1.7, low ? 6 : 12); add(move(l, 0, -2.0, -11.05), metal); for (const s of [-1, 1]) { add(move(new THREE.BoxGeometry(0.03, 0.5, 0.8), s * 0.36, -1.76, -11.7), white); const w = new THREE.TorusGeometry(0.275, 0.105, low ? 6 : 10, low ? 10 : 22), r = new THREE.CylinderGeometry(0.2, 0.2, 0.15, 14); w.rotateY(Math.PI / 2); r.rotateZ(Math.PI / 2); add(move(w, s * 0.25, -2.97, -11.05), rubber); add(move(r, s * 0.25, -2.97, -11.05), grey); if (!low) { const q = new THREE.CylinderGeometry(0.09, 0.07, 0.1, 12); q.rotateX(Math.PI / 2); add(move(q, s * 0.16, -1.75, -11.2), metal); } } }
  if (!low) for (const [y, z, h] of [[2.45, -8.2, 0.34], [2.46, -2.6, 0.26], [2.46, 5.4, 0.34], [-1.57, -9.4, -0.3], [-1.56, 8.2, -0.26]]) add(wing([[0, y - Math.sign(h) * 0.05, z, 0.42, 0.05], [0, y + h, z + 0.2, 0.2, 0.03]].sort((a, b) => a[1] - b[1]), 1, THIN), white);
  return mergeGeometries(parts);
}
