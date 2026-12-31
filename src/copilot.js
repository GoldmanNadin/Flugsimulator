// Der Copilot: übernimmt auf Wunsch Klappen, Fahrwerk, Schubhebel und Eingaben am Autopilot-Panel, so wie es im echten Zweimann-Cockpit abläuft.
import { NM, toward } from './math.js';
import { DET } from './auto.js';
export const FLAPS = ['0', '1', '2', '3', 'FULL'];

export function buildCopilot(P, A) {
  const C = { limit: null, help: { flaps: true, gear: true, levers: false, fcu: true, fly: false }, said: null, moves: [], lever: null };
  const say = (t, key) => { if (C.lastKey === key) return; C.lastKey = key; C.said = { t, at: P.time, key }; C.moves.push(t); };
  const flap = (n) => { if (P.flapLever !== n) { P.flapLever = n; say(n > (C.last ?? 0) ? `Klappen ${FLAPS[n]}` : n ? `Klappen auf ${FLAPS[n]} einfahren` : 'Klappen eingefahren', 'flap' + n + A.phase); C.last = n; C.wait = P.time + 4; } };
  C.levers = (v) => { C.lever = v; };
  C.update = (dt) => {
    const v = P.speeds(), all = C.help.fly, H = C.help, left = A.left ?? 1e9, up = A.phase === 'takeoff' || A.phase === 'goaround' || A.phase === 'climb' || A.phase === 'descent' && left > 18 * NM && P.vs > -300;
    if (C.lever != null) { for (const i of [0, 1]) P.lever[i] = toward(P.lever[i], C.lever, dt * 0.7); if (Math.abs(P.lever[0] - C.lever) < 0.001 && Math.abs(P.lever[1] - C.lever) < 0.001) C.lever = null; }
    // Vergessener Schub beim Aufsetzen: Sonst hüpft das Flugzeug über die ganze Bahn. Vollgas heisst Durchstarten und bleibt.
    const idle = A.phase === 'approach' && P.lever[0] > 0.03 && P.lever[0] < DET.flx && C.lever == null; C.low = idle && (P.touch || P.ra < 15) ? (C.low || 0) + dt : 0;
    if (H.fcu && C.low > 2) { C.lever = 0; C.low = 0; A.note = { t: 'Der Copilot nimmt den Schub auf 0', at: P.time }; }
    if ((C.wait || 0) > P.time) return; if (C.wait > P.time + 60) C.wait = 0;
    if ((H.gear || all) && P.air && up && P.gearLever && P.ra > 80 && P.vs > 250) { P.gearLever = 0; say('Positive Steigrate, Fahrwerk ein', 'gearup' + A.phase); }
    if ((H.flaps || all) && P.air && A.phase === 'goaround' && P.flapLever === 4 && P.vs > -200) flap(3);
    if ((H.flaps || all) && P.air && P.ra > 1200 && up) { if (P.flapLever > 1 && P.ias > v.f + 2) flap(1); else if (P.flapLever === 1 && P.ias > v.s + 4) flap(0); }
    if ((H.levers || all) && A.lvrClb && C.lever == null) { C.lever = DET.clb; say('Schubhebel auf CLIMB', 'clb' + A.phase); }
    // Nach einer Tempowarnung bleiben Hebel und Bremsklappen leicht vergessen: Mit Autopilot stellt der Copilot sie zurück.
    if ((H.fcu || all) && A.ap && P.air && P.ra > 1500 && C.lever == null && !A.guard && A.thr !== 'THR IDLE') {
      if (P.brakeLever > 0 && P.ias < A.target - 5) { P.brakeLever = 0; A.note = { t: 'Der Copilot hat die Bremsklappen wieder eingefahren', at: P.time }; }
      if (P.lever[0] <= 0.05 && P.lever[1] <= 0.05 && P.eng.some((q) => q.on && !q.fail) && P.ias < A.target - 12) { if (!A.athr) A.athrOn(); C.lever = DET.clb; A.note = { t: 'Zu langsam: Der Copilot stellt die Schubhebel wieder auf CL', at: P.time }; }
    }
    const app = A.phase === 'approach' || (A.phase === 'descent' && left < A.decel && A.route);
    const gsOn = A.vert?.startsWith('G/S'); if (app && P.air && P.vs < 900) {
      if (H.flaps || all) {
        const f = P.flapLever, gs = gsOn, tight = left < A.faf + 3 * NM && P.ias > A.target + 22;
        if (f === 0 && P.ias < 222 && P.ias < A.target + 14 || f === 0 && P.ias < 226 && tight) flap(1); else if (f === 1 && P.ias < 197 && (left < 10.5 * NM || gs)) flap(2); else if (f === 2 && P.ias < 180 && P.gearLever && P.gear > 0.5) flap(3); else if (f === 3 && P.ias < 172 && (left < 6 * NM || P.ra < 2200)) flap(4);
      }
      if ((H.gear || all) && !P.gearLever && P.flapLever >= 2 && P.ias < 245 && (left < 7.8 * NM || P.ra < 2300 || (gsOn && A.rwy.gs > 3.4)) || (H.gear || all) && !P.gearLever && P.ias < 240 && left < 7 * NM) { P.gearLever = 1; P.spoilArmed = true; if (!P.autobrake) P.autobrake = A.rwy?.len < 2300 ? 2 : A.rwy?.len < 2900 ? 2 : 1; say('Fahrwerk aus, Bremsklappen scharf', 'geardown'); C.wait = P.time + 3; }
    }
    if (all && P.air && P.flapLever < 4 && !P.floor) { const fast = P.ias > A.target + 14 && (A.vert === 'DES' || A.vert?.startsWith('G/S') || app) || (A.vert === 'DES' && (A.vdev || 0) > 500); if (fast && P.brakeLever === 0) { P.brakeLever = P.ias > 230 ? 1 : 0.5; say('Bremsklappen', 'sb' + A.phase); } else if (!fast && P.brakeLever && P.ias < A.target + 5) { P.brakeLever = 0; } } else if (all && P.air) P.brakeLever = 0;
    if ((H.fcu || all) && A.route && P.air) {
      const top = Math.min(A.route.cruise, C.limit ?? 1e5); // höher nur mit Freigabe
      if (A.phase === 'cruise' && A.tod != null && A.tod < 3 * NM && A.route.to) { const faf = A.route.legs.find((l) => l.star)?.alt ?? 5000, low = Math.max(A.route.legs.filter((l) => l.star).at(-1)?.alt ?? faf, A.phase === 'cruise' && C.limit != null ? C.limit : 0); A.fcu.alt = low; A.pushAlt(); say(`Sinkflug auf ${low} Fuss`, 'des'); }
      if (A.vert === 'ALT' && A.phase === 'climb' && A.fcu.alt < top && A.fcu.vs == null) { A.fcu.alt = top; A.pushAlt(); say(`Weiter steigen auf ${top} Fuss`, 'climb' + top); }
      if (app && !A.app && A.rwy?.ils && left < A.faf + 7 * NM && (A.ap || A.fd) && A.fcu.hdg == null && P.ra > 1200 && A.i >= A.route.legs.length - 2 - (left < A.faf + 5 * NM ? 1 : 0)) { A.appr(); say('Anflug scharf geschaltet', 'appr'); }
      const std = A.indicated() > 5400 && P.vs > 0 && !A.fcu.std, low = A.indicated() < 7000 && P.vs < 0 && A.fcu.std; if (std) { A.fcu.std = true; say('Höhenmesser auf Standard', 'std'); } if (low) { A.fcu.std = false; say(`Höhenmesser auf ${A.fcu.qnh}`, 'qnh'); }
    }
    if (all && P.air && A.ap && (A.landMode || app) && P.ra < 22 && P.lever[0] > 0) { P.lever[0] = P.lever[1] = 0; }
    if (all && P.onGround && P.touch) { if (P.gs > 70) P.lever[0] = P.lever[1] = P.spoil > 0.5 ? -0.75 : 0; else if (P.lever[0] < 0) P.lever[0] = P.lever[1] = 0; }
  };
  return C;
}
