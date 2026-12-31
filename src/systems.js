// Bordsysteme: Strom, Hilfsturbine (APU), Zapfluft, Hydraulik, Triebwerksstart, Pannen, Warnanzeige (ECAM), Bodenwarner (GPWS) und Kollisionswarner (TCAS).
// Zeiten sind verkürzt, wo echtes Warten nur langweilt: Trägheitsplattform 45 s statt 7 min, APU 25 s statt 50 s.
import { abs, clamp, diff, FT, hypot, KT, NM, RAD, smooth, toward } from './math.js';

const OFF = { bat1: 0, bat2: 0, ext: 0, apuM: 0, apuS: 0, apuBleed: 0, gen1: 1, gen2: 1, apuGen: 1, pumpL: 0, pumpC: 0, pumpR: 0, ir1: 0, ir2: 0, ir3: 0, pack1: 1, pack2: 1, bleed1: 1, bleed2: 1, hydG: 1, hydY: 1, hydB: 1, hydE: 0, ptu: 1, aiE1: 0, aiE2: 0, aiW: 0, probe: 0, beacon: 0, nav: 0, strobe: 0, land: 0, nose: 0, turnoff: 0, wing: 0, dome: 1, seat: 0, smoke: 0, emer: 0, mode: 0, m1: 0, m2: 0, fire1: 0, fire2: 0, ram: 0, elac1: 1, elac2: 1, sec1: 1, sec2: 1, fac1: 1, fac2: 1, gpws0: 1, gpws1: 1, gpws2: 1, evac: 0, cargo1: 0, cargo2: 0 };
const ON = { ...OFF, bat1: 1, bat2: 1, pumpL: 1, pumpC: 1, pumpR: 1, ir1: 1, ir2: 1, ir3: 1, beacon: 1, nav: 1, strobe: 1, seat: 1, smoke: 1, emer: 1, m1: 1, m2: 1, dome: 0 };

