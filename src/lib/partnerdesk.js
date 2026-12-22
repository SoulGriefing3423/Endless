// Canale "📨・invia-partner": i Partner Manager incollano la partnership di un
// server (la loro descrizione, con l'invito). Il bot fa da solo gli stessi
// controlli dei ticket (invito permanente, non già partner, niente NSFW, la
// descrizione porta al loro server, o a server che funzionano se è una catena), sceglie il ping dal numero di membri
// (sotto la soglia niente ping, sopra il ping partnership al posto di
// @everyone/@here) e la pubblica subito in ・partnership.
// Se qualcosa non va risponde con la scheda: si corregge con "Cambia descrizione".
// Il gestore (chi rappresenta il server partner): si tagga, si scrive "gestore: nome"
// o il suo ID; se non c'è il bot chiede se è l'ultima persona entrata. Se non è ancora
// nel server la partnership aspetta e si pubblica quando entra. Se il gestore esce,
// la partnership si toglie (partners.js → onRepLeave).
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ContainerBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, OverwriteType, PermissionFlagsBits as P, SeparatorBuilder, SeparatorSpacingSize,
  ModalBuilder, TextDisplayBuilder, TextInputBuilder, TextInputStyle, UserSelectMenuBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText } from './channels.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { findPanel } from './backtotop.js';
import {
  approve, getPartner, inviteCodes, isManager, partnerChannel, partnerLog, pingRole, verificationPayload, verifyRequest,
} from './partners.js';
import { isTester } from './testmode.js';
import { e } from './theme.js';
import { seasonTag } from './season.js';
import { ensureMembers } from './roles.js';

const GREEN = ['#2fd5a0', '#159b74'];
const LAYOUT = 'v1';
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');

const managerRoles = (guild) => {
  const ids = getSettings('partners').managerRoles;
  return guild.roles.cache.filter((r) => !r.managed && (ids.length ? ids.includes(r.id) : /partner\s*manager/i.test(r.name)));
};

// Lo cerca, se no lo crea vicino al registro delle partnership: lo vedono solo i Partner Manager.
export async function deskChannel(guild) {
  const id = getSettings('partners').deskChannel;
  const saved = id && guild.channels.cache.get(id);
  if (saved) return { channel: saved };
  const found = findText(guild, (n) => /・invia-partner$/i.test(n));
  if (found) { updateSettings('partners', (v) => { v.deskChannel = found.id; }); return { channel: found }; }
  const near = partnerLog(guild);
  const can = P.ViewChannel | P.SendMessages | P.ReadMessageHistory | P.EmbedLinks | P.AttachFiles | P.AddReactions;
  const overwrites = [
    { id: guild.id, type: OverwriteType.Role, deny: P.ViewChannel },
    ...managerRoles(guild).map((r) => ({ id: r.id, type: OverwriteType.Role, allow: can })),
    { id: guild.client.user.id, type: OverwriteType.Member, allow: can | P.ManageMessages },
  ];
  const channel = await guild.channels.create({
    name: '📨・invia-partner', type: ChannelType.GuildText, parent: near?.parentId ?? null, permissionOverwrites: overwrites,
    topic: 'Partner Manager: incollate qui la partnership del server, il bot controlla tutto e la pubblica in partnership.',
    reason: 'Invio partnership dei Partner Manager',
  });
  if (near && near.parentId === channel.parentId) await channel.setPosition(near.position + 1).catch(() => {});
  updateSettings('partners', (v) => { v.deskChannel = channel.id; });
  return { channel, created: true };
}

