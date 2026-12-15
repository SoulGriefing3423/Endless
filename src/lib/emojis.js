// Emoji del bot (assets/emoji): blu Discord con un leggero sfumato.
// All'avvio il bot le carica tra le emoji dell'applicazione, così funzionano
// ovunque (anche in privato), e le mette in `e` del tema: e.ban, e.regole…
// Finché non sono caricate si usa l'emoji normale scritta qui accanto.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { e } from './theme.js';
import { loadFile, saveFile } from './db.js';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/emoji');
const PREFIX = 'EB_';


const keyOf = (name) => name[0].toLowerCase() + name.slice(1);
const files = () => readdirSync(DIR).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4));


// Carica (o aggiorna, se l'immagine è cambiata) un'emoji dell'applicazione.
let cache = null;
let hashes = null;
async function ensureEmoji(client, name, buffer) {
  cache ??= await client.application.emojis.fetch();
  hashes ??= JSON.parse((await loadFile('meta/emoji'))?.toString() ?? '{}');
  const hash = createHash('sha1').update(buffer).digest('hex');
  let emoji = cache.find((x) => x.name === name);
  let status = 'ok';
  if (emoji && !hashes[name]) hashes[name] = hash; // già caricata (memoria persa): la teniamo
  if (emoji && hashes[name] !== hash) { await emoji.delete().catch(() => {}); cache.delete(emoji.id); emoji = null; status = 'updated'; }
  if (!emoji) {
    emoji = await client.application.emojis.create({ attachment: buffer, name })
      .catch((err) => { console.error(`Emoji ${name}:`, err.message); return null; });
    if (!emoji) return null;
    if (status === 'ok') status = 'created';
    cache.set(emoji.id, emoji);
    hashes[name] = hash;
  }
  return { emoji, status, text: `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>` };
}

// Tante emoji insieme: le carica e salva l'elenco una volta sola.
export async function ensureEmojis(client, list) {
  const out = {};
  let created = 0, updated = 0;
  for (const { name, buffer } of list) {
    const r = await ensureEmoji(client, name, buffer);
    if (!r) continue;
    out[name] = r;
    if (r.status === 'created') created++;
    if (r.status === 'updated') updated++;
  }
  await saveFile('meta/emoji', Buffer.from(JSON.stringify(hashes ?? {})));
  return { emojis: out, created, updated };
}

export async function syncEmojis(client) {
  const names = files();
  const list = names.map((name) => ({ name: `${PREFIX}${name}`.slice(0, 32), buffer: readFileSync(path.join(DIR, `${name}.png`)) }));
  const { emojis, created, updated } = await ensureEmojis(client, list);
  for (const name of names) {
    const r = emojis[`${PREFIX}${name}`.slice(0, 32)];
    if (r) e[keyOf(name)] = r.text;
  }
  return { total: names.length, created, updated };
}
