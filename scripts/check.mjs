// Controllo veloce prima di mandare una modifica: carica tutti i file del bot
// (senza collegarsi a Discord) e dice quali non si caricano.
// Uso: DISCORD_TOKEN=x CLIENT_ID=1 GUILD_ID=g node scripts/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
for (const dir of ['src/lib', 'src/events', 'src/components', 'src/commands', 'src/data']) {
  for (const f of fs.readdirSync(path.join(root, dir)).filter((x) => x.endsWith('.js'))) {
    await import(pathToFileURL(path.join(root, dir, f)).href).catch((err) => { bad += 1; console.log(`✖ ${dir}/${f}: ${err.message}`); });
  }
}
console.log(bad ? `${bad} file con errori` : 'ok: tutti i file si caricano');
process.exit(bad ? 1 : 0);
