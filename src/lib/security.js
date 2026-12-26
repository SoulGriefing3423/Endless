import { ChannelType, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { tag } from './banners.js';
import { get, all, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { e, theme } from './theme.js';

const sec = () => getSettings('security');

// ─── Risorse del server ───────────────────────────────────────────────────

export function logChannel(guild) {
  const id = sec().logChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return guild.channels.cache.find((c) => c.type === ChannelType.GuildText && c.name.includes('modlogs')) ?? null;
}

export function quarantineRole(guild) {
  const id = sec().quarantineRole;
  if (id) return guild.roles.cache.get(id) ?? null;
  return guild.roles.cache.find((r) => r.name.toLowerCase().includes('quarantine')) ?? null;
}

// ─── Whitelist e gerarchia ────────────────────────────────────────────────

export function isWhitelisted(guild, userId) {
  const s = sec();
  if (userId === guild.ownerId || userId === guild.client.user.id) return true;
  if (s.whitelistUsers.includes(userId)) return true;
  const member = guild.members.cache.get(userId);
  if (!member) return false;
  if (s.ignoreBots && member.user.bot) return true;
  return member.roles.cache.some((r) => s.whitelistRoles.includes(r.id));
}

// Uno staffer può agire solo su chi sta sotto di lui, e il bot solo su chi sta sotto il bot.
export function checkHierarchy(guild, actor, target) {
  if (!target) return null;
  if (target.id === guild.ownerId) return 'Non puoi agire sul proprietario del server.';
  if (target.id === actor.id) return 'Non puoi farlo su te stesso.';
  if (actor.id !== guild.ownerId && target.roles.highest.position >= actor.roles.highest.position) {
    return 'Questo utente ha un ruolo uguale o più alto del tuo.';
  }
  if (target.roles.highest.position >= guild.members.me.roles.highest.position) {
    return 'Il ruolo del bot è sotto quello di questo utente: spostalo più in alto in Impostazioni server → Ruoli.';
  }
  return null;
}

// ─── Casi e log ───────────────────────────────────────────────────────────

export async function addCase(type, userId, modId, reason = null, duration = null, rule = null) {
  const row = await run('INSERT INTO cases (type, user_id, mod_id, reason, duration, created_at, rule) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id',
    type, userId, modId, reason, duration, Date.now(), rule);
  return Number(row.id);
}

const TYPE = {
  ban: { label: 'Utente bannato', emoji: 'ban', color: 0xe4293e, banner: 'ban' },
  unban: { label: 'Ban rimosso', emoji: 'spunta', color: 0x21eb59, banner: 'revoca' },
  kick: { label: 'Utente espulso', emoji: 'croce', color: 0xf98d1f, banner: 'kick' },
  timeout: { label: 'Utente mutato', emoji: 'mute', color: 0xf9c23c, banner: 'mute' },
  untimeout: { label: 'Mute rimosso', emoji: 'audio', color: 0x21eb59, banner: 'revoca' },
  warn: { label: 'Avvertimento', emoji: 'attenzione', color: 0xf9c23c, banner: 'warn' },
  quarantine: { label: 'Utente in quarantena', emoji: 'lucchetto', color: 0xf92f60, banner: 'allarme' },
  unquarantine: { label: 'Quarantena rimossa', emoji: 'verificato', color: 0x21eb59, banner: 'revoca' },
  lockdown: { label: 'Server in lockdown', emoji: 'lucchetto', color: 0xe4293e, banner: 'allarme' },
  unlock: { label: 'Lockdown terminato', emoji: 'spunta', color: 0x21eb59, banner: 'sicurezza' },
  antinuke: { label: 'Anti-nuke', emoji: 'fulmine', color: 0xe4293e, banner: 'allarme' },
  antiraid: { label: 'Anti-raid', emoji: 'scudo', color: 0xe4293e, banner: 'allarme' },
  antispam: { label: 'Anti-spam', emoji: 'fiamma', color: 0xf9c23c, banner: 'sicurezza' },
  slowmode: { label: 'Slowmode', emoji: 'timer', color: theme.colors.primary, banner: 'sicurezza' },
  chatlock: { label: 'Canale bloccato', emoji: 'lucchetto', color: 0xf98d1f, banner: 'sicurezza' },
  chatunlock: { label: 'Canale riaperto', emoji: 'spunta', color: 0x21eb59, banner: 'sicurezza' },
  clear: { label: 'Messaggi eliminati', emoji: 'archivio', color: theme.colors.primary, banner: 'pulizia' },
  gift: { label: 'Regalo di Natale finito', emoji: 'regalo', color: 0xd91f3c, banner: 'stelle' },
  event: { label: 'Evento finito', emoji: 'calendario', color: 0xe0457b, banner: 'log' },
  alert: { label: 'Avviso in privato', emoji: 'campanella', color: 0x5865f2, banner: 'log' },
  club: { label: 'Club eliminato', emoji: 'lucchetto', color: 0x7b4dff, banner: 'sicurezza' },
  info: { label: 'Sicurezza', emoji: 'info', color: theme.colors.primary, banner: 'sicurezza' },
};

const fmtDuration = (ms) => {
  if (!ms) return null;
  const m = Math.round(ms / 60000);
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} g`;
};

/**
 * Embed nello stile Endless:
 *   <ES_Verified> **Titolo**
 *   <ES_Mod> Staffer: @mod
 *   <ES_sparcle> Utente: @utente
 *   <ES_reply> Motivo: …
 */
export function caseEmbed({ type, user, mod, reason, duration, caseId, rule, extra = [] }) {
  const t = TYPE[type] ?? TYPE.info;
  const lines = [`${e[t.emoji]} **${t.label}**`, ''];
  if (user) lines.push(`${e.stella} Utente: ${user} \`${user.id ?? user}\``);
  if (mod) lines.push(`${e.scudo} Staffer: ${mod}`);
  if (rule) lines.push(`${e.regole} Regola: **${rule.code} · ${rule.title}**`);
  if (duration) lines.push(`${e.timer} Durata: **${fmtDuration(duration)}**`);
  if (reason) lines.push(`${e.reply} Motivo: ${reason}`);
  lines.push(...extra);
  return tag(new EmbedBuilder(), t.banner)
    .setColor(t.color)
    .setDescription(lines.join('\n'))
    .setFooter({ text: caseId ? `Endless ・ Caso #${caseId}` : 'Endless ・ Sicurezza' })
    .setTimestamp();
}

