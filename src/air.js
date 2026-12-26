// Luft: Normatmosphäre, Wind mit Höhenprofil, Böen, Aufwind am Hang und Scherwind.
import { clamp, cos, exp, gauss, hypot, KT, FT, pow, RAD, sin, smooth, sqrt } from './math.js';

export function atmosphere(h, dT = 0) { // h in m über Meer, Druck bei Normdruck; dT = Abweichung von der Normtemperatur
  const t = h < 11000 ? 288.15 - 0.0065 * h : 216.65, p = h < 11000 ? 101325 * pow(t / 288.15, 5.25588) : 22632 * exp(-(h - 11000) / 6341.6), T = t + dT;
  return { p, T, rho: p / (287.05 * T), a: sqrt(1.4 * 287.05 * T) };
}
export const CALM = { wind: { dir: 270, kt: 0, gust: 0 }, aloft: { dir: 270, kt: 0 }, turb: 0, qnh: 1013, dT: 0 };
export function casFrom(tas, air) { // angezeigte Geschwindigkeit aus Staudruck, mit Verdichtung
  const m = tas / air.a, qc = air.p * (pow(1 + 0.2 * m * m, 3.5) - 1); return 340.294 * sqrt(5 * (pow(qc / 101325 + 1, 1 / 3.5) - 1));
}
export function tasFrom(cas, air) { const qc = 101325 * (pow(1 + 0.2 * (cas / 340.294) ** 2, 3.5) - 1); return air.a * sqrt(5 * (pow(qc / air.p + 1, 1 / 3.5) - 1)); }

export function buildWind(weather, world) {
  const f = { u: 0, v: 0, w: 0, gu: 0 }, out = [0, 0, 0]; let clock = 0, gust = 0, gustGoal = 0, next = 3;
  return {
    get gust() { return gust; },
    // Wind am Ort in Weltachsen (Richtung, in die er weht), agl = Höhe über Grund in m
    at(dt, x, y, z, agl, tas) {
      const s = weather.wind, a = weather.aloft || s; clock += dt;
      if (clock > next) { gustGoal = s.gust ? (s.gust - s.kt) * clamp(0.5 + gauss() * 0.45, -0.3, 1) : 0; next = clock + 2 + 5 * Math.abs(gauss()); }
      gust += (gustGoal - gust) * Math.min(1, dt * 0.7);
      const low = pow(clamp(agl, 1, 300) / 10, 0.14), k = smooth(200, 2200, agl), near = Math.max(0, s.kt + gust * (1 - k)) * Math.min(low, 1.6);
      const d1 = s.dir * RAD, d2 = a.dir * RAD, vx = -(sin(d1) * near * (1 - k) + sin(d2) * a.kt * k) * KT, vz = (cos(d1) * near * (1 - k) + cos(d2) * a.kt * k) * KT;
      // Böigkeit nach Dryden: gefiltertes Rauschen, Länge wächst mit der Höhe
      const L = clamp(agl, 25, 530), V = Math.max(tas, 20), sig = (weather.turb || 0) * (weather.turbAt ? weather.turbAt(y, agl) : 1), c = Math.min(1, (V / L) * dt), n = sig * sqrt(2 * c);
      f.u += -f.u * c + n * gauss(); f.v += -f.v * c + n * gauss(); f.w += -f.w * Math.min(1, c * 2) + n * 1.05 * gauss();
      out[0] = vx + f.u; out[1] = f.w * smooth(0, 60, agl); out[2] = vz + f.v;
      if (world && weather.hills) { // Hangaufwind und Föhnwellen: Wind folgt dem Gelände
        const e = 220, hx = (world.ground(x + e, z) - world.ground(x - e, z)) / (2 * e), hz = (world.ground(x, z + e) - world.ground(x, z - e)) / (2 * e);
        out[1] += clamp((vx * hx + vz * hz) * weather.hills * exp(-agl / 900), -9, 9);
      }
      if (weather.burst) { // Fallböe: aussen Gegenwind, in der Mitte Abwind, dahinter Rückenwind
        const b = weather.burst, dx = x - b.x, dz = z - b.z, r = hypot(dx, dz), q = r / b.r, ring = 1.65 * q * exp(-q * q), low2 = exp(-agl / 450);
        const s2 = (b.kt * KT * ring * low2) / Math.max(r, 1); out[0] += dx * s2 * 1.6; out[2] += dz * s2 * 1.6; out[1] -= b.kt * KT * 0.55 * exp(-q * q * 1.2) * clamp(agl / 300, 0, 1);
      }
      return out;
    },
    shake: f,
  };
}
export const toFeet = (m) => m / FT;
