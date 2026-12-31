// Autoflug: Streckenrechner (FMS), Autopilot, Schubregler (A/THR) und Leitbalken (FD) nach Airbus-Art.
import { abs, asin, atan2, clamp, cos, diff, FT, G, KT, NM, RAD, sin, sqrt, tan, table } from './math.js';
import { ahead, bearing, dist, gridOf, magnetic } from './geo.js';
import { deviation, local, pathAlt, SINK } from './nav.js';
export const DET = { idle: 0, clb: 0.88, flx: 0.94, toga: 1 };

export function buildAuto(P, env) {
  const A = {
    ap: false, ap1: false, ap2: false, apWait: 0, exped: false, athr: false, athrArmed: false, fd: true, lat: null, vert: null, latArm: null, vertArm: [], thr: '', phase: 'preflight', route: null, i: 1, rwy: null, app: false, landMode: false,
    fcu: { spd: null, hdg: null, alt: 5000, vs: null, std: false, qnh: 1013 }, // null = vom Rechner geführt (Punkt-Anzeige)
    guid: { roll: 0, gamma: 0 }, target: 0, v: null, dev: null, note: null, off: 0, decel: 17 * NM, todo: null, dh: 200, toga: false, energy: 0, box: [0, 0],
  };
  let acc = 0, lastIas = 0, lastTas = 0, e = 0, cruiseSeen = false, gaLeg = null, vsHold = 0, flareIn = 0;
  A.memory = v => v ? ([acc,lastIas,lastTas,e,cruiseSeen,gaLeg,vsHold,flareIn] = v) : [acc,lastIas,lastTas,e,cruiseSeen,gaLeg,vsHold,flareIn];
  const say = (t) => { A.note = { t, at: P.time }; };
  A.indicated = () => P.alt + ((A.fcu.std ? 1013.25 : A.fcu.qnh) - (env.weather?.qnh ?? 1013)) * 27.3;
  A.magHdg = () => magnetic(P.hdg, P.pos[0]); A.magTrk = () => magnetic(P.track, P.pos[0]);
  A.setRoute = (r) => { A.route = r; A.i = 1; A.rwy = r?.to || null; A.dh = r?.to?.dh || 200; A.faf = r?.to ? r.legs.at(-1).d : 0; A.app = false; cruiseSeen = false; };
  A.direct = (i) => { const l = A.route?.legs; if (!l || !l[i]) return; l[i - 1] = { ...(l[i - 1] || {}), name: 'T-P', x: P.pos[0], z: P.pos[2], alt: undefined, dep: false, rwy: null, pa: l[i - 1]?.pa ?? A.route.cruise }; l[i].d = dist(P.pos[0], P.pos[2], l[i].x, l[i].z); A.i = i; if (A.fcu.hdg == null) A.lat = 'NAV'; };

  // ---- Bedienung ----
  A.apOn = (n = 1) => { if (A.ap) { // Zweiter Autopilot nur im Anflug zusammen mit dem ersten, sonst wechselt die Führung
    if (A.app) A.ap1 = A.ap2 = true; else { A.ap1 = n === 1; A.ap2 = n === 2; } return true; } if (P.ra < 100 || !P.air) return say('Autopilot geht erst ab 100 Fuss über Grund'), false; if (abs(P.roll) > 45 || P.stall) return say('Erst das Flugzeug beruhigen'), false; if (A.off) return false; A.ap = true; A.ap1 = n === 1; A.ap2 = n === 2; if (!A.lat) A.pullHdg(A.magHdg()); if (!A.vert) A.pullVs(Math.round(P.vs / 100) * 100); return true; };
  A.apOff = (why) => { A.ap1 = A.ap2 = false; if (A.ap) { A.ap = false; P.auto = null; A.lost = why ? { why, t: P.time } : { t: P.time }; } };
  A.apKey = (n) => { if (!A.ap) return A.apOn(n); if (A['ap' + n]) { if (A.ap1 && A.ap2) A['ap' + n] = false; else A.apOff(); } else A.apOn(n); };
  A.expedite = () => { if (A.exped) { A.exped = false; return; } if (!P.air || abs(A.fcu.alt - A.indicated()) < 800) return say('EXPED: erst eine andere Höhe einstellen'); A.pullAlt(); A.exped = true; }; // so steil wie möglich zur gewählten Höhe
  A.athrOn = () => { A.athr = true; A.athrArmed = false; A.lever = P.leverFor ? clamp(P.leverFor(P.eng[0].n1), 0, 1) : 0.4; }; A.athrOff = () => { if (A.athr) A.athrLost = P.time; A.athr = A.athrArmed = false; P.athr = null; };
  A.pullHdg = (h) => { A.fcu.hdg = Math.round((h ?? A.magHdg()) % 360); A.lat = 'HDG'; A.latArm = A.app ? 'LOC' : null; };
  A.pushHdg = () => { if (!A.route) return say('Keine Strecke geladen'); A.fcu.hdg = null; if (P.air) { if (P.ra > 30) A.lat = 'NAV'; } else A.latArm = 'NAV'; };
  A.pullSpd = (s) => { A.fcu.spd = Math.round(s ?? P.ias); }; A.pushSpd = () => { A.fcu.spd = null; };
  A.pullAlt = () => { A.fcu.vs = null; A.vert = A.fcu.alt > A.indicated() ? 'OP CLB' : 'OP DES'; dropGs(); }; A.pushAlt = () => { A.fcu.vs = null; if (A.lat !== 'NAV') return A.pullAlt(); A.vert = A.fcu.alt > A.indicated() ? 'CLB' : 'DES'; dropGs(); };
  A.pullVs = (v) => { A.fcu.vs = clamp(v ?? Math.round(P.vs / 100) * 100, -6000, 6000); A.vert = 'V/S'; dropGs(); }; A.pushVs = () => A.pullVs(0);
  const dropGs = () => { if (A.vertArm[0] !== 'G/S') A.vertArm = A.app ? ['G/S'] : []; };
  A.appr = () => { if (A.lat === 'LOC' || A.lat === 'LOC*' || A.app) { A.app = false; A.latArm = null; A.vertArm = []; if (A.lat?.startsWith('LOC')) A.pullHdg(); if (A.vert?.startsWith('G/S')) A.pullVs(); return; } if (!A.rwy?.ils) return say('Für diese Bahn gibt es keine Landehilfe'); if (P.ra < 400) return say('Der Anflug lässt sich erst ab 400 Fuss über Grund vorwählen'); A.app = true; A.latArm = 'LOC'; A.vertArm = ['G/S']; if (A.phase !== 'approach') A.phase = 'approach'; };
  A.goAround = () => { A.app = false; A.landMode = false; A.latArm = null; A.vertArm = []; A.lat = 'GA TRK'; A.gaTrk = A.rwy ? A.rwy.brg : P.track; A.vert = 'SRS'; A.phase = 'goaround'; A.fcu.hdg = A.fcu.spd = null; A.v2ga = Math.max(P.ias, P.speeds().vapp); gaLeg = null; say('Durchstarten: Autopilot und Leitbalken führen nach oben'); };
  A.around = () => { // Platzrunde zurück zum selben Anflug
    const r = A.rwy; if (!r || !A.route) return; const legs = A.route.legs, k = legs.findIndex((l) => l.star), all = legs.slice(k < 0 ? -1 : k).filter((l) => !/^(B|GA)/.test(l.name)), fk = all.findLastIndex((l) => l.star), fi = all[fk], star = r.ap === 'LOWI' || !fi ? all : [{ ...fi, name: 'GA4', ...(([x, z]) => ({ x, z }))(ahead(fi.x, fi.z, r.brg, -3 * NM)) }, ...all.slice(fk)], p = [P.pos[0], P.pos[2]], dir = r.brg, first = star[0], mk = (name, x, z, alt) => ({ name, x, z, alt, star: true });
    const up = ahead(...r.end, dir, (r.ap === 'LOWI' ? 5 : 2.5) * NM), n = [{ name: 'T-P', x: p[0], z: p[1] }]; if (local(r, ...p).along < local(r, ...up).along - 2500) n.push(mk('GA1', ...up));
    // Gegenanflug auf der Seite mit den niedrigeren Bergen, mindestens 1.500 Fuss darüber
    const side = (s) => { const a = ahead(...up, dir, 0, s * 5.5 * NM), b = ahead(first.x, first.z, dir, -1 * NM, s * 5.5 * NM); let top = 0; for (let k = 0; k <= 24; k++) for (const w of [-2500, 0, 2500]) { const q = k / 24, x = ahead(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, dir, 0, w); top = Math.max(top, env.ground?.(...x) ?? 0); } for (const e of [a, b]) for (let k = 0; k <= 6; k++) { const c = e === a ? up : [first.x, first.z]; top = Math.max(top, env.ground?.(e[0] + (c[0] - e[0]) * k / 6, e[1] + (c[1] - e[1]) * k / 6) ?? 0); } return top / FT; };
    const hi = r.ap === 'LOWI' ? [0, 0] : [side(1), side(-1)], s = Math.abs(hi[0] - hi[1]) < 300 ? (local(r, ...p).right > 0 ? 1 : -1) : hi[0] < hi[1] ? 1 : -1, safe = Math.max(first.alt || 5000, Math.ceil((Math.min(...hi) + 1500) / 500) * 500);
    if (r.ap !== 'LOWI') { n.push(mk('GA2', ...ahead(...up, dir, 0, s * 5.5 * NM), safe), mk('GA3', ...ahead(first.x, first.z, dir, -1 * NM, s * 5.5 * NM), safe)); }
    A.route.legs = [...n, ...star.map((l) => ({ ...l }))]; A.route.legs.forEach((l, i, a) => { if (i) l.d = dist(a[i - 1].x, a[i - 1].z, l.x, l.z); }); for (let i = A.route.legs.length - 1; i >= 0; i--) { const w = A.route.legs[i], q = A.route.legs[i + 1]; w.pa = w.alt ?? (q ? Math.min(A.route.cruise, q.pa + (q.d / NM) * SINK) : A.route.cruise); }
    A.i = 1; if (A.fcu.hdg == null) A.lat = 'NAV'; A.phase = 'descent'; cruiseSeen = true;
  };

  // ---- Richtfahrt des Rechners ----
  function managed() {
    const s = (A.v = P.speeds()), alt = A.indicated(), l = P.flapLever; if (A.phase === 'takeoff') return P.eng.some((q) => q.fail || !q.on) ? s.v2 + 2 : s.v2 + 10; if (A.phase === 'goaround') return Math.max(A.v2ga || s.vapp, s.vls + 3);
    if (A.phase === 'approach' || (A.phase === 'descent' && A.left < A.decel && A.route)) return l === 0 ? s.dot : l === 1 ? s.s : l === 2 ? s.f : l === 3 ? Math.max(s.vapp + 6, s.vls) : s.vapp + clamp((env.weather?.wind.kt || 0) / 3 - 5, 0, 10);
    const lim = alt < 10000 ? 250 : A.phase === 'climb' || A.phase === 'cruise' ? 300 : alt < 10500 ? 250 : 290, m = (0.78 * P.airNow.a) / KT, cas = m * sqrt(P.airNow.rho / 1.225) * (1 - 0.02) * (1 + 0.125 * 0.6084 * (1 - P.airNow.p / 101325));
    return Math.min(lim, cas, s.vfe - 5, P.gearLever ? 275 : 400);
  }
  // Rollbefehl zu einer Linie: Kurs in Gitter-Grad, xtk = Ablage nach rechts in m
  const steer = (course, xtk, soft = 1) => { const V = Math.max(P.gs * KT, 60), cut = clamp(xtk / (V * 22 * soft), -0.75, 0.75) / RAD, want = course - cut, err = diff(want, P.track); return clamp(atan2(V * clamp(err * 0.13, -3, 3) * RAD, G) / RAD, -A.bankMax, A.bankMax); };
  const cross = (a, b) => { const brg = bearing(a.x, a.z, b.x, b.z), dx = P.pos[0] - a.x, dz = P.pos[2] - a.z, s = sin(brg * RAD), c = cos(brg * RAD); return { brg, xtk: dx * c + dz * s, left: dist(a.x, a.z, b.x, b.z) - (dx * s - dz * c) }; };

  A.update = (dt) => {
    if (dt <= 0) return; const ias = P.ias, alt = A.indicated(), V = Math.max(P.tas * KT, 40); acc += ((ias - lastIas) / dt - acc) * Math.min(1, dt * 0.9); lastIas = ias; A.trend = acc * 10;
    e += (sin(P.gamma * RAD) + (((P.tas - lastTas) / dt) * KT) / G - e) * Math.min(1, dt * 0.22); lastTas = P.tas; A.energy = e; A.bankMax = P.eng.some((q) => !q.on || q.fail) && ias < P.speeds().dot ? 15 : P.ias < P.speeds().vls + 8 && P.phase === 'takeoff' ? 15 : 25;
    const R = A.route, legs = R?.legs, L = P.lever, top = Math.max(L[0], L[1]), v = P.speeds(); A.v = v;
    // Phasen
    if (A.phase === 'preflight' && !P.air && top >= DET.flx - 0.01 && P.flapLever > 0) { A.phase = 'takeoff'; A.lat = A.rwyDep ? 'RWY' : null; A.vert = 'SRS'; A.latArm = R ? 'NAV' : null; if (R && A.fcu.hdg != null && P.ias < 40) { A.fcu.hdg = null; } A.athrArmed = true; A.toBrg = P.hdg; }
    if (A.phase === 'takeoff') { if (P.air && P.ra > 30 && A.latArm === 'NAV') { A.lat = 'NAV'; A.latArm = null; } if (P.air && P.ra > 1500) { A.phase = 'climb'; if (A.vert === 'SRS') A.vert = A.lat === 'NAV' ? 'CLB' : 'OP CLB'; } if (!P.air && top < 0.05) { A.phase = 'preflight'; A.vert = A.lat = null; } }
    if (A.phase === 'goaround' && P.ra > 1500) { A.phase = 'climb'; A.vert = 'OP CLB'; }
    if (A.phase !== 'goaround' && A.phase !== 'takeoff' && P.air && top >= DET.toga - 0.01 && P.flapLever >= 1 && P.ra < 3000 && !P.floor && (A.phase === 'approach' || A.landMode)) A.goAround();
    if (R && P.air) {
      // Streckenfortschritt mit Kurvenvorausschau
      let n = legs[A.i], p = legs[A.i - 1]; if (n) {
        let c = cross(p, n); const nx = legs[A.i + 1], turn = nx ? diff(bearing(n.x, n.z, nx.x, nx.z), c.brg) : 0, rad = (V * V) / (G * tan(22 * RAD)), lead = n.over ? 0 : Math.min(rad * tan(Math.min(abs(turn), 120) * RAD / 2) + V * 2, 14000, nx && A.i > 1 ? Math.max(nx.d * 0.6, V * 3) : 14000);
        if (nx && (c.left < lead || (A.lat !== 'NAV' && c.left < 0) || (A.lat?.startsWith('LOC') && c.left < 1500))) { A.i++; n = nx; p = legs[A.i - 1]; c = cross(p, n); }
        A.xtk = c.xtk; A.legLeft = Math.max(0, c.left); A.legBrg = c.brg; let left = A.lat === 'NAV' ? Math.max(0, c.left) : dist(P.pos[0], P.pos[2], n.x, n.z); for (let k = A.i + 1; k < legs.length; k++) left += legs[k].d; A.left = left; A.path = pathAlt(R, A.i, A.legLeft); A.next = n;
        A.nextPath = pathAlt(R, A.i, Math.max(0, A.legLeft - 60)); if (A.i < 2 && !cruiseSeen) A.path = R.cruise;
        const toTop = abs(R.cruise - alt) < 300; if (toTop && A.phase === 'climb') { A.phase = 'cruise'; cruiseSeen = true; } A.tod = R.to ? A.left - todLeft(R) : 1e9;
        if (A.phase === 'climb' && A.i > 1 && A.tod < 0 && P.ra > 1500 && alt > A.path - 1500) { A.phase = 'cruise'; cruiseSeen = true; } // noch im Steigflug, aber der Sinkflug müsste schon beginnen
        if ((A.phase === 'cruise' || A.phase === 'climb') && A.vert?.includes('DES')) A.phase = 'descent'; A.decel = (A.faf || 9 * NM) + 8 * NM; if (A.phase === 'descent' && A.left < A.decel) A.phase = 'approach';
      }
    } else if (!R && P.air && A.phase === 'climb' && A.vert === 'ALT') A.phase = 'cruise';
    if (A.exped && (!/^OP/.test(A.vert || '') || !(A.ap || A.fd))) A.exped = false; if (!A.ap) A.ap1 = A.ap2 = false; else if (!A.ap1 && !A.ap2) A.ap1 = true;
    A.target = A.exped ? (A.vert === 'OP CLB' ? v.dot : Math.min(330, v.max - 12)) : A.fcu.spd ?? managed();
    // Nie schneller zielen, als Klappen, Fahrwerk und Machzahl erlauben. Sonst käme die Warnung OVERSPEED immer wieder.
    A.target = Math.min(A.target, v.max - 5, P.mach > 0.6 ? ias * 0.8 / P.mach : 999); A.guard = P.air && ias > v.max - 1 || A.guard && ias > v.max - 12;
    if (P.air && A.vert === 'V/S' && A.fcu.vs < 0 && ias > v.max + 1 && (A.ap || A.fd)) { if (A.fcu.alt < A.indicated()) { A.fcu.vs = null; A.vert = 'OP DES'; } else A.pullVs(0); say('Zu schnell: Der Autopilot sinkt jetzt flacher und hält das Tempo'); }
    const d = A.rwy ? (A.dev = deviation(A.rwy, ...P.pos)) : (A.dev = null);
    // Leitstrahl einfangen
    if (A.app && d) {
      const ang = diff(P.track, A.rwy.brg); if (A.latArm === 'LOC' && abs(d.loc) < 2.4 && abs(ang) < 115 && d.d > 1500) { const close = (P.gs * KT * abs(sin(ang * RAD))) * 14; if (abs(d.xtk) < Math.max(close, 160)) { A.lat = 'LOC*'; A.latArm = null; } }
      if (A.lat === 'LOC*' && abs(d.loc) < 0.35 && abs(ang) < 6) A.lat = 'LOC'; if (A.vertArm[0] === 'G/S' && A.lat?.startsWith('LOC') && d.d > 1500 && d.gs > -0.45 && d.gs < 1.5) { A.vert = 'G/S*'; A.vertArm = []; } if (A.vert === 'G/S*' && abs(d.gs) < 0.3) A.vert = 'G/S';
      if (A.vert === 'G/S' && A.lat === 'LOC' && P.ra < 400) A.landMode = true;
    }
    if (P.touch && A.landMode && P.onGround) { A.lat = 'ROLL OUT'; A.vert = null; }
    // ---- Höhe halten und einfangen ----
    const goal = A.fcu.alt, miss = goal - alt; let g = A.guid.gamma; const gammaOf = (vs) => asin(clamp((vs * FT) / 60 / V, -0.35, 0.35)) / RAD;
    const holding = ['OP CLB', 'CLB', 'OP DES', 'DES', 'V/S', 'SRS'].includes(A.vert); if (holding && P.air && P.ra > 300 && sameWay(P.vs, miss) && abs(miss) < Math.max(80, abs(P.vs) * 0.21)) { A.vert = 'ALT*'; A.holdAt = goal; if (A.phase === 'goaround') A.phase = 'climb'; }
    if (A.vert === 'ALT*' && abs(miss) < 25) A.vert = 'ALT'; if (A.vert === 'ALT*' && A.holdAt !== goal) A.pullVs();
    const speedPitch = (dir) => { const want = clamp((A.target - ias) * 0.07, -0.8, 1.1), k = (want * KT * (P.tas / Math.max(ias, 60))) / G, s = e - k; return asin(clamp(dir > 0 ? Math.max(s, 0.25 * Math.max(e, 0.01)) : Math.min(s, -0.006), -0.12, 0.29)) / RAD; };
    switch (A.vert) {
      case 'SRS': g = clamp(speedPitch(1), 0.5, 15); if (!P.air) g = 8; break;
      case 'OP CLB': case 'CLB': g = speedPitch(1); break; case 'OP DES': g = speedPitch(-1); break;
      case 'DES': if (A.path != null) { const over = alt - A.path, slope = (A.path - A.nextPath) / 60, vs = -slope * P.gs * KT * 60 - clamp(over * 3.2, -1200, 1100); A.vdev = over; g = gammaOf(over < -900 ? Math.max(vs, -1000) : vs); if (ias > A.target + 12 && ias > v.max - 22) g = Math.max(g, speedPitch(-1)); } else g = speedPitch(-1); break;
      case 'V/S': vsHold += clamp(A.fcu.vs - vsHold, -400 * dt, 400 * dt); g = gammaOf(vsHold); if (ias < v.vls - 2 && A.fcu.vs > 0) g = Math.min(g, speedPitch(1)); break;
      case 'ALT*': case 'ALT': g = gammaOf(clamp(miss * 5, -1800, 1800)); break;
      case 'G/S*': case 'G/S': { const h = P.pos[1] - 3.1 - d.path, dive = -P.gs * KT * tan(A.rwy.gs * RAD); g = atan2(dive - clamp(h * 0.09, -3.5, 3.5) + (P.vel[1] - dive) * 0, Math.max(P.gs * KT, 40)) / RAD; break; }
      default: break;
    }
    if (A.vert !== 'V/S') vsHold = P.vs; if (!A.vert && P.air) g = A.guid.gamma;
    // ---- Seitlich ----
    let roll = 0; const course = A.fcu.hdg != null ? gridOf(A.fcu.hdg, P.pos[0]) + diff(P.track, P.hdg) : P.track;
    if (A.lat === 'NAV' && R && legs[A.i]) roll = steer(A.legBrg, A.xtk); else if (A.lat === 'HDG') roll = steer(course, 0); else if (A.lat?.startsWith('LOC') && d) roll = steer(A.rwy.brg, d.xtk, P.ra < 800 ? 0.75 : 1); else if (A.lat === 'GA TRK') roll = steer(A.gaTrk, 0); else if (A.lat === 'RWY') roll = P.ra < 30 ? 0 : steer(A.toBrg, 0);
    // ---- Blindlandung: Abfangen, Ausrichten, Ausrollen ----
    let yaw = 0, gain = 0.75; A.derot = false;
    if (A.landMode && A.rwy.cat === 3 && P.air) {
      if (P.ra < 55 || A.vert === 'FLARE') { if (A.vert !== 'FLARE') { A.vert = 'FLARE'; flareIn = P.vs; } g = gammaOf(-clamp(P.ra * 13.5 + 95, 95, -flareIn)); gain = 1.15; }
      if (P.ra < 34) { yaw = clamp(diff(A.rwy.brg, P.hdg) * 0.11, -1, 1); roll = clamp(-d.xtk * 0.25 - (P.beta || 0) * 0.35, -4, 4); }
    } else if (A.landMode && A.ap && P.air && P.ra < (A.rwy.cat ? 80 : 190)) { A.apOff('Diese Bahn hat keine Blindlandung. Jetzt landest du von Hand.'); }
    if (A.lat === 'ROLL OUT') { yaw = 0; roll = 0; const h = diff(A.rwy.brg, P.hdg) - clamp(d.xtk * 0.35, -4, 4); P.pedal = A.ap ? clamp(h * 0.12, -0.6, 0.6) : P.pedal; if (P.gs < 25 && A.ap) { A.ap = false; P.auto = null; P.pedal = 0; } }
    A.guid = { roll, gamma: g, pitch: clamp(P.pitch + (g - P.gamma) * 1.2, -12, 19) }; P.auto = A.ap ? (A.lat === 'ROLL OUT' ? { roll: 0, derot: true, yaw: 0 } : { roll, gamma: g, gain, yaw }) : null;
    // ---- Schubregler ----
    const lvr = top; A.lvr = lvr >= DET.toga - 0.01 ? 'TOGA' : lvr >= DET.flx - 0.015 ? 'FLX' : lvr >= DET.clb - 0.02 ? 'CLB' : lvr < 0 ? 'REV' : lvr < 0.02 ? 'IDLE' : 'MAN';
    if (A.apWait && P.air && P.ra > 130) { const n = A.apWait; A.apWait = 0; if (!A.ap) A.apOn(n); }
    if (A.athrArmed && P.air && lvr <= DET.clb + 0.01 && lvr > 0.05) A.athrOn(); if (A.athr && lvr <= 0.02 && (P.onGround || P.ra < 60)) { A.athr = false; P.athr = null; } if (P.floor && !A.athr && P.eng[0].on) A.athr = true;
    if (A.athr && !P.floor) {
      const climb = ['OP CLB', 'CLB', 'SRS'].includes(A.vert), des = A.vert === 'OP DES' || (A.vert === 'DES' && (A.vdev ?? 0) > -60 && ias > A.target - 3); if (lvr > DET.clb + 0.01) { P.athr = null; A.thr = A.lvr === 'TOGA' ? 'MAN TOGA' : 'MAN FLX'; }
      else if (climb && !A.guard && (A.ap || A.fd)) { P.athr = A.lever = 0.88; A.thr = 'THR CLB'; } else if (des && (A.ap || A.fd)) { P.athr = A.lever = Math.max(0, A.lever - dt * 0.12); A.thr = A.lever < 0.02 ? 'THR IDLE' : 'SPEED'; if (A.thr === 'SPEED') A.thr = 'THR IDLE'; }
      else { const want = clamp((A.target - ias) * 0.14, -1.4, 1.6); if (A.vert === 'FLARE' && P.ra < 30) A.lever = Math.max(0, A.lever - dt * 0.35); else A.lever = clamp(A.lever + clamp((want - acc) * 0.055, -0.14, 0.14) * dt, 0, 1); P.athr = A.lever; A.thr = P.alt > 26000 ? 'MACH' : 'SPEED'; }
    } else { P.athr = null; A.thr = P.floor ? 'A.FLOOR' : A.athrArmed && !P.air && lvr > 0.9 ? (A.lvr === 'TOGA' ? 'MAN TOGA' : 'MAN FLX') : ''; }
    A.lvrClb = P.air && lvr > DET.clb + 0.01 && P.ra > 1500 && A.phase !== 'takeoff' && A.phase !== 'goaround' && P.eng.every((q) => q.on && !q.fail);
  };
  const sameWay = (vs, miss) => (vs > 0) === (miss > 0) || abs(miss) < 60;
  function todLeft(R) { const l = R.legs; let need = 0; for (let k = l.length - 1; k > 0; k--) { if (l[k - 1].pa >= R.cruise - 1 || k - 1 === 0) return need + Math.max(0, ((R.cruise - l[k].pa) / SINK) * NM); need += l[k].d; } return need; }
  void table; return A;
}
