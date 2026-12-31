// Flugphysik des A320neo: sechs Freiheitsgrade, Triebwerke, Fahrwerk und die Steuerungslogik (Fly-by-Wire).
// Beiwerte sind aus offen verfügbaren Leistungsdaten abgeleitet und werden in test/plane.test.js gegen echte Werte geprüft.
import { abs, asin, atan2, clamp, cos, deg360, euler, fromEuler, FT, G, hypot, KT, lerp, pow, qinv, qmul, qrot, RAD, sign, sin, smooth, sqrt, table, toward } from './math.js';
import { atmosphere, casFrom, tasFrom } from './air.js';

export const A320 = {
  S: 122.6, b: 35.8, c: 4.19, empty: 44300, I: [1.35e6, 3.1e6, 4.25e6], // Rollen, Nicken, Gieren
  T0: 120600, arm: 5.75, vmo: 350, mmo: 0.82, vle: 280, vlo: 250, vloRet: 220,
  vfe: [350, 230, 215, 200, 185, 177],                                  // 0, 1, 1+F, 2, 3, FULL
};
// Klappenstellungen: 0, 1 (nur Vorflügel), 1+F, 2, 3, FULL
const CONF = { cl: [0, 0.12, 0.45, 0.64, 0.84, 1.1], cd: [0, 0.007, 0.018, 0.03, 0.046, 0.078], max: [1.42, 1.78, 2.08, 2.32, 2.56, 2.78], cm: [0, -0.01, -0.05, -0.07, -0.09, -0.12] };
const CLA = 5.16, CL0 = 0.22;
const GEAR = [{ x: 0, y: -3.35, z: -11.05, k: 4.2e5, c: 6e4, steer: true }, { x: -3.8, y: -3.35, z: 1.59, k: 1.25e6, c: 2.1e5, brake: 0 }, { x: 3.8, y: -3.35, z: 1.59, k: 1.25e6, c: 2.1e5, brake: 1 }];
const HULL = [[0, -2.0, -14, 'Bug'], [0, -2.15, 2, 'Rumpf'], [0, 0, 17.2, 'Heck'], [-5.75, -2.55, -2.5, 'Triebwerk 1'], [5.75, -2.55, -2.5, 'Triebwerk 2'], [-17.6, 0.6, 4, 'Flügel links'], [17.6, 0.6, 4, 'Flügel rechts']];
const N1TOGA = 88, idleN1 = (air, ias) => 19.5 + smooth(90, 220, ias) * 7 + (1 - smooth(0.3, 1, air.p / 101325)) * 15;

