// Prüft das Flugmodell gegen bekannte Leistungsdaten des A320neo (rund 65 t).
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildPlane } from '../src/plane.js'; import { atmosphere, buildWind, casFrom, tasFrom } from '../src/air.js'; import { clamp, FT, KT } from '../src/math.js';

const mk = (weather = {}, ground = () => 0) => { const w = { wind: { dir: 270, kt: 0 }, aloft: { dir: 270, kt: 0 }, turb: 0, ...weather }, e = { ground, weather: w }; e.wind = buildWind(w, e).at; return buildPlane(e); };
const run = (P, t, f) => { for (let i = 0; i < t * 60; i++) { f?.(i / 60); P.step(1 / 60); } };
const between = (v, a, b, what) => assert.ok(v >= a && v <= b, `${what}: ${v} nicht in ${a}…${b}`);
const air = (P, o = {}) => { P.place({ x: 0, z: 0, alt: 10000 * FT, hdg: 0, ias: 250, ...o }); P.athr = P.lever[0]; return P; };

test('Normatmosphäre und Fahrt', () => { between(atmosphere(0).rho, 1.22, 1.23, 'Dichte'); between(atmosphere(10363).T, 220, 222, 'Temperatur FL340'); const a = atmosphere(10363); between(tasFrom(270 * KT, a) / KT, 440, 460, 'TAS'); between(casFrom(tasFrom(200, a), a), 199.9, 200.1, 'Umkehrung'); });
test('Richtgeschwindigkeiten passen zum Gewicht', () => { const v = mk().speeds(); between(v.vref, 126, 138, 'Vref'); between(v.vr, 132, 146, 'VR'); between(v.dot, 195, 212, 'Green Dot'); assert.ok(v.v1 < v.vr && v.vr < v.v2); });
test('Startstrecke und Steigen', () => {
  const P = mk(); P.place({ x: 0, z: 0, alt: null, hdg: 0, flaps: 1, gear: 1 }); P.parking = false; P.lever = [1, 1]; const v = P.speeds(); let off = null;
  run(P, 60, () => { P.stick.y = P.ias > v.vr && P.pitch < 14 ? 0.55 : 0; if (P.air && !off) off = -P.pos[2]; if (P.ra > 50) P.gearLever = 0; });
  between(off, 950, 1500, 'Abheben nach m'); between(P.vs, 2300, 5000, 'Steigrate'); assert.equal(P.strike, null);
});
test('Startabbruch: Autobremse MAX bremst von selbst', () => {
  const stop = (ab) => { const P = mk(); P.place({ x: 0, z: 0, alt: null, hdg: 0, flaps: 1, gear: 1 }); P.parking = false; P.spoilArmed = true; P.autobrake = ab; P.lever = [1, 1]; let n = 0; while (P.ias < 110 && n++ < 3600) P.step(1 / 60); assert.ok(!P.autoBraking, 'bremst nicht beim Beschleunigen'); P.lever = [0, 0]; const z = P.pos[2]; run(P, 30); return { d: z - P.pos[2], gs: P.gs }; };
  const max = stop(3), off = stop(0); assert.ok(max.gs < 3, `steht nicht: ${max.gs}`); between(max.d, 250, 700, 'Bremsweg'); assert.ok(off.gs > 30, 'ohne Autobremse rollt er weiter');
});
test('Steigleistung lässt mit der Höhe nach', () => {
  const at = (alt, ias) => { const P = air(mk(), { alt: alt * FT, ias }); P.athr = null; P.lever = [0.88, 0.88]; let sum = 0; run(P, 60, () => { sum += (P.ias - ias) * 0.3; P.auto = { roll: 0, vs: 2000 + (P.ias - ias) * 60 + sum }; }); return P.vs; };
  between(at(15000, 300), 2000, 3300, 'FL150'); between(at(33000, 272), 100, 1100, 'FL330');
});
test('Reiseflug: Verbrauch und Anstellwinkel', () => { const P = air(mk(), { alt: 34000 * FT, ias: 270 }); P.auto = { roll: 0, vs: 0 }; run(P, 5); between(P.eng[0].ff * 7200, 1800, 2600, 'kg/h'); between(P.alpha, 1.5, 3.5, 'Anstellwinkel'); between(P.mach, 0.76, 0.8, 'Mach'); });
test('Leerlaufsinkflug gleitet etwa 1:16 bis 1:24', () => { const P = air(mk()); P.athr = null; P.lever = [0, 0]; let vs = -1500; run(P, 60, () => { vs += (P.ias - 250) * 0.5; P.auto = { roll: 0, vs }; }); between(P.gs * 101.27 / -P.vs, 15, 25, 'Gleitzahl'); });
test('Fly-by-Wire hält Lage und Bahn ohne Eingabe', () => { const P = air(mk()); run(P, 40); between(P.alt, 9950, 10050, 'Höhe'); between(Math.abs(P.roll), 0, 0.3, 'Querlage'); });
test('Schräglage: höchstens 67°, losgelassen zurück auf 33°', () => { const P = air(mk()); let top = 0; run(P, 12, () => { P.stick.x = 1; top = Math.max(top, P.roll); }); between(top, 60, 68, 'Maximum'); P.stick.x = 0; run(P, 10); between(P.roll, 28, 34, 'danach'); });
test('Überziehschutz und Alpha-Floor', () => { const P = air(mk(), { ias: 200 }); P.athr = 0; let worst = 0; run(P, 45, () => { P.stick.y = 1; worst = Math.max(worst, P.alpha / P.alphaMax); }); assert.ok(P.floor, 'Alpha-Floor gibt vollen Schub'); assert.ok(worst < 1.02); assert.ok(P.alt > 9900); });
test('Ohne Schutz reisst die Strömung ab', () => { const P = air(mk(), { ias: 180 }); P.law = 'direct'; P.athr = 0; let stall = false; run(P, 40, () => { P.stick.y = 1; stall ||= P.stall; }); assert.ok(stall); assert.ok(P.vs < -1500); });
test('Triebwerksausfall dreht die Nase, das Pedal hält dagegen', () => {
  const go = (ped, yaw) => { const P = mk(); P.place({ x: 0, z: 0, alt: 1500 * FT, hdg: 0, ias: 170, flaps: 1 }); P.assist.yaw = yaw; P.lever = [1, 1]; run(P, 5); P.eng[0].fail = true; run(P, 15, () => { P.pedal = ped; }); return P; };
  const a = go(0, false), b = go(0.18, false), c = go(0, true); assert.ok(a.beta > 2, `schiebt ${a.beta}`); assert.ok(Math.abs(b.beta) < a.beta - 1, `Pedal hilft ${b.beta}`); assert.ok(Math.abs(c.beta) < 1.5, 'Hilfe gleicht aus');
});
const land = (P, { ab = 2, rev = 1, flare = true } = {}) => {
  P.place({ x: 0, z: 0, alt: 500 * FT, hdg: 0, ias: P.speeds().vapp, gamma: -3, flaps: 4, gear: 1 }); P.spoilArmed = true; P.parking = false; P.autobrake = ab; P.auto = { roll: 0, gamma: -3 }; P.athr = P.lever[0]; let z = null;
  for (let t = 0; t < 150 && !(P.onGround && P.gs < 1); t += 1 / 60) { if (P.ra < 60) P.auto = null; if (P.ra < 25) P.lever = P.onGround && rev ? [-1, -1] : [0, 0]; P.stick.y = !P.onGround && flare && P.ra < 28 ? clamp((-P.vs - 60 - P.ra * 18) * 0.0022, 0, 1) : 0; if (P.onGround && z == null) z = P.pos[2]; P.step(1 / 60); }
  return { vs: P.touch.vs, roll: z - P.pos[2], P };
};
test('Landung: weich mit Abfangen, hart ohne, Bremsweg real', () => { const a = land(mk()), b = land(mk(), { flare: false }); between(-a.vs, 60, 330, 'Sinkrate'); between(a.roll, 750, 1200, 'Ausrollen MED'); assert.ok(-b.vs > 600); assert.equal(a.P.strike, null); });
test('Nässe verlängert den Bremsweg', () => { const a = land(mk(), { ab: 3, rev: 0 }), b = land(mk({ grip: 0.45 }), { ab: 3, rev: 0 }); assert.ok(b.roll > a.roll * 1.15, `${a.roll} → ${b.roll}`); });
test('Rollen am Boden: Leerlauf schiebt an, Bugrad lenkt, Bremse hält', () => { const P = mk(); P.place({ x: 0, z: 0, alt: null, hdg: 0, flaps: 0, gear: 1 }); P.parking = false; run(P, 60); between(P.gs, 2, 16, 'Rolltempo'); run(P, 8, () => { P.tiller = 1; }); assert.ok(P.hdg > 20 && P.hdg < 180); P.brakes = [1, 1]; run(P, 6); assert.ok(P.gs < 0.2); });
test('Klappen und Fahrwerk brauchen Zeit', () => { const P = air(mk(), { ias: 180 }); P.flapLever = 4; P.gearLever = 1; run(P, 5); assert.ok(P.flap < 2 && P.gear < 0.6); run(P, 25); assert.ok(P.flap === 5 && P.gear === 1); });
