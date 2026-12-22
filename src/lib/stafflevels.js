// Livelli dello staff: punti per quello che si fa davvero per il server.
// - Ticket chiusi presi in carico (+ voto alto), partnership approvate,
//   sanzioni date, candidature decise: si contano da soli dal database.
// - Attività: presenza in chat e minuti in vocale con altri, ogni giorno (con un tetto).
// - Bonus: punti dati (o tolti) a mano da chi decide, con un motivo.
// Con il livello del grado dopo si chiede la promozione in "📈・richiesta-pex".
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, MediaGalleryBuilder, MediaGalleryItemBuilder,
  MessageFlags, OverwriteType, PermissionFlagsBits as P, TextDisplayBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { romeDay } from './economy.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { findText } from './channels.js';
import { isStaffMember } from './weekly.js';
import { canDecide, staffSeparator } from './applications.js';
import { backToTop, findPanel } from './backtotop.js';
import { seasonTag } from './season.js';
import { changeRoles, ensureMembers, memberOrGone } from './roles.js';
import { oneAtATime } from './lock.js';

const cfg = () => getSettings('staffLevels');
const pts = () => cfg().points;
const BLUE = ['#6f7bff', '#4752e0'];
const DAY = 86_400_000;
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');

// ─── Livelli ──────────────────────────────────────────────────────────────

// Livello L con 50·L·(L+1) punti: 100, 300, 600, 1000, 1500, 2100…
export const pointsFor = (level) => 50 * level * (level + 1);
export function levelOf(points) {
  let level = 0;
  while (pointsFor(level + 1) <= points) level++;
  return { level, into: points - pointsFor(level), need: pointsFor(level + 1) - pointsFor(level), next: pointsFor(level + 1) };
}

// ─── Chi è dello staff e a che grado ──────────────────────────────────────

const stafferRole = (guild) => guild.roles.cache.find((r) => /endless\s*staffer/i.test(r.name)) ?? null;
export const isStaff = (member) => Boolean(member && !member.user?.bot && (member.roles.cache.has(stafferRole(member.guild)?.id) || isStaffMember(member)));

export const ladder = () => cfg().ladder.map((l) => ({ ...l, re: new RegExp(l.find, 'i') }));
export const rankRole = (guild, step) => guild.roles.cache.filter((r) => step.re.test(r.name)).sort((a, b) => b.position - a.position).first() ?? null;

// Il grado più alto della scala che ha, e quello dopo.
export function rankOf(member) {
  const steps = ladder();
  let at = -1;
  steps.forEach((s, i) => { const r = rankRole(member.guild, s); if (r && member.roles.cache.has(r.id)) at = i; });
  return { current: steps[at] ?? null, next: steps[at + 1] ?? null, index: at };
}

// ─── Punti ────────────────────────────────────────────────────────────────