export async function sendLog(guild, payload) {
  const channel = logChannel(guild);
  if (!channel) return;
  const embeds = payload.embeds ?? [caseEmbed(payload)];
  await channel.send({ embeds, allowedMentions: { parse: [] } }).catch(() => {});
}

// Registra il caso, avvisa l'utente in privato (se possibile) e scrive nei log.
export async function recordAction(guild, { type, user, mod, reason, duration, dm = true, extra, rule = null }) {
  const caseId = await addCase(type, user.id, mod?.id ?? guild.client.user.id, reason, duration, rule?.code ?? null);
  if (dm && user.send) {
    const t = TYPE[type] ?? TYPE.info;
    const lines = [`${e[t.emoji]} **${t.label}** su **${guild.name}**`];
    if (rule) lines.push(`${e.regole} Regola infranta: **${rule.code} · ${rule.title}**`);
    if (duration) lines.push(`${e.timer} Durata: **${fmtDuration(duration)}**`);
    if (reason) lines.push(`${e.reply} Motivo: ${reason}`);
    await user.send({ embeds: [tag(new EmbedBuilder(), t.banner).setColor(t.color).setDescription(lines.join('\n'))] }).catch(() => {});
  }
  await sendLog(guild, { type, user, mod: mod ?? guild.client.user, reason, duration, caseId, extra, rule });
  return caseId;
}

// ─── Quarantena ───────────────────────────────────────────────────────────

export async function quarantine(member, reason, mod = null) {
  const guild = member.guild;
  const role = quarantineRole(guild);
  if (!role) throw new Error('Ruolo quarantena non trovato: crealo o impostalo con /sicurezza ruolo-quarantena.');
  const removable = member.roles.cache.filter((r) => r.id !== guild.id && !r.managed && r.editable && r.id !== role.id);
  // se c'era già, i ruoli salvati la prima volta restano da restituire
  const before = await get('SELECT roles FROM quarantine WHERE user_id = ?', member.id);
  await run('INSERT INTO quarantine (user_id, roles, reason, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET roles = excluded.roles, reason = excluded.reason, created_at = excluded.created_at',
    member.id, JSON.stringify([...new Set([...(before ? JSON.parse(before.roles) : []), ...removable.keys()])]), reason, Date.now());
  await member.roles.set([...member.roles.cache.filter((r) => !removable.has(r.id)).keys(), role.id], reason);
  return recordAction(guild, { type: 'quarantine', user: member.user, mod, reason });
}

export async function unquarantine(member, mod = null, reason = null) {
  const guild = member.guild;
  const row = await get('SELECT roles FROM quarantine WHERE user_id = ?', member.id);
  const role = quarantineRole(guild);
  const restore = row ? JSON.parse(row.roles).filter((id) => guild.roles.cache.get(id)?.editable) : [];
  const keep = member.roles.cache.filter((r) => r.id !== guild.id && r.id !== role?.id).map((r) => r.id);
  // chi era finito in quarantena appena entrato non aveva ancora i ruoli base
  const { baseRoles } = await import('./joinroles.js');
  const base = getSettings('joinRoles').enabled ? baseRoles(guild).filter((r) => r.editable).map((r) => r.id) : [];
  await member.roles.set([...new Set([...keep, ...restore, ...base])], reason ?? 'Fine quarantena');
  await run('DELETE FROM quarantine WHERE user_id = ?', member.id);
  return recordAction(guild, { type: 'unquarantine', user: member.user, mod, reason, dm: false });
}

