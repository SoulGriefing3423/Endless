// Ticket di Endless.
// - Pannello con quattro pulsanti (Supporto, Segnalazione, Partnership, Premi):
//   ognuno apre un modulo con le domande giuste, così lo staff sa già tutto.
// - Ogni ticket è un canale privato nella sua categoria di sempre
//   ("Tickets HELP", "Tickets partnership", "Tickets perks").
// - Risposte automatiche: se la domanda è tra quelle frequenti, il bot
//   risponde subito; nelle segnalazioni mostra i precedenti della persona.
// - "Chiama lo staff" dopo un po' senza risposta, promemoria e chiusura da
//   sola se l'utente sparisce, trascrizione online e voto alla fine.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, EmbedBuilder,
  MediaGalleryBuilder, MediaGalleryItemBuilder, MessageFlags, OverwriteType, PermissionFlagsBits,
  SeparatorBuilder, SeparatorSpacingSize, TextDisplayBuilder, TextInputStyle,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { channelUrl, findText } from './channels.js';
import { freshChannel } from './relocate.js';
import { bannerFile, tag } from './banners.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { e } from './theme.js';
import { logChannel } from './security.js';
import { fetchAll, saveTranscript, transcriptHtml } from './transcript.js';
import { colorsChannel } from './colors.js';
import { jailChannel } from './jail.js';
import { fmtMs } from './rules.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';
import { oneAtATime } from './lock.js';

const LAYOUT = 'v3';
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const quote = (text) => String(text).trim().split('\n').map((l) => `> ${l}`).join('\n');
const HOUR = 3_600_000;

// ─── Tipi di ticket ───────────────────────────────────────────────────────
// category: come si chiama la categoria dove vanno i canali.
// questions: il modulo che si apre (massimo 5 domande).
export const TYPES = {
  supporto: {
    name: 'Supporto', icon: 'supporto', unicode: '🛟', topic: 'supporto', prefix: 'supporto', color: 0x5865f2, tile: ['#6f7bff', '#4752e0'], art: 'chat',
    category: /tickets?\s*help/i, about: 'domande e problemi, con il server o con il bot', sub: 'Domande e problemi',
    questions: [
      { id: 'oggetto', label: 'Di cosa hai bisogno?', style: TextInputStyle.Short, max: 100, placeholder: 'Es. non riesco a mandare foto' },
      { id: 'dettagli', label: 'Raccontaci meglio', style: TextInputStyle.Paragraph, max: 1500, required: false },
    ],
  },
  segnalazione: {
    name: 'Segnalazione', icon: 'attenzione', unicode: '🚩', topic: 'segnalazione', prefix: 'segnalazione', color: 0xd9346a, tile: ['#ff6b8a', '#d9346a'], art: 'flag',
    category: /tickets?\s*help/i, about: 'qualcuno infrange il regolamento: porta le prove', sub: 'Qualcuno infrange le regole',
    questions: [
      { id: 'chi', label: 'Chi vuoi segnalare? (nome o ID)', style: TextInputStyle.Short, max: 100 },
      { id: 'cosa', label: 'Cosa è successo?', style: TextInputStyle.Paragraph, max: 1500 },
      { id: 'prove', label: 'Prove: link ai messaggi o alle immagini', style: TextInputStyle.Paragraph, max: 1000, required: false },
    ],
  },
  partnership: {
    name: 'Partnership', icon: 'partner', unicode: '🤝', topic: 'partnership', prefix: 'partner', color: 0x159b74, tile: ['#2fd5a0', '#159b74'], art: 'link',
    category: /tickets?\s*partner/i, about: 'il bot controlla da solo il vostro invito', sub: 'Verifica automatica', partner: true,
    questions: [
      // solo la descrizione: l'invito il bot lo prende da lì
      { id: 'descrizione', label: 'Descrizione del vostro server', style: TextInputStyle.Paragraph, max: 2000, placeholder: 'Incollate la descrizione con dentro l\'invito permanente: il bot prende l\'invito da qui' },
    ],
  },
  premi: {
    name: 'Premi', icon: 'regalo', unicode: '🎁', topic: 'premi', prefix: 'premi', color: 0xe09a1f, tile: ['#ffdc73', '#e09a1f'], art: 'gift',
    category: /tickets?\s*perk/i, about: 'riscatta un perk, un ruolo o un premio vinto', sub: 'Riscatta perk e ruoli',
    questions: [
      { id: 'premio', label: 'Cosa vuoi riscattare?', style: TextInputStyle.Short, max: 100 },
      { id: 'dettagli', label: 'Dettagli (es. dove o quando l\'hai vinto)', style: TextInputStyle.Paragraph, max: 1000, required: false },
    ],
  },
  // dal pulsante in ・atterra, non dal pannello dei ticket
  atterra: {
    name: 'Porta i ruoli', icon: 'regalo', unicode: '🛸', topic: 'premi', prefix: 'atterra', color: 0x5865f2, tile: ['#6f7bff', '#4752e0'], art: 'star',
    category: /tickets?\s*perk/i, about: 'porta fino a 3 ruoli dal tuo vecchio server', sub: 'Ruoli dal vecchio server', hidden: true,
    intro: 'manda qui lo **screen dei ruoli** che hai nell\'altro server (massimo 3). Lo staff controlla e te li crea identici, senza permessi (i livelli tengono i loro vantaggi).',
    questions: [
      { id: 'invito', label: 'Invito del tuo vecchio server', style: TextInputStyle.Short, max: 100, placeholder: 'discord.gg/...' },
      { id: 'ruoli', label: 'Quali ruoli vuoi portare? (massimo 3)', style: TextInputStyle.Paragraph, max: 500, placeholder: 'Es. Livello 30, Vincitore torneo, Artista' },
    ],
  },
};
export const typeOf = (key) => TYPES[key] ?? TYPES.supporto;