export async function pointsOf(userId) {
  const p = pts();
  const [tickets, good, partners, sanctions, apps, days, bonus] = await Promise.all([
    get("SELECT COUNT(*) AS n FROM tickets WHERE claimed_by = ? AND status = 'closed' AND user_id <> ?", userId, userId),
    get("SELECT COUNT(*) AS n FROM tickets WHERE claimed_by = ? AND status = 'closed' AND rating >= 4 AND user_id <> ?", userId, userId),
    get("SELECT COUNT(*) AS n FROM partners WHERE manager_id = ? AND accepted_at IS NOT NULL AND test = 0", userId),
    all("SELECT created_at FROM cases WHERE mod_id = ? AND user_id <> ? AND type IN ('warn', 'timeout', 'kick', 'ban', 'quarantine')", userId, userId),
    get("SELECT COUNT(*) AS n FROM applications WHERE decided_by = ? AND test = 0 AND status IN ('accepted', 'rejected')", userId),
    all('SELECT messages, voice_min FROM staff_activity WHERE user_id = ?', userId),
    get('SELECT COALESCE(SUM(points), 0) AS n FROM staff_bonus WHERE user_id = ?', userId),
  ]);
  // le sanzioni contano al massimo N al giorno (niente punti facili)
  const perDay = new Map();
  for (const c of sanctions) { const d = romeDay(Number(c.created_at)); perDay.set(d, (perDay.get(d) ?? 0) + 1); }
  const sanctionCount = [...perDay.values()].reduce((t, n) => t + Math.min(p.sanctionsPerDay, n), 0);
  let activity = 0;
  for (const d of days) {
    const m = Number(d.messages); const v = Number(d.voice_min);
    activity += (m >= 5 ? p.presence : 0) + Math.min(p.messagesPerDay, Math.floor(m / 10) * p.per10Messages) + Math.min(p.voicePerDay, Math.floor(v / 15) * p.per15Voice);
  }
  const parts = {
    ticket: Number(tickets.n) * p.ticket + Number(good.n) * p.goodRating,
    partner: Number(partners.n) * p.partner,
    sanction: sanctionCount * p.sanction,
    application: Number(apps.n) * p.application,
    activity,
    bonus: Number(bonus.n),
  };
  const counts = { tickets: Number(tickets.n), partners: Number(partners.n), sanctions: sanctions.length, applications: Number(apps.n), days: days.filter((d) => Number(d.messages) >= 5).length };
  const total = Math.max(0, Object.values(parts).reduce((a, b) => a + b, 0));
  return { total, parts, counts, ...levelOf(total) };
}

export async function addBonus(userId, points, reason, byId) {
  await run('INSERT INTO staff_bonus (user_id, points, reason, by_id, created_at) VALUES (?, ?, ?, ?, ?)', userId, points, reason, byId, Date.now());
}

// Classifica dello staff (solo chi ha ancora i ruoli dello staff).
export async function staffBoard(guild, limit = 10) {
  await ensureMembers(guild);
  const staff = [...guild.members.cache.filter((m) => isStaff(m)).values()];
  const rows = await Promise.all(staff.map(async (m) => ({ member: m, ...(await pointsOf(m.id)) })));
  return rows.sort((a, b) => b.total - a.total).slice(0, limit);
}

// ─── Attività di ogni giorno (chat e vocale) ──────────────────────────────

const pending = new Map(); // utente|giorno → messaggi da salvare
export function countMessage(message) {
  if (!message.guild || message.author.bot || !isStaff(message.member)) return;
  const key = `${message.author.id}|${romeDay()}`;
  pending.set(key, (pending.get(key) ?? 0) + 1);
}
async function bump(userId, day, messages, voice) {
  await run(`INSERT INTO staff_activity (user_id, day, messages, voice_min) VALUES (?, ?, ?, ?)
    ON CONFLICT (user_id, day) DO UPDATE SET messages = staff_activity.messages + ?, voice_min = staff_activity.voice_min + ?`,
  userId, day, messages, voice, messages, voice);
}
export async function flushActivity() {
  const items = [...pending.entries()]; pending.clear();
  for (const [key, n] of items) { const [id, day] = key.split('|'); await bump(id, day, n, 0); }
}

// Ogni minuto: salva i messaggi e conta un minuto a chi è in vocale con qualcuno (non mutato).
export function startStaffActivity(client, guildId) {
  setInterval(async () => {
    try {
      await flushActivity();
      const guild = client.guilds.cache.get(guildId);
      if (!guild) return;
      const day = romeDay();
      for (const vs of guild.voiceStates.cache.values()) {
        if (!vs.channel || vs.channelId === guild.afkChannelId || !vs.member || !isStaff(vs.member)) continue;
        if (vs.selfMute || vs.selfDeaf || vs.serverMute || vs.serverDeaf) continue;
        if (vs.channel.members.filter((m) => !m.user.bot).size < 2) continue;
        await bump(vs.id, day, 0, 1);
      }
    } catch (err) { console.error('Attività staff:', err.message); }
  }, 60_000).unref?.();
}

// ─── Immagini ─────────────────────────────────────────────────────────────

