// Changelog: a ogni riavvio pubblica le novità nuove (src/data/changelog.js)
// nel canale "changelog", un'immagine per aggiornamento, come il resto del server.
import { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } from 'discord.js';
import { loadFile, saveFile } from './db.js';
import { findText } from './channels.js';
import { verticalInfo } from './cards.js';
import { CHANGELOG } from '../data/changelog.js';
import { backToTop } from './backtotop.js';

const META = 'meta/changelog';
const COLORS = ['#5ee0c4', '#1fa88a'];
const MONTHS = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE'];
const dateText = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

export const changelogChannel = (guild) => findText(guild, (name) => /change\s*-?log|novit[àa]|aggiornamenti/i.test(name));

// Massimo 4 novità per immagine (sennò il testo esce): se sono di più,
// più immagini nello stesso messaggio, divise in parti uguali.
export async function changelogPayload(entry) {
  const items = entry.items.slice(0, 12);
  const parts = Math.ceil(items.length / 4), size = Math.ceil(items.length / parts);
  const chunks = Array.from({ length: parts }, (_, k) => items.slice(k * size, (k + 1) * size));
  const imgs = await Promise.all(chunks.map((facts, k) => verticalInfo({
    colors: COLORS, heading: entry.title.toUpperCase(),
    factsHeading: parts > 1 ? `${dateText(entry.date)} · ${k + 1}/${parts}` : dateText(entry.date), facts,
    footer: 'Endless · le novità del bot',
  })));
  const names = imgs.map((_, k) => `changelog-${k + 1}.png`);
  return {
    flags: MessageFlags.IsComponentsV2,
    components: names.map((n) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${n}`))),
    files: imgs.map((img, k) => new AttachmentBuilder(img, { name: names[k] })),
  };
}

// La prima volta pubblica solo l'ultima novità (non tutta la storia); poi
// ogni voce nuova, dalla più vecchia alla più recente.
export async function publishChangelog(guild) {
  const channel = changelogChannel(guild);
  if (!channel) return { skipped: 'canale changelog non trovato' };
  const meta = JSON.parse((await loadFile(META))?.toString() ?? 'null');
  const posted = new Set(meta?.posted ?? []);
  const fresh = meta ? CHANGELOG.filter((x) => !posted.has(x.id)).reverse() : CHANGELOG.slice(0, 1);
  if (!meta) CHANGELOG.slice(1).forEach((x) => posted.add(x.id));
  if (!fresh.length) return { skipped: 'nessuna novità', channel: channel.name };
  for (const entry of fresh) {
    const msg = await channel.send(await changelogPayload(entry));
    posted.add(entry.id);
    await backToTop(`changelog-${entry.id}`, channel, [msg.id]).catch(() => {});
    await saveFile(META, Buffer.from(JSON.stringify({ posted: [...posted] })));
  }
  return { published: fresh.length, channel: channel.name };
}
