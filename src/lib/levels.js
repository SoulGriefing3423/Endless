// Livelli di Endless.
// - Chat: 15–25 XP a messaggio, al massimo uno al minuto (spammare non serve).
// - Vocale: 10 XP al minuto, solo con almeno un'altra persona e senza essere mutati.
// - I ruoli sono quelli già nel server ("🕹️level 5+", "🪄level 10+"…): si
//   tengono tutti quelli raggiunti, così i permessi dei livelli bassi restano.
// - Dal livello 5 si sbloccano i media (immagini, GIF, file, link).
import { AttachmentBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { levelUpCard } from './cards.js';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings } from './settings.js';
import { addStars, fmt } from './economy.js';
import { bumpQuiet } from './missions.js';
import { CHAT_FUEL, refuel, VOICE_FUEL } from './ships.js';
import { logChannel } from './security.js';
import { tag } from './banners.js';
import { e } from './theme.js';
import { weeklyBoost } from './weekly.js';
import { shopBoost } from './shop.js';
import { ensureMembers } from './roles.js';

const cfg = () => getSettings('levels');

// XP per passare dal livello L al successivo.
export const need = (level) => 5 * level * level + 50 * level + 100;
export function xpForLevel(level) {
  let xp = 0;
  for (let l = 0; l < level; l++) xp += need(l);
  return xp;
}
export function levelFromXp(xp) {
  let level = 0;
  let rest = xp;
  while (rest >= need(level)) { rest -= need(level); level++; }
  return { level, into: rest, need: need(level) };
}

// ─── Ruoli e premi ────────────────────────────────────────────────────────

export function levelRoles(guild) {
  return guild.roles.cache
    .map((role) => ({ role, level: Number(role.name.match(/level\s*(\d+)\s*\+/i)?.[1]) }))
    .filter((r) => Number.isFinite(r.level))
    .sort((a, b) => a.level - b.level);
}

// Cosa si sblocca a ogni ruolo (oltre al ruolo stesso).
export function rewardText(level) {
  if (level === cfg().mediaLevel) return 'puoi mandare **immagini, GIF, file e link**';
  if (level === 10) return 'giornaliero **+10%**';
  if (level === 50) return 'giornaliero **doppio**';
  return null;
}

export function nextReward(guild, level) {
  return levelRoles(guild).find((r) => r.level > level) ?? null;
}

// Dà i ruoli dei livelli raggiunti e toglie quelli non ancora raggiunti.
export async function syncLevelRoles(member, level) {
  const changes = [];
  for (const { role, level: at } of levelRoles(member.guild)) {
    if (!role.editable) continue;
    const has = member.roles.cache.has(role.id);
    if (at <= level && !has) { await member.roles.add(role, `Livello ${level}`).catch(() => {}); changes.push(`+${role.name}`); }
    if (at > level && has) { await member.roles.remove(role, `Livello ${level}`).catch(() => {}); changes.push(`-${role.name}`); }
  }
  return changes;
}

// ─── Esperienza ───────────────────────────────────────────────────────────