export async function staffCard(member, data = null) {
  const d = data ?? await pointsOf(member.id);
  const { current, next } = rankOf(member);
  const ready = next && d.level >= next.level;
  const left = next ? Math.max(0, pointsFor(next.level) - d.total) : 0;
  return verticalInfo({
    colors: BLUE, heading: member.displayName.toUpperCase().slice(0, 28),
    tiers: [
      { icon: 'bars', colors: BLUE, title: 'Livello staff', pre: current ? current.name : 'Staff', big: String(d.level), post: `${fmt(d.total)} punti`, pill: `${fmt(d.into)} / ${fmt(d.need)} al ${d.level + 1}` },
      next
        ? { icon: 'star', colors: ready ? ['#5ef0b0', '#1fae74'] : ['#ffb547', '#e2821b'], title: 'Prossimo grado', pre: `dal livello ${next.level}`, big: next.name, post: ready ? 'puoi chiederlo' : `mancano ${fmt(left)} punti`, pill: ready ? 'Richiedi pex' : 'Continua così', highlight: ready }
        : { icon: 'star', colors: ['#ffe08a', '#e09a1f'], title: 'Grado', pre: 'sei al', big: 'Massimo', post: 'della scala', pill: 'Grazie!', highlight: true },
    ],
    factsHeading: 'DA DOVE ARRIVANO I PUNTI',
    facts: [
      { icon: 'ticket', colors: BLUE, title: `Ticket · ${fmt(d.parts.ticket)}`, text: `${fmt(d.counts.tickets)} chiusi presi in carico` },
      { icon: 'link', colors: ['#2fd5a0', '#159b74'], title: `Partnership · ${fmt(d.parts.partner)}`, text: `${fmt(d.counts.partners)} approvate` },
      { icon: 'hammer', colors: ['#ff6b8a', '#d9346a'], title: `Sanzioni e candidature · ${fmt(d.parts.sanction + d.parts.application)}`, text: `${fmt(d.counts.sanctions)} sanzioni · ${fmt(d.counts.applications)} candidature` },
      { icon: 'chat', colors: ['#a77bff', '#7344e0'], title: `Attività · ${fmt(d.parts.activity)}${d.parts.bonus ? ` · bonus ${d.parts.bonus > 0 ? '+' : ''}${fmt(d.parts.bonus)}` : ''}`, text: `${fmt(d.counts.days)} giorni presenti in chat e in vocale` },
    ],
  });
}

// ─── La chat "richiesta pex" ──────────────────────────────────────────────

const staffCategory = (guild) => guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /endless\s*staff/i.test(c.name))
  ?? findText(guild, (n) => /staff-chat$/i.test(n))?.parent ?? null;

export async function pexChannel(guild) {
  const id = cfg().channel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /richiesta-pex$/i.test(n));
  if (found) { updateSettings('staffLevels', (v) => { v.channel = found.id; }); return { channel: found }; }
  const parent = staffCategory(guild);
  if (!parent) return { channel: null };
  const deny = P.SendMessages | P.AddReactions | P.CreatePublicThreads | P.CreatePrivateThreads | P.SendMessagesInThreads;
  // come la categoria (la vede solo lo staff), ma nessuno ci scrive: solo pulsanti
  const overwrites = parent.permissionOverwrites.cache.filter((o) => o.id !== guild.client.user.id)
    .map((o) => ({ id: o.id, type: o.type, allow: o.allow.bitfield & ~deny, deny: o.deny.bitfield | deny }));
  overwrites.push({ id: guild.client.user.id, type: OverwriteType.Member, allow: P.ViewChannel | P.SendMessages | P.EmbedLinks | P.AttachFiles | P.ReadMessageHistory });
  const channel = await guild.channels.create({
    name: '📈・richiesta-pex', type: ChannelType.GuildText, parent: parent.id, permissionOverwrites: overwrites,
    topic: 'Livelli dello staff: guarda i tuoi punti e chiedi il grado dopo quando hai il livello giusto.', reason: 'Livelli dello staff',
  });
  updateSettings('staffLevels', (v) => { v.channel = channel.id; });
  return { channel, created: true };
}

const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));

