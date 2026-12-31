// Himmel und Luft: Streuung wird in eine kleine Himmelskarte gerechnet. Himmel, Dunst und Spiegelungen lesen alle dieselbe Karte, dadurch passen die Farben immer zusammen.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { clamp, exp, smooth } from './math.js';

export const SUN_E = 20, W = 256, H = 144;
// Gemeinsame Werte für alle Weltmaterialien
export const U = {
  uSky: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Vector3(20, 19, 17) }, uAmb: { value: new THREE.Vector3(3, 4, 6) }, uCamY: { value: 500 }, uHaze: { value: new THREE.Vector4(2e-5, 1200, 0, 60) }, uFogBase: { value: 400 }, uFogCol: { value: new THREE.Vector3(1, 1, 1) }, uOver: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 }, uCam: { value: new THREE.Vector2() }, uNight: { value: 0 }, uWet: { value: 0 }, uSnow: { value: 9000 },
  uCloudMap: { value: null }, uCloud: { value: new THREE.Vector4(2000, 0, 0, 0) }, uCloudOff: { value: new THREE.Vector2() }, uWind: { value: new THREE.Vector3(1, 0, 4) },
};
export const AIR = /* glsl */ `
uniform sampler2D uSky; uniform vec3 uSun, uSunCol, uAmb, uFogCol; uniform float uCamY, uFogBase, uOver, uFlash, uNight; uniform vec4 uHaze, uCloud; uniform sampler2D uCloudMap; uniform vec2 uCam, uCloudOff;
const vec3 BR = vec3(5.8, 13.5, 33.1) * 1e-6;
vec2 skyUV(vec3 d) { float az = atan(d.x, -d.z) / 6.2831853 + .5, e = asin(clamp(d.y, -1., 1.)) / 1.5707963; return vec2(az, .5 + .5 * sign(e) * sqrt(abs(e))); }
float skyDip() { return -sqrt(2. * max(uCamY, 1.) / 6371000.); }
vec3 skyAt(vec3 d) { return texture2D(uSky, skyUV(d)).rgb; }
vec3 skyMirror(vec3 r, vec3 rel) { // Himmel mit Wolken, für Spiegelungen in Wasser, Glas und Metall
  vec3 c = skyAt(r); float h = mix(uCloud.x, uCloud.y, .3) - uCamY - rel.y; if (uCloud.w > 0. && h > 0. && r.y > .015) { float t = h / r.y; vec2 p = uCam + uCloudOff + rel.xz + r.xz * t; float m = texture2D(uCloudMap, p / 46000.).r * .72 + texture2D(uCloudMap, p.yx / 11000.).g * .28 + (texture2D(uCloudMap, p / 4100.).b - .5) * .16, a = smoothstep(1. - uCloud.z, 1.12 - uCloud.z * .72, m); vec3 k = uSunCol * (.10 + .10 * (1. - a) + .12 * pow(max(dot(r, uSun), 0.), 8.)) + uAmb * .27; c = mix(c, k, min(a * 1.5, .95) * exp(-t / 45000.)); } return c; }
float airOD(float b, float h, float y0, float y1, float d) { float k = (y1 - y0) / h; return b * d * exp(-max(y0, -400.) / h) * (abs(k) < .001 ? 1. - k * .5 : (1. - exp(-clamp(k, -60., 60.))) / k); }
vec3 airApply(vec3 c, vec3 rel) {
  float d = length(rel), y1 = uCamY + rel.y; vec3 T = exp(-BR * airOD(1., 8000., uCamY, y1, d) - airOD(uHaze.x, uHaze.y, uCamY, y1, d)); vec3 dir = rel / max(d, .01); dir.y = max(dir.y, skyDip() + .012); dir = normalize(dir);
  vec3 S = skyAt(dir); S /= 1. + max(S.r - .7, 0.) * 1.8 * (1. - smoothstep(.02, .22, uSun.y)); c = c * T + S * (1. - T); if (uHaze.z > 0.) { float f = exp(-airOD(uHaze.z, uHaze.w, uCamY - uFogBase, y1 - uFogBase, d)); c = mix(uFogCol, c, f); } return c;
}`;
// Erdkrümmung: alles sinkt mit dem Quadrat der Entfernung ab
export const BEND = /* glsl */ `mvPosition.xyz -= viewMatrix[1].xyz * dot(airRel.xz, airRel.xz) / 13600000.;`;

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';
const SCATTER = /* glsl */ `
varying vec2 vUv; uniform vec3 uSun; uniform float uCamY, uMie, uOver; uniform vec3 uGrey;
const float RE = 6371000., RA = 6441000.; const vec3 BR = vec3(5.8, 13.5, 33.1) * 1e-6, OZ = vec3(.65, 1.88, .085) * 1e-6;
float hit(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; return q < 0. ? -1. : -b + sqrt(q); }
float near(vec3 o, vec3 d, float r) { float b = dot(o, d), c = dot(o, o) - r * r, q = b * b - c; return q < 0. ? -1. : -b - sqrt(q); }
vec3 ext(float h) { return BR * exp(-h / 8000.) + uMie * 1.1 * exp(-h / 1200.) + OZ * max(0., 1. - abs(h - 25000.) / 15000.); }
vec3 toSun(vec3 p) { if (near(p, uSun, RE - 200.) > 0.) return vec3(0.); float L = hit(p, uSun, RA) / 7.; vec3 s = vec3(0.); for (int i = 0; i < 7; i++) { float t = (float(i) + .5) * L; s += ext(max(0., length(p + uSun * t) - RE)); } return exp(-s * L); }
void main() {
  float az = (vUv.x - .5) * 6.2831853, v = vUv.y * 2. - 1., e = sign(v) * v * v * 1.5707963; vec3 d = vec3(sin(az) * cos(e), sin(e), -cos(az) * cos(e)), o = vec3(0., RE + max(uCamY, 10.), 0.);
  float g = near(o, d, RE - 50.), L = g > 0. ? g : hit(o, d, RA), mu = dot(d, uSun), pr = .0596831 * (1. + mu * mu), G = .78, pm = .0795775 * (1. - G * G) / pow(1. + G * G - 2. * G * mu, 1.5); vec3 c = vec3(0.), T = vec3(1.);
  float last = 0.; for (int i = 0; i < 26; i++) { float f = (float(i) + 1.) / 26., t1 = L * f * f, dt = t1 - last; vec3 p = o + d * (last + dt * .5); last = t1; float h = max(0., length(p) - RE); vec3 k = ext(h), s = toSun(p), R = BR * exp(-h / 8000.); float M = uMie * exp(-h / 1200.);
    vec3 ms = (R + M) * .0795775 * (s * .55 + .10 * smoothstep(-.18, .2, uSun.y) * exp(-h / 20000.)); vec3 a = exp(-k * dt); c += T * (s * (R * pr + M * pm) + ms) * (1. - a) / max(k, vec3(1e-9)); T *= a; }
  c *= 20.; c = mix(c, uGrey * (.75 + .5 * clamp(d.y, 0., 1.)), uOver); gl_FragColor = vec4(c + vec3(.0009, .0013, .0024), 1.);
}`;
const DOME = /* glsl */ `
varying vec3 vDir; ${AIR} uniform float uTime, uStars, uCirrus; uniform vec3 uMoon; uniform sampler2D uNoise;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir); vec3 c = skyAt(d); float mu = dot(d, uSun), up = smoothstep(skyDip() - .004, skyDip() + .02, d.y);
  if (uStars > 0. && d.y > -.05) { vec3 q = d * 210., i = floor(q), f = fract(q) - .5; float h = hash(i), s = step(.9965, h) * smoothstep(.32, .0, length(f)) * (.35 + 3. * pow(hash(i + 7.), 9.)); float band = exp(-pow(dot(d, normalize(vec3(.5, .45, -.74))) * 3.2, 2.)); s += band * .012 * texture2D(uNoise, d.xz * .7).r; c += s * uStars * vec3(.9, .95, 1.1) * .5 * smoothstep(-.02, .25, d.y) * (.8 + .2 * sin(uTime * 7. + h * 900.)); }
  float m = dot(d, uMoon); c += uStars * vec3(1., .97, .9) * smoothstep(.99994, .99996, m) * 1.6 + uStars * .02 * pow(max(m, 0.), 900.);
  if (uCirrus > 0. && d.y > .02) { float far = (9500. - min(uCamY, 9000.)) / d.y; vec2 p = d.xz * far / 60000. + uTime * .00006; float n = texture2D(uNoise, p * vec2(.6, 2.1)).r * .55 + texture2D(uNoise, p * vec2(2.3, 5.)).g * .3 + texture2D(uNoise, p * 11.).b * .15; float a = smoothstep(.62 - uCirrus * .25, .95, n) * smoothstep(.02, .22, d.y) * .75; c = mix(c, uSunCol * (.09 + .16 * pow(max(mu, 0.), 6.)) + uAmb * .32, a * (1. - uOver)); }
  c += uSunCol * (smoothstep(.99994, .99998, mu) * 60. + pow(max(mu, 0.), 2600.) * 3. + pow(max(mu, 0.), 220.) * .12) * up * (1. - uOver * .995);
  if (uHaze.z > 0.) { float f = exp(-airOD(uHaze.z, uHaze.w, uCamY - uFogBase, uCamY - uFogBase + d.y * 90000., 90000.)); c = mix(uFogCol, c, f); }
  gl_FragColor = vec4(c, 1.);
}`;