// ─── Ruoli e canali ───────────────────────────────────────────────────────

export function staffRoles(guild, type = null) {
  const s = getSettings('tickets');
  const ids = s.staffRoles.length ? [...s.staffRoles] : guild.roles.cache.filter((r) => /staffer/i.test(r.name)).map((r) => r.id);
  if (type && TYPES[type]?.partner) ids.push(...partnerManagerRoles(guild));
  return [...new Set(ids)].filter((id) => guild.roles.cache.has(id));
}

export function partnerManagerRoles(guild) {
  const ids = getSettings('partners').managerRoles;
  return ids.length ? ids : guild.roles.cache.filter((r) => /partner\s*manager/i.test(r.name)).map((r) => r.id);
}

// Chi viene chiamato: i Partner Manager per le partnership, lo staff per il resto.
export function pingRoles(guild, type) {
  const managers = typeOf(type).partner ? partnerManagerRoles(guild).filter((id) => guild.roles.cache.has(id)) : [];
  return managers.length ? managers : staffRoles(guild);
}

export function isStaff(member, type = null) {
  if (!member?.guild) return false;
  if (member.id === member.guild.ownerId || member.permissions?.has(PermissionFlagsBits.ManageMessages)) return true;
  const roles = staffRoles(member.guild, type);
  return member.roles.cache.some((r) => roles.includes(r.id));
}

export function ticketLogChannel(guild) {
  const id = getSettings('tickets').logChannel;
  if (id) return guild.channels.cache.get(id) ?? null;
  return findText(guild, 'ticket-transcripts') ?? logChannel(guild);
}

const findPanelChannel = (guild) => findText(guild, (n) => /・ticket$/i.test(n) || n === 'ticket');

export async function ticketPanelChannel(guild) {
  const id = getSettings('tickets').panelChannel;
  if (id) return { channel: guild.channels.cache.get(id) ?? null };
  return freshChannel(guild, 'ticket', findPanelChannel);
}

async function categoryFor(guild, type) {
  const t = typeOf(type);
  const found = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && t.category.test(c.name));
  if (found) return found;
  const other = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && /^tickets?\b/i.test(c.name) && c.name.toLowerCase() !== 'ticket');
  if (other) return other;
  return guild.channels.create({
    name: 'Tickets', type: ChannelType.GuildCategory, reason: 'Categoria per i ticket',
    permissionOverwrites: [
      { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      ...staffRoles(guild).map((id) => ({ id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] })),
    ],
  });
}

// ─── Dati ─────────────────────────────────────────────────────────────────

const openChannels = new Map(); // canale → id ticket (per i messaggi)
export const getTicket = (id) => get('SELECT * FROM tickets WHERE id = ?', id);
export const ticketByChannel = (channelId) => get("SELECT * FROM tickets WHERE channel_id = ? AND status = 'open'", channelId);
export const isTicketChannel = (channelId) => openChannels.has(channelId);
export const answersOf = (row) => JSON.parse(row.answers ?? '{}');

export async function loadOpenTickets() {
  openChannels.clear();
  for (const t of await all("SELECT id, channel_id FROM tickets WHERE status = 'open'")) openChannels.set(t.channel_id, t.id);
  return openChannels.size;
}

// ─── Risposte automatiche ─────────────────────────────────────────────────
// Domande che arrivano spesso: il bot risponde subito, lo staff resta.
const FAQ = [
  { test: /\b(foto|immagin|media|gif|link|allegat|video)/i, text: () => `Foto, GIF, file e link si sbloccano al **livello ${getSettings('levels').mediaLevel}**. Il tuo livello lo vedi con \`/rank\`: si sale scrivendo e stando in vocale.` },
  { test: /\b(livell|xp|rank|esperienza)/i, text: () => 'I livelli salgono scrivendo (conta un messaggio al minuto) e stando in vocale con altre persone. Con `/rank` vedi a che punto sei e il prossimo premio.' },
  { test: /\b(color|colore|colori|nome colorato)/i, text: (g) => `Il colore del nome lo scegli dal menu nel canale ${g.colors ?? 'colori'}: puoi averne uno alla volta e cambiarlo quando vuoi.` },
  { test: /\b(stell|giornalier|daily|monet|soldi|paga)/i, text: () => 'Le stelle le prendi ogni giorno con `/giornaliero` (con 7 giorni di fila valgono il doppio). `/stelle` mostra il saldo, `/paga` le regala a un amico.' },
  { test: /\b(ban|bannat|prigion|appell|sbann)/i, text: (g) => `Se sei in prigione puoi fare appello dal pannello in ${g.jail ?? 'prigione'}: lo staff lo rivede e ti risponde in privato.` },
  { test: /\b(regol|regolamento|sanzion|warn)/i, text: () => 'Il regolamento è nella Guida Turistica. Con `/regole` puoi cercare una regola e vedere che sanzione prevede.' },
];

export function faqFor(guild, text) {
  const ctx = { colors: colorsChannel(guild)?.toString(), jail: jailChannel(guild)?.toString() };
  return FAQ.filter((f) => f.test.test(text)).slice(0, 2).map((f) => f.text(ctx));
}

// Nelle segnalazioni: chi è la persona segnalata e quanti precedenti ha.
async function reportedInfo(guild, who) {
  const q = String(who ?? '').trim();
  if (!q) return null;
  const id = q.match(/\d{17,20}/)?.[0];
  let member = id ? await guild.members.fetch(id).catch(() => null) : null;
  if (!member) {
    const name = q.replace(/^@/, '').toLowerCase();
    member = guild.members.cache.find((m) => [m.user.username, m.displayName, m.user.globalName].some((n) => n?.toLowerCase() === name)) ?? null;
    if (!member) member = (await guild.members.fetch({ query: name, limit: 1 }).catch(() => null))?.first() ?? null;
  }
  if (!member) return null;
  const since = Date.now() - 90 * 86_400_000;
  const rows = await all("SELECT type, created_at FROM cases WHERE user_id = ? AND type IN ('ban', 'kick', 'timeout', 'warn') AND created_at > ? ORDER BY created_at DESC", member.id, since);
  return { member, count: rows.length, last: rows[0] ?? null };
}

