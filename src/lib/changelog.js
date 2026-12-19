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

// Massimo 3 novità per immagine, ognuna con il testo intero (fino a 4 righe):
// se sono di più, più immagini nello stesso messaggio, divise in parti uguali.
const PER_IMAGE = 3;
const partsOf = (n, per) => Math.ceil(Math.min(n, 12) / per);
export async function changelogPayload(entry) {
  const items = entry.items.slice(0, 12);
  const parts = partsOf(items.length, PER_IMAGE), size = Math.ceil(items.length / parts);
  const chunks = Array.from({ length: parts }, (_, k) => items.slice(k * size, (k + 1) * size));
  const imgs = await Promise.all(chunks.map((facts, k) => verticalInfo({
    colors: COLORS, heading: entry.title.toUpperCase(),
    factsHeading: parts > 1 ? `${dateText(entry.date)} · ${k + 1}/${parts}` : dateText(entry.date), facts,
    footer: 'Endless · le novità del bot', factLines: 4,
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
  const messages = { ...(meta?.messages ?? {}) };
  for (const entry of fresh) {
    const msg = await channel.send(await changelogPayload(entry));
    posted.add(entry.id);
    messages[entry.id] = msg.id;
    await backToTop(`changelog-${entry.id}`, channel, [msg.id]).catch(() => {});
    await saveFile(META, Buffer.from(JSON.stringify({ posted: [...posted], messages })));
  }
  return { published: fresh.length, channel: channel.name };
}

// Una volta sola: i changelog già pubblicati con il testo tagliato ("…") si
// rifanno con il testo intero, modificando gli stessi messaggi (niente di nuovo,
// niente cancellato). I messaggi si riconoscono dall'ordine: il più recente con
// le immagini del changelog è l'ultima novità pubblicata, e così via; se il
// numero di immagini non torna con la voce ci si ferma lì.
const FIX = 'meta/changelog-testo-intero';
export async function fixTruncatedChangelog(guild) {
  if ((await loadFile(FIX))?.toString() === '1') return { skipped: 'già fatto' };
  const channel = changelogChannel(guild);
  if (!channel) return { skipped: 'canale changelog non trovato' };
  const meta = JSON.parse((await loadFile(META))?.toString() ?? 'null');
  const posted = new Set(meta?.posted ?? []);
  const me = guild.client.user.id;
  const page = await channel.messages.fetch({ limit: 100 }).catch(() => null);
  const msgs = [...(page?.values() ?? [])].filter((m) => m.author.id === me && [...m.attachments.values()].some((a) => /^changelog-\d+\.png$/.test(a.name)));
  const entries = CHANGELOG.filter((x) => posted.has(x.id));
  let fixed = 0;
  for (let k = 0; k < Math.min(msgs.length, entries.length); k++) {
    const entry = entries[k], msg = msgs[k];
    const count = [...msg.attachments.values()].filter((a) => /^changelog-\d+\.png$/.test(a.name)).length;
    if (count !== partsOf(entry.items.length, 4)) break; // l'ordine non torna: meglio non toccare altro
    await msg.edit({ ...(await changelogPayload(entry)), attachments: [] });
    fixed += 1;
  }
  await saveFile(FIX, Buffer.from('1'));
  return { fixed, channel: channel.name };
}