export async function deskPayload(guild, { draw = true } = {}) {
  const s = getSettings('partners');
  const cover = {
    kicker: '#Partner Manager', icon: 'link', mascot: 'partnership', look: COVER_LOOK, colors: GREEN,
    lines: ['Incolla la partnership del server:', 'il bot controlla e la pubblica'],
  };
  const info = {
    colors: GREEN, heading: 'COSA CONTROLLA IL BOT',
    facts: [
      { icon: 'link', title: 'Invito', text: 'Deve funzionare e non scadere mai.' },
      { icon: 'shield', title: 'Server', text: 'Non già partner e niente NSFW.' },
      { icon: 'doc', title: 'Descrizione', text: 'Anche catene: ogni invito deve andare.' },
      { icon: 'bell', title: 'Ping', text: `Da ${fmt(s.level2Members)} membri, se nel testo c'è @everyone.` },
      { icon: 'users', title: 'Gestore', text: 'Lo chiede il bot. Se esce, si toglie.' },
    ],
    steps: ['Incolla la descrizione', 'Scegli il gestore', 'Esce in partnership'],
  };
  const [a, b] = await drawAll(draw, () => [verticalCover({ ...cover, logo: guild.iconURL({ extension: 'png', size: 256 }) }), verticalInfo(info)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [gallery('invia-partner.png'), gallery('invia-partner-info.png')];
  return {
    flags: MessageFlags.IsComponentsV2, components,
    files: [new AttachmentBuilder(a, { name: 'invia-partner.png' }), new AttachmentBuilder(b, { name: 'invia-partner-info.png' })],
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([cover, info])).digest('hex'),
  };
}

export async function publishDesk(guild, { force = false } = {}) {
  const { channel, created } = await deskChannel(guild);
  if (!channel) return { skipped: 'canale non trovato' };
  const { version } = await deskPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/invia-partner'))?.toString() ?? 'null');
  const id = meta?.channel === channel.id ? meta.message : null;
  const { message: old } = await findPanel(channel, id, 'invia-partner.png');
  if (!force && old && meta?.version === version) return { skipped: 'già aggiornato', channel: channel.name };
  const { version: _, ...payload } = await deskPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  if (!old) await msg.pin().catch(() => {});
  await saveFile('meta/invia-partner', Buffer.from(JSON.stringify({ version, channel: channel.id, message: msg.id })));
  return { published: true, channel: channel.name, created: Boolean(created) };
}

const card = (color, lines, buttons = [], rows = []) => {
  const c = new ContainerBuilder().setAccentColor(color).addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')));
  const all = [...(buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : []), ...rows];
  if (all.length) c.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small)).addActionRowComponents(all);
  return { flags: MessageFlags.IsComponentsV2, components: [c], allowedMentions: { parse: [] } };
};


// ─── Gestore ──────────────────────────────────────────────────────────────

const WAITS = 'partner/attese.json';
const WAIT_DAYS = 7;
const loadWaits = async () => JSON.parse((await loadFile(WAITS))?.toString() ?? '[]');
const saveWaits = (list) => saveFile(WAITS, Buffer.from(JSON.stringify(list)));
// una cosa per volta: due entrate insieme non pubblicano due volte
let queue = Promise.resolve();
const locked = (fn) => (queue = queue.then(fn, fn));

const norm = (s) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const firstWord = (s) => norm(String(s ?? '').normalize('NFKD').split(/[^\p{L}\p{N}]+/u).find(Boolean));
const idOf = (q) => String(q).trim().match(/^(?:<@!?)?(\d{15,21})>?$/)?.[1] ?? null;

// ID, nome utente, nome visualizzato o nick: anche solo il nome ("marco" trova "Marco 🌙" o "Marco | Server").
export function matchesMember(member, query) {
  const id = idOf(query);
  if (id) return member.id === id;
  const n = norm(String(query).replace(/^@/, ''));
  if (n.length < 2) return false;
  const names = [member.user.username, member.user.globalName, member.nickname, member.displayName].filter(Boolean);
  if (names.some((x) => norm(x) === n)) return true;
  return n.length >= 3 && names.some((x) => firstWord(x) === n);
}

async function findMembers(guild, query) {
  const id = idOf(query);
  if (id) {
    const m = await guild.members.fetch(id).catch(() => null);
    return m && !m.user.bot ? [m] : [];
  }
  await ensureMembers(guild);
  const exact = guild.members.cache.filter((m) => !m.user.bot && matchesMember(m, query));
  return [...exact.values()];
}

// L'ultima persona entrata (non bot, non chi manda la partnership).
function lastJoined(guild, exceptId) {
  return [...guild.members.cache.values()]
    .filter((m) => !m.user.bot && m.id !== exceptId && m.joinedTimestamp)
    .sort((a, b) => b.joinedTimestamp - a.joinedTimestamp)[0] ?? null;
}