// ─── Messaggio di apertura (si aggiorna quando cambia lo stato) ───────────

function statusLine(row) {
  if (row.claimed_by) return `${e.scudo} Preso in carico da <@${row.claimed_by}>`;
  if (row.first_staff_at) return `${e.chat} Lo staff ha risposto`;
  return `${e.timer} In attesa dello staff`;
}

export async function openingPayload(guild, row, { extra = null } = {}) {
  const t = typeOf(row.type);
  const answers = answersOf(row);
  const intro = [
    `## ${e[t.icon]} Ticket #${row.number} · ${t.name}`,
    t.partner
      ? `Ciao <@${row.user_id}>, grazie per la richiesta. Qui sotto trovi la nostra descrizione da pubblicare da voi: intanto il bot controlla il vostro invito e poi arriva un Partner Manager.`
      : t.intro ? `Ciao <@${row.user_id}>, ${t.intro}`
        : `Ciao <@${row.user_id}>, grazie per averci scritto. Lo staff ti risponde qui: intanto puoi aggiungere dettagli o immagini.`,
  ].join('\n');
  const container = new ContainerBuilder().setAccentColor(t.color)
    .addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://banner-${t.topic}.png`)))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(intro))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));

  const lines = [`### ${e.appunti} Le tue risposte`];
  for (const q of t.questions) {
    const v = answers[q.id];
    if (!v) continue;
    lines.push(`**${q.label}**`, quote(q.id === 'descrizione' && v.length > 400 ? `${v.slice(0, 400)}…` : v));
  }
  const pings = getSettings('tickets').pingOnOpen ? pingRoles(guild, row.type) : [];
  const head = [`<@${row.user_id}>`, ...pings.map((id) => `<@&${id}>`)].join(' ');
  const status = `-# ${statusLine(row)} · aperto ${ts(row.created_at)}`;
  // Discord conta tutti i testi del messaggio insieme (4000): alle risposte resta il posto che avanza
  const room = 3950 - [intro, extra ?? '', status, head].join('').length;
  const text = lines.join('\n');
  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text.length > room ? `${text.slice(0, room - 1)}…` : text));
  if (extra) container.addTextDisplayComponents(new TextDisplayBuilder().setContent(extra));

  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(status))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`ticket:claim:${row.id}`).setLabel(row.claimed_by ? 'Passa a me' : 'Prendi in carico').setStyle(ButtonStyle.Secondary).setEmoji(e.scudo),
      new ButtonBuilder().setCustomId(`ticket:call:${row.id}`).setLabel('Chiama lo staff').setStyle(ButtonStyle.Secondary).setEmoji(e.campanella),
      new ButtonBuilder().setCustomId(`ticket:close:${row.id}`).setLabel('Chiudi').setStyle(ButtonStyle.Secondary).setEmoji(e.lucchetto),
      new ButtonBuilder().setCustomId(`ticket:switchpick:${row.id}`).setLabel('Cambia tipo').setStyle(ButtonStyle.Secondary).setEmoji('🔀'),
    ));

  return {
    flags: MessageFlags.IsComponentsV2,
    components: [new TextDisplayBuilder().setContent(head), container],
    files: [bannerFile(t.topic)],
    allowedMentions: { users: [row.user_id], roles: pings },
  };
}

// Il riquadro "extra" (risposte automatiche, precedenti) si ricalcola sempre.
async function extraFor(guild, row) {
  const t = typeOf(row.type);
  const answers = answersOf(row);
  const parts = [];
  if (row.type === 'segnalazione') {
    const info = await reportedInfo(guild, answers.chi).catch(() => null);
    parts.push(info
      ? `### ${e.cerca} Persona segnalata\n${info.member} · \`${info.member.id}\`\n${info.count ? `${e.attenzione} **${info.count}** ${info.count === 1 ? 'sanzione' : 'sanzioni'} negli ultimi 90 giorni (ultima ${ts(info.last.created_at)})` : `${e.verificato} Nessuna sanzione negli ultimi 90 giorni`}`
      : `### ${e.cerca} Persona segnalata\n-# Non la trovo nel server: lo staff la cercherà a mano.`);
  }
  if (!t.partner && row.type !== 'segnalazione') {
    const tips = faqFor(guild, Object.values(answers).join(' '));
    if (tips.length) parts.push(`### ${e.info} Forse ti aiuta\n${tips.map((x) => `> ${x}`).join('\n')}\n-# Se ha già risolto, puoi chiudere il ticket. Altrimenti aspetta lo staff.`);
  }
  return parts.join('\n\n') || null;
}

export async function refreshOpening(guild, row) {
  const channel = guild.channels.cache.get(row.channel_id);
  const msg = row.message_id ? await channel?.messages.fetch(row.message_id).catch(() => null) : null;
  if (!msg) return;
  const payload = await openingPayload(guild, row, { extra: await extraFor(guild, row) });
  await msg.edit({ ...payload, attachments: [], allowedMentions: { parse: [] } }).catch((err) => console.error('Ticket (aggiornamento):', err.message));
}

// ─── Aprire ───────────────────────────────────────────────────────────────

// Un modulo alla volta: due invii insieme non aprono due ticket uguali.
export const openTicket = (member, type, answers) => oneAtATime(`ticket:${member.id}:${type}`, () => openNow(member, type, answers),
  () => { throw Object.assign(new Error('in corso'), { userMessage: 'Sto già aprendo il tuo ticket: aspetta un attimo.' }); });
