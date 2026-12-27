// Lädt Flughäfen und Gelände für die Tests direkt von der Platte.
import { readFileSync, existsSync } from 'node:fs'; import { buildGround } from '../src/ground.js';
const dir = new URL('../assets/geo/', import.meta.url);
export const airports = ['EDDM', 'LOWS', 'LOWI', 'LSZH', 'EDNY', 'EDJA', 'EDDS', 'LOWL'].filter((a) => existsSync(new URL(a + '.json', dir)) && existsSync(new URL(a + '-h.bin', dir))).map((a) => JSON.parse(readFileSync(new URL(a + '.json', dir), 'utf8')));
export const loadGround = () => buildGround(async (n) => readFileSync(new URL(n, dir)), airports);
