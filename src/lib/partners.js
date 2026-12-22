// Partnership tra server, automatiche.
// 1. Il server chiede la partnership (ticket o /partner nuova): il bot legge
//    l'invito e controlla da solo i requisiti (invito permanente, non già
//    partner, niente NSFW, descrizione con il loro invito…) e calcola il
//    livello dai membri. Al Partner Manager resta solo "Approva".
// 2. All'approvazione il bot pubblica la loro descrizione con il ping giusto,
//    manda la nostra da copiare e aspetta il link della loro pubblicazione:
//    se il bot è nel loro server controlla anche che ci sia il nostro invito.
// 3. Ogni 6 ore ricontrolla gli inviti: se uno smette di funzionare avvisa il
//    referente, e dopo 48 ore toglie la partnership da solo.
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, EmbedBuilder, MediaGalleryBuilder,
  MediaGalleryItemBuilder, MessageFlags, PermissionFlagsBits, SectionBuilder, SeparatorBuilder, SeparatorSpacingSize,
  TextDisplayBuilder, ThumbnailBuilder,
} from 'discord.js';
import { createHash } from 'node:crypto';
import { all, get, loadFile, run, saveFile } from './db.js';
import { getSettings, updateSettings } from './settings.js';
import { findText, channelUrl } from './channels.js';
import { freshChannel } from './relocate.js';
import { tag } from './banners.js';
import { verticalCover, verticalInfo, COVER_LOOK, drawAll } from './cards.js';
import { logChannel } from './security.js';
import { e } from './theme.js';
import { backToTop } from './backtotop.js';
import { seasonTag } from './season.js';
import { oneAtATime } from './lock.js';

const LAYOUT = 'v4';
const HOUR = 3_600_000;
const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;
const fmt = (n) => Number(n ?? 0).toLocaleString('it-IT');
export const INVITE_RE = /(?:https?:\/\/)?(?:www\.)?(?:discord(?:app)?\.com\/invite|discord\.gg)\/([\w-]{2,32})/gi;
export const inviteCodes = (text) => [...String(text ?? '').matchAll(INVITE_RE)].map((m) => m[1]);
export const inviteCode = (text) => inviteCodes(text)[0] ?? (/^[\w-]{2,32}$/.test(String(text ?? '').trim()) ? String(text).trim() : null);

// ─── Canali e ruoli ───────────────────────────────────────────────────────

const byId = (guild, id) => (id ? guild.channels.cache.get(id) ?? null : null);
export const partnerChannel = (guild) => byId(guild, getSettings('partners').channel) ?? findText(guild, (n) => /・partnership$/i.test(n));
export const descriptionChannel = (guild) => byId(guild, getSettings('partners').descriptionChannel) ?? findText(guild, 'descrizione');
export const partnerLog = (guild) => byId(guild, getSettings('partners').logChannel) ?? findText(guild, 'registro-partner') ?? logChannel(guild);
const findRequirements = (guild) => findText(guild, (n) => /requisiti/i.test(n));
export const requirementsChannel = (guild) => byId(guild, getSettings('partners').requirementsChannel) ?? findRequirements(guild);

export function pingRole(guild) {
  const id = getSettings('partners').pingRole;
  if (id) return guild.roles.cache.get(id) ?? null;
  return guild.roles.cache.find((r) => /ping\s*pa\w*ship/i.test(r.name)) ?? null;
}

export function isManager(member) {
  if (!member?.guild) return false;
  if (member.id === member.guild.ownerId || member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  const ids = getSettings('partners').managerRoles;
  return member.roles.cache.some((r) => (ids.length ? ids.includes(r.id) : /partner\s*manager|staffer/i.test(r.name)));
}

// Quanti inviti si controllano in una descrizione (le catene ne hanno tanti).
const MAX_CHAIN = 10;

export const levelFor = (members) => (members >= getSettings('partners').level2Members ? 2 : 1);

// ─── Il nostro invito e la nostra descrizione ────────────────────────────

export async function ourInvite(guild) {
  if (guild.vanityURLCode) return `https://discord.gg/${guild.vanityURLCode}`;
  const saved = (await loadFile('partner/invito'))?.toString();
  if (saved) {
    const ok = await guild.client.fetchInvite(saved).then((i) => i.guild?.id === guild.id).catch(() => false);
    if (ok) return `https://discord.gg/${saved}`;
  }
  const channel = guild.rulesChannel ?? guild.systemChannel ?? partnerChannel(guild);
  const inv = await channel?.createInvite({ maxAge: 0, maxUses: 0, unique: false, reason: 'Invito per le partnership' }).catch(() => null);
  if (!inv) return null;
  await saveFile('partner/invito', Buffer.from(inv.code));
  return inv.url;
}

// La descrizione che i partner pubblicano da loro (quella scelta dall'owner):
// le due immagini, il nostro invito e il ping che usano da loro.
// {invito} (se qualcuno lo rimette) diventa il nostro link.
export const DEFAULT_DESCRIPTION = `https://imgur.com/MermZ65 ・https://imgur.com/55aR1Zi
https://discord.gg/k5DR2atPzG ping: @everyone/@here`;

// Le immagini di prima → quelle nuove (dicembre 2026: stile scuro "Solo su Endless").
const IMAGE_SWAP = [['https://imgur.com/G4RvP72', 'https://imgur.com/MermZ65'], ['https://imgur.com/Tv0pBcY', 'https://imgur.com/55aR1Zi']];

// Una volta sola: nella descrizione salvata si cambiano i link delle immagini
// (il resto, se lo staff l'ha modificato, resta com'è). Se i link vecchi non ci sono, si rimette quella nuova.
const DESCRIPTION_VERSION = '3';
async function ensureDescription() {
  if ((await loadFile('partner/descrizione-versione'))?.toString() === DESCRIPTION_VERSION) return;
  const saved = (await loadFile('partner/descrizione.txt'))?.toString() ?? null;
  let text = saved ?? DEFAULT_DESCRIPTION;
  for (const [from, to] of IMAGE_SWAP) text = text.replaceAll(from, to);
  if (!IMAGE_SWAP.every(([, to]) => text.includes(to))) text = DEFAULT_DESCRIPTION;
  await saveFile('partner/descrizione.txt', Buffer.from(text));
  await saveFile('partner/descrizione-versione', Buffer.from(DESCRIPTION_VERSION));
}

export async function rawDescription() {
  await ensureDescription();
  return (await loadFile('partner/descrizione.txt'))?.toString() ?? DEFAULT_DESCRIPTION;
}
export async function saveDescription(text) {
  await saveFile('partner/descrizione.txt', Buffer.from(text));
}
export async function ourDescription(guild) {
  const text = await rawDescription();
  if (!text.includes('{invito}')) return text;
  const invite = (await ourInvite(guild)) ?? 'https://discord.gg/EndlessIT';
  return text.replaceAll('{invito}', invite);
}

// Testo da copiare: dentro un blocco di codice si copia tutto com'è.
export async function copyPayload(guild) {
  const text = await ourDescription(guild);
  return {
    content: `Tieni premuto (o seleziona) e copia: il testo è già pronto.\n\`\`\`\n${text.replace(/```/g, 'ˋˋˋ')}\n\`\`\``,
    flags: MessageFlags.Ephemeral,
  };
}

