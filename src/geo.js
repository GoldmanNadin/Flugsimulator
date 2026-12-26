// Umrechnung Länge/Breite ↔ Welt (x = Ost, z = Süd in m), transversale Mercatorprojektion wie in tools/geo.py.
import { RAD, sin, cos, atan2, sqrt, hypot, tan, deg360 } from './math.js';
const a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), A = (a / (1 + n)) * (1 + n * n / 4 + n ** 4 / 64), LAT0 = 47.6 * RAD, LON0 = 10.9 * RAD, e = sqrt(f * (2 - f));
const al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], be = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480], de = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15];
const conf = (la) => Math.sinh(Math.atanh(sin(la)) - e * Math.atanh(e * sin(la)));
const M0 = (() => { const xi = Math.atan(conf(LAT0)); let s = xi; al.forEach((k, i) => (s += k * sin(2 * (i + 1) * xi))); return A * s; })();
export function toWorld(lat, lon) {
  const t = conf(lat * RAD), l = lon * RAD - LON0, xi = atan2(t, cos(l)), eta = Math.atanh(sin(l) / sqrt(1 + t * t)); let E = eta, N = xi;
  al.forEach((k, i) => { const j = 2 * (i + 1); E += k * cos(j * xi) * Math.sinh(j * eta); N += k * sin(j * xi) * Math.cosh(j * eta); }); return [A * E, M0 - A * N];
}
export function toLatLon(x, z) {
  const xi = (M0 - z) / A, eta = x / A; let X = xi, Y = eta; be.forEach((k, i) => { const j = 2 * (i + 1); X -= k * sin(j * xi) * Math.cosh(j * eta); Y -= k * cos(j * xi) * Math.sinh(j * eta); });
  const chi = Math.asin(sin(X) / Math.cosh(Y)); let la = chi; de.forEach((k, i) => (la += k * sin(2 * (i + 1) * chi))); return [la / RAD, (LON0 + atan2(Math.sinh(Y), cos(X))) / RAD];
}
export const VAR = 4;                                                                     // Missweisung in Grad Ost, für die Region gerundet
export const convergence = (x) => (x / 6371000 / RAD) * tan(LAT0);                          // Gitterkurs + Konvergenz = rechtweisend (nahe 47.6 N)
export const magnetic = (grid, x) => deg360(grid + convergence(x) - VAR);
export const gridOf = (mag, x) => deg360(mag - convergence(x) + VAR);
export const bearing = (ax, az, bx, bz) => deg360(atan2(bx - ax, az - bz) / RAD);
export const dist = (ax, az, bx, bz) => hypot(bx - ax, bz - az);
export const ahead = (x, z, brg, d, right = 0) => [x + sin(brg * RAD) * d + cos(brg * RAD) * right, z - cos(brg * RAD) * d + sin(brg * RAD) * right];
