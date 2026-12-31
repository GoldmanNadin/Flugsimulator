// Gelände: Kachelbaum mit stufenlosem Übergang (CDLOD). Höhen kommen im Vertexshader aus Texturen, Farben aus vier Luft- und Satellitenbildern.
import * as THREE from 'three';
import { APT, FAR, MID } from './ground.js';
import { AIR, BEND, U } from './sky.js';

const N = 32, ROOT = 48000, FINE = 750;
const heightTex = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t; };
function normalTex(data, w, h, cell, water) { // Hangneigung und Wassermaske einmal vorausrechnen
  const out = new Uint8Array(w * h * 4); for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const l = data[k ? i - 1 : i], r = data[k < w - 1 ? i + 1 : i], u = data[j ? i - w : i], d = data[j < h - 1 ? i + w : i], nx = (l - r) / (2 * cell), nz = (u - d) / (2 * cell), q = 1 / Math.hypot(nx, 1, nz); out[i * 4] = 128 + nx * q * 127; out[i * 4 + 1] = q * 255; out[i * 4 + 2] = 128 + nz * q * 127; out[i * 4 + 3] = water ? water(i, k, j, Math.abs(l - r) + Math.abs(u - d)) : 0;
  }
  const t = new THREE.DataTexture(out, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function waterMask(img, w, h) { // dunkles Blaugrün auf ebener Fläche ist See oder Fluss
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data;
  return (i, k, j, slope) => { const r = p[i * 4], v = p[i * 4 + 1], b = p[i * 4 + 2]; return slope <= 9 && b > r * 1.12 + 6 && b > v * 0.86 && r < 92 ? 255 : 0; };
}
const VS = /* glsl */ `
attribute vec4 patchA; varying vec3 vRel; varying vec2 vW; varying float vH; uniform vec2 uCam; uniform float uAgl, uK; uniform sampler2D hFar, hMid, hApt; uniform vec4 rFar, rMid, rApt; uniform vec2 nFar, nMid, nApt; uniform float uHasApt;
float grab(sampler2D t, vec4 r, vec2 n, vec2 p) { vec2 q = clamp((p - r.xy) / (r.zw - r.xy) * n - .5, vec2(0.), n - 1.001), f = fract(q); ivec2 i = ivec2(q); return mix(mix(texelFetch(t, i, 0).r, texelFetch(t, i + ivec2(1, 0), 0).r, f.x), mix(texelFetch(t, i + ivec2(0, 1), 0).r, texelFetch(t, i + ivec2(1, 1), 0).r, f.x), f.y); }
float inset(vec4 r, vec2 p) { return min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y)); }
float ground(vec2 p) { float m = inset(rMid, p), h = m < 4000. ? grab(hFar, rFar, nFar, p) : 0.; if (m > 0.) h = m >= 4000. ? grab(hMid, rMid, nMid, p) : mix(h, grab(hMid, rMid, nMid, p), smoothstep(0., 4000., m)); if (uHasApt > .5) { float k = inset(rApt, p); if (k > 0.) h = mix(h, grab(hApt, rApt, nApt, p), smoothstep(0., 1500., k)); } return h; }
void main() {
  vec2 g = position.xz * ${N}., rel = patchA.xy + g / ${N}. * patchA.z; float d = length(vec3(rel, uAgl)), lim = patchA.z * 2. * uK, m = patchA.w > .5 ? 0. : smoothstep(lim * .72, lim * .97, d); g -= fract(g * .5) * 2. * m; rel = patchA.xy + g / ${N}. * patchA.z; vW = rel + uCam; vH = ground(vW);
  vec3 airRel = vec3(rel.x, vH - uCamY, rel.y); vRel = airRel; vec4 mvPosition = viewMatrix * vec4(airRel, 1.); ${BEND} gl_Position = projectionMatrix * mvPosition;
}`.replace('uniform float uAgl', 'uniform float uCamY, uAgl');
const FS = /* glsl */ `
varying vec3 vRel; varying vec2 vW; varying float vH; ${AIR} uniform sampler2D cFar, cMid, cA2, cA3, nmFar, nmMid, nmApt, uNoise, uLights; uniform vec4 rFar, rMid, rApt, rA3; uniform float uHasApt, uTime, uWet, uSnow, uGain; uniform float uTexel; uniform vec3 uWind;
float inset(vec4 r, vec2 p) { return min(min(p.x - r.x, r.z - p.x), min(p.y - r.y, r.w - p.y)); } vec2 at(vec4 r, vec2 p) { return (p - r.xy) / (r.zw - r.xy); }
void main() {
  float d = length(vRel), kM = smoothstep(0., 5000., inset(rMid, vW)), kA = uHasApt * smoothstep(0., 1400., inset(rApt, vW)), k3 = uHasApt * smoothstep(0., 260., inset(rA3, vW));
  vec3 c = texture2D(cFar, at(rFar, vW)).rgb; c = mix(c, texture2D(cMid, at(rMid, vW)).rgb, kM); vec4 n4 = mix(texture2D(nmFar, at(rFar, vW)), texture2D(nmMid, at(rMid, vW)), kM); float water = n4.a * kM; vec3 n = n4.xyz;
  if (kA > 0.) { c = mix(c, texture2D(cA2, at(rApt, vW)).rgb, kA); n = mix(n, texture2D(nmApt, at(rApt, vW)).xyz, kA); } if (k3 > 0.) c = mix(c, texture2D(cA3, at(rA3, vW)).rgb, k3); n = n * vec3(2., 1., 2.) - vec3(1.004, 0., 1.004); n = normalize(n);
  if (kA > 0.) water = mix(water, smoothstep(.012, .05, c.b - c.r) * step(c.r, .12) * smoothstep(.996, .9995, n.y), kA * .9);
  float green = smoothstep(.0, .03, c.g - max(c.r, c.b * .92)), dark = 1. - smoothstep(.02, .085, c.g), wood = green * dark * (1. - water), dry = 1. - water;
  vec4 a = texture2D(uNoise, vW / 760.), b = texture2D(uNoise, vW / 97.), e = texture2D(uNoise, vW / 13.), e2 = texture2D(uNoise, vW / 2.1); float fa = 1. - smoothstep(9000., 26000., d), fb = 1. - smoothstep(1400., 5200., d), fe = 1. - smoothstep(120., 900., d);
  c *= 1. + dry * ((a.r - .5) * .42 * fa + (b.g - .5) * (.45 + wood * .75) * fb + (e.b - .5) * (.4 + wood * .5) * fe + (e2.r - .5) * .55 * (1. - smoothstep(12., 110., d))); n.xz += dry * ((b.ba - .5) * (.10 + wood * .85) * fb + (e.rg - .5) * (.12 + wood * .7) * fe); n = normalize(n);
  float snow = smoothstep(uSnow - 180., uSnow + 260., vH + (a.g - .5) * 420. + (b.r - .5) * 90. * fb) * smoothstep(.52, .74, n.y) * dry; c = c * uGain / (1. + max(0., dot(c, vec3(.33)) - .16) * 1.5); c = mix(c, vec3(.72, .76, .82), snow); c *= 1. - uWet * .3 * dry;
  float sh = 1.; if (uCloud.w > 0. && uSun.y > .02) { vec2 p = vW + uSun.xz / max(uSun.y, .12) * max(0., uCloud.x - vH); float w = texture2D(uCloudMap, (p + uCloudOff) / 46000.).r; sh = 1. - .82 * smoothstep(1. - uCloud.z, 1.12 - uCloud.z * .72, w) * step(vH, uCloud.x); }
  float l = max(0., dot(n, uSun)); vec3 light = uSunCol * l * sh + uAmb * vec3(1., .97, .86) * (.62 + .38 * n.y) + uSunCol * .035 * sh; vec3 o = c / 3.14159 * light;
  if (water > .02) { // Gerstner-Wellen: jede Welle läuft mit ihrer eigenen Geschwindigkeit, Kämme sind spitz, Täler flach
    vec3 v = normalize(vRel); float gust = .45 + .9 * texture2D(uNoise, vW / 2300. + uTime * .0009).r + .5 * (texture2D(uNoise, vW / 430. - uTime * .004).g - .5), foot = d * uTexel / max(.06, -v.y), lost = 0., ht = 0., pk = 1.; vec2 p0 = vW, sl = vec2(0.); float wa = atan(uWind.y, uWind.x), amp = uWind.z * gust;
    for (int it = 0; it < 2; it++) { vec2 sh2 = vec2(0.); float lam = 31.; for (int i = 0; i < 6; i++) { float fi = float(i), a = wa + sin(fi * 2.4) * 1.05, k = 6.28318 / lam; vec2 D = vec2(cos(a), sin(a)); sh2 += D * cos(k * dot(D, p0) - sqrt(9.81 * k) * uTime + fi * 1.7) * lam * .0105 * amp; lam *= .69; } p0 = vW - sh2; }
    float lam = 31.; for (int i = 0; i < 12; i++) { float fi = float(i), a = wa + sin(fi * 2.4) * 1.05, k = 6.28318 / lam, s = .066 * amp, keep = 1. - smoothstep(.08, .3, foot / lam), ph = k * dot(vec2(cos(a), sin(a)), p0) - sqrt(9.81 * k) * uTime + fi * 1.7; sl += vec2(cos(a), sin(a)) * cos(ph) * s * keep; pk -= sin(ph) * s * .8 * keep; ht += sin(ph) * s * lam * keep; lost += s * s * .5 * (1. - keep); lam *= .69; }
    float rip = 1. - smoothstep(20., 420., d); sl += ((texture2D(uNoise, vW / 5.3 + uTime * uWind.xy * .13).rg - .5) + (texture2D(uNoise, vW / 1.7 - uTime * .21).ba - .5)) * .16 * rip * (.4 + amp); lost += .0012;
    vec3 wn = normalize(vec3(-sl.x, max(pk, .35), -sl.y)), r = reflect(v, wn); r.y = abs(r.y) + sqrt(lost) * .55 + .004; r = normalize(r); float nv = max(.02, dot(-v, wn)), f = .02 + .98 * pow(1. - nv, 5.) / (1. + 22. * lost); f = min(f, .92);
    vec3 deep = vec3(.010, .042, .055) / 3.14159 * (uSunCol * max(0., uSun.y) * sh + uAmb) * 1.5 + vec3(.02, .10, .09) * .318 * uSunCol * max(0., ht) * .05 * sh; vec3 hv = normalize(uSun - v); float nh = max(dot(hv, wn), .001), s2 = lost + .0022, c2 = nh * nh, D = exp(-(1. - c2) / (c2 * s2)) / (3.14159 * s2 * c2 * c2), fh = .02 + .98 * pow(1. - max(dot(hv, -v), 0.), 5.);
    vec3 wc = mix(deep, skyMirror(r, vRel), f) + uSunCol * .5 * (1. / (13. + 1. / max(D * fh / (4. * max(nv, .2)), .0001))) * sh * smoothstep(-.01, .03, uSun.y); float foam = smoothstep(.80, .52, pk + (e2.r - .5) * .22 + (e.b - .5) * .2) * smoothstep(.75, 1.25, amp) * (1. - smoothstep(300., 2600., d)); wc = mix(wc, vec3(.62) / 3.14159 * light, foam * .8); o = mix(o, wc, smoothstep(.25, .6, water)); }
  o += texture2D(uLights, at(rFar, vW)).rgb * vec3(1., .74, .42) * uNight * .16 * smoothstep(1500., 14000., d) * dry * (.4 + 1.2 * a.r); o += uFlash * c * 2.;
  gl_FragColor = vec4(airApply(o, vRel), 1.);
}`;

export function buildTerrain(data, img, noise, quality) {
  const geo = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) pos.push(i / N, 0, j / N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); const MAX = 1400, arr = new Float32Array(MAX * 4), attr = new THREE.InstancedBufferAttribute(arr, 4); attr.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('patchA', attr);
  const rect = (r) => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1), empty = new THREE.DataTexture(new Uint8Array([90, 100, 70, 255]), 1, 1); empty.needsUpdate = true; const zero = heightTex(new Float32Array(1), 1, 1), flat = new THREE.DataTexture(new Uint8Array([128, 255, 128, 0]), 1, 1); flat.needsUpdate = true;
  const u = { ...U, uAgl: { value: 0 }, uK: { value: 2.4 }, hFar: { value: heightTex(data.far, FAR.w, FAR.h) }, hMid: { value: heightTex(data.mid, MID.w, MID.h) }, hApt: { value: zero }, rFar: { value: rect(FAR) }, rMid: { value: rect(MID) }, rApt: { value: new THREE.Vector4(0, 0, 1, 1) }, rA3: { value: new THREE.Vector4(0, 0, 1, 1) }, nFar: { value: new THREE.Vector2(FAR.w, FAR.h) }, nMid: { value: new THREE.Vector2(MID.w, MID.h) }, nApt: { value: new THREE.Vector2(APT.w, APT.h) }, uHasApt: { value: 0 }, cFar: { value: img.far }, cMid: { value: img.mid }, cA2: { value: empty }, cA3: { value: empty }, nmFar: { value: normalTex(data.far, FAR.w, FAR.h, 800) }, nmMid: { value: normalTex(data.mid, MID.w, MID.h, 200, waterMask(img.mid.image, MID.w, MID.h)) }, nmApt: { value: flat }, uNoise: { value: noise }, uLights: { value: img.night }, uGain: { value: 1.05 }, uTexel: { value: 0.0012 } };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u })); mesh.frustumCulled = false; const slots = new Map(), frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), box = new THREE.Box3();
  return {
    mesh, u,
    use(apt, tex) { // Luftbilder und Höhen des aktiven Flughafens
      if (!apt) { u.uHasApt.value = 0; return; } let s = slots.get(apt.id); if (!s) { s = { h: heightTex(apt.data, APT.w, APT.h), n: normalTex(apt.data, APT.w, APT.h, 37.5) }; slots.set(apt.id, s); } u.hApt.value = s.h; u.nmApt.value = s.n; u.rApt.value.copy(rect(apt.r)); u.rA3.value.set(...apt.l3); u.cA2.value = tex.a2; u.cA3.value = tex.a3; u.uHasApt.value = 1;
    },
    update(cam, x, y, z, agl) {
      const K = (u.uK.value = quality.lod), dh = (u.uAgl.value = Math.max(0, agl)); U.uCam.value.set(x, z); let n = 0; m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(m4);
      const visit = (px, pz, s) => { const rx = px - x, rz = pz - z, dx = Math.max(rx, -rx - s, 0), dz = Math.max(rz, -rz - s, 0), dist = Math.hypot(dx, dz, dh); box.min.set(rx, -y - 900, rz); box.max.set(rx + s, 4200 - y, rz + s); box.min.y -= (dist * dist) / 13600000 + (dist * s) / 5000000; if (!frustum.intersectsBox(box)) return; if (s > FINE && dist < s * K) { const h = s / 2; visit(px, pz, h); visit(px + h, pz, h); visit(px, pz + h, h); visit(px + h, pz + h, h); } else if (n < MAX) { arr[n * 4] = rx; arr[n * 4 + 1] = rz; arr[n * 4 + 2] = s; arr[n * 4 + 3] = s >= ROOT ? 1 : 0; n++; } };
      for (let pz = FAR.z0; pz < FAR.z1; pz += ROOT) for (let px = FAR.x0; px < FAR.x1; px += ROOT) visit(px, pz, ROOT); geo.instanceCount = n; attr.needsUpdate = true; return n;
    },
  };
}