async function openNow(member, type, answers) {
  const guild = member.guild;
  const t = typeOf(type);
  const existing = await get("SELECT * FROM tickets WHERE user_id = ? AND type = ? AND status = 'open'", member.id, type);
  if (existing && guild.channels.cache.has(existing.channel_id)) {
    const err = new Error('già aperto'); err.channelId = existing.channel_id; throw err;
  }
  if (existing) await run("UPDATE tickets SET status = 'closed', closed_at = ?, close_reason = ? WHERE id = ?", Date.now(), 'Canale sparito', existing.id);

  const number = updateSettings('tickets', (v) => { v.counter += 1; }).counter;
  const category = await categoryFor(guild, type);
  const allowUser = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks];
  const overwrites = new Map();
  for (const o of category.permissionOverwrites?.cache?.values?.() ?? []) overwrites.set(o.id, { id: o.id, type: o.type, allow: o.allow.bitfield, deny: o.deny.bitfield });
  overwrites.set(guild.roles.everyone.id, { id: guild.roles.everyone.id, type: OverwriteType.Role, deny: [PermissionFlagsBits.ViewChannel] });
  for (const id of staffRoles(guild, type)) overwrites.set(id, { id, type: OverwriteType.Role, allow: allowUser });
  overwrites.set(member.id, { id: member.id, type: OverwriteType.Member, allow: allowUser });
  overwrites.set(guild.members.me.id, { id: guild.members.me.id, type: OverwriteType.Member, allow: [...allowUser, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages] });

  const channel = await guild.channels.create({
    name: `${t.unicode}・${t.prefix}-${number}`,
    type: ChannelType.GuildText,
    parent: category.id,
    topic: `Endless | Ticket #${number} · ${t.name} · ${member.id}`,
    permissionOverwrites: [...overwrites.values()],
    reason: `Ticket ${t.name} di ${member.user.username}`,
  });

  const now = Date.now();
  await run('INSERT INTO tickets (number, channel_id, user_id, type, answers, created_at, last_user_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    number, channel.id, member.id, type, JSON.stringify(answers), now, now);
  const row = await get("SELECT * FROM tickets WHERE channel_id = ? AND status = 'open'", channel.id);
  openChannels.set(channel.id, row.id);

  const msg = await channel.send(await openingPayload(guild, row, { extra: await extraFor(guild, row) }));
  await run('UPDATE tickets SET message_id = ? WHERE id = ?', msg.id, row.id);
  row.message_id = msg.id;
  await msg.pin().catch(() => {});
  // ha scelto la categoria giusta? (dalle risposte del modulo)
  await maybeHint(channel, row, Object.values(answers).join('\n')).catch((err) => console.error('Ticket (categoria):', err.message));
  return { channel, row };
}

// ─── Durante ──────────────────────────────────────────────────────────────

// Ogni messaggio nel canale: chi ha scritto per ultimo (serve ai promemoria).
export async function onTicketMessage(message) {
  const id = openChannels.get(message.channelId);
  if (!id || message.author.bot || message.system) return;
  const row = await getTicket(id);
  if (!row || row.status !== 'open') return;
  const now = Date.now();
  if (message.author.id === row.user_id) {
    await run('UPDATE tickets SET last_user_at = ?, reminded = 0 WHERE id = ?', now, id);
    // i primi messaggi, finché lo staff non ha risposto: forse ha sbagliato categoria
    const seen = (userMessages.get(id) ?? 0) + 1;
    userMessages.set(id, seen);
    if (!row.hinted && !row.first_staff_at && seen <= 5 && message.content) {
      await maybeHint(message.channel, row, `${Object.values(answersOf(row)).join('\n')}\n${message.content}`).catch((err) => console.error('Ticket (categoria):', err.message));
    }
  } else if (isStaff(message.member, row.type)) {
    const first = !row.first_staff_at;
    await run('UPDATE tickets SET last_staff_at = ?, first_staff_at = COALESCE(first_staff_at, ?), reminded = 0 WHERE id = ?', now, now, id);
    if (first) await refreshOpening(message.guild, { ...row, first_staff_at: now, last_staff_at: now });
  }
}

// ─── Categoria sbagliata ──────────────────────────────────────────────────
// Dalle risposte e dai primi messaggi il bot capisce se il ticket sembra di un
// altro tipo (es. una partnership aperta in Supporto) e chiede, una volta sola,
// "sei sicuro di aver scelto la categoria giusta?", con il pulsante per cambiarla.

const userMessages = new Map(); // ticket → messaggi di chi l'ha aperto
// [peso, espressione]: 2 = quasi sicuro, 1 = indizio
const INTENTS = {
  partnership: [[2, /\bpartner\s*ship|\bpartnership|\bfare (una )?partner/i], [2, /discord(?:app)?\.(?:gg|com\/invite)\/[\w-]+/i], [1, /\bpartner\b/i], [1, /\b(collab|collaborazion|scambio|sponsor)/i], [1, /\b(mio|nostro) server\b/i]],
  segnalazione: [[2, /\b(segnal|report)/i], [2, /\bmi (ha|hanno) (insultat|offes|minacciat|molestat|scritto in privato|spammat)/i], [1, /\b(insult|offes|minacc|molest|razzis|bestemmi|truff|scam|doxx|hacker|raid)/i], [1, /\b(in (dm|privato)|ha scritto)/i]],
  premi: [[2, /\b(riscatt|ho vinto|abbiamo vinto|vinto (il|un|al)|ritirare il premio)/i], [1, /\bgiveaway\b/i], [1, /\b(premio|ricompens|perk|nitro)\b/i]],
  supporto: [[1, /\bnon (riesco|funziona|va|vedo|posso|trovo)\b/i], [1, /\bcome (faccio|si fa|posso|funziona)\b/i], [1, /\b(bug|errore|problema|aiuto|domanda)\b/i]],
  // ruoli dal vecchio server: il ticket nascosto di ・atterra
  atterra: [[2, /\bruol\w*\b.{0,30}\b(vecchio|altro|mio|precedente) server\b/i], [2, /\bportare\b.{0,20}\bruol/i], [1, /\bvecchio server\b/i]],
  // non è un ticket: le candidature hanno il loro pannello
  candidatura: [[2, /\bcandid/i], [2, /\b(entrare|diventare|far parte|fare parte)\b.{0,15}\bstaff/i], [1, /\b(staff|staffer|moderator\w*|helper)\b/i]],
};


