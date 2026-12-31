// Nachbearbeitung: Welt und Wolken zusammensetzen, Leuchten (Bloom) aus hellen Stellen in mehreren Stufen verwischen.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const FEEL = { glow: 0.13, shutter: 1 / 45 }; // Stärke des Leuchtens, Belichtungszeit in s
const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }';
const MIX = 'varying vec2 vUv; uniform sampler2D uCol, uClouds; uniform vec2 uPix; void main() { vec4 w = texture2D(uCol, vUv), k = vec4(0.); for (int i = 0; i < 9; i++) k += texture2D(uClouds, vUv + (vec2(i % 3, i / 3) - 1.) * uPix) * .11111; gl_FragColor = vec4(w.rgb * (1. - k.a) + k.rgb, clamp(w.a, 0., 1.)); }';
const DOWN = 'varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; uniform float uExp; void main() { vec3 c = vec3(0.); float n = 0.; for (int i = 0; i < 4; i++) { vec3 s = max(texture2D(uT, vUv + (vec2(i % 2, i / 2) * 2. - 1.) * uPx).rgb, 0.); if (uExp > 0.) { s = min(s * uExp, 24.); float l = max(s.r, max(s.g, s.b)), k = max(l - 1.9, 0.); s *= k * k / (k + .8) / max(l, .001); float w = 1. / (1. + l * .25); c += s * w; n += w; } else { c += s; n += 1.; } } gl_FragColor = vec4(c / n, 1.); }';
const UP = 'varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main() { vec3 c = vec3(0.); for (int i = 0; i < 9; i++) { vec2 o = vec2(i % 3, i / 3) - 1.; c += texture2D(uT, vUv + o * uPx).rgb * (2. - abs(o.x)) * (2. - abs(o.y)) / 16.; } gl_FragColor = vec4(c, 1.); }';
export function buildGlow() {
  const mat = (fragmentShader, uniforms, more) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more }), px = () => ({ value: new THREE.Vector2() });
  const mix = mat(MIX, { uCol: { value: null }, uClouds: { value: null }, uPix: px() }), down = mat(DOWN, { uT: { value: null }, uPx: px(), uExp: { value: 0 } }), up = mat(UP, { uT: { value: null }, uPx: px() }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }), quad = new FullScreenQuad(mix);
  let rt = null, chain = []; const draw = (r, m, to) => { quad.material = m; r.setRenderTarget(to); quad.render(r); };
  return {
    resize(w, h, px, py) { rt?.dispose(); for (const t of chain) t.dispose(); const o = { type: THREE.HalfFloatType, depthBuffer: false }; rt = new THREE.WebGLRenderTarget(w, h, o); chain = [1, 2, 3, 4, 5].map((i) => new THREE.WebGLRenderTarget(Math.max(2, w >> i), Math.max(2, h >> i), o)); mix.uniforms.uPix.value.set(px, py); },
    mix(r, col, clouds) { mix.uniforms.uCol.value = col; mix.uniforms.uClouds.value = clouds; draw(r, mix, rt); return rt.texture; },
    bloom(r, n, exposure) {
      let src = rt; for (let i = 0; i < n; i++) { const u = down.uniforms; u.uT.value = src.texture; u.uPx.value.set(0.5 / src.width, 0.5 / src.height); u.uExp.value = i ? 0 : exposure; draw(r, down, chain[i]); src = chain[i]; }
      const auto = r.autoClear; r.autoClear = false; for (let i = n - 1; i > 0; i--) { up.uniforms.uT.value = chain[i].texture; up.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); draw(r, up, chain[i - 1]); } r.autoClear = auto; return chain[0].texture;
    },
  };
}
