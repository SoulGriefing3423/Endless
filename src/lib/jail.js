import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType,
  MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits,
} from 'discord.js';
import { banCard, drawAll, verticalCover, verticalInfo } from './cards.js';
import { getRule } from './rules.js';
import { createHash } from 'node:crypto';
import { get, all, run, loadFile, saveFile } from './db.js';
import { memberOrGone } from './roles.js';
import { getSettings, updateSettings } from './settings.js';
import { recordAction } from './security.js';
import { e } from './theme.js';
import { config } from '../config.js';
import { findText } from './channels.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';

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
  // solo la scheda grande e i pulsanti: motivo, timer e appello sono dentro l'immagine
  const buttons = [new ButtonBuilder().setCustomId('jail:refresh').setLabel('Aggiorna').setStyle(ButtonStyle.Secondary).setEmoji('🔄')];
  if (!row.appeal_status) buttons.push(new ButtonBuilder().setCustomId('jail:appeal').setLabel('Fai appello').setStyle(ButtonStyle.Primary).setEmoji('✉️'));
  return {
    components: [
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://ban.png')),
      new ActionRowBuilder().addComponents(...buttons),
    ],
    files: [new AttachmentBuilder(png, { name: 'ban.png' })],
    flags: MessageFlags.IsComponentsV2,
  };
}

// Pannello fisso nel canale prigione, come la guida: copertina e immagine con
// le spiegazioni (verticali, scritte grandi), sotto i pulsanti. Il nome del file
// fa da "versione": se cambia, il pannello vecchio viene sostituito.
const PANEL_FILE = 'prigione-v5.png';
const RED = ['#ff6b8a', '#d9346a'];

export async function jailPanel(guild, { draw = true } = {}) {
  const spec = {
    cover: {
      logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Prigione', icon: 'hammer', colors: RED,
      lines: ['Hai infranto il regolamento.', 'Qui trovi il tuo ban e puoi fare appello.'],
    },
    info: {
      colors: RED, heading: 'COSA PUOI FARE',
      rows: [
        { icon: 'clock', colors: ['#6f7bff', '#4752e0'], title: 'Il mio ban', text: 'La regola infranta e quanto manca. Lo vedi solo tu.' },
        { icon: 'mail', colors: RED, title: 'Fai appello', text: 'Pensi sia un errore? Scrivi allo staff: ti risponde in privato.' },
        { icon: 'book', colors: ['#8a90b8', '#3a3f5c'], title: 'Regolamento', text: 'Rileggi le regole: la Guida Turistica per ora non la vedi.' },
      ],
      stepsHeading: 'COME SI ESCE',
      steps: ['Finisce il timer', 'Esci da solo/a', 'Riavrai i ruoli'],
    },
  };
  const [cover, info] = await drawAll(draw, () => [verticalCover(spec.cover), verticalInfo(spec.info)], 2);
  const buttons = [
    new ButtonBuilder().setCustomId('jail:info').setLabel('Il mio ban').setStyle(ButtonStyle.Primary).setEmoji('📋'),
    new ButtonBuilder().setCustomId('jail:appeal').setLabel('Fai appello').setStyle(ButtonStyle.Secondary).setEmoji('✉️'),
    // Chi è in prigione non vede la Guida Turistica: il regolamento si apre qui.
    new ButtonBuilder().setCustomId('rules:show').setLabel('Regolamento').setStyle(ButtonStyle.Secondary).setEmoji('📜'),
  ];
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [gallery(PANEL_FILE), gallery('prigione-info.png'), new ActionRowBuilder().addComponents(...buttons)];
  const { logo, ...stable } = spec.cover;
  return {
    components,
    files: [new AttachmentBuilder(cover, { name: PANEL_FILE }), new AttachmentBuilder(info, { name: 'prigione-info.png' })],
    flags: MessageFlags.IsComponentsV2,
    // Il logo del server resta fuori: se Discord è lento a darlo, l'immagine
    // cambierebbe e il pannello verrebbe ripubblicato a ogni riavvio.
    version: createHash('sha1').update(seasonTag()).update(PANEL_FILE).update(JSON.stringify([stable, spec.info, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

// Il pannello già pubblicato ha la stessa immagine principale?
const showsPanel = (message) => JSON.stringify(message.components.map((c) => c.toJSON?.() ?? c)).includes(PANEL_FILE)
  || message.attachments.some((a) => a.name === PANEL_FILE);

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
  const member = await memberOrGone(guild, userId); // se Discord non risponde ci si ferma qui, prima di toccare la prigione
  // chi toglie la riga libera la persona: timer e comando insieme non lo fanno due volte
  const row = await run('DELETE FROM jail WHERE user_id = ? RETURNING *', userId);
  if (!row) return false;
  if (!member) { await keepRoles(userId, JSON.parse(row.roles)); return true; } // non è nel server: al rientro è libero e ritrova i ruoli
  const role = jailRole(guild);
  const restore = JSON.parse(row.roles).filter((id) => guild.roles.cache.get(id)?.editable);
  const keep = member.roles.cache.filter((r) => r.id !== guild.id && r.id !== role?.id).map((r) => r.id);
  await member.roles.set([...new Set([...keep, ...restore])], reason).catch(async (err) => {
    console.error('Prigione (ruoli):', err.message);
    if (role) await member.roles.remove(role.id, reason).catch(() => {}); // almeno esce dalla prigione
  });
  await recordAction(guild, { type: 'unban', user: member.user, mod, reason });
  return true;
}

// I ruoli tolti dalla prigione passano tra quelli da ridare a chi rientra (joinroles.js).
async function keepRoles(userId, ids) {
  const name = `ruoli/${userId}.json`;
  const saved = JSON.parse((await loadFile(name))?.toString() ?? 'null');
  await saveFile(name, Buffer.from(JSON.stringify({ ...saved, roles: [...new Set([...(saved?.roles ?? []), ...ids])], at: Date.now() })));
}

// Chi esce e rientra per "evadere" ritrova la prigione.
export async function reapplyOnJoin(member) {
  const row = await getJail(member.id);
  if (!row) return;
  if (row.expires_at && row.expires_at <= Date.now()) {
    await run('DELETE FROM jail WHERE user_id = ?', member.id);
    await keepRoles(member.id, JSON.parse(row.roles)); // la pena è finita mentre era fuori: ritrova i ruoli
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

  // Pannello: se è già quello giusto non lo tocchiamo; se è cambiato lo
  // modifichiamo sul posto (niente messaggio cancellato e rimandato).
  const old = cfg().panelMessageId ? await channel.messages.fetch(cfg().panelMessageId).catch(() => null) : null;
  const { version } = await jailPanel(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/jail-panel'))?.toString() ?? 'null');
  let panel = old;
  const current = old && (meta ? meta.version === version : showsPanel(old));
  if (!current) {
    const { version: _, ...payload } = await jailPanel(guild);
    panel = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  }
  if (meta?.version !== version) await saveFile('meta/jail-panel', Buffer.from(JSON.stringify({ version })));
  updateSettings('jail', (v) => { v.panelMessageId = panel.id; v.role = role.id; v.channel = channel.id; });
  await backToTop('prigione', channel, [panel.id]).catch(() => {});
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