// ─── Controllo dell'invito ────────────────────────────────────────────────

// Legge un invito: null se non esiste più, { error } se Discord non risponde.
export async function inspectInvite(client, code) {
  try {
    const inv = await client.fetchInvite(code);
    const g = inv.guild;
    if (!g) return null;
    const permanent = !inv.expiresTimestamp || inv.code === g.vanityURLCode;
    return {
      code: inv.code, guildId: g.id, name: g.name, icon: g.iconURL?.({ size: 256 }) ?? null,
      members: inv.memberCount ?? 0, online: inv.presenceCount ?? 0, permanent, expiresAt: inv.expiresTimestamp ?? null,
      nsfw: [1, 3].includes(g.nsfwLevel), vanity: g.vanityURLCode ?? null,
    };
  } catch (err) {
    if (err?.code === 10006 || err?.status === 404) return null; // invito sconosciuto
    return { error: err?.message ?? 'errore' };
  }
}

// Tutti i controlli di una richiesta. hard = blocca l'approvazione.
export async function checkRequest(guild, { invite, description, test = false }) {
  const s = getSettings('partners');
  const code = inviteCode(invite);
  const info = code ? await inspectInvite(guild.client, code) : null;
  const checks = [];
  const add = (ok, text, hard = true) => checks.push({ ok, text, hard });
  if (!code) {
    add(false, 'Nella descrizione manca l\'invito al vostro server (es. discord.gg/...)');
    return { info: null, checks, pass: false, level: null };
  }
  if (!info || info.error) {
    add(false, info?.error ? 'Discord non risponde: riprovate tra poco' : 'L\'invito non funziona: controllate il link');
    return { info: null, checks, pass: false, level: null };
  }
  add(true, `Invito valido per **${info.name}**`);
  add(info.permanent, info.permanent ? 'Invito permanente' : `L'invito scade ${ts(info.expiresAt)}: serve un invito che non scade mai`);
  const own = info.guildId === guild.id;
  if (own && !test) add(false, 'È l\'invito di Endless: serve quello del vostro server');
  else if (own) add(true, 'Prova: è l\'invito di Endless (modalità test)', false);
  const active = await get("SELECT * FROM partners WHERE guild_id = ? AND status = 'active'", info.guildId);
  if (!own) add(!active, active ? `Siete già partner dal ${new Date(active.accepted_at).toLocaleDateString('it-IT')}` : 'Non siete già partner');
  if (s.blacklist.includes(info.guildId)) add(false, 'Con questo server non facciamo partnership');
  add(!info.nsfw, info.nsfw ? 'Il server è segnato come NSFW' : 'Niente contenuti NSFW');
  if (s.minMembers > 0) add(info.members >= s.minMembers, `Almeno ${fmt(s.minMembers)} membri (ne avete ${fmt(info.members)})`);

  // gli inviti nella descrizione: di solito tutti al loro server, ma può essere una
  // catena (più server nella stessa descrizione). Ogni server della catena deve avere
  // un invito che funziona e non scade, niente NSFW e non essere bloccato.
  const codes = [...new Set(inviteCodes(description))].slice(0, MAX_CHAIN);
  if (!codes.length) add(false, 'Nella descrizione manca il vostro invito');
  else {
    const chain = new Map(); // server → info
    let broken = null; let expiring = null;
    for (const c of codes) {
      const other = c === info.code ? info : await inspectInvite(guild.client, c);
      if (!other || other.error) { broken = c; break; }
      if (!other.permanent) expiring ??= other;
      if (!chain.has(other.guildId)) chain.set(other.guildId, other);
    }
    const others = [...chain.values()].filter((x) => x.guildId !== info.guildId);
    if (broken) add(false, `Nella descrizione c'è un invito che non funziona (\`${broken}\`)`);
    else if (!others.length) add(true, 'La descrizione porta al vostro server');
    else {
      add(true, `Catena di **${chain.size}** server: ${[...chain.values()].map((x) => `**${x.name}** (${fmt(x.members)})`).join(', ')}`.slice(0, 900));
      if (expiring && expiring.guildId !== info.guildId) add(false, `Nella catena l'invito di **${expiring.name}** scade: servono inviti che non scadono mai`);
      const nsfw = others.find((x) => x.nsfw);
      if (nsfw) add(false, `Nella catena **${nsfw.name}** è segnato come NSFW`);
      const banned = others.find((x) => s.blacklist.includes(x.guildId));
      if (banned) add(false, `Nella catena c'è **${banned.name}**: con questo server non facciamo partnership`);
      add(true, 'Il livello e il ping si contano dal primo server della catena', false);
    }
  }
  const level = levelFor(info.members);
  if (!/@(everyone|here)/.test(description ?? '')) {
    if (level === 2) add(true, 'Nella descrizione non c\'è @everyone o @here: esce senza ping', false);
  } else {
    add(true, level === 2 ? 'Gli @everyone e @here diventano il ping partnership (livello 2)' : 'Gli @everyone e @here vengono tolti: livello 1, senza ping', false);
  }
  return { info, checks, level, pass: checks.every((c) => c.ok || !c.hard) };
}

