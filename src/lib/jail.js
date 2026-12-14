import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits, TextDisplayBuilder,
} from 'discord.js';
import { banCard, jailCover } from './cards.js';
import { getRule } from './rules.js';
import { get, all, run } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { recordAction } from './security.js';
import { e } from './theme.js';
import { config } from '../config.js';
import { findText } from './channels.js';

const cfg = () => getSettings('jail');
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;

// ─── Risorse ──────────────────────────────────────────────────────────────

export function jailRole(guild) {
  const id = cfg().role;
  if (id) return guild.roles.cache.get(id) ?? null;
  return guild.roles.cache.find((r) => r.name.toLowerCase().includes('bannato')) ?? null;
}

export function jailChannel(guild) {
  const id = cfg().channel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, 'bannato');
}

export function appealChannel(guild) {
  const id = cfg().appealChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, 'appelli') ?? findText(guild, 'staff-chat');
}

export const getJail = (userId) => get('SELECT * FROM jail WHERE user_id = ?', userId);
export const listJail = () => all('SELECT * FROM jail ORDER BY created_at DESC');

// ─── Testi ────────────────────────────────────────────────────────────────

export function durationText(row) {
  if (!row.expires_at) return '**Permanente**';
  return `${ts(row.expires_at, 'f')} ・ **${ts(row.expires_at)}**`;
}

// Scheda personale del ban (la vede solo il diretto interessato): un'immagine
// disegnata al momento con il tempo giusto, più una riga che Discord aggiorna da sola.
export async function jailCard(row, user, client) {
  const mod = await client.users.fetch(row.mod_id).catch(() => null);
  const png = await banCard({
    name: user.globalName ?? user.username,
    avatar: user.displayAvatarURL({ extension: 'png', size: 256 }),
    mod: mod?.globalName ?? mod?.username ?? 'lo staff',
    caseId: row.case_id,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    rule: getRule(row.rule ?? ''),
    reason: row.reason,
    appeal: row.appeal_status,
  });
  const when = row.expires_at ? `Esci ${ts(row.expires_at)} (${ts(row.expires_at, 'f')})` : 'Ban permanente: puoi solo fare appello';
  const appeal = {
    pending: 'Il tuo appello è in valutazione dallo staff.',
    rejected: `Appello rifiutato: puoi riprovare ${ts((row.appeal_at ?? 0) + cfg().appealCooldownHours * 3_600_000)}.`,
  }[row.appeal_status] ?? 'Pensi sia un errore? Premi «Fai appello» nel canale.';
  return {
    components: [
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://ban.png')),
      new TextDisplayBuilder().setContent(`### ${when}\n-# ${appeal}`),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('jail:refresh').setLabel('Aggiorna').setStyle(ButtonStyle.Secondary).setEmoji('🔄'),
      ),
    ],
    files: [new AttachmentBuilder(png, { name: 'ban.png' })],
    flags: MessageFlags.IsComponentsV2,
  };
}

// Pannello fisso nel canale prigione: copertina disegnata dal bot, pulsanti e
// link al regolamento. Il nome del file fa da "versione": se cambia, il
// pannello vecchio viene sostituito.
const PANEL_FILE = 'prigione-copertina-v2.png';

