// Canale "📋・comandi": la guida a tutti i comandi che i membri possono usare.
// Tutto a immagini (come la guida turistica); i comandi dei gradi hanno
// l'etichetta del grado accanto (PLUS+, PREMIUM, TITANIUM).
// Si legge e basta: nessuno ci scrive. Pubblicato una volta, poi modificato sul posto.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags,
  OverwriteType, PermissionFlagsBits as P,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { findPanel, backToTop } from './backtotop.js';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText, channelUrl } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('commandsGuide');
const BLUE = ['#6f7bff', '#4752e0'];
const GREEN = ['#5ef0b0', '#1fae74'];
const GOLD = ['#ffe08a', '#e09a1f'];
const PINK = ['#ff8ad8', '#c42fa0'];
const ORANGE = ['#ffb547', '#e2821b'];
const SKY = ['#7fd0ff', '#3498db'];
const PURPLE = ['#a77bff', '#7344e0'];
const RED = ['#ff6b8a', '#d9346a'];

export const TAGS = {
  plus: { text: 'PLUS+', colors: ['#7fd0ff', '#3d6bff'] },
  premium: { text: 'PREMIUM', colors: ['#d38bff', '#8a3fe0'] },
  titanium: { text: 'TITANIUM', colors: ['#ffe08a', '#e09a1f'], dark: true },
};
const cmd = (title, text, icon, colors, tier = null) => ({ title, text, icon, colors, ...(tier ? { tag: TAGS[tier] } : {}) });

export function pages() {
  return [
    {
      colors: BLUE, heading: 'PER TUTTI', factsHeading: 'LIVELLI E STELLE',
      facts: [
        cmd('/missioni', 'Tre cose da fare oggi in cambio di stelle', 'check', GREEN),
        cmd('/rank · /classifica', 'Il tuo livello e i primi 10', 'bars', BLUE),
        cmd('/account', 'La tua scheda con tutti i tuoi numeri', 'users', SKY),
        cmd('/streak', 'I giorni di fila in cui hai scritto', 'flame', ORANGE),
        cmd('/giornaliero', 'Le stelle di oggi: ogni giorno di più', 'coin', GOLD),
        cmd('/stelle · /paga', 'Quante stelle hai, regalarne a qualcuno', 'star', GOLD),
      ],
    },
    {
      colors: GREEN, heading: 'PER TUTTI', factsHeading: 'GIOCHI, MUSICA E ALTRO',
      facts: [
        // quando le astronavi aprono a tutti prendono il primo posto, e i giochi stanno in una riga sola
        ...(getSettings('ships').live
          ? [cmd('/astronave', 'La tua nave: falla crescere con le stelle', 'star', PURPLE), cmd('/gioca · /sfida', 'Giochi con le stelle, da soli o con qualcuno', 'dice', GREEN)]
          : [cmd('/gioca', 'Moneta, dadi, slot e blackjack', 'slot', GREEN), cmd('/sfida', 'Sasso carta forbici o tris con qualcuno', 'dice', BLUE)]),
        cmd('/counting', 'Statistiche e classifica del counting', 'hash', SKY),
        cmd('/play · /salta · /stop', 'Musica da YouTube nella tua vocale', 'music', PINK),
        cmd('/compleanno', 'Auguri, un ruolo per un giorno e stelle', 'gift', PURPLE),
        cmd('/regole', 'Il regolamento con le sanzioni', 'book', RED),
      ],
    },
    {
      colors: PURPLE, heading: 'CON I GRADI', factsHeading: 'PLUS+ E PREMIUM',
      facts: [
        cmd('/nick', 'Cambi il tuo nome nel server', 'card', TAGS.plus.colors, 'plus'),
        cmd('/afk', 'Chi ti tagga sa che sei via', 'clock', TAGS.plus.colors, 'plus'),
        cmd('/promemoria', 'Il bot ti ricorda qualcosa', 'alert', TAGS.plus.colors, 'plus'),
        cmd('/playnext', 'La tua canzone in cima alla coda', 'music', TAGS.plus.colors, 'plus'),
        cmd('/reazione', 'La tua emoji quando ti taggano', 'heart', TAGS.plus.colors, 'plus'),
        cmd('/colore', 'Un colore esclusivo per il nome', 'drop', TAGS.premium.colors, 'premium'),
      ],
    },
    {
      colors: PURPLE, heading: 'CON I GRADI', factsHeading: 'PREMIUM E TITANIUM',
      facts: [
        cmd('/tema', 'I colori della tua scheda e di /rank', 'sparkle', TAGS.premium.colors, 'premium'),
        cmd('/playlist', 'Le tue playlist salvate', 'music', TAGS.premium.colors, 'premium'),
        cmd('/salvastreak', 'Recuperi la streak, una volta al mese', 'flame', TAGS.premium.colors, 'premium'),
        cmd('/ruolo', 'Il tuo ruolo personale', 'star', TAGS.titanium.colors, 'titanium'),
        cmd('/badge', 'Il tuo distintivo sulla scheda', 'shield', TAGS.titanium.colors, 'titanium'),
        cmd('/sfondo', 'La tua foto dietro la scheda account', 'card', TAGS.titanium.colors, 'titanium'),
      ],
    },
    {
      colors: GOLD, heading: 'CON I GRADI', factsHeading: 'TITANIUM',
      facts: [
        cmd('/emoji', 'La tua emoji nel server', 'heart', TAGS.titanium.colors, 'titanium'),
        cmd('/giveaway', 'Metti in palio le tue stelle', 'gift', TAGS.titanium.colors, 'titanium'),
        cmd('/dj', 'Sistemi la coda della musica', 'mic', TAGS.titanium.colors, 'titanium'),
      ],
      footer: 'I gradi si sommano: con Titanium hai anche tutti quelli sopra',
    },
  ];
}

