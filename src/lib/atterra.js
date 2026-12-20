// "🛸・atterra": porta con te fino a 3 ruoli dal tuo vecchio server.
// Nuovo stile (immagini verticali grandi + pulsante che apre il ticket "Porta i ruoli").
// Prima esce in anteprima in "haru-nero-lol". Quando l'owner dice ok si mette
// `atterra.live = true`: il bot salva una copia dei vecchi messaggi del canale
// (testo, embed e immagini in files "backup/atterra/...") e solo dopo li toglie.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK } from './cards.js';
import { findPanel } from './backtotop.js';

const NIGHT = ['#6f7bff', '#4752e0'];
const LAYOUT = 'v1';
export const ATTERRA_DAYS = 7;

const cfg = () => getSettings('atterra');
export const atterraChannel = (guild) => (cfg().channel && guild.channels.cache.get(cfg().channel)) || findText(guild, (n) => /・atterra$/i.test(n));
const previewChannel = (guild) => findText(guild, (n) => /haru-nero/i.test(n));

export async function atterraPayload(guild) {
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
  const [a, b, c] = await Promise.all([verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) }), verticalInfo(info), verticalInfo(rules)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ticket:open:atterra').setLabel('Porta i tuoi ruoli').setStyle(ButtonStyle.Success).setEmoji('🛸'));
  return {
    flags: MessageFlags.IsComponentsV2, components: [gallery('atterra.png'), gallery('atterra-info.png'), gallery('atterra-regole.png'), row],
    files: [new AttachmentBuilder(a, { name: 'atterra.png' }), new AttachmentBuilder(b, { name: 'atterra-info.png' }), new AttachmentBuilder(c, { name: 'atterra-regole.png' })],
    version: createHash('sha1').update(LAYOUT + JSON.stringify([cover, info, rules])).digest('hex'),
  };
}

// Copia dei vecchi messaggi del canale (non del bot), poi via: solo quando è live.
async function backupAndClear(channel) {
  const me = channel.client.user.id;
  const page = await channel.messages.fetch({ limit: 50 }).catch(() => null);
  if (!page) return { removed: 0, saved: 0, error: 'non riesco a leggere i messaggi' };
  const old = [...page.values()].filter((m) => m.author.id !== me);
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

export async function publishAtterra(guild, { force = false } = {}) {
  const live = cfg().live;
  const channel = live ? atterraChannel(guild) : previewChannel(guild);
  if (!channel) return { skipped: live ? 'canale ・atterra non trovato' : 'canale haru-nero-lol non trovato' };
  const { version, ...payload } = await atterraPayload(guild);
  const meta = JSON.parse((await loadFile('meta/atterra'))?.toString() ?? 'null');
  const id = meta?.channel === channel.id ? meta.message : null;
  const { message: old } = await findPanel(channel, id, 'atterra.png');
  if (!force && old && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  let cleared = null;
  if (live && !old) {
    cleared = await backupAndClear(channel);
    if (cleared.error) return { skipped: cleared.error, channel: channel.name };
  }
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await saveFile('meta/atterra', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  return { published: true, channel: channel.name, preview: !live, cleared };
}
