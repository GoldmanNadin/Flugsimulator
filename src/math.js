// Kleine Rechenhelfer ohne Abhängigkeiten, damit Physik und Tests ohne Browser laufen.
export const { sin, cos, tan, atan2, asin, abs, sqrt, PI, hypot, exp, pow, sign, floor, round } = Math;
export const RAD = PI / 180, KT = 0.514444, FT = 0.3048, NM = 1852, G = 9.80665, FPM = FT / 60;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const toward = (v, goal, step) => v + clamp(goal - v, -step, step);
export const wrap = (a) => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };          // −π…π
export const deg360 = (d) => ((d % 360) + 360) % 360;
export const diff = (a, b) => deg360(a - b + 180) - 180;                                                   // Winkelunterschied in Grad
export const pad = (n, l = 3) => String(Math.abs(Math.round(n))).padStart(l, '0');
export function table(xs, ys, x) { // lineare Kennlinie
  if (x <= xs[0]) return ys[0]; for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return lerp(ys[i - 1], ys[i], (x - xs[i - 1]) / (xs[i] - xs[i - 1])); return ys[ys.length - 1];
}
// Quaternion [x,y,z,w] dreht Körper- in Weltachsen. Körper wie in Three.js: x rechts, y oben, −z vorn.
export const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export function qrot(q, x, y, z) { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; }
export const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
export function euler(q) { // Kurs (rechtweisend, Nord = −z), Längsneigung, Querneigung in rad
  const f = qrot(q, 0, 0, -1), r = qrot(q, 1, 0, 0), u = qrot(q, 0, 1, 0); const pitch = asin(clamp(f[1], -1, 1)), hdg = atan2(f[0], -f[2]);
  return { hdg, pitch, roll: atan2(-r[1], u[1]) };
}
export function fromEuler(hdg, pitch, roll) {
  const y = [0, sin(-hdg / 2), 0, cos(hdg / 2)], x = [sin(pitch / 2), 0, 0, cos(pitch / 2)], z = [0, 0, sin(-roll / 2), cos(roll / 2)]; return qmul(qmul(y, x), z);
}
let seed = 1; export const srand = (s) => { seed = s >>> 0 || 1; };
export const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const gauss = () => sqrt(-2 * Math.log(rnd() + 1e-9)) * cos(2 * PI * rnd());
