// "🛸・atterra": porta con te fino a 3 ruoli dal tuo vecchio server.
// Tre immagini verticali (copertina, cosa puoi portare, regole) + pulsante che
// apre il ticket "Porta i ruoli". La vecchia descrizione resta salvata nel database.
// Con `atterra.live = true` il bot salva una copia dei vecchi messaggi del canale
// (testo, embed e immagini in files "backup/atterra/...") e solo dopo li toglie.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { findPanel } from './backtotop.js';
import { seasonTag } from './season.js';

const NIGHT = ['#6f7bff', '#4752e0'];
const LAYOUT = 'v3';
export const ATTERRA_DAYS = 7;

const cfg = () => getSettings('atterra');
export const atterraChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・atterra$/i.test(n));
const previewChannel = (guild) => findText(guild, (n) => /haru-nero/i.test(n));

export async function atterraPayload(guild, { draw = true } = {}) {
  const cover = {
    kicker: '#Atterra con stile', icon: 'sparkle', mascot: 'pianeta', look: COVER_LOOK, colors: NIGHT,
    lines: ['Porta con te fino a 3 ruoli', 'dal tuo vecchio server'],
  };
  // prima cosa ottieni, poi le regole: due schede separate
  const info = {
    colors: NIGHT, heading: 'COSA PUOI PORTARE', factsHeading: 'FINO A 3 RUOLI DAL TUO VECCHIO SERVER',
    facts: [
      { icon: 'bars', title: 'Livelli', text: 'Il tuo livello, con tutti i suoi vantaggi.' },
      { icon: 'gift', title: 'Premi', text: 'I premi che avevi già vinto.' },
      { icon: 'star', title: 'Ruoli custom', text: 'Identici a quelli che avevi.' },
    ],
    steps: ['Apri il ticket', 'Screen e invito', 'Ti diamo i ruoli'],
  };
  const rules = {
    colors: NIGHT, heading: 'LE REGOLE',
    facts: [
      { icon: 'alert', title: 'Non si portano', text: 'VIP, donator, staff e colori.' },
      { icon: 'lock', title: 'Senza permessi', text: 'Solo i livelli tengono i loro vantaggi.' },
      { icon: 'clock', title: `Entro ${ATTERRA_DAYS} giorni`, text: 'Dal tuo primo ingresso in Endless.' },
      { icon: 'door', title: 'Una volta sola', text: 'Uscire e rientrare non vale.' },
    ],
  };
  const [a, b, c] = await drawAll(draw, () => [verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) }), verticalInfo(info), verticalInfo(rules)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:open:atterra').setLabel('Porta i tuoi ruoli').setStyle(ButtonStyle.Success).setEmoji('🛸'));
  return {
    flags: MessageFlags.IsComponentsV2, components: [gallery('atterra.png'), gallery('atterra-info.png'), gallery('atterra-regole.png'), row],
    files: [new AttachmentBuilder(a, { name: 'atterra.png' }), new AttachmentBuilder(b, { name: 'atterra-info.png' }), new AttachmentBuilder(c, { name: 'atterra-regole.png' })],
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([cover, info, rules])).digest('hex'),
  };
}

// ─── La vecchia descrizione: salvata a parte ───────────────────────────────
// Dai vecchi messaggi del canale si prende il testo (embed o testo normale) e
// si salva in "atterra/descrizione.json", oltre alla copia completa in backup.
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

// Un messaggio solo: copertina, cosa puoi portare, regole e il pulsante del ticket.
export async function publishAtterra(guild, { force = false } = {}) {
  const live = cfg().live;
  const channel = live ? atterraChannel(guild) : previewChannel(guild);
  if (!channel) return { skipped: live ? 'canale ・atterra non trovato' : 'canale haru-nero-lol non trovato' };
  const { version } = await atterraPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/atterra'))?.toString() ?? 'null');
  const same = meta?.channel === channel.id;
  const { message: old } = await findPanel(channel, same ? meta.message : null, 'atterra.png');
  // la descrizione in embed (copia del bot, l'originale è salvato) non serve più
  if (same && meta.desc) await channel.messages.fetch(meta.desc).then((m) => m.delete()).catch(() => {});
  if (!force && old && !meta?.desc && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  let cleared = null;
  if (live && !old) {
    cleared = await backupAndClear(channel, []);
    if (cleared.error) return { skipped: cleared.error, channel: channel.name };
  }
  const { version: _, ...payload } = await atterraPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await saveFile('meta/atterra', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  return { published: true, channel: channel.name, preview: !live, cleared };
}