async function row(userId) {
  await run('INSERT INTO levels (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  return get('SELECT * FROM levels WHERE user_id = ?', userId);
}
export const getLevelRow = row;

// Aggiunge XP; se si sale di livello dà ruoli, stelle e avvisa.
// Tutto in una richiesta sola: chat e vocale nello stesso momento si sommano.
export async function addXp(member, amount, { channel = null, voiceMinutes = 0, messageAt = null } = {}) {
  const n = Math.round(amount), gain = Math.max(0, n);
  const r = await run(`INSERT INTO levels (user_id, xp, week_xp, voice_min, last_msg) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET
    xp = CASE WHEN levels.xp + ? < 0 THEN 0 ELSE levels.xp + ? END, week_xp = levels.week_xp + ?, voice_min = levels.voice_min + ?,
    last_msg = CASE WHEN excluded.last_msg > levels.last_msg THEN excluded.last_msg ELSE levels.last_msg END RETURNING xp, level`,
  member.id, gain, gain, voiceMinutes, messageAt ?? 0, n, n, gain, voiceMinutes);
  const xp = Number(r.xp), before = Number(r.level);
  const { level } = levelFromXp(xp);
  // Il cambio di livello lo segna una chiamata sola: ruoli, stelle e avviso arrivano una
  // volta. Se un'altra è arrivata prima si rilegge e si guarda se manca ancora qualcosa.
  for (let now = r, tries = 0; now && tries < 5; tries++) {
    const from = Number(now.level), to = levelFromXp(Number(now.xp)).level;
    if (from === to) break;
    if (await run('UPDATE levels SET level = ? WHERE user_id = ? AND level = ? RETURNING user_id', to, member.id, from)) {
      await onLevelChange(member, from, to, channel);
      break;
    }
    now = await get('SELECT xp, level FROM levels WHERE user_id = ?', member.id);
  }
  return { xp, level, before };
}

// Imposta l'XP esatto (modalità test e reset).
export async function setXp(member, xp, { channel = null, announce = true } = {}) {
  const before = await row(member.id);
  const { level } = levelFromXp(Math.max(0, xp));
  await run('UPDATE levels SET xp = ?, level = ? WHERE user_id = ?', Math.max(0, xp), level, member.id);
  if (level > before.level && announce) await onLevelChange(member, before.level, level, channel);
  else await syncLevelRoles(member, level);
  return { level, before: before.level };
}

async function onLevelChange(member, from, to, channel) {
  await syncLevelRoles(member, to);
  if (to <= from) return;
  let bonus = 0;
  for (let l = from + 1; l <= to; l++) bonus += l * getSettings('economy').levelUpBonus;
  await addStars(member.id, bonus);
  const target = announceChannel(member.guild) ?? channel;
  if (!target?.send) return;
  const img = await levelUpImage(member, from, to, bonus).catch((err) => { console.error('Livelli (scheda):', err.message); return null; });
  // il tag sopra (per la notifica) e sotto la scheda grande
  const payload = img ? { content: `${member}`, files: [new AttachmentBuilder(img, { name: 'livello.png' })] } : { content: `${member}`, embeds: [levelUpEmbed(member, from, to, bonus)] };
  await target.send({ ...payload, allowedMentions: { users: [member.id] } }).catch(() => {});
}

function announceChannel(guild) {
  const id = cfg().announceChannel;
  return id ? guild.channels.cache.get(id) ?? null : null;
}

// I nomi dei ruoli senza emoji (nella grafica non si vedrebbero).
const plainName = (name) => name.replace(/[^\p{L}\p{N}\s+.\-&]/gu, '').replace(/\s+/g, ' ').trim() || name;
const plainText = (text) => text.replace(/\*\*/g, '');

// La scheda grande quando si sale di livello.
export async function levelUpImage(member, from, to, bonus) {
  const unlocked = levelRoles(member.guild).filter((r) => r.level > from && r.level <= to).slice(-2);
  const next = nextReward(member.guild, to);
  return levelUpCard({
    name: member.displayName,
    avatar: member.displayAvatarURL({ extension: 'png', size: 512 }),
    level: to,
    bonus,
    unlocked: unlocked.map((r) => ({ name: plainName(r.role.name), text: rewardText(r.level) ? `Da ora ${plainText(rewardText(r.level))}` : null })),
    next: next ? { name: plainName(next.role.name), level: next.level } : null,
  });
}

// Messaggio di riserva, se la scheda non si riesce a disegnare.
export function levelUpEmbed(member, from, to, bonus) {
  const unlocked = levelRoles(member.guild).filter((r) => r.level > from && r.level <= to);
  const next = nextReward(member.guild, to);
  const lines = [
    `### ${e.trofeo} Livello ${to}!`,
    `${member} è salito/a al **livello ${to}**.`,
    '',
    `${e.moneta} **+${fmt(bonus)}** stelle`,
  ];
  for (const r of unlocked) {
    lines.push(`${e.regalo} Nuovo ruolo: ${r.role}`);
    const extra = rewardText(r.level);
    if (extra) lines.push(`${e.reply} Da ora ${extra}`);
  }
  if (next) lines.push('', `-# Prossimo premio: ${next.role.name} al livello ${next.level}`);
  return tag(new EmbedBuilder(), 'livelli').setColor(0xffb547).setThumbnail(member.displayAvatarURL({ size: 256 })).setDescription(lines.join('\n'));
}

export async function rankOf(userId) {
  const r = await row(userId);
  return Number((await get('SELECT COUNT(*) AS n FROM levels WHERE xp > ?', Number(r.xp))).n) + 1;
}
export const topLevels = (limit = 10) => all('SELECT user_id, xp, level FROM levels WHERE xp > 0 ORDER BY xp DESC LIMIT ?', limit);

// ─── Chat e vocale ────────────────────────────────────────────────────────

const lastXp = new Map();
const rand = (min, max) => Math.floor(min + Math.random() * (max - min + 1));

export async function onMessage(message) {
  const c = cfg();
  if (!c.enabled || !message.guild || message.author.bot || message.webhookId || message.system) return;
  if (c.ignoredChannels.includes(message.channelId) || /bannat/i.test(message.channel.name ?? '')) return;
  const now = Date.now();
  if (now - (lastXp.get(message.author.id) ?? 0) < c.cooldownSeconds * 1000) return;
  lastXp.set(message.author.id, now);
  const member = message.member ?? await message.guild.members.fetch(message.author.id).catch(() => null);
  if (!member) return;
  const [min, max] = getSettings('economy').perMessage;
  await addStars(member.id, rand(min, max));
  await refuel(member.id, CHAT_FUEL); // cristalli per l'astronave
  await addXp(member, Math.round(rand(c.xpMin, c.xpMax) * weeklyBoost(member) * shopBoost(member, 'xp')), { channel: message.channel, messageAt: now });
}

// Ogni minuto: XP a chi parla davvero in vocale con qualcuno.
export function startVoiceXp(client, guildId) {
  setInterval(async () => {
    const c = cfg();
    const guild = client.guilds.cache.get(guildId);
    if (!c.enabled || !guild) return;
    const byChannel = new Map();
    for (const vs of guild.voiceStates.cache.values()) {
      if (!vs.channelId || vs.channelId === guild.afkChannelId || !vs.member || vs.member.user.bot) continue;
      if (!byChannel.has(vs.channelId)) byChannel.set(vs.channelId, []);
      byChannel.get(vs.channelId).push(vs);
    }
    for (const states of byChannel.values()) {
      const active = states.filter((vs) => !vs.selfMute && !vs.selfDeaf && !vs.serverMute && !vs.serverDeaf);
      if (states.length < 2) continue; // da soli non conta
      for (const vs of active) {
        await addStars(vs.id, getSettings('economy').perVoiceMinute).catch(() => {});
        await addXp(vs.member, Math.round(c.voiceXp * weeklyBoost(vs.member) * shopBoost(vs.member, 'xp')), { channel: vs.channel, voiceMinutes: 1 }).catch(() => {});
        await bumpQuiet(vs.id, 'voice'); // missioni del giorno
        await refuel(vs.id, VOICE_FUEL); // cristalli per l'astronave
      }
    }
  }, 60_000).unref?.();
}

// ─── Una volta all'avvio ──────────────────────────────────────────────────

// Livelli da zero: la prima volta toglie a tutti i ruoli dei livelli vecchi
// (l'elenco di chi li aveva finisce nei log).
export async function resetOldLevels(guild) {
  if (await loadFile('meta/livelli-reset')) return null;
  await ensureMembers(guild);
  const removed = [];
  for (const { role } of levelRoles(guild)) {
    if (!role.editable) continue;
    for (const member of role.members.values()) {
      await member.roles.remove(role, 'Livelli ripartiti da zero').catch(() => {});
      removed.push(`${member.user.username}: ${role.name}`);
    }
  }
  await saveFile('meta/livelli-reset', Buffer.from(JSON.stringify({ at: Date.now(), removed })));
  if (removed.length) {
    await logChannel(guild)?.send({ embeds: [tag(new EmbedBuilder(), 'livelli').setColor(0xffb547)
      .setDescription(`${e.classifica} **Livelli ripartiti da zero**\nHo tolto ${removed.length} ruoli dei livelli vecchi. Elenco completo:\n\`\`\`\n${removed.join('\n').slice(0, 3800)}\n\`\`\``)] }).catch(() => {});
  }
  return removed.length;
}

// Media dal livello 5: dove un ruolo dei livelli può già mandare media (es.
// "level 50+"), lo può fare anche il ruolo del livello 5.
export async function setupMedia(guild) {
  const roles = levelRoles(guild);
  const media = roles.find((r) => r.level === cfg().mediaLevel)?.role;
  if (!media) return { skipped: `non trovo il ruolo "level ${cfg().mediaLevel}+"` };
  const levelIds = new Set(roles.map((r) => r.role.id));
  const MEDIA = PermissionFlagsBits.AttachFiles | PermissionFlagsBits.EmbedLinks;
  let changed = 0;
  for (const channel of guild.channels.cache.values()) {
    const ow = channel.permissionOverwrites?.cache;
    if (!ow) continue;
    const opened = ow.some((o) => levelIds.has(o.id) && o.id !== media.id && (o.allow.bitfield & MEDIA) === MEDIA);
    if (!opened) continue;
    const mine = ow.get(media.id);
    if (mine && (mine.allow.bitfield & MEDIA) === MEDIA) continue;
    await channel.permissionOverwrites.edit(media, { AttachFiles: true, EmbedLinks: true }, { reason: `Media dal livello ${cfg().mediaLevel}` })
      .then(() => changed++).catch(() => {});
  }
  return { role: media.name, changed };
}