export async function panelPayload(guild, { draw = true } = {}) {
  const p = pts();
  const steps = ladder().filter((s) => s.level > 0);
  const cover = { logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Richiesta pex', icon: 'bars', mascot: 'pex', look: COVER_LOOK, colors: BLUE, lines: ['Più fai per Endless, più sali:', 'livelli dello staff e nuovi gradi'] };
  const how = {
    colors: BLUE, heading: 'COME SI FANNO PUNTI',
    facts: [
      { icon: 'ticket', colors: BLUE, title: `Ticket · ${p.ticket} punti`, text: `Per ogni ticket che prendi in carico e chiudi, +${p.goodRating} se il voto è 4 o 5 stelle` },
      { icon: 'link', colors: ['#2fd5a0', '#159b74'], title: `Partnership · ${p.partner} punti`, text: 'Per ogni partnership che approvi' },
      { icon: 'hammer', colors: ['#ff6b8a', '#d9346a'], title: `Sanzioni · ${p.sanction} punti`, text: `Avvisi, mute, kick e ban con il bot, al massimo ${p.sanctionsPerDay} al giorno` },
      { icon: 'users', colors: ['#ffb547', '#e2821b'], title: `Candidature · ${p.application} punti`, text: 'Per ogni candidatura che accetti o rifiuti' },
      { icon: 'chat', colors: ['#a77bff', '#7344e0'], title: `Attività · fino a ${p.presence + p.messagesPerDay + p.voicePerDay} al giorno`, text: 'Presenza in chat (5 messaggi), messaggi e minuti in vocale con altri' },
      { icon: 'gift', colors: ['#ffe08a', '#e09a1f'], title: 'Bonus', text: 'Eventi e lavori speciali: li danno Owner e Staff Manager' },
    ],
  };
  const ranks = {
    colors: BLUE, heading: 'COSA PUOI FARE',
    rows: [
      { icon: 'bars', colors: BLUE, title: 'Il mio livello', text: 'Punti e prossimo grado: lo vedi solo tu' },
      { icon: 'star', colors: ['#5ef0b0', '#1fae74'], title: 'Richiedi pex', text: 'Hai il livello del grado dopo? Chiedilo qui' },
    ],
    factsHeading: 'I GRADI',
    facts: steps.slice(0, 4).map((s) => ({ icon: 'shield', colors: BLUE, title: s.name, text: `Dal livello staff ${s.level} (${fmt(pointsFor(s.level))} punti)` })),
  };
  const [a, b, c] = await drawAll(draw, () => [verticalCover(cover), verticalInfo(how), verticalInfo(ranks)]);
  const components = [
    gallery('pex.png'), gallery('pex-punti.png'), gallery('pex-gradi.png'),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('pex:me').setLabel('Il mio livello').setStyle(ButtonStyle.Secondary).setEmoji('📊'),
      new ButtonBuilder().setCustomId('pex:ask').setLabel('Richiedi pex').setStyle(ButtonStyle.Success).setEmoji('📈'),
    ),
  ];
  const { logo, ...stable } = cover;
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'pex.png' }), new AttachmentBuilder(b, { name: 'pex-punti.png' }), new AttachmentBuilder(c, { name: 'pex-gradi.png' })],
    version: createHash('sha1').update(seasonTag()).update('v1' + JSON.stringify([stable, how, ranks, components.map((x) => x.toJSON())])).digest('hex'),
  };
}