export async function jailPanel(guild) {
  const cover = await jailCover(guild.iconURL({ extension: 'png', size: 256 }));
  const buttons = [
    new ButtonBuilder().setCustomId('jail:info').setLabel('Il mio ban').setStyle(ButtonStyle.Primary).setEmoji('📋'),
    new ButtonBuilder().setCustomId('jail:appeal').setLabel('Fai appello').setStyle(ButtonStyle.Secondary).setEmoji('✉️'),
  ];
  // Chi è in prigione non vede la Guida Turistica: il regolamento si apre qui.
  buttons.push(new ButtonBuilder().setCustomId('rules:show').setLabel('Regolamento').setStyle(ButtonStyle.Secondary).setEmoji('📜'));
  return {
    components: [
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${PANEL_FILE}`)),
      new ActionRowBuilder().addComponents(...buttons),
    ],
    files: [new AttachmentBuilder(cover, { name: PANEL_FILE })],
    flags: MessageFlags.IsComponentsV2,
  };
}

const isCurrentPanel = (message) => message.attachments.some((a) => a.name === PANEL_FILE);

// ─── Azioni ───────────────────────────────────────────────────────────────

export async function jail(member, { reason, duration, mod, rule = null }) {
  const guild = member.guild;
  const role = jailRole(guild);
  if (!role) throw new Error('Non trovo il ruolo della prigione: crealo (es. "・bannato") o impostalo con /prigione configura.');
  if (!role.editable) throw new Error('Il ruolo della prigione è sopra quello del bot: sposta il bot più in alto.');

  // Se era già dentro teniamo i ruoli salvati la prima volta.
  const previous = await getJail(member.id);
  const removable = member.roles.cache.filter((r) => r.id !== guild.id && r.id !== role.id && !r.managed && r.editable);
  const saved = previous ? JSON.parse(previous.roles) : [...removable.keys()];
  await member.roles.set([...member.roles.cache.filter((r) => !removable.has(r.id)).keys(), role.id], `Prigione: ${reason}`);

  const now = Date.now();
  const expires = duration ? now + duration : null;
  const caseId = await recordAction(guild, {
    type: 'ban', user: member.user, mod, reason, duration, rule,
    extra: [`${e.reply} Fine: ${expires ? `${ts(expires, 'f')} (${ts(expires)})` : '**Permanente**'}`],
  });
  await run(`INSERT INTO jail (user_id, roles, reason, mod_id, case_id, created_at, expires_at, appeal_status, appeal_at, rule)
              VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)
              ON CONFLICT (user_id) DO UPDATE SET roles = excluded.roles, reason = excluded.reason, mod_id = excluded.mod_id,
                case_id = excluded.case_id, created_at = excluded.created_at, expires_at = excluded.expires_at, appeal_status = NULL, appeal_at = NULL,
                rule = excluded.rule`,
    member.id, JSON.stringify(saved), reason, mod?.id ?? guild.client.user.id, caseId, now, expires, rule?.code ?? null);

  // Ping in prigione, così si accorge subito di dove si trova (si cancella da solo).
  const channel = jailChannel(guild);
  if (channel) {
    const msg = await channel.send({ content: `${member} ${e.arrow} premi **Il mio ban** qui sotto per vedere motivo e timer.` }).catch(() => null);
    if (msg) setTimeout(() => msg.delete().catch(() => {}), 5 * 60_000);
  }
  return { caseId, expires };
}

export async function release(guild, userId, { mod = null, reason = 'Fine della pena' } = {}) {
  const row = await getJail(userId);
  if (!row) return false;
  await run('DELETE FROM jail WHERE user_id = ?', userId);
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return true; // non è nel server: al rientro sarà libero
  const role = jailRole(guild);
  const restore = JSON.parse(row.roles).filter((id) => guild.roles.cache.get(id)?.editable);
  const keep = member.roles.cache.filter((r) => r.id !== guild.id && r.id !== role?.id).map((r) => r.id);
  await member.roles.set([...new Set([...keep, ...restore])], reason).catch(() => {});
  await recordAction(guild, { type: 'unban', user: member.user, mod, reason });
  return true;
}

// Chi esce e rientra per "evadere" ritrova la prigione.
export async function reapplyOnJoin(member) {
  const row = await getJail(member.id);
  if (!row) return;
  if (row.expires_at && row.expires_at <= Date.now()) {
    await run('DELETE FROM jail WHERE user_id = ?', member.id);
    return;
  }
  const role = jailRole(member.guild);
  if (role) await member.roles.add(role, 'Rientrato durante la prigione').catch(() => {});
}

// Controlla ogni 30 secondi chi ha finito la pena.
export function startJailTimer(client) {
  setInterval(async () => {
    const guild = client.guilds.cache.get(config.guildId);
    if (!guild) return;
    const expired = await all('SELECT user_id FROM jail WHERE expires_at IS NOT NULL AND expires_at <= ?', Date.now());
    for (const { user_id } of expired) await release(guild, user_id, { reason: 'Tempo scaduto' }).catch(console.error);
  }, 30_000);
}

// ─── Configurazione dei permessi ──────────────────────────────────────────

// Chi ha il ruolo prigione non vede niente tranne il canale prigione.
export async function setupJail(guild) {
  const role = jailRole(guild);
  const channel = jailChannel(guild);
  if (!role || !channel) throw new Error('Servono il ruolo e il canale della prigione (es. "・bannato" e "🔨・bannato").');
  let changed = 0;
  // Canali che i bannati devono vedere oltre alla prigione (es. il vocale
  // "❌ Sei stato bannato/a"): quelli con "bannat" nel nome.
  const extra = (c) => c.id !== channel.id && c.type !== ChannelType.GuildCategory && /bannat/i.test(c.name);
  for (const c of guild.channels.cache.values()) {
    if (c.id === channel.id || c.isThread()) continue;
    if (extra(c)) {
      const ow = c.permissionOverwrites.cache.get(role.id);
      if (ow?.allow.has('ViewChannel') && ow.deny.has('Connect')) continue;
      // Si vede ma non si entra né si scrive.
      await c.permissionOverwrites.edit(role, { ViewChannel: true, Connect: false, SendMessages: false }, { reason: 'Configurazione prigione' }).catch(() => {});
      changed++;
      continue;
    }
    // Discord non propaga da solo i permessi della categoria: li mettiamo ovunque.
    if (c.permissionOverwrites.cache.get(role.id)?.deny.has('ViewChannel')) continue;
    await c.permissionOverwrites.edit(role, { ViewChannel: false }, { reason: 'Configurazione prigione' }).catch(() => {});
    changed++;
  }
  await channel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false }, { reason: 'Configurazione prigione' });
  await channel.permissionOverwrites.edit(role, { ViewChannel: true, ReadMessageHistory: true, SendMessages: false }, { reason: 'Configurazione prigione' });

  // Cosa vede davvero un bannato (senza contare gli altri suoi ruoli: il bot glieli toglie).
  const visible = guild.channels.cache
    .filter((c) => c.type !== ChannelType.GuildCategory && !c.isThread() && c.permissionsFor(role)?.has('ViewChannel'))
    .map((c) => c.name);

  // Pannello: lo aggiorniamo se c'è già, altrimenti lo pubblichiamo.
  const old = cfg().panelMessageId && (await channel.messages.fetch(cfg().panelMessageId).catch(() => null));
  let panel = old;
  if (!old || !isCurrentPanel(old)) {
    await old?.delete().catch(() => {});
    panel = await channel.send(await jailPanel(guild));
  }
  updateSettings('jail', (v) => { v.panelMessageId = panel.id; v.role = role.id; v.channel = channel.id; });
  return { changed, role, channel, visible };
}

// ─── Webhook degli appelli ────────────────────────────────────────────────

// Il webhook è creato dal bot: così i pulsanti dei suoi messaggi funzionano.
export async function appealWebhook(guild) {
  const channel = appealChannel(guild);
  if (!channel) throw new Error('Non trovo il canale degli appelli: impostalo con /prigione configura.');
  const hooks = await channel.fetchWebhooks();
  const mine = hooks.find((w) => w.owner?.id === guild.client.user.id && w.name === 'Endless | Appelli');
  return mine ?? channel.createWebhook({ name: 'Endless | Appelli', avatar: guild.iconURL({ extension: 'png', size: 256 }) });
}

export const canJudge = (member) =>
  member.permissions.has(PermissionFlagsBits.BanMembers) || member.permissions.has(PermissionFlagsBits.ModerateMembers);