// ─── Scheda di verifica ───────────────────────────────────────────────────

export async function verificationPayload(guild, row, result) {
  const { info, checks, level, pass } = result;
  const ping = pingRole(guild);
  const container = new ContainerBuilder().setAccentColor(pass ? 0x23a55a : 0xf23f43);
  const head = info
    ? [`## ${row.test ? '[PROVA] ' : ''}${info.name}`, `${e.attivita} **${fmt(info.members)}** membri · **${fmt(info.online)}** online`,
      `${level === 2 ? e.corona : e.stella} **Livello ${level}** · ${level === 2 && /@(everyone|here)/.test(row.description ?? '') ? (ping ? `con ping ${ping}` : 'con ping') : 'senza ping'}`].join('\n')
    : `## ${e.croce} Invito non valido`;
  if (info?.icon) container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(new TextDisplayBuilder().setContent(head)).setThumbnailAccessory(new ThumbnailBuilder().setURL(info.icon)));
  else container.addTextDisplayComponents(new TextDisplayBuilder().setContent(head));
  container.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([
      `### ${e.cerca} Controllo automatico`,
      ...checks.map((c) => `${c.ok ? e.verificato : c.hard ? e.croce : e.info} ${c.text}`),
      '',
      pass ? `${e.scintille} **Tutto in regola.** Un Partner Manager deve solo premere **Pubblica**.` : `${e.attenzione} Sistemate i punti con la ✖️ e premete **Cambia descrizione**.`,
      `-# **Anteprima** fa vedere il messaggio esattamente come uscirà nel canale partnership.`,
    ].join('\n')))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`partner:preview:${row.id}`).setLabel('Anteprima').setStyle(ButtonStyle.Secondary).setEmoji(e.cerca),
      new ButtonBuilder().setCustomId(`partner:approve:${row.id}`).setLabel('Pubblica').setStyle(ButtonStyle.Success).setEmoji(e.verificato).setDisabled(!pass),
      new ButtonBuilder().setCustomId(`partner:edit:${row.id}`).setLabel('Cambia descrizione').setStyle(ButtonStyle.Secondary).setEmoji(e.matita),
      new ButtonBuilder().setCustomId(`partner:reject:${row.id}`).setLabel('Rifiuta').setStyle(ButtonStyle.Secondary).setEmoji(e.croce),
    ));
  return { flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions: { parse: [] } };
}

// Crea o aggiorna la richiesta e fa il controllo.
export async function verifyRequest(guild, { rowId = null, invite, description, repId, ticketId = null, test = false }) {
  const result = await checkRequest(guild, { invite, description, test });
  const { info } = result;
  test = Boolean(test && info?.guildId === guild.id); // prova solo con l'invito di Endless
  const fields = [info?.guildId ?? '0', info?.name ?? null, info?.icon ?? null, info?.code ?? inviteCode(invite) ?? String(invite).slice(0, 60), info?.members ?? null, result.level, description];
  let row;
  if (rowId) {
    await run('UPDATE partners SET guild_id = ?, name = ?, icon = ?, invite = ?, members = ?, level = ?, description = ?, test = ? WHERE id = ?', ...fields, test ? 1 : 0, rowId);
    row = await get('SELECT * FROM partners WHERE id = ?', rowId);
  } else {
    row = await get("INSERT INTO partners (guild_id, name, icon, invite, members, level, description, rep_id, ticket_id, status, created_at, test) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?) RETURNING *",
      ...fields, repId, ticketId, Date.now(), test ? 1 : 0);
  }
  return { row, result, payload: await verificationPayload(guild, row, result) };
}

