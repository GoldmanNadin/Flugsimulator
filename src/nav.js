// Navigation: Pisten mit Landehilfe (ILS), Funkfeuer, Abflug- und Anflugwege, Streckenbau.
// Funkfeuer und Pisten stammen aus offenen Daten (OurAirports, OpenStreetMap). Abflug- und Anflugwege sind vereinfacht und nicht für echte Navigation gedacht.
import { FT, NM, RAD, tan, abs } from './math.js';
import { ahead, bearing, dist, magnetic, toWorld } from './geo.js';

export const BEACONS = Object.fromEntries(Object.entries({
  MUN: [48.1803, 11.816, 'VOR', 112.3], MAH: [48.2634, 11.3119, 'VOR', 115.2], MDF: [48.2347, 12.3374, 'VOR', 117.0], MBG: [48.5734, 12.261, 'VOR', 117.15], WLD: [48.5794, 11.1294, 'VOR', 112.8], EUR: [47.735, 11.2494, 'VOR', 115.2],
  KPT: [47.7458, 10.3497, 'VOR', 109.6], SBG: [48.0026, 12.8928, 'VOR', 113.8], KLO: [47.4571, 8.5456, 'VOR', 114.85], ZUE: [47.5922, 8.8177, 'VOR', 110.05], RTT: [47.4309, 11.9401, 'NDB', 303], INN: [47.23, 11.4019, 'NDB', 420], LNZ: [48.2297, 14.1032, 'VOR', 116.6], TGO: [48.6184, 9.2592, 'VOR', 112.5], LBU: [48.913, 9.34, 'VOR', 109.2], KTI: [47.2155, 11.0278, 'NDB', 413],
}).map(([n, [la, lo, kind, f]]) => { const [x, z] = toWorld(la, lo); return [n, { name: n, x, z, kind, f }]; }));

// Landehilfen: Kennung, Frequenz, Gleitwinkel, höchste Nebelstufe (3 = Blindlandung), Fuss über Grund für die Entscheidung
export const ILS = {
  EDDM: { '08L': ['IMNW', 110.3, 3, 3, 200], '08R': ['IMSW', 109.3, 3, 3, 200], '26L': ['IMSE', 108.3, 3, 3, 200], '26R': ['IMNE', 108.7, 3, 3, 200] },
  LSZH: { 14: ['IKL', 108.3, 3, 3, 200], 16: ['IZH', 110.5, 3, 3, 200], 28: ['IZW', 109.75, 3.3, 1, 400], 34: ['IZS', 110.75, 3, 1, 250] },
  LOWS: { 15: ['OES', 109.9, 3, 3, 200] }, LOWI: { 26: ['OEV', 111.1, 3.77, 0, 1000] }, EDNY: { 24: ['IFHA', 111.95, 3, 1, 200] },
  EDJA: { 24: ['IMM', 108.7, 3, 1, 200] }, EDDS: { '07': ['ISTE', 109.5, 3, 3, 200], 25: ['ISTW', 109.9, 3, 3, 200] }, LOWL: { '08': ['OEM', 110.55, 3, 1, 200], 26: ['OEL', 109.3, 3, 3, 200] },
};
const FREQ = { EDDM: ['Turm München', 118.7], LSZH: ['Turm Zürich', 118.1], LOWS: ['Turm Salzburg', 118.1], LOWI: ['Turm Innsbruck', 120.1], EDNY: ['Turm Friedrichshafen', 120.075], EDJA: ['Turm Memmingen', 126.855], EDDS: ['Turm Stuttgart', 118.805], LOWL: ['Turm Linz', 118.8] };
export const TOWER = FREQ;
export const SINK = 255; // geplanter Sinkflug in Fuss pro Seemeile: flach genug, um unter 10000 ft auf 250 kt zu bremsen

