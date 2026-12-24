// Changelog: a ogni riavvio pubblica le novità nuove (src/data/changelog.js)
// nel canale "changelog", un'immagine per aggiornamento, come il resto del server.
import { AttachmentBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags } from 'discord.js';
import { loadFile, saveFile } from './db.js';
import { findText } from './channels.js';
import { verticalInfo } from './cards.js';
import { CHANGELOG } from '../data/changelog.js';
import { backToTop } from './backtotop.js';
import { inLine } from './lock.js';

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
// Una voce con `after` aspetta che esista quel file: così esce insieme alla
// cosa di cui parla (es. il regalo di Natale), non al riavvio prima.
export const publishChangelog = (guild) => inLine('changelog', async () => {
  const channel = changelogChannel(guild);
  if (!channel) return { skipped: 'canale changelog non trovato' };
  const meta = JSON.parse((await loadFile(META))?.toString() ?? 'null');
  const posted = new Set(meta?.posted ?? []);
  const ready = [];
  for (const x of CHANGELOG) if (posted.has(x.id) || !x.after || await loadFile(x.after)) ready.push(x);
  const fresh = meta ? ready.filter((x) => !posted.has(x.id)).reverse() : ready.slice(0, 1);
  if (!meta) ready.slice(1).forEach((x) => posted.add(x.id));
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
});

// Una volta sola (per ogni FIX): i changelog già pubblicati si rifanno con la
// grafica di adesso (testo e titoli interi, niente "…"), modificando gli stessi
// messaggi: niente di nuovo, niente cancellato. Quelli con l'id salvato si
// trovano subito; gli altri dall'ordine (il più recente è l'ultima novità e così
// via), controllando numero di immagini e data: se qualcosa non torna ci si ferma.
const FIX = 'meta/changelog-titoli-interi';
export async function fixTruncatedChangelog(guild) {
  if ((await loadFile(FIX))?.toString() === '1') return { skipped: 'già fatto' };
  const channel = changelogChannel(guild);
  if (!channel) return { skipped: 'canale changelog non trovato' };
  const meta = JSON.parse((await loadFile(META))?.toString() ?? 'null');
  if (!meta) return { skipped: 'niente pubblicato' };
  const posted = new Set(meta.posted ?? []);
  const known = { ...(meta.messages ?? {}) };
  const me = guild.client.user.id;
  const all = [];
  let before;
  for (let page = 0; page < 3; page++) {
    const got = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!got?.size) break;
    all.push(...got.values()); before = got.last().id;
    if (got.size < 100) break;
  }
  const isCl = (m) => m.author.id === me && [...m.attachments.values()].some((a) => /^changelog-\d+\.png$/.test(a.name));
  const msgs = all.filter(isCl).sort((a, b) => b.createdTimestamp - a.createdTimestamp);
  const knownIds = new Set(Object.values(known));
  const rest = msgs.filter((m) => !knownIds.has(m.id));
  const entries = CHANGELOG.filter((x) => posted.has(x.id) && !known[x.id]);
  const pairs = Object.entries(known).map(([id, mid]) => [CHANGELOG.find((x) => x.id === id), msgs.find((m) => m.id === mid)]).filter(([a, b]) => a && b);
  for (let k = 0; k < Math.min(rest.length, entries.length); k++) {
    const entry = entries[k], msg = rest[k];
    const count = [...msg.attachments.values()].filter((a) => /^changelog-\d+\.png$/.test(a.name)).length;
    const day = Date.parse(`${entry.date}T00:00:00Z`) - 86_400_000;
    if (![partsOf(entry.items.length, 4), partsOf(entry.items.length, PER_IMAGE)].includes(count) || msg.createdTimestamp < day) break;
    pairs.push([entry, msg]);
    known[entry.id] = msg.id;
  }
  let fixed = 0;
  for (const [entry, msg] of pairs) {
    if (await msg.edit({ ...(await changelogPayload(entry)), attachments: [] }).then(() => true, () => false)) fixed++;
  }
  await saveFile(META, Buffer.from(JSON.stringify({ ...meta, messages: known })));
  await saveFile(FIX, Buffer.from('1'));
  return { fixed, found: msgs.length, channel: channel.name };
}