// Lo cerca, se no lo crea sotto la guida: tutti lo vedono, nessuno ci scrive.
export async function commandsChannel(guild) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /・comandi$/i.test(n));
  if (found) { updateSettings('commandsGuide', (v) => { v.channel = found.id; }); return { channel: found }; }
  const guida = findText(guild, (n) => /・guida$/i.test(n));
  const parent = guida?.parent ?? null;
  const source = guida ?? parent;
  const deny = P.SendMessages | P.AddReactions | P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
  const overwrites = source ? source.permissionOverwrites.cache.filter((o) => o.id !== guild.client.user.id)
    .map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
  const everyone = overwrites.find((o) => o.id === guild.id);
  if (everyone) { everyone.deny = BigInt(everyone.deny) | deny; everyone.allow = BigInt(everyone.allow) & ~deny; } else overwrites.push({ id: guild.id, type: OverwriteType.Role, deny });
  overwrites.push({ id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.EmbedLinks | P.AttachFiles | P.ReadMessageHistory });
  const channel = await guild.channels.create({
    name: '📋・comandi', type: ChannelType.GuildText, parent: parent?.id ?? null, permissionOverwrites: overwrites,
    topic: 'Tutti i comandi del bot che puoi usare: scrivi / in chat e scegli.', reason: 'Guida ai comandi',
  });
  if (guida && guida.parentId === channel.parentId) await channel.setPosition(guida.position + 1).catch(() => {});
  updateSettings('commandsGuide', (v) => { v.channel = channel.id; });
  return { channel, created: true };
}

export async function guidePayload(guild, { draw = true } = {}) {
  const cover = { logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Comandi', icon: 'doc', mascot: 'comandi', look: COVER_LOOK, colors: BLUE, lines: ['Tutto quello che puoi fare con il bot:', 'scrivi / in chat e scegli il comando'] };
  const list = pages();
  const images = await drawAll(draw, () => [verticalCover(cover), ...list.map((p) => verticalInfo(p))], list.length + 1);
  const names = images.map((_, k) => (k === 0 ? 'comandi.png' : `comandi-${k}.png`));
  const shop = findText(guild, (n) => /・shop$/i.test(n));
  const perks = findText(guild, (n) => /・perks$/i.test(n));
  const { guideLink } = await import('./colors.js');
  const back = await guideLink(guild);
  const buttons = [
    ...(shop ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, shop)).setLabel('Compra un grado').setEmoji('⭐')] : []),
    ...(perks ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, perks)).setLabel('Tutti i vantaggi').setEmoji('🧼')] : []),
    ...(back ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(back.url).setLabel('Torna alla guida').setEmoji(back.emoji ?? '🔙')] : []),
  ];
  const components = [
    ...names.map((n) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${n}`))),
    ...(buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : []),
  ];
  const { logo, ...stable } = cover;
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: images.map((b, k) => new AttachmentBuilder(b, { name: names[k] })),
    version: createHash('sha1').update(seasonTag()).update('v1' + JSON.stringify([stable, list, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishCommandsGuide(guild, { force = false } = {}) {
  const { channel, created } = await commandsChannel(guild);
  if (!channel) return { skipped: 'canale comandi non trovato' };
  const { version } = await guidePayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/comandi'))?.toString() ?? 'null');
  const id = meta?.channel === channel.id ? meta.message ?? cfg().messageId : null;
  // la guida è una sola: se ce n'è più di una copia, restano solo la prima
  const { message: old, removed } = await findPanel(channel, id, 'comandi.png');
  if (!force && old && meta?.version === version) {
    await backToTop('comandi', channel, [old.id]);
    return { skipped: removed ? `già aggiornata, tolte ${removed} copie in più` : 'già aggiornata', channel: channel.name };
  }
  const { version: _, ...payload } = await guidePayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('commandsGuide', (v) => { v.messageId = msg.id; });
  await saveFile('meta/comandi', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  await backToTop('comandi', channel, [msg.id]);
  return { published: true, channel: channel.name, created: Boolean(created), removed };
}
