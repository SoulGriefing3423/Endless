// Vocali temporanee, come TempVoice: entri in "🔊・Crea una Max 2/3/4" e il
// bot crea una vocale tutta tua in "Temp vc", ti ci sposta e ci manda dentro
// un pannello (nome, limite, blocca, nascondi, permetti, caccia, trasferisci,
// rivendica). Quando esce l'ultimo la vocale si cancella da sola.
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, OverwriteType, PermissionFlagsBits as P, SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder,
} from 'discord.js';
import { all, get, run } from './db.js';
import { getSettings } from './settings.js';
import { bannerFile } from './banners.js';
import { e } from './theme.js';

const cfg = () => getSettings('tempVoice');
const rows = new Map(); // canale → { channel_id, owner_id, hub_id, panel_id }
const busy = new Set(); // utenti per cui stiamo già creando
const lastCreate = new Map();
const COOLDOWN = 10_000;

// ─── Canali "crea" e categoria ────────────────────────────────────────────

export function hubs(guild) {
  const ids = cfg().hubs;
  if (ids.length) return ids.map((id) => guild.channels.cache.get(id)).filter(Boolean);
  return [...guild.channels.cache.filter((c) => c.type === ChannelType.GuildVoice && /crea/i.test(c.name) && /joina|crea/i.test(c.parent?.name ?? '')).values()];
}
export const isHub = (channel) => Boolean(channel) && hubs(channel.guild).some((h) => h.id === channel.id);
export const hubLimit = (hub) => Number(hub.name.match(/max\s*(\d+)/i)?.[1] ?? 0) || hub.userLimit || 0;

export function tempCategory(guild, hub = null) {
  const id = cfg().category;
  return (id && guild.channels.cache.get(id))
    || guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /temp\s*vc/i.test(c.name))
    || hub?.parent || null;
}

export const tempRow = (channelId) => rows.get(channelId) ?? null;
export const isTemp = (channelId) => rows.has(channelId);

// ─── Stato della vocale (dai permessi) ────────────────────────────────────

const everyoneOw = (ch) => ch.permissionOverwrites.cache.get(ch.guild.id);
export const isLocked = (ch) => Boolean(everyoneOw(ch)?.deny.has(P.Connect));
export const isHidden = (ch) => Boolean(everyoneOw(ch)?.deny.has(P.ViewChannel));

const OWNER_KEYS = ['ViewChannel', 'Connect', 'Speak', 'Stream', 'UseVAD', 'PrioritySpeaker', 'SendMessages'];
const OWNER_ALLOW = OWNER_KEYS.map((k) => P[k]);

function overwrites(guild, owner, prefs) {
  const list = [
    { id: guild.id, type: OverwriteType.Role, allow: [...(prefs?.hidden ? [] : [P.ViewChannel]), ...(prefs?.locked ? [] : [P.Connect])], deny: [...(prefs?.hidden ? [P.ViewChannel] : []), ...(prefs?.locked ? [P.Connect] : [])] },
    { id: owner.id, type: OverwriteType.Member, allow: OWNER_ALLOW },
    { id: guild.client.user.id, type: OverwriteType.Member, allow: [P.ViewChannel, P.Connect, P.Speak, P.ManageChannels, P.MoveMembers, P.SendMessages, P.EmbedLinks, P.AttachFiles, P.ManageRoles] },
  ];
  // chi è in quarantena o in prigione non vede le vocali temporanee
  const jail = getSettings('jail').role;
  for (const r of guild.roles.cache.filter((r) => /quarantine|quarantena/i.test(r.name) || r.id === jail || /・bannato$/i.test(r.name)).values()) {
    list.push({ id: r.id, type: OverwriteType.Role, deny: [P.ViewChannel, P.Connect, P.SendMessages] });
  }
  return list;
}