export const getPartner = (id) => get('SELECT * FROM partners WHERE id = ?', id);

// ─── Pubblicazione ────────────────────────────────────────────────────────

function chunks(text, max = 2000) {
  const out = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut).replace(/^\n/, '');
  }
  if (rest.trim()) out.push(rest);
  return out;
}

// Il post come esce nel canale: gli @everyone e @here della loro descrizione
// diventano il ping giusto per il livello (livello 2: ping partnership,
// livello 1: niente). Se nel testo non c'era nessun ping, non se ne aggiunge
// nessuno, neanche al livello 2.
export function buildPost(guild, row, level, manager, { ping = level === 2 ? pingRole(guild) : null } = {}) {
  const swap = ping ? `${ping}` : '';
  let first = true; // un ping solo: il primo diventa il ruolo, gli altri spariscono
  let text = String(row.description ?? '').replace(/@(everyone|here)/g, () => (first && swap ? ((first = false), swap) : ''));
  text = text.replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 ').replace(/[ \t]+$/gm, '');
  const used = ping && text.includes(swap) ? ping : null; // il ping c'è solo se era già nella loro descrizione
  const footer = `\n\n-# ${e.partner} Partnership di livello ${level} · Partner Manager ${manager}`;
  const parts = chunks(text);
  if (!parts.length) parts.push('');
  if ((parts[parts.length - 1] + footer).length <= 2000) parts[parts.length - 1] += footer;
  else parts.push(footer.trim());
  return { parts: parts.filter((p) => p.trim()), ping: used };
}

// Anteprima: gli stessi messaggi, solo per chi la chiede (nessuno viene pingato).
export function previewPayloads(guild, row, manager) {
  const level = row.level ?? 1;
  const { parts } = buildPost(guild, row, level, manager);
  return parts.map((content) => ({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } }));
}

// Appena si apre il ticket: la nostra descrizione, pronta da copiare.
export async function welcomePayloads(guild, userId) {
  const text = await ourDescription(guild);
  return [
    { content: `${e.partner} <@${userId}> ecco la nostra descrizione, un membro dello staff risponderà al più presto.`, allowedMentions: { users: [userId] } },
    {
      content: text.slice(0, 2000), allowedMentions: { parse: [] },
      components: [new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('partner:copy:0').setLabel('Copia il testo').setStyle(ButtonStyle.Secondary).setEmoji(e.appunti))],
    },
  ];
}

// Un clic solo pubblica: il secondo (o un altro staffer nello stesso momento) si ferma qui.
export const approve = (guild, row, manager, here = null) => oneAtATime(`partner:${row.id}`, async () => approveNow(guild, (await getPartner(row.id)) ?? row, manager, here),
  () => { throw Object.assign(new Error('in corso'), { userMessage: 'La sto già pubblicando: aspetta un attimo.' }); });

async function approveNow(guild, row, manager, here) {
  if (row.status !== 'pending') throw Object.assign(new Error('già gestita'), { userMessage: 'Questa richiesta è già stata gestita.' });
  const result = await checkRequest(guild, { invite: row.invite, description: row.description, test: !!row.test });
  if (!result.pass) return { result, failed: true };
  const level = result.level;
  const ping = level === 2 && !row.test ? pingRole(guild) : null;
  // in prova si pubblica nel ticket stesso, senza ping
  const channel = row.test ? here : partnerChannel(guild);
  if (!channel) throw Object.assign(new Error('canale'), { userMessage: 'Non trovo il canale delle partnership.' });

  const { parts, ping: used } = buildPost(guild, row, level, manager, { ping });
  const ids = [];
  const now = Date.now();
  try {
    for (const p of parts) {
      // il ruolo si pinga nel pezzo dove c'è davvero
      const m = await channel.send({ content: p, allowedMentions: { roles: used && p.includes(`${used}`) ? [used.id] : [] } });
      ids.push(m.id);
    }
    await run("UPDATE partners SET status = 'active', accepted_at = ?, manager_id = ?, level = ?, members = ?, post_ids = ?, post_channel = ?, last_check = ? WHERE id = ?",
      now, manager.id, level, result.info.members, JSON.stringify(ids), channel.id, now, row.id);
  } catch (err) { // pubblicata a metà: via i pezzi appena mandati, così riprovando non esce doppia
    for (const id of ids) await channel.messages.delete(id).catch(() => {});
    throw err;
  }
  const updated = await getPartner(row.id);
  if (!row.test) await logPartner(guild, updated, 'accettata', { by: manager.id });
  return { row: updated, result, url: `${channelUrl(guild, channel)}/${ids[0]}`, ping: used };
}

// Dopo l'approvazione: la nostra descrizione da pubblicare da loro.
// Nei ticket la nostra descrizione è già arrivata all'apertura: qui non si ripete.
export async function ourTurnPayload(guild, row) {
  const container = new ContainerBuilder().setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([
      `## ${e.verificato} ${row.name} è su Endless`,
      `Ora tocca a voi: pubblicate la nostra descrizione${row.ticket_id ? ' (è più su nel ticket)' : ''} nel vostro canale partnership, poi premete **L'ho pubblicata** e incollate il link del messaggio.`,
      '-# Per copiarla senza perdere la formattazione usate **Copia il testo**.',
    ].join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
  if (!row.ticket_id) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent((await ourDescription(guild)).slice(0, 3900)))
      .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small));
  }
  container.addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`partner:copy:${row.id}`).setLabel('Copia il testo').setStyle(ButtonStyle.Secondary).setEmoji(e.appunti),
      new ButtonBuilder().setCustomId(`partner:done:${row.id}`).setLabel('L\'ho pubblicata').setStyle(ButtonStyle.Success).setEmoji(e.verificato),
    ));
  return { flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions: { parse: [] } };
}

