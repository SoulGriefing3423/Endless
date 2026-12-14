import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder, PermissionFlagsBits,
} from 'discord.js';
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

// Scheda personale del ban (la vede solo il diretto interessato).
export function jailCard(row, user) {
  const appeal = {
    pending: `${e.loading} Appello **in valutazione** dallo staff`,
    rejected: `❌ Appello **rifiutato** ・ puoi riprovare ${ts((row.appeal_at ?? 0) + cfg().appealCooldownHours * 3_600_000)}`,
  }[row.appeal_status] ?? `${e.transfer} Nessun appello inviato`;
  return new EmbedBuilder()
    .setColor(0xad1457)
    .setThumbnail(user.displayAvatarURL())
    .setDescription([
      `# ${e.hammer} **Il tuo ban**`,
      `${e.reply} Ecco perché sei qui e quando potrai tornare su Endless.`,
      '',
      `**__${e.rules} ・ MOTIVO__**`,
      `> ${row.reason ?? 'Nessun motivo indicato'}`,
      '',
      `**__${e.timer} ・ DURATA__**`,
      `${e.reply} Inizio: ${ts(row.created_at, 'f')}`,
      `${e.reply} Fine: ${durationText(row)}`,
      '',
      `**__${e.mod} ・ DETTAGLI__**`,
      `${e.reply} Staffer: <@${row.mod_id}>${row.case_id ? ` ・ Caso #${row.case_id}` : ''}`,
      `${e.reply} ${appeal}`,
    ].join('\n'));
}

// Pannello fisso nel canale prigione.
export function jailPanel() {
  const embed = new EmbedBuilder().setColor(0x2b2d31).setDescription([
    `# ${e.hammer} **Benvenuto/a in prigione**`,
    `${e.reply} Hai infranto il regolamento di Endless e per un po' resterai qui.`,
    '',
    `**__${e.rules} ・ COSA PUOI FARE__**`,
    `・ Premi **Il mio ban** per vedere motivo, durata e il timer`,
    `・ Pensi sia un errore? Premi **Fai appello** e lo staff valuterà il tuo caso`,
    '',
    `${e.timer} *Allo scadere del timer riavrai tutti i tuoi ruoli in automatico.*`,
    `${e.sparkle} *Uscire e rientrare dal server non serve: il ban ti segue.*`,
  ].join('\n'));
  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('jail:info').setLabel('Il mio ban').setStyle(ButtonStyle.Secondary).setEmoji({ id: '1205203177503461377', name: 'ES_Regole' }),
    new ButtonBuilder().setCustomId('jail:appeal').setLabel('Fai appello').setStyle(ButtonStyle.Primary).setEmoji({ id: '1205204438692667433', name: 'ES_Transfer' }),
  );
  return { embeds: [embed], components: [row] };
}

// ─── Azioni ───────────────────────────────────────────────────────────────

export async function jail(member, { reason, duration, mod }) {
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
    type: 'ban', user: member.user, mod, reason, duration,
    extra: [`${e.reply} Fine: ${expires ? `${ts(expires, 'f')} (${ts(expires)})` : '**Permanente**'}`],
  });
  await run(`INSERT INTO jail (user_id, roles, reason, mod_id, case_id, created_at, expires_at, appeal_status, appeal_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL)
              ON CONFLICT (user_id) DO UPDATE SET roles = excluded.roles, reason = excluded.reason, mod_id = excluded.mod_id,
                case_id = excluded.case_id, created_at = excluded.created_at, expires_at = excluded.expires_at, appeal_status = NULL, appeal_at = NULL`,
    member.id, JSON.stringify(saved), reason, mod?.id ?? guild.client.user.id, caseId, now, expires);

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
  const panel = old ? await old.edit(jailPanel()) : await channel.send(jailPanel());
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