export async function publishPex(guild, { force = false } = {}) {
  const { channel, created } = await pexChannel(guild);
  if (!channel) return { skipped: 'categoria Endless Staff non trovata' };
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/pex-panel'))?.toString() ?? 'null');
  const id = cfg().panelMessageId;
  const { message: old } = await findPanel(channel, id, 'pex.png');
  if (!force && old && meta?.version === version) { await backToTop('pex', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('staffLevels', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/pex-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('pex', channel, [msg.id]);
  return { published: true, channel: channel.name, created: Boolean(created) };
}

// ─── Le richieste ─────────────────────────────────────────────────────────

export const getRequest = (id) => get('SELECT * FROM pex_requests WHERE id = ?', id);
const ts = (ms) => `<t:${Math.floor(Number(ms) / 1000)}:R>`;

// Si può chiedere? { error } oppure { next, data }.
export async function canAsk(member) {
  if (!isStaff(member)) return { error: 'La richiesta pex è solo per lo staff.' };
  const { current, next } = rankOf(member);
  if (!next) return { error: current ? `Sei già **${current.name}**, il grado più alto della scala. Per i gradi sopra decidono gli Owner.` : 'Non trovo i gradi della scala nel server.' };
  if (!rankRole(member.guild, next)) return { error: `Il ruolo **${next.name}** non c'è nel server.` };
  const data = await pointsOf(member.id);
  if (data.level < next.level) return { error: `Per **${next.name}** serve il livello staff **${next.level}**: sei al ${data.level}, ti mancano **${fmt(pointsFor(next.level) - data.total)} punti**.` };
  const open = await get("SELECT * FROM pex_requests WHERE user_id = ? AND status = 'pending'", member.id);
  if (open) return { error: 'Hai già una richiesta in attesa: aspetta la risposta.' };
  const last = await get("SELECT * FROM pex_requests WHERE user_id = ? AND status = 'rejected' ORDER BY decided_at DESC LIMIT 1", member.id);
  const wait = cfg().retryDays * DAY;
  if (last && Date.now() - Number(last.decided_at) < wait) return { error: `L'ultima richiesta non è passata: puoi riprovare ${ts(Number(last.decided_at) + wait)}.` };
  return { current, next, data };
}

function requestPayload(guild, row, img, { done = false } = {}) {
  const manager = guild.roles.cache.filter((r) => /staff\s*manager/i.test(r.name)).map((r) => `<@&${r.id}>`);
  const head = `📈 <@${row.user_id}> chiede **${row.to_rank}**${row.from_rank ? ` (ora è ${row.from_rank})` : ''} · livello **${row.level}** · ${fmt(row.points)} punti`;
  const status = row.status === 'accepted' ? `✅ **Accettata** da <@${row.decided_by}> ${ts(row.decided_at)}`
    : row.status === 'rejected' ? `❌ **Rifiutata** da <@${row.decided_by}> ${ts(row.decided_at)}${row.reason ? `\n> ${row.reason}` : ''}`
      : `⏳ In attesa di un Owner o di uno Staff Manager${manager.length ? ` · ${manager.join(' ')}` : ''}`;
  // img: l'immagine nuova; alla risposta si tiene quella già nel messaggio
  const components = [gallery('richiesta.png'), new TextDisplayBuilder().setContent([head, row.note ? `> ${row.note.split('\n').join('\n> ')}` : null, status].filter(Boolean).join('\n'))];
  if (!done) components.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`pex:yes:${row.id}`).setLabel('Accetta').setStyle(ButtonStyle.Success).setEmoji('✅'),
    new ButtonBuilder().setCustomId(`pex:no:${row.id}`).setLabel('Rifiuta').setStyle(ButtonStyle.Secondary).setEmoji('❌')));
  return { flags: MessageFlags.IsComponentsV2, components, ...(img ? { files: [new AttachmentBuilder(img, { name: 'richiesta.png' })] } : {}), allowedMentions: { roles: done ? [] : guild.roles.cache.filter((r) => /staff\s*manager/i.test(r.name)).map((r) => r.id) } };
}

export const submitRequest = (member, note = null) => oneAtATime(`richiesta-pex:${member.id}`, () => submitNow(member, note),
  () => ({ error: 'Sto già mandando la tua richiesta: aspetta un attimo.' }));
async function submitNow(member, note) {
  const check = await canAsk(member);
  if (check.error) return check;
  const { channel } = await pexChannel(member.guild);
  if (!channel) return { error: 'Non trovo la chat richiesta pex.' };
  const row = await run('INSERT INTO pex_requests (user_id, from_rank, to_rank, level, points, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *',
    member.id, check.current?.name ?? null, check.next.name, check.data.level, check.data.total, note, Date.now());
  let msg;
  try {
    const img = await staffCard(member, check.data);
    msg = await channel.send(requestPayload(member.guild, row, img));
  } catch (err) {
    await run('DELETE FROM pex_requests WHERE id = ?', row.id); // non è arrivata: si può rimandare
    throw err;
  }
  await run('UPDATE pex_requests SET message_id = ? WHERE id = ?', msg.id, row.id);
  return { row, message: msg };
}

