// Geländehöhen: grobes Raster der ganzen Region, feineres im Fluggebiet, sehr feines um jeden Flughafen. Läuft im Browser und in Tests.
import { clamp, smooth } from './math.js';
export const FAR = { x0: -288000, z0: -186000, x1: 288000, z1: 186000, w: 720, h: 465, step: 5 };
export const MID = { x0: -196000, z0: -152000, x1: 264000, z1: 88000, w: 2300, h: 1200, step: 4 };
export const APT = { w: 640, h: 640, step: 1 };

export async function unzip(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export async function decodeHeights(bytes, w, h, step) { // Gegenstück zu save_h in tools/region.py
  const b = await unzip(bytes), n = w * h, q = new Int32Array(n), out = new Float32Array(n);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) {
    const v = (b[i] << 8) | b[i + n], d = (v >> 1) ^ -(v & 1); let p = 0;
    if (j === 0) p = k ? q[i - 1] : 0; else if (k === 0) p = q[i - w]; else { const l = q[i - 1], u = q[i - w], ul = q[i - w - 1]; p = ul >= Math.max(l, u) ? Math.min(l, u) : ul <= Math.min(l, u) ? Math.max(l, u) : l + u - ul; }
    q[i] = p + d; out[i] = q[i] * step;
  }
  return out;
}
export function sampler(data, r) { // bilinear, Werte sitzen in der Zellmitte
  const sx = r.w / (r.x1 - r.x0), sz = r.h / (r.z1 - r.z0), w = r.w;
  return (x, z) => { const u = clamp((x - r.x0) * sx - 0.5, 0, r.w - 1.001), v = clamp((z - r.z0) * sz - 0.5, 0, r.h - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * w + i; return (data[k] * (1 - a) + data[k + 1] * a) * (1 - b) + (data[k + w] * (1 - a) + data[k + w + 1] * a) * b; };
}
export const inset = (r, x, z) => Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z); // Abstand zum Rand, innen positiv
export async function buildGround(read, airports) { // read(name) → Bytes
  const far = await decodeHeights(await read('hfar.bin'), FAR.w, FAR.h, FAR.step), mid = await decodeHeights(await read('hmid.bin'), MID.w, MID.h, MID.step), F = sampler(far, FAR), M = sampler(mid, MID), list = [];
  for (const a of airports) { const r = { ...APT, x0: a.l2[0], z0: a.l2[1], x1: a.l2[2], z1: a.l2[3] }, data = await decodeHeights(await read(a.id + '-h.bin'), APT.w, APT.h, APT.step); list.push({ id: a.id, r, data, at: sampler(data, r) }); }
  let last = list[0];
  const ground = (x, z) => {
    let k = last ? inset(last.r, x, z) : -1; if (k <= 0) for (const a of list) { k = inset(a.r, x, z); if (k > 0) { last = a; break; } }
    const m = inset(MID, x, z); let h = m <= 0 ? F(x, z) : m >= 4000 ? M(x, z) : F(x, z) + (M(x, z) - F(x, z)) * smooth(0, 4000, m);
    if (k > 0) { const t = smooth(0, 1500, k); h = t >= 1 ? last.at(x, z) : h + (last.at(x, z) - h) * t; } return h;
  };
  return { ground, far, mid, list };
}
