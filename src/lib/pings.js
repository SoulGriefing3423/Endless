// Canale "🔔・ping": ognuno sceglie quali ping ricevere (news, partnership, eventi, bump).
// I ruoli sono quelli già nel server ("📣・ping news", "🔖・ping patnership"…).
// Tutto a immagini; i pulsanti mettono o tolgono il ruolo. Si legge e basta.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags,
  OverwriteType, PermissionFlagsBits as P,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { findPanel, backToTop } from './backtotop.js';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { seasonTag } from './season.js';

const cfg = () => getSettings('pings');
const SKY = ['#7fd0ff', '#3498db'];

// I ping che si possono scegliere, nell'ordine dei pulsanti.
export const PINGS = [
  { key: 'news', re: /ping\s*news/i, emoji: '📣', label: 'News', icon: 'bell', colors: ['#6f7bff', '#4752e0'], text: 'Annunci e novità importanti del server' },
  { key: 'eventi', re: /ping\s*eventi/i, emoji: '📺', label: 'Eventi', icon: 'gift', colors: ['#ff8fb1', '#e0457b'], text: 'Quando parte un evento o un giveaway' },
  { key: 'partner', re: /ping\s*pa\w*ner\w*/i, emoji: '🔖', label: 'Partnership', icon: 'link', colors: ['#2fd5a0', '#159b74'], text: 'Le nuove partnership con altri server' },
  { key: 'bump', re: /ping\s*bump/i, emoji: '🎀', label: 'Bump', icon: 'clock', colors: ['#ffb547', '#e2821b'], text: 'Quando si può fare il bump del server' },
];

export function pingRole(guild, p) {
  const id = cfg().roles?.[p.key];
  return (id && guild.roles.cache.get(id)) || guild.roles.cache.find((r) => !r.managed && p.re.test(r.name)) || null;
}
export const availablePings = (guild) => PINGS.map((p) => ({ ...p, role: pingRole(guild, p) })).filter((p) => p.role);

// Lo cerca, se no lo crea subito sotto il canale dei colori: tutti lo vedono, nessuno ci scrive.
export async function pingsChannel(guild) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /・ping$/i.test(n));
  if (found) { updateSettings('pings', (v) => { v.channel = found.id; }); return { channel: found }; }
  const colori = guild.channels.cache.get(getSettings('colors').channel ?? '') ?? findText(guild, (n) => /・colori$/i.test(n)) ?? findText(guild, 'colori');
  const parent = colori?.parent ?? null;
  const source = colori ?? parent;
  const deny = P.SendMessages | P.AddReactions | P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
  const overwrites = source ? source.permissionOverwrites.cache.filter((o) => o.id !== guild.client.user.id)
    .map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield })) : [];
  const everyone = overwrites.find((o) => o.id === guild.id);
  if (everyone) { everyone.deny = BigInt(everyone.deny) | deny; everyone.allow = BigInt(everyone.allow) & ~deny; } else overwrites.push({ id: guild.id, type: OverwriteType.Role, deny });
  overwrites.push({ id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.EmbedLinks | P.AttachFiles | P.ReadMessageHistory });
  const channel = await guild.channels.create({
    name: '🔔・ping', type: ChannelType.GuildText, parent: parent?.id ?? null, permissionOverwrites: overwrites,
    topic: 'Scegli quali ping ricevere: premi un pulsante per attivarlo, ripremilo per toglierlo.', reason: 'Scelta dei ping',
  });
  if (colori && colori.parentId === channel.parentId) await channel.setPosition(colori.position + 1).catch(() => {});
  updateSettings('pings', (v) => { v.channel = channel.id; });
  return { channel, created: true };
}

export async function pingsPayload(guild, { draw = true } = {}) {
  const list = availablePings(guild);
  const cover = { kicker: '#Ping', icon: 'bell', mascot: 'telefono', look: COVER_LOOK, colors: SKY, lines: ['Scegli tu quali notifiche ricevere:', 'niente ping che non ti interessano'] };
  const info = {
    colors: SKY, heading: 'SCEGLI I TUOI PING',
    rows: list.map((p) => ({ icon: p.icon, colors: p.colors, title: p.label, text: p.text })),
    footer: 'Premi per attivarlo, ripremi per toglierlo',
  };
  const [a, b] = await drawAll(draw, () => [verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) }), verticalInfo(info)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const rows = [];
  if (list.length) rows.push(new ActionRowBuilder().addComponents(list.map((p) => new ButtonBuilder().setCustomId(`ping:t:${p.key}`).setLabel(p.label).setEmoji(p.emoji).setStyle(ButtonStyle.Secondary))));
  if (list.length) rows.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('ping:all').setLabel('Voglio tutti i ping').setEmoji('🔔').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('ping:none').setLabel('Togli tutti').setEmoji('🔕').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ping:me').setLabel('Quali ho?').setEmoji('👀').setStyle(ButtonStyle.Secondary),
  ));
  const components = [gallery('ping.png'), gallery('ping-info.png'), ...rows];
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'ping.png' }), new AttachmentBuilder(b, { name: 'ping-info.png' })],
    version: createHash('sha1').update(seasonTag()).update('v1' + JSON.stringify([cover, info, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishPings(guild, { force = false } = {}) {
  if (!availablePings(guild).length) return { skipped: 'nessun ruolo "ping" trovato' };
  const { channel, created } = await pingsChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const { version } = await pingsPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/ping'))?.toString() ?? 'null');
  const id = meta?.channel === channel.id ? meta.message : null;
  const { message: old } = await findPanel(channel, id, 'ping.png');
  if (!force && old && meta?.version === version) { await backToTop('ping', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await pingsPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  await saveFile('meta/ping', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  await backToTop('ping', channel, [msg.id]);
  return { published: true, channel: channel.name, created: Boolean(created) };
}

// Il riepilogo che vede solo chi ha premuto.
export function pingSummary(member) {
  const list = availablePings(member.guild);
  const on = list.filter((p) => member.roles.cache.has(p.role.id));
  return on.length ? `Ricevi: ${on.map((p) => `${p.emoji} **${p.label}**`).join(' · ')}` : 'Non ricevi nessun ping.';
}
