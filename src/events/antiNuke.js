import { AuditLogEvent, Events, PermissionFlagsBits, PermissionsBitField } from 'discord.js';
import { getSettings } from '../lib/settings.js';
import { isWhitelisted, quarantine, recordAction, sendLog } from '../lib/security.js';
import { changeRoles } from '../lib/roles.js';
import { e } from '../lib/theme.js';

// Azioni contate: tipo nel registro attività → chiave della soglia.
const COUNTED = {
  [AuditLogEvent.ChannelDelete]: 'channelDelete',
  [AuditLogEvent.ChannelCreate]: 'channelCreate',
  [AuditLogEvent.RoleDelete]: 'roleDelete',
  [AuditLogEvent.RoleCreate]: 'roleCreate',
  [AuditLogEvent.MemberBanAdd]: 'ban',
  [AuditLogEvent.MemberKick]: 'kick',
  [AuditLogEvent.WebhookCreate]: 'webhookCreate',
  [AuditLogEvent.EmojiDelete]: 'emojiDelete',
};

const LABEL = {
  channelDelete: 'canali eliminati', channelCreate: 'canali creati', roleDelete: 'ruoli eliminati',
  roleCreate: 'ruoli creati', ban: 'ban', kick: 'espulsioni', webhookCreate: 'webhook creati', emojiDelete: 'emoji eliminate',
};

// Permessi che, dati a un ruolo da chi non è in whitelist, vengono annullati.
const DANGEROUS = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.KickMembers,
];

const history = new Map(); // "utente:azione" → orari delle azioni
const punished = new Map(); // utente → ultimo intervento (evita doppioni)

async function punish(guild, executorId, reason, extra = []) {
  if (Date.now() - (punished.get(executorId) ?? 0) < 30_000) return;
  punished.set(executorId, Date.now());
  const member = await guild.members.fetch(executorId).catch(() => null);
  if (!member) return;
  try {
    if (member.user.bot && member.kickable) {
      await member.kick(`Anti-nuke: ${reason}`);
      await recordAction(guild, { type: 'antinuke', user: member.user, reason: `Bot espulso: ${reason}`, dm: false, extra });
    } else {
      await quarantine(member, `Anti-nuke: ${reason}`);
    }
  } catch {
    // Il ruolo del bot è sotto quello del colpevole: possiamo solo avvisare.
    await sendLog(guild, {
      type: 'antinuke', user: member.user, reason,
      extra: [...extra, `${e.attenzione} **Non riesco a fermarlo**: il suo ruolo è più alto del mio. <@${guild.ownerId}> intervieni!`],
    });
  }
}

export default {
  name: Events.GuildAuditLogEntryCreate,
  async execute(entry, guild) {
    const s = getSettings('security');
    if (!s.antinuke.enabled || !entry.executorId) return;
    await guild.members.fetch(entry.executorId).catch(() => null);
    if (isWhitelisted(guild, entry.executorId)) return;
    const by = `<@${entry.executorId}>`;

    // 1) Bot aggiunto da chi non è autorizzato → via il bot, quarantena a chi l'ha aggiunto.
    if (entry.action === AuditLogEvent.BotAdd && s.antinuke.blockBotAdd) {
      const bot = await guild.members.fetch(entry.targetId).catch(() => null);
      if (bot?.kickable) await bot.kick('Anti-nuke: bot aggiunto senza autorizzazione');
      return punish(guild, entry.executorId, 'ha aggiunto un bot senza autorizzazione', [`${e.reply} Bot: <@${entry.targetId}>`]);
    }

    // 2) Permessi pericolosi dati a un ruolo → annullati.
    if (entry.action === AuditLogEvent.RoleUpdate && s.antinuke.blockDangerousPerms) {
      const change = entry.changes.find((c) => c.key === 'permissions');
      if (!change) return;
      const before = new PermissionsBitField(BigInt(change.old ?? 0));
      const after = new PermissionsBitField(BigInt(change.new ?? 0));
      const added = DANGEROUS.filter((p) => after.has(p, false) && !before.has(p, false));
      if (!added.length) return;
      const role = guild.roles.cache.get(entry.targetId);
      if (role?.editable) await role.setPermissions(before, 'Anti-nuke: permessi pericolosi annullati').catch(() => {});
      const names = new PermissionsBitField(added).toArray().join(', ');
      if (added.includes(PermissionFlagsBits.Administrator)) {
        return punish(guild, entry.executorId, `ha dato Amministratore al ruolo ${role?.name ?? entry.targetId}`);
      }
      return sendLog(guild, { type: 'antinuke', user: { id: entry.executorId, toString: () => by }, reason: `Permessi annullati sul ruolo **${role?.name}**: ${names}` });
    }

    // 3) Ruolo con Amministratore assegnato a qualcuno → tolto.
    if (entry.action === AuditLogEvent.MemberRoleUpdate && s.antinuke.blockDangerousPerms) {
      const addedRoles = entry.changes.find((c) => c.key === '$add')?.new ?? [];
      const admin = addedRoles.map((r) => guild.roles.cache.get(r.id)).filter((r) => r?.permissions.has(PermissionFlagsBits.Administrator));
      if (!admin.length) return;
      const target = await guild.members.fetch(entry.targetId).catch(() => null);
      if (target) await changeRoles(target, { remove: admin }, 'Anti-nuke: ruolo amministratore non autorizzato').catch(() => {});
      return punish(guild, entry.executorId, `ha dato un ruolo amministratore a <@${entry.targetId}>`);
    }

    // 4) Troppe azioni distruttive in poco tempo.
    const kind = COUNTED[entry.action];
    if (!kind) return;
    const limit = s.antinuke.limits[kind];
    if (!limit) return;
    const key = `${entry.executorId}:${kind}`;
    const now = Date.now();
    const times = (history.get(key) ?? []).filter((t) => now - t < s.antinuke.windowSeconds * 1000);
    times.push(now);
    history.set(key, times);
    if (times.length >= limit) {
      history.delete(key);
      await punish(guild, entry.executorId, `${times.length} ${LABEL[kind]} in ${s.antinuke.windowSeconds} secondi`);
    }
  },
};
