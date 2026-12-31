import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Packt alle Dateien eines Ordners als base64 in ein Modul, damit der Simulator ohne Server aus einer einzigen Datei läuft.
function pack(name, dir) {
  const id = '\0' + name;
  return { name, resolveId: (from) => (from === 'virtual:' + name ? id : null), load(from) { if (from !== id) return null; const files = existsSync(dir) ? readdirSync(dir, {withFileTypes:true}).filter(f=>f.isFile()&&!f.name.startsWith('.')&&(name!=='foto'||f.name.endsWith('.webp'))).map(f=>f.name) : []; return `export default {${files.map((f) => `${JSON.stringify(f)}:'${readFileSync(dir + f, 'base64')}'`).join(',')}};`; } };
}
export default defineConfig({ base: './', plugins: [pack('geo', 'assets/geo/'), pack('foto','assets/foto/'), pack('ton', 'assets/ton/'), viteSingleFile()], build: { chunkSizeWarningLimit: 40000, target: 'es2022' } });
