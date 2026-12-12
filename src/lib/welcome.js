import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, PermissionFlagsBits,
} from 'discord.js';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { db } from './db.js';
import { getSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { e } from './theme.js';

const cfg = () => getSettings('welcome');
const assets = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets');
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;

export function welcomeChannel(guild) {
  const id = cfg().channel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, (n) => n.endsWith('・general'));
}

export function joinLogChannel(guild) {
  const id = cfg().logChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, 'join-leave');
}

// ─── Messaggio di benvenuto ───────────────────────────────────────────────
// Stesso formato dei webhook di Endless: banner, testo, striscia in fondo.

export function welcomeMessage(member) {
  const guild = member.guild;
  const guide = findText(guild, 'guida');
  const colors = findText(guild, 'colori');
  const perks = findText(guild, 'perks');
  const general = welcomeChannel(guild);

  const start = [
    guide && `・ Leggi la guida in ${guide}, trovi tutto quello che ti serve`,
    colors && `・ Scegli il tuo colore preferito in ${colors}`,
    general && `・ Presentati e fai amicizia in ${general}`,
  ].filter(Boolean);

  const banner = new EmbedBuilder().setColor(0x2b2d31).setImage('attachment://benvenuto.png');
  const text = new EmbedBuilder()
    .setColor(0x2b2d31)
    .setDescription([
      `# ${e.wel} **Benvenuto/a su Endless!**`,
      `${e.reply} Ciao ${member}, sei il/la nostro/a **${guild.memberCount}°** membro!`,
      '',
      `Il tuo viaggio tra le stelle inizia ora ${e.sparkle} qui troverai nuove persone, eventi, giochi e tanto altro.`,
      ...(start.length ? ['', `**__${e.guide} ・ INIZIA DA QUI__**`, ...start] : []),
      '',
      '━━━━━━━━━━━━━━━━━━━━━━━━',
      'Grazie e buona permanenza, l\'owner. 🤍',
    ].join('\n'))
    .setImage('attachment://footer.png');

  const buttons = [
    guide && new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Guida').setURL(channelUrl(guild, guide)).setEmoji({ id: '1205198900261289984', name: 'ES_Guida' }),
    colors && new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Colori').setURL(channelUrl(guild, colors)).setEmoji({ id: '1205276014410997840', name: 'ES_sparcle' }),
    perks && new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Perks').setURL(channelUrl(guild, perks)).setEmoji({ id: '1206685406087610452', name: 'ES_Stella' }),
  ].filter(Boolean);

  return {
    content: cfg().ping ? `${member}` : undefined,
    embeds: [banner, text],
    files: [
      new AttachmentBuilder(path.join(assets, 'benvenuto-banner.png'), { name: 'benvenuto.png' }),
      new AttachmentBuilder(path.join(assets, 'footer.png'), { name: 'footer.png' }),
    ],
    components: buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [],
    allowedMentions: { users: [member.id] },
  };
}

// ─── Inviti ───────────────────────────────────────────────────────────────
// Discord non dice chi ha invitato chi: confrontiamo gli usi degli inviti
// prima e dopo l'ingresso.

const inviteUses = new Map(); // code → { uses, inviterId }
let vanityUses = null;

export async function cacheInvites(guild) {
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageGuild)) return;
  const invites = await guild.invites.fetch().catch(() => null);
  if (invites) {
    inviteUses.clear();
    for (const inv of invites.values()) inviteUses.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviterId });
  }
  if (guild.vanityURLCode) vanityUses = (await guild.fetchVanityData().catch(() => null))?.uses ?? vanityUses;
}

export function rememberInvite(invite) {
  inviteUses.set(invite.code, { uses: invite.uses ?? 0, inviterId: invite.inviterId });
}
export const forgetInvite = (invite) => inviteUses.delete(invite.code);