export function scoreTypes(text) {
  const out = {};
  for (const [type, list] of Object.entries(INTENTS)) out[type] = list.reduce((t, [w, re]) => t + (re.test(text) ? w : 0), 0);
  return out;
}

// Il tipo che sembra giusto, se è un altro e ne siamo abbastanza sicuri.
export function suggestType(current, text) {
  // una descrizione di partnership con l'invito è nel posto giusto, anche se parla di giveaway
  if (typeOf(current).partner && INTENTS.partnership[1][1].test(text ?? '')) return null;
  const scores = scoreTypes(text ?? '');
  const [best, score] = Object.entries(scores).filter(([k]) => k !== current).sort((a, b) => b[1] - a[1])[0];
  return score >= 2 && score > scores[current] ? best : null;
}

export function hintPayload(row, suggested, guild = null) {
  if (suggested === 'candidatura') {
    const from = typeOf(row.type);
    const panel = guild ? findText(guild, (n) => /・\s*candidatura$/i.test(n)) : null;
    const buttons = [];
    if (panel) buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, panel)).setLabel('Vai alle candidature').setEmoji('📝'));
    buttons.push(
      new ButtonBuilder().setCustomId(`ticket:close:${row.id}`).setLabel('Chiudi questo ticket').setStyle(ButtonStyle.Secondary).setEmoji(e.lucchetto),
      new ButtonBuilder().setCustomId(`ticket:switchno:${row.id}`).setLabel('No, va bene così').setStyle(ButtonStyle.Secondary),
    );
    return {
      content: `🤔 <@${row.user_id}> **vuoi candidarti nello staff?**\nLe candidature non passano dai ticket ${from.unicode} **${from.name}**: si fanno dal pannello ${panel ?? 'delle candidature'}, scegli il ruolo e rispondi alle domande. Lo staff ti risponde in privato.\nSe hai fatto lì la candidatura, puoi chiudere questo ticket.`,
      components: [new ActionRowBuilder().addComponents(buttons)],
      allowedMentions: { users: [row.user_id] },
    };
  }
  const from = typeOf(row.type), to = typeOf(suggested);
  return {
    content: `🤔 <@${row.user_id}> **sei sicuro di aver scelto la categoria giusta?**\nHai aperto un ticket ${from.unicode} **${from.name}**, ma sembra una richiesta di ${to.unicode} **${to.name}**. Vuoi cambiare tipologia di ticket?`,
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`ticket:switch:${row.id}:${suggested}`).setLabel(`Passa a ${to.name}`).setStyle(ButtonStyle.Primary).setEmoji(to.unicode),
      new ButtonBuilder().setCustomId(`ticket:switchpick:${row.id}`).setLabel('Scegli un altro tipo').setStyle(ButtonStyle.Secondary).setEmoji('🔀'),
      new ButtonBuilder().setCustomId(`ticket:switchno:${row.id}`).setLabel('No, va bene così').setStyle(ButtonStyle.Secondary),
    )],
    allowedMentions: { users: [row.user_id] },
  };
}

export async function maybeHint(channel, row, text) {
  if (row.hinted) return null;
  const suggested = suggestType(row.type, text);
  if (!suggested) return null;
  // una volta sola per ticket (anche se arrivano due messaggi insieme)
  const res = await all('UPDATE tickets SET hinted = 1 WHERE id = ? AND hinted = 0 RETURNING id', row.id);
  if (!res.length) return null;
  row.hinted = 1;
  await channel.send(hintPayload(row, suggested, channel.guild));
  return suggested;
}

// Cambia il tipo di un ticket aperto: nuove risposte, nome, categoria, chi lo vede.
export async function changeType(guild, row, type, answers, by) {
  const t = typeOf(type), from = typeOf(row.type);
  if (row.status !== 'open') return { error: 'Questo ticket è già chiuso.' };
  if (row.type === type) return { error: `È già un ticket ${t.name}.` };
  const other = await get("SELECT * FROM tickets WHERE user_id = ? AND type = ? AND status = 'open' AND id <> ?", row.user_id, type, row.id);
  if (other && guild.channels.cache.has(other.channel_id)) return { error: `C'è già un ticket **${t.name}** aperto: <#${other.channel_id}>` };
  const channel = guild.channels.cache.get(row.channel_id);
  if (!channel) return { error: 'Non trovo il canale del ticket.' };
  await run('UPDATE tickets SET type = ?, answers = ?, hinted = 1 WHERE id = ?', type, JSON.stringify(answers), row.id);
  // una richiesta di partnership ancora in attesa non vale più
  if (from.partner) await run("UPDATE partners SET status = 'rejected', removed_reason = ? WHERE ticket_id = ? AND status = 'pending'", 'Ticket cambiato di tipo', row.id);
  const next = { ...row, type, answers: JSON.stringify(answers), hinted: 1 };
  // chi deve vederlo (es. i Partner Manager) e la categoria giusta
  const allow = { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true, EmbedLinks: true };
  for (const id of staffRoles(guild, type)) await channel.permissionOverwrites.edit(id, allow).catch(() => {});
  const category = await categoryFor(guild, type).catch(() => null);
  if (category && channel.parentId !== category.id) await channel.setParent(category.id, { lockPermissions: false }).catch(() => {});
  // Discord concede 2 cambi di nome ogni 10 minuti: non restiamo appesi
  const rename = channel.edit({ name: `${t.unicode}・${t.prefix}-${row.number}`, topic: `Endless | Ticket #${row.number} · ${t.name} · ${row.user_id}` }).catch(() => {});
  await Promise.race([rename, new Promise((r) => setTimeout(r, 4000))]);
  await refreshOpening(guild, next);
  const pings = getSettings('tickets').pingOnOpen ? pingRoles(guild, type) : [];
  await channel.send({
    content: `🔀 Ticket cambiato da ${from.unicode} **${from.name}** a ${t.unicode} **${t.name}** da <@${by}>.${pings.length ? `\n${pings.map((id) => `<@&${id}>`).join(' ')}` : ''}`,
    allowedMentions: { roles: pings },
  });
  return { row: next, channel };
}