export function buildPlane(env) { // env: ground(x,z) → m, wind(dt,…) → [x,y,z], weather, water(x,z)
  const P = {
    pos: [0, 0, 0], vel: [0, 0, 0], q: [0, 0, 0, 1], w: [0, 0, 0], // w = Drehraten p, q, r (rechts rollen, Nase hoch, Nase rechts)
    fuel: 6000, load: 14500, time: 0,
    // Eingaben des Piloten, −1…1
    stick: { x: 0, y: 0 }, pedal: 0, tiller: 0, brakes: [0, 0], lever: [0, 0], // Hebel 0 Leerlauf … 1 TOGA, negativ = Umkehrschub
    flapLever: 0, gearLever: 1, brakeLever: 0, spoilArmed: false, parking: true, autobrake: 0,
    // Zustände
    conf: 0, flap: 0, gear: 1, spoil: 0, ground: [false, false, false], onGround: true, air: false, wow: true, law: 'normal', trim: 0, ctl: { de: 0, da: 0, dr: 0 },
    eng: [0, 1].map(() => ({ n1: 0, n2: 0, egt: 15, ff: 0, on: false, fail: false, sev: false, thrust: 0, cmd: 0, rev: 0 })),
    auto: null,            // Vorgaben des Autopiloten: { roll, nz } oder { roll, vs }
    athr: null,            // Schubvorgabe der automatischen Schubregelung, 0…1 über Leerlauf
    floor: false, assist: { yaw: true }, hydraulics: 1, ice: 0, iceE: [0, 0], aiE: [0, 0],
    tos: null, flex: null, // eingegebene Startgeschwindigkeiten { v1, vr, v2 } und Schubstufe für den Start mit weniger Schub
    towed: null,           // Schlepper: { v (m/s, rückwärts negativ), w (Drehrate rad/s) }
    fuel0: 6000, dead: null, hits: [], strike: null, touch: null,
  };
  const S = A320; let hold = null, gearM = [0, 0, 0], sinkRef = 0, flareRef = null, flareT = 0, lastVs = 0;
  P.memory = v => v ? ([hold,gearM,sinkRef,flareRef,flareT,lastVs] = v) : [hold,gearM,sinkRef,flareRef,flareT,lastVs];
  P.mass = () => S.empty + P.load + P.fuel;

  P.confIndex = () => { // Hebel 0…4 → Stellung. Stufe 1 fährt am Boden und unter 100 kt als 1+F aus, im Reiseflug nur die Vorflügel.
    const l = P.flapLever; if (l === 0) return 0; if (l === 1) return P.oneF ? 2 : 1; return l + 1;
  };
  P.speeds = () => { // Richtgeschwindigkeiten für das aktuelle Gewicht in kt
    const W = P.mass() * G, vs = (i) => sqrt((2 * W) / (1.225 * S.S * CONF.max[i])) / KT, i = P.confIndex();
    return { vs1g: vs(i), vls: P.flapLever === 0 ? 1.28 * vs(0) : 1.23 * vs(i), dot: 1.33 * vs(0) + 3, s: 1.23 * vs(0), f: 1.22 * vs(3) + 4, vref: 1.23 * vs(5), vapp: 1.23 * vs(5) + 5,
      vr: P.tos?.vr ?? 1.13 * vs(2) - 1, v2: P.tos?.v2 ?? 1.13 * vs(2) + 4, v1: P.tos?.v1 ?? 1.13 * vs(2) - 4, vfe: S.vfe[i], max: Math.min(S.vmo, S.vfe[i], P.gearLever ? S.vle : 999) };
  };

  P.place = ({ x, z, alt, hdg, ias = 0, gamma = 0, flaps = 0, gear = 0, roll = 0, engines = true, fuel }) => { // ausgetrimmt an einen Ort setzen; alt in m über Meer, null = am Boden
    if (fuel != null) P.fuel = fuel; P.fuel0 = P.fuel; P.tos = P.flex = P.towed = null; P.iceE = [0, 0]; P.trim = 0; P.w = [0, 0, 0]; P.dead = P.strike = P.touch = hold = flareRef = null; P.hits = []; P.spoil = P.brakeLever = 0; P.stick.x = P.stick.y = P.pedal = P.tiller = 0; P.brakes = [0, 0]; P.auto = P.athr = null; P.floor = false; P.law = 'normal'; P.time = 0;
    P.flapLever = flaps; P.oneF = true; P.conf = P.flap = P.confIndex(); P.gearLever = P.gear = gear; gearM = [0, 0, 0];
    for (const e of P.eng) Object.assign(e, { on: engines, fail: false, sev: false, n1: engines ? 19.5 : 0, n2: engines ? 60 : 0, egt: engines ? 420 : 15, rev: 0, cmd: 0, start: 0 });
    if (alt == null) { const g = env.ground(x, z); P.pos = [x, g + 3.12, z]; P.vel = [0, 0, 0]; P.q = fromEuler(hdg * RAD, -0.002, 0); P.lever = [0, 0]; P.ground = [true, true, true]; P.onGround = true; P.air = false; }
    else {
      const air = atmosphere(alt, env.weather?.dT), V = tasFrom(ias * KT, air), qS = 0.5 * air.rho * V * V * S.S, wind = env.wind(0, x, alt, z, alt - env.ground(x, z), V);
      let a = 0.04; const need = (P.mass() * G * cos(gamma * RAD)) / qS / cos(roll * RAD), m = V / air.a; for (let i = 0; i < 60; i++) a += (need - lift(a, P.flap, m)) / 9;
      const pitch = a + gamma * RAD; P.q = fromEuler(hdg * RAD, pitch, roll * RAD); P.pos = [x, alt, z]; const h = hdg * RAD, g = gamma * RAD; P.vel = [sin(h) * cos(g) * V + wind[0], sin(g) * V, -cos(h) * cos(g) * V + wind[2]];
      P.ground = [false, false, false]; P.onGround = false; P.air = true;
      const drag = qS * dragOf(need, P.flap, gear, 0, m, 1), T = clamp((drag + P.mass() * G * sin(g)) / 2, 0, 1e6), max = maxThrust(air, m); const n = clamp(pow(T / max, 1 / 2.4), 0.2, 1);
      for (const e of P.eng) { e.n1 = Math.max(idleN1(air, ias), n * N1TOGA); e.n2 = 60 + e.n1 * 0.4; e.egt = 420 + e.n1 * 3; } P.lever = [e2l(P.eng[0].n1, air, ias), e2l(P.eng[0].n1, air, ias)];
    }
    P.read(0); return P;
  };
  const e2l = (n1, air, ias) => { const i = idleN1(air, ias); return clamp((n1 - i) / (N1TOGA - i), 0, 1); };
  P.leverFor = (n1) => e2l(n1, P.airNow, P.ias);
  const alphaMax = (f) => (table([0, 1, 2, 3, 4, 5], CONF.max, f) - CL0 - table([0, 1, 2, 3, 4, 5], CONF.cl, f)) / CLA;
  function lift(a, f, m) { // Auftriebsbeiwert mit weichem Abriss
    const k = CLA / sqrt(1 - Math.min(m, 0.75) ** 2 * 0.72), base = CL0 + table([0, 1, 2, 3, 4, 5], CONF.cl, f), as = alphaMax(f) * (1 - 0.35 * smooth(0.45, 0.8, m));
    const x = a - as * 0.96, cl = base + k * a; if (x <= 0) return a < -0.17 ? base + k * -0.17 + (a + 0.17) * 0.5 : cl;
    return lerp(cl, (base + k * as) * (1 - 0.42 * smooth(0, 0.16, x)), smooth(0, 0.07, x)) - Math.max(0, x - 0.3) * 1.2;
  }
  function dragOf(cl, f, gear, spoil, m, ge) {
    const mc = 0.7 - 0.08 * (cl - 0.5), wave = m > mc ? 20 * (m - mc) ** 4 : 0;
    return 0.0205 + 0.038 * cl * cl * ge + table([0, 1, 2, 3, 4, 5], CONF.cd, f) + 0.021 * gear + spoil + wave;
  }
  const maxThrust = (air, m) => S.T0 * pow(air.rho / 1.225, 0.82) * (1 - 0.75 * m + 0.33 * m * m);

  function engines(dt, air, ias, m) {
    for (let i = 0; i < 2; i++) {
      const e = P.eng[i], idle = idleN1(air, ias), run = e.on && !e.fail; let goal = 0;
      let l = P.lever[i]; if (P.floor) l = 1; else if (P.athr != null && l > 0.02) l = clamp(P.athr, 0, Math.max(0, l));
      if (P.flex && l > 0.925 && l < 0.99) l = P.flex; const rev = P.lever[i] < 0; e.cmd = l;
      if (run) goal = rev ? idle + clamp(-P.lever[i], 0, 1) * (70 - idle) : idle + clamp(l, 0, 1) * (N1TOGA - idle); else goal = Math.min(ias * 0.055, 14);
      e.rev = toward(e.rev, rev && P.onGround ? 1 : 0, dt / 1.8); if (rev && e.rev < 0.9) goal = Math.min(goal, idle + 4);
      const up = run ? table([0, 20, 35, 60, 90], [1.5, 3.2, 6.5, 15, 18], e.n1) : 0.6, down = run ? table([0, 25, 50, 90], [2, 5, 11, 16], e.n1) : 3 + e.n1 * 0.16;
      if (!e.starting) e.n1 += clamp((goal - e.n1) * 1.7, -down, up) * dt;
      const n = e.n1 / N1TOGA, max = maxThrust(air, m), ram = 370 * m * (air.rho / 1.225) * 55; // Staudruckwiderstand im Leerlauf
      const t = run || e.n1 > 15 ? max * pow(n, 2.4) * (run ? (1 - P.iceE[i] * 0.4) * (P.aiE[i] ? 0.97 : 1) : 0) : 0; e.thrust = lerp(t, -0.42 * max * pow(n, 2.2) * smooth(15, 60, ias), e.rev) - ram * (1 - n) * (e.rev ? 0 : 1);
      if (!e.starting) { e.n2 += ((run ? 58.5 + clamp((e.n1 - 19) / 69, 0, 1.1) * 38 : e.n1 * 1.6) - e.n2) * Math.min(1, dt * 1.2); e.egt += ((run ? 430 + n * n * 480 : air.T - 273 + e.n1 * 6) - e.egt) * Math.min(1, dt * (run ? 0.5 : 0.05)); }
      e.ff = run ? 0.075 + 7.6e-6 * (1 + 0.9 * m) * sqrt(air.T / 288) * Math.max(0, t) : 0; if (e.starting) e.ff = e.starting.ff || 0;
      if (P.fuel <= 0) e.on = false; else P.fuel = Math.max(0, P.fuel - e.ff * dt);
    }
  }

  P.read = (dt = 1) => { // Messwerte für Anzeigen, Autopilot und Schule
    const [x, y, z] = P.pos, e = euler(P.q), gnd = env.ground(x, z), air = (P.airNow = atmosphere(y, env.weather?.dT)), w = P.windNow || [0, 0, 0];
    const rel = [P.vel[0] - w[0], P.vel[1] - w[1], P.vel[2] - w[2]], b = qrot(qinv(P.q), ...rel), V = hypot(...rel);
    P.tas = V / KT; P.ias = casFrom(V, air) / KT; P.mach = V / air.a; P.gs = hypot(P.vel[0], P.vel[2]) / KT; P.vs = P.vel[1] / FT * 60; P.pitch = e.pitch / RAD; P.roll = e.roll / RAD; P.hdg = deg360(e.hdg / RAD);
    P.alpha = V > 15 ? atan2(-b[1], -b[2]) / RAD : 0; P.beta = V > 15 ? asin(clamp(b[0] / V, -1, 1)) / RAD : 0; P.track = P.gs > 5 ? deg360(atan2(P.vel[0], -P.vel[2]) / RAD) : P.hdg; P.gamma = P.gs > 30 ? atan2(P.vel[1], hypot(P.vel[0], P.vel[2])) / RAD : 0;
    P.alt = y / FT; P.elev = gnd; P.ra = Math.max(0, (y - 3.12 - gnd) / FT); if (P.ra < 0.5 && P.onGround) P.ra = 0;
    P.alphaMax = alphaMax(P.flap) / RAD; P.alphaProt = P.alphaMax * 0.8; P.stall = P.air && P.alpha > P.alphaMax * 0.97 && P.ias > 40; return P;
  };

  function sub(dt) {
    const [x, y, z] = P.pos, gnd = env.ground(x, z), agl = Math.max(0, y - 3.12 - gnd), air = P.airNow = atmosphere(y, env.weather?.dT), wind = P.windNow = [...env.wind(dt, x, y, z, agl, P.tas * KT)];
    const inv = qinv(P.q), rel = qrot(inv, P.vel[0] - wind[0], P.vel[1] - wind[1], P.vel[2] - wind[2]), u = -rel[2], v = rel[0], wd = -rel[1], V = Math.max(hypot(u, v, wd), 0.5);
    const a = V > 8 ? atan2(wd, Math.max(u, 1)) : 0, beta = V > 8 ? asin(clamp(v / V, -1, 1)) : 0, m = V / air.a, q = 0.5 * air.rho * V * V, qS = q * S.S, ias = casFrom(V, air) / KT, e = euler(P.q), [p, r2, r] = P.w;
    engines(dt, air, ias, m);
    if (P.towed) { tow(dt, gnd); return; }
    // Klappen, Fahrwerk und Störklappen laufen mit echter Geschwindigkeit
    if (P.flapLever === 1) { if (ias < 100 || P.flapLever > 1) P.oneF = true; else if (ias > 210) P.oneF = false; } else if (P.flapLever === 0) P.oneF = ias < 100 && P.onGround; else P.oneF = true;
    P.flap = toward(P.flap, P.hydraulics ? P.confIndex() : P.flap, dt / 5.5); P.gear = toward(P.gear, P.gearLever && !P.onGround || P.onGround ? 1 : P.hydraulics ? P.gearLever : P.gear, dt / 11);
    const main = P.ground[1] || P.ground[2], idle = P.lever[0] <= 0.02 && P.lever[1] <= 0.02, gs = hypot(P.vel[0], P.vel[2]) / KT;
    const ground = (P.spoilArmed || P.lever[0] < 0 || P.spoil > 0.6) && main && idle && gs > (P.gspoil ? 2 : 20) && (P.touch || gs > 72 || P.spoil > 0.6), full = P.flapLever === 4; P.gspoil = ground; P.rto = ground && !P.touch;
    P.spoil = toward(P.spoil, ground ? 1 : full && ias < 200 ? 0 : P.brakeLever * 0.5, dt * (ground ? 2 : 0.8));
    // Beiwerte
    const h = (agl + 3) / S.b, ge = (16 * h * h * 16) / (1 + 256 * h * h) * 0.35 + 0.65, cl = (lift(a, P.flap, m) - P.spoil * (ground ? 0.95 : 0.5)) * (1 + 0.06 * (1 - ge) / 0.35) * (1 - P.ice * 0.25);
    const cd = dragOf(cl, P.flap, P.gear, P.spoil * (ground ? 0.13 : 0.075), m, ge) + P.ice * 0.03 + 0.35 * beta * beta + (abs(a) > 0.3 ? (abs(a) - 0.3) * 1.8 : 0), sep = smooth(alphaMax(P.flap) * 0.98, alphaMax(P.flap) * 1.25, a);
    const L = qS * cl, D = qS * cd, ph = (p * S.b) / (2 * V), qh = (r2 * S.c) / (2 * V), rh = (r * S.b) / (2 * V), Tl = P.eng[0].thrust, Tr = P.eng[1].thrust;
    // ---- Fly-by-Wire: Wunsch-Drehraten aus Stick oder Autopilot ----
    const eff = P.hydraulics ? clamp(P.hydraulics, 0.35, 1) : 0.35, nzLevel = cos(e.pitch), auto = P.auto, st = P.stick, ra = agl / FT; let pc, qc;
    const phiMax = (P.law === 'normal' ? 67 : 80) * RAD, bank = e.roll;
    if (auto && auto.roll != null) pc = clamp((clamp(auto.roll * RAD, -0.56, 0.56) - bank) * 1.1, -0.14, 0.14);
    else {
      const easy = P.easy && P.law === 'normal' && !main;
      pc = st.x * 15 * RAD * (0.35 + 0.65 * abs(st.x));
      if (easy) { // Leichte Steuerung: gleichmässig neigen, höchstens 30 Grad, beim Loslassen steht die Neigung
        if (st.x) { pc = st.x * 12 * RAD; if (sign(pc) === sign(bank)) pc = Math.min(abs(pc), Math.max(0, 30 * RAD - abs(bank)) * 1.5) * sign(pc); P.bankRef = null; }
        else { P.bankRef ??= abs(bank + p * 0.35) < 4 * RAD ? 0 : bank + p * 0.35; pc = clamp((P.bankRef - bank) * 1.3, -0.15, 0.15); }
      }
      if (P.law === 'normal' && abs(bank) > 33 * RAD && sign(bank) !== -sign(pc)) { const free = 33 * RAD + abs(st.x) * 34 * RAD; pc = Math.min(abs(pc), (free - abs(bank)) * 1.4) * sign(bank); }
      if (abs(bank) > phiMax) pc = -sign(bank) * 0.12;
      if (!easy && abs(st.x) < 0.02 && abs(bank) < 1.2 * RAD) pc = -bank * 0.8; // kleine Restneigung rollt sich aus
    }
    const g = atan2(P.vel[1], Math.max(20, hypot(P.vel[0], P.vel[2]))), Vk = Math.max(V, 45), turn = (G / Vk) * (1 / Math.max(0.55, cos(clamp(bank, -0.58, 0.58))) - cos(e.pitch) * cos(bank));
    if (main && !(P.air && agl > 2)) { hold = null; qc = st.y * 6 * RAD * (0.4 + 0.6 * abs(st.y)) - (st.y ? 0 : 0.02 + Math.max(0, e.pitch) * 0.35); if (auto?.derot) qc = -0.03; }
    else if (auto && (auto.vs != null || auto.gamma != null || auto.pitch != null)) {
      hold = null; const goal = auto.pitch != null ? null : auto.gamma != null ? auto.gamma * RAD : asin(clamp((auto.vs * FT / 60) / Vk, -0.3, 0.3));
      qc = goal == null ? clamp((auto.pitch * RAD - e.pitch) * 1.1, -0.06, 0.06) : clamp((goal - g) * (auto.gain || 0.75) + turn, -0.055, 0.055);
    } else {
      const lim = P.flapLever ? 1 : 1.5, nz = st.y > 0 ? st.y * lim * (0.3 + 0.7 * st.y) : st.y * (P.flapLever ? 1 : 1.6) * (0.3 - 0.7 * st.y);
      if (ra < 50 && P.air && P.gear > 0.9) { // Abfangmodus: Nase will langsam sinken, der Pilot zieht
        if (flareRef == null) { flareRef = e.pitch; flareT = 0; } flareT += dt; const base = flareRef - Math.min(2 * RAD, flareT * 0.25 * RAD); qc = clamp((base + st.y * 9 * RAD - e.pitch) * 0.9, -0.05, 0.07);
      } else {
        // Losgelassen: Die Nase bleibt, wo sie ist. Anstellwinkel, den der Flügel bei dieser Fahrt braucht (a1), trennt Nase und Flugweg.
        const a1 = a - (cl - P.mass() * G * cos(g) / (qS * Math.max(0.55, cos(bank)))) / Math.max(2, (lift(a + 0.01, P.flap, m) - lift(a - 0.01, P.flap, m)) / 0.02);
        P.vsGo = sin(e.pitch - a1) * V / FT * 60; // dorthin läuft der Steigzeiger, wenn man jetzt loslässt
        flareRef = null; if (abs(st.y) > (P.easy ? 0 : 0.02)) { hold = null; sinkRef = 0; } else { sinkRef += dt; if (hold == null && sinkRef > (P.easy ? 0 : 0.3)) hold = e.pitch + r2 * 0.3 - a1; }
        qc = hold != null ? clamp((hold + a1 - e.pitch) * 1.2 + (hold - g) * 0.15, -0.06, 0.06) + turn : P.easy ? st.y * 5 * RAD + turn : (G / Vk) * nz + turn;
      }
      const top = (P.flapLever === 4 ? 25 : 30) * RAD, bottom = -15 * RAD; if (P.law === 'normal') qc = clamp(qc, (bottom - e.pitch) * 0.9, (top - e.pitch) * 0.9);
    }
    if (P.air && P.law === 'normal' && !main && ra > 3) { // Schutz vor Strömungsabriss und Übergeschwindigkeit
      const am = alphaMax(P.flap) * (1 - 0.35 * smooth(0.45, 0.8, m)), prot = am * 0.8, top = prot + clamp(auto ? 0 : st.y, 0, 1) * (am * 0.94 - prot); qc = Math.min(qc, (top - a) * 1.1 + (G / Vk) * (cl * qS / (P.mass() * G) - cos(e.pitch) * cos(bank)));
      P.floor = P.floor || a > am * 0.89 && ra > 100 && m < 0.6 && P.eng.some((q2) => q2.on);
      if (ias > S.vmo + 6 || m > S.mmo + 0.01) qc = Math.max(qc, 0.012 + (ias - S.vmo - 6) * 0.001);
    }
    // Notschub (A.FLOOR) nur, solange er gebraucht wird: Mit genug Fahrt gilt wieder die Hebelstellung, sonst bliebe Vollgas für immer.
    if (P.floor && (P.law !== 'normal' || main || ias > P.speeds().vls + 20 && a < alphaMax(P.flap) * 0.7)) P.floor = false;
    // Seitenruder: Gierdämpfer und Kurvenkoordination, dazu die Pedale
    const ped = clamp(P.pedal + (auto?.yaw || 0), -1, 1), rc = (G / Vk) * sin(bank) * cos(e.pitch), betaGoal = -ped * 9 * RAD * smooth(300, 140, ias);
    // Momente ohne Ruder
    const Ma = q * S.S * S.c * (-1.15 * (a - 0.045) - 26 * qh + table([0, 1, 2, 3, 4, 5], CONF.cm, P.flap) * 0.4 - sep * 0.25 + 1.4 * P.trim * RAD) + (Tl + Tr) * 1.0 + gearM[1];
    const La = qS * S.b * (-0.13 * beta - 0.46 * ph + 0.14 * rh + sep * 0.05 * sin(P.time * 1.7)) + gearM[0], Na = qS * S.b * (0.15 * beta - 0.23 * rh - 0.045 * ph) + (Tl - Tr) * S.arm + gearM[2];
    const lim = (v2, k) => clamp(v2, -k, k), slew = (key, goal, rate) => (P.ctl[key] = toward(P.ctl[key], goal, rate * dt));
    const raw = P.law === 'direct' && !auto, off = P.law === 'mech'; // Direct Law: Stick wirkt direkt auf die Ruder. Mechanisch: nur noch Trimmrad und Pedale.
    const de = slew('de', off ? 0 : raw ? st.y * (0.35 + 0.65 * abs(st.y)) * (st.y > 0 ? 30 : 17) * RAD * smooth(420, 130, ias) * eff : ias < 45 ? st.y * 25 * RAD : clamp((S.I[1] * 3.2 * (qc - r2) - Ma) / (q * S.S * S.c * 1.65 + 1), -17 * RAD, 30 * RAD) * eff, 0.7), da = slew('da', off ? 0 : raw ? st.x * 14 * RAD * smooth(360, 120, ias) * eff : lim((S.I[0] * 2.6 * (pc - p) - La) / (qS * S.b * 0.115 + 1), 25 * RAD) * eff, 0.8);
    const yawLimit = P.assist.yaw || auto ? 25 : 5, damp = (S.I[2] * (1.2 * (rc - r) + 0.5 * (beta - betaGoal)) - Na) / (qS * S.b * 0.14 + 1);
    let drGoal; if (main) drGoal = ped * 25 * RAD + (P.assist.yaw || auto ? lim(-(Tl - Tr) * S.arm / (qS * S.b * 0.14 + 1e4), 20 * RAD) * smooth(40, 90, ias) : 0); else if (P.noFac || off) drGoal = ped * lerp(22, 6, smooth(160, 300, ias)) * RAD; else drGoal = lim(damp, yawLimit * RAD) + (yawLimit < 10 ? ped * lerp(25, 6, smooth(160, 300, ias)) * RAD : 0);
    const dr = slew('dr', lim(drGoal, 27 * RAD) * eff, 0.6);
    if (!raw && !off) P.trim += clamp(de / RAD * 0.12, -0.3, 0.3) * dt * (P.onGround ? 0 : 1); P.trim = clamp(P.trim, -4, 13.5);
    const M = Ma + q * S.S * S.c * 1.65 * de, Lm = La + qS * S.b * (0.115 * da + 0.012 * dr), N = Na + qS * S.b * (0.14 * dr + 0.004 * da);
    // Luftkräfte in Körperachsen (vorn, rechts, unten)
    const Y = qS * (-0.85 * beta + 0.2 * dr), ca = cos(a), sa = sin(a), Ff = -D * ca + L * sa + Tl + Tr, Fr = Y - D * sin(beta), Fd = -D * sa - L * ca;
    const F = qrot(P.q, Fr, -Fd, -Ff); F[1] -= P.mass() * G; P.nz = (L * ca + D * sa) / (P.mass() * G);
    wheels(dt, F, gs, e);
    const W = P.mass(); for (let i = 0; i < 3; i++) { P.vel[i] += (F[i] / W) * dt; P.pos[i] += P.vel[i] * dt; } if (P.onGround) P.nz = 1;
    P.acc = F.map((f) => f / W);
    // Drehung
    const [Ix, Iy, Iz] = S.I; P.w[0] += ((Lm + (Iy - Iz) * r2 * r) / Ix) * dt; P.w[1] += ((M + (Iz - Ix) * p * r) / Iy) * dt; P.w[2] += ((N + (Ix - Iy) * p * r2) / Iz) * dt;
    const o = [P.w[1] * dt / 2, -P.w[2] * dt / 2, -P.w[0] * dt / 2], dq = [o[0], o[1], o[2], 1]; P.q = qmul(P.q, dq); const nrm = hypot(...P.q); for (let i = 0; i < 4; i++) P.q[i] /= nrm;
    P.time += dt;
  }

  function tow(dt, gnd) { // am Schlepper: das Bugrad führt, das Flugzeug folgt genau
    const { v, w } = P.towed, h = euler(P.q).hdg + w * dt; P.q = fromEuler(h, -0.002, 0); P.vel = [sin(h) * v, 0, -cos(h) * v]; P.pos = [P.pos[0] + P.vel[0] * dt, gnd + 3.12, P.pos[2] + P.vel[2] * dt]; P.w = [0, 0, w]; P.acc = [0, 0, 0]; P.nz = 1; P.ground = [true, true, true]; P.onGround = true; P.air = false; lastVs = 0; P.time += dt;
  }

  function wheels(dt, F, gs, e) {
    let Mx = 0, My = 0, Mz = 0; const om = qrot(P.q, P.w[1], -P.w[2], -P.w[0]), fwd = qrot(P.q, 0, 0, -1), fh = hypot(fwd[0], fwd[2]) || 1, fx = fwd[0] / fh, fz = fwd[2] / fh, mu = env.weather?.grip ?? 1, inv = qinv(P.q); 
    const push = (R, f) => { F[0] += f[0]; F[1] += f[1]; F[2] += f[2]; const t = [R[1] * f[2] - R[2] * f[1], R[2] * f[0] - R[0] * f[2], R[0] * f[1] - R[1] * f[0]], b = qrot(inv, ...t); My += b[0]; Mz -= b[1]; Mx -= b[2]; };
    const ab = [0, 1.7, 3, 6][P.autobrake] || 0, braking = P.touch || P.rto; let auto = 0; if (ab && braking && P.onGround && gs > 0.5 && !P.brakes[0] && !P.brakes[1] && (P.gspoil || P.rto)) { P.decel = lerp(P.decel || 0, -(P.acc?.[0] * fx + P.acc?.[2] * fz) || 0, Math.min(1, dt * 4)); P.abOut = clamp((P.abOut || 0) + (ab - P.decel) * dt * 1.4, 0, 1); auto = P.abOut; } else P.abOut = 0;
    P.autoBraking = auto > 0;
    for (let i = 0; i < 3; i++) {
      const w = GEAR[i], R = qrot(P.q, w.x, w.y, w.z), X = P.pos[0] + R[0], Z = P.pos[2] + R[2], d = env.ground(X, Z) - (P.pos[1] + R[1]); P.ground[i] = d > 0 && P.gear > 0.95; if (!P.ground[i]) { w.last = 0; continue; }
      const vx = P.vel[0] + om[1] * R[2] - om[2] * R[1], vy = P.vel[1] + om[2] * R[0] - om[0] * R[2], vz = P.vel[2] + om[0] * R[1] - om[1] * R[0];
      const N = Math.max(0, w.k * d * (d > 0.45 ? 1 + (d - 0.45) * 14 : 1) - w.c * (vy > 0 ? 0.6 : 1) * vy * Math.min(1, d * 14)); if (i) w.load = N;
      let ux = fx, uz = fz; if (w.steer) { const lim = lerp(70, 6, smooth(8, 70, gs)) * RAD, s = clamp((P.tiller * (gs < 40 ? 1 : 0.15) + P.pedal * lerp(0.35, 1, smooth(10, 60, gs))) * lim, -lim, lim); w.angle = toward(w.angle || 0, s, dt * 0.45); ux = fx * cos(w.angle) - fz * sin(w.angle); uz = fz * cos(w.angle) + fx * sin(w.angle); }
      const vl = vx * ux + vz * uz, vs = -vx * uz + vz * ux; const soft = env.soft?.(X, Z) ? 1 : 0;
      let br = 0; if (w.brake != null) br = Math.max(P.brakes[w.brake], auto, P.parking ? 1 : 0); const roll = 0.0085 + soft * 0.09 + br * 0.46 * mu * (1 - 0.18 * smooth(80, 140, gs)), stick = abs(vl) < 0.4 ? vl / 0.4 : sign(vl);
      const Fl = -roll * N * (br || soft || abs(vl) > 0.05 ? stick : vl / 0.05), slip = vs / Math.max(abs(vl), 2.5), Fs = -0.72 * mu * N * Math.tanh(slip * 9) * (1 - br * 0.25);
      push(R, [ux * Fl - uz * Fs, N, uz * Fl + ux * Fs]);
    }
    for (const [hx, hy, hz, name] of HULL) { // Rumpf, Triebwerke und Flügelspitzen dürfen den Boden nicht berühren
      const R = qrot(P.q, hx, hy, hz), X = P.pos[0] + R[0], Z = P.pos[2] + R[2], d = env.ground(X, Z) - (P.pos[1] + R[1]); if (d <= 0) continue;
      const vy = P.vel[1] + om[2] * R[0] - om[0] * R[2], vx = P.vel[0], vz = P.vel[2], sp = hypot(vx, vz), N = Math.max(0, 9e5 * d - 1.4e5 * vy); if (!P.strike) P.strike = { name, vs: P.vs, ias: P.ias, pitch: P.pitch, roll: P.roll, water: !!env.water?.(X, Z), t: P.time }; P.scrape = name;
      push(R, [(-vx / (sp + 0.3)) * N * 0.45, N, (-vz / (sp + 0.3)) * N * 0.45]);
    }
    const main = P.ground[1] || P.ground[2], any = P.ground.some(Boolean);
    if (main && P.air) { P.hits.push({ vs: lastVs, pitch: e.pitch / RAD, roll: e.roll / RAD, x: P.pos[0], z: P.pos[2], ias: P.ias, hdg: P.hdg, track: P.track, t: P.time }); if (!P.touch) P.touch = P.hits.at(-1); P.air = false; }
    if (!any && P.pos[1] - 3.12 - env.ground(P.pos[0], P.pos[2]) > 1.2) { P.air = true; if (P.pos[1] - env.ground(P.pos[0], P.pos[2]) > 60) { P.touch = null; P.hits = []; } }
    P.onGround = main && !P.air; lastVs = P.vel[1] / FT * 60; gearM = [Mx, My, Mz];
  }
  let acc = 0; P.step = (dt) => { acc += dt; let n = 0; while (acc >= 1 / 120 && n++ < 60) { sub(1 / 120); acc -= 1 / 120; } if (n >= 60) acc = 0; P.read(dt); };
  P.contact = GEAR; return P;
}
