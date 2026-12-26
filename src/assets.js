// Entpackt die eingebetteten Dateien und liest Gelände und Flughäfen ein.
import geo from 'virtual:geo';
import { buildGround } from './ground.js';
const raw = (b64) => { const s = atob(b64), n = s.length, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = s.charCodeAt(i); return out; };
export const bytes = (name) => raw(geo[name]);
export const airports = Object.keys(geo).filter((n) => n.endsWith('.json')).map((n) => JSON.parse(new TextDecoder().decode(bytes(n))));
export const loadLand = () => buildGround(async (n) => bytes(n), airports);
