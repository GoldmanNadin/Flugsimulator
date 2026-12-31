// Aussenhaut der Flugzeuge: Lack, blankes Metall, Glas und Schmutz. Spiegelt den Himmel, leuchtet nachts aus den Kabinenfenstern.
import { AIRLINE } from './models.js';
import * as THREE from 'three';
import { airy } from './sky.js';

export const SHINE = /* glsl */ `
vec3 shine(vec3 n, vec3 base, float metal, float rough, vec3 rel) { // Spiegelung der Umgebung, n im Kameraraum
  vec3 v = normalize(vViewPosition), r = inverseTransformDirection(reflect(-v, n), viewMatrix); float nv = max(dot(n, v), 0.), F = pow(1. - nv, 5.) * (1. - rough * .8);
  vec3 up = skyMirror(normalize(vec3(r.x, max(r.y, .01), r.z)), rel), low = (uSunCol * max(uSun.y, 0.) + uAmb) * vec3(.034, .038, .028), e = mix(low, up, smoothstep(-.12 - rough * .3, .06 + rough * .4, r.y));
  e = mix(e, (uAmb * .318 + low) * .8, rough * rough); return e * mix(vec3(.045 + .955 * F), base + (1. - base) * F, metal); }
`;
function title() { // Schriftzug einer erfundenen Fluglinie
  const c = document.createElement('canvas'); c.width = 1400; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1400, 150); g.fillStyle = '#fff'; g.font = 'italic 700 128px B612, Arial, sans-serif'; g.textBaseline = 'middle'; g.fillText(AIRLINE.name.toUpperCase(), 14, 80, 1366); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
