// Ganze Flüge ohne Mensch: Autopilot, Strecke, Leitstrahl und Blindlandung.
import test from 'node:test'; import assert from 'node:assert/strict';
import { airports, loadGround } from './load.js'; import { buildPlane } from '../src/plane.js'; import { buildWind } from '../src/air.js'; import { buildAuto, DET } from '../src/auto.js'; import { buildCopilot } from '../src/copilot.js'; import { buildRoute, runway, local } from '../src/nav.js'; import { FT, NM } from '../src/math.js';
const by = Object.fromEntries(airports.map((a) => [a.id, a])), { ground } = await loadGround();
export function setup(weather = {}) { const w = { wind: { dir: 260, kt: 6 }, aloft: { dir: 270, kt: 25 }, turb: 0.4, qnh: 1013, dT: 0, ...weather }, env = { ground, weather: w }; env.wind = buildWind(w, env).at; const P = buildPlane(env), A = buildAuto(P, env), C = buildCopilot(P, A); return { env, P, A, C }; }
export function fly({ from, to, weather, log, stop }) {
  const s = setup(weather), { P, A, C } = s, dep = runway(by[from[0]], from[1]), arr = runway(by[to[0]], to[1]), route = buildRoute({ from: dep, to: arr }); A.setRoute(route); A.fcu.alt = route.cruise;
  P.place({ x: dep.x, z: dep.z, alt: null, hdg: dep.brg, flaps: 1, gear: 1, fuel: 6500 }); P.parking = false; C.help.fly = true; A.fcu.qnh = s.env.weather.qnh; P.lever = [DET.toga, DET.toga]; let t = 0, rot = false, low = 1e9, maxBank = 0, over = 0, slow = 1e9; const v = P.speeds();
  const dt = 1 / 30; for (; t < 2700 && !(A.route && A.left > 400 * NM); t += dt) {
    if (!A.ap && P.ra < 400 && A.phase === 'takeoff') { if (P.ias > v.vr) rot = true; P.stick.y = rot ? Math.max(-0.5, Math.min(0.6, (A.guid.pitch - P.pitch) * 0.12)) : 0; P.stick.x = 0; P.pedal = P.onGround ? -local(dep, P.pos[0], P.pos[2]).right * 0.02 : 0; } if (!A.ap && P.air && P.ra > 200 && !A.lost?.why && A.phase !== 'goaround') { P.stick.y = P.pedal = 0; A.apOn(); }
    P.step(dt); A.update(dt); C.update(dt);
    if (P.air && t > 60) { maxBank = Math.max(maxBank, Math.abs(P.roll)); over = Math.max(over, P.ias - P.speeds().max); slow = Math.min(slow, P.ias - P.speeds().vls); if (A.i > 2 && (A.left > 4 * NM)) low = Math.min(low, P.ra); }
    if (log && Math.floor(t / log) !== Math.floor((t - dt) / log)) console.log(`${(t / 60).toFixed(1)}min ${A.phase} ${A.lat}/${A.vert}/${A.thr} →${A.next?.name} alt ${P.alt | 0} vs ${P.vs | 0} ias ${P.ias | 0}/${A.target | 0} gs ${P.gs | 0} rest ${(A.left / NM).toFixed(1)} path ${A.path | 0} bank ${P.roll.toFixed(0)} n1 ${P.eng[0].n1 | 0} fl ${P.flapLever} g ${P.gear.toFixed(1)} loc ${A.dev?.loc.toFixed(2)} gs ${A.dev?.gs.toFixed(2)} ra ${P.ra | 0}`);
    if (stop?.(s) || (P.onGround && P.touch && P.gs < 20) || P.strike) break;
  }
  return { ...s, t, arr, low, maxBank, over, slow };
}
const check = (r) => { assert.equal(r.P.strike, null, JSON.stringify(r.P.strike)); assert.ok(r.P.touch, 'gelandet'); const l = local(r.arr, r.P.touch.x, r.P.touch.z); assert.ok(l.along > 100 && l.along < 900, `Aufsetzpunkt ${l.along}`); assert.ok(Math.abs(l.right) < 9, `Ablage ${l.right}`); assert.ok(r.P.touch.vs > -420, `Sinkrate ${r.P.touch.vs}`); assert.ok(r.over < 3, `zu schnell ${r.over}`); assert.ok(r.maxBank < 32); assert.ok(r.low > 900, `Gelände ${r.low}`); };
if (!process.env.NODE_TEST_CONTEXT && process.argv[2]) { const [, , a, b, log] = process.argv, r = fly({ from: a.split('-'), to: b.split('-'), log: +log || 30, weather: process.argv[5] ? JSON.parse(process.argv[5]) : undefined }); console.log({ t: r.t / 60, low: r.low, bank: r.maxBank, over: r.over, slow: r.slow, touch: r.P.touch, strike: r.P.strike, lage: r.P.touch && local(r.arr, r.P.touch.x, r.P.touch.z), fuel: r.P.fuel, moves: r.C.moves }); }
else {
  test('München nach Zürich mit Blindlandung auf 14', () => check(fly({ from: ['EDDM', '26L'], to: ['LSZH', '14'] })));
  test('Salzburg nach München bei Seitenwind', () => check(fly({ from: ['LOWS', '33'], to: ['EDDM', '26R'], weather: { wind: { dir: 350, kt: 18, gust: 26 }, turb: 1 } })));
  test('München nach Innsbruck bis zur Entscheidungshöhe', () => { const r = fly({ from: ['EDDM', '26L'], to: ['LOWI', '26'], stop: ({ A, P }) => A.lost?.why || (A.landMode && P.ra < 150) }); assert.ok(r.A.lost?.why); assert.ok(Math.abs(r.A.dev.loc) < 0.4 && Math.abs(r.A.dev.gs) < 0.6, JSON.stringify(r.A.dev)); assert.ok(r.low > 900, `Gelände ${r.low}`); assert.equal(r.P.flapLever, 4); assert.ok(r.P.gear === 1); });
  test('Föhn-Umkehr: Durchstarten in Innsbruck führt sicher nach oben', () => { let ga = false, low = 1e9; const r = fly({ from: ['EDDM', '26L'], to: ['LOWI', '26'], stop: ({ A, P, C }) => { if (!ga && A.landMode && P.ra < 350) { ga = true; C.lever = null; P.lever = [1, 1]; A.goAround(); } if (ga) low = Math.min(low, P.ra); return ga && P.alt > 7000; } }); assert.ok(ga); assert.ok(low > 150, `tiefster Punkt ${low}`); assert.equal(r.P.strike, null); });
}