// Dal messaggio: chi è il gestore (tag, riga "gestore: ...", o un ID da solo su una riga) e la descrizione pulita.
export function parseDesk(text) {
  let query = text.match(/<@!?(\d{15,21})>/)?.[1] ?? null;
  let rest = text.replace(/<@!?\d{15,21}>/g, '');
  const line = rest.match(/^[ \t>*_-]*(?:gestore|referente)[*_]*\s*[:=-]\s*(.+)$/im);
  if (line) { query ??= line[1].replace(/[*_`]/g, '').trim(); rest = rest.replace(line[0], ''); }
  const bare = rest.match(/^\s*(\d{17,21})\s*$/m);
  if (bare) { query ??= bare[1]; rest = rest.replace(bare[0], ''); }
  return { query: query || null, description: rest.replace(/\n{3,}/g, '\n\n').replace(/^\s+|\s+$/g, '') };
}

const short = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// La domanda: è l'ultima persona entrata? (o una delle persone con quel nome)
function askPayload(row, candidates, { intro } = {}) {
  const lines = [`## ${e.domanda} Chi è il gestore di ${row.name}?`];
  if (intro) lines.push(intro);
  else if (candidates[0]) lines.push(`L'ultima persona entrata è ${candidates[0]} (**${candidates[0].user.username}**, <t:${Math.floor(candidates[0].joinedTimestamp / 1000)}:R>). È questa?`);
  else lines.push('Sceglila qui sotto, oppure scrivi il suo nome o ID se non è ancora entrata.');
  lines.push(`-# ${e.info} Se il gestore esce dal server, la partnership si toglie da sola.`);
  const buttons = [
    ...candidates.slice(0, 3).map((m) => new ButtonBuilder().setCustomId(`desk:yes:${row.id}:${m.id}`).setStyle(ButtonStyle.Success)
      .setLabel(short(`Sì, è ${m.displayName}`, 80)).setEmoji(e.spunta)),
    new ButtonBuilder().setCustomId(`desk:name:${row.id}`).setStyle(ButtonStyle.Secondary).setLabel('Non è ancora nel server').setEmoji(e.matita),
    new ButtonBuilder().setCustomId(`desk:none:${row.id}`).setStyle(ButtonStyle.Secondary).setLabel('Senza gestore'),
  ];
  const select = new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`desk:pick:${row.id}`)
    .setPlaceholder('Oppure scegli chi è').setMinValues(1).setMaxValues(1));
  return card(0x5865f2, lines, buttons, [select]);
}

function waitPayload(row, label) {
  return card(0xe2821b, [
    `## ${e.calendario} ${row.name} · in attesa del gestore`,
    `Appena entra **${label}** la partnership esce da sola in partnership.`,
    `-# ${e.info} Riconosco ID, nome utente, nickname o anche solo il nome. L'attesa dura ${WAIT_DAYS} giorni.`,
  ], [
    new ButtonBuilder().setCustomId(`desk:name:${row.id}`).setStyle(ButtonStyle.Secondary).setLabel('Cambia nome o ID').setEmoji(e.matita),
    new ButtonBuilder().setCustomId(`desk:stop:${row.id}`).setStyle(ButtonStyle.Danger).setLabel('Annulla'),
  ], [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`desk:pick:${row.id}`)
    .setPlaceholder('È già nel server? Scegli qui').setMinValues(1).setMaxValues(1))]);
}

function doneCard(guild, row, res, manager, target) {
  const { info, level } = res.result;
  const ping = res.ping;
  const notes = res.result.checks.filter((c) => !c.hard || c.text.startsWith('Catena di')).map((c) => `-# ${e.info} ${c.text}`);
  const rep = res.row.rep_id;
  return card(0x23a55a, [
    `## ${e.verificato} ${row.test ? '[PROVA] ' : ''}${info.name} · pubblicata`,
    `${e.attivita} **${fmt(info.members)}** membri · ${level === 2 ? e.corona : e.stella} **Livello ${level}**`,
    `${e.campanella} Ping: ${ping ? `${ping}` : level === 2 ? (pingRole(guild) ? 'nessuno (nella descrizione non c\'era)' : 'nessuno (ruolo ping partnership non trovato)') : `nessuno (sotto ${fmt(getSettings('partners').level2Members)} membri)`}`,
    `${e.partner} Uscita in ${target} da <@${manager.id}>${rep ? ` · gestore <@${rep}>` : ' · senza gestore'}`,
    ...notes,
  ], [
    new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(res.url).setLabel('Vai al post').setEmoji('🔗'),
    new ButtonBuilder().setCustomId('partner:copy:0').setLabel('Copia la nostra descrizione').setStyle(ButtonStyle.Secondary).setEmoji(e.appunti),
  ]);
}

const react = async (channel, id, emoji) => {
  const m = id && await channel?.messages.fetch(id).catch(() => null);
  await m?.reactions.cache.filter((r) => ['✅', '❌', '⏳'].includes(r.emoji.name) && r.me).forEach((r) => r.users.remove().catch(() => {}));
  await m?.react(emoji).catch(() => {});
};

