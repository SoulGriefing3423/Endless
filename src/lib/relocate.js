// "Clona il canale, il vecchio in archivio": la prima volta che un pannello
// viene rifatto, il bot crea una copia identica del canale (stessi permessi,
// stessa categoria, stessa posizione) dove pubblica il pannello nuovo, e
// sposta il vecchio canale in "Archivio" prendendo i permessi della categoria,
// così diventa privato senza perdere nulla. Succede una volta sola.
import { ChannelType } from 'discord.js';
import { loadFile, saveFile } from './db.js';

export const archiveCategory = (guild) => guild.channels.cache
  .filter((c) => c.type === ChannelType.GuildCategory && /archivio/i.test(c.name))
  .sort((a, b) => a.rawPosition - b.rawPosition).first() ?? null;

const isArchived = (channel) => /archivio/i.test(channel?.parent?.name ?? '');

// find(guild) → il canale attuale (non in archivio). Torna il canale da usare.
export async function freshChannel(guild, key, find) {
  const metaName = `meta/clone-${key}`;
  const meta = JSON.parse((await loadFile(metaName))?.toString() ?? 'null');
  if (meta) {
    const done = guild.channels.cache.get(meta.fresh);
    if (done && !isArchived(done)) return { channel: done };
    const other = find(guild);
    return { channel: other && !isArchived(other) ? other : null };
  }
  const old = find(guild);
  if (!old) return { channel: null, note: 'canale non trovato' };
  const archive = archiveCategory(guild);
  if (!archive) return { channel: old, note: 'nessuna categoria "Archivio": pannello nel canale di prima' };

  const reason = 'Endless: pannello rifatto, il canale vecchio va in archivio';
  const fresh = await old.clone({ reason });
  // salviamo subito: anche se qualcosa dopo va storto, non cloniamo due volte
  await saveFile(metaName, Buffer.from(JSON.stringify({ old: old.id, fresh: fresh.id, at: Date.now() })));
  await fresh.setPosition(old.position, { reason }).catch(() => {});
  await old.setParent(archive, { lockPermissions: true, reason });
  return { channel: fresh, cloned: { old, fresh } };
}