export function runway(ap, name) { // eine Landerichtung: Schwelle, Aufsetzpunkt, Kurs (Gitter und missweisend)
  for (const r of ap.runways) for (let i = 0; i < 2; i++) if (r.n[i] === name) {
    const a = i ? r.b : r.a, b = i ? r.a : r.b, brg = bearing(...a, ...b), full = dist(...a, ...b), [x, z] = ahead(...a, brg, r.d[i]), ils = ILS[ap.id]?.[name];
    const gs = ils?.[2] || 3, [tx, tz] = ahead(x, z, brg, 300), [lx, lz] = ahead(...b, brg, 280);
    return { ap: ap.id, city: ap.name, name, x, z, tx, tz, lx, lz, brg, mag: magnetic(brg, x), elev: ap.elev, elevFt: ap.elev / FT, w: r.w, full, len: full - r.d[i], start: a, end: b, shift: r.d[i], gs, ils: ils?.[0], freq: ils?.[1], cat: ils?.[3] || 0, dh: ils?.[4] || 500 };
  }
  return null;
}
export const ends = (ap) => ap.runways.flatMap((r) => r.n).sort();
export const local = (r, x, z) => { const s = Math.sin(r.brg * RAD), c = -Math.cos(r.brg * RAD), dx = x - r.x, dz = z - r.z; return { along: dx * s + dz * c, right: -dx * c + dz * s }; }; // Lage relativ zur Schwelle
export function deviation(r, x, y, z) { // Ablage vom Leitstrahl in Punkten (1 Punkt = 0.8° seitlich, 0.4° in der Höhe)
  const s = Math.sin(r.brg * RAD), c = -Math.cos(r.brg * RAD), dx = x - r.lx, dz = z - r.lz, along = dx * s + dz * c, right = -dx * c + dz * s, g = (x - r.tx) * s + (z - r.tz) * c;
  return { loc: Math.atan2(right, -along) / RAD / 0.8, gs: g < -60 ? (Math.atan2(y - 3.1 - r.elev, -g) / RAD - r.gs) / 0.4 : 0, xtk: right, d: -g, path: r.elev + Math.max(0, -g) * tan(r.gs * RAD) };
}

// Pisten für die Planung: bevorzugte Start- und Landerichtungen
export const PREFER = { EDDM: { dep: ['26L', '26R', '08L', '08R'], arr: ['26R', '26L', '08L', '08R'] }, LSZH: { dep: ['28', '16', '32', '10'], arr: ['14', '16', '28', '34'] }, LOWS: { dep: ['33', '15'], arr: ['15'] }, LOWI: { dep: ['08', '26'], arr: ['26'] }, EDNY: { dep: ['24', '06'], arr: ['24', '06'] }, EDJA: { dep: ['24', '06'], arr: ['24', '06'] }, EDDS: { dep: ['25', '07'], arr: ['25', '07'] }, LOWL: { dep: ['26', '08'], arr: ['26', '08'] } };
// Wege im Gebirge folgen dem Tal. Punkte als [Name, x, z, Mindesthöhe in ft] oder Funkfeuer.
const TAL = {
  LOWI: { dep: { 26: [['WI401', 25000, 37400], ['WI402', 17500, 35300], ['WI403', 9500, 33400], ['WI404', 1500, 36000]], '08': [['WI801', 44500, 35300], ['WI802', 54000, 32700], ['WI803', 62500, 28000], ['RTT']] }, arr: { 26: [['RTT', 9500], ['WI26I', 21.6, 9500]] } },
  LOWS: { dep: { 15: [['WS501', 2.2, 0], ['WS502', 5, -7000]] } },
};
const VIA = { 'EDDM-LOWI': ['MUN'], 'EDDM-LOWS': ['MDF'], 'EDDM-LSZH': ['MAH', 'KPT', 'ZUE'], 'EDDM-EDNY': ['MAH', 'KPT'], 'LOWS-LSZH': ['EUR', 'KPT', 'ZUE'], 'LOWS-EDNY': ['EUR', 'KPT'], 'LOWI-LSZH': ['KPT', 'ZUE'], 'LOWI-EDNY': ['KPT'], 'LOWS-LOWI': ['SBG'], 'EDNY-LSZH': ['ZUE'],
  'EDDM-LOWL': ['MDF', 'LNZ'], 'EDDM-EDJA': ['MAH'], 'EDDM-EDDS': ['WLD', 'TGO'], 'LOWS-LOWL': ['LNZ'], 'LOWI-LOWL': ['RTT', 'SBG', 'LNZ'], 'LSZH-LOWL': ['ZUE', 'KPT', 'MUN', 'MDF', 'LNZ'], 'EDNY-LOWL': ['KPT', 'MUN', 'MDF', 'LNZ'], 'EDJA-LOWL': ['MAH', 'MDF', 'LNZ'], 'EDDS-LOWL': ['WLD', 'MBG', 'LNZ'], 'LOWI-EDDS': ['KPT', 'TGO'], 'LOWS-EDDS': ['MUN', 'WLD', 'TGO'], 'LOWI-EDJA': ['KPT'], 'LOWS-EDJA': ['EUR', 'KPT'], 'EDJA-LSZH': ['ZUE'], 'EDDS-LSZH': ['ZUE'], 'EDDS-EDNY': ['TGO'], 'EDDS-EDJA': ['TGO'] };