export async function claim(row, member) {
  const next = row.claimed_by === member.id ? null : member.id;
  await run('UPDATE tickets SET claimed_by = ? WHERE id = ?', next, row.id);
  await refreshOpening(member.guild, { ...row, claimed_by: next });
  return next;
}

// "Chiama lo staff": solo se lo staff non ha ancora risposto all'ultimo messaggio.
export function callWait(row) {
  const s = getSettings('tickets');
  const staffAnswered = row.last_staff_at && row.last_staff_at >= (row.last_user_at ?? 0);
  if (staffAnswered) return { answered: true };
  const from = Math.max(row.created_at, row.called_at ?? 0);
  const left = from + s.callStaffMinutes * 60_000 - Date.now();
  return { left: Math.max(0, left) };
}

export async function callStaff(guild, row) {
  const t = typeOf(row.type);
  const roles = pingRoles(guild, row.type);
  await run('UPDATE tickets SET called_at = ? WHERE id = ?', Date.now(), row.id);
  const channel = guild.channels.cache.get(row.channel_id);
  // da quando aspetta: dall'ultima risposta dello staff, o dall'apertura
  const waiting = fmtMs(Date.now() - Math.max(row.created_at, row.last_staff_at ?? 0));
  await channel?.send({
    content: `${e.campanella} ${roles.map((id) => `<@&${id}>`).join(' ')} <@${row.user_id}> aspetta una risposta da ${waiting}.`,
    allowedMentions: { roles },
  });
}

// ─── Chiudere ─────────────────────────────────────────────────────────────

export let CLOSE_DELAY = 5000; // secondi di avviso prima di eliminare il canale
export const setCloseDelay = (ms) => { CLOSE_DELAY = ms; };

const stars = (n) => '⭐'.repeat(n) + '☆'.repeat(5 - n);

function logEmbed(guild, row, { by, reason, count }) {
  const t = typeOf(row.type);
  const fields = [
    { name: `${e.stella} Aperto da`, value: `<@${row.user_id}>`, inline: true },
    { name: `${e.scudo} Preso in carico`, value: row.claimed_by ? `<@${row.claimed_by}>` : '—', inline: true },
    { name: `${e.lucchetto} Chiuso da`, value: by ? `<@${by}>` : 'Endless (da solo)', inline: true },
    { name: `${e.timer} Durata`, value: fmtMs(Date.now() - row.created_at), inline: true },
    { name: `${e.chat} Prima risposta`, value: row.first_staff_at ? fmtMs(row.first_staff_at - row.created_at) : '—', inline: true },
    { name: `${e.archivio} Messaggi`, value: String(count), inline: true },
  ];
  if (reason) fields.push({ name: `${e.appunti} Motivo`, value: quote(reason).slice(0, 1000) });
  return tag(new EmbedBuilder(), 'ticket').setColor(t.color)
    .setAuthor({ name: `Ticket #${row.number} · ${t.name}`, iconURL: guild.iconURL() ?? undefined })
    .addFields(fields)
    .setFooter({ text: 'Endless · Ticket' }).setTimestamp();
}

async function publicUrl() {
  const { dashboardUrl } = await import('../dashboard/server.js');
  const url = dashboardUrl();
  return url.startsWith('https://') ? url : null;
}