export function buildSky(renderer, noise) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  U.uSky.value = rt.texture; const mat = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: SCATTER, depthTest: false, depthWrite: false, uniforms: { uSun: U.uSun, uCamY: U.uCamY, uMie: { value: 8e-6 }, uOver: { value: 0 }, uGrey: { value: new THREE.Vector3(1, 1, 1) } } }), quad = new FullScreenQuad(mat);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }', fragmentShader: DOME, uniforms: { ...U, uStars: { value: 0 }, uCirrus: { value: 0.3 }, uMoon: { value: new THREE.Vector3(-0.4, 0.5, 0.6).normalize() }, uNoise: { value: noise } } }));
  dome.frustumCulled = false; dome.renderOrder = -10; let last = '';
  const lit = new THREE.Vector3(), tr = (h, y) => { // Sonnenfarbe nach dem Weg durch die Luft
    const r = 6371000, cosZ = y, m = 1 / (Math.max(cosZ, -0.02) + 0.15 * Math.pow(93.885 - Math.min(93, (Math.acos(clamp(cosZ, -1, 1)) * 180) / Math.PI), -1.253)), k = exp(-h / 8000), mie = mat.uniforms.uMie.value * 1200 * exp(-h / 1200); void r; return [5.8, 13.5, 33.1].map((b, i) => exp(-m * (b * 1e-6 * 8000 * k + mie + [0.65, 1.88, 0.085][i] * 1e-6 * 15000)));
  };
  return {
    dome, target: rt, sunLight: lit,
    update({ sun, camY, vis, over, coverAbove, cirrus, flash = 0, base = 400 }) {
      U.uSun.value.copy(sun); U.uCamY.value = camY; const mie = 3.4 / Math.max(vis, 200), day = smooth(-0.1, 0.12, sun.y), dip = Math.sqrt((2 * Math.max(camY, 0)) / 6371000); U.uHaze.value.x = Math.min(mie, 4e-4); mat.uniforms.uMie.value = clamp(mie * 0.55, 3e-6, 3.2e-5);
      const s = sun.y > -dip - 0.01 ? tr(camY, sun.y + dip * 0.5) : [0, 0, 0], fade = smooth(-0.012, 0.012, sun.y + dip), direct = 1 - coverAbove * 0.97; U.uSunCol.value.set(s[0], s[1], s[2]).multiplyScalar(SUN_E * fade * direct); const twilight = smooth(-0.22, 0.05, sun.y), a = 0.02 + 5.4 * Math.pow(Math.max(0, day), 1.4) * (0.35 + 0.65 * smooth(0, 0.5, sun.y));
      U.uAmb.value.set(0.62, 0.78, 1).multiplyScalar(a * (1 - coverAbove * 0.35)).lerp(new THREE.Vector3(1, 1.02, 1.05).multiplyScalar(a * 0.62), coverAbove).add(new THREE.Vector3(0.012, 0.016, 0.026)); U.uAmb.value.addScalar(flash * 9);
      const g = (U.uAmb.value.y * 1.05) / Math.PI + (U.uSunCol.value.y / Math.PI) * 0.35; U.uFogCol.value.set(g * 0.985, g, g * 1.02); mat.uniforms.uGrey.value.set(g * 0.98, g, g * 1.03); mat.uniforms.uOver.value = over; U.uOver.value = over; U.uFlash.value = flash; U.uFogBase.value = base; U.uNight.value = 1 - smooth(-0.1, 0.06, sun.y);
      dome.material.uniforms.uStars.value = (1 - twilight) * (1 - over); dome.material.uniforms.uCirrus.value = cirrus; lit.copy(U.uSunCol.value);
      const key = [sun.x.toFixed(4), sun.y.toFixed(4), sun.z.toFixed(4), Math.round(camY / 60), mie.toExponential(2), over.toFixed(2), flash.toFixed(2), g.toFixed(3)].join(); if (key !== last) { last = key; const old = renderer.getRenderTarget(); renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(old); }
    },
  };
}
// Fertige Three-Materialien bekommen Dunst und Erdkrümmung
export function airy(m, extra) {
  m.fog = false; m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, extra?.uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;' + (extra?.vars || '') + (extra?.vhead || '')).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (extra?.begin || '')).replace('#include <project_vertex>', `#include <project_vertex>\nvec4 airW = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nairW = instanceMatrix * airW;\n#endif\nvec3 airRel = (modelMatrix * airW).xyz; vAir = airRel; ${BEND} ${extra?.vmain || ''} gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;' + 'uniform float uTime;' + AIR + (extra?.vars || '') + (extra?.fhead || '')).replace('#include <map_fragment>', '#include <map_fragment>\n' + (extra?.color || '')).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (extra?.glow || '')).replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (extra?.rough || '')).replace('#include <opaque_fragment>', (extra?.refl || '') + '\n#include <opaque_fragment>\ngl_FragColor.rgb = airApply(gl_FragColor.rgb, vAir);' + (extra?.end || ''));
  }; m.customProgramCacheKey = () => 'airy' + (extra?.key || ''); return m;
}