export function buildSystems(P, A, env) {
  const S = {
    sw: { ...ON }, apu: { n: 0, egt: 15, avail: false }, hyd: { g: 3000, y: 3000, b: 3000 }, bleed: 0, ir: [1, 1, 1], elec: { ac: true, dc: true, src: 'GEN', emer: false }, power: {}, fail: {}, rat: 0, warn: [], active: null, master: { warn: false, caution: false }, memo: [], tones: {}, calls: [], tcas: null, vib: [0, 0], cabin: { alt: 0, vs: 0 }, brakeTemp: 80, cleared: new Set(), page: 'auto', log: [], squib: [2, 2], fired: {},
  };
  let seen = new Set(), said = {}; let slow = 0, lastRa = 0, toCfg = 0, flareSaid = false, boot = {};
  S.memory = v => v ? ([slow,lastRa,toCfg,flareSaid,boot,seen,said] = v) : [slow,lastRa,toCfg,flareSaid,boot,seen,said];
  const f = S.fail, call = (id, gap = 3) => { if (P.time - (said[id] ?? -99) < gap) return; said[id] = P.time; S.voice = { id, at: P.time }; S.calls.push(id); if (S.calls.length > 6) S.calls.shift(); }; S.call = call;
  S.reset = (cold = false) => {
    Object.assign(S.sw, cold ? OFF : ON); S.apu = { n: 0, egt: 15, avail: false }; for (const k of Object.keys(f)) delete f[k]; S.ir = cold ? [0, 0, 0] : [1, 1, 1]; S.rat = 0; S.warn = []; S.active = null; S.master = { warn: false, caution: false }; S.cleared.clear(); seen.clear(); for (const k of Object.keys(said)) delete said[k]; S.calls.length = 0; S.voice = null; S.tones = {}; S.tcas = null; S.brakeTemp = 80; S.squib = [2, 2]; S.fired = {}; S.birds = 0; S.evac = 0; S.cfgTest = null; P.iceE = [0, 0]; flareSaid = false; lastRa = 1e4; toCfg = 0; boot = {};
    S.hyd = cold ? { g: 0, y: 0, b: 0 } : { g: 3000, y: 3000, b: 3000 }; for (let i = 0; i < 2; i++) { const e = P.eng[i]; e.starting = null; if (cold) Object.assign(e, { on: false, n1: 0, n2: 0, egt: 15, ff: 0 }); } P.hydraulics = cold ? 0 : 1; P.ice = 0; if (!cold) boot = Object.fromEntries(['pfd1', 'nd1', 'ewd', 'sd', 'pfd2', 'nd2', 'fcu', 'mcdu'].map((k) => [k, 1e3])); S.update(0.01);
  };

  // ---- Triebwerksstart ----
  function starter(i, dt) {
    const e = P.eng[i], m = S.sw['m' + (i + 1)], air = S.bleed > 22 || (P.air && P.ias > 230) || (P.air && e.n2 > 18), dead = f['eng' + (i + 1)] === 'dead' || S.sw['fire' + (i + 1)] || P.fuel <= 0;
    if (!m || dead) { if (e.on) e.on = false; e.starting = null; return; } if (e.on) return;
    if (!e.starting) { if (S.sw.mode !== 1 || !S.elec.dc) return; if (!air) { e.noAir = P.time; return; } e.starting = { t: 0, lit: 0 }; }
    const s = e.starting; s.t += dt; const lift = s.lit ? smooth(0, 16, s.lit) * 30 : 0, goal = s.lit ? 24 + lift + s.lit * 0.5 : Math.max(24, P.air ? 20 : 0), g = Math.min(goal, 58.5);
    e.n2 = toward(e.n2, g, dt * (s.lit ? 2.6 : 2.1)); if (!s.lit && e.n2 > 17 && !(S.sw.pumpL + S.sw.pumpR + S.sw.pumpC)) { e.noFuel = P.time; } if (!s.lit && e.n2 > 20) { s.lit = 0.01; } if (s.lit) { s.lit += dt; s.ff = 0.05 + 0.03 * smooth(4, 14, s.lit); e.egt = s.lit < 9 ? toward(e.egt, 610, dt * 85) : toward(e.egt, 430, dt * 22); e.n1 = toward(e.n1, Math.max(e.n1, 19.5 * smooth(2, 22, s.lit)), dt * 2); if (e.n2 >= 58 && e.n1 > 19) { e.on = true; e.fail = false; e.starting = null; if (f['eng' + (i + 1)] === 'out') delete f['eng' + (i + 1)]; } } else e.egt = toward(e.egt, 40, dt * 3);
  }

  // Was fehlt noch, damit das Triebwerk anläuft? Text für die Anleitung und der Schalter dazu.
  S.startInfo = (i) => {
    const e = P.eng[i], s = S.sw, n = i + 1, other = P.eng[1 - i].on && s['bleed' + (2 - i)];
    if (e.on) return { t: `Triebwerk ${n} läuft.` };
    if (s['fire' + n]) return { c: 'fire' + n, t: `Geht noch nicht: Der Feuerschalter ENG ${n} ist gedrückt. Klicke ihn noch einmal an.` };
    if (f['eng' + n] === 'dead') return { t: `Triebwerk ${n} ist beschädigt und lässt sich nicht starten.` };
    if (P.fuel <= 0) return { t: 'Kein Treibstoff mehr an Bord.' };
    if (!S.elec.dc) return { c: 'bat1', t: 'Geht noch nicht: Es fehlt Strom. Schalte BAT 1 ein.' };
    if (e.starting) return { c: 'ewd', t: `Triebwerk ${n} läuft an: N2 ${Math.round(e.n2)} von 58 %. Das dauert rund 30 Sekunden. MASTER ${n} nicht noch einmal anklicken.` };
    if (s.mode !== 1) return { c: 'mode', t: 'Geht noch nicht: Drehe den Knopf MODE zwischen den Schaltern auf IGN/START.' };
    if (S.bleed <= 22 && !other) {
      if (!s.apuM) return { c: 'apuM', t: 'Geht noch nicht: Es fehlt Druckluft. Schalte an der Decke APU MASTER SW ein.' };
      if (!s.apuS) return { c: 'apuS', t: 'Geht noch nicht: Es fehlt Druckluft. Drücke an der Decke APU START.' };
      if (!S.apu.avail) return { c: 'apuS', t: `Gleich: Die Hilfsturbine (APU) läuft hoch, ${Math.round(S.apu.n)} von 95 %.` };
      if (!s.apuBleed) return { c: 'apuBleed', t: 'Geht noch nicht: Es fehlt Druckluft. Schalte an der Decke APU BLEED ein.' };
      return { t: 'Gleich: Die Druckluft baut sich auf.' };
    }
    return { c: 'm' + n, t: s['m' + n] ? 'Triebwerk läuft gleich an.' : `Klicke MASTER ${n} einmal an.` };
  };
  S.startHelp = (i) => { const s = S.sw; s['fire' + (i + 1)] = 0; if (!S.elec.dc) s.bat1 = s.bat2 = 1; if (!P.eng[1 - i].on) s.apuM = s.apuS = s.apuBleed = 1; s.mode = 1; s['m' + (i + 1)] = 1; };

  S.lights = () => { const s = S.sw, on = S.elec.ac || S.elec.dc; return { beacon: on && s.beacon, nav: on && s.nav, strobe: S.elec.ac && (s.strobe === 2 || (s.strobe === 1 && P.air)), land: S.elec.ac && s.land, nose: S.elec.ac && P.gear > 0.9 ? s.nose : 0, turnoff: S.elec.ac && P.gear > 0.9 && s.turnoff }; };
  S.shut = (i) => { S.sw['m' + (i + 1)] = 0; };
  S.fail1 = (kind) => { // Panne auslösen
    if (kind === 'birds') { f.eng1 = f.eng2 = 'dead'; for (const e of P.eng) e.fail = true; S.birds = P.time; } else if (kind.startsWith('fire')) { f[kind] = P.time + 0.01; } else if (kind === 'eng1' || kind === 'eng2') { f[kind] = 'dead'; P.eng[kind === 'eng1' ? 0 : 1].fail = true; } else if (kind === 'flameout') { for (const e of P.eng) { e.on = false; } f.eng1 = f.eng2 = 'out'; } else f[kind] = P.time + 0.01;
  };
  S.agent = (i) => { if (S.sw['fire' + (i + 1)] && S.squib[i] > 0) { S.squib[i]--; S.fired[i] = P.time; if (f['fire' + (i + 1)] && !P.eng[i].on) f['fire' + (i + 1)] = -Math.abs(P.time + 6); } };

  S.update = (dt) => {
    const s = S.sw, E = P.eng, bat = s.bat1 || s.bat2, park = P.onGround && P.gs < 1 && P.parking;
    // Hilfsturbine
    const apuRun = s.apuM && s.apuS && (bat || S.elec.ac) && P.fuel > 0; S.apu.n = toward(S.apu.n, apuRun ? 100 : 0, dt * (apuRun ? 4 : 8)); S.apu.avail = S.apu.n > 95; S.apu.egt = toward(S.apu.egt, apuRun ? (S.apu.n < 60 ? 720 : 480) : 15, dt * 60); if (!s.apuM) s.apuS = 0;
    // Strom
    const g1 = s.gen1 && E[0].on && E[0].n2 > 54 && !f.gen1, g2 = s.gen2 && E[1].on && E[1].n2 > 54 && !f.gen2, ga = s.apuGen && S.apu.avail, ext = s.ext && park; if (s.ext && !park) s.ext = 0; if (!g1 && !g2 && !ga && !ext && P.air && P.ias > 100) S.rat = toward(S.rat, 1, dt / 5); else if (s.ram) S.rat = toward(S.rat, 1, dt / 3);
    const ac = !!(g1 || g2 || ga || ext), emer = !ac && S.rat > 0.9 && P.ias > 100; S.elec = { ac, dc: ac || emer || !!bat, emer, src: g1 && g2 ? 'GEN 1+2' : g1 ? 'GEN 1' : g2 ? 'GEN 2' : ga ? 'APU GEN' : ext ? 'EXT PWR' : emer ? 'EMER GEN' : bat ? 'BAT' : '—', g1, g2, ga, ext, park };
    for (const k of ['pfd1', 'nd1', 'ewd', 'sd', 'pfd2', 'nd2', 'fcu', 'mcdu']) { const on = ac || (emer && k !== 'pfd2' && k !== 'nd2' && k !== 'sd') || (bat && P.air && (k === 'pfd1' || k === 'ewd')) || (bat && !P.air && k === 'ewd'); boot[k] = on ? (boot[k] || 0) + dt : 0; S.power[k] = !on ? 0 : boot[k] > (k === 'fcu' ? 1 : 5) ? 1 : 0.5; }
    // Zapfluft und Triebwerksstart
    const bl = (s.apuBleed && S.apu.avail ? 39 : 0) || Math.max(s.bleed1 && E[0].on ? 34 + E[0].n1 * 0.12 : 0, s.bleed2 && E[1].on ? 34 + E[1].n1 * 0.12 : 0); S.bleed = toward(S.bleed, bl, dt * 25); starter(0, dt); starter(1, dt);
    // Trägheitsplattformen
    for (let i = 0; i < 3; i++) S.ir[i] = s['ir' + (i + 1)] && S.elec.dc ? Math.min(1, S.ir[i] + (P.gs < 2 ? dt / 45 : 0)) : 0; S.aligned = S.ir[0] >= 1 || S.ir[1] >= 1;
    // Hydraulik
    const e1 = s.hydG && E[0].n2 > 30, e2 = s.hydY && E[1].n2 > 30, wm = P.air && P.ias > 160; let g = f.hydG ? 0 : e1 ? 3000 : 0, y = f.hydY ? 0 : e2 || (s.hydE && ac) ? 3000 : 0; if (s.ptu && !f.hydG && !f.hydY && (e1 || e2)) { if (!g && y) g = 2850; if (!y && g) y = 2850; } void wm; const b = f.hydB ? 0 : (s.hydB && ac && (E[0].on || E[1].on)) ? 3000 : S.rat > 0.8 && P.ias > 130 ? 2500 : 0;
    S.hyd.g = toward(S.hyd.g, g, dt * 900); S.hyd.y = toward(S.hyd.y, y, dt * 900); S.hyd.b = toward(S.hyd.b, b, dt * 900); const h = (S.hyd.g > 1450) + (S.hyd.y > 1450) + (S.hyd.b > 1450); P.hydraulics = P.air ? Math.max(h >= 2 ? 1 : h ? 0.6 : 0, E.some((q) => q.n2 > 12) && P.ias > 150 ? 0.4 : 0) : h ? 1 : 0;
    const elac = S.elec.dc && (s.elac1 && !f.elac1) + (s.elac2 && !f.elac2 && ac), sec = S.elec.dc && (s.sec1 && !f.sec1) + (s.sec2 && !f.sec2 && ac), fac = (s.fac1 && !f.fac1) + (s.fac2 && !f.fac2); S.fcc = { elac, sec, fac };
    P.noFac = !fac; const alt = S.elec.emer || !S.aligned || (h < 2 && P.air) || f.adr || !elac || !fac; // Steuergesetze wie beim Airbus: mit ausgefahrenem Fahrwerk wird aus Alternate Law Direct Law
    P.law = P.air && ((!elac && !sec) || !P.hydraulics) ? 'mech' : alt && P.air && (!elac || !fac || f.adr) && P.gear > 0.95 ? 'direct' : alt ? 'alternate' : 'normal'; if (A.ap && (P.law !== 'normal' || !S.elec.dc || (S.elec.emer))) A.apOff('Der Autopilot hat sich abgeschaltet. Du fliegst.'); if (A.athr && (E.every((q) => !q.on) || !S.elec.dc)) A.athrOff();
    for (let i = 0; i < 2; i++) { const k = 'fire' + (i + 1); if (s[k]) { E[i].on = false; s['gen' + (i + 1)] &&= 1; } S.vib[i] = E[i].fail ? 2.5 + E[i].n1 * 0.05 : 0.3 + E[i].n1 * 0.004 + (P.ice > 0.2 ? P.ice * 3 : 0) + P.iceE[i] * 5; if (f[k] < 0 && P.time > -f[k]) delete f[k]; }
    // Vereisung
    P.aiE = [s.aiE1 && E[0].on ? 1 : 0, s.aiE2 && E[1].on ? 1 : 0]; const nip = P.airNow && P.airNow.T < 283 && env.weather?.icing && (env.inCloud?.(P.pos) || (P.onGround && env.weather.rain)); S.nip = !!nip;
    for (let i = 0; i < 2; i++) { P.iceE[i] = clamp(P.iceE[i] + dt * (nip && E[i].on && !P.aiE[i] ? 0.0045 : -(P.aiE[i] ? 0.04 : 0.003)), 0, 1); if (P.iceE[i] > 0.97 && P.air && E[i].on && !E[i].fail) { E[i].on = false; f['eng' + (i + 1)] = 'out'; P.iceE[i] = 0.6; } }
    const cold = P.airNow && P.airNow.T < 275 && env.weather?.icing && env.inCloud?.(P.pos); P.ice = clamp(P.ice + dt * (cold && !s.aiW ? 0.006 : -(s.aiW ? 0.05 : 0.004)), 0, 0.8); S.icing = !!cold;
    // Feuer im Frachtraum, Räumung
    for (const k of ['cargo1', 'cargo2']) if (s[k] && f[k] > 0) f[k] = -(P.time + 8); else if (f[k] < 0 && P.time > -f[k]) delete f[k];
    if (s.evac && P.onGround && P.gs < 1 && !E[0].on && !E[1].on) S.evac = Math.min(1, (S.evac || 0) + dt / 60); else if (!s.evac) S.evac = 0;
    // Kabine, Bremsen
    const want = P.alt < 8000 ? Math.max(P.elev / FT - 100, P.alt * 0.12) : 960 + (P.alt - 8000) * 0.235, c = S.cabin; c.vs = clamp((want - c.alt) * 2, -750, 900) * ((s.pack1 || s.pack2) && (E[0].on || E[1].on || S.apu.avail) ? 1 : 0); c.alt += (c.vs / 60) * dt; if (dt === 0.01) c.alt = want; c.dp = Math.max(0, (101325 * (Math.pow(1 - 6.875e-6 * Math.max(0, c.alt), 5.256) - Math.pow(1 - 6.875e-6 * Math.max(0, Math.min(P.alt, 36000)), 5.256))) / 6895);
    const br = P.onGround ? Math.max(P.brakes[0], P.brakes[1], P.abOut || 0) * (P.gs * KT) ** 2 : 0; S.brakeTemp += (br * 0.0032 - (S.brakeTemp - 80) * 0.0012 * (P.gear > 0.5 && P.air ? 3 : 1)) * dt;
    aural(dt); slow += dt; if (slow > 0.2) { slow = 0; ecam(); }
  };

  // ---- Stimmen und Töne ----
  function aural(dt) {
    const ra = P.ra, v = P.speeds(), t = S.tones, down = P.vs < -100 && P.air, on = S.elec.dc; const pass = (h) => lastRa > h && ra <= h && lastRa - ra < 60; if (!on) { S.tones = {}; return; }
    if (down || (P.air && ra < 60 && P.vs < 0)) { for (const h of [2500, 1000, 500, 400, 300, 200, 100, 50, 40, 30, 20, 10]) if (pass(h)) call(String(h), 6); const dh = A.dh; if (A.rwy && A.phase === 'approach') { if (pass(dh + 100) && dh > 150) call('hundredabove', 20); if (pass(dh) && dh > 0) call('minimum', 20); } }
    if (ra < 20 && P.air && P.vs < 0 && (P.lever[0] > 0.02 || P.lever[1] > 0.02) && P.gear > 0.9) call('retard', 1.6); lastRa = P.air ? ra : 1e4;
    const ga = P.lever[0] > 0.95;
    if (P.air && !flareSaid && S.sw.gpws0) {
      const sink = -P.vs; if (ra < 2450 && ra > 10) { if (sink > 1700 + ra * 1.5 && sink > 2100 + ra * 0.7) call('pullup', 1.6); else if (sink > 1050 + ra * 1.25) call('sinkrate', 3.2); }
      if (P.gear < 0.5 && ra < 500 && P.ias < 200 && P.vs < -100 && !ga) call('toolowgear', 3.4); else if (P.flapLever < 3 && P.gear > 0.9 && ra < 245 && P.ias < 170 && P.vs < -100 && !ga && !f.flaps && S.sw.gpws2) call('toolowflaps', 3.4);
      if (S.sw.gpws1 && A.app && A.dev && A.dev.gs < -1.3 && ra < 1000 && ra > 50 && !ga) call('glideslope', 3.4); if (abs(P.roll) > 45 && ra > 30) call('bankangle', 3);
      const look = env.ahead?.(P); S.terrain = look; if (look && ra > 40 && !(A.dev && A.rwy && A.dev.d < 9 * NM && abs(A.dev.loc) < 2.5 && P.flapLever)) call(look === 2 ? 'terrainpull' : 'terrain', look === 2 ? 2.6 : 5);
      if (P.air && P.vs < -250 && ga === false && A.phase === 'takeoff' && ra < 700 && P.time > 20) call('dontsink', 3);
    }
    const wsAct = env.shearNow?.(P); if (wsAct && ra < 1300 && P.air) { S.shear = P.time; call('windshear', 6); } S.shearOn = P.time - (S.shear ?? -99) < 12;
    t.stall = P.stall && P.air && ra > 5; if (t.stall) call('stall', 1.3); const max = v.max + 4; t.crc = (P.ias > (S.over ? v.max - 1 : max) || P.mach > (S.over ? 0.815 : 0.83)) && P.air; S.over = t.crc; S.low = P.air && P.ias < v.vls - 1 && ra > 100; if (P.air && P.law === 'normal' && ra > 100 && ra < 2000 && P.ias < v.vls - 9 && P.vs < 0 && !P.floor && P.flapLever >= 2) call('speed', 4.5);
    if (A.lost && A.lost.t !== S.lostAt) { S.lostAt = A.lost.t; S.apTone = P.time; } t.cavalry = P.time - (S.apTone ?? -9) < 1.4; if (A.athrLost && A.athrLost !== S.athrAt) { S.athrAt = A.athrLost; S.calls.push('chime'); }
    const near = abs(A.fcu.alt - A.indicated()); if (P.air && A.vert && !A.vert.startsWith('G/S') && A.vert !== 'ALT' && A.vert !== 'ALT*' && A.vert !== 'SRS' && !A.ap && near < 750 && near > 650 && P.gear < 0.1) call('cchord', 20);
    // Kollisionswarner
    tcas(dt); t.red = S.master.warn;
  }
  function tcas() {
    let worst = null; for (const o of (P.air && env.traffic?.list) || []) { if (!o.pos || o.ground) continue; const dx = o.pos[0] - P.pos[0], dz = o.pos[2] - P.pos[2], dh = (o.pos[1] - P.pos[1]) / FT, r = hypot(dx, dz); if (r > 25000 || abs(dh) > 9900) { o.tc = 0; continue; } const c = -((o.vel[0] - P.vel[0]) * dx + (o.vel[2] - P.vel[2]) * dz) / Math.max(r, 1), tau = c > 5 ? r / c : 999; o.tc = tau < 26 && abs(dh) < 700 && P.ra > 1000 ? 3 : tau < 42 && abs(dh) < 1000 ? 2 : r < 11000 && abs(dh) < 1200 ? 1 : 0; if (P.ra < 1000 && o.tc > 2) o.tc = 2; if (o.tc > 1 && (!worst || tau < worst.tau)) worst = { o, tau, dh, lvl: o.tc }; }
    const T = S.tcas; if (worst?.lvl === 3 && (!T || T.lvl < 3)) { const up = worst.dh < 60 && !(P.alt > 38000); S.tcas = { lvl: 3, up, t: P.time, o: worst.o }; call(up ? 'climb' : 'descend', 1); } else if (worst && !T) { S.tcas = { lvl: 2, t: P.time, o: worst.o }; call('traffic', 5); }
    else if (T && (!worst || (T.lvl === 3 && worst.lvl < 2)) && P.time - T.t > 4) { if (T.lvl === 3) call('clear', 5); S.tcas = null; } else if (T?.lvl === 3 && P.time - T.t > 6 && !T.again && (T.up ? P.vs < 1200 : P.vs > -1200)) { T.again = true; call(T.up ? 'climb' : 'descend', 1); } if (S.tcas?.lvl === 3) S.tcas.ok = S.tcas.up ? P.vs > 1400 : P.vs < -1400;
  }

  // ---- Warnanzeige: Titel und Schritte im Original, dazu die deutsche Erklärung ----
  const step = (t, a, de, done) => ({ t, a, de, done: !!done });
  function ecam() {
    const w = [], s = S.sw, E = P.eng, add = (id, lvl, title, de, steps = [], page) => w.push({ id, lvl, title, de, steps, page }), fly = P.air || P.gs > 80, out = [0, 1].filter((i) => !E[i].on && !E[i].starting && (P.air || s['m' + (i + 1)] || f['eng' + (i + 1)]));
    const quiet = P.phaseInhibit; if (S.over) {
      const v = P.speeds(), f = P.flapLever, flaps = f && v.max === v.vfe && A.phase !== 'approach', gear = !flaps && P.gearLever && v.max === 280;
      add('over', 3, 'OVER SPEED', `Erlaubt sind jetzt höchstens ${Math.round(v.max)} Knoten${flaps || f && v.max === v.vfe ? ', weil die Klappen draussen sind' : gear ? ', weil das Fahrwerk draussen ist' : ''}. Du fliegst ${Math.round(P.ias)}.`, [
        step('SPEED', 'REDUCE', 'Schubhebel ganz zurück (Taste S), danach wieder auf CL', P.lever[0] <= 0.05 && P.lever[1] <= 0.05),
        ...(flaps ? [step('FLAPS', 'RETRACT', 'Klappen eine Stufe einfahren (Umschalt+F)')] : []),
        ...(P.vs < -300 && !A.ap ? [step('MAN PITCH UP', '', 'Nase leicht heben, weniger sinken')] : []),
        ...(f < 4 ? [step('SPD BRK', 'EXTEND', 'Bremsklappen ausfahren (Taste V), danach wieder ein', P.brakeLever >= 0.5)] : [])]);
    }
    if (P.air && P.ra > 1500 && !S.over && P.ias < P.speeds().vls && P.lever[0] <= 0.05 && P.lever[1] <= 0.05 && out.length < 2) add('slow', 3, 'SPEED LOW', `Zu langsam. Du fliegst ${Math.round(P.ias)} Knoten, nötig sind mindestens ${Math.round(P.speeds().vls)}.`, [step('THR LEVERS', 'CL', 'Schubhebel wieder nach vorn auf CL (Taste W)'), ...(P.brakeLever ? [step('SPD BRK', 'RET', 'Bremsklappen einfahren (Taste V)')] : [])]);
    for (const i of [0, 1]) if (f['fire' + (i + 1)] > 0) add('fire' + i, 3, `ENG ${i + 1} FIRE`, `Feuer im Triebwerk ${i + 1}. Es wird abgestellt und gelöscht.`, [step(`THR LEVER ${i + 1}`, 'IDLE', `Schubhebel ${i + 1} auf Leerlauf`, P.lever[i] <= 0.03), step(`ENG MASTER ${i + 1}`, 'OFF', `Hauptschalter ${i + 1} hinter den Schubhebeln auf OFF`, !s['m' + (i + 1)]), step(`ENG ${i + 1} FIRE P/B`, 'PUSH', `Roten Feuerknopf ${i + 1} oben an der Decke drücken`, s['fire' + (i + 1)]), step('AGENT 1', 'DISCH', 'Löschknopf AGENT daneben drücken', S.squib[i] < 2)], 'eng');
    if (out.length === 2 && fly) add('dual', 3, 'ENG DUAL FAILURE', 'Beide Triebwerke stehen. Du bist jetzt ein Segelflugzeug: rund 17 km Weg pro 1000 m Höhe.', [step('OPT SPEED', String(Math.round(P.speeds().dot)), 'Diese Fahrt halten, damit gleitest du am weitesten', abs(P.ias - P.speeds().dot) < 12), step('EMER ELEC PWR', 'MAN ON', 'Die Stauluftturbine fährt aus und liefert Strom', S.rat > 0.9), step('ENG MODE SEL', 'IGN', 'Drehknopf zwischen den Hauptschaltern auf IGN/START', s.mode === 1), step('LANDING SITE', 'SELECT', 'Landeplatz wählen und darauf zufliegen')], 'eng');
    else for (const i of out) { if (!fly || f['fire' + (i + 1)] > 0) continue; const ok = P.lever[i] <= 0.03; add('eng' + i, 2, `ENG ${i + 1} FAIL`, `Triebwerk ${i + 1} liefert keinen Schub mehr. Mit dem anderen fliegst du sicher weiter.`, [step('ENG MODE SEL', 'IGN', 'Drehknopf auf IGN/START', s.mode === 1), step(`THR LEVER ${i + 1}`, 'IDLE', `Schubhebel ${i + 1} auf Leerlauf`, ok), step(`ENG MASTER ${i + 1}`, 'OFF', `Hauptschalter ${i + 1} auf OFF`, !s['m' + (i + 1)])], 'eng'); }
    if (!S.elec.ac && P.air) add('emer', 3, 'ELEC EMER CONFIG', 'Nur noch Notstrom. Ein Teil der Bildschirme bleibt dunkel.', [step('EMER GEN', 'ON', 'Stauluftturbine liefert Strom', S.elec.emer)], 'elec');
    const test = S.cfgTest != null && P.time - S.cfgTest < 6 && P.time >= S.cfgTest, cfg = !P.air && P.gs < 100 && (P.lever[0] > 0.7 || test) && (!P.touch || test) && (E[0].on || test); toCfg = cfg ? toCfg + 0.2 : 0; if (cfg) { if (P.flapLever === 4) add('cfgF', 3, 'CONFIG FLAPS NOT IN T.O CONFIG', 'Die Klappen stehen auf FULL. Zum Starten brauchst du 1, 2 oder 3.', [step('FLAPS', '1+F', 'Klappenhebel auf 1')]); if (!P.flapLever) add('cfgF', 3, 'CONFIG FLAPS NOT IN T.O CONFIG', 'Klappen stehen noch auf 0. So hebt das Flugzeug zu spät ab.', [step('FLAPS', '1+F', 'Klappenhebel auf 1')]); if (test && !P.spoilArmed) add('cfgSp', 2, 'CONFIG GND SPLRS NOT ARMED', 'Die Bodenspoiler sind nicht scharf.', [step('GND SPLRS', 'ARM', 'Bodenspoiler scharf stellen')]); if (test && P.autobrake !== 3) add('cfgA', 2, 'CONFIG AUTO BRK NOT MAX', 'Die Autobremse steht nicht auf MAX.', [step('AUTO BRK', 'MAX', 'Taste MAX drücken')]); if (P.parking && !test) add('cfgP', 3, 'CONFIG PARK BRK ON', 'Die Parkbremse ist noch angezogen.', [step('PARK BRK', 'OFF', 'Parkbremse lösen')]); if (P.brakeLever) add('cfgS', 3, 'CONFIG SPD BRK NOT RETRACTED', 'Bremsklappen sind ausgefahren.', [step('SPD BRK', 'RET', 'Bremsklappenhebel ganz vor')]); }
    if (P.air && P.ra < 750 && P.vs < -100 && !P.gearLever && P.ias < 190 && A.phase === 'approach') add('gear', 3, 'L/G GEAR NOT DOWN', 'Das Fahrwerk ist noch eingefahren.', [step('L/G LEVER', 'DOWN', 'Fahrwerkshebel nach unten')], 'wheel');
    if (f.hydG) add('hydG', 2, 'HYD G SYS LO PR', 'Das grüne Hydrauliksystem ist leer. Die anderen beiden steuern weiter.', [step('PTU', 'OFF', 'Druckübertragung ausschalten', !s.ptu), step('GREEN ENG 1 PUMP', 'OFF', 'Grüne Pumpe ausschalten', !s.hydG)], 'hyd'); if (f.hydY) add('hydY', 2, 'HYD Y SYS LO PR', 'Das gelbe Hydrauliksystem ist leer.', [step('PTU', 'OFF', 'Druckübertragung ausschalten', !s.ptu), step('YELLOW ENG 2 PUMP', 'OFF', 'Gelbe Pumpe ausschalten', !s.hydY)], 'hyd');
    for (const i of [1, 2]) if (f['gen' + i] && E[i - 1].on) add('gen' + i, 2, `ELEC GEN ${i} FAULT`, `Generator ${i} liefert keinen Strom. Der andere versorgt alles.`, [step(`GEN ${i}`, 'OFF THEN ON', 'Einmal aus- und wieder einschalten', !s['gen' + i]), step('APU', 'START', 'Hilfsturbine als Ersatz starten', S.apu.avail)], 'elec');
    if (P.law === 'alternate' && P.air && out.length < 2) add('law', 2, 'F/CTL ALTN LAW', 'Die Schutzfunktionen der Steuerung sind eingeschränkt. Weich steuern.', [step('MAX SPEED', '320 KT', 'Nicht schneller als 320 Knoten', P.ias < 320)], 'fctl');
    if (P.law === 'direct') add('law', 2, 'F/CTL DIRECT LAW', 'Der Stick bewegt die Ruder jetzt direkt, ohne Schutz und ohne automatisches Trimmen. Ganz kleine Bewegungen.', [step('MAN PITCH TRIM', 'USE', 'Mit dem Trimmrad (Bild auf und Bild ab) die Nase halten'), step('MAX SPEED', '320 KT', 'Nicht schneller als 320 Knoten', P.ias < 320)], 'fctl');
    if (P.law === 'mech') add('law', 3, 'F/CTL MECHANICAL BACK UP', 'Der Stick ist ohne Wirkung. Nur Trimmrad (Nase) und Pedale (Kurve) steuern noch.', [step('MAN PITCH TRIM', 'USE', 'Bild auf und Bild ab'), step('RUDDER', 'USE', 'Pedale Q und E'), step('ELAC / SEC', 'ON', 'Steuerrechner an der Decke wieder einschalten')], 'fctl');
    if (!P.law.startsWith('m')) for (const [k, n, de] of [['elac', 'ELAC', 'Dieser Rechner steuert Querruder und Höhenruder.'], ['sec', 'SEC', 'Dieser Rechner steuert Störklappen und hilft beim Höhenruder.'], ['fac', 'FAC', 'Dieser Rechner dämpft das Gieren und überwacht die Fahrt.']]) for (const i of [1, 2]) if ((f[k + i] || !s[k + i]) && (E[0].on || E[1].on)) add(k + i, 2, `F/CTL ${n} ${i} FAULT`, de + ' Der zweite übernimmt.', [step(`${n} ${i}`, 'OFF THEN ON', 'An der Decke aus- und wieder einschalten', s[k + i] && !f[k + i])], 'fctl');
    for (const [i, n, de] of [[1, 'FWD', 'vorderen'], [2, 'AFT', 'hinteren']]) if (f['cargo' + i] > 0) add('cargo' + i, 3, `SMOKE ${n} CARGO SMOKE`, `Rauch im ${de} Frachtraum. Löschen und so bald wie möglich landen.`, [step(`AGENT ${n}`, 'DISCH', 'Löschknopf CARGO SMOKE an der Decke rechts drücken', s['cargo' + i]), step('LAND ASAP', '', 'So bald wie möglich landen')]);
    for (const i of [0, 1]) if (P.iceE[i] > 0.25) add('iceE' + i, 2, `ENG ${i + 1} ICING`, `Eis im Einlauf von Triebwerk ${i + 1}: weniger Schub, es rüttelt.`, [step(`ENG ${i + 1} ANTI ICE`, 'ON', 'Triebwerksenteisung oben einschalten', P.aiE[i])], 'eng');
    if (!s.gpws0 && P.air) add('gpws', 2, 'NAV GPWS FAULT', 'Die Bodenwarnung ist ausgeschaltet.', [step('GPWS SYS', 'ON', 'An der Decke links wieder einschalten')]); if (S.icing && !s.aiW && P.air) add('ice', 2, 'ANTI ICE ICE DETECTED', 'Am Flügel bildet sich Eis.', [step('WING ANTI ICE', 'ON', 'Flügelenteisung oben einschalten', s.aiW), step('ENG 1+2 ANTI ICE', 'ON', 'Triebwerksenteisung einschalten', s.aiE1 && s.aiE2)]);
    if (P.fuel < 1500 && fly) add('fuel', 2, 'FUEL L+R WING TK LO LVL', 'Der Treibstoff wird knapp. Bald landen.', [], 'fuel'); if (S.brakeTemp > 300) add('hot', 2, 'BRAKES HOT', 'Die Bremsen sind über 300 Grad heiss.', [step('BRK FAN / TAXI', 'SLOW', 'Langsam rollen und abkühlen lassen')], 'wheel'); if (A.lost && P.time - A.lost.t < 9 && !P.onGround) add('ap', 3, 'AUTO FLT AP OFF', A.lost.why || 'Der Autopilot ist aus. Du fliegst.', []);
    void quiet; S.warn = w.sort((a, b) => b.lvl - a.lvl).filter((q) => !S.cleared.has(q.id)); for (const id of [...S.cleared]) if (!w.some((q) => q.id === id)) S.cleared.delete(id);
    const ids = new Set(w.map((q) => q.id)); for (const q of w) if (!seen.has(q.id)) { seen.add(q.id); S.log.push({ t: P.time, title: q.title }); if (q.id === 'ap') continue; if (q.lvl === 3) S.master.warn = true; else { S.master.caution = true; S.calls.push('chime'); } } for (const id of seen) if (!ids.has(id)) seen.delete(id); if (!w.some((q) => q.lvl === 3 && q.id !== 'ap')) S.master.warn = false; if (!w.some((q) => q.lvl === 2)) S.master.caution = false; S.active = S.warn.find((q) => q.id !== 'ap') || null;
    // Merkzeilen
    const m = [], to = !P.air && !P.touch && E[0].on && E[1].on && P.gs < 80, ld = P.air && P.ra < 2200 && A.phase === 'approach'; if (to) m.push(['T.O', P.autobrake === 3 ? 'AUTO BRK MAX' : ['AUTO BRK', 'MAX'], P.autobrake === 3], ['', s.seat && s.smoke ? 'SIGNS ON' : ['SIGNS', 'ON'], s.seat && s.smoke], ['', P.spoilArmed ? 'SPLRS ARM' : ['SPLRS', 'ARM'], P.spoilArmed], ['', P.flapLever > 0 && P.flapLever < 4 ? 'FLAPS T.O' : ['FLAPS', 'T.O'], P.flapLever > 0 && P.flapLever < 4]); if (ld) m.push(['LDG', P.gear === 1 ? 'LDG GEAR DN' : ['LDG GEAR', 'DN'], P.gear === 1], ['', s.seat ? 'SIGNS ON' : ['SIGNS', 'ON'], s.seat], ['', P.spoilArmed ? 'SPLRS ARM' : ['SPLRS', 'ARM'], P.spoilArmed], ['', P.flapLever === 4 ? 'FLAPS FULL' : ['FLAPS', 'FULL'], P.flapLever === 4]); if (test && !w.some((q) => q.id.startsWith('cfg'))) m.unshift(['', 'T.O CONFIG NORMAL', true]); S.memo = m;
    const r = []; if (s.evac) r.push('EVAC'); if (S.nip) r.push('ICING COND'); if (A.exped) r.push('EXPED'); if (!s.gpws1) r.push('GPWS G/S OFF'); if (!s.gpws2) r.push('GPWS FLAP OFF'); if (P.flex) r.push('FLEX T.O'); if (P.parking) r.push('PARK BRK'); if (P.spoilArmed && !to && !ld) r.push('GND SPLRS ARMED'); if (P.brakeLever) r.push('SPEED BRK'); if (s.seat) r.push('SEAT BELTS'); if (S.apu.avail) r.push('APU AVAIL'); if (S.rat > 0.5) r.push('RAT OUT'); if (s.aiE1 || s.aiE2) r.push('ENG A.ICE'); if (s.aiW) r.push('WING A.ICE'); if (s.land) r.push('LDG LT'); if (P.autobrake && P.air) r.push(['', 'AUTO BRK LO', 'AUTO BRK MED', 'AUTO BRK MAX'][P.autobrake]); if (s.mode === 1) r.push('IGNITION'); S.right = r;
  }
  S.cancel = (k) => { if (k === 'warn') S.master.warn = false; else S.master.caution = false; }; S.clear = () => { if (S.active) S.cleared.add(S.active.id); };
  S.pageNow = () => { if (S.page !== 'auto') return S.page; if (S.active?.page) return S.active.page; if (P.eng.some((e) => e.starting) || S.sw.mode === 1) return 'eng'; if (S.apu.n > 1 && S.apu.n < 100) return 'apu'; if (!P.air) return P.eng[0].on ? (P.lever[0] > 0.7 ? 'eng' : 'wheel') : 'door'; if (P.gearLever && P.alt < 16000) return 'wheel'; if (A.phase === 'takeoff' || A.phase === 'climb' && P.ra < 4000) return 'eng'; return 'cruise'; };
  void RAD; void diff; return S;
}
