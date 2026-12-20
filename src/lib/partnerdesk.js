// Canale "📨・invia-partner": i Partner Manager incollano la partnership di un
// server (la loro descrizione, con l'invito). Il bot fa da solo gli stessi
// controlli dei ticket (invito permanente, non già partner, niente NSFW, la
// descrizione porta al loro server, o a server che funzionano se è una catena), sceglie il ping dal numero di membri
// (sotto la soglia niente ping, sopra il ping partnership al posto di
// @everyone/@here) e la pubblica subito in ・partnership.
// Se qualcosa non va risponde con la scheda: si corregge con "Cambia descrizione".
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, OverwriteType, PermissionFlagsBits as P, SeparatorBuilder, SeparatorSpacingSize,
  TextDisplayBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK } from './cards.js';
import { findPanel } from './backtotop.js';
import { approve, inviteCodes, isManager, partnerChannel, partnerLog, pingRole, verificationPayload, verifyRequest } from './partners.js';
import { isTester } from './testmode.js';
import { e } from './theme.js';

const GREEN = ['#2fd5a0', '#159b74'];
const LAYOUT = 'v1';
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');

const managerRoles = (guild) => {
  const ids = getSettings('partners').managerRoles;
  return guild.roles.cache.filter((r) => !r.managed && (ids.length ? ids.includes(r.id) : /partner\s*manager/i.test(r.name)));
};

// Lo cerca, se no lo crea vicino al registro delle partnership: lo vedono solo i Partner Manager.
export async function deskChannel(guild) {
  const id = getSettings('partners').deskChannel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /・invia-partner$/i.test(n));
  if (found) { updateSettings('partners', (v) => { v.deskChannel = found.id; }); return { channel: found }; }
  const near = partnerLog(guild);
  const can = P.ViewChannel | P.SendMessages | P.ReadMessageHistory | P.EmbedLinks | P.AttachFiles | P.AddReactions;
  const overwrites = [
    { id: guild.id, type: OverwriteType.Role, deny: P.ViewChannel },
    ...managerRoles(guild).map((r) => ({ id: r.id, type: OverwriteType.Role, allow: can })),
    { id: guild.client.user.id, type: OverwriteType.Member, allow: can | P.ManageMessages },
  ];
  const channel = await guild.channels.create({
    name: '📨・invia-partner', type: ChannelType.GuildText, parent: near?.parentId ?? null, permissionOverwrites: overwrites,
    topic: 'Partner Manager: incollate qui la partnership del server, il bot controlla tutto e la pubblica in partnership.',
    reason: 'Invio partnership dei Partner Manager',
  });
  if (near && near.parentId === channel.parentId) await channel.setPosition(near.position + 1).catch(() => {});
  updateSettings('partners', (v) => { v.deskChannel = channel.id; });
  return { channel, created: true };
}

export async function deskPayload(guild) {
  const s = getSettings('partners');
  const cover = {
    kicker: '#Partner Manager', icon: 'link', mascot: 'partnership', look: COVER_LOOK, colors: GREEN,
    lines: ['Incolla la partnership del server:', 'il bot controlla e la pubblica'],
  };
  const info = {
    colors: GREEN, heading: 'COSA CONTROLLA IL BOT',
    facts: [
      { icon: 'link', title: 'Invito', text: 'Deve funzionare e non scadere mai.' },
      { icon: 'shield', title: 'Server', text: 'Non già partner e niente NSFW.' },
      { icon: 'doc', title: 'Descrizione', text: 'Anche catene: ogni invito deve andare.' },
      { icon: 'bell', title: 'Ping', text: `Da ${fmt(s.level2Members)} membri, se nel testo c'è @everyone.` },
      { icon: 'users', title: 'Referente', text: 'Taggalo: gli arrivano gli avvisi.' },
    ],
    steps: ['Incolla la descrizione', 'Il bot controlla', 'Esce in partnership'],
  };
  const [a, b] = await Promise.all([verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) }), verticalInfo(info)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [gallery('invia-partner.png'), gallery('invia-partner-info.png')];
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'invia-partner.png' }), new AttachmentBuilder(b, { name: 'invia-partner-info.png' })],
    version: createHash('sha1').update(LAYOUT + JSON.stringify([cover, info])).digest('hex'),
  };
}