const cleanName = (s) => s.replace(/[@#`*_~|<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 90);
export const defaultName = (member) => `🔊・${cleanName(member.displayName) || 'vocale'}`;

// ─── Database ─────────────────────────────────────────────────────────────

const prefsOf = (userId) => get('SELECT * FROM voice_prefs WHERE user_id = ?', userId);
export async function savePrefs(userId, patch) {
  await run('INSERT INTO voice_prefs (user_id) VALUES (?) ON CONFLICT (user_id) DO NOTHING', userId);
  for (const [k, v] of Object.entries(patch)) if (['name', 'locked', 'hidden'].includes(k)) await run(`UPDATE voice_prefs SET ${k} = ? WHERE user_id = ?`, v, userId);
}

async function remember(row) {
  rows.set(row.channel_id, row);
  await run('INSERT INTO temp_voice (channel_id, owner_id, hub_id, panel_id, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (channel_id) DO UPDATE SET owner_id = ?, panel_id = ?',
    row.channel_id, row.owner_id, row.hub_id, row.panel_id ?? null, Date.now(), row.owner_id, row.panel_id ?? null);
}
// Elimina la vocale e la dimentica, ma solo se è sparita davvero: sennò ci si riprova dopo.
async function drop(channel, why) {
  const gone = await channel.delete(why).then(() => true, (err) => err.code === 10003);
  if (gone) await forget(channel.id);
  else console.error(`Vocale temporanea ${channel.id} non eliminata`);
  return gone;
}
async function forget(channelId) {
  rows.delete(channelId);
  await run('DELETE FROM temp_voice WHERE channel_id = ?', channelId);
}

export async function setOwner(channel, userId) {
  const row = rows.get(channel.id);
  if (!row) return;
  const old = row.owner_id;
  row.owner_id = userId;
  await remember(row);
  if (old !== userId) await channel.permissionOverwrites.delete(old, 'Vocale passata a un altro').catch(() => {});
  await channel.permissionOverwrites.edit(userId, Object.fromEntries(OWNER_KEYS.map((k) => [k, true])), { reason: 'Nuovo proprietario della vocale' });
  await refreshPanel(channel);
}

// ─── Il pannello dentro la vocale ─────────────────────────────────────────

export function panelPayload(channel, ownerId) {
  const locked = isLocked(channel); const hidden = isHidden(channel);
  const limit = channel.userLimit ? `${channel.userLimit} ${channel.userLimit === 1 ? 'persona' : 'persone'}` : 'nessuno';
  const btn = (id, label, emoji, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`vc:${id}:${channel.id}`).setLabel(label).setEmoji(emoji).setStyle(style);
  const box = new ContainerBuilder().setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([
      `## ${e.microfono} La tua vocale`,
      `Proprietario: <@${ownerId}>`,
      `${locked ? '🔒 **Bloccata**: entra solo chi permetti tu' : '🔓 **Aperta** a tutti'} · ${hidden ? '🙈 **Nascosta**' : '👁️ **Visibile**'} · limite: **${limit}**`,
      '-# Usa i pulsanti qui sotto. Quando esce l\'ultimo la vocale si cancella da sola.',
    ].join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        btn('name', 'Nome', '✏️'), btn('limit', 'Limite', '👥'),
        btn('lock', locked ? 'Sblocca' : 'Blocca', locked ? '🔓' : '🔒'), btn('hide', hidden ? 'Mostra' : 'Nascondi', hidden ? '👁️' : '🙈'),
      ),
      new ActionRowBuilder().addComponents(
        btn('permit', 'Permetti', '✅'), btn('kick', 'Caccia', '👢'), btn('transfer', 'Passa', '👑'), btn('claim', 'Rivendica', '🙋', ButtonStyle.Primary),
      ),
    )
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://banner-vocale.png')));
  return { flags: MessageFlags.IsComponentsV2, components: [box], files: [bannerFile('vocale')], allowedMentions: { parse: [] } };
}

export async function refreshPanel(channel) {
  const row = rows.get(channel.id);
  if (!row) return;
  const payload = panelPayload(channel, row.owner_id);
  const old = row.panel_id && await channel.messages?.fetch(row.panel_id).catch(() => null);
  if (old) return old.edit({ ...payload, attachments: [] }).catch(() => {});
  const msg = await channel.send(payload).catch(() => null);
  if (msg) { row.panel_id = msg.id; await remember(row); }
}

// ─── Entrare e uscire ─────────────────────────────────────────────────────

async function createFor(member, hub) {
  const guild = member.guild;
  if (busy.has(member.id)) return null;
  // ha già una vocale sua: ci torna
  const mine = [...rows.values()].find((r) => r.owner_id === member.id && guild.channels.cache.has(r.channel_id));
  if (mine) { await member.voice.setChannel(mine.channel_id).catch(() => {}); return { moved: mine.channel_id }; }
  if (Date.now() - (lastCreate.get(member.id) ?? 0) < COOLDOWN) { await member.voice.disconnect('Troppe vocali di fila').catch(() => {}); return { cooldown: true }; }
  busy.add(member.id);
  try {
    lastCreate.set(member.id, Date.now());
    const prefs = await prefsOf(member.id);
    const parent = tempCategory(guild, hub);
    const channel = await guild.channels.create({
      name: prefs?.name || defaultName(member), type: ChannelType.GuildVoice, parent: parent?.id ?? null,
      userLimit: hubLimit(hub), bitrate: hub.bitrate, permissionOverwrites: overwrites(guild, member, prefs), reason: `Vocale temporanea di ${member.user.username}`,
    });
    await remember({ channel_id: channel.id, owner_id: member.id, hub_id: hub.id, panel_id: null });
    const moved = await member.voice.setChannel(channel, 'Vocale temporanea').then(() => true).catch(() => false);
    if (!moved || !channel.members.size) { await drop(channel, 'Il proprietario è uscito subito'); return { gone: true }; }
    await refreshPanel(channel);
    return { created: channel };
  } finally { busy.delete(member.id); }
}

async function cleanup(channel) {
  if (!channel || !rows.has(channel.id)) return;
  if (channel.members.filter((m) => !m.user.bot).size) return;
  await drop(channel, 'Vocale temporanea vuota');
}

export async function onVoiceUpdate(oldState, newState) {
  if (!cfg().enabled) return;
  const member = newState.member ?? oldState.member;
  if (!member || member.user.bot) return;
  const toHub = Boolean(newState.channelId) && newState.channelId !== oldState.channelId && isHub(newState.channel);
  if (oldState.channelId && oldState.channelId !== newState.channelId && rows.has(oldState.channelId)) {
    const ch = oldState.channel ?? oldState.guild.channels.cache.get(oldState.channelId);
    await cleanup(ch);
    const row = rows.get(oldState.channelId);
    // se è passato da un canale "crea" lo rimandiamo subito qui: niente avviso
    if (ch && row && row.owner_id === member.id && !toHub) {
      await ch.send({ content: `${e.info} <@${member.id}> è uscito: chi è rimasto può premere **Rivendica** per diventare il proprietario.`, allowedMentions: { parse: [] } }).catch(() => {});
    }
  }
  if (toHub) return createFor(member, newState.channel);
}

// All'avvio: vocali rimaste vuote mentre il bot era spento e chi aspetta nei canali "crea".
export async function startTempVoice(guild) {
  for (const r of await all('SELECT * FROM temp_voice')) {
    const ch = guild.channels.cache.get(r.channel_id);
    if (!ch) { await forget(r.channel_id); continue; }
    rows.set(r.channel_id, r);
    await cleanup(ch);
  }
  let created = 0;
  for (const hub of hubs(guild)) for (const m of hub.members.values()) if (!m.user.bot && (await createFor(m, hub))?.created) created++;
  return { hubs: hubs(guild).length, active: rows.size, created };
}
