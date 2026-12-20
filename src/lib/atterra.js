// "🛸・atterra": porta con te fino a 3 ruoli dal tuo vecchio server.
// Copertina nuova + la descrizione di prima (all'owner piace: resta come embed)
// con il pulsante che apre il ticket "Porta i ruoli".
// Con `atterra.live = true` il bot salva una copia dei vecchi messaggi del canale
// (testo, embed e immagini in files "backup/atterra/...") e solo dopo li toglie.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, COVER_LOOK } from './cards.js';
import { findPanel } from './backtotop.js';

const NIGHT = ['#6f7bff', '#4752e0'];
const LAYOUT = 'v2';
export const ATTERRA_DAYS = 7;

const cfg = () => getSettings('atterra');
export const atterraChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・atterra$/i.test(n));
const previewChannel = (guild) => findText(guild, (n) => /haru-nero/i.test(n));

export async function atterraCover(guild) {
  const cover = {
    kicker: '#Atterra con stile', icon: 'sparkle', mascot: 'pianeta', look: COVER_LOOK, colors: NIGHT,
    lines: ['Porta con te fino a 3 ruoli', 'dal tuo vecchio server'],
  };
  const png = await verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) });
  return {
    gallery: new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://atterra.png')),
    file: new AttachmentBuilder(png, { name: 'atterra.png' }),
    version: JSON.stringify(cover),
  };
}

// ─── La descrizione di adesso (piace all'owner): resta, come embed ────────
// Dai vecchi messaggi del canale si prende il testo (embed o testo normale),
// senza le vecchie immagini: le grafiche sono quelle nuove. Salvata una volta
// in "atterra/descrizione.json", così resta anche dopo aver tolto i messaggi.
const DESC_FILE = 'atterra/descrizione.json';
const hasText = (x) => Boolean(x.title || x.description || x.fields?.length);

// solo i messaggi dello staff o dei bot: non le domande delle persone
const official = (m) => m.author.bot || m.webhookId || m.author.id === m.guild?.ownerId || m.member?.permissions?.has(PermissionFlagsBits.ManageMessages);
const realText = (t) => (t ?? '').replace(/<[@#][!&]?\d+>|@everyone|@here|https?:\/\/\S+/g, '').trim().length >= 3;

function textEmbeds(messages) {
  const out = [];
  for (const m of [...messages].filter(official).sort((a, b) => a.createdTimestamp - b.createdTimestamp)) {
    for (const raw of m.embeds.map((x) => x.toJSON())) {
      if (!hasText(raw)) continue;
      const { image, thumbnail, video, provider, type, ...keep } = raw;
      if (keep.footer) keep.footer = { text: keep.footer.text };
      if (keep.author) keep.author = { name: keep.author.name };
      out.push(keep);
    }
    if (realText(m.content)) out.push({ description: m.content.trim().slice(0, 4096) });
  }
  return out.slice(0, 10).map((x) => ({ color: 0x5865f2, ...x }));
}

async function oldMessages(channel, skip = []) {
  const page = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  return page ? [...page.values()].filter((m) => !skip.includes(m.id) && !m.system) : null;
}

export async function atterraDescription(guild) {
  const saved = await loadFile(DESC_FILE);
  if (saved) return JSON.parse(saved.toString());
  const channel = atterraChannel(guild);
  const old = channel ? await oldMessages(channel) : null;
  return old ? textEmbeds(old) : [];
}

// Copia di tutti i vecchi messaggi (testo, embed, immagini), poi via.
async function backupAndClear(channel, skip) {
  const old = await oldMessages(channel, skip);
  if (!old) return { removed: 0, saved: 0, error: 'non riesco a leggere i messaggi' };
  // prima la descrizione, salvata a parte
  if (!(await loadFile(DESC_FILE))) await saveFile(DESC_FILE, Buffer.from(JSON.stringify(textEmbeds(old), null, 2)));
  let saved = 0, removed = 0;
  for (const m of old) {
    const copy = {
      id: m.id, author: m.author.username, at: m.createdTimestamp, content: m.content,
      embeds: m.embeds.map((x) => x.toJSON()), attachments: [...m.attachments.values()].map((x) => ({ name: x.name, url: x.url })),
    };
    const images = [...m.attachments.values()].map((x) => ({ name: x.name, url: x.url }))
      .concat(m.embeds.flatMap((x, k) => [x.image?.url, x.thumbnail?.url].filter(Boolean).map((url, j) => ({ name: `embed${k}-${j}.png`, url }))));
    for (const img of images) {
      const buf = await fetch(img.url, { signal: AbortSignal.timeout(15_000) }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      if (!buf) return { removed, saved, error: `non riesco a salvare l'immagine ${img.name}: non tolgo niente` };
      await saveFile(`backup/atterra/${m.id}-${img.name}`, Buffer.from(buf));
    }
    await saveFile(`backup/atterra/${m.id}.json`, Buffer.from(JSON.stringify(copy, null, 2)));
    saved++;
  }
  for (const m of old) if (await m.delete().then(() => true, () => false)) removed++;
  return { removed, saved };
}

// Due messaggi: la copertina nuova, poi la descrizione (embed) con il pulsante del ticket.
export async function publishAtterra(guild, { force = false } = {}) {
  const live = cfg().live;
  const channel = live ? atterraChannel(guild) : previewChannel(guild);
  if (!channel) return { skipped: live ? 'canale ・atterra non trovato' : 'canale haru-nero-lol non trovato' };
  const cover = await atterraCover(guild);
  const embeds = await atterraDescription(guild);
  const button = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:open:atterra').setLabel('Porta i tuoi ruoli').setStyle(ButtonStyle.Success).setEmoji('🛸'));
  const version = createHash('sha1').update(LAYOUT + cover.version + JSON.stringify(embeds)).digest('hex');
  const meta = JSON.parse((await loadFile('meta/atterra'))?.toString() ?? 'null');
  const same = meta?.channel === channel.id;
  const { message: old } = await findPanel(channel, same ? meta.message : null, 'atterra.png');
  const oldDesc = same && meta.desc ? await channel.messages.fetch(meta.desc).catch(() => null) : null;
  if (!force && old && oldDesc && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  let cleared = null;
  if (live && !old) {
    cleared = await backupAndClear(channel, []);
    if (cleared.error) return { skipped: cleared.error, channel: channel.name };
  }
  const descPayload = embeds.length
    ? { embeds: embeds.map((x) => EmbedBuilder.from(x)), components: [button], allowedMentions: { parse: [] } }
    : { content: '🛸 Porta con te fino a 3 ruoli dal tuo vecchio server.', components: [button], allowedMentions: { parse: [] } };
  const coverPayload = { flags: MessageFlags.IsComponentsV2, components: [cover.gallery], files: [cover.file] };
  // la copertina sta sopra: se manca la descrizione, si rifanno tutte e due in ordine
  let msg = old, desc = oldDesc;
  if (old && oldDesc) {
    msg = await old.edit({ ...coverPayload, attachments: [] });
    desc = await oldDesc.edit({ content: null, ...descPayload });
  } else {
    if (old) await old.delete().catch(() => {});
    if (oldDesc) await oldDesc.delete().catch(() => {});
    msg = await channel.send(coverPayload);
    desc = await channel.send(descPayload);
  }
  await saveFile('meta/atterra', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id, desc: desc.id })));
  return { published: true, channel: channel.name, preview: !live, cleared, embeds: embeds.length };
}