export async function closeTicket(guild, row, { by = null, reason = null } = {}) {
  // segna subito come chiuso: due clic insieme non chiudono due volte
  const now = Date.now();
  const res = await get("UPDATE tickets SET status = 'closed', closed_at = ?, closed_by = ?, close_reason = ? WHERE id = ? AND status = 'open' RETURNING id", now, by, reason, row.id);
  if (!res) return false;
  openChannels.delete(row.channel_id);
  const t = typeOf(row.type);
  const channel = guild.channels.cache.get(row.channel_id);
  if (channel) await channel.send({ content: `${e.lucchetto} Ticket chiuso${by ? ` da <@${by}>` : ''}. Il canale si elimina tra pochi secondi.`, allowedMentions: { parse: [] } }).catch(() => {});

  // trascrizione
  const messages = channel ? await fetchAll(channel).catch(() => fetchAll(channel)).catch(() => null) : [];
  if (!messages) { // senza trascrizione il canale non si tocca: il ticket torna aperto
    await run("UPDATE tickets SET status = 'open', closed_at = NULL, closed_by = NULL, close_reason = NULL WHERE id = ?", row.id);
    openChannels.set(row.channel_id, row.id);
    throw Object.assign(new Error('trascrizione non riuscita'), { userMessage: 'Non riesco a salvare la trascrizione, quindi il ticket resta aperto. Riprova tra poco.' });
  }
  const user = await guild.client.users.fetch(row.user_id).catch(() => null);
  const html = transcriptHtml({
    guild,
    title: `Ticket #${row.number} · ${t.name}`,
    subtitle: `${guild.name} · aperto il ${new Date(row.created_at).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })}`,
    info: [
      ['Aperto da', user?.username ?? row.user_id], ['Preso in carico', row.claimed_by ? (guild.members.cache.get(row.claimed_by)?.displayName ?? row.claimed_by) : '—'],
      ['Chiuso da', by ? (guild.members.cache.get(by)?.displayName ?? by) : 'Endless'], ['Durata', fmtMs(now - row.created_at)], ['Messaggi', String(messages.length)],
      ...(reason ? [['Motivo', reason]] : []),
    ],
    messages,
  });
  const token = await saveTranscript(html);
  const base = await publicUrl();
  const link = base ? `${base}/t/${token}` : null;
  await run('UPDATE tickets SET transcript = ?, messages = ? WHERE id = ?', token, messages.length, row.id);

  // log per lo staff, con la trascrizione allegata e il link
  const log = ticketLogChannel(guild);
  if (log) {
    const sent = await log.send({
      embeds: [logEmbed(guild, row, { by, reason, count: messages.length })],
      files: [new AttachmentBuilder(Buffer.from(html), { name: `ticket-${row.number}.html` })],
      components: link ? [new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel('Trascrizione online'))] : [],
    }).catch((err) => console.error('Ticket (log):', err.message));
    if (sent) await run('UPDATE tickets SET log_message_id = ? WHERE id = ?', `${log.id}/${sent.id}`, row.id);
  }

  // in privato: riepilogo, trascrizione e voto
  if (user) {
    const rows = [new ActionRowBuilder().addComponents([1, 2, 3, 4, 5].map((n) =>
      new ButtonBuilder().setCustomId(`ticket:rate:${row.id}:${n}`).setLabel(`${n}`).setEmoji('⭐').setStyle(ButtonStyle.Secondary)))];
    if (link) rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(link).setLabel('Rileggi il ticket')));
    await user.send({
      embeds: [tag(new EmbedBuilder(), 'ticket').setColor(t.color)
        .setAuthor({ name: `${guild.name} · Ticket #${row.number}`, iconURL: guild.iconURL() ?? undefined })
        .setDescription([
          `${e.lucchetto} Il tuo ticket **${t.name}** è stato chiuso${by && by !== row.user_id ? ` da <@${by}>` : ''}.`,
          ...(reason ? [`${e.appunti} ${reason}`] : []),
          '',
          `${e.stella} **Com'è andata?** Dai un voto da 1 a 5: lo legge lo staff.`,
        ].join('\n'))],
      components: rows,
    }).catch(() => {});
  }

  if (channel) setTimeout(() => channel.delete(`Ticket #${row.number} chiuso`).catch(() => {}), CLOSE_DELAY);
  return true;
}

export async function rate(client, guildId, row, userId, n) {
  if (row.user_id !== userId) return 'not-yours';
  if (row.rating) return 'already';
  if (!(await run('UPDATE tickets SET rating = ? WHERE id = ? AND rating IS NULL RETURNING id', n, row.id))) return 'already';
  const [chId, msgId] = (row.log_message_id ?? '').split('/');
  const guild = client.guilds.cache.get(guildId);
  const msg = chId && guild ? await guild.channels.cache.get(chId)?.messages.fetch(msgId).catch(() => null) : null;
  if (msg?.embeds[0]) {
    const embed = EmbedBuilder.from(msg.embeds[0]).addFields({ name: `${e.stella} Voto`, value: stars(n), inline: true });
    await msg.edit({ embeds: [embed] }).catch(() => {});
  }
  return 'ok';
}

// ─── Promemoria e chiusura automatica ────────────────────────────────────
// Lo staff ha scritto e l'utente non risponde: dopo remindHours un
// promemoria, dopo closeHours il ticket si chiude da solo.
// Ticket chiusi a metà perché il bot si è riavviato proprio in quel momento:
// con la trascrizione salvata si elimina il canale, senza si riapre il ticket.
export async function finishClosings(guild) {
  const now = Date.now();
  let n = 0;
  for (const row of await all("SELECT * FROM tickets WHERE status = 'closed' AND closed_at > ? AND closed_at < ?", now - 24 * HOUR, now - 2 * 60_000)) {
    const channel = guild.channels.cache.get(row.channel_id);
    if (!channel) continue;
    if (row.transcript) await channel.delete(`Ticket #${row.number} chiuso`).catch((err) => console.error('Ticket (canale rimasto):', err.message));
    else {
      await run("UPDATE tickets SET status = 'open', closed_at = NULL, closed_by = NULL, close_reason = NULL WHERE id = ?", row.id);
      openChannels.set(row.channel_id, row.id);
    }
    n++;
  }
  return n;
}

export async function checkInactive(guild) {
  const s = getSettings('tickets');
  const now = Date.now();
  await finishClosings(guild).catch((err) => console.error('Ticket (chiusure a metà):', err.message));
  for (const row of await all("SELECT * FROM tickets WHERE status = 'open'")) {
    const channel = guild.channels.cache.get(row.channel_id);
    if (!channel) { await run("UPDATE tickets SET status = 'closed', closed_at = ?, close_reason = ? WHERE id = ?", now, 'Canale eliminato', row.id); openChannels.delete(row.channel_id); continue; }
    const waitingUser = row.last_staff_at && row.last_staff_at > (row.last_user_at ?? 0);
    if (!waitingUser) continue;
    const quiet = now - row.last_staff_at;
    if (!row.reminded && quiet >= s.remindHours * HOUR) {
      await run('UPDATE tickets SET reminded = 1 WHERE id = ?', row.id);
      await channel.send({
        content: `${e.campanella} <@${row.user_id}> ci sei ancora? Lo staff ti ha risposto ${ts(row.last_staff_at)}. Se non scrivi nulla, il ticket si chiude da solo ${ts(row.last_staff_at + s.closeHours * HOUR)}.`,
        allowedMentions: { users: [row.user_id] },
      }).catch(() => {});
    } else if (row.reminded && quiet >= s.closeHours * HOUR) {
      await closeTicket(guild, row, { reason: `Chiuso da solo: nessuna risposta in ${s.closeHours} ore` }).catch((err) => console.error(`Ticket #${row.number}:`, err.message));
    }
  }
}