// Pubblica con il gestore scelto (o senza). `card` è il messaggio da trasformare nel risultato, se c'è.
async function publishWith(guild, row, manager, repId, { channel, sourceId, edit = null }) {
  await run('UPDATE partners SET rep_id = ? WHERE id = ?', repId, row.id);
  row = await getPartner(row.id);
  const target = row.test ? channel : partnerChannel(guild);
  const res = await approve(guild, row, manager, channel);
  const payload = res.failed ? await verificationPayload(guild, row, res.result) : doneCard(guild, row, res, manager, target);
  await react(channel, sourceId, res.failed ? '❌' : '✅');
  if (edit) await edit({ ...payload, attachments: [] });
  else {
    const src = sourceId && await channel.messages.fetch(sourceId).catch(() => null);
    await (src ? src.reply(payload) : channel.send(payload));
  }
  return res;
}

// Ogni messaggio nel canale: controllo, poi gestore, poi pubblicazione.
export async function handleDeskMessage(message) {
  if (!message.guild || message.author.bot || message.system || message.webhookId) return;
  const id = getSettings('partners').deskChannel;
  if (!id || message.channelId !== id) return;
  const guild = message.guild;
  const member = message.member ?? (await guild.members.fetch(message.author.id).catch(() => null));
  if (!isManager(member)) return void message.reply(card(0xf23f43, [`${e.croce} Qui possono mandare partnership solo i Partner Manager.`])).catch(() => {});
  const { query, description } = parseDesk(message.content.trim());
  if (!inviteCodes(description).length) {
    return void message.reply(card(0xe2821b, [
      `${e.attenzione} Non trovo nessun invito \`discord.gg/...\` nel messaggio.`,
      '-# Incolla la descrizione completa del server, con il suo invito. Il gestore puoi taggarlo o scrivere `gestore: nome` su una riga.',
    ])).catch(() => {});
  }
  await message.channel.sendTyping().catch(() => {});
  const { row, result } = await verifyRequest(guild, { invite: description, description, repId: null, test: isTester(member) });
  if (!result.pass) {
    await message.react('❌').catch(() => {});
    return void await message.reply(await verificationPayload(guild, row, result));
  }
  const ctx = { channel: message.channel, sourceId: message.id };
  if (query) {
    const found = await findMembers(guild, query);
    if (found.length === 1) return publishWith(guild, row, member, found[0].id, ctx);
    if (found.length > 1) {
      return void await message.reply(askPayload(row, found, { intro: `Nel server ci sono ${found.length} persone che corrispondono a **${short(query, 40)}**: quale è?` }));
    }
    return void await startWait(guild, row, member, query, message);
  }
  await ensureMembers(guild);
  const last = lastJoined(guild, member.id);
  await message.reply(askPayload(row, last ? [last] : []));
}

async function labelFor(client, query) {
  const id = idOf(query);
  if (!id) return short(String(query).replace(/^@/, ''), 40);
  const u = await client.users.fetch(id).catch(() => null);
  return u ? `${u.username} (${id})` : id;
}

// Il gestore non è ancora nel server: si aspetta che entri.
async function startWait(guild, row, manager, query, source, edit = null) {
  const label = await labelFor(guild.client, query);
  const payload = waitPayload(row, label);
  const msg = edit ? await edit({ ...payload, attachments: [] }) : await source.reply(payload);
  await locked(async () => {
    const list = (await loadWaits()).filter((w) => w.row !== row.id);
    list.push({ row: row.id, query, label, channel: msg.channelId, message: msg.id, source: source?.id ?? null, manager: manager.id, at: Date.now() });
    await saveWaits(list);
  });
  await source?.react?.('⏳').catch(() => {});
}

const dropWait = (rowId) => locked(async () => {
  const list = await loadWaits();
  const w = list.find((x) => x.row === rowId);
  if (w) await saveWaits(list.filter((x) => x.row !== rowId));
  return w ?? null;
});

