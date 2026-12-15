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

const FALLBACK = {
  alloro: '🏅', annuncio: '📣', appunti: '📋', archivio: '🗃️', asterisco: '✳️', attenzione: '⚠️', attivita: '📈', audio: '🔊',
  ban: '🔨', bottino: '💰', bussola: '🧭', busta: '✉️', calendario: '📅', campanella: '🔔', carrello: '🛒', cartella: '📁',
  cassaforte: '🔐', cerca: '🔍', cerca2: '🔎', chiave: '🔑', ciak: '🎬', classifica: '📊', corona: '👑', coronaRosa: '👑',
  croce: '✖️', cuffie: '🎧', domanda: '❓', fiamma: '🔥', forziere: '🧰', foto: '🖼️', fulmine: '⚡', gemma: '💎', gemma2: '💎',
  info: 'ℹ️', info2: 'ℹ️', ingranaggio: '⚙️', libro: '📖', libro2: '📖', link: '🔗', lucchetto: '🔒', martello: '🔨',
  matita: '✏️', miPiace: '👍', microfono: '🎙️', moneta: '🪙', musica: '🎵', nonMiPiace: '👎', occhi: '👀', pacco: '📦',
  partner: '🤝', portafoglio: '👛', prezzo: '🏷️', puntina: '📌', pupazzo: '⛄', regalo: '🎁', regalo2: '🎁', regole: '📘',
  salvadanaio: '🐷', scintille: '✨', scintille2: '✨', scudo: '🛡️', scudoOk: '🛡️', segnalibro: '🔖', soldi: '💵',
  spunta: '✔️', stella: '⭐', strumenti: '🔧', supporto: '🛟', ticket: '🎫', trofeo: '🏆', verificato: '✅', verificato2: '✅',
  video: '📹', wumpusCiao: '👋', wumpusRelax: '☕',
};

const keyOf = (name) => name[0].toLowerCase() + name.slice(1);
const files = () => readdirSync(DIR).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4));

// Subito, prima del caricamento: le emoji normali al loro posto.
for (const name of files()) e[keyOf(name)] ??= FALLBACK[keyOf(name)] ?? '▫️';

export async function syncEmojis(client) {
  const existing = await client.application.emojis.fetch();
  const hashes = JSON.parse((await loadFile('meta/emoji'))?.toString() ?? '{}');
  let created = 0, updated = 0;
  for (const name of files()) {
    const buffer = readFileSync(path.join(DIR, `${name}.png`));
    const hash = createHash('sha1').update(buffer).digest('hex');
    const full = `${PREFIX}${name}`.slice(0, 32);
    let emoji = existing.find((x) => x.name === full);
    if (emoji && !hashes[full]) hashes[full] = hash; // già caricata (memoria persa): la teniamo
    if (emoji && hashes[full] !== hash) { await emoji.delete().catch(() => {}); emoji = null; updated++; }
    if (!emoji) {
      emoji = await client.application.emojis.create({ attachment: buffer, name: full })
        .catch((err) => { console.error(`Emoji ${full}:`, err.message); return null; });
      if (!emoji) continue;
      if (!hashes[full]) created++;
      hashes[full] = hash;
    }
    e[keyOf(name)] = `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>`;
  }
  await saveFile('meta/emoji', Buffer.from(JSON.stringify(hashes)));
  return { total: files().length, created, updated };
}