// Il link della loro pubblicazione: deve essere del loro server. Se il bot è
// anche lì, apre il messaggio e controlla che ci sia il nostro invito.
export async function confirmPublished(guild, row, link) {
  const m = String(link).match(/discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)/);
  if (!m) return { error: 'Serve il link del messaggio: tasto destro (o tieni premuto) sul messaggio → Copia link del messaggio.' };
  const [, gId, cId, mId] = m;
  if (gId !== row.guild_id) return { error: `Il link è di un altro server: deve essere di **${row.name}**.` };
  let verified = 0;
  const theirs = guild.client.guilds.cache.get(gId);
  if (theirs) {
    const msg = await theirs.channels.cache.get(cId)?.messages?.fetch(mId).catch(() => null);
    if (!msg) return { error: 'Non trovo quel messaggio: controllate il link.' };
    let ours = false;
    for (const c of inviteCodes(msg.content).slice(0, 3)) {
      if (c === guild.vanityURLCode || (await inspectInvite(guild.client, c))?.guildId === guild.id) { ours = true; break; }
    }
    if (!ours) return { error: 'Nel messaggio non trovo il nostro invito: pubblicate la descrizione completa.' };
    verified = 1;
  }
  await run('UPDATE partners SET their_link = ?, verified = ? WHERE id = ?', `https://discord.com/channels/${gId}/${cId}/${mId}`, verified, row.id);
  const updated = await getPartner(row.id);
  if (!row.test) await logPartner(guild, updated, 'pubblicata', {});
  return { row: updated, verified };
}

// Stesso lucchetto dell'approvazione: due staffer insieme non possono approvarla e rifiutarla.
export const reject = (guild, row, manager, reason) => oneAtATime(`partner:${row.id}`, () => rejectNow(guild, row, manager, reason), () => false);
async function rejectNow(guild, row, manager, reason) {
  const done = await run("UPDATE partners SET status = 'rejected', manager_id = ?, removed_at = ?, removed_reason = ? WHERE id = ? AND status = 'pending' RETURNING id", manager.id, Date.now(), reason, row.id);
  if (!done) return false;
  if (!row.test) await logPartner(guild, { ...row, status: 'rejected', removed_reason: reason }, 'rifiutata', { by: manager.id });
  return true;
}

export async function removePartner(guild, row, { by = null, reason }) {
  const channel = guild.channels.cache.get(row.post_channel);
  for (const id of JSON.parse(row.post_ids ?? '[]')) await channel?.messages.delete(id).catch(() => {});
  await run("UPDATE partners SET status = 'removed', removed_at = ?, removed_reason = ? WHERE id = ?", Date.now(), reason, row.id);
  await logPartner(guild, { ...row, status: 'removed', removed_reason: reason }, 'tolta', { by });
  const rep = row.rep_id ? await guild.client.users.fetch(row.rep_id).catch(() => null) : null;
  await rep?.send({ embeds: [tag(new EmbedBuilder(), 'partner-rimossa').setColor(0xf23f43)
    .setDescription(`${e.croce} La partnership tra **${row.name}** e **${guild.name}** è stata tolta.\n${e.appunti} ${reason}`)] }).catch(() => {});
}

// ─── Registro ─────────────────────────────────────────────────────────────

export async function logPartner(guild, row, what, { by = null, extra = null } = {}) {
  const log = partnerLog(guild);
  if (!log) return;
  const color = { accettata: 0x23a55a, pubblicata: 0x5865f2, rifiutata: 0xf23f43, tolta: 0xf23f43, avviso: 0xe2821b, sistemata: 0x23a55a, livello: 0x5865f2 }[what] ?? 0x5865f2;
  const embed = tag(new EmbedBuilder(), ['tolta', 'rifiutata'].includes(what) ? 'partner-rimossa' : 'partner').setColor(color)
    .setAuthor({ name: `${row.name ?? 'Server'} · partnership ${what}`, iconURL: row.icon ?? undefined })
    .addFields(
      { name: `${e.attivita} Membri`, value: fmt(row.members), inline: true },
      { name: `${e.stella} Livello`, value: String(row.level ?? '—'), inline: true },
      { name: `${e.link} Invito`, value: `discord.gg/${row.invite}`, inline: true },
      { name: `${e.scudo} Partner Manager`, value: row.manager_id ? `<@${row.manager_id}>` : '—', inline: true },
      { name: `${e.busta} Referente`, value: row.rep_id ? `<@${row.rep_id}>` : '—', inline: true },
      { name: `${e.puntina} ID server`, value: `\`${row.guild_id}\``, inline: true },
    )
    .setFooter({ text: 'Endless · Partnership' }).setTimestamp();
  if (by) embed.setDescription(`Da <@${by}>`);
  if (row.their_link && what === 'pubblicata') embed.addFields({ name: `${e.verificato} Da loro`, value: `${row.their_link}\n-# ${row.verified ? 'Controllato dal bot: c\'è il nostro invito' : 'Il bot non è nel loro server: da controllare a occhio'}` });
  if (row.removed_reason && ['tolta', 'rifiutata'].includes(what)) embed.addFields({ name: `${e.appunti} Motivo`, value: row.removed_reason.slice(0, 1000) });
  if (extra) embed.addFields({ name: `${e.info} Nota`, value: extra.slice(0, 1000) });
  await log.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch((err) => console.error('Partner (log):', err.message));
}