// Qualcuno entra: se è un gestore atteso, la sua partnership esce.
export function onDeskJoin(member) {
  if (member.user.bot) return Promise.resolve();
  return locked(async () => {
    const list = await loadWaits();
    if (!list.length) return;
    const limit = Date.now() - WAIT_DAYS * 86_400_000;
    const expired = list.filter((w) => w.at < limit);
    const hits = list.filter((w) => w.at >= limit && matchesMember(member, w.query));
    if (!expired.length && !hits.length) return;
    await saveWaits(list.filter((w) => !expired.includes(w) && !hits.includes(w)));
    const guild = member.guild;
    for (const w of expired) {
      const ch = guild.channels.cache.get(w.channel);
      const msg = await ch?.messages.fetch(w.message).catch(() => null);
      await msg?.edit(card(0x80848e, [`${e.croce} Attesa finita: in ${WAIT_DAYS} giorni non è entrato nessuno come **${w.label}**. Se serve, rimanda la partnership.`])).catch(() => {});
    }
    for (const w of hits) {
      const row = await getPartner(w.row);
      const channel = guild.channels.cache.get(w.channel);
      if (!row || row.status !== 'pending' || !channel) continue;
      const manager = await guild.members.fetch(w.manager).catch(() => null) ?? await guild.client.users.fetch(w.manager).catch(() => ({ id: w.manager, toString: () => `<@${w.manager}>` }));
      const msg = await channel.messages.fetch(w.message).catch(() => null);
      try {
        const res = await publishWith(guild, row, manager, member.id, { channel, sourceId: w.source, edit: msg ? (p) => msg.edit(p) : null });
        await channel.send({
          content: res.failed
            ? `<@${w.manager}> ${member} ora è nel server, ma **${row.name}** non passa più i controlli: guarda la scheda sopra.`
            : `<@${w.manager}> ${member} ora è nel server: la partnership di **${row.name}** è uscita.`,
          allowedMentions: { users: [w.manager] },
        });
      } catch (err) { console.error('Partner in attesa:', err.message); }
    }
  });
}

const modal = (rowId) => new ModalBuilder().setCustomId(`desk:form:${rowId}`).setTitle('Gestore della partnership').addComponents(
  new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('chi').setLabel('ID, nick o nome del gestore')
    .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(80).setPlaceholder('es. 123456789012345678 oppure marco')));

const ephemeral = (content) => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });

// Pulsanti, menu e modulo della domanda sul gestore: desk:<azione>:<partnership>[:<utente>]
export async function handleDeskComponent(i, [action, rowId, userId]) {
  if (!isManager(i.member)) return i.reply(ephemeral(`${e.croce} Solo i Partner Manager.`));
  const id = Number(rowId);
  // il modulo va aperto subito (Discord aspetta 3 secondi): lo stato si controlla quando torna
  if (action === 'name') return i.showModal(modal(id));
  await i.deferUpdate();
  const row = await getPartner(id);
  if (!row || row.status !== 'pending') {
    return i.followUp(ephemeral(row?.status === 'active' ? `${e.verificato} Questa partnership è già uscita.` : `${e.croce} Questa partnership non è più in attesa.`));
  }
  const ctx = { channel: i.channel, sourceId: i.message?.reference?.messageId ?? null, edit: (p) => i.editReply(p) };
  const pickMember = async (uid) => {
    const m = await i.guild.members.fetch(uid).catch(() => null);
    if (!m) { await i.followUp(ephemeral(`${e.croce} Questa persona non è nel server: usa "Non è ancora nel server".`)); return null; }
    if (m.user.bot) { await i.followUp(ephemeral(`${e.croce} È un bot: scegli una persona.`)); return null; }
    return m;
  };
  if (action === 'stop') {
    await dropWait(id);
    await run("UPDATE partners SET status = 'rejected', manager_id = ?, removed_at = ?, removed_reason = ? WHERE id = ? AND status = 'pending'",
      i.user.id, Date.now(), 'Annullata mentre si aspettava il gestore', id);
    return i.editReply(card(0x80848e, [`${e.croce} ${row.name}: annullata da ${i.user}. Non è uscita.`]));
  }
  if (action === 'form') {
    const query = i.fields.getTextInputValue('chi').trim();
    const found = await findMembers(i.guild, query);
    if (found.length === 1) { await dropWait(id); return publishWith(i.guild, row, i.member, found[0].id, ctx); }
    if (found.length > 1) {
      return i.editReply(askPayload(row, found, { intro: `Nel server ci sono ${found.length} persone che corrispondono a **${short(query, 40)}**: quale è?` }));
    }
    const source = ctx.sourceId ? await i.channel.messages.fetch(ctx.sourceId).catch(() => null) : null;
    return startWait(i.guild, row, i.member, query, source, (p) => i.editReply(p));
  }
  if (action === 'yes' || action === 'pick') {
    const m = await pickMember(action === 'pick' ? i.values[0] : userId);
    if (!m) return null;
    await dropWait(id);
    return publishWith(i.guild, row, i.member, m.id, ctx);
  }
  if (action === 'none') { await dropWait(id); return publishWith(i.guild, row, i.member, null, ctx); }
  return null;
}