export function startTicketTimer(client, guildId) {
  const tick = async () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) await checkInactive(guild).catch((err) => console.error('Ticket (promemoria):', err.message));
  };
  return setInterval(tick, 10 * 60_000);
}

// Chi esce dal server: i suoi ticket si chiudono.
export async function onLeave(member) {
  for (const row of await all("SELECT * FROM tickets WHERE user_id = ? AND status = 'open'", member.id)) {
    await closeTicket(member.guild, row, { reason: 'Ha lasciato il server' });
  }
}

// ─── Statistiche dello staff ──────────────────────────────────────────────

export async function staffStats(days = 30) {
  const since = Date.now() - days * 86_400_000;
  const rows = await all("SELECT * FROM tickets WHERE created_at > ?", since);
  const by = new Map();
  for (const r of rows) {
    const who = r.claimed_by ?? (r.closed_by && r.closed_by !== r.user_id ? r.closed_by : null);
    if (!who) continue;
    const s = by.get(who) ?? { id: who, handled: 0, firstSum: 0, firstN: 0, rateSum: 0, rateN: 0 };
    s.handled += 1;
    if (r.first_staff_at) { s.firstSum += r.first_staff_at - r.created_at; s.firstN += 1; }
    if (r.rating) { s.rateSum += r.rating; s.rateN += 1; }
    by.set(who, s);
  }
  const rated = rows.filter((r) => r.rating);
  const answered = rows.filter((r) => r.first_staff_at);
  return {
    total: rows.length,
    open: rows.filter((r) => r.status === 'open').length,
    byType: Object.keys(TYPES).map((k) => [k, rows.filter((r) => r.type === k).length]),
    avgFirst: answered.length ? answered.reduce((a, r) => a + r.first_staff_at - r.created_at, 0) / answered.length : null,
    avgRating: rated.length ? rated.reduce((a, r) => a + r.rating, 0) / rated.length : null,
    staff: [...by.values()].sort((a, b) => b.handled - a.handled),
  };
}

// ─── Pannello ─────────────────────────────────────────────────────────────

export function panelButtons() {
  return new ActionRowBuilder().addComponents(Object.entries(TYPES).filter(([, t]) => !t.hidden).map(([key, t]) =>
    new ButtonBuilder().setCustomId(`ticket:open:${key}`).setLabel(t.name).setStyle(ButtonStyle.Secondary).setEmoji(e[t.icon])));
}

// Come la guida turistica: due immagini verticali grandi e i pulsanti sotto, niente riquadro.
const ORANGE = ['#ffb547', '#e2821b'];
const TICKET_TEXT = {
  supporto: 'Domande e problemi, con il server o con il bot.',
  segnalazione: 'Qualcuno infrange le regole? Porta le prove.',
  partnership: 'Il bot controlla da solo il vostro invito.',
  premi: 'Riscatta un perk, un ruolo o un premio vinto.',
};

async function panelPayload(guild, { draw = true } = {}) {
  const { requirementsChannel } = await import('./partners.js');
  const req = requirementsChannel(guild);
  const spec = {
    cover: {
      logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Ticket', icon: 'ticket', mascot: 'domanda', look: COVER_LOOK, colors: ORANGE,
      lines: ['Hai bisogno dello staff?', 'Scegli qui sotto: si apre un canale privato.'],
    },
    info: {
      colors: ORANGE, heading: 'SCEGLI IL TICKET',
      footer: 'Un ticket per tipo alla volta · alla fine ricevi la trascrizione',
      rows: Object.entries(TYPES).filter(([, t]) => !t.hidden).map(([k, t]) => ({ icon: t.art, colors: t.tile, title: t.name, text: TICKET_TEXT[k] ?? t.about })),
      steps: ['Premi il pulsante', 'Rispondi a 2 domande', 'Parli con lo staff'],
    },
  };
  const [cover, info] = await drawAll(draw, () => [verticalCover(spec.cover), verticalInfo(spec.info)]);
  const row = panelButtons();
  if (req) row.addComponents(new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, req)).setLabel('Requisiti partner'));
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [gallery('ticket.png'), gallery('ticket-tipi.png'), row];
  const { logo, ...stable } = spec.cover;
  return {
    flags: MessageFlags.IsComponentsV2,
    components,
    files: [new AttachmentBuilder(cover, { name: 'ticket.png' }), new AttachmentBuilder(info, { name: 'ticket-tipi.png' })],
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([stable, spec.info, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishTicketPanel(guild, { force = false } = {}) {
  const { channel, note, cloned } = await ticketPanelChannel(guild);
  if (!channel) return { skipped: note ?? 'canale dei ticket non trovato' };
  const { version } = await panelPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/ticket-panel'))?.toString() ?? 'null');
  const s = getSettings('tickets');
  const old = s.panelMessageId ? await channel.messages.fetch(s.panelMessageId).catch(() => null) : null;
  if (!force && old && meta?.version === version) { await backToTop('ticket', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await panelPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('tickets', (v) => { v.panelMessageId = msg.id; });
  await saveFile('meta/ticket-panel', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('ticket', channel, [msg.id]);
  return { published: true, channel: channel.name, cloned, note };
}