// ─── Controllo periodico degli inviti ─────────────────────────────────────

export async function checkPartners(guild, { force = false } = {}) {
  const s = getSettings('partners');
  const now = Date.now();
  const report = { checked: 0, broken: 0, removed: 0, fixed: 0 };
  for (const row of await all("SELECT * FROM partners WHERE status = 'active' AND test = 0")) {
    if (!force && row.last_check && now - row.last_check < s.checkHours * HOUR - 60_000) continue;
    const info = await inspectInvite(guild.client, row.invite);
    if (info?.error) continue; // Discord non risponde: si riprova al prossimo giro
    report.checked += 1;
    if (info && info.guildId === row.guild_id) {
      const level = levelFor(info.members);
      await run('UPDATE partners SET last_check = ?, members = ?, name = ?, icon = ?, broken_since = NULL, warned = 0 WHERE id = ?', now, info.members, info.name, info.icon, row.id);
      if (row.broken_since) { report.fixed += 1; await logPartner(guild, { ...row, ...info }, 'sistemata', { extra: 'L\'invito funziona di nuovo.' }); }
      if (level !== row.level) {
        await run('UPDATE partners SET level = ? WHERE id = ?', level, row.id);
        await logPartner(guild, { ...row, members: info.members, level }, 'livello', { extra: `Ora sono a ${fmt(info.members)} membri: livello ${level}. Il ping vale dalla prossima partnership.` });
      }
      continue;
    }
    report.broken += 1;
    if (!row.broken_since) {
      await run('UPDATE partners SET broken_since = ?, last_check = ?, warned = 1 WHERE id = ?', now, now, row.id);
      const deadline = now + s.graceHours * HOUR;
      const rep = row.rep_id ? await guild.client.users.fetch(row.rep_id).catch(() => null) : null;
      await rep?.send({ embeds: [tag(new EmbedBuilder(), 'partner').setColor(0xe2821b).setDescription([
        `${e.attenzione} L'invito di **${row.name}** per la partnership con **${guild.name}** non funziona più.`,
        `Mandatene uno nuovo con \`/partner invito\` su Endless entro ${ts(deadline)}, altrimenti la partnership viene tolta da sola.`,
      ].join('\n'))] }).catch(() => {});
      await logPartner(guild, row, 'avviso', { extra: `Invito non più valido. Il referente è stato avvisato: se non lo cambia, la partnership si toglie ${ts(deadline)}.` });
    } else if (now - row.broken_since >= s.graceHours * HOUR) {
      report.removed += 1;
      await removePartner(guild, row, { reason: `Invito non più valido da ${s.graceHours} ore` });
    } else {
      await run('UPDATE partners SET last_check = ? WHERE id = ?', now, row.id);
    }
  }
  return report;
}

export function startPartnerTimer(client, guildId) {
  const tick = async () => {
    const guild = client.guilds.cache.get(guildId);
    if (guild) await checkPartners(guild).catch((err) => console.error('Partner (controllo):', err.message));
  };
  setTimeout(tick, 60_000);
  return setInterval(tick, 30 * 60_000); // gira spesso, ma ogni partner si ricontrolla ogni checkHours
}

// Invito nuovo da parte del referente (o dello staff): aggiorna anche il post.
export async function updateInvite(guild, row, invite) {
  const code = inviteCode(invite);
  const info = code ? await inspectInvite(guild.client, code) : null;
  if (!info || info.error) return { error: 'Quell\'invito non funziona.' };
  if (info.guildId !== row.guild_id) return { error: `Quell'invito non porta a **${row.name}**.` };
  if (!info.permanent) return { error: 'Serve un invito permanente (che non scade mai).' };
  const channel = guild.channels.cache.get(row.post_channel);
  for (const id of JSON.parse(row.post_ids ?? '[]')) {
    const msg = await channel?.messages.fetch(id).catch(() => null);
    if (msg?.content.includes(row.invite)) await msg.edit({ content: msg.content.replaceAll(row.invite, info.code), allowedMentions: { parse: [] } }).catch(() => {});
  }
  await run('UPDATE partners SET invite = ?, members = ?, broken_since = NULL, warned = 0, last_check = ?, description = ? WHERE id = ?',
    info.code, info.members, Date.now(), (row.description ?? '').replaceAll(row.invite, info.code), row.id);
  await logPartner(guild, { ...row, invite: info.code, members: info.members }, 'sistemata', { extra: 'Invito cambiato dal referente: post aggiornato.' });
  return { row: await getPartner(row.id) };
}

// Il gestore esce da Endless: la sua partnership si toglie (post cancellati, registro, DM).
export async function onRepLeave(member) {
  for (const row of await all("SELECT * FROM partners WHERE rep_id = ? AND status = 'active' AND test = 0", member.id)) {
    await removePartner(member.guild, row, { reason: `Il gestore ${member.user.username} è uscito da ${member.guild.name}.` });
  }
}