export const second = { value: new THREE.Color(AIRLINE.blau[2]) }; // zweite Farbe der eigenen Fluglinie
export const flood = { value: 0 }; // Flutlicht des Vorfelds auf dem eigenen Flugzeug
export function lack(noise, { own = false, lit = 1 } = {}) {
  const spin = { value: new THREE.Vector2(0, 0) }, fire = { value: new THREE.Vector2() };
  const m = airy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0 }), {
    key: 'lack' + own, uniforms: { uGrit: { value: noise }, uSpin: spin, uFire: fire, uTitle: { value: own ? title() : noise }, uTitleOn: { value: own ? 1 : 0 }, uSecond: second, uFlood: own ? flood : { value: lit } }, vars: 'varying vec3 vP, vAcc; varying float vMt;', vhead: 'attribute float mat; attribute vec3 acc;', vmain: 'vP = position; vMt = mat; vAcc = acc;',
    fhead: SHINE + 'uniform sampler2D uGrit; uniform vec2 uSpin, uFire; uniform sampler2D uTitle; uniform float uTitleOn, uFlood; uniform vec3 uSecond; float jDirt, jLit, jGlass; float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; } float edge(vec2 p, vec2 b, float r, float px) { return smoothstep(.012 + px, .004, abs(box(p, b, r))); }', // mat: 0 Lack, 1 Metall, 4 Triebwerksschaufeln, 5 Gummi, 6 Rumpf, 7 Nabe
    color: `float far = length(vAir), fine = 1. - smoothstep(60., 260., far); float ax = abs(vP.x), sx = sign(vP.x); jLit = 0.; jGlass = 0.; vec3 P = vP;
      vec4 s1 = texture2D(uGrit, vec2(P.y * .55 + ax * .21, P.z * .035)), s2 = texture2D(uGrit, vec2(ax * .9 + P.y * .7, P.z * .11 + .3)), s3 = texture2D(uGrit, P.zy * .31 + ax * .13);
      float hull = step(5.5, vMt) * step(vMt, 6.5), wingy = step(2.2, ax) * step(vMt, 1.5), eng = length(vec2(ax - 5.75, P.y + 1.42)); if (eng > 1.36 || P.z > .3) eng = 9.;
      jDirt = smoothstep(.42, .75, s1.r * .6 + s2.g * .4) * .13 + hull * smoothstep(-.2, -1.5, P.y) * .34 * (.4 + s2.r) + (s3.b - .4) * .05;
      if (eng < 1.4 && vMt < .5) jDirt += smoothstep(-3.8, -2.4, P.z) * .4 + .22 * smoothstep(-5.6, -3., P.z) * smoothstep(-.6, -1.3, P.y + 1.42) * (.4 + s1.g);
      if (wingy > .5 && eng > 2.) jDirt += smoothstep(1.3, .1, abs(ax - 5.75)) * smoothstep(-1., 1.8, P.z) * step(P.y, .1) * .4;
      float px = max(length(fwidth(P)), .001);
      if (hull > .5) { vec3 white = diffuseColor.rgb * .66; // Bemalung: grauer Bauch, farbiges Heck mit Schwung, schmales Band
        vec3 col = white; float bl = P.y + .78 - .5 * smoothstep(8., 15., P.z); col = mix(vec3(.30, .32, .34), col, smoothstep(-px, px, bl)); float sw = P.z - 9.4 + (P.y - .4) * 1.5 - .28 * (P.y - .4) * (P.y - .4); col = mix(col, vAcc, smoothstep(-px, px, sw)); col = mix(col, uTitleOn > .5 ? uSecond : mix(vAcc, vec3(.75), .55), uTitleOn > .5 ? smoothstep(.55 + px, .55 - px, abs(sw + .85)) : smoothstep(.28 + px, .28 - px, abs(sw + .75)));
        if (uTitleOn > .5) { float st = P.y - .43; col = mix(col, vAcc, smoothstep(.07 + px, .07 - px, abs(st)) * step(P.z, 9.) * step(-11.4, P.z)); col = mix(col, uSecond, smoothstep(.045 + px, .045 - px, abs(st + .17)) * step(P.z, 9.) * step(-11.4, P.z)); }
        // Lackfugen
        vec2 pl = vec2(P.z / 1.6, atan(P.x, P.y - .45) * 1.2), pf = abs(fract(pl) - .5), pw = fwidth(pl) * .7 + .005; if (pw.y > .2) pw.y = 9.; float seam = max(smoothstep(.5 - pw.x, .5, pf.x) * clamp(.007 / pw.x, 0., 1.), pw.y > 1. ? 0. : smoothstep(.5 - pw.y, .5, pf.y) * clamp(.007 / pw.y, 0., 1.)); col *= 1. - seam * .5 * fine * step(-14.9, P.z);
        // Schriftzug nur am eigenen Flugzeug
        if (uTitleOn > .5 && P.z > -10.9 && P.z < -3.3 && P.y > 1.28 && P.y < 2.1 && ax > .4) { float u = (P.z + 10.9) / 7.6; float tx = texture2D(uTitle, vec2(sx < 0. ? u : 1. - u, (P.y - 1.28) / .82)).r; col = mix(col, vAcc, tx); }
        // Türen: vorn, hinten, Notausgänge, Fracht rechts
        float line = 0.; vec2 q = P.zy; line = max(line, edge(q - vec2(-12.35, .62), vec2(.41, .93), .13, px)); line = max(line, edge(q - vec2(12.7, .66), vec2(.38, .9), .13, px)); line = max(line, max(edge(q - vec2(-.98, .78), vec2(.26, .5), .1, px), edge(q - vec2(-.05, .78), vec2(.26, .5), .1, px))); if (sx > 0.) line = max(line, max(edge(q - vec2(-8.4, -.62), vec2(.91, .6), .08, px), edge(q - vec2(8.1, -.6), vec2(.91, .6), .08, px))); col = mix(col, col * .38, line * step(.9, ax) * clamp(.03 / px, .15, 1.));
        // Kabinenfenster mit runden Ecken und hellem Rahmen
        float iz = (P.z + 10.9) / .533, id = floor(iz), wz = (fract(iz) - .5) * .533; bool skip = P.z < -10.9 || P.z > 11.6; float wd = box(vec2(wz, P.y - .93), vec2(.115, .165), .1); if (P.z < -11.4 || P.z > 11.9) wd = box(vec2(abs(P.z - (P.z < 0. ? -12.35 : 12.7)), P.y - 1.08), vec2(.09, .13), .08); else if (skip) wd = 9.;
        float win = smoothstep(px * .7, -px * .7, wd) * step(1.2, ax); col = mix(col, col * .72, smoothstep(.035 + px, .02, wd) * step(1.2, ax) * fine); col = mix(col, vec3(.018, .022, .03), win); jLit = win * step(.2, fract(sin(id * 12.9 + step(0., sx) * 4.7) * 4375.5)); jGlass = win;
        // Cockpit: sechs Scheiben laufen um die Nase herum
        if (P.z < -11.9 && P.y > .7) { float th = atan(ax, -(P.z + 12.55)), sv = (P.y - 1.27); float d1 = box(vec2((th - .36) * 1.55, sv + .02), vec2(.47, .265 - .02 * th), .07), d2 = box(vec2((th - 1.03) * 1.6, sv - .035), vec2(.43, .235), .07), d3 = box(vec2((th - 1.63) * 1.6 , sv - .07 ), vec2(.34, .20 - .09 * smoothstep(1.55, 1.9, th)), .07), pd = min(d1, min(d2, d3)); float pane = smoothstep(px * .7, -px * .7, pd), fr = smoothstep(.07 + px, .055, pd); col = mix(col, vec3(.05, .053, .06), fr); col = mix(col, vec3(.012, .016, .022), pane); jGlass = max(jGlass, pane); }
        // Fahrwerksschacht und Nasenradom
        col *= 1. - .3 * smoothstep(px + .006, .0, abs(P.z + 15.05 + (P.y + .3) * .12)) * fine; diffuseColor.rgb = col; jDirt *= 1. - max(jGlass, win);
      } else if (vMt < 1.5) { if (uTitleOn > .5 && vMt < .5 && ax < .7 && P.y > 2. && P.z > 10.) { diffuseColor.rgb = vAcc * 1.5; vec2 fl = (P.zy - vec2(17.62, 6.25)) / .92, fa = abs(fl); float fp = px / .92; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .012, .02) * 1.5, smoothstep(1. + fp, 1. - fp, max(fa.x, fa.y))); float cr = min(max(fa.x - .625, fa.y - .1875), max(fa.x - .1875, fa.y - .625)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.4), smoothstep(fp, -fp, cr)); } vec2 pl = vec2(ax / 1.45, P.z / 1.5 - ax * .34), pf = abs(fract(pl) - .5), pw = fwidth(pl) * .7 + .005; float seam = wingy * step(eng, 20.) * (eng < 2. ? 0. : 1.) * max(smoothstep(.5 - pw.x, .5, pf.x) * clamp(.007 / pw.x, 0., 1.), smoothstep(.5 - pw.y, .5, pf.y) * clamp(.007 / pw.y, 0., 1.)); if (eng < 2.) seam = smoothstep(px + .008, 0., min(abs(P.z + 5.35), abs(P.z + 3.55))); diffuseColor.rgb *= (vMt > .5 ? .9 : .66) * (1. - seam * .5 * fine); }
      if (vMt < 1.5 || hull > .5) { jDirt = clamp(jDirt, 0., .85); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .38, .32), jDirt); }`,
    rough: `float jm = step(.5, vMt) * step(vMt, 1.5); metalnessFactor = jm * (1. - jDirt * .6); roughnessFactor = clamp(mix(mix(.24, .30 + (s3.g - .5) * .2, jm), .75, jDirt), .1, 1.); roughnessFactor = mix(roughnessFactor, .06, jGlass); if (vMt > 4.5 && vMt < 5.5) roughnessFactor = .9;
      if (vMt > 3.5 && vMt < 4.5) { vec2 q = vec2(ax - 5.75, P.y + 1.42); float rr = length(q), t = atan(q.y, q.x) * 18. / 6.2832 + rr * 1.6 + uSpin.x, f = fract(t), bl = mix(smoothstep(0., .12, f) * (1. - .75 * f), .42, uSpin.y); diffuseColor.rgb = mix(vec3(.006), vec3(.10, .105, .115), bl) * smoothstep(1.02, .8, rr) * smoothstep(.2, .5, rr); roughnessFactor = .45; }
      if (vMt > 6.5) { vec2 q = vec2(ax - 5.75, P.y + 1.42); float r7 = length(q), t = atan(q.y, q.x) + uSpin.x * .349; diffuseColor.rgb = mix(vec3(.02), vec3(.7), (1. - uSpin.y * .75) * smoothstep(.05, .02, abs(r7 - .06 - .2 * fract(t / 6.2832)))); }`,
    glow: `totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .88, .7) * uNight * uFlood * .16; totalEmissiveRadiance += vec3(1., .80, .52) * jLit * uNight * 1.6; { vec3 q = vP - vec3(sign(vP.x) * 5.75, -1.2, 1.5); float k = vP.x > 0. ? uFire.y : uFire.x; totalEmissiveRadiance += vec3(4., 1.0, .13) * k * (.75 + .25 * sin(uTime * 31.) * sin(uTime * 17.3)) / (1. + dot(q, q) * .8) * (.1 + diffuseColor.rgb); }`,
    refl: 'outgoingLight += shine(normal, diffuseColor.rgb, metalnessFactor, roughnessFactor, vAir) * (vMt > 3.5 && vMt < 5.5 ? .3 : 1.);', end: own ? 'gl_FragColor.a = 0.;' : '',
  });
  m.userData = { spin: spin.value, fire: fire.value }; return m;
}
// Flammen und Rauch hinter einem brennenden Triebwerk
export function flame() {
  const g = new THREE.Group(), cone = (r0, r1, z0, z1, smoke) => {
    const seg = 28, rows = 24, p = [], u = [], ix = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * 6.28318, t = j / rows, r = r0 + (r1 - r0) * Math.pow(t, 0.7); p.push(Math.cos(a) * r, Math.sin(a) * r, z0 + (z1 - z0) * t); u.push(i / seg, t); } for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setIndex(ix); q.computeVertexNormals();
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uNoise: { value: null }, uPow: { value: 1 }, uLit: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec2 vU; varying vec3 vN, vV; uniform float uT; void main() { vU = uv; vec3 p = position; float t = uv.y; p.xy *= 1. + .22 * t * sin(t * 19. - uT * 23. + uv.x * 12.566); p.y += t * t * ' + (smoke ? '2.2' : '.5') + '; vec4 v = modelViewMatrix * vec4(p, 1.); vN = normalMatrix * normal; vV = -v.xyz; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 vU; varying vec3 vN, vV; uniform sampler2D uNoise; uniform float uT, uPow; uniform vec3 uLit; void main() { float t = vU.y, f = abs(dot(normalize(vN), normalize(vV))); float n = texture2D(uNoise, vec2(vU.x * .25, t * .' + (smoke ? '35' : '16') + ' - uT * .' + (smoke ? '9' : '62') + ')).r * .6 + texture2D(uNoise, vec2(vU.x * .5 + .3, t * .5 - uT * 1.3)).g * .4;' + (smoke
        ? ' float a = smoothstep(.0, .12, t) * pow(1. - t, 1.4) * f * smoothstep(.3, .7, n) * .7; gl_FragColor = vec4(uLit * .035 + vec3(1., .3, .05) * .5 * exp(-t * 9.), a); }'
        : ' float h = f * f * (1. - t) * smoothstep(.12 + t * .45, .62 + t * .2, n) * smoothstep(0., .05, t); gl_FragColor = vec4(mix(vec3(1., .13, .012), vec3(1., .62, .20), h) * uPow * h * 3., 1.); }') })); m.frustumCulled = false; m.renderOrder = smoke ? 24 : 25; g.add(m); return m; };
  const parts = [cone(1.1, 2.6, 0.5, 34, true), cone(1.25, 0.35, -2.6, 9.5, false), cone(0.8, 0.12, -2.2, 6, false)];
  g.userData.tick = (t, noise, pow, lit) => { for (const m of parts) { const u = m.material.uniforms; u.uT.value = t % 600; u.uNoise.value = noise; u.uPow.value = pow; u.uLit.value.copy(lit); } }; return g;
}