async function findInviter(guild) {
  const before = new Map(inviteUses);
  const oldVanity = vanityUses;
  await cacheInvites(guild);
  for (const [code, now] of inviteUses) {
    if (now.uses > (before.get(code)?.uses ?? 0)) return { code, inviterId: now.inviterId };
  }
  // Inviti a uso singolo spariscono appena usati.
  for (const [code, old] of before) {
    if (!inviteUses.has(code)) return { code, inviterId: old.inviterId, guessed: true };
  }
  if (guild.vanityURLCode && vanityUses !== null && oldVanity !== null && vanityUses > oldVanity) return { code: guild.vanityURLCode, vanity: true };
  return null;
}

export const invitesText = (inviterId) => {
  const n = inviteCount(inviterId);
  return `**${n} ${n === 1 ? 'invito' : 'inviti'}**`;
};

export const inviteCount = (inviterId) =>
  db.prepare('SELECT COUNT(*) AS n FROM invites WHERE inviter_id = ? AND left_at IS NULL').get(inviterId).n;

// ─── Entrate e uscite ─────────────────────────────────────────────────────

const logEmbed = (color, lines) => new EmbedBuilder().setColor(color).setDescription(lines.join('\n')).setTimestamp();

export async function onJoin(member, { skipWelcome = false } = {}) {
  const guild = member.guild;
  const s = cfg();
  const source = await findInviter(guild).catch(() => null);
  db.prepare('INSERT INTO invites (user_id, inviter_id, code, joined_at) VALUES (?, ?, ?, ?)')
    .run(member.id, source?.inviterId ?? null, source?.code ?? null, Date.now());

  if (s.log) {
    const channel = joinLogChannel(guild);
    let from = 'non so chi l\'ha invitato/a';
    if (source?.vanity) from = `è entrato/a da **discord.gg/${source.code}**`;
    else if (source?.inviterId) from = `invitato/a da <@${source.inviterId}>, che ora ha ${invitesText(source.inviterId)}`;
    const lines = member.user.bot
      ? [`🤖 **Bot aggiunto** ・ ${member} \`${member.user.tag}\``]
      : [
        `✅ **Entrato/a** ・ ${member} \`${member.user.tag}\``,
        `${e.reply} ${from[0].toUpperCase()}${from.slice(1)}`,
        `${e.reply} Account creato ${ts(member.user.createdTimestamp)} ・ Membro n° **${guild.memberCount}**`,
      ];
    await channel?.send({ embeds: [logEmbed(0x21eb59, lines)], allowedMentions: { parse: [] } }).catch(() => {});
  }

  if (member.user.bot || skipWelcome || !s.enabled) return;

  const roles = s.autoRoles.map((id) => guild.roles.cache.get(id)).filter((r) => r?.editable);
  if (roles.length) await member.roles.add(roles, 'Ruoli automatici di benvenuto').catch(() => {});

  const msg = welcomeMessage(member);
  await welcomeChannel(guild)?.send(msg).catch((err) => console.error('Benvenuto non inviato:', err.message));
  if (s.dm) await member.send({ ...msg, content: undefined }).catch(() => {});
}

export async function onLeave(member) {
  const guild = member.guild;
  const row = db.prepare('SELECT rowid, inviter_id, joined_at FROM invites WHERE user_id = ? AND left_at IS NULL ORDER BY joined_at DESC LIMIT 1').get(member.id);
  if (row) db.prepare('UPDATE invites SET left_at = ? WHERE rowid = ?').run(Date.now(), row.rowid);
  if (!cfg().log || member.user?.bot) return;

  const since = member.joinedTimestamp ?? row?.joined_at;
  const lines = [`❌ **Uscito/a** ・ ${member.user ?? member.id} \`${member.user?.tag ?? member.id}\``];
  if (row?.inviter_id) lines.push(`${e.reply} Era stato/a invitato/a da <@${row.inviter_id}>, che ora ha ${invitesText(row.inviter_id)}`);
  if (since) lines.push(`${e.reply} Era qui da ${ts(since)}`);
  await joinLogChannel(guild)?.send({ embeds: [logEmbed(0xe4293e, lines)], allowedMentions: { parse: [] } }).catch(() => {});
}