// ─── Statistiche dei Partner Manager ──────────────────────────────────────

export async function managerStats(days = 30) {
  const since = Date.now() - days * 86_400_000;
  const rows = await all("SELECT manager_id, accepted_at, level FROM partners WHERE accepted_at IS NOT NULL AND test = 0");
  const by = new Map();
  for (const r of rows) {
    const s = by.get(r.manager_id) ?? { id: r.manager_id, total: 0, recent: 0, week: 0 };
    s.total += 1;
    if (r.accepted_at > since) s.recent += 1;
    if (r.accepted_at > Date.now() - 7 * 86_400_000) s.week += 1;
    by.set(r.manager_id, s);
  }
  const active = await get("SELECT COUNT(*) AS n FROM partners WHERE status = 'active' AND test = 0");
  return { active: Number(active?.n ?? 0), managers: [...by.values()].sort((a, b) => b.recent - a.recent || b.total - a.total) };
}

// ─── Pannelli: requisiti e descrizione ────────────────────────────────────

// Come la guida turistica: copertina, requisiti e livelli in tre immagini verticali grandi.
const GREEN = ['#2fd5a0', '#159b74'];
const plain = (text) => String(text ?? '').replace(/[^\p{L}\p{N} '-]/gu, '').replace(/\s+/g, ' ').trim();

async function requirementsPayload(guild, { draw = true } = {}) {
  const s = getSettings('partners');
  const ping = pingRole(guild);
  const { ticketPanelChannel } = await import('./tickets.js');
  const ticket = (await ticketPanelChannel(guild).catch(() => ({})))?.channel;
  const max = fmt(s.level2Members - 1);
  const pingName = ping ? plain(ping.name) : '';
  const spec = {
    cover: {
      logo: guild.iconURL({ extension: 'png', size: 256 }), kicker: '#Partnership', icon: 'link', mascot: 'partnership', look: COVER_LOOK, colors: GREEN,
      lines: ['Il bot controlla da solo invito e server:', 'al Partner Manager resta solo da approvare.'],
    },
    rules: {
      colors: GREEN, heading: 'REQUISITI',
      facts: [
        { icon: 'doc', colors: GREEN, text: 'La vostra descrizione (anche una catena di server), con inviti permanenti (max 2000 caratteri)' },
        { icon: 'shield', colors: ['#ff6b8a', '#d9346a'], text: 'Niente NSFW e niente contro i Termini di Discord' },
        { icon: 'chat', colors: ['#ffb547', '#e2821b'], text: 'La nostra descrizione nel vostro canale partnership' },
        ...(s.minMembers > 0 ? [{ icon: 'users', colors: ['#a77bff', '#7344e0'], text: `Almeno ${fmt(s.minMembers)} membri nel vostro server` }] : []),
      ],
      stepsHeading: 'COME SI RICHIEDE',
      steps: ['Aprite il ticket', 'Il bot controlla', 'Lo staff approva'],
    },
    levels: {
      colors: GREEN, heading: 'LIVELLI',
      tiers: [
        { icon: 'users', colors: ['#6f7bff', '#4752e0'], title: 'Livello 1', pre: 'fino a', big: max, post: 'membri', pill: 'Senza ping' },
        { icon: 'star', colors: ['#a77bff', '#7344e0'], title: 'Livello 2', pre: 'da', big: fmt(s.level2Members), post: 'membri', pill: 'Con ping', note: pingName ? `@${pingName}` : null, highlight: true },
      ],
      factsHeading: 'CONTROLLI',
      facts: [
        { icon: 'radar', colors: GREEN, title: 'Controllo inviti', text: `Il bot ricontrolla il vostro invito ogni ${s.checkHours} ore` },
        { icon: 'clock', colors: ['#ff6b8a', '#d9346a'], title: 'Invito rotto', text: `Avete ${s.graceHours} ore per mandarne uno nuovo con /partner invito` },
        { icon: 'link', colors: ['#ffb547', '#e2821b'], title: 'Catene', text: 'Livello e ping si contano dal primo server della catena' },
      ],
    },
  };
  const [cover, rules, levels] = await drawAll(draw, () => [verticalCover(spec.cover), verticalInfo(spec.rules), verticalInfo(spec.levels)]);
  const gallery = (name) => new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(`attachment://${name}`));
  const components = [
    gallery('partnership.png'),
    gallery('partnership-requisiti.png'),
    gallery('partnership-livelli.png'),
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket:open:partnership').setLabel('Richiedi una partnership').setStyle(ButtonStyle.Success).setEmoji(e.partner),
      ...(ticket ? [new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(channelUrl(guild, ticket)).setLabel('Altri ticket')] : []),
    ),
  ];
  const { logo, ...stable } = spec.cover;
  return {
    flags: MessageFlags.IsComponentsV2, components, allowedMentions: { parse: [] },
    files: [
      new AttachmentBuilder(cover, { name: 'partnership.png' }),
      new AttachmentBuilder(rules, { name: 'partnership-requisiti.png' }),
      new AttachmentBuilder(levels, { name: 'partnership-livelli.png' }),
    ],
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify([stable, spec.rules, spec.levels, components.map((c) => c.toJSON())])).digest('hex'),
  };
}

