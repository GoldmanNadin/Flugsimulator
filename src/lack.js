// Aussenhaut der Flugzeuge: Lack, blankes Metall, Glas und Schmutz. Spiegelt den Himmel, leuchtet nachts aus den Kabinenfenstern.
import * as THREE from 'three';
import { airy } from './sky.js';

export const SHINE = /* glsl */ `
vec3 shine(vec3 n, vec3 base, float metal, float rough, vec3 rel) { // Spiegelung der Umgebung, n im Kameraraum
  vec3 v = normalize(vViewPosition), r = inverseTransformDirection(reflect(-v, n), viewMatrix); float nv = max(dot(n, v), 0.), F = pow(1. - nv, 5.) * (1. - rough * .8);
  vec3 up = skyMirror(normalize(vec3(r.x, max(r.y, .01), r.z)), rel), low = (uSunCol * max(uSun.y, 0.) + uAmb) * vec3(.034, .038, .028), e = mix(low, up, smoothstep(-.12 - rough * .3, .06 + rough * .4, r.y));
  e = mix(e, (uAmb * .318 + low) * .8, rough * rough); return e * mix(vec3(.045 + .955 * F), base + (1. - base) * F, metal); }
`;
export function lack(noise, { own = false } = {}) {
  const spin = { value: new THREE.Vector2(0, 0) }, fire = { value: new THREE.Vector2() };
  const m = airy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0 }), {
    key: 'lack' + own, uniforms: { uGrit: { value: noise }, uSpin: spin, uFire: fire }, vars: 'varying vec3 vP; varying float vMt;', vhead: 'attribute float mat;', vmain: 'vP = position; vMt = mat;',
    fhead: SHINE + 'uniform sampler2D uGrit; uniform vec2 uSpin, uFire; float jDirt, jLit;', // mat: 0 Lack, 1 Metall, 2 Kabinenfenster, 3 Cockpitglas, 4 Triebwerksschaufeln, 5 Gummi
    color: `float far = length(vAir), fine = 1. - smoothstep(60., 260., far); float ax = abs(vP.x); jLit = 0.;
      vec4 s1 = texture2D(uGrit, vec2(vP.y * .55 + ax * .21, vP.z * .035)), s2 = texture2D(uGrit, vec2(ax * .9 + vP.y * .7, vP.z * .11 + .3)), s3 = texture2D(uGrit, vP.zy * .31 + ax * .13);
      float hull = step(ax, 2.05) * step(-1.7, vP.y) * step(vP.y, 2.6), belly = hull * smoothstep(.1, -1.5, vP.y); jDirt = smoothstep(.40, .72, s1.r * .6 + s2.g * .4) * .42 + belly * .5 * (.4 + s2.r) + (s3.b - .4) * .16;
      float eng = length(vec2(ax - 5.75, vP.y + 1.38)); if (eng < 1.35) jDirt += smoothstep(-3.6, -1.6, vP.z) * .75 + .25 * smoothstep(-5.6, -3., vP.z) * smoothstep(-.6, -1.3, vP.y + 1.38) * (.4 + s1.g); // Russ am Triebwerk
      if (ax > 2.05 && eng >= 1.35) jDirt += smoothstep(1.6, .1, abs(ax - 5.75)) * smoothstep(-1., 2.6, vP.z) * step(vP.y, .4) * step(vP.z, 6.) * .5; // Abgasspur am Flügel
      jDirt += hull * step(.45, vP.y) * step(vP.y, .8) * .14 * s2.b; jDirt = clamp(jDirt, 0., .92);
      if (vMt < 1.5) { vec2 pl = hull > .5 ? vec2(vP.z / 1.6, vP.y / .82 + .2) : vec2(ax / 1.45, vP.z / 1.3 + ax * .3), pf = abs(fract(pl) - .5), pw = fwidth(pl) * .7 + .006; float seam = max(smoothstep(.5 - pw.x, .5, pf.x), smoothstep(.5 - pw.y, .5, pf.y)) * fine * clamp(.012 / max(pw.x, .012), .25, 1.); diffuseColor.rgb *= .60 * (1. - seam * .5); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.40, .35, .28), jDirt); }
      vec2 wq = vec2((vP.z + 10.4) / .533, 0.); bool row = hull > .5 && ax > 1.6 && vP.y > .78 && vP.y < 1.12 && vP.z > -10.4 && vP.z < 11.6 && fract(wq.x) < .45 && !(vP.z > -1.6 && vP.z < .5); if (row || (vMt > 1.5 && vMt < 2.5)) { jLit = step(.22, fract(sin(floor(wq.x) * 12.9 + step(0., vP.x) * 4.7) * 4375.5)); if (vMt < 1.5) diffuseColor.rgb *= .06; jDirt = 0.; }`,
    rough: `float jm = step(.5, vMt) * step(vMt, 1.5), gl = step(1.5, vMt) * step(vMt, 3.5); metalnessFactor = jm * (1. - jDirt * .8); roughnessFactor = clamp(mix(mix(.26, .30 + (s3.g - .5) * .3, jm), .82, jDirt), .12, 1.); if (gl > .5) roughnessFactor = .08; if (vMt > 4.5) roughnessFactor = .9;
      if (vMt > 3.5 && vMt < 4.5) { vec2 q = vec2(ax - 5.75, vP.y + 1.38); float rr = length(q), t = atan(q.y, q.x) * 18. / 6.2832 + rr * .9 + uSpin.x, bl = mix(smoothstep(.12, .3, abs(fract(t) - .5)), .55, uSpin.y); diffuseColor.rgb = mix(vec3(.012), vec3(.075, .08, .09), bl) * smoothstep(1.12, .8, rr); roughnessFactor = .5; }`,
    glow: `totalEmissiveRadiance += vec3(1., .80, .52) * jLit * uNight * 1.6; { vec3 q = vP - vec3(sign(vP.x) * 5.75, -1.2, 1.5); float k = vP.x > 0. ? uFire.y : uFire.x; totalEmissiveRadiance += vec3(4., 1.0, .13) * k * (.75 + .25 * sin(uTime * 31.) * sin(uTime * 17.3)) / (1. + dot(q, q) * .8) * (.1 + diffuseColor.rgb); }`,
    refl: 'outgoingLight += shine(normal, diffuseColor.rgb, metalnessFactor, roughnessFactor, vAir) * (vMt > 3.5 ? .3 : 1.);', end: own ? 'gl_FragColor.a = 0.;' : '',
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