export async function publishDesk(guild, { force = false } = {}) {
  const { channel, created } = await deskChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const { version, ...payload } = await deskPayload(guild);
  const meta = JSON.parse((await loadFile('meta/invia-partner'))?.toString() ?? 'null');
  const id = meta?.channel === channel.id ? meta.message : null;
  const { message: old } = await findPanel(channel, id, 'invia-partner.png');
  if (!force && old && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  if (!old) await msg.pin().catch(() => {});
  await saveFile('meta/invia-partner', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  return { published: true, channel: channel.name, created: Boolean(created) };
}

const card = (color, lines, buttons = []) => {
  const c = new ContainerBuilder().setAccentColor(color).addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')));
  if (buttons.length) c.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small)).addActionRowComponents(new ActionRowBuilder().addComponents(buttons));
  return { flags: MessageFlags.IsComponentsV2, components: [c], allowedMentions: { parse: [] } };
};

// Ogni messaggio nel canale: controllo e pubblicazione.
export async function handleDeskMessage(message) {
  if (!message.guild || message.author.bot || message.system || message.webhookId) return;
  const id = getSettings('partners').deskChannel;
  if (!id || message.channelId !== id) return;
  const guild = message.guild;
  const member = message.member ?? (await guild.members.fetch(message.author.id).catch(() => null));
  if (!isManager(member)) return void message.reply(card(0xf23f43, [`${e.croce} Qui possono mandare partnership solo i Partner Manager.`])).catch(() => {});
  const text = message.content.trim();
  // il primo utente taggato è il referente (riceve gli avvisi se l'invito si rompe), il tag non finisce nel post
  const repId = text.match(/<@!?(\d{15,21})>/)?.[1] ?? null;
  const description = text.replace(/<@!?\d{15,21}>/g, '').replace(/^\s+|\s+$/g, '');
  if (!inviteCodes(description).length) {
    return void message.reply(card(0xe2821b, [
      `${e.attenzione} Non trovo nessun invito \`discord.gg/...\` nel messaggio.`,
      '-# Incolla la descrizione completa del server, con il suo invito. Puoi taggare il referente nello stesso messaggio.',
    ])).catch(() => {});
  }
  await message.channel.sendTyping().catch(() => {});
  const { row, result, payload } = await verifyRequest(guild, { invite: description, description, repId, test: isTester(member) });
  const failed = async (res) => {
    await message.react('❌').catch(() => {});
    return message.reply(await verificationPayload(guild, row, res));
  };
  if (!result.pass) return failed(result).then(() => null);
  const res = await approve(guild, row, member, message.channel);
  if (res.failed) return failed(res.result).then(() => null);
  await message.react('✅').catch(() => {});
  const { info, level } = res.result;
  const ping = res.ping;
  const target = row.test ? message.channel : partnerChannel(guild);
  const notes = res.result.checks.filter((c) => !c.hard || c.text.startsWith('Catena di')).map((c) => `-# ${e.info} ${c.text}`);
  await message.reply(card(0x23a55a, [
    `## ${e.verificato} ${row.test ? '[PROVA] ' : ''}${info.name} · pubblicata`,
    `${e.attivita} **${fmt(info.members)}** membri · ${level === 2 ? e.corona : e.stella} **Livello ${level}**`,
    `${e.campanella} Ping: ${ping ? `${ping}` : level === 2 ? (pingRole(guild) ? 'nessuno (nella descrizione non c\'era)' : 'nessuno (ruolo ping partnership non trovato)') : `nessuno (sotto ${fmt(getSettings('partners').level2Members)} membri)`}`,
    `${e.partner} Uscita in ${target} da ${member}${repId ? ` · referente <@${repId}>` : ''}`,
    ...notes,
  ], [
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(res.url).setLabel('Vai al post').setEmoji('🔗'),
    new ButtonBuilder().setCustomId('partner:copy:0').setLabel('Copia la nostra descrizione').setStyle(ButtonStyle.Secondary).setEmoji(e.appunti),
  ]));
  return res;
}