export function buildRoute({ from, to, cruise, scenic = false }) { // from, to = Pisten aus runway()
  const legs = [], add = (name, x, z, o = {}) => { const p = legs.at(-1); if (!p || dist(p.x, p.z, x, z) > 1500) legs.push({ name, x, z, ...o }); };
  if (from) {
    add('RW' + from.name, ...from.end, { rwy: from, dep: true }); const t = TAL[from.ap]?.dep?.[from.name], e = from.elevFt;
    if (t) for (const [n, a, b] of t) { if (b == null) { const k = BEACONS[n]; add(n, k.x, k.z, { sid: true }); } else if (abs(a) < 100) add(n, ...ahead(...from.end, from.brg, a * NM, b), { sid: true }); else add(n, a, b, { sid: true }); }
    else add('D' + from.name.slice(0, 2) + '3', ...ahead(...from.end, from.brg, 3.2 * NM), { sid: true, over: true, min: e + 1500 });
  }
  const back = to && TAL[to.ap]?.arr?.[to.name], arr = [];
  if (to) {
    const faf = Math.ceil((to.elevFt + 2700) / 1000) * 1000, dF = ((faf - to.elevFt) * FT) / tan(to.gs * RAD);
    if (back) for (const [n, a, b] of back) { if (b == null) { const k = BEACONS[n]; arr.push([n, k.x, k.z, { alt: a, star: true }]); } else arr.push([n, ...ahead(to.tx, to.tz, to.brg, -a * NM), { alt: b, star: true, gsFix: true }]); }
    else { arr.push(['CI' + to.name, ...ahead(to.tx, to.tz, to.brg, -dF - 6 * NM), { alt: faf, star: true }], ['FI' + to.name, ...ahead(to.tx, to.tz, to.brg, -dF), { alt: faf, star: true, gsFix: true }]); }
  }
  if (from && to && from.ap !== to.ap) {
    const k = VIA[from.ap + '-' + to.ap] || [...(VIA[to.ap + '-' + from.ap] || [])].reverse();
    for (const n of k) if (!arr.some((a) => a[0] === n)) { const b = BEACONS[n], l = legs.at(-1); const turn = abs(((bearing(l.x, l.z, b.x, b.z) - bearing(b.x, b.z, arr[0][1], arr[0][2]) + 540) % 360) - 180); if (turn < 110) add(n, b.x, b.z); }
  }
  if (to) { // Gegenanflug einfügen, wenn der Weg sonst zu scharf eindreht
    const l = legs.at(-1), [, ax, az, o] = arr[0]; if (l && !back) { const side = local(to, l.x, l.z), turn = abs(((bearing(l.x, l.z, ax, az) - to.brg + 540) % 360) - 180); if (turn > 95) { const s = side.right > 0 ? 1 : -1; const [bx, bz] = ahead(ax, az, to.brg, -1 * NM, s * 5.5 * NM); add('B' + to.name, bx, bz, { alt: o.alt + 1000, star: true }); } }
    for (const a of arr) add(...a); add('RW' + to.name, to.tx, to.tz, { rwy: to, alt: to.elevFt + 50 });
  }
  // Freiwillige, fiktive Rundstrecke über das Alpenvorland im freien Flug.
  if(scenic && from?.ap==='EDDM' && to?.ap==='LSZH'){
    const k=legs.findIndex(l=>l.name==='KPT')
    if(k>0)legs.splice(k+1,0,...[
      [-129,-9],[-151,-58],[-122,-97],[56,-93],[154,-67],[169,15],[122,66],[21,52],[-83,32]
    ].map(([x,z],i)=>({name:'ALP'+(i+1),x:x*1000,z:z*1000})))
  }
  let len = 0; for (let i = 1; i < legs.length; i++) len += legs[i].d = dist(legs[i - 1].x, legs[i - 1].z, legs[i].x, legs[i].z);
  const nm = len / NM; cruise ||= Math.round(Math.min(36, Math.max(nm < 45 ? Math.ceil(Math.max(from?.elevFt || 0, to?.elevFt || 0) / 1000) + 3 : 9, (nm - 10) / 6))) * 1000; // so hoch, dass Steig- und Sinkflug samt etwas Reiseflug in die Strecke passen
  if (to?.ap === 'LOWI' || from?.ap === 'LOWI') cruise = Math.max(cruise, 14000);
  // Höhenprofil rückwärts von der Landebahn
  for (let i = legs.length - 1; i > 0; i--) { const w = legs[i], n = legs[i + 1]; w.pa = w.alt ?? (n ? Math.min(cruise, n.pa + (w.dep ? 0 : (n.d / NM) * SINK)) : cruise); } if (legs[0]) legs[0].pa = legs[0].alt ?? cruise;
  return { from, to, legs, len, cruise };
}
export function pathAlt(route, i, left) { // Sollhöhe des Sinkprofils, left = Meter bis Punkt i
  const n = route.legs[i], p = route.legs[i - 1]; if (!n) return 0; const up = n.pa + (left / NM) * SINK, top = p && p.alt != null ? p.pa : route.cruise; return Math.min(route.cruise, Math.max(n.pa, Math.min(up, Math.max(top, n.pa))));
}