export async function publishRequirements(guild, { force = false } = {}) {
  const s = getSettings('partners');
  const found = s.requirementsChannel ? { channel: guild.channels.cache.get(s.requirementsChannel) ?? null } : await freshChannel(guild, 'requisiti', findRequirements);
  const { channel, note, cloned } = found;
  if (!channel) return { skipped: note ?? 'canale dei requisiti non trovato' };
  const { version } = await requirementsPayload(guild, { draw: false }); // le immagini si disegnano solo se il pannello è cambiato
  const meta = JSON.parse((await loadFile('meta/partner-requisiti'))?.toString() ?? 'null');
  const old = s.requirementsMessageId ? await channel.messages.fetch(s.requirementsMessageId).catch(() => null) : null;
  if (!force && old && meta?.version === version) { await backToTop('requisiti', channel, [old.id]); return { skipped: 'già aggiornato', channel: channel.name }; }
  const { version: _, ...payload } = await requirementsPayload(guild);
  const msg = old ? await old.edit({ ...payload, attachments: [] }) : await channel.send(payload);
  updateSettings('partners', (v) => { v.requirementsMessageId = msg.id; });
  await saveFile('meta/partner-requisiti', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  await backToTop('requisiti', channel, [msg.id]);
  return { published: true, channel: channel.name, cloned, note };
}

async function descriptionPayload(guild) {
  const text = await ourDescription(guild);
  const container = new ContainerBuilder().setAccentColor(0x5865f2)
    .addTextDisplayComponents(new TextDisplayBuilder().setContent([
      `## ${e.partner} Descrizione di Endless`,
      '-# Quella che pubblicano i server partner. Il bot la manda da solo nei ticket partnership; per copiarla premete **Copia il testo**.',
    ].join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(text.slice(0, 3900)))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Large))
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${text.length}/2000 caratteri · solo emoji normali, così si vedono in ogni server`))
    .addActionRowComponents(new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('partner:copy:0').setLabel('Copia il testo').setStyle(ButtonStyle.Secondary).setEmoji(e.appunti),
      new ButtonBuilder().setCustomId('partner:editdesc').setLabel('Modifica').setStyle(ButtonStyle.Secondary).setEmoji(e.matita),
    ));
  return {
    flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions: { parse: [] },
    version: createHash('sha1').update(seasonTag()).update(LAYOUT + JSON.stringify(container.toJSON())).digest('hex'),
  };
}

export async function publishDescription(guild, { force = false } = {}) {
  const channel = descriptionChannel(guild);
  if (!channel) return { skipped: 'canale "descrizione" non trovato' };
  const { version, ...payload } = await descriptionPayload(guild);
  const s = getSettings('partners');
  const meta = JSON.parse((await loadFile('meta/partner-descrizione'))?.toString() ?? 'null');
  const old = s.descriptionMessageId ? await channel.messages.fetch(s.descriptionMessageId).catch(() => null) : null;
  if (!force && old && meta?.version === version) return { skipped: 'già aggiornata', channel: channel.name };
  const msg = old ? await old.edit(payload) : await channel.send(payload);
  updateSettings('partners', (v) => { v.descriptionMessageId = msg.id; });
  await saveFile('meta/partner-descrizione', Buffer.from(JSON.stringify({ version, channel: channel.id })));
  return { published: true, channel: channel.name };
}

// La descrizione così come la vedono i partner: testo semplice, con i link di imgur
// che diventano immagini. Si manda una volta; se il testo cambia, si modifica sul posto.
export async function publishDescriptionText(guild) {
  const channel = descriptionChannel(guild);
  if (!channel) return { skipped: 'canale "descrizione" non trovato' };
  const text = (await ourDescription(guild)).slice(0, 2000);
  const version = createHash('sha1').update(text).digest('hex');
  const meta = JSON.parse((await loadFile('meta/partner-descrizione-testo'))?.toString() ?? 'null');
  const old = meta?.messageId ? await channel.messages.fetch(meta.messageId).catch(() => null) : null;
  if (old && meta.version === version) return { skipped: 'già aggiornata', channel: channel.name };
  const payload = { content: text, allowedMentions: { parse: [] } };
  const msg = old ? await old.edit(payload) : await channel.send(payload);
  await saveFile('meta/partner-descrizione-testo', Buffer.from(JSON.stringify({ messageId: msg.id, channel: channel.id, version })));
  return { published: true, edited: Boolean(old), channel: channel.name };
}

// Nei ticket partnership ancora aperti: la descrizione mandata all'apertura si
// aggiorna sul posto con quella attuale (nessun messaggio nuovo, niente cancellato).
export async function refreshTicketDescriptions(guild) {
  const text = (await ourDescription(guild)).slice(0, 2000);
  const rows = await all("SELECT channel_id FROM tickets WHERE status = 'open' AND type = 'partnership' AND channel_id IS NOT NULL");
  let updated = 0;
  for (const { channel_id: id } of rows) {
    const channel = guild.channels.cache.get(id) ?? (await guild.channels.fetch(id).catch(() => null));
    if (!channel?.messages) continue;
    const msgs = await channel.messages.fetch({ after: channel.id, limit: 30 }).catch(() => null);
    const old = msgs?.find((m) => m.author.id === guild.client.user.id
      && m.components?.some((row) => row.components?.some((c) => c.customId === 'partner:copy:0')));
    if (!old || old.content === text) continue;
    await old.edit({ content: text, allowedMentions: { parse: [] } }).then(() => updated++).catch(() => {});
  }
  return updated;
}