// ─── Lockdown ─────────────────────────────────────────────────────────────

// L'ora in cui finisce sta nel database: se il bot si riavvia nel mezzo, il
// server si riapre lo stesso (resumeLockdown all'avvio).
let unlockTimer = null;
const UNTIL = 'meta/lockdown';
const lockState = async () => JSON.parse((await loadFile(UNTIL))?.toString() ?? '{}');
function unlockAt(guild, until) {
  clearTimeout(unlockTimer);
  unlockTimer = setTimeout(() => unlock(guild, 'Fine lockdown automatico').catch((err) => {
    console.error('Fine lockdown:', err.message);
    unlockAt(guild, Date.now() + 60_000); // si riprova tra un minuto
  }), Math.max(0, until - Date.now()));
}
export async function resumeLockdown(guild) {
  const { until } = await lockState();
  if (!until || !(await isLocked())) return false;
  unlockAt(guild, until);
  return true;
}

export const lockedChannels = async () => Number((await get('SELECT COUNT(*) AS n FROM lockdown')).n);
// Dopo uno sblocco può restare qualche canale non riaperto: non conta come lockdown
// in corso, sennò la difesa dai raid non potrebbe più bloccare il server.
export const isLocked = async () => (await lockedChannels()) > 0 && (await lockState()).active !== false;

export async function lockdown(guild, reason, mod = null, minutes = null) {
  if (await isLocked()) return 0;
  const everyone = guild.roles.everyone;
  let count = 0;
  for (const channel of guild.channels.cache.values()) {
    if (![ChannelType.GuildText, ChannelType.GuildForum, ChannelType.GuildAnnouncement].includes(channel.type)) continue;
    if (!channel.permissionsFor(everyone).has(PermissionFlagsBits.SendMessages)) continue;
    const ow = channel.permissionOverwrites.cache.get(everyone.id);
    const previous = ow?.allow.has(PermissionFlagsBits.SendMessages) ? 'allow' : ow?.deny.has(PermissionFlagsBits.SendMessages) ? 'deny' : 'none';
    await run('INSERT INTO lockdown (channel_id, previous) VALUES (?, ?) ON CONFLICT (channel_id) DO NOTHING', channel.id, previous);
    const done = await channel.permissionOverwrites.edit(everyone, { SendMessages: false }, { reason }).then(() => true, () => false);
    if (done) count++;
    else await run('DELETE FROM lockdown WHERE channel_id = ?', channel.id); // non bloccato: niente da riaprire dopo
  }
  // prima l'ora di fine, poi il resto: anche se il registro non va, il server si riapre
  await saveFile(UNTIL, Buffer.from(JSON.stringify({ active: true, until: minutes ? Date.now() + minutes * 60_000 : null })));
  if (minutes) unlockAt(guild, Date.now() + minutes * 60_000);
  await recordAction(guild, {
    type: 'lockdown', user: guild.client.user, mod, reason, dm: false,
    extra: [`${e.lucchetto} Canali bloccati: **${count}**`, minutes ? `${e.timer} Si sblocca da solo tra **${minutes} min**` : ''].filter(Boolean),
  });
  return count;
}

export async function unlock(guild, reason, mod = null) {
  clearTimeout(unlockTimer);
  const rows = await all('SELECT channel_id, previous FROM lockdown');
  const everyone = guild.roles.everyone;
  let count = 0;
  const stuck = [];
  for (const { channel_id, previous } of rows) {
    const channel = guild.channels.cache.get(channel_id);
    const value = previous === 'allow' ? true : previous === 'deny' ? false : null;
    const done = !channel || await channel.permissionOverwrites.edit(everyone, { SendMessages: value }, { reason }).then(() => true, (err) => err.code === 10003);
    // un canale che non si è riaperto resta segnato: con un altro sblocco ci si riprova
    if (done) { count++; await run('DELETE FROM lockdown WHERE channel_id = ?', channel_id); } else stuck.push(channel);
  }
  await saveFile(UNTIL, Buffer.from('{"active":false}'));
  await recordAction(guild, { type: 'unlock', user: guild.client.user, mod, reason, dm: false, extra: [`${e.spunta} Canali sbloccati: **${count}**`,
    ...(stuck.length ? [`${e.attenzione} Non riaperti (riprova con /lockdown disattiva): ${stuck.slice(0, 10).join(' ')}`] : [])] });
  return count;
}