// Accetta o rifiuta: chi decide come per le candidature (Owner, Co Owner, Supervisor, Admin, Staff Manager).
export const decideRequest = (guild, row, decider, options) => oneAtATime(`pex:${row.id}`, () => decideNow(guild, row, decider, options),
  () => ({ error: 'Qualcuno sta già rispondendo a questa richiesta.' }));

async function decideNow(guild, row, decider, { accept, reason = null }) {
  if (!canDecide(decider)) return { error: 'Decidono solo Owner, Co Owner, Supervisor, Admin e Staff Manager.' };
  if (row.status !== 'pending') return { error: 'Questa richiesta ha già una risposta.' };
  if (decider.id === row.user_id) return { error: 'Non puoi decidere la tua richiesta.' };
  const member = await memberOrGone(guild, row.user_id);
  if (!member) {
    await run("UPDATE pex_requests SET status = 'rejected', decided_by = ?, decided_at = ?, reason = ? WHERE id = ?", decider.id, Date.now(), 'Non è più nel server', row.id);
    return { error: 'Non è più nel server: richiesta chiusa.' };
  }
  let given = []; let removed = [];
  if (accept) {
    const steps = ladder();
    const step = steps.find((s) => s.name === row.to_rank);
    const role = step && rankRole(guild, step);
    if (!role) return { error: `Il ruolo ${row.to_rank} non c'è nel server.` };
    // il grado nuovo e il separatore Staff; via i gradi più bassi della scala (e il separatore Trial Staff)
    given = [role, staffSeparator(guild)].filter((r) => r && !member.roles.cache.has(r.id));
    const lower = steps.slice(0, steps.indexOf(step)).map((s) => rankRole(guild, s)).filter(Boolean);
    const trialSep = guild.roles.cache.find((r) => /trial\s*staff/i.test(r.name) && !/・/.test(r.name));
    removed = [...lower, ...(trialSep ? [trialSep] : [])].filter((r) => member.roles.cache.has(r.id));
    const top = guild.members.me.roles.highest.position;
    const high = [...given, ...removed].filter((r) => r.position >= top);
    if (high.length) return { error: `Non posso toccare ${high.map((r) => `<@&${r.id}>`).join(', ')}: il ruolo del bot deve stare più in alto.` };
    try {
      await changeRoles(member, { add: given, remove: removed }, `Richiesta pex #${row.id} (${row.to_rank}) accettata da ${decider.user.username}`);
    } catch (err) { return { error: `Non sono riuscito a cambiare i ruoli: ${err.message}` }; }
  }
  const done = await all("UPDATE pex_requests SET status = ?, decided_by = ?, decided_at = ?, reason = ? WHERE id = ? AND status = 'pending' RETURNING *",
    accept ? 'accepted' : 'rejected', decider.id, Date.now(), reason, row.id);
  if (!done.length) return { error: 'Questa richiesta ha già una risposta.' };
  const r = done[0];
  // il messaggio resta con l'immagine, senza pulsanti e con l'esito
  const channel = guild.channels.cache.get(cfg().channel);
  const msg = r.message_id && await channel?.messages.fetch(r.message_id).catch(() => null);
  if (msg) await msg.edit(requestPayload(guild, r, null, { done: true })).catch((err) => console.error('Richiesta pex:', err.message));
  const dm = accept
    ? `📈 La tua richiesta pex su **${guild.name}** è stata **accettata**: ora sei **${r.to_rank}**! Continua così.`
    : `📈 La tua richiesta pex su **${guild.name}** (**${r.to_rank}**) non è passata${r.reason ? `: ${r.reason}` : '.'}\nPuoi riprovare tra ${cfg().retryDays} giorni.`;
  await member.send(dm).catch(() => {});
  return { row: r, given, removed };
}
